'use server'
// Alta por invitación (D-70): el admin carga el email de cada nodo sin dueñx, a mano o por CSV, y manda el link (o lo copia).
// Orden de siempre: sesión → es_admin → validar → escribir. Ni el email ni el token se loguean.
import { revalidatePath } from 'next/cache'
import { usuarioId } from '../../lib/auth'
import { ID, pool } from '../../lib/db'
import { DUENX } from '../../lib/cuentas/autorizar'
import { hashToken, nuevoToken } from '../../lib/cuentas/invitacion'
import { emailValido, leerCsv } from '../../lib/cuentas/csvEmails'
import { enviarEmail } from '../../lib/cuentas/email'
import { invitacionDias } from '../../lib/cuentas/ajustes'

export type EstadoAlta = { ok?: string; error?: string; url?: string } | null

const NO = { error: 'Solo el admin carga y manda invitaciones' }
// Se relee de la base en cada acción.
async function admin(): Promise<string | null> {
  const uid = await usuarioId()
  if (!uid) return null
  const { rows } = await pool.query<{ es_admin: boolean }>('SELECT es_admin FROM "user" WHERE id = $1', [uid])
  return rows[0]?.es_admin ? uid : null
}

const PENDIENTE = 'email IS NOT NULL AND usada_en IS NULL AND revocada_en IS NULL'
const SIN_DUENX = 'NOT EXISTS (SELECT 1 FROM permisos p WHERE p.nodo_id = n.id AND p.rol = $4)'

// Crea la invitación sin enviar, o le cambia el email. Si el email cambia, el link viejo muere: se había mandado a otro buzón.
async function guardar(nodoId: string, email: string, uid: string): Promise<boolean> {
  const { rowCount } = await pool.query(
    `INSERT INTO invitaciones AS i (nodo_id, email, creada_por)
     SELECT n.id, $2, $3 FROM nodos n
      WHERE n.id = $1 AND n.node_type = 'ENTIDAD' AND n.borrado_en IS NULL AND ${SIN_DUENX}
     ON CONFLICT (nodo_id) WHERE ${PENDIENTE} DO UPDATE SET email = EXCLUDED.email, creada_por = EXCLUDED.creada_por,
       token_hash = CASE WHEN i.email = EXCLUDED.email THEN i.token_hash END,
       vence_en = CASE WHEN i.email = EXCLUDED.email THEN i.vence_en END,
       enviada_en = CASE WHEN i.email = EXCLUDED.email THEN i.enviada_en END`,
    [nodoId, email, uid, DUENX],
  )
  return !!rowCount
}

export async function guardarEmail(_prev: EstadoAlta, formData: FormData): Promise<EstadoAlta> {
  const uid = await admin()
  if (!uid) return NO
  const nodoId = String(formData.get('nodoId') ?? '')
  const email = String(formData.get('email') ?? '').trim().toLowerCase()
  if (!ID.test(nodoId) || !emailValido(email)) return { error: 'Email inválido' }
  if (!(await guardar(nodoId, email, uid))) return { error: 'Ese nodo no se puede invitar (no existe o ya tiene dueñx)' }
  revalidatePath('/atelier')
  return { ok: 'Guardado' }
}

export async function importarCsv(_prev: EstadoAlta, formData: FormData): Promise<EstadoAlta> {
  const uid = await admin()
  if (!uid) return NO
  const archivo = formData.get('csv')
  if (!(archivo instanceof File) || !archivo.size) return { error: 'Elegí un archivo CSV' }
  if (archivo.size > 200_000) return { error: 'El archivo es demasiado grande (máximo 200 KB)' }
  const { validas, rechazadas } = leerCsv(await archivo.text())
  let cargadas = 0
  // ponytail: una consulta por fila (máximo MAX_FILAS, una vez cada tanto). Salida: un INSERT con unnest().
  for (const f of validas) {
    const { rows } = await pool.query<{ id: string }>('SELECT id FROM nodos WHERE (slug = $1 OR id = $1) AND borrado_en IS NULL', [f.nodo])
    if (rows[0] && (await guardar(rows[0].id, f.email, uid))) cargadas++
    else rechazadas.push({ linea: f.linea, motivo: rows[0] ? 'ya tiene dueñx o no es una persona o grupo' : 'no existe ese nodo' })
  }
  revalidatePath('/atelier')
  const detalle = rechazadas.sort((a, b) => a.linea - b.linea).slice(0, 20).map((r) => `línea ${r.linea}: ${r.motivo}`)
  const resto = rechazadas.length > 20 ? ` (y ${rechazadas.length - 20} más)` : ''
  return { ok: `${cargadas} cargadas`, error: detalle.length ? `${detalle.join(' · ')}${resto}` : undefined }
}

type Pendiente = { id: string; email: string; label: string; token_hash: string | null; vence_en: string | null; enviada_en: string | null }

// Genera un token nuevo para la invitación pendiente del nodo (el anterior deja de andar) y devuelve lo que había antes.
async function nuevoLink(nodoId: string): Promise<{ antes: Pendiente; url: string } | null> {
  const { rows } = await pool.query<Pendiente>(
    `SELECT i.id, i.email, n.label, i.token_hash, i.vence_en::text, i.enviada_en::text FROM invitaciones i
       JOIN nodos n ON n.id = i.nodo_id AND n.borrado_en IS NULL WHERE i.nodo_id = $1 AND ${PENDIENTE}`,
    [nodoId],
  )
  const antes = rows[0]
  if (!antes) return null
  const token = nuevoToken()
  const url = new URL('/invitacion/' + token, process.env.BETTER_AUTH_URL).toString()
  await pool.query('UPDATE invitaciones SET token_hash = $2, vence_en = now() + make_interval(days => $3::int), enviada_en = NULL WHERE id = $1',
    [antes.id, hashToken(token), invitacionDias])
  return { antes, url }
}

export async function copiarLink(nodoId: string): Promise<EstadoAlta> {
  if (!(await admin())) return NO
  const link = ID.test(nodoId) ? await nuevoLink(nodoId) : null
  if (!link) return { error: 'Primero cargá el email' }
  revalidatePath('/atelier')
  return { ok: 'Link nuevo', url: link.url }
}

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms))

// De a uno y espaciados (Resend admite 2 por segundo). Con el tope (429) corta: el resto queda como estaba.
export async function enviarInvitaciones(nodoIds: string[]): Promise<EstadoAlta> {
  if (!(await admin())) return NO
  const ids = Array.isArray(nodoIds) ? nodoIds.filter((x) => typeof x === 'string' && ID.test(x)).slice(0, 50) : []
  if (!ids.length) return { error: 'Elegí al menos una' }
  let enviadas = 0
  let problema: string | undefined
  for (const id of ids) {
    const link = await nuevoLink(id)
    if (!link) continue
    const { antes, url } = link
    const envio = await enviarEmail(antes.email, `Tu lugar en Sinápsis: ${antes.label}`,
      `Te invitaron a tomar "${antes.label}" en Sinápsis, la red de creadxrs y sus obras.\n\n${url}\n\nEl link sirve una sola vez y vence en ${invitacionDias} días.`)
    if (envio === 'ok') {
      enviadas++
      await pool.query('UPDATE invitaciones SET enviada_en = now() WHERE id = $1', [antes.id])
      await espera(600)
      continue
    }
    // No salió: vuelve el link que había, así uno ya mandado sigue andando.
    await pool.query('UPDATE invitaciones SET token_hash = $2, vence_en = $3::timestamptz, enviada_en = $4::timestamptz WHERE id = $1',
      [antes.id, antes.token_hash, antes.vence_en, antes.enviada_en])
    problema = envio === 'cupo' ? 'Resend llegó a su tope: el resto quedó sin mandar. Probá más tarde.' : 'Algunos correos no salieron.'
    if (envio === 'cupo') break
  }
  revalidatePath('/atelier')
  return { ok: `${enviadas} de ${ids.length} enviadas`, error: problema }
}

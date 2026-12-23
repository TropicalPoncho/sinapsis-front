'use server'
// Invitar y reclamar (D-57; VINC-03, VINC-04, VINC-06, AUTH-03): dos puertas al mismo permiso sobre un nodo que ya existe. Ninguna
// crea neuronas. Mismo orden que acciones.ts: sesión → autorizar → validar → escribir. El token en claro solo vuelve una vez en el
// estado de crearInvitacion; en la base queda sha256 y nunca se loguea (T-04.2-29).
import { revalidatePath } from 'next/cache'
import { redirect, RedirectType } from 'next/navigation'
import { usuarioId } from '../../lib/auth'
import { ID, pool, transaccion } from '../../lib/db'
import { autorizar, DUENX, EDITORX } from '../../lib/cuentas/autorizar'
import { hashToken, nuevoToken, VIGENTE } from '../../lib/cuentas/invitacion'
import { topeAlcanzado } from '../../lib/cuentas/limites'
import { HTML } from '../../lib/red/detalle'
import { invitacionDias } from '../../lib/cuentas/ajustes'

export type EstadoInvitacion = { ok?: true; url?: string; error?: string } | null
export type EstadoReclamo = { ok?: string; error?: string; campos?: Record<string, string> } | null
type Resultado = { ok?: string; error?: string }

const SIN_SESION = 'Tu sesión venció, volvé a entrar'
// El rol sale de constantes (NFC, Pitfall 6), nunca del texto del cliente.
const ROLES: Record<string, string> = { duenx: DUENX, editorx: EDITORX }

export async function crearInvitacion(_prev: EstadoInvitacion, formData: FormData): Promise<EstadoInvitacion> {
  const nodoId = String(formData.get('nodoId') ?? '')
  const rol = ROLES[String(formData.get('rol') ?? '')]
  const uid = await usuarioId()
  if (!uid) return { error: SIN_SESION }
  if (!ID.test(nodoId) || !rol) return { error: 'Invitación inválida' }
  try {
    // 'invitar' es de dueñx o admin (D-55): un editorx no reparte el nodo.
    if (!(await autorizar(pool, uid, nodoId, 'invitar'))) return { error: 'Solo quien es dueñx del nodo invita' }
    const tope = await topeAlcanzado(pool, uid, 'invitaciones')
    if (tope) return { error: tope }
    const token = nuevoToken()
    const url = new URL('/invitacion/' + token, process.env.BETTER_AUTH_URL).toString() // antes del INSERT: sin URL, no queda fila
    const { rowCount } = await pool.query(
      `INSERT INTO invitaciones (token_hash, nodo_id, rol, creada_por, vence_en)
       SELECT $1, id, $3, $4, now() + make_interval(days => $5::int) FROM nodos WHERE id = $2 AND borrado_en IS NULL`,
      [hashToken(token), nodoId, rol, uid, invitacionDias],
    )
    if (!rowCount) return { error: 'Ese nodo ya no existe' }
    revalidatePath('/atelier')
    return { ok: true, url }
  } catch (e) {
    console.error('crearInvitacion', (e as Error)?.message) // nunca el token
    return { error: 'No se pudo crear la invitación' }
  }
}

// Quien la generó o el admin; solo las que no se usaron ni se revocaron.
export async function revocarInvitacion(id: string): Promise<Resultado> {
  const uid = await usuarioId()
  if (!uid) return { error: SIN_SESION }
  if (!ID.test(id)) return { error: 'Invitación inválida' }
  const { rowCount } = await pool.query(
    `UPDATE invitaciones SET revocada_en = now()
      WHERE id = $1 AND usada_en IS NULL AND revocada_en IS NULL
        AND (creada_por = $2 OR (SELECT es_admin FROM "user" WHERE id = $2))`,
    [id, uid],
  )
  if (!rowCount) return { error: 'Esa invitación ya no se puede revocar' }
  revalidatePath('/atelier')
  return { ok: 'Invitación revocada' }
}

export async function pedirReclamo(_prev: EstadoReclamo, formData: FormData): Promise<EstadoReclamo> {
  const slug = String(formData.get('nodo') ?? '').trim().toLowerCase()
  const mensaje = String(formData.get('mensaje') ?? '').trim()
  const campos = { nodo: slug, mensaje }
  const uid = await usuarioId()
  if (!uid) return { error: SIN_SESION, campos }
  if (mensaje.length > 500 || HTML.test(mensaje)) return { error: 'El mensaje va sin HTML y hasta 500 caracteres', campos }
  try {
    const { rows } = await pool.query<{ id: string; rol: string | null }>(
      `SELECT n.id, p.rol FROM nodos n LEFT JOIN permisos p ON p.nodo_id = n.id AND p.usuario_id = $2
        WHERE n.slug = $1 AND n.borrado_en IS NULL`,
      [slug, uid],
    )
    if (!rows[0]) return { error: 'No hay ningún nodo con ese nickname', campos }
    if (rows[0].rol === DUENX) return { error: 'Ya controlás este nodo', campos }
    const tope = await topeAlcanzado(pool, uid, 'reclamos')
    if (tope) return { error: tope, campos }
    const { rowCount } = await pool.query(
      `INSERT INTO reclamos (nodo_id, usuario_id, mensaje) VALUES ($1, $2, $3)
       ON CONFLICT (nodo_id, usuario_id) WHERE estado = 'pendiente' DO NOTHING`,
      [rows[0].id, uid, mensaje || null],
    )
    if (!rowCount) return { error: 'Ya pediste el control de este nodo', campos }
  } catch (e) {
    console.error('pedirReclamo', e)
    return { error: 'No se pudo pedir el control', campos }
  }
  revalidatePath('/atelier')
  return { ok: 'Listo: el admin lo va a revisar' }
}

// Solo el admin (T-04.2-31), leído de la base en el momento. Aprobar da dueñx (sube a un editorx, nunca baja) y saca el stub.
export async function resolverReclamo(id: string, aprobar: boolean): Promise<Resultado> {
  const uid = await usuarioId()
  if (!uid) return { error: SIN_SESION }
  if (!ID.test(id)) return { error: 'Reclamo inválido' }
  try {
    const { rows: u } = await pool.query<{ es_admin: boolean }>('SELECT es_admin FROM "user" WHERE id = $1', [uid])
    if (!u[0]?.es_admin) return { error: 'Solo el admin resuelve reclamos' }
    const error = await transaccion(async (c) => {
      const { rows } = await c.query<{ nodo_id: string; usuario_id: string }>(
        `UPDATE reclamos SET estado = $2, resuelto_por = $3, resuelto_en = now()
          WHERE id = $1 AND estado = 'pendiente' RETURNING nodo_id, usuario_id`,
        [id, aprobar ? 'aprobado' : 'rechazado', uid],
      )
      if (!rows[0]) return 'Este reclamo ya se resolvió'
      if (aprobar) {
        const { nodo_id, usuario_id } = rows[0]
        await c.query(
          `INSERT INTO permisos (usuario_id, nodo_id, rol, otorgado_por) VALUES ($1, $2, $3, $4)
           ON CONFLICT (usuario_id, nodo_id) DO UPDATE SET rol = EXCLUDED.rol, otorgado_por = EXCLUDED.otorgado_por
           WHERE permisos.rol = $5`,
          [usuario_id, nodo_id, DUENX, uid, EDITORX],
        )
        await c.query(
          'UPDATE nodos SET is_stub = false, updated_by = $2, updated_at = now() WHERE id = $1 AND borrado_en IS NULL',
          [nodo_id, uid],
        )
      }
      return null
    })
    if (error) return { error }
  } catch (e) {
    console.error('resolverReclamo', e)
    return { error: 'No se pudo resolver el reclamo' }
  }
  revalidatePath('/atelier')
  return { ok: aprobar ? 'Reclamo aprobado' : 'Reclamo rechazado' }
}

// Aceptar (VINC-04, AUTH-03): el único lugar donde se consume una invitación, siempre por POST (abrir el link no escribe nada:
// los bots de vista previa lo abren). El UPDATE condicional ... RETURNING es el uso único sin locks: dos Aceptar del mismo link,
// desde una o dos cuentas, dan el permiso una sola vez. No crea nodos: da un permiso sobre el nodo que ya existe.
export async function aceptarInvitacion(token: string) {
  const aca = `/invitacion/${encodeURIComponent(token)}`
  const uid = await usuarioId()
  if (!uid) redirect(aca, RedirectType.replace)
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) redirect(`${aca}?error=1`, RedirectType.replace)
  let nodo: string | null = null
  try {
    nodo = await transaccion(async (c) => {
      const { rows } = await c.query<{ nodo_id: string; rol: string; creada_por: string }>(
        `UPDATE invitaciones i SET usada_por = $2, usada_en = now()
          WHERE i.token_hash = $1 AND ${VIGENTE}
            AND EXISTS (SELECT 1 FROM nodos n WHERE n.id = i.nodo_id AND n.borrado_en IS NULL)
          RETURNING i.nodo_id, i.rol, i.creada_por`,
        [hashToken(token), uid],
      )
      const inv = rows[0]
      if (!inv) return null
      // Sube un editorx a dueñx; nunca baja a nadie.
      await c.query(
        `INSERT INTO permisos (usuario_id, nodo_id, rol, otorgado_por) VALUES ($1, $2, $3, $4)
         ON CONFLICT (usuario_id, nodo_id) DO UPDATE SET rol = EXCLUDED.rol, otorgado_por = EXCLUDED.otorgado_por
         WHERE permisos.rol = $5 AND EXCLUDED.rol = $6`,
        [uid, inv.nodo_id, inv.rol, inv.creada_por, EDITORX, DUENX],
      )
      if (inv.rol === DUENX) {
        await c.query('UPDATE nodos SET is_stub = false, updated_by = $2, updated_at = now() WHERE id = $1', [inv.nodo_id, uid])
      }
      return inv.nodo_id
    })
  } catch (e) {
    console.error('aceptarInvitacion', (e as Error)?.message) // nunca el token
  }
  if (!nodo) redirect(`${aca}?error=1`, RedirectType.replace)
  revalidatePath('/atelier')
  redirect(`/atelier?nodo=${encodeURIComponent(nodo)}`, RedirectType.replace)
}

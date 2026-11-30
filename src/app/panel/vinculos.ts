'use server'
// Vínculos desde el panel (D-56, D-61; VINC-01, VINC-02, VINC-05). Controlando los dos extremos (o siendo admin) el vínculo se
// crea directo; controlando uno solo, se crea una solicitud privada (solicitudes_vinculo, 006) dirigida al otro extremo
// (`para_nodo`), que no viaja en la topología hasta que se acepta. Mismo orden que acciones.ts: sesión → autorizar → validar →
// escribir. Los ids y el slug de la contraparte llegan del cliente: autorizar decide sobre lo que hay en la base.
import { revalidatePath } from 'next/cache'
import type { PoolClient } from 'pg'
import { usuarioId } from '../../lib/auth'
import { choca, pool, transaccion } from '../../lib/db'
import { autorizar, DUENX, EDITORX } from '../../lib/cuentas/autorizar'
import { erroresVinculo } from '../../lib/red/validar'

export type EstadoVinculo = { ok?: string; error?: string; campos?: Record<string, string> } | null

const ID = /^[\w-]{1,64}$/
const texto = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()

type Propuesto = { origen: string; destino: string; tipo_vinculo: string; rol: string | null; desde: string | null; hasta: string | null }

// D-61 (PERM-03): al quedar vigente un INTEGRA, lxs dueñx del integrante (origen) reciben editorx sobre la organización
// (destino) como filas explícitas con otorgado_por: se revocan sin tocar el vínculo, y autorizar nunca lee vinculos.
// DO NOTHING es lo que hace que un dueñx nunca se degrade a editorx.
async function otorgarPorIntegra(c: PoolClient, origen: string, destino: string, otorgadoPor: string) {
  await c.query(
    `INSERT INTO permisos (usuario_id, nodo_id, rol, otorgado_por)
     SELECT p.usuario_id, $2, $3, $4 FROM permisos p WHERE p.nodo_id = $1 AND p.rol = $5
     ON CONFLICT (usuario_id, nodo_id) DO NOTHING`,
    [origen, destino, EDITORX, otorgadoPor, DUENX],
  )
}

// Patrón 5 (VINC-05): volver a crear un vínculo borrado lo restaura (mismo id) en vez de chocar con vinculos_sin_duplicado.
// Devuelve false si ya estaba vigente. Un INTEGRA que queda vigente da el editorx de D-61 en la misma transacción (también si
// se creó directo, Decisión 2 de 04.2-05), pero solo si alguien que puede `otorgar` sobre la organización estuvo de acuerdo:
// `consienten` son quien actúa y, al aceptar, quien pidió. Si no, un editorx de la organización (que no otorga, D-55) podría
// dar editorx a cualquiera creando o aceptando un INTEGRA.
async function vincular(c: PoolClient, v: Propuesto, creadoPor: string, uid: string, consienten: string[]): Promise<boolean> {
  const { rowCount } = await c.query(
    `INSERT INTO vinculos (origen, destino, tipo_vinculo, rol, desde, hasta, created_by, updated_by, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())
     ON CONFLICT ON CONSTRAINT vinculos_sin_duplicado DO UPDATE
       SET borrado_en = NULL, desde = EXCLUDED.desde, hasta = EXCLUDED.hasta, updated_by = EXCLUDED.updated_by, updated_at = now()
     WHERE vinculos.borrado_en IS NOT NULL
     RETURNING id`,
    [v.origen, v.destino, v.tipo_vinculo, v.rol, v.desde, v.hasta, creadoPor, uid],
  )
  if (!rowCount) return false
  if (v.tipo_vinculo === 'INTEGRA') {
    for (const u of consienten) {
      if (await autorizar(c, u, v.destino, 'otorgar')) { await otorgarPorIntegra(c, v.origen, v.destino, uid); break }
    }
  }
  return true
}

export async function crearVinculo(_prev: EstadoVinculo, formData: FormData): Promise<EstadoVinculo> {
  const nodoId = texto(formData, 'nodoId')
  const campos = Object.fromEntries(['otro', 'sentido', 'tipo', 'rol', 'desde', 'hasta'].map((k) => [k, texto(formData, k)]))

  const uid = await usuarioId()
  if (!uid) return { error: 'Tu sesión venció, volvé a entrar', campos }
  if (!ID.test(nodoId)) return { error: 'Nodo inválido', campos }
  try {
    const { rows } = await pool.query<{ id: string; slug: string; label: string }>(
      'SELECT id, slug, label FROM nodos WHERE (id = $1 OR slug = $2) AND borrado_en IS NULL', [nodoId, campos.otro],
    )
    const este = rows.find((r) => r.id === nodoId)
    const otro = rows.find((r) => r.slug === campos.otro)
    if (!este) return { error: 'Ese nodo ya no existe', campos }
    if (!otro) return { error: `No encontramos un nodo con el nickname "${campos.otro}"`, campos }
    const [origen, destino] = campos.sentido === 'entra' ? [otro, este] : [este, otro]
    const v: Propuesto = {
      origen: origen.id, destino: destino.id, tipo_vinculo: campos.tipo, rol: campos.rol || null,
      desde: campos.desde || null, hasta: campos.hasta || null,
    }
    const errores = erroresVinculo({ ...v, rol: campos.rol, desde: campos.desde, hasta: campos.hasta })
    if (errores.length) return { error: errores.join(' · '), campos }

    const [a, b] = await Promise.all([autorizar(pool, uid, v.origen, 'vincular'), autorizar(pool, uid, v.destino, 'vincular')])
    if (!a && !b) return { error: 'No controlás ninguno de los dos nodos', campos }
    if (a && b) {
      if (!(await transaccion((c) => vincular(c, v, uid, uid, [uid])))) return { error: 'Ese vínculo ya existe', campos }
      revalidatePath('/panel')
      return { ok: 'Vínculo creado' }
    }

    // Uno solo: la solicitud va al extremo que no controla quien la pide (D-56).
    const para = a ? destino : origen
    const { rowCount } = await pool.query(
      `SELECT 1 FROM vinculos WHERE origen = $1 AND destino = $2 AND tipo_vinculo = $3 AND rol IS NOT DISTINCT FROM $4
          AND borrado_en IS NULL`,
      [v.origen, v.destino, v.tipo_vinculo, v.rol],
    )
    if (rowCount) return { error: 'Ese vínculo ya existe', campos }
    try {
      await pool.query(
        `INSERT INTO solicitudes_vinculo (origen, destino, tipo_vinculo, rol, desde, hasta, para_nodo, pedida_por)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [v.origen, v.destino, v.tipo_vinculo, v.rol, v.desde, v.hasta, para.id, uid],
      )
    } catch (e) {
      if (choca(e, 'solicitudes_una_pendiente')) return { error: 'Ya hay una solicitud pendiente igual', campos }
      throw e
    }
    revalidatePath('/panel')
    return { ok: `Solicitud enviada a quien controla ${para.label}` }
  } catch (e) {
    console.error('crearVinculo', e)
    return { error: 'No se pudo crear el vínculo', campos }
  }
}

// Borrado lógico (VINC-05): quien controla cualquiera de los dos extremos. Se usa con .bind(null, id) desde un form RSC.
export async function borrarVinculo(id: string): Promise<EstadoVinculo> {
  const uid = await usuarioId()
  if (!uid) return { error: 'Tu sesión venció, volvé a entrar' }
  if (!ID.test(id)) return { error: 'Vínculo inválido' }
  const { rows } = await pool.query<{ origen: string; destino: string }>(
    'SELECT origen, destino FROM vinculos WHERE id = $1 AND borrado_en IS NULL', [id],
  )
  if (!rows[0]) return { error: 'Ese vínculo ya no existe' }
  if (!(await autorizar(pool, uid, rows[0].origen, 'vincular')) && !(await autorizar(pool, uid, rows[0].destino, 'vincular'))) {
    return { error: 'No controlás ninguno de los dos nodos' }
  }
  await pool.query('UPDATE vinculos SET borrado_en = now(), updated_by = $2, updated_at = now() WHERE id = $1 AND borrado_en IS NULL', [id, uid])
  revalidatePath('/panel')
  return { ok: 'Vínculo borrado' }
}

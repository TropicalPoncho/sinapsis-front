'use server'
// Subida de imágenes (D-63): el navegador sube directo al bucket con una URL firmada; acá solo se autoriza antes de firmar y se
// verifica después. Mismo orden que acciones.ts: sesión → autorizar → validar → escribir.
import { revalidatePath } from 'next/cache'
import { usuarioId } from '../../lib/auth'
import { choca, ID, pool, transaccion } from '../../lib/db'
import { autorizar } from '../../lib/cuentas/autorizar'
import { esquemaDe, esquemaDeFicha, HTML } from '../../lib/red/detalle'
import type { BloqueDef } from '../../lib/red/detalle'
import { shapeVariado } from '../../lib/red/validar'
import bloquesJson from '../../lib/red/bloques.json'
import { claveNueva, claveOk, firma, LIMITES } from '../../lib/media/imagenes'
import { borrar, leer, presignarPut, r2Configurado } from '../../lib/media/r2'

const SIN_SESION = 'Tu sesión venció, volvé a entrar'
const SIN_PERMISO = 'No tenés permiso sobre este nodo'
const YA_ESTA = 'Esa imagen ya está guardada'

// Borrado de lo rechazado, en mejor esfuerzo: si falla queda una huérfana para el barrido.
const descartar = (clave: string) => borrar(clave).catch((e) => console.error('descartar imagen', e))
const guardada = async (clave: string) => !!(await pool.query('SELECT 1 FROM imagenes WHERE clave = $1', [clave])).rowCount

export async function pedirSubida(nodoId: string, tipo: string, bytes: number): Promise<{ url: string; clave: string } | { error: string }> {
  const uid = await usuarioId()
  if (!uid) return { error: SIN_SESION }
  if (!ID.test(nodoId) || !(await autorizar(pool, uid, nodoId, 'editar'))) return { error: SIN_PERMISO }
  const ext = Object.hasOwn(LIMITES.tipos, tipo) ? LIMITES.tipos[tipo] : undefined
  if (!ext) return { error: 'Solo JPG, PNG o WebP' }
  if (!Number.isInteger(bytes) || bytes < 1 || bytes > LIMITES.bytes) return { error: 'Cada imagen puede pesar hasta 5 MB' }
  if (!r2Configurado()) return { error: 'La subida de imágenes no está configurada' }
  const { rows } = await pool.query(
    `SELECT node_type, subtipo, metadata->'ficha' AS ficha, (SELECT count(*)::int FROM imagenes WHERE nodo_id = $1) AS cuantas
       FROM nodos WHERE id = $1 AND borrado_en IS NULL`, [nodoId])
  const n = rows[0]
  if (!n) return { error: 'Ese nodo ya no existe' }
  const porDefecto = esquemaDe(bloquesJson as Record<string, BloqueDef[]>, n.node_type, n.subtipo)
  if (!esquemaDeFicha(n.ficha ?? {}, porDefecto).some((b) => b.tipo === 'galeria')) return { error: 'Este nodo no tiene galería' }
  if (n.cuantas >= LIMITES.porNodo) return { error: 'Ya tiene 12 imágenes; borrá una para subir otra' }
  const clave = claveNueva(ext)
  return { url: await presignarPut(clave, tipo, bytes), clave }
}

export async function confirmarSubida(nodoId: string, clave: string, alt: string): Promise<{ ok: true } | { error: string }> {
  const uid = await usuarioId()
  if (!uid) return { error: SIN_SESION }
  if (!ID.test(nodoId) || !claveOk(clave)) return { error: 'Subida inválida' }
  // Sin permiso no se toca el bucket: sería una forma de borrar algo ajeno.
  if (!(await autorizar(pool, uid, nodoId, 'editar'))) return { error: SIN_PERMISO }
  // Las claves son públicas (van en la URL de la galería): una ya guardada no se borra nunca desde acá.
  if (await guardada(clave)) return { error: YA_ESTA }
  const rechazar = async (error: string) => { await descartar(clave); return { error } }

  const texto = String(alt ?? '').trim()
  if (texto.length > 120 || HTML.test(texto)) return rechazar('El texto alternativo va de 1 a 120 caracteres, sin HTML')
  const objeto = await leer(clave)
  if (!objeto) return { error: 'No se encontró la subida, probá de nuevo' }
  if (objeto.total > LIMITES.bytes) return rechazar('Cada imagen puede pesar hasta 5 MB')
  if (!clave.endsWith(`.${firma(objeto.bytes)}`)) return rechazar('El archivo no es una imagen JPG, PNG o WebP')

  try {
    const error = await transaccion(async (c) => {
      const { rowCount: vivo } = await c.query('SELECT 1 FROM nodos WHERE id = $1 AND borrado_en IS NULL FOR UPDATE', [nodoId])
      if (!vivo) return 'Ese nodo ya no existe'
      const { rowCount } = await c.query(
        `INSERT INTO imagenes (nodo_id, clave, alt, ranura, subida_por)
         SELECT $1, $2, $3, g, $4 FROM generate_series(0, 11) g
          WHERE NOT EXISTS (SELECT 1 FROM imagenes WHERE nodo_id = $1 AND ranura = g)
          ORDER BY g LIMIT 1`, [nodoId, clave, texto || null, uid])
      if (!rowCount) return 'Ya tiene 12 imágenes; borrá una para subir otra'
      // OBRA-06: sin principal, la primera subida pasa a ser la neurona.
      await c.query(
        `UPDATE nodos SET thumb = $2, viz_params = viz_params || '{"shape":"Image"}', updated_by = $3, updated_at = now()
          WHERE id = $1 AND thumb IS NULL`, [nodoId, clave, uid])
      return null
    })
    if (error) return rechazar(error)
  } catch (e) {
    if (choca(e, 'imagenes_clave_unica')) return { error: YA_ESTA }
    console.error('confirmarSubida', e)
    return rechazar('No se pudo guardar la imagen')
  }
  revalidatePath('/atelier')
  return { ok: true }
}

const YA_NO_ESTA = 'Esa imagen ya no está'

// Toda consulta por imagenId exige además el nodo autorizado: el id llega del cliente.
export async function fijarPrincipal(nodoId: string, imagenId: string): Promise<{ ok: true } | { error: string }> {
  const uid = await usuarioId()
  if (!uid) return { error: SIN_SESION }
  if (!ID.test(nodoId) || !ID.test(imagenId) || !(await autorizar(pool, uid, nodoId, 'editar'))) return { error: SIN_PERMISO }
  const { rowCount } = await pool.query(
    `UPDATE nodos n SET thumb = i.clave, viz_params = n.viz_params || '{"shape":"Image"}', updated_by = $3, updated_at = now()
       FROM imagenes i WHERE n.id = $1 AND n.borrado_en IS NULL AND i.id = $2 AND i.nodo_id = $1`, [nodoId, imagenId, uid])
  if (!rowCount) return { error: YA_NO_ESTA }
  revalidatePath('/atelier')
  return { ok: true }
}

export async function borrarImagen(nodoId: string, imagenId: string): Promise<{ ok: true } | { error: string }> {
  const uid = await usuarioId()
  if (!uid) return { error: SIN_SESION }
  if (!ID.test(nodoId) || !ID.test(imagenId) || !(await autorizar(pool, uid, nodoId, 'editar'))) return { error: SIN_PERMISO }
  const clave = await transaccion(async (c) => {
    const { rows: [n] } = await c.query(
      `SELECT thumb, node_type, viz_params->>'shape' AS shape FROM nodos WHERE id = $1 AND borrado_en IS NULL FOR UPDATE`, [nodoId])
    if (!n) return null
    const { rows: [fuera] } = await c.query('DELETE FROM imagenes WHERE id = $2 AND nodo_id = $1 RETURNING clave', [nodoId, imagenId])
    if (!fuera) return null
    if (n.thumb === fuera.clave) {
      const { rows: [otra] } = await c.query('SELECT clave FROM imagenes WHERE nodo_id = $1 ORDER BY creada_en, id LIMIT 1', [nodoId])
      // Sin imágenes, la forma Image quedaría vacía: se repone una del pool del tipo.
      const shape = !otra && n.shape === 'Image' ? shapeVariado(n.node_type, nodoId) : null
      await c.query(
        `UPDATE nodos SET thumb = $2, updated_by = $3, updated_at = now(),
                viz_params = CASE WHEN $4::text IS NULL THEN viz_params ELSE viz_params || jsonb_build_object('shape', $4::text) END
          WHERE id = $1`, [nodoId, otra?.clave ?? null, uid, shape])
    }
    return fuera.clave as string
  })
  if (!clave) return { error: YA_NO_ESTA }
  // ponytail: la base primero y el bucket en mejor esfuerzo. Techo: una huérfana si R2 falla; salida: scripts/r2/barrido.mjs.
  await descartar(clave)
  revalidatePath('/atelier')
  return { ok: true }
}

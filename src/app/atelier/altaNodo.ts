import 'server-only'
// Crear un nodo (D-55, PERM-01): cualquier persona con sesión, y queda dueñx en la misma transacción: si falla el permiso, no
// queda el nodo. El nickname (D-59) es el pedido si es válido y está libre (si está tomado, error: nunca se le da otro distinto
// del que pidió), o el derivado del label con sufijo -2, -3… hasta uno válido, no reservado y libre en nodos y slugs_anteriores.
// No es una Server Action: recibe la cuenta ya autenticada por quien llama.
import { choca, pool, transaccion } from '../../lib/db'
import { DUENX } from '../../lib/cuentas/autorizar'
import { topeAlcanzado } from '../../lib/cuentas/limites'
import { erroresNodo, vizParamsDe } from '../../lib/red/validar'
import { slugCandidato, slugValido } from '../../lib/red/slugs'
import { thumbOk } from '../../lib/red/detalle'
import { PREFIJO } from '../../lib/media/imagenes'

const TOMADO = 'Ese nickname ya está tomado'
export const libre = async (c: Pick<typeof pool, 'query'>, slug: string) =>
  !(await c.query('SELECT 1 FROM nodos WHERE slug = $1 UNION ALL SELECT 1 FROM slugs_anteriores WHERE slug = $1', [slug])).rowCount

export async function altaNodo(uid: string, campos: Record<string, string>): Promise<{ id: string } | { error: string }> {
  const {
    node_type: nodeType = '', subtipo = '', label = '', descripcion = '', fecha = '', disciplina = '', thumb = '', stub = '', shape, color,
  } = campos
  const slug = (campos.slug ?? '').trim()
  const id = crypto.randomUUID()
  try {
    const errores = erroresNodo({ node_type: nodeType, subtipo, label, descripcion_breve: descripcion, fecha, shape, color })
    if (fecha && !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) errores.push('La fecha tiene que ser AAAA-MM-DD')
    if (thumb && !thumbOk(thumb)) errores.push('La imagen tiene que ser una clave relativa en minúscula (por ejemplo obras/nudo.png)')
    const slugMal = slug && slugValido(slug)
    if (slugMal) errores.push(slugMal)
    if (subtipo.trim() && !(await pool.query('SELECT 1 FROM subtipos WHERE codigo = $1 AND node_type = $2', [subtipo, nodeType])).rowCount) {
      errores.push(`El subtipo "${subtipo}" no es de ${nodeType}`)
    }
    if (thumb.startsWith(PREFIJO)) errores.push('Un nodo nuevo todavía no tiene imágenes subidas')
    if (errores.length) return { error: errores.join(' · ') }
    const tope = await topeAlcanzado(pool, uid, 'nodos')
    if (tope) return { error: tope }

    const error = await transaccion(async (c) => {
      let final = slug
      if (slug && !(await libre(c, slug))) return TOMADO
      for (let i = 1; !slug; i++) {
        final = slugCandidato(label, i)
        if (!slugValido(final) && (await libre(c, final))) break
      }
      await c.query(
        `INSERT INTO nodos (id, node_type, subtipo, label, slug, descripcion_breve, thumb, viz_params, is_stub, fecha, disciplina,
                            created_by, updated_by, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $12, now())`,
        [id, nodeType, subtipo, label.trim(), final, descripcion.trim() || null, thumb || null,
          JSON.stringify(vizParamsDe(nodeType, id, { thumb, shape, color })), stub === 'on', fecha || null, disciplina.trim() || null, uid],
      )
      await c.query('INSERT INTO permisos (usuario_id, nodo_id, rol, otorgado_por) VALUES ($1, $2, $3, $1)', [uid, id, DUENX])
      return null
    })
    if (error) return { error }
  } catch (e) {
    if (choca(e, 'nodos_slug_unico')) return { error: TOMADO }
    console.error('crearNodo', e)
    return { error: 'No se pudo crear el nodo' }
  }
  return { id }
}

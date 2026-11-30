'use server'
// Server Actions del panel (D-55, D-62). Todo lo que escribe es una acción: Next compara Origin con Host (CSRF).
// Orden fijo en cada escritura: sesión → autorizar → validar → escribir → { ok } | { error }. El nodoId llega del
// cliente: es justo el vector de IDOR que cierra autorizar.
import { headers } from 'next/headers'
import { redirect, RedirectType } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { auth, usuarioId } from '../../lib/auth'
import { pool } from '../../lib/db'
import { autorizar } from '../../lib/cuentas/autorizar'
import { erroresNodo, SHAPES_VALIDAS } from '../../lib/red/validar'
import { thumbOk } from '../../lib/red/detalle'

// `campos` devuelve lo tipeado: React 19 resetea el form al terminar la acción y, con un error, se vuelve a mostrar.
export type Estado = { ok?: true; error?: string; campos?: Record<string, string> } | null

const ID = /^[\w-]{1,64}$/
// El panel ocupa una sola entrada del historial (Decisión 5 de 04.2-04): toda redirección es replace y conserva `desde`.
const alPanel = (fd: FormData) => redirect(fd.get('desde') === 'red' ? '/panel?desde=red' : '/panel', RedirectType.replace)

// Login por Server Action, sin cliente de Better Auth en el navegador: nextCookies() reenvía la cookie de estado del OAuth.
// callbackURL fijo (T-04.2-06): no sale del cliente.
export async function entrarConGoogle() {
  const { url } = await auth.api.signInSocial({
    body: { provider: 'google', callbackURL: '/panel', errorCallbackURL: '/panel' },
    headers: await headers(),
  })
  if (!url) redirect('/panel?error=1', RedirectType.replace)
  redirect(url)
}

export async function cerrarSesion(formData: FormData) {
  await auth.api.signOut({ headers: await headers() })
  alPanel(formData)
}

const texto = (fd: FormData, k: string) => String(fd.get(k) ?? '')

export async function guardarNodo(_prev: Estado, formData: FormData): Promise<Estado> {
  const nodoId = texto(formData, 'nodoId')
  const version = texto(formData, 'version')
  const campos = Object.fromEntries(
    ['label', 'descripcion', 'subtipo', 'fecha', 'disciplina', 'thumb', 'color', 'shape'].map((k) => [k, texto(formData, k)]),
  )
  const { label, descripcion, subtipo, fecha, disciplina, thumb, color, shape } = campos

  const uid = await usuarioId()
  if (!uid) return { error: 'Tu sesión venció, volvé a entrar', campos }
  if (!ID.test(nodoId)) return { error: 'Nodo inválido', campos }
  try {
    if (!(await autorizar(pool, uid, nodoId, 'editar'))) return { error: 'No tenés permiso sobre este nodo', campos }
    // El node_type sale de la base, nunca del form: no se edita desde el panel (Decisión 1 de 04.2-04).
    const { rows } = await pool.query<{ node_type: string }>('SELECT node_type FROM nodos WHERE id = $1 AND borrado_en IS NULL', [nodoId])
    if (!rows[0]) return { error: 'Ese nodo ya no existe', campos }
    const nodeType = rows[0].node_type

    // Mismas reglas que el import (D-58); la base (CHECKs, FK de subtipo) sigue siendo la última red.
    const errores = erroresNodo({ node_type: nodeType, subtipo, label, descripcion_breve: descripcion, fecha, shape, color })
    // type="date" manda AAAA-MM-DD; Date.parse acepta formas que Postgres no, y eso sería un error ilegible.
    if (fecha && !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) errores.push('La fecha tiene que ser AAAA-MM-DD')
    if (!SHAPES_VALIDAS.has(shape) || !color) errores.push('Elegí un color y una forma')
    if (thumb && !thumbOk(thumb)) errores.push('La imagen tiene que ser una clave relativa en minúscula (por ejemplo obras/nudo.png)')
    if (subtipo.trim()) {
      const { rowCount } = await pool.query('SELECT 1 FROM subtipos WHERE codigo = $1 AND node_type = $2', [subtipo, nodeType])
      if (!rowCount) errores.push(`El subtipo "${subtipo}" no es de ${nodeType}`)
    }
    if (errores.length) return { error: errores.join(' · '), campos }

    // Compare-and-set (D-62): updated_at como texto, porque pg lo pasa a Date con milisegundos y comparar una Date
    // perdería los microsegundos (todo guardado daría conflicto). Versión vacía = el nodo nunca se editó (NULL).
    // viz_params: solo color y forma; speed, noise y seed quedan como estaban (el CHECK de escalares es la última red).
    const { rowCount } = await pool.query(
      `UPDATE nodos SET label = $2, descripcion_breve = $3, subtipo = $4, fecha = $5, disciplina = $6, thumb = $7,
              viz_params = viz_params || jsonb_build_object('color', $8::text, 'shape', $9::text),
              updated_by = $10, updated_at = now()
        WHERE id = $1 AND borrado_en IS NULL AND updated_at::text IS NOT DISTINCT FROM NULLIF($11, '')`,
      [nodoId, label.trim(), descripcion.trim() || null, subtipo, fecha || null, disciplina.trim() || null, thumb || null,
        color, shape, uid, version],
    )
    if (!rowCount) return { error: 'Otra persona cambió esto, recargá', campos }
  } catch (e) {
    console.error('guardarNodo', e)
    return { error: 'No se pudo guardar', campos }
  }
  // El RSC se vuelve a renderizar con el valor y la versión nuevos: el segundo guardado no choca consigo mismo.
  revalidatePath('/panel')
  return { ok: true }
}

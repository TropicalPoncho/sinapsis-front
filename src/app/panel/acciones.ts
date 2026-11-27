'use server'
// Server Actions del panel (D-55, D-62). Todo lo que escribe es una acción: Next compara Origin con Host (CSRF).
// Orden fijo en cada escritura: sesión → autorizar → validar → escribir → { ok } | { error }. El nodoId llega del
// cliente: es justo el vector de IDOR que cierra autorizar.
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { auth, usuarioId } from '../../lib/auth'
import { pool } from '../../lib/db'
import { autorizar } from '../../lib/cuentas/autorizar'

export type Estado = { ok?: true; error?: string; campos?: { descripcion: string } } | null

// Login por Server Action, sin cliente de Better Auth en el navegador: nextCookies() reenvía la cookie de estado del OAuth.
// callbackURL fijo (T-04.2-06): no sale del cliente.
export async function entrarConGoogle() {
  const { url } = await auth.api.signInSocial({
    body: { provider: 'google', callbackURL: '/panel', errorCallbackURL: '/panel' },
    headers: await headers(),
  })
  if (!url) redirect('/panel?error=1')
  redirect(url)
}

export async function cerrarSesion() {
  await auth.api.signOut({ headers: await headers() })
  redirect('/panel')
}

export async function guardarNodo(_prev: Estado, formData: FormData): Promise<Estado> {
  const nodoId = String(formData.get('nodoId') ?? '')
  const version = String(formData.get('version') ?? '')
  const descripcion = String(formData.get('descripcion') ?? '')
  const campos = { descripcion }

  const uid = await usuarioId()
  if (!uid) return { error: 'Tu sesión venció, volvé a entrar', campos }
  if (!/^[\w-]{1,64}$/.test(nodoId)) return { error: 'Nodo inválido', campos }
  try {
    if (!(await autorizar(pool, uid, nodoId, 'editar'))) return { error: 'No tenés permiso sobre este nodo', campos }
    const texto = descripcion.trim() || null
    // DATA-08: mismo tope que el CHECK nodos_descripcion_breve_200, que la frena igual si llegara.
    if (texto && texto.length > 200) return { error: 'La descripción breve tiene como máximo 200 caracteres', campos }
    // Compare-and-set (D-62): updated_at como texto, porque pg lo pasa a Date con milisegundos y comparar una Date
    // perdería los microsegundos (todo guardado daría conflicto). Versión vacía = el nodo nunca se editó (NULL).
    const { rowCount } = await pool.query(
      `UPDATE nodos SET descripcion_breve = $2, updated_by = $3, updated_at = now()
        WHERE id = $1 AND borrado_en IS NULL AND updated_at::text IS NOT DISTINCT FROM NULLIF($4, '')
        RETURNING updated_at::text`,
      [nodoId, texto, uid, version],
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

'use server'
// Server Actions del panel (D-55, D-62). Todo lo que escribe es una acción: Next compara Origin con Host (CSRF).
// Orden fijo en cada escritura: sesión → autorizar → validar → escribir → { ok } | { error }. El nodoId llega del
// cliente: es justo el vector de IDOR que cierra autorizar.
import { cookies, headers } from 'next/headers'
import { parseSetCookieHeader, toCookieOptions } from 'better-auth/cookies'
import { redirect, RedirectType } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { auth, usuarioId } from '../../lib/auth'
import { choca, ID, pool, transaccion } from '../../lib/db'
import { autorizar, DUENX } from '../../lib/cuentas/autorizar'
import { topeAlcanzado } from '../../lib/cuentas/limites'
import { destinoEntradaValido } from '../../lib/cuentas/invitacion'
import { emailValido } from '../../lib/cuentas/csvEmails'
import { CONTROLES, erroresNodo, escalaresDe, SHAPES_VALIDAS, vizParamsDe } from '../../lib/red/validar'
import { slugCandidato, slugValido } from '../../lib/red/slugs'
import { esquemaDe, esquemaDeFicha, HTML, horarioOk, thumbOk, validarDetalle } from '../../lib/red/detalle'
import type { BloqueDef } from '../../lib/red/detalle'
import bloquesJson from '../../lib/red/bloques.json'
import { validarCrecimiento } from '../../lib/crecimiento/config'
import { PREFIJO } from '../../lib/media/imagenes'

// `campos` devuelve lo tipeado: React 19 resetea el form al terminar la acción y, con un error, se vuelve a mostrar.
export type Estado = { ok?: true; error?: string; campos?: Record<string, string> } | null

// El panel ocupa una sola entrada del historial (Decisión 5 de 04.2-04): toda redirección es replace y conserva `desde`.
const alPanel = (fd: FormData) => redirect(fd.get('desde') === 'red' ? '/atelier?desde=red' : '/atelier', RedirectType.replace)

// Login por Server Action, sin cliente de Better Auth en el navegador: nextCookies() reenvía la cookie de estado del OAuth.
// El destino sale del form pero solo puede ser /atelier o una invitación (destinoEntradaValido, T-04.2-28); el hook de auth.ts lee
// la invitación de ese mismo callbackURL.
const destinoDe = (fd: FormData) => {
  const cb = fd.get('callbackURL')
  return destinoEntradaValido(cb) ? cb : '/atelier'
}

export async function entrarConGoogle(formData: FormData) {
  const destino = destinoDe(formData)
  const { url } = await auth.api.signInSocial({
    body: { provider: 'google', callbackURL: destino, errorCallbackURL: destino },
    headers: await headers(),
  })
  if (!url) redirect(con(destino, 'error=1'), RedirectType.replace)
  redirect(url)
}

// El destino de /conectar ya trae query.
const con = (destino: string, extra: string) => destino + (destino.includes('?') ? '&' : '?') + extra

const texto = (fd: FormData, k: string) => String(fd.get(k) ?? '')
const emailDe = (fd: FormData) => {
  const e = texto(fd, 'email').trim()
  return emailValido(e) ? e : null
}

// Va por auth.handler y no por auth.api porque el rate limit de Better Auth (storage 'database') solo corre en el router HTTP:
// así la Server Action no lo saltea (T-04.2-27). La IP sale de los mismos headers. La cookie de sesión hay que copiarla a mano:
// nextCookies() no actúa sobre lo que entra por el router.
async function llamarAuth(ruta: string, body: Record<string, unknown>): Promise<boolean> {
  try {
    const h = new Headers(await headers())
    h.set('content-type', 'application/json')
    h.delete('content-length')
    const r = await auth.handler(new Request(new URL('/api/auth' + ruta, process.env.BETTER_AUTH_URL), {
      method: 'POST', headers: h, body: JSON.stringify(body),
    }))
    if (!r.ok) console.error(ruta, r.status)
    const jar = await cookies()
    parseSetCookieHeader(r.headers.get('set-cookie') ?? '').forEach((c, nombre) => jar.set(nombre, c.value, toCookieOptions(c)))
    return r.ok
  } catch (e) {
    console.error(ruta, e)
    return false
  }
}

// Entrar y crear cuenta (D-68). El error es fijo: no dice si el email existe.
export async function entrarConClave(formData: FormData) {
  const destino = destinoDe(formData)
  const email = emailDe(formData)
  const ok = !!email && await llamarAuth('/sign-in/email', { email, password: texto(formData, 'clave') })
  redirect(ok ? destino : con(destino, 'modo=entrar&error=clave'), RedirectType.replace)
}

export async function crearCuenta(formData: FormData) {
  const destino = destinoDe(formData)
  const email = emailDe(formData)
  const nombre = texto(formData, 'nombre').trim()
  // El hook de auth.ts exige que callbackURL sea una invitación vigente.
  const ok = !!email && !!nombre && nombre.length <= 80 && !HTML.test(nombre)
    && await llamarAuth('/sign-up/email', { email, name: nombre, password: texto(formData, 'clave'), callbackURL: destino })
  redirect(ok ? destino : con(destino, 'error=cuenta'), RedirectType.replace)
}

// Siempre la misma respuesta, exista o no la cuenta (sin enumeración).
export async function pedirRecuperacion(formData: FormData) {
  const email = emailDe(formData)
  if (email) await llamarAuth('/request-password-reset', { email, redirectTo: '/recuperar' })
  redirect('/recuperar?enviado=1', RedirectType.replace)
}

export async function cambiarClave(formData: FormData) {
  const token = texto(formData, 'token')
  const ok = await llamarAuth('/reset-password', { token, newPassword: texto(formData, 'clave') })
  redirect(ok ? '/atelier?clave=lista' : '/recuperar?error=1', RedirectType.replace)
}

export async function cerrarSesion(formData: FormData) {
  await auth.api.signOut({ headers: await headers() })
  alPanel(formData)
}

export async function guardarNodo(_prev: Estado, formData: FormData): Promise<Estado> {
  const nodoId = texto(formData, 'nodoId')
  const version = texto(formData, 'version')
  const campos = Object.fromEntries(
    ['label', 'descripcion', 'subtipo', 'fecha', 'disciplina', 'thumb', 'color', 'shape', ...CONTROLES.map((c) => c.clave)].map((k) => [k, texto(formData, k)]),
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
    if (shape === 'Image' && !thumb) errores.push('La forma Image necesita una imagen')
    if (thumb.startsWith(PREFIJO) && !(await pool.query('SELECT 1 FROM imagenes WHERE nodo_id = $1 AND clave = $2', [nodoId, thumb])).rowCount) {
      errores.push('Esa imagen no es una de las subidas de este nodo; elegí la principal en Imágenes')
    }
    if (errores.length) return { error: errores.join(' · '), campos }

    // Compare-and-set (D-62): updated_at como texto, porque pg lo pasa a Date con milisegundos y comparar una Date
    // perdería los microsegundos (todo guardado daría conflicto). Versión vacía = el nodo nunca se editó (NULL).
    // viz_params: color, forma y los controles de esa forma (dentro de rango); noise, seed y lo demás quedan como estaban.
    const { rowCount } = await pool.query(
      `UPDATE nodos SET label = $2, descripcion_breve = $3, subtipo = $4, fecha = $5, disciplina = $6, thumb = $7,
              viz_params = viz_params || $8::jsonb,
              updated_by = $9, updated_at = now()
        WHERE id = $1 AND borrado_en IS NULL AND updated_at::text IS NOT DISTINCT FROM NULLIF($10, '')`,
      [nodoId, label.trim(), descripcion.trim() || null, subtipo, fecha || null, disciplina.trim() || null, thumb || null,
        JSON.stringify({ color, shape, ...escalaresDe(shape, campos) }), uid, version],
    )
    if (!rowCount) return { error: 'Otra persona cambió esto, recargá', campos }
  } catch (e) {
    console.error('guardarNodo', e)
    return { error: 'No se pudo guardar', campos }
  }
  // El RSC se vuelve a renderizar con el valor y la versión nuevos: el segundo guardado no choca consigo mismo.
  revalidatePath('/atelier')
  return { ok: true }
}

const TOMADO = 'Ese nickname ya está tomado'
const libre = async (c: Pick<typeof pool, 'query'>, slug: string) =>
  !(await c.query('SELECT 1 FROM nodos WHERE slug = $1 UNION ALL SELECT 1 FROM slugs_anteriores WHERE slug = $1', [slug])).rowCount

// Crear un nodo (D-55, PERM-01): cualquier persona con sesión, y queda dueñx en la misma transacción: si falla el permiso, no
// queda el nodo. El nickname (D-59) es el pedido si es válido y está libre (si está tomado, error: nunca se le da otro distinto
// del que pidió), o el derivado del label con sufijo -2, -3… hasta uno válido, no reservado y libre en nodos y slugs_anteriores.
export async function crearNodo(_prev: Estado, formData: FormData): Promise<Estado> {
  const campos = Object.fromEntries(
    ['node_type', 'subtipo', 'label', 'descripcion', 'slug', 'fecha', 'disciplina', 'thumb', 'stub'].map((k) => [k, texto(formData, k)]),
  )
  const { node_type: nodeType, subtipo, label, descripcion, fecha, disciplina, thumb } = campos
  const slug = campos.slug.trim()

  const uid = await usuarioId()
  if (!uid) return { error: 'Tu sesión venció, volvé a entrar', campos }
  const id = crypto.randomUUID()
  try {
    const errores = erroresNodo({ node_type: nodeType, subtipo, label, descripcion_breve: descripcion, fecha })
    if (fecha && !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) errores.push('La fecha tiene que ser AAAA-MM-DD')
    if (thumb && !thumbOk(thumb)) errores.push('La imagen tiene que ser una clave relativa en minúscula (por ejemplo obras/nudo.png)')
    const slugMal = slug && slugValido(slug)
    if (slugMal) errores.push(slugMal)
    if (subtipo.trim() && !(await pool.query('SELECT 1 FROM subtipos WHERE codigo = $1 AND node_type = $2', [subtipo, nodeType])).rowCount) {
      errores.push(`El subtipo "${subtipo}" no es de ${nodeType}`)
    }
    if (thumb.startsWith(PREFIJO)) errores.push('Un nodo nuevo todavía no tiene imágenes subidas')
    if (errores.length) return { error: errores.join(' · '), campos }
    const tope = await topeAlcanzado(pool, uid, 'nodos')
    if (tope) return { error: tope, campos }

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
          JSON.stringify(vizParamsDe(nodeType, id, { thumb })), campos.stub === 'on', fecha || null, disciplina.trim() || null, uid],
      )
      await c.query('INSERT INTO permisos (usuario_id, nodo_id, rol, otorgado_por) VALUES ($1, $2, $3, $1)', [uid, id, DUENX])
      return null
    })
    if (error) return { error, campos }
  } catch (e) {
    if (choca(e, 'nodos_slug_unico')) return { error: TOMADO, campos }
    console.error('crearNodo', e)
    return { error: 'No se pudo crear el nodo', campos }
  }
  redirect(`/atelier?nodo=${id}${formData.get('desde') === 'red' ? '&desde=red' : ''}`, RedirectType.replace)
}

// Cambiar el nickname (DATA-12): acción `editar`, así que también editorx. El viejo queda en slugs_anteriores para este nodo
// (redirige y nadie más lo toma); volver a uno propio anterior vale. La versión se compara con la fila bloqueada (FOR UPDATE),
// antes de escribir nada: equivale a la condición en el UPDATE y no obliga a lanzar para deshacer. La carrera entre dos
// renombres al mismo slug viejo es el ponytail de 005_slugs.sql.
export async function renombrarSlug(_prev: Estado, formData: FormData): Promise<Estado> {
  const nodoId = texto(formData, 'nodoId')
  const version = texto(formData, 'version')
  const slug = texto(formData, 'slug').trim()
  const campos = { slug }

  const uid = await usuarioId()
  if (!uid) return { error: 'Tu sesión venció, volvé a entrar', campos }
  if (!ID.test(nodoId)) return { error: 'Nodo inválido', campos }
  const invalido = slugValido(slug)
  if (invalido) return { error: invalido, campos }
  try {
    if (!(await autorizar(pool, uid, nodoId, 'editar'))) return { error: 'No tenés permiso sobre este nodo', campos }
    const error = await transaccion(async (c) => {
      const { rows } = await c.query<{ slug: string; version: string | null }>(
        'SELECT slug, updated_at::text AS version FROM nodos WHERE id = $1 AND borrado_en IS NULL FOR UPDATE', [nodoId],
      )
      if (!rows[0]) return 'Ese nodo ya no existe'
      if ((rows[0].version ?? '') !== version) return 'Otra persona cambió esto, recargá'
      if (rows[0].slug === slug) return null
      if ((await c.query('SELECT 1 FROM slugs_anteriores WHERE slug = $1 AND nodo_id <> $2', [slug, nodoId])).rowCount) return TOMADO
      await c.query('DELETE FROM slugs_anteriores WHERE slug = $1 AND nodo_id = $2', [slug, nodoId])
      await c.query('INSERT INTO slugs_anteriores (slug, nodo_id) VALUES ($1, $2) ON CONFLICT (slug) DO NOTHING', [rows[0].slug, nodoId])
      await c.query('UPDATE nodos SET slug = $2, updated_by = $3, updated_at = now() WHERE id = $1', [nodoId, slug, uid])
      return null
    })
    if (error) return { error, campos }
  } catch (e) {
    if (choca(e, 'nodos_slug_unico')) return { error: TOMADO, campos }
    console.error('renombrarSlug', e)
    return { error: 'No se pudo cambiar el nickname', campos }
  }
  revalidatePath('/atelier')
  return { ok: true }
}

// Lo tipeado en un form, para devolverlo con el error (sin los campos internos de React).
const tipeado = (fd: FormData) =>
  Object.fromEntries([...fd].filter((e): e is [string, string] => typeof e[1] === 'string' && !e[0].startsWith('$')))

// Ficha por bloques (D-58): el mismo borde que el import (validarDetalle + horarioOk), sin descartes. Los nombres de campo los arma
// FormFicha: `b:<id>` (texto, video), `b:<id>:<i>:etiqueta|url` (enlaces), `entradas:*`, `horario`.
export async function guardarFicha(_prev: Estado, formData: FormData): Promise<Estado> {
  const nodoId = texto(formData, 'nodoId')
  const version = texto(formData, 'version')
  const campos = tipeado(formData)
  const v = (k: string) => (campos[k] ?? '').trim()

  const uid = await usuarioId()
  if (!uid) return { error: 'Tu sesión venció, volvé a entrar', campos }
  if (!ID.test(nodoId)) return { error: 'Nodo inválido', campos }
  try {
    if (!(await autorizar(pool, uid, nodoId, 'editar'))) return { error: 'No tenés permiso sobre este nodo', campos }
    const { rows } = await pool.query<{ node_type: string; subtipo: string; ficha: Record<string, unknown> | null }>(
      `SELECT node_type, subtipo, metadata->'ficha' AS ficha FROM nodos WHERE id = $1 AND borrado_en IS NULL`, [nodoId],
    )
    const n = rows[0]
    if (!n) return { error: 'Ese nodo ya no existe', campos }
    // Un área es una neurona navegable, no contenido (misma regla que el import de fichas.json).
    if (n.node_type === 'AGRUPACION') return { error: 'Un área no tiene ficha', campos }
    const ficha = n.ficha ?? {}
    const descartes: string[] = []
    const porDefecto = esquemaDe(bloquesJson as Record<string, BloqueDef[]>, n.node_type, n.subtipo)

    // Solo las claves no vacías: un bloque sin contenido no se guarda.
    const contenido: Record<string, unknown> = {}
    for (const def of esquemaDeFicha(ficha, porDefecto, descartes)) {
      const k = `b:${def.id}`
      if (def.tipo === 'texto' || def.tipo === 'video') { if (v(k)) contenido[def.id] = v(k); continue }
      // La galería ya no se edita a mano (se sube en Imágenes): una legada de metadata se conserva tal cual.
      if (def.tipo === 'galeria') {
        const previa = (ficha.contenido as Record<string, unknown> | undefined)?.[def.id]
        if (previa !== undefined) contenido[def.id] = previa
        continue
      }
      const filas = []
      for (let i = 0; i < 10; i++) {
        const x = v(`${k}:${i}:etiqueta`), y = v(`${k}:${i}:url`)
        if (x || y) filas.push({ etiqueta: x, url: y })
      }
      if (filas.length) contenido[def.id] = filas
    }
    const entradas = Object.fromEntries(['texto', 'url', 'etiqueta'].flatMap((k) => (v(`entradas:${k}`) ? [[k, v(`entradas:${k}`)]] : [])))
    const nuevo = {
      contenido,
      ...(n.node_type === 'EVENTO' && Object.keys(entradas).length > 0 && { entradas }),
      ...(n.node_type === 'EVENTO' && v('horario') && { horario: v('horario') }),
    }
    validarDetalle({ ficha: { ...(ficha.bloques !== undefined && { bloques: ficha.bloques }), ...nuevo } }, porDefecto, descartes)
    if (nuevo.horario !== undefined && !horarioOk(nuevo.horario)) descartes.push('horario: debe ser un texto de 1 a 40 sin HTML')
    if (descartes.length) return { error: descartes.join(' · '), campos }

    // Se restan solo contenido, entradas y horario y se suman los nuevos: crecimiento (D-52), el override de bloques y el
    // metadata legado nunca entran a este UPDATE (prohibición DATA-13 de 04.2-04).
    const { rowCount } = await pool.query(
      `UPDATE nodos SET metadata = jsonb_set(metadata, '{ficha}',
              (COALESCE(metadata->'ficha', '{}'::jsonb) - 'contenido' - 'entradas' - 'horario') || $2::jsonb, true),
              updated_by = $3, updated_at = now()
        WHERE id = $1 AND borrado_en IS NULL AND updated_at::text IS NOT DISTINCT FROM NULLIF($4, '')`,
      [nodoId, JSON.stringify(nuevo), uid, version],
    )
    if (!rowCount) return { error: 'Otra persona cambió esto, recargá', campos }
  } catch (e) {
    console.error('guardarFicha', e)
    return { error: 'No se pudo guardar', campos }
  }
  revalidatePath('/atelier')
  return { ok: true }
}

const entero = (s: string) => (/^\d{1,10}$/.test(s) ? Number(s) : NaN)

// Configuración del crecimiento (D-52, D-58): solo el admin, nunca alcanza ser dueñx (Decisión 3 de 04.2-04). Las raíces vienen de la
// base: sumar participantes se decide en otra fase. El algoritmo solo puede ser uno de ALGORITMOS (lo exige validarCrecimiento).
export async function guardarCrecimiento(_prev: Estado, formData: FormData): Promise<Estado> {
  const nodoId = texto(formData, 'nodoId')
  const version = texto(formData, 'version')
  const campos = tipeado(formData)

  const uid = await usuarioId()
  if (!uid) return { error: 'Tu sesión venció, volvé a entrar', campos }
  if (!ID.test(nodoId)) return { error: 'Nodo inválido', campos }
  try {
    const { rows: u } = await pool.query<{ es_admin: boolean }>('SELECT es_admin FROM "user" WHERE id = $1', [uid])
    if (!u[0]?.es_admin) return { error: 'Solo el admin cambia el crecimiento', campos }
    const { rows } = await pool.query<{ c: { raices?: unknown } | null }>(
      `SELECT metadata #> '{ficha,crecimiento}' AS c FROM nodos WHERE id = $1 AND borrado_en IS NULL`, [nodoId],
    )
    if (!rows[0]?.c) return { error: 'Este nodo no tiene crecimiento', campos }
    const descartes: string[] = []
    const config = validarCrecimiento({
      semilla: entero(campos.semilla ?? ''), algoritmo: campos.algoritmo, inicio: campos.inicio?.trim(), fin: campos.fin?.trim(),
      n: entero(campos.n ?? ''), raices: rows[0].c.raices,
    }, descartes)
    if (!config) return { error: descartes.join(' · '), campos }
    const { rowCount } = await pool.query(
      `UPDATE nodos SET metadata = jsonb_set(metadata, '{ficha,crecimiento}', $2::jsonb), updated_by = $3, updated_at = now()
        WHERE id = $1 AND borrado_en IS NULL AND metadata #> '{ficha,crecimiento}' IS NOT NULL
          AND updated_at::text IS NOT DISTINCT FROM NULLIF($4, '')`,
      [nodoId, JSON.stringify(config), uid, version],
    )
    if (!rowCount) return { error: 'Otra persona cambió esto, recargá', campos }
  } catch (e) {
    console.error('guardarCrecimiento', e)
    return { error: 'No se pudo guardar', campos }
  }
  revalidatePath('/atelier')
  return { ok: true }
}

// Borrado lógico (D-55, D-62, DATA-13): solo dueñx o admin (autorizar 'borrar' excluye a editorx). El nodo y todos sus vínculos
// quedan con borrado_en en la misma transacción: la topología sigue siendo dos SELECT planos y no viaja ningún vínculo colgado.
// ponytail: sin "restaurar" en la UI; restaurar es un UPDATE a mano del admin. Salida: un botón si el dueño lo pide.
export async function borrarNodo(_prev: Estado, formData: FormData): Promise<Estado> {
  const nodoId = texto(formData, 'nodoId')
  const version = texto(formData, 'version')

  const uid = await usuarioId()
  if (!uid) return { error: 'Tu sesión venció, volvé a entrar' }
  if (!ID.test(nodoId)) return { error: 'Nodo inválido' }
  try {
    if (!(await autorizar(pool, uid, nodoId, 'borrar'))) return { error: 'Solo quien es dueñx del nodo puede borrarlo' }
    const borrado = await transaccion(async (c) => {
      const { rowCount } = await c.query(
        `UPDATE nodos SET borrado_en = now(), updated_by = $2, updated_at = now()
          WHERE id = $1 AND borrado_en IS NULL AND updated_at::text IS NOT DISTINCT FROM NULLIF($3, '')`,
        [nodoId, uid, version],
      )
      if (!rowCount) return false
      await c.query(
        `UPDATE vinculos SET borrado_en = now(), updated_by = $2, updated_at = now()
          WHERE (origen = $1 OR destino = $1) AND borrado_en IS NULL`,
        [nodoId, uid],
      )
      return true
    })
    if (!borrado) return { error: 'Otra persona cambió esto, recargá' }
  } catch (e) {
    console.error('borrarNodo', e)
    return { error: 'No se pudo borrar' }
  }
  revalidatePath('/atelier')
  return alPanel(formData)
}

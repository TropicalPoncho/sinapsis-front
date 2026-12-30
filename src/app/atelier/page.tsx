// Panel privado (D-60, UI-23): overlay sobre el canvas persistente, que sigue montado debajo (layout.tsx). Entrar es un <Link> desde
// la red (`?desde=red`) y salir es Cerrar (Atrás); adentro todo Link y todo redirect es replace: el panel ocupa una sola entrada del
// historial (Decisión 5 de 04.2-04). Nunca se usa el navegar del Shell.
import Link from 'next/link'
import { usuarioId } from '../../lib/auth'
import { ID, pool } from '../../lib/db'
import { autorizar, DUENX, EDITORX } from '../../lib/cuentas/autorizar'
import { CONTROLES, SHAPES_VALIDAS } from '../../lib/red/validar'
import { esquemaDe, esquemaDeFicha } from '../../lib/red/detalle'
import type { BloqueDef } from '../../lib/red/detalle'
import bloquesJson from '../../lib/red/bloques.json'
import { validarCrecimiento } from '../../lib/crecimiento/config'
import { cerrarSesion } from './acciones'
import Entrar from './Entrar'
import Cerrar from './Cerrar'
import Conectadas from './Conectadas'
import FormNodo, { FormCrear, FormSlug } from './FormNodo'
import type { Subtipo } from './FormNodo'
import FormVinculo from './FormVinculo'
import Buscador from './Buscador'
import { ACCION, FILA, NOMBRE_TIPO, NOMBRE_VINCULO } from './estilos'
import { POR_PAGINA } from '../../lib/red/busqueda'
import type { ReactNode } from 'react'
import { aceptarSolicitud, borrarVinculo, cancelarSolicitud, quitarPermiso, rechazarSolicitud } from './vinculos'
import { FormCrecimiento, FormFicha } from './FormFicha'
import Imagenes from './Imagenes'
import type { Imagen } from './Imagenes'
import { r2Configurado } from '../../lib/media/r2'
import { FormInvitacion, FormReclamo } from './FormInvitacion'
import { resolverReclamo, revocarInvitacion } from './invitaciones'
import TablaInvitaciones, { ImportarCsv } from './TablaInvitaciones'
import type { FilaAlta } from './TablaInvitaciones'

export const dynamic = 'force-dynamic'

// Un form RSC ignora lo que devuelve su acción (React la tipa como void): en el panel la respuesta es la lista revalidada. El
// { ok | error } de las acciones de vinculos.ts sirve a quien las llama directo.
const enForm = (accion: () => Promise<unknown>) => accion as () => Promise<void>

type Params = {
  seccion?: string; nodo?: string; solapa?: string; pagina?: string; paginaPedidas?: string; paginaReclamos?: string; paginaAltas?: string
  error?: string; desde?: string; clave?: string; estado?: string
}
type Seccion = 'nodos' | 'solicitudes' | 'invitaciones' | 'admin'
type ClavePagina = 'pagina' | 'paginaPedidas' | 'paginaReclamos' | 'paginaAltas'
// Todo link del panel conserva la sección y `desde` (el panel ocupa una sola entrada del historial).
type Href = (cambios: Params) => string

const armarHref = (deRed: boolean): Href => (cambios) => {
  const q = new URLSearchParams(Object.entries(cambios).filter(([k, v]) => v && k !== 'desde') as [string, string][])
  if (deRed) q.set('desde', 'red')
  return `/atelier?${q}`
}

export default async function Atelier({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams
  const uid = await usuarioId()
  const deRed = params.desde === 'red'
  return (
    <div className="atelier fixed inset-0 z-50 overflow-y-auto bg-[#0d0d10] text-white [color-scheme:dark] [font-family:Gotham,sans-serif]">
      {uid ? <ConSesion uid={uid} params={params} deRed={deRed} /> : (
        <main className="mx-auto flex min-h-full max-w-[420px] flex-col justify-center gap-4 px-6 py-10">
          <header className="flex items-center justify-between"><h1 className="text-xl">Tu atelier</h1><Cerrar desde={deRed} /></header>
          <p className="text-sm">Desde acá cada creadxr edita los nodos que controla.</p>
          {params.clave === 'lista' && <p role="status" className="text-sm">Listo: entrá con tu contraseña nueva.</p>}
          <Entrar callbackURL="/atelier" error={params.error} />
        </main>
      )}
    </div>
  )
}

const ESTADOS = ['sin email', 'sin enviar', 'link copiado', 'enviada', 'vencida', 'aceptada', 'revocada']
type Item = { id: string; label: string; node_type: string }
type Invitacion = { id: string; nodo: string; rol: string; creada: string; vence: string; estado: string }
type Reclamo = { id: string; nodo: string; estado: string; fecha: string; pide: string; mensaje: string | null }
type Solicitud = { id: string; origen: string; destino: string; tipo_vinculo: string; rol: string | null; pidio: string; fecha: string }
type Pagina<T> = { filas: T[]; total: number; pagina: number }

// Una tanda de POR_PAGINA con el total en la misma consulta. `sql` es un SELECT con su ORDER BY.
async function paginar<T>(sql: string, valores: unknown[], pedida?: string): Promise<Pagina<T>> {
  const pagina = Math.max(1, Math.trunc(Number(pedida)) || 1)
  const { rows } = await pool.query<T & { total: number }>(
    `SELECT *, count(*) OVER()::int AS total FROM (${sql}) t LIMIT ${POR_PAGINA} OFFSET $${valores.length + 1}`,
    [...valores, (pagina - 1) * POR_PAGINA],
  )
  // Se vació la última página (se revocó o borró lo que había): volver a la primera.
  if (!rows.length && pagina > 1) return paginar<T>(sql, valores)
  return { filas: rows, total: rows[0]?.total ?? 0, pagina }
}

function Lista<T>({ datos, vacio, clave = 'pagina', params, href, children }: {
  datos: Pagina<T>; vacio: string; clave?: ClavePagina; params: Params; href: Href; children: (x: T) => ReactNode
}) {
  if (!datos.total) return <p className="text-sm text-white/60">{vacio}</p>
  return (
    <div>
      <ul>{datos.filas.map(children)}</ul>
      <Paginas datos={datos} clave={clave} params={params} href={href} />
    </div>
  )
}

function Paginas<T>({ datos, clave, params, href }: { datos: Pagina<T>; clave: ClavePagina; params: Params; href: Href }) {
  if (datos.total <= POR_PAGINA) return null
  const desde = (datos.pagina - 1) * POR_PAGINA
  const ir = (n: number, texto: string) => <Link replace href={href({ ...params, [clave]: String(n) })} className={ACCION}>{texto}</Link>
  return (
    <nav aria-label="Páginas" className="flex items-center justify-between gap-3 pt-3 text-xs text-white/60">
      <span>{desde + 1}–{desde + datos.filas.length} de {datos.total}</span>
      <span className="flex gap-2">
        {datos.pagina > 1 && ir(datos.pagina - 1, 'Anterior')}
        {desde + datos.filas.length < datos.total && ir(datos.pagina + 1, 'Siguiente')}
      </span>
    </nav>
  )
}

function Bloque({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 border-t border-[#26262c] pt-5">
      <h2 className="text-base">{titulo}</h2>
      {children}
    </section>
  )
}

// Solicitudes de vinculo pendientes, con los nombres de los dos nodos.
const SOLICITUDES = `SELECT s.id, o.label AS origen, d.label AS destino, s.tipo_vinculo, s.rol, u.name AS pidio,
                             to_char(s.creada_en, 'YYYY-MM-DD') AS fecha, s.creada_en
                             FROM solicitudes_vinculo s JOIN nodos o ON o.id = s.origen JOIN nodos d ON d.id = s.destino
                             JOIN "user" u ON u.id = s.pedida_por
                             WHERE s.estado = 'pendiente' AND o.borrado_en IS NULL AND d.borrado_en IS NULL`

async function ConSesion({ uid, params, deRed }: { uid: string; params: Params; deRed: boolean }) {
  const href = armarHref(deRed)
  const { rows: u } = await pool.query<{ es_admin: boolean; name: string; email: string }>(
    'SELECT es_admin, name, email FROM "user" WHERE id = $1', [uid],
  )
  const esAdmin = !!u[0]?.es_admin
  const pedida = params.seccion
  const seccion: Seccion = pedida === 'solicitudes' || pedida === 'invitaciones' || (pedida === 'admin' && esAdmin) ? pedida : 'nodos'

  // D-56, D-60: pendientes dirigidas a los nodos con cualquier permiso de la persona y, para el admin, a los que no tienen
  // dueñx. Con el nombre de la cuenta que pidió, nunca el email.
  const paraMi = `${SOLICITUDES} AND (EXISTS (SELECT 1 FROM permisos p WHERE p.nodo_id = s.para_nodo AND p.usuario_id = $1)
                      OR ($2 AND NOT EXISTS (SELECT 1 FROM permisos p WHERE p.nodo_id = s.para_nodo AND p.rol = $3)))`
  const paraMiValores = [uid, esAdmin, DUENX]
  const { rows: c } = await pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM (${paraMi}) t`, paraMiValores)

  const item = (destino: Seccion, texto: string) => (
    <Link replace href={href({ seccion: destino })} aria-current={seccion === destino && !params.nodo ? 'page' : undefined}
      className={`flex shrink-0 justify-between gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-sm hover:bg-[#222229] ${seccion === destino ? 'bg-[#222229]' : 'text-white/70'}`}>
      {texto}
      {destino === 'solicitudes' && c[0].n > 0 && <span className="rounded-full bg-white px-2 text-xs leading-5 text-black">{c[0].n}</span>}
    </Link>
  )

  return (
    <div className="flex min-h-full flex-col md:flex-row">
      <aside className="flex flex-col gap-4 border-b border-[#26262c] p-4 md:w-52 md:shrink-0 md:sticky md:top-0 md:h-screen md:border-b-0 md:border-r md:py-8">
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-xs text-white/50">{u[0]?.name || u[0]?.email}</p>
          <Cerrar desde={deRed} />
        </div>
        <nav aria-label="Secciones del atelier" className="-mx-4 flex gap-1 overflow-x-auto px-4 md:mx-0 md:flex-col md:overflow-visible md:px-0">
          {item('nodos', 'Mis nodos')}
          {item('solicitudes', 'Solicitudes')}
          {item('invitaciones', 'Invitaciones')}
          {esAdmin && item('admin', 'Administración')}
        </nav>
        <div className="md:mt-auto"><Conectadas uid={uid} /></div>
        <form action={cerrarSesion}>
          {deRed && <input type="hidden" name="desde" value="red" />}
          <button type="submit" className="px-3 text-xs text-white/60 underline">Cerrar sesión</button>
        </form>
      </aside>
      <main className="flex min-w-0 max-w-[880px] flex-1 flex-col gap-6 px-5 py-6 md:px-10 md:py-8">
        {params.nodo === 'nuevo' ? <Nuevo deRed={deRed} href={href} />
          : params.nodo ? <Editor uid={uid} nodoId={params.nodo} esAdmin={esAdmin} params={{ ...params, seccion }} href={href} deRed={deRed} />
          : seccion === 'nodos' ? <MisNodos uid={uid} params={params} href={href} />
          : seccion === 'solicitudes' ? <Solicitudes uid={uid} params={params} href={href} paraMi={paraMi} paraMiValores={paraMiValores} />
          : seccion === 'invitaciones' ? <Invitaciones uid={uid} params={params} href={href} />
          : <Administracion params={params} href={href} />}
      </main>
    </div>
  )
}

function filaNodo(href: Href, seccion: Seccion) {
  return function Fila(n: Item) {
    return (
      <li key={n.id}>
        <Link replace href={href({ seccion, nodo: n.id })} className={`${FILA} hover:bg-[#17171b]`}>
          <span>{n.label}</span><span className="text-white/50">{NOMBRE_TIPO[n.node_type] ?? n.node_type}</span>
        </Link>
      </li>
    )
  }
}

async function MisNodos({ uid, params, href }: { uid: string; params: Params; href: Href }) {
  const nodos = await paginar<Item>(
    `SELECT n.id, n.label, n.node_type FROM permisos p JOIN nodos n ON n.id = p.nodo_id
      WHERE p.usuario_id = $1 AND n.borrado_en IS NULL ORDER BY n.label, n.id`,
    [uid], params.pagina,
  )
  return (
    <>
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl">Mis nodos</h1>
          <p className="text-xs text-white/60">Los perfiles, obras y eventos de la red que podés editar. Tu cuenta es privada.</p>
        </div>
        <Link replace href={href({ seccion: 'nodos', nodo: 'nuevo' })} className={`${ACCION} shrink-0`}>Crear nodo</Link>
      </header>
      <Lista datos={nodos} vacio="Todavía no controlás ningún nodo. Creá uno o pedí el control desde Solicitudes." params={params} href={href}>
        {filaNodo(href, 'nodos')}
      </Lista>
    </>
  )
}

async function Nuevo({ deRed, href }: { deRed: boolean; href: Href }) {
  const { rows } = await pool.query<Subtipo>('SELECT codigo, node_type, label FROM subtipos ORDER BY label')
  return (
    <>
      <header>
        <Link replace href={href({ seccion: 'nodos' })} className="text-xs text-white/60 underline">Mis nodos</Link>
        <h1 className="text-xl">Crear un nodo</h1>
      </header>
      {/* Obras, eventos y series tienen su flujo sobre la red; el form de abajo queda para personas, grupos y el resto. */}
      <div className="flex flex-wrap gap-3">
        {(['evento', 'obra', 'serie'] as const).map((t) => <Link key={t} href={`/atelier/crear?tipo=${t}`} className={ACCION}>✦ Crear {t}</Link>)}
      </div>
      <FormCrear subtipos={rows} deRed={deRed} />
    </>
  )
}

const enPalabras = (s: Solicitud) => `${s.origen} → ${s.destino} · ${NOMBRE_VINCULO[s.tipo_vinculo] ?? s.tipo_vinculo}${s.rol ? ` (${s.rol})` : ''}`
const RECLAMOS = `SELECT r.id, n.label AS nodo, r.estado, to_char(r.creado_en, 'YYYY-MM-DD') AS fecha, r.creado_en,
                         coalesce(nullif(u.name, ''), '(sin nombre)') AS pide, r.mensaje
                    FROM reclamos r JOIN nodos n ON n.id = r.nodo_id JOIN "user" u ON u.id = r.usuario_id
                   WHERE n.borrado_en IS NULL`

async function Solicitudes({ uid, params, href, paraMi, paraMiValores }: {
  uid: string; params: Params; href: Href; paraMi: string; paraMiValores: unknown[]
}) {
  const [paraVos, misReclamos] = await Promise.all([
    paginar<Solicitud>(`${paraMi} ORDER BY s.creada_en, s.id`, paraMiValores, params.pagina),
    paginar<Reclamo>(`${RECLAMOS} AND r.usuario_id = $1 ORDER BY r.creado_en DESC, r.id`, [uid], params.paginaReclamos),
  ])
  return (
    <>
      <h1 className="text-xl">Solicitudes</h1>
      <Bloque titulo="Para responder">
        <p className="text-xs text-white/60">Vínculos que otra persona quiere hacer con tus nodos.</p>
        <Lista datos={paraVos} vacio="No tenés solicitudes pendientes." params={params} href={href}>
          {(s) => (
            <li key={s.id} className={FILA}>
              <span>{enPalabras(s)}<br /><span className="text-xs text-white/50">Pidió {s.pidio}, {s.fecha}</span></span>
              <span className="flex gap-2">
                <form action={enForm(aceptarSolicitud.bind(null, s.id))}><button type="submit" className={ACCION}>Aceptar</button></form>
                <form action={enForm(rechazarSolicitud.bind(null, s.id))}><button type="submit" className={ACCION}>Rechazar</button></form>
              </span>
            </li>
          )}
        </Lista>
      </Bloque>
      <Bloque titulo="Pedir el control de un nodo">
        <p className="text-xs text-white/60">Si un nodo es tuyo (o de tu grupo) y nadie lo controla, pedilo: lo revisa el admin.</p>
        <FormReclamo />
        {misReclamos.total > 0 && (
          <>
            <h3 className="pt-2 text-sm text-white/70">Tus pedidos de control</h3>
            <Lista datos={misReclamos} vacio="" clave="paginaReclamos" params={params} href={href}>
              {(r) => <li key={r.id} className={FILA}><span>{r.nodo} · {r.fecha}</span><span className="text-white/60">{r.estado}</span></li>}
            </Lista>
          </>
        )}
      </Bloque>
    </>
  )
}

async function Invitaciones({ uid, params, href }: { uid: string; params: Params; href: Href }) {
  // D-57, D-60: las que generó la persona, con el estado calculado en la base (vence_en <= now() es vencida).
  const invitaciones = await paginar<Invitacion>(
    `SELECT i.id, n.label AS nodo, i.rol, to_char(i.creada_en, 'YYYY-MM-DD') AS creada, coalesce(to_char(i.vence_en, 'YYYY-MM-DD HH24:MI'), '—') AS vence,
            CASE WHEN i.usada_en IS NOT NULL
                   THEN 'usada por ' || coalesce(nullif(u.name, ''), '(sin nombre)') || ' el ' || to_char(i.usada_en, 'YYYY-MM-DD')
                 WHEN i.revocada_en IS NOT NULL THEN 'revocada'
                 WHEN n.borrado_en IS NOT NULL THEN 'nodo borrado'
                 WHEN i.vence_en IS NULL THEN 'sin enviar'
                 WHEN i.vence_en <= now() THEN 'vencida'
                 ELSE 'vigente' END AS estado
       FROM invitaciones i JOIN nodos n ON n.id = i.nodo_id LEFT JOIN "user" u ON u.id = i.usada_por
      WHERE i.creada_por = $1 ORDER BY i.creada_en DESC, i.id`,
    [uid], params.pagina,
  )
  return (
    <>
      <header>
        <h1 className="text-xl">Invitaciones</h1>
        <p className="text-xs text-white/60">Para invitar a alguien, entrá a un nodo y andá a Acceso.</p>
      </header>
      <Lista datos={invitaciones} vacio="Todavía no generaste ninguna invitación." params={params} href={href}>
        {(i) => (
          <li key={i.id} className={FILA}>
            <span>{i.nodo} · {i.rol}<br /><span className="text-xs text-white/50">creada {i.creada} · vence {i.vence} · {i.estado}</span></span>
            {i.estado === 'vigente' && (
              <form action={enForm(revocarInvitacion.bind(null, i.id))}><button type="submit" className={ACCION}>Revocar</button></form>
            )}
          </li>
        )}
      </Lista>
    </>
  )
}

async function Administracion({ params, href }: { params: Params; href: Href }) {
  // AUTH-05: lo curado sin dueñx lo edita el admin (autorizar ya lo deja); esta lista es solo cómo llega.
  const [reclamos, curados] = await Promise.all([
    paginar<Reclamo>(`${RECLAMOS} AND r.estado = 'pendiente' ORDER BY r.creado_en, r.id`, [], params.paginaReclamos),
    paginar<Item>(
      `SELECT n.id, n.label, n.node_type FROM nodos n
        WHERE n.borrado_en IS NULL AND NOT EXISTS (SELECT 1 FROM permisos p WHERE p.nodo_id = n.id AND p.rol = $1)
        ORDER BY n.label, n.id`,
      [DUENX], params.pagina,
    ),
  ])
  // D-70: personas y grupos sin dueñx, más los que ya tienen email cargado (para ver las aceptadas). El estado se calcula acá.
  const filtro = ESTADOS.includes(params.estado ?? '') ? params.estado! : null
  const altas = await paginar<FilaAlta>(
    `SELECT * FROM (
       SELECT n.id AS nodo_id, n.label, n.slug, i.id AS invitacion, i.email,
              CASE WHEN i.id IS NULL THEN 'sin email'
                   WHEN i.usada_en IS NOT NULL THEN 'aceptada'
                   WHEN i.revocada_en IS NOT NULL THEN 'revocada'
                   WHEN i.vence_en IS NULL THEN 'sin enviar'
                   WHEN i.vence_en <= now() THEN 'vencida'
                   WHEN i.enviada_en IS NULL THEN 'link copiado'
                   ELSE 'enviada' END AS estado
         FROM nodos n
         LEFT JOIN LATERAL (SELECT * FROM invitaciones x WHERE x.nodo_id = n.id AND x.email IS NOT NULL
                             ORDER BY x.creada_en DESC, x.id LIMIT 1) i ON true
        WHERE n.borrado_en IS NULL AND n.node_type = 'ENTIDAD'
          AND (i.id IS NOT NULL OR NOT EXISTS (SELECT 1 FROM permisos p WHERE p.nodo_id = n.id AND p.rol = $1))
     ) a WHERE $2::text IS NULL OR estado = $2 ORDER BY label, nodo_id`,
    [DUENX, filtro], params.paginaAltas,
  )
  return (
    <>
      <h1 className="text-xl">Administración</h1>
      <Bloque titulo="Invitar a la red">
        <ImportarCsv />
        <nav aria-label="Filtrar por estado" className="flex flex-wrap gap-2 text-xs">
          {['', ...ESTADOS].map((e) => (
            <Link key={e} replace href={href({ seccion: 'admin', estado: e })} aria-current={(filtro ?? '') === e ? 'page' : undefined}
              className={(filtro ?? '') === e ? 'underline' : 'text-white/60'}>{e || 'todas'}</Link>
          ))}
        </nav>
        <TablaInvitaciones filas={altas.filas} />
        <Paginas datos={altas} clave="paginaAltas" params={params} href={href} />
      </Bloque>
      <Bloque titulo={`Reclamos pendientes (${reclamos.total})`}>
        <Lista datos={reclamos} vacio="No hay reclamos." clave="paginaReclamos" params={params} href={href}>
          {(r) => (
            <li key={r.id} className={FILA}>
              <span>{r.pide} pide {r.nodo}<br /><span className="text-xs text-white/50">{r.fecha}</span>
                {r.mensaje && <><br /><q className="text-xs text-white/70">{r.mensaje}</q></>}
              </span>
              <span className="flex gap-2">
                <form action={enForm(resolverReclamo.bind(null, r.id, true))}><button type="submit" className={ACCION}>Aprobar</button></form>
                <form action={enForm(resolverReclamo.bind(null, r.id, false))}><button type="submit" className={ACCION}>Rechazar</button></form>
              </span>
            </li>
          )}
        </Lista>
      </Bloque>
      <Bloque titulo={`Nodos sin dueñx (${curados.total})`}>
        <Buscador etiqueta="Ir a cualquier nodo" irA={href({ seccion: 'admin' })} />
        <Lista datos={curados} vacio="Todos los nodos tienen dueñx." params={params} href={href}>
          {filaNodo(href, 'admin')}
        </Lista>
      </Bloque>
    </>
  )
}

async function Editor({ uid, nodoId, esAdmin, params, href, deRed }: {
  uid: string; nodoId: string; esAdmin: boolean; params: Params; href: Href; deRed: boolean
}) {
  if (!ID.test(nodoId) || !(await autorizar(pool, uid, nodoId, 'editar'))) return <p role="alert">No tenés permiso sobre este nodo</p>
  const { rows } = await pool.query<{
    id: string; node_type: string; label: string; slug: string; descripcion_breve: string | null; subtipo: string; fecha: string | null
    disciplina: string | null; thumb: string | null; color: string | null; shape: string | null; version: string | null
    viz_params: Record<string, unknown>
    ficha: Record<string, unknown> | null
  }>(
    `SELECT id, node_type, label, slug, descripcion_breve, subtipo, to_char(fecha, 'YYYY-MM-DD') AS fecha, disciplina, thumb,
            viz_params->>'color' AS color, viz_params->>'shape' AS shape, viz_params, updated_at::text AS version, metadata->'ficha' AS ficha
       FROM nodos WHERE id = $1 AND borrado_en IS NULL`,
    [nodoId],
  )
  const n = rows[0]
  if (!n) return <p role="alert">Ese nodo ya no existe</p>
  const { rows: subtipos } = await pool.query<{ codigo: string; label: string }>(
    'SELECT codigo, label FROM subtipos WHERE node_type = $1 ORDER BY label', [n.node_type],
  )
  // Los vínculos vivos del nodo en los dos sentidos, con la contraparte viva (borrarNodo borra los suyos en la misma transacción).
  const vinculos = await paginar<{ id: string; tipo_vinculo: string; rol: string | null; desde: string | null; hasta: string | null; sale: boolean; otro: string }>(
    `SELECT v.id, v.tipo_vinculo, v.rol, v.desde, v.hasta, v.origen = $1 AS sale, o.label AS otro
       FROM vinculos v JOIN nodos o ON o.id = CASE WHEN v.origen = $1 THEN v.destino ELSE v.origen END
      WHERE (v.origen = $1 OR v.destino = $1) AND v.borrado_en IS NULL AND o.borrado_en IS NULL
      ORDER BY v.tipo_vinculo, o.label, v.id`,
    [n.id], params.pagina,
  )
  // Los vinculos que la persona pidio desde o hacia este nodo y todavia esperan respuesta del otro lado.
  const pedidas = await paginar<Solicitud>(
    `${SOLICITUDES} AND s.pedida_por = $1 AND (s.origen = $2 OR s.destino = $2) AND s.para_nodo <> $2 ORDER BY s.creada_en, s.id`,
    [uid, nodoId], params.paginaPedidas,
  )
  // Quién puede editar, solo para quien puede otorgar (dueñx o admin). Nombre de la cuenta, nunca el email (D-60).
  const quienes = (await autorizar(pool, uid, n.id, 'otorgar'))
    ? (await pool.query<{ usuario_id: string; name: string; rol: string }>(
      `SELECT p.usuario_id, u.name, p.rol FROM permisos p JOIN "user" u ON u.id = p.usuario_id WHERE p.nodo_id = $1 ORDER BY p.rol, u.name`,
      [n.id],
    )).rows
    : null
  const version = n.version ?? ''
  const puedeBorrar = await autorizar(pool, uid, n.id, 'borrar')
  const puedeInvitar = await autorizar(pool, uid, n.id, 'invitar')
  const ficha = n.ficha ?? {}
  const obj = (x: unknown) => (typeof x === 'object' && x !== null && !Array.isArray(x) ? x as Record<string, unknown> : {})
  // D-52: el formulario del crecimiento solo para el admin y solo si el nodo ya tiene uno válido; las raíces se muestran por nombre.
  const crecimiento = esAdmin ? validarCrecimiento(ficha.crecimiento) : null
  const raices = crecimiento
    ? (await pool.query<{ id: string; label: string }>('SELECT id, label FROM nodos WHERE id = ANY($1)', [crecimiento.raices.map((r) => r.id)])).rows
    : []
  // Una solapa a la vez. Un área es una neurona navegable, no contenido: no tiene ficha (misma regla que el import).
  const solapas = [
    ['perfil', 'Perfil'],
    ...(n.node_type !== 'AGRUPACION' ? [['ficha', 'Ficha']] : []),
    ['vinculos', 'Vínculos'],
    ...(puedeInvitar || quienes ? [['acceso', 'Acceso']] : []),
  ]
  const solapa = solapas.find(([s]) => s === params.solapa)?.[0] ?? 'perfil'
  const seccion = params.seccion
  const { rows: imagenes } = await pool.query<Imagen>('SELECT id, clave, alt FROM imagenes WHERE nodo_id = $1 ORDER BY creada_en, id', [n.id])
  const esquema = esquemaDeFicha(ficha, esquemaDe(bloquesJson as Record<string, BloqueDef[]>, n.node_type, n.subtipo))
  return (
    <div key={n.id} className="flex flex-col gap-5">
      <header>
        <Link replace href={href({ seccion })} className="text-xs text-white/60 underline">
          {seccion === 'admin' ? 'Administración' : 'Mis nodos'}
        </Link>
        <h1 className="text-xl">{n.label}</h1>
        <p className="text-xs text-white/60">{NOMBRE_TIPO[n.node_type]} · @{n.slug}</p>
      </header>
      <nav aria-label="Partes del nodo" className="flex gap-1 overflow-x-auto border-b border-[#26262c] pb-2">
        {solapas.map(([s, texto]) => (
          <Link key={s} replace href={href({ seccion, nodo: n.id, solapa: s })} aria-current={s === solapa ? 'page' : undefined}
            className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1 text-sm hover:bg-[#222229] ${s === solapa ? 'bg-[#222229]' : 'text-white/60'}`}>{texto}</Link>
        ))}
      </nav>
      {solapa === 'perfil' && (
        <>
          <FormNodo subtipos={subtipos} shapes={[...SHAPES_VALIDAS]} puedeBorrar={puedeBorrar} deRed={deRed} nodo={{
            id: n.id, version, nodeType: n.node_type, label: n.label, descripcion: n.descripcion_breve ?? '',
            subtipo: n.subtipo, fecha: n.fecha ?? '', disciplina: n.disciplina ?? '', thumb: n.thumb ?? '',
            color: n.color ?? '#ffffff', shape: n.shape ?? '',
            controles: Object.fromEntries(CONTROLES.map((c) => [c.clave, String(n.viz_params[c.clave] ?? c.defecto)])),
          }} />
          <Bloque titulo="Dirección del nodo"><FormSlug nodo={{ id: n.id, version, slug: n.slug }} /></Bloque>
        </>
      )}
      {solapa === 'ficha' && (
        <>
          <FormFicha nodo={{ id: n.id, version, nodeType: n.node_type }}
            esquema={esquema}
            contenido={obj(ficha.contenido)} entradas={obj(ficha.entradas)} horario={ficha.horario} />
          {esquema.some((b) => b.tipo === 'galeria') && <Imagenes nodoId={n.id} imagenes={imagenes} principal={n.thumb} configurado={r2Configurado()} />}
          {crecimiento && (
            <Bloque titulo="Crecimiento">
              <FormCrecimiento nodo={{ id: n.id, version }} config={crecimiento}
                raices={crecimiento.raices.map((r) => raices.find((x) => x.id === r.id)?.label ?? r.id)} />
            </Bloque>
          )}
        </>
      )}
      {solapa === 'vinculos' && (
        <>
          <Lista datos={vinculos} vacio="Todavía no tiene vínculos." params={params} href={href}>
            {(v) => (
              <li key={v.id} className={FILA}>
                <span>
                  {v.sale ? `${n.label} → ${v.otro}` : `${v.otro} → ${n.label}`}<br />
                  <span className="text-xs text-white/50">
                    {NOMBRE_VINCULO[v.tipo_vinculo] ?? v.tipo_vinculo}{v.rol && ` (${v.rol})`}{(v.desde || v.hasta) && ` · ${v.desde ?? '…'}–${v.hasta ?? 'hoy'}`}
                  </span>
                </span>
                <form action={enForm(borrarVinculo.bind(null, v.id))}><button type="submit" className={ACCION}>Borrar</button></form>
              </li>
            )}
          </Lista>
          {pedidas.total > 0 && (
            <Bloque titulo="Esperando respuesta">
              <Lista datos={pedidas} vacio="" clave="paginaPedidas" params={params} href={href}>
                {(s) => (
                  <li key={s.id} className={FILA}>
                    <span>{enPalabras(s)}<br /><span className="text-xs text-white/50">Pedido el {s.fecha}</span></span>
                    <form action={enForm(cancelarSolicitud.bind(null, s.id))}><button type="submit" className={ACCION}>Cancelar</button></form>
                  </li>
                )}
              </Lista>
            </Bloque>
          )}
          <Bloque titulo="Agregar vínculo"><FormVinculo nodoId={n.id} /></Bloque>
        </>
      )}
      {solapa === 'acceso' && (
        <>
          {quienes && (
            <Bloque titulo="Quién puede editar">
              {/* ponytail: sin paginar; son las cuentas con permiso sobre un solo nodo. Techo: decenas. Salida: paginar(). */}
              <ul>
                {quienes.map((p) => (
                  <li key={p.usuario_id} className={FILA}>
                    <span>{p.name} · {p.rol}</span>
                    {/* Decisión 3 de 04.2-05: dueñx quita editorx; un dueñx solo lo saca el admin. La acción lo vuelve a verificar. */}
                    {(p.rol === EDITORX || esAdmin) && (
                      <form action={enForm(quitarPermiso.bind(null, n.id, p.usuario_id))}><button type="submit" className={ACCION}>Quitar</button></form>
                    )}
                  </li>
                ))}
              </ul>
            </Bloque>
          )}
          {puedeInvitar && (
            <Bloque titulo="Invitar a alguien">
              <p className="text-xs text-white/60">Un link de un solo uso. Mandalo por donde quieras; quien lo abra entra y queda con el rol que elijas.</p>
              <FormInvitacion nodoId={n.id} />
            </Bloque>
          )}
        </>
      )}
    </div>
  )
}

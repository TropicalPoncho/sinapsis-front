// Panel privado (D-60, UI-23): overlay sobre el canvas persistente, que sigue montado debajo (layout.tsx). Entrar es un <Link> desde
// la red (`?desde=red`) y salir es Cerrar (Atrás); adentro todo Link y todo redirect es replace: el panel ocupa una sola entrada del
// historial (Decisión 5 de 04.2-04). Nunca se usa el navegar del Shell.
import Link from 'next/link'
import { usuarioId } from '../../lib/auth'
import { pool } from '../../lib/db'
import { autorizar, DUENX, EDITORX } from '../../lib/cuentas/autorizar'
import { SHAPES_VALIDAS } from '../../lib/red/validar'
import { esquemaDe, esquemaDeFicha } from '../../lib/red/detalle'
import type { BloqueDef } from '../../lib/red/detalle'
import bloquesJson from '../../lib/red/bloques.json'
import { validarCrecimiento } from '../../lib/crecimiento/config'
import { cerrarSesion, entrarConGoogle } from './acciones'
import Cerrar from './Cerrar'
import FormNodo, { FormCrear, FormSlug } from './FormNodo'
import type { Subtipo } from './FormNodo'
import FormVinculo from './FormVinculo'
import type { Vinculable } from './FormVinculo'
import { aceptarSolicitud, borrarVinculo, cancelarSolicitud, quitarPermiso, rechazarSolicitud } from './vinculos'
import { FormCrecimiento, FormFicha } from './FormFicha'
import { FormInvitacion, FormReclamo } from './FormInvitacion'
import { resolverReclamo, revocarInvitacion } from './invitaciones'

export const dynamic = 'force-dynamic'

// Un form RSC ignora lo que devuelve su acción (React la tipa como void): en el panel la respuesta es la lista revalidada. El
// { ok | error } de las acciones de vinculos.ts sirve a quien las llama directo.
const enForm = (accion: () => Promise<unknown>) => accion as () => Promise<void>

type Props = { searchParams: Promise<{ nodo?: string; error?: string; desde?: string }> }

export default async function Panel({ searchParams }: Props) {
  const { nodo, error, desde } = await searchParams
  const uid = await usuarioId()
  const deRed = desde === 'red'
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 text-white">
      <main className="mx-auto flex max-w-[660px] flex-col gap-6 px-6 py-10">
        <header className="flex items-center justify-between">
          <h1 className="text-2xl">Tu panel</h1>
          <Cerrar desde={deRed} />
        </header>
        {uid ? <ConSesion uid={uid} nodo={nodo} deRed={deRed} /> : <SinSesion error={!!error} />}
      </main>
    </div>
  )
}

function SinSesion({ error }: { error: boolean }) {
  return (
    <section className="flex flex-col gap-4">
      <p>Desde acá cada creadxr edita los nodos que controla.</p>
      {/* Mensaje fijo: el texto del parámetro nunca se muestra. */}
      {error && <p role="alert">No pudimos hacerte entrar. Si es tu primera vez, hace falta una invitación.</p>}
      <form action={entrarConGoogle}>
        <button type="submit" className="rounded bg-white px-4 py-2 text-black">Entrar con Google</button>
      </form>
    </section>
  )
}

type Item = { id: string; label: string }
type Invitacion = { id: string; nodo: string; rol: string; creada: string; vence: string; estado: string }
type Reclamo = { id: string; nodo: string; estado: string; fecha: string; pide: string; mensaje: string | null }
type Solicitud = { id: string; origen: string; destino: string; tipo_vinculo: string; rol: string | null; pidio: string; fecha: string }

async function ConSesion({ uid, nodo, deRed }: { uid: string; nodo?: string; deRed: boolean }) {
  const hrefDe = (id: string) => `/panel?nodo=${encodeURIComponent(id)}${deRed ? '&desde=red' : ''}`
  const lista = (items: Item[]) => (
    <ul className="flex flex-col gap-1">
      {items.map((n) => <li key={n.id}><Link replace href={hrefDe(n.id)} className="underline">{n.label}</Link></li>)}
    </ul>
  )
  const [{ rows: nodos }, { rows: u }, { rows: subtipos }] = await Promise.all([
    pool.query<Item>(
      `SELECT n.id, n.label FROM permisos p JOIN nodos n ON n.id = p.nodo_id
        WHERE p.usuario_id = $1 AND n.borrado_en IS NULL ORDER BY n.label`,
      [uid],
    ),
    pool.query<{ es_admin: boolean }>('SELECT es_admin FROM "user" WHERE id = $1', [uid]),
    pool.query<Subtipo>('SELECT codigo, node_type, label FROM subtipos ORDER BY label'),
  ])
  // AUTH-05: lo curado sin dueñx lo edita el admin (autorizar ya lo deja); esta lista es solo cómo llega.
  const curados = u[0]?.es_admin
    ? (await pool.query<Item>(
      `SELECT n.id, n.label FROM nodos n
        WHERE n.borrado_en IS NULL AND NOT EXISTS (SELECT 1 FROM permisos p WHERE p.nodo_id = n.id AND p.rol = $1)
        ORDER BY n.label`,
      [DUENX],
    )).rows
    : null
  // D-56, D-60: pendientes dirigidas a los nodos con cualquier permiso de la persona y, para el admin, a los que no tienen
  // dueñx. Con el nombre de la cuenta que pidió, nunca el email.
  const solicitudes = `SELECT s.id, o.label AS origen, d.label AS destino, s.tipo_vinculo, s.rol, u.name AS pidio,
                              to_char(s.creada_en, 'YYYY-MM-DD') AS fecha
                         FROM solicitudes_vinculo s JOIN nodos o ON o.id = s.origen JOIN nodos d ON d.id = s.destino
                         JOIN "user" u ON u.id = s.pedida_por
                        WHERE s.estado = 'pendiente' AND o.borrado_en IS NULL AND d.borrado_en IS NULL`
  const [{ rows: paraVos }, { rows: pedidas }] = await Promise.all([
    pool.query<Solicitud>(
      `${solicitudes} AND (EXISTS (SELECT 1 FROM permisos p WHERE p.nodo_id = s.para_nodo AND p.usuario_id = $1)
                      OR ($2 AND NOT EXISTS (SELECT 1 FROM permisos p WHERE p.nodo_id = s.para_nodo AND p.rol = $3)))
        ORDER BY s.creada_en`,
      [uid, !!u[0]?.es_admin, DUENX],
    ),
    pool.query<Solicitud>(`${solicitudes} AND s.pedida_por = $1 ORDER BY s.creada_en`, [uid]),
  ])
  // D-57, D-60: las invitaciones que generó la persona, con el estado calculado en la base (vence_en <= now() es vencida), y sus
  // reclamos. Para el admin, los reclamos pendientes. Nombre de la cuenta, nunca el email; sin nombre (link por email sin nombre),
  // un texto fijo.
  // ponytail: listas completas, sin paginar. Techo: cientos de invitaciones por persona. Salida: LIMIT y "ver más".
  const reclamos = `SELECT r.id, n.label AS nodo, r.estado, to_char(r.creado_en, 'YYYY-MM-DD') AS fecha,
                           coalesce(nullif(u.name, ''), '(sin nombre)') AS pide, r.mensaje
                      FROM reclamos r JOIN nodos n ON n.id = r.nodo_id JOIN "user" u ON u.id = r.usuario_id
                     WHERE n.borrado_en IS NULL`
  const [{ rows: invitaciones }, { rows: misReclamos }, { rows: reclamables }, pendientes] = await Promise.all([
    pool.query<Invitacion>(
      `SELECT i.id, n.label AS nodo, i.rol, to_char(i.creada_en, 'YYYY-MM-DD') AS creada, to_char(i.vence_en, 'YYYY-MM-DD HH24:MI') AS vence,
              CASE WHEN i.usada_en IS NOT NULL
                     THEN 'usada por ' || coalesce(nullif(u.name, ''), '(sin nombre)') || ' el ' || to_char(i.usada_en, 'YYYY-MM-DD')
                   WHEN i.revocada_en IS NOT NULL THEN 'revocada'
                   WHEN n.borrado_en IS NOT NULL THEN 'nodo borrado'
                   WHEN i.vence_en <= now() THEN 'vencida'
                   ELSE 'vigente' END AS estado
         FROM invitaciones i JOIN nodos n ON n.id = i.nodo_id LEFT JOIN "user" u ON u.id = i.usada_por
        WHERE i.creada_por = $1 ORDER BY i.creada_en DESC`,
      [uid],
    ),
    pool.query<Reclamo>(`${reclamos} AND r.usuario_id = $1 ORDER BY r.creado_en DESC`, [uid]),
    pool.query<Vinculable>('SELECT slug, label, node_type FROM nodos WHERE borrado_en IS NULL ORDER BY label'),
    u[0]?.es_admin ? pool.query<Reclamo>(`${reclamos} AND r.estado = 'pendiente' ORDER BY r.creado_en`).then((r) => r.rows) : null,
  ])
  const enPalabras = (s: Solicitud) => `${s.origen} → ${s.destino} · ${s.tipo_vinculo}${s.rol ? ` (${s.rol})` : ''}`
  return (
    <>
      <p role="status">Solicitudes pendientes: {paraVos.length}</p>
      {paraVos.length > 0 && (
        <section aria-labelledby="para-vos" className="flex flex-col gap-2">
          <h2 id="para-vos" className="text-lg">Solicitudes para vos</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {paraVos.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3">
                <span>{enPalabras(s)} — pidió {s.pidio}, {s.fecha}</span>
                <form action={enForm(aceptarSolicitud.bind(null, s.id))}><button type="submit" className="underline">Aceptar</button></form>
                <form action={enForm(rechazarSolicitud.bind(null, s.id))}><button type="submit" className="underline">Rechazar</button></form>
              </li>
            ))}
          </ul>
        </section>
      )}
      {pedidas.length > 0 && (
        <section aria-labelledby="pediste" className="flex flex-col gap-2">
          <h2 id="pediste" className="text-lg">Lo que pediste</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {pedidas.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3">
                <span>{enPalabras(s)} — {s.fecha}</span>
                <form action={enForm(cancelarSolicitud.bind(null, s.id))}><button type="submit" className="underline">Cancelar</button></form>
              </li>
            ))}
          </ul>
        </section>
      )}
      <nav aria-label="Tus nodos">
        {nodos.length === 0 ? <p>Todavía no controlás ningún nodo.</p> : lista(nodos)}
      </nav>
      <details>
        <summary className="cursor-pointer">Crear un nodo</summary>
        <FormCrear subtipos={subtipos} deRed={deRed} />
      </details>
      {curados && (
        <details>
          <summary className="cursor-pointer">Nodos sin dueñx ({curados.length})</summary>
          <nav aria-label="Nodos sin dueñx" className="mt-2">{lista(curados)}</nav>
        </details>
      )}
      {pendientes && (
        <section aria-labelledby="reclamos-pendientes" className="flex flex-col gap-2">
          <h2 id="reclamos-pendientes" className="text-lg">Reclamos pendientes: {pendientes.length}</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {pendientes.map((r) => (
              <li key={r.id} className="flex flex-col gap-1">
                <span>{r.pide} pide {r.nodo} — {r.fecha}</span>
                {r.mensaje && <q className="text-white/70">{r.mensaje}</q>}
                <span className="flex gap-3">
                  <form action={enForm(resolverReclamo.bind(null, r.id, true))}><button type="submit" className="underline">Aprobar</button></form>
                  <form action={enForm(resolverReclamo.bind(null, r.id, false))}><button type="submit" className="underline">Rechazar</button></form>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {nodo && <Editor uid={uid} nodoId={nodo} esAdmin={!!u[0]?.es_admin} deRed={deRed} />}
      {invitaciones.length > 0 && (
        <section aria-labelledby="invitaciones" className="flex flex-col gap-2">
          <h2 id="invitaciones" className="text-lg">Invitaciones que generaste</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {invitaciones.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3">
                <span>{i.nodo} · {i.rol} · creada {i.creada} · vence {i.vence} · {i.estado}</span>
                {i.estado === 'vigente' && (
                  <form action={enForm(revocarInvitacion.bind(null, i.id))}><button type="submit" className="underline">Revocar</button></form>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      <details>
        <summary className="cursor-pointer">Pedir el control de un nodo</summary>
        <div className="mt-2 flex flex-col gap-3">
          <p className="text-sm text-white/70">Si un nodo es tuyo (o de tu grupo) y nadie lo controla, pedilo: lo revisa el admin.</p>
          <FormReclamo opciones={reclamables} />
          {misReclamos.length > 0 && (
            <ul className="flex flex-col gap-1 text-sm">
              {misReclamos.map((r) => <li key={r.id}>{r.nodo} · {r.fecha} · {r.estado}</li>)}
            </ul>
          )}
        </div>
      </details>
      <form action={cerrarSesion}>
        {deRed && <input type="hidden" name="desde" value="red" />}
        <button type="submit" className="underline">Cerrar sesión</button>
      </form>
    </>
  )
}

async function Editor({ uid, nodoId, esAdmin, deRed }: { uid: string; nodoId: string; esAdmin: boolean; deRed: boolean }) {
  if (!/^[\w-]{1,64}$/.test(nodoId) || !(await autorizar(pool, uid, nodoId, 'editar'))) return <p role="alert">No tenés permiso sobre este nodo</p>
  const { rows } = await pool.query<{
    id: string; node_type: string; label: string; slug: string; descripcion_breve: string | null; subtipo: string; fecha: string | null
    disciplina: string | null; thumb: string | null; color: string | null; shape: string | null; version: string | null
    ficha: Record<string, unknown> | null
  }>(
    `SELECT id, node_type, label, slug, descripcion_breve, subtipo, to_char(fecha, 'YYYY-MM-DD') AS fecha, disciplina, thumb,
            viz_params->>'color' AS color, viz_params->>'shape' AS shape, updated_at::text AS version, metadata->'ficha' AS ficha
       FROM nodos WHERE id = $1 AND borrado_en IS NULL`,
    [nodoId],
  )
  const n = rows[0]
  if (!n) return <p role="alert">Ese nodo ya no existe</p>
  const { rows: subtipos } = await pool.query<{ codigo: string; label: string }>(
    'SELECT codigo, label FROM subtipos WHERE node_type = $1 ORDER BY label', [n.node_type],
  )
  // Los vínculos vivos del nodo en los dos sentidos, con la contraparte viva (borrarNodo borra los suyos en la misma transacción).
  const [{ rows: vinculos }, { rows: vinculables }] = await Promise.all([
    pool.query<{ id: string; tipo_vinculo: string; rol: string | null; desde: string | null; hasta: string | null; sale: boolean; otro: string }>(
      `SELECT v.id, v.tipo_vinculo, v.rol, v.desde, v.hasta, v.origen = $1 AS sale, o.label AS otro
         FROM vinculos v JOIN nodos o ON o.id = CASE WHEN v.origen = $1 THEN v.destino ELSE v.origen END
        WHERE (v.origen = $1 OR v.destino = $1) AND v.borrado_en IS NULL AND o.borrado_en IS NULL
        ORDER BY v.tipo_vinculo, o.label`,
      [n.id],
    ),
    pool.query<Vinculable>('SELECT slug, label, node_type FROM nodos WHERE borrado_en IS NULL AND id <> $1 ORDER BY label', [n.id]),
  ])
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
  return (
    <div key={n.id} className="flex flex-col gap-8">
      <FormNodo subtipos={subtipos} shapes={[...SHAPES_VALIDAS]} puedeBorrar={puedeBorrar} deRed={deRed} nodo={{
        id: n.id, version, nodeType: n.node_type, label: n.label, descripcion: n.descripcion_breve ?? '',
        subtipo: n.subtipo, fecha: n.fecha ?? '', disciplina: n.disciplina ?? '', thumb: n.thumb ?? '',
        color: n.color ?? '#ffffff', shape: n.shape ?? '',
      }} />
      <FormSlug nodo={{ id: n.id, version, slug: n.slug }} />
      {/* Un área es una neurona navegable, no contenido: no tiene ficha (misma regla que el import). */}
      {n.node_type !== 'AGRUPACION' && (
        <FormFicha nodo={{ id: n.id, version, nodeType: n.node_type }}
          esquema={esquemaDeFicha(ficha, esquemaDe(bloquesJson as Record<string, BloqueDef[]>, n.node_type, n.subtipo))}
          contenido={obj(ficha.contenido)} entradas={obj(ficha.entradas)} horario={ficha.horario} />
      )}
      {crecimiento && (
        <FormCrecimiento nodo={{ id: n.id, version }} config={crecimiento}
          raices={crecimiento.raices.map((r) => raices.find((x) => x.id === r.id)?.label ?? r.id)} />
      )}
      <section aria-labelledby="vinculos" className="flex flex-col gap-3">
        <h2 id="vinculos" className="text-lg">Vínculos</h2>
        {vinculos.length === 0 ? <p className="text-sm text-white/70">Todavía no tiene vínculos.</p> : (
          <ul className="flex flex-col gap-2 text-sm">
            {vinculos.map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-3">
                <span>
                  {v.sale ? `${n.label} → ${v.otro}` : `${v.otro} → ${n.label}`} · {v.tipo_vinculo}{v.rol && ` (${v.rol})`}
                  {(v.desde || v.hasta) && ` · ${v.desde ?? '…'}–${v.hasta ?? 'hoy'}`}
                </span>
                <form action={enForm(borrarVinculo.bind(null, v.id))}><button type="submit" className="underline">Borrar</button></form>
              </li>
            ))}
          </ul>
        )}
        <FormVinculo nodoId={n.id} opciones={vinculables} />
      </section>
      {puedeInvitar && (
        <section aria-labelledby="invitar" className="flex flex-col gap-2">
          <h2 id="invitar" className="text-lg">Invitar a alguien a este nodo</h2>
          <p className="text-sm text-white/70">Un link de un solo uso. Mandalo por donde quieras; quien lo abra entra y queda con el rol que elijas.</p>
          <FormInvitacion nodoId={n.id} />
        </section>
      )}
      {quienes && (
        <section aria-labelledby="quienes" className="flex flex-col gap-2">
          <h2 id="quienes" className="text-lg">Quién puede editar</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {quienes.map((p) => (
              <li key={p.usuario_id} className="flex items-center justify-between gap-3">
                <span>{p.name} · {p.rol}</span>
                {/* Decisión 3 de 04.2-05: dueñx quita editorx; un dueñx solo lo saca el admin. La acción lo vuelve a verificar. */}
                {(p.rol === EDITORX || esAdmin) && (
                  <form action={enForm(quitarPermiso.bind(null, n.id, p.usuario_id))}><button type="submit" className="underline">Quitar</button></form>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

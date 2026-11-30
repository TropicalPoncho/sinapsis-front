// Panel privado (D-60, UI-23): overlay sobre el canvas persistente, que sigue montado debajo (layout.tsx). Entrar es un <Link> desde
// la red (`?desde=red`) y salir es Cerrar (Atrás); adentro todo Link y todo redirect es replace: el panel ocupa una sola entrada del
// historial (Decisión 5 de 04.2-04). Nunca se usa el navegar del Shell.
import Link from 'next/link'
import { usuarioId } from '../../lib/auth'
import { pool } from '../../lib/db'
import { autorizar, DUENX } from '../../lib/cuentas/autorizar'
import { SHAPES_VALIDAS } from '../../lib/red/validar'
import { esquemaDe, esquemaDeFicha } from '../../lib/red/detalle'
import type { BloqueDef } from '../../lib/red/detalle'
import bloquesJson from '../../lib/red/bloques.json'
import { validarCrecimiento } from '../../lib/crecimiento/config'
import { cerrarSesion, entrarConGoogle } from './acciones'
import Cerrar from './Cerrar'
import FormNodo, { FormCrear, FormSlug } from './FormNodo'
import type { Subtipo } from './FormNodo'
import { FormCrecimiento, FormFicha } from './FormFicha'

export const dynamic = 'force-dynamic'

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
  return (
    <>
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
      {nodo && <Editor uid={uid} nodoId={nodo} esAdmin={!!u[0]?.es_admin} deRed={deRed} />}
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
  const version = n.version ?? ''
  const puedeBorrar = await autorizar(pool, uid, n.id, 'borrar')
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
    </div>
  )
}

// Panel privado (D-60, UI-23): overlay sobre el canvas persistente, que sigue montado debajo (layout.tsx). Entrar y salir
// es con <Link replace>, nunca con el navegar del Shell; adentro no se apilan entradas de historial.
import Link from 'next/link'
import { usuarioId } from '../../lib/auth'
import { pool } from '../../lib/db'
import { autorizar } from '../../lib/cuentas/autorizar'
import { cerrarSesion, entrarConGoogle } from './acciones'
import FormNodo from './FormNodo'

export const dynamic = 'force-dynamic'

type Props = { searchParams: Promise<{ nodo?: string; error?: string }> }

export default async function Panel({ searchParams }: Props) {
  const { nodo, error } = await searchParams
  const uid = await usuarioId()
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 text-white">
      <main className="mx-auto flex max-w-[660px] flex-col gap-6 px-6 py-10">
        <header className="flex items-center justify-between">
          <h1 className="text-2xl">Tu panel</h1>
          <Link replace href="/" className="underline">Cerrar</Link>
        </header>
        {uid ? <ConSesion uid={uid} nodo={nodo} /> : <SinSesion error={!!error} />}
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

async function ConSesion({ uid, nodo }: { uid: string; nodo?: string }) {
  const { rows: nodos } = await pool.query<{ id: string; label: string }>(
    `SELECT n.id, n.label FROM permisos p JOIN nodos n ON n.id = p.nodo_id
      WHERE p.usuario_id = $1 AND n.borrado_en IS NULL ORDER BY n.label`,
    [uid],
  )
  return (
    <>
      <nav aria-label="Tus nodos">
        {nodos.length === 0 ? <p>Todavía no controlás ningún nodo.</p> : (
          <ul className="flex flex-col gap-1">
            {nodos.map((n) => <li key={n.id}><Link replace href={`/panel?nodo=${encodeURIComponent(n.id)}`} className="underline">{n.label}</Link></li>)}
          </ul>
        )}
      </nav>
      {nodo && <Editor uid={uid} nodoId={nodo} />}
      <form action={cerrarSesion}>
        <button type="submit" className="underline">Cerrar sesión</button>
      </form>
    </>
  )
}

async function Editor({ uid, nodoId }: { uid: string; nodoId: string }) {
  if (!/^[\w-]{1,64}$/.test(nodoId) || !(await autorizar(pool, uid, nodoId, 'editar'))) return <p role="alert">No tenés permiso sobre este nodo</p>
  const { rows } = await pool.query<{ id: string; label: string; descripcion_breve: string | null; version: string | null }>(
    'SELECT id, label, descripcion_breve, updated_at::text AS version FROM nodos WHERE id = $1 AND borrado_en IS NULL',
    [nodoId],
  )
  const n = rows[0]
  if (!n) return <p role="alert">Ese nodo ya no existe</p>
  return <FormNodo key={n.id} nodo={{ id: n.id, label: n.label, descripcion: n.descripcion_breve ?? '', version: n.version ?? '' }} />
}

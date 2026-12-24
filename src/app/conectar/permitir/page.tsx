// Consentimiento OAuth (MCP): nada se conecta sin este botón.
import { pool } from '../../../lib/db'
import { usuarioId } from '../../../lib/auth'
import { responder } from './acciones'
import Marco from '../Marco'

export const dynamic = 'force-dynamic'

export default async function Permitir({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const crudos = await searchParams
  const pedido = new URLSearchParams()
  for (const [k, v] of Object.entries(crudos)) for (const x of [v ?? []].flat()) pedido.append(k, x)
  const uid = await usuarioId()
  const { rows } = await pool.query<{ name: string | null }>('SELECT name FROM "oauthClient" WHERE "clientId" = $1', [pedido.get('client_id')])
  if (!uid || !rows[0]) return <Marco><p role="alert">Este pedido ya no sirve: volvé a conectar desde la aplicación.</p></Marco>
  // El nombre lo declara la aplicación al registrarse: se muestra también a dónde vuelve, que es lo que no puede falsear.
  const vuelve = pedido.get('redirect_uri') ?? ''
  return (
    <Marco>
      <p><strong>{rows[0].name || 'Una aplicación'}</strong> quiere ver y editar los nodos que controlás: crear, cambiar, vincular y subir imágenes. No puede borrar.</p>
      {vuelve && <p className="break-all text-sm text-white/70">Vuelve a: {URL.canParse(vuelve) ? new URL(vuelve).host : vuelve}</p>}
      <form action={responder} className="flex gap-3">
        <input type="hidden" name="pedido" value={pedido.toString()} />
        <button type="submit" name="respuesta" value="si" className="rounded bg-white px-4 py-2 text-black">Permitir</button>
        <button type="submit" name="respuesta" value="no" className="rounded border border-white/30 px-4 py-2">Cancelar</button>
      </form>
    </Marco>
  )
}

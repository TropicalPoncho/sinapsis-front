// Aplicaciones conectadas por OAuth (MCP): quién puede editar en tu nombre, y cómo cortarlo.
import { revalidatePath } from 'next/cache'
import { usuarioId } from '../../lib/auth'
import { pool, transaccion } from '../../lib/db'

async function desconectar(clientId: string) {
  'use server'
  const uid = await usuarioId()
  if (!uid) return
  // El consentimiento corta el acceso al instante (/api/mcp lo consulta); los tokens, para que no se renueve.
  await transaccion(async (c) => {
    for (const tabla of ['oauthAccessToken', 'oauthRefreshToken', 'oauthConsent']) {
      await c.query(`DELETE FROM "${tabla}" WHERE "userId" = $1 AND "clientId" = $2`, [uid, clientId])
    }
  })
  revalidatePath('/atelier')
}

export default async function Conectadas({ uid }: { uid: string }) {
  const { rows } = await pool.query<{ clientId: string; name: string | null }>(
    `SELECT DISTINCT c."clientId", a.name FROM "oauthConsent" c JOIN "oauthClient" a ON a."clientId" = c."clientId" WHERE c."userId" = $1`, [uid])
  if (!rows.length) return null
  return (
    <ul aria-label="Aplicaciones conectadas" className="flex flex-col gap-1 px-3 text-xs text-white/60">
      <li>Conectadas a tu cuenta:</li>
      {rows.map((r) => (
        <li key={r.clientId}>
          <form action={desconectar.bind(null, r.clientId)}>
            {r.name || 'Una aplicación'} · <button type="submit" className="underline">Desconectar</button>
          </form>
        </li>
      ))}
    </ul>
  )
}

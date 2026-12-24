// Servidor MCP del sitio: entra quien trae un token OAuth de este mismo sitio (ver lib/auth.ts).
import { createMcpHandler } from '@modelcontextprotocol/server'
import { requireMcpAuth } from '@better-auth/mcp'
import { auth, comoUsuario, RECURSO_MCP } from '../../../lib/auth'
import { pool } from '../../../lib/db'
import { servidorMcp } from '../../../lib/mcp/servidor'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const mcp = createMcpHandler(() => servidorMcp())

export const POST = requireMcpAuth(auth, async (req, claims) => {
  // El token dura una hora: quitar el permiso tiene que cortar ya, no cuando venza.
  const { rowCount } = await pool.query('SELECT 1 FROM "oauthConsent" WHERE "userId" = $1 AND "clientId" = $2', [claims.sub, claims.azp])
  if (!claims.sub || !rowCount) return new Response('Acceso revocado', { status: 401 })
  return comoUsuario.run(claims.sub, () => mcp.fetch(req))
}, { resource: RECURSO_MCP })

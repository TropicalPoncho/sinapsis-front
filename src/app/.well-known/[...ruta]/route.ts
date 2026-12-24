// Descubrimiento OAuth (RFC 8414 y 9728): los clientes lo buscan en la raíz del sitio, fuera de /api/auth. Lo responde Better Auth.
import { auth } from '../../../lib/auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const GET = (req: Request) => auth.handler(req)

// Handler de Better Auth: el único route.ts que escribe (sesión, login, logout). Hace su propio chequeo de origen.
import { toNextJsHandler } from 'better-auth/next-js'
import { auth } from '../../../../lib/auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const { GET, POST } = toNextJsHandler(auth)

// El Pool único que pedía el ponytail de api/nodo/[id]/route.ts. Lo usan Better Auth (auth.ts) y las Server Actions;
// las dos rutas de lectura pasan a importarlo en 04.2-03, que es el plan que las toca.
import 'server-only'
import { Pool } from 'pg'

export const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 4 })

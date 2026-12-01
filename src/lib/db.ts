// El Pool único que pedía el ponytail de api/nodo/[id]/route.ts. Lo usan Better Auth (auth.ts), las Server Actions y las dos
// rutas de lectura.
import 'server-only'
import { Pool } from 'pg'
import type { PoolClient } from 'pg'

export const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 4 })

// La forma de un id (nodo, vínculo, solicitud, invitación, reclamo) que llega del cliente, antes de tocar la base.
export const ID = /^[\w-]{1,64}$/

// Un choque con una constraint o un índice único con nombre (pg lo devuelve en `constraint`): la base es la última red ante una
// carrera, y esto lo traduce a un mensaje legible.
export const choca = (e: unknown, constraint: string) => (e as { constraint?: string } | null)?.constraint === constraint

// La única forma de abrir una transacción en el panel (04.2-04; la reusan 04.2-05 y 04.2-07): todo o nada, y el cliente
// vuelve al pool siempre. Un error hace ROLLBACK y se relanza: quien llama decide el mensaje.
export async function transaccion<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect()
  // Si ni el ROLLBACK anda, la conexión está rota o a mitad de transacción: se descarta en vez de volver al pool.
  let roto = false
  try {
    await c.query('BEGIN')
    const r = await fn(c)
    await c.query('COMMIT')
    return r
  } catch (e) {
    await c.query('ROLLBACK').catch(() => { roto = true })
    throw e
  } finally {
    c.release(roto)
  }
}

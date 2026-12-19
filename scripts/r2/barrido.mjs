// Huérfanas: objetos bajo subidas/ sin fila en imagenes y con más de 1 h (una subida en curso no se toca).
// Seco por defecto; --borrar las borra. node --env-file=.env.local --experimental-strip-types scripts/r2/barrido.mjs
// OJO: DATABASE_URL tiene que ser la base que usa ese bucket; con otra, todo parece huérfano.
import pg from 'pg'
import { borrar, listar } from '../../src/lib/media/r2.ts'

const db = new pg.Client({ connectionString: process.env.DATABASE_URL })
await db.connect()
const usadas = new Set((await db.query('SELECT clave FROM imagenes')).rows.map((r) => r.clave))
await db.end()
const huerfanas = (await listar()).filter((o) => !usadas.has(o.clave) && Date.now() - o.modificada.getTime() > 3600_000)
for (const { clave } of huerfanas) {
  console.log(clave)
  if (process.argv.includes('--borrar')) await borrar(clave)
}
console.log(`${huerfanas.length} huérfanas${process.argv.includes('--borrar') ? ' borradas' : ' (seco: --borrar para borrarlas)'}`)

// Reset del crecimiento de un nodo (D-52): reescribe `metadata.ficha.crecimiento` en la base que diga DATABASE_URL.
//   npm run crecimiento -- <nodoId> [--inicio ahora|<ISO con zona>] [--semilla <entero>]
//   Neon: node --env-file=.env.neon --experimental-strip-types scripts/crecimiento.ts <nodoId> --inicio ahora
// Sin flags solo muestra la config actual. La forma no se guarda: cambiar la config la recalcula en todos lados.
// ponytail: script de CLI hasta que el /panel de la Fase 4.2 deje editarlo con autorizar(); ahí este se borra o queda para la base local.
import pg from 'pg'
import { parseArgs } from 'node:util'
import { ajustarCrecimiento } from '../src/lib/crecimiento/config.ts'

const { values, positionals } = parseArgs({ allowPositionals: true, options: { inicio: { type: 'string' }, semilla: { type: 'string' } } })
const [nodoId] = positionals
if (!nodoId) { console.error('Uso: npm run crecimiento -- <nodoId> [--inicio ahora|ISO] [--semilla N]'); process.exit(1) }
if (!process.env.DATABASE_URL) { console.error('Falta DATABASE_URL'); process.exit(1) }
const semilla = values.semilla === undefined ? undefined : Number(values.semilla)

const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
await client.connect()
try {
  await client.query('BEGIN')
  const { rows } = await client.query(`SELECT label, metadata #> '{ficha,crecimiento}' AS c FROM nodos WHERE id = $1 FOR UPDATE`, [nodoId])
  if (!rows[0]) throw new Error(`no existe el nodo ${nodoId}`)
  if (!rows[0].c) throw new Error(`${rows[0].label} no tiene crecimiento`)
  console.log(`${rows[0].label} (${new URL(process.env.DATABASE_URL).host})\nantes:   ${JSON.stringify(rows[0].c)}`)
  if (values.inicio === undefined && semilla === undefined) { await client.query('ROLLBACK'); process.exit(0) }
  const nueva = ajustarCrecimiento(rows[0].c, { inicio: values.inicio, semilla }, new Date())
  await client.query(`UPDATE nodos SET metadata = jsonb_set(metadata, '{ficha,crecimiento}', $2::jsonb) WHERE id = $1`, [nodoId, JSON.stringify(nueva)])
  await client.query('COMMIT')
  console.log(`después: ${JSON.stringify(nueva)}`)
} catch (err) {
  await client.query('ROLLBACK').catch(() => {})
  console.error(`x ${(err as Error).message}`)
  process.exitCode = 1
} finally {
  await client.end()
}

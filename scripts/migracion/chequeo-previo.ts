// Chequeo previo de solo lectura antes de llevar 004-007 a una base (runbook de 04.2-09, paso 2). Lo corre el dueño contra Neon:
//   DATABASE_URL='<url de Neon>' node --experimental-strip-types scripts/migracion/chequeo-previo.ts
// Todo va en una transacción READ ONLY: Postgres rechaza cualquier escritura aunque este script tuviera una. Sale con 1 si algo
// impide migrar.
// Comprueba: Postgres >= 15 (NULLS NOT DISTINCT de 006), UTF8, qué migraciones tiene, created_by todo NULL (las FK de 004) y que
// la derivación de slugs de 005 en SQL dé lo mismo que indexarSlugs, sin reservados (A6: la colación de la base podría diferir).
import pg from 'pg'
import { indexarSlugs, RESERVADOS } from '../../src/lib/red/slugs.ts'

const url = process.env.DATABASE_URL
if (!url) {
  console.error('Falta DATABASE_URL')
  process.exit(1)
}

// Copia del SELECT de 005_slugs.sql:28-34 sin el UPDATE. 005 está aplicada y congelada, así que esta copia no puede separarse de ella.
// El rango de diacríticos va con los caracteres combinantes literales (U+0300 a U+036F), los mismos bytes que 005:30.
const SLUGS_005 = `
  WITH b AS (
    SELECT id, COALESCE(NULLIF(btrim(regexp_replace(regexp_replace(normalize(lower(label), NFD),
             '[̀-ͯ]', '', 'g'), '[^a-z0-9]+', '-', 'g'), '-'), ''), 'nodo') AS base
    FROM nodos)
  SELECT x.id, CASE WHEN x.k = 1 THEN x.base ELSE x.base || '-' || x.k END AS slug
  FROM (SELECT id, base, row_number() OVER (PARTITION BY base ORDER BY id COLLATE "C") AS k FROM b) x`

const c = new pg.Client({ connectionString: url })
await c.connect()
let ok = true
const ver = (cond: boolean, msg: string) => {
  if (!cond) ok = false
  console.log(`${cond ? 'ok ' : 'MAL'}  ${msg}`)
}
try {
  await c.query('BEGIN READ ONLY')
  const { rows: [s] } = await c.query(
    `SELECT current_setting('server_version_num')::int AS num, current_setting('server_version') AS version,
            current_setting('server_encoding') AS encoding`,
  )
  ver(s.num >= 150000, `Postgres ${s.version} (hace falta 15 o más)`)
  ver(s.encoding === 'UTF8', `encoding ${s.encoding}`)

  const { rows: mig } = await c.query('SELECT version FROM schema_migrations ORDER BY version')
  const versiones = mig.map((r) => r.version as string)
  console.log(`     migraciones: ${versiones.join(', ')}`)
  ver(['001', '002', '003'].every((p) => versiones.some((v) => v.startsWith(p))), 'tiene 001-003')
  const nuevas = versiones.filter((v) => v >= '004')
  if (nuevas.length) console.log(`     ya tiene: ${nuevas.join(', ')} (migrate.mjs solo aplica las que falten)`)

  const { rows: [cb] } = await c.query(
    `SELECT (SELECT count(*) FROM nodos WHERE created_by IS NOT NULL)::int AS n,
            (SELECT count(*) FROM vinculos WHERE created_by IS NOT NULL)::int AS v`,
  )
  // Solo importa antes de 004: después, created_by son ids de "user" válidos por la FK.
  if (!nuevas.some((v) => v.startsWith('004'))) ver(cb.n === 0 && cb.v === 0, `created_by no nulo: nodos ${cb.n}, vinculos ${cb.v}`)

  const { rows: nodos } = await c.query('SELECT id, label FROM nodos')
  const { rows: sql } = await c.query(SLUGS_005)
  const { slugPorId } = indexarSlugs(nodos)
  const difs = sql.filter((r) => slugPorId.get(r.id) !== r.slug)
  const reservados = sql.filter((r) => RESERVADOS.has(r.slug))
  ver(difs.length === 0, `slugs: ${nodos.length} nodos, ${difs.length} diferencias entre 005 e indexarSlugs`)
  for (const d of difs.slice(0, 20)) console.log(`     ${d.id}: 005 "${d.slug}" vs indexarSlugs "${slugPorId.get(d.id)}"`)
  ver(reservados.length === 0, `slugs reservados: ${reservados.map((r) => r.slug).join(', ') || 0}`)
} finally {
  await c.query('ROLLBACK').catch(() => {})
  await c.end()
}
console.log(ok ? 'listo para migrar' : 'NO migrar: revisar lo marcado MAL')
process.exit(ok ? 0 : 1)

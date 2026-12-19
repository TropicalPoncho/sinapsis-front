import { test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { limitesPorDia } from './ajustes.ts'
import { topeAlcanzado } from './limites.ts'

// Contra una base migrada y descartable (TEST_DATABASE_URL). Todo se deshace con ROLLBACK.
test('topeAlcanzado: corta en el máximo, no al admin', { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const db = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL })
  await db.connect()
  try {
    await db.query('BEGIN')
    await db.query(`INSERT INTO "user" (id, name, email, "emailVerified") VALUES ('u-lim', 'a', 'lim@test.local', true)`)
    await db.query(`INSERT INTO nodos (id, node_type, subtipo, label, slug) VALUES ('n-lim', 'ENTIDAD', 'persona', 'N', 'n-lim')`)
    // Las cuatro consultas corren contra el esquema real.
    for (const que of ['nodos', 'solicitudes', 'invitaciones', 'reclamos'] as const) {
      assert.equal(await topeAlcanzado(db, 'u-lim', que), null, que)
    }
    await db.query(`INSERT INTO reclamos (nodo_id, usuario_id, estado) SELECT 'n-lim', 'u-lim', 'rechazado' FROM generate_series(1, $1)`,
      [limitesPorDia.reclamos])
    assert.match(String(await topeAlcanzado(db, 'u-lim', 'reclamos')), /máximo/)
    await db.query(`UPDATE "user" SET es_admin = true WHERE id = 'u-lim'`)
    assert.equal(await topeAlcanzado(db, 'u-lim', 'reclamos'), null, 'admin')
  } finally {
    await db.query('ROLLBACK')
    await db.end()
  }
})

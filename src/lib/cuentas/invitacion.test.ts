import { test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { destinoEntradaValido, hashToken, invitacionValida, nuevoToken, tokenDeCallback } from './invitacion.ts'

const T = 'A'.repeat(20) + 'b_-9'.repeat(5) + 'xyz' // 43 válidos

test('nuevoToken: 43 caracteres base64url, distintos', () => {
  const a = nuevoToken()
  assert.match(a, /^[A-Za-z0-9_-]{43}$/)
  assert.notEqual(a, nuevoToken())
})

test('hashToken: sha256 hex en minúscula, determinista', () => {
  assert.match(hashToken(T), /^[0-9a-f]{64}$/)
  assert.equal(hashToken(T), hashToken(T))
  assert.notEqual(hashToken(T), hashToken(T.slice(1) + 'a'))
})

test('tokenDeCallback: solo /invitacion/<43>', () => {
  assert.equal(T.length, 43)
  for (const cb of [`/invitacion/${T}`, `http://localhost:3000/invitacion/${T}`, `/invitacion/${T}?enviado=1`, `/invitacion/${T}/`]) {
    assert.equal(tokenDeCallback(cb), T, cb)
  }
  for (const cb of ['/atelier', '/invitacion/corto', `/invitacion/${T}/x`, undefined, null, 'javascript:alert(1)', `/invitacion/${T}a`]) {
    assert.equal(tokenDeCallback(cb), null, String(cb))
  }
})

test('destinoEntradaValido: /atelier o una invitación, relativo', () => {
  for (const cb of ['/atelier', `/invitacion/${T}`]) assert.equal(destinoEntradaValido(cb), true, cb)
  for (const cb of ['//evil.com', 'https://evil.com/atelier', '/atelier/../api', `https://evil.com/invitacion/${T}`, '/atelier?x=1',
    '', 'panel', `//evil.com/invitacion/${T}`, '/\\evil.com']) {
    assert.equal(destinoEntradaValido(cb), false, cb)
  }
})

// Contra una base migrada y descartable: TEST_DATABASE_URL=postgres://... npm test. Todo se deshace con ROLLBACK.
test('invitacionValida: deja de servir si quien invitó pierde el permiso', { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const db = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL })
  await db.connect()
  try {
    await db.query('BEGIN')
    await db.query(`INSERT INTO "user" (id, name, email, "emailVerified") VALUES ('u-inv', 'a', 'inv@test.local', true)`)
    await db.query(`INSERT INTO nodos (id, node_type, subtipo, label, slug) VALUES ('n-inv', 'ENTIDAD', 'persona', 'N', 'n-inv')`)
    await db.query(`INSERT INTO permisos (usuario_id, nodo_id, rol, otorgado_por) VALUES ('u-inv', 'n-inv', 'dueñx', 'u-inv')`)
    await db.query(`INSERT INTO invitaciones (token_hash, nodo_id, rol, creada_por, vence_en)
      VALUES ($1, 'n-inv', 'dueñx', 'u-inv', now() + interval '1 day')`, [hashToken(T)])
    assert.equal(await invitacionValida(db, T), true, 'dueñx')
    await db.query(`UPDATE permisos SET rol = 'editorx' WHERE usuario_id = 'u-inv'`)
    assert.equal(await invitacionValida(db, T), false, 'bajó a editorx')
    await db.query(`DELETE FROM permisos WHERE usuario_id = 'u-inv'`)
    assert.equal(await invitacionValida(db, T), false, 'sin permiso')
    await db.query(`UPDATE "user" SET es_admin = true WHERE id = 'u-inv'`)
    assert.equal(await invitacionValida(db, T), true, 'admin')
  } finally {
    await db.query('ROLLBACK')
    await db.end()
  }
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { presignarPut } from './r2.ts'

test('la URL firmada apunta al stub, vence en 120 s y firma tipo y tamaño', async () => {
  Object.assign(process.env, {
    R2_ENDPOINT: 'http://localhost:9000', R2_BUCKET: 'prueba', R2_ACCESS_KEY_ID: 'falsa', R2_SECRET_ACCESS_KEY: 'falsa',
  })
  const u = new URL(await presignarPut('subidas/x.png', 'image/png', 10))
  assert.equal(u.host, 'localhost:9000')
  assert.equal(u.pathname, '/prueba/subidas/x.png')
  assert.equal(u.searchParams.get('X-Amz-Expires'), '120')
  assert.equal(u.searchParams.get('X-Amz-SignedHeaders'), 'content-length;content-type;host')
})

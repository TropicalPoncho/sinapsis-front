import { test } from 'node:test'
import assert from 'node:assert/strict'
import { destinoEntradaValido, hashToken, nuevoToken, tokenDeCallback } from './invitacion.ts'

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

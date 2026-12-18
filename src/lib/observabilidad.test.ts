import assert from 'node:assert/strict'
import { test } from 'node:test'
import { limpiar, opcionesSentry } from './observabilidad.ts'

test('limpiar saca tokens y emails, deja lo demás', () => {
  const sucio = {
    url: 'https://x.art/invitacion/SECRETO1?enviado=1',
    verify: '/api/auth/magic-link/verify?token=SECRETO2&callbackURL=%2Finvitacion%2FSECRETO3',
    message: 'Key (email)=(ana.p+1@mail.com.ar) already exists',
    ruta: '/entidad/ana?vista=red',
  }
  const limpio = JSON.stringify(limpiar(sucio))
  assert.doesNotMatch(limpio, /SECRETO|ana\.p/)
  assert.match(limpio, /\/entidad\/ana\?vista=red/)
})

test('beforeSend quita usuario, cookies, headers y cuerpo', () => {
  const evento = opcionesSentry.beforeSend({ user: { id: '1' }, request: { cookies: 'a', headers: {}, data: 'b' } })
  assert.deepEqual(evento, { request: {} })
})

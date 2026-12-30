import test from 'node:test'
import assert from 'node:assert/strict'
import { linkWhatsApp, telefonoOk, TIPOS_CREAR } from './tipos.ts'

test('link de WhatsApp: solo dígitos y mensaje codificado', () => {
  assert.equal(linkWhatsApp('+54 9 11 1234-5678', 'Hola & chau'), 'https://wa.me/5491112345678?text=Hola%20%26%20chau')
  assert.equal(linkWhatsApp('5491112345678', '  '), 'https://wa.me/5491112345678')
  assert.equal(telefonoOk('1234'), false)
  assert.equal(telefonoOk('+54 9 11 1234-5678'), true)
})

test('solo los eventos piden horario, lugar y entradas', () => {
  for (const [tipo, t] of Object.entries(TIPOS_CREAR)) {
    assert.equal(t.pasos.includes('entradas'), tipo === 'evento')
    assert.equal(t.horario && t.lugar, tipo === 'evento')
  }
})

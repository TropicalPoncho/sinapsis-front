import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DUENX, EDITORX, puede } from './autorizar.ts'
import type { Accion } from './autorizar.ts'

const ACCIONES: Accion[] = ['editar', 'vincular', 'borrar', 'invitar', 'otorgar']

test('puede: la tabla de D-55', () => {
  for (const a of ACCIONES) {
    assert.equal(puede(true, null, a), true, `admin ${a}`)
    assert.equal(puede(false, DUENX, a), true, `dueñx ${a}`)
    assert.equal(puede(false, EDITORX, a), a === 'editar' || a === 'vincular', `editorx ${a}`)
    assert.equal(puede(false, null, a), false, `sin rol ${a}`)
  }
})

test('DUENX en NFC (Pitfall 6)', () => {
  assert.equal(DUENX, 'dueñx'.normalize('NFC'))
  assert.equal(DUENX.length, 5)
})

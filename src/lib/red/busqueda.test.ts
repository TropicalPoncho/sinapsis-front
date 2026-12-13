import { test } from 'node:test'
import assert from 'node:assert/strict'
import { patronBusqueda } from './busqueda.ts'

test('patronBusqueda: mínimo 2 letras, sin tildes y sin comodines', () => {
  assert.equal(patronBusqueda(' a '), null)
  assert.equal(patronBusqueda('  AgÚ '), '%agu%')
  assert.equal(patronBusqueda('50%_'), '%50\\%\\_%')
})

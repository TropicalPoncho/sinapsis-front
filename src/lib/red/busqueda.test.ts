import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buscarNodos, patronBusqueda } from './busqueda.ts'

test('patronBusqueda: mínimo 2 letras, sin tildes y sin comodines', () => {
  assert.equal(patronBusqueda(' a '), null)
  assert.equal(patronBusqueda('  AgÚ '), '%agu%')
  assert.equal(patronBusqueda('50%_'), '%50\\%\\_%')
})

test('buscarNodos: sin tildes, primero los que empiezan igual, mínimo 2 letras (04.4)', () => {
  const n = ['Canción', 'La canción', 'Otra'].map((label) => ({ label }))
  assert.deepEqual(buscarNodos(n, 'cancion').map((x) => x.label), ['Canción', 'La canción'])
  assert.deepEqual(buscarNodos(n, 'c'), [])
})

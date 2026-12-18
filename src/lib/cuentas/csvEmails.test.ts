import { test } from 'node:test'
import assert from 'node:assert/strict'
import { leerCsv } from './csvEmails.ts'

test('leerCsv: encabezado, separadores, comillas, @ y filas sin email', () => {
  const { validas, rechazadas } = leerCsv('\uFEFFnodo,email\r\n@ana,Ana@X.com\n"beto";"beto@x.com"\n\ncaro,\n')
  assert.deepEqual(validas, [{ nodo: 'ana', email: 'ana@x.com', linea: 2 }, { nodo: 'beto', email: 'beto@x.com', linea: 3 }])
  assert.deepEqual(rechazadas, [])
})

test('leerCsv: rechaza con línea y motivo', () => {
  const { validas, rechazadas } = leerCsv('ana,a@x.com\nana,b@x.com\nbeto,no-es-email\n,c@x.com\ndani,d@x.com,extra')
  assert.equal(validas.length, 1)
  assert.deepEqual(rechazadas.map((r) => [r.linea, r.motivo]), [
    [2, 'nodo repetido'], [3, 'email inválido'], [4, 'falta el nodo'], [5, 'tiene más de dos columnas'],
  ])
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { escalaresDe, erroresNodo, erroresVinculo, vizParamsDe } from './validar.ts'

const nodo = (o = {}) => ({ node_type: 'OBRA', subtipo: 'obra', label: 'Nudo', descripcion_breve: '', fecha: '', shape: '', color: '', ...o })
const vinculo = (o = {}) => ({ tipo_vinculo: 'COMPONE', rol: '', origen: 'a', destino: 'b', desde: '', hasta: '', ...o })
const tiene = (errores: string[], texto: string) => assert.ok(errores.some((e) => e.includes(texto)), `${JSON.stringify(errores)} sin "${texto}"`)

test('nodo válido', () => assert.deepEqual(erroresNodo(nodo()), []))
test('node_type inválido', () => tiene(erroresNodo(nodo({ node_type: 'ESPACIO' })), 'node_type inválido "ESPACIO"'))
test('subtipo vacío', () => tiene(erroresNodo(nodo({ subtipo: ' ' })), 'subtipo vacío'))
test('shape no registrada', () => tiene(erroresNodo(nodo({ shape: 'Esfera' })), 'shape "Esfera" no está registrada en el motor'))
test('color no es #RRGGBB', () => tiene(erroresNodo(nodo({ color: '#fff' })), 'no es #RRGGBB'))
test('label vacío', () => tiene(erroresNodo(nodo({ label: '  ' })), 'label vacío'))
test('descripción de 201', () => {
  tiene(erroresNodo(nodo({ descripcion_breve: 'x'.repeat(201) })), 'más de 200')
  assert.deepEqual(erroresNodo(nodo({ descripcion_breve: 'x'.repeat(200) })), [])
})
test('fecha no parseable', () => tiene(erroresNodo(nodo({ fecha: 'mañana' })), 'fecha no parseable'))

test('vínculo válido', () => assert.deepEqual(erroresVinculo(vinculo()), []))
test('CUSTOM', () => tiene(erroresVinculo(vinculo({ tipo_vinculo: 'CUSTOM' })), 'CUSTOM no existe en tipo_vinculo, el matiz va en rol'))
test('tipo inválido', () => tiene(erroresVinculo(vinculo({ tipo_vinculo: 'AMIGX' })), 'tipo_vinculo inválido "AMIGX"'))
test('rol de 61', () => tiene(erroresVinculo(vinculo({ rol: 'x'.repeat(61) })), 'rol de más de 60'))
test('reflexivo', () => tiene(erroresVinculo(vinculo({ destino: 'a' })), 'origen y destino iguales'))
test('desde fuera de INTEGRA (D-49)', () => tiene(erroresVinculo(vinculo({ desde: '2024' })), 'solo se leen en INTEGRA (D-49)'))
test('vigencia al revés en INTEGRA', () => {
  tiene(erroresVinculo(vinculo({ tipo_vinculo: 'INTEGRA', desde: '2024', hasta: '2023' })), 'hasta no puede ser anterior a desde')
  assert.deepEqual(erroresVinculo(vinculo({ tipo_vinculo: 'INTEGRA', desde: '2023', hasta: '2024' })), [])
})

test('vizParamsDe', () => {
  assert.deepEqual(vizParamsDe('ENTIDAD', 'n1'), vizParamsDe('ENTIDAD', 'n1'))
  assert.equal(vizParamsDe('ENTIDAD', 'n1', { thumb: 'obras/nudo.png' }).shape, 'Image')
  assert.equal(vizParamsDe('ENTIDAD', 'n1', { shape: 'Fire', thumb: 'obras/nudo.png' }).shape, 'Fire')
  assert.equal(vizParamsDe('ENTIDAD', 'n1', { color: '#123456' }).color, '#123456')
  assert.ok(Object.values(vizParamsDe('OBRA', 'n2')).every((v) => typeof v === 'string' || typeof v === 'number'))
})

test('label con HTML o demasiado largo', () => {
  tiene(erroresNodo(nodo({ label: '<img src=x onerror=alert(1)>' })), 'label con HTML')
  tiene(erroresNodo(nodo({ label: 'a'.repeat(121) })), 'label de más de 120')
  assert.deepEqual(erroresNodo(nodo({ label: 'Amor <3' })), [])
})

test('escalaresDe: solo los controles de la forma, dentro de rango', () => {
  assert.deepEqual(escalaresDe('Portal', { size: '9', openingWidth: '1', ringCount: '3', speed: '' }), { size: 2, openingWidth: 6 })
  assert.deepEqual(escalaresDe('Image', { size: 'abc', speed: '0.1' }), {})
})

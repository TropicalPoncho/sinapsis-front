import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { controlesDe, FORMAS } from './formas.ts'

const DIR = new URL('../../engine/threeObjects/', import.meta.url)
const fuentes = readdirSync(DIR).filter((f) => f.endsWith('ThreeObject.js')).map((f) => readFileSync(new URL(f, DIR), 'utf8'))

test('cada forma del catálogo existe en el motor y lee sus controles', () => {
  for (const [shape, forma] of Object.entries(FORMAS)) {
    const clase = fuentes.find((s) => s.includes(`static type = '${shape}'`))
    assert.ok(clase, `${shape} no tiene clase en el motor`)
    for (const c of forma.controles ?? []) assert.match(clase, new RegExp(`\\b${c.clave}\\b`), `${shape} no lee ${c.clave}`)
    for (const c of controlesDe(shape)) assert.ok(c.defecto >= c.min && c.defecto <= c.max, `${shape}.${c.clave} fuera de rango`)
  }
})

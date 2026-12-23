import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { FORMA_SLUG, indexarSlugs, rutaDe, slugCandidato, slugDe, slugValido } from './slugs.ts'
import type { NodoGrafo, NodeType } from '../../types/vista.ts'

const n = (id: string, label: string, nodeType: NodeType = 'ENTIDAD', slug?: string): NodoGrafo =>
  ({ id, label, nodeType, subtipo: 'x', vizParams: { shape: 's', color: '#fff' }, isStub: false, ...(slug && { slug }) })

test('slugDe', () => {
  assert.equal(slugDe('Tropical Poncho'), 'tropical-poncho')
  assert.equal(slugDe('TECNOLOGÍA'), 'tecnologia')
  assert.equal(slugDe('  ¡Ñandú & Co.! '), 'nandu-co')
  assert.equal(slugDe('***'), 'nodo')
})

test('colisiones deterministas', () => {
  const a = n('a', 'SOMA BETA'), b = n('b', 'SOMA beta')
  for (const orden of [[a, b], [b, a]]) {
    const i = indexarSlugs(orden)
    assert.equal(i.slugPorId.get('a'), 'soma-beta')
    assert.equal(i.slugPorId.get('b'), 'soma-beta-2')
    assert.equal(i.idPorSlug.get('soma-beta-2'), 'b')
  }
})

test('sufijo sigue hasta uno libre', () => {
  const i = indexarSlugs([n('a', 'soma'), n('b', 'soma'), n('c', 'soma-2')])
  assert.equal(new Set(i.slugPorId.values()).size, 3)
  assert.equal(i.slugPorId.get('b'), 'soma-2')
  assert.equal(i.slugPorId.get('c'), 'soma-2-2')
})

test('rutaDe', () => {
  const nodos = [n('o', 'Nudo', 'OBRA'), n('v', 'Fiesta', 'EVENTO'), n('e', 'Tp'), n('g', 'Serie', 'AGRUPACION')]
  const i = indexarSlugs(nodos)
  assert.deepEqual(nodos.map(x => rutaDe(x, i)), ['/obra/nudo', '/obra/fiesta', '/entidad/tp', '/entidad/serie'])
})

test('slugValido (D-59)', () => {
  assert.equal(slugValido('tropical-poncho'), null)
  for (const r of ['atelier', 'panel', 'recuperar', 'invitacion', 'api', 'entidad', 'obra', 'auth', 'admin']) assert.equal(slugValido(r), 'Ese nickname está reservado')
  for (const f of ['Tropical', 'a--b', '-a', 'a-', 'ñandu', '']) assert.match(slugValido(f) ?? '', /minúsculas, números y guiones/)
  assert.match(slugValido('a'.repeat(81)) ?? '', /hasta 80/)
  assert.equal(slugValido('a'.repeat(80)), null)
  for (const label of ['Tropical Poncho', 'SOMA beta']) assert.equal(slugValido(slugDe(label)), null)
})

test('slugCandidato: un label largo da un nickname válido de hasta 80, con y sin sufijo (D-59)', () => {
  assert.equal(slugCandidato('Panel', 1), 'panel')
  assert.equal(slugCandidato('Panel', 2), 'panel-2')
  // 120 caracteres; el corte cae justo después de un espacio, así que sin el replace quedaría un guion al final.
  const largo = 'Una obra colectiva con un nombre larguísimo '.repeat(3).slice(0, 120)
  for (const i of [1, 2, 10, 123]) {
    const s = slugCandidato(largo, i)
    assert.ok(s.length <= 80, s)
    assert.equal(slugValido(s), null, s)
  }
  const corte = 'a'.repeat(79) + ' b'
  assert.equal(slugCandidato(corte, 1), 'a'.repeat(79))
  assert.equal(slugCandidato(corte, 2), 'a'.repeat(78) + '-2')
})

test('el slug de la columna gana sobre el label (renombrar no cambia la URL)', () => {
  const nodo = n('a', 'Nuevo nombre', 'OBRA', 'viejo-nombre')
  const i = indexarSlugs([nodo])
  assert.equal(i.slugPorId.get('a'), 'viejo-nombre')
  assert.equal(i.idPorSlug.get('viejo-nombre'), 'a')
  assert.equal(rutaDe(nodo, i), '/obra/viejo-nombre')
})

test('mixtos: el derivado no pisa un slug tomado por la columna', () => {
  const i = indexarSlugs([n('a', 'soma'), n('b', 'Otro', 'ENTIDAD', 'soma'), n('c', 'soma')])
  assert.equal(i.slugPorId.get('b'), 'soma')
  assert.equal(i.slugPorId.get('a'), 'soma-2')
  assert.equal(i.slugPorId.get('c'), 'soma-3')
  assert.equal(i.idPorSlug.get('soma'), 'b')
})

test('005_slugs.sql usa la misma forma que FORMA_SLUG (el CHECK y el validador no se separan)', () => {
  const sql = readFileSync(new URL('../../../db/migrations/005_slugs.sql', import.meta.url), 'utf8')
  assert.ok(sql.includes(`CHECK (slug ~ '${FORMA_SLUG.source}' AND length(slug) <= 80)`))
  assert.ok(sql.includes(`CHECK (slug ~ '${FORMA_SLUG.source}')`))
})

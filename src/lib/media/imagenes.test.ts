import { test } from 'node:test'
import assert from 'node:assert/strict'
import { claveNueva, claveOk, firma, urlDeAsset } from './imagenes.ts'

const b = (...x: (number | string)[]) => new Uint8Array(x.flatMap((v) => (typeof v === 'string' ? [...v].map((c) => c.charCodeAt(0)) : [v])))

test('firma reconoce JPG, PNG y WebP y nada más', () => {
  assert.equal(firma(b(0xff, 0xd8, 0xff, 0xe0)), 'jpg')
  assert.equal(firma(b(0x89, 'PNG', 0x0d, 0x0a, 0x1a, 0x0a)), 'png')
  assert.equal(firma(b('RIFF', 0, 0, 0, 0, 'WEBP')), 'webp')
  for (const x of [b('GIF89a'), b('<svg'), b('<?xml'), b(0xff, 0xd8), b()]) assert.equal(firma(x), null)
})

test('claves: las generadas pasan y las ajenas no', () => {
  for (const ext of ['jpg', 'png', 'webp'] as const) assert.ok(claveOk(claveNueva(ext)))
  const una = claveNueva('png')
  assert.notEqual(una, claveNueva('png'))
  for (const mala of ['subidas/../x.png', una.toUpperCase(), 'obras/nudo.png', una.replace('png', 'gif'), una + '.x', 7]) {
    assert.equal(claveOk(mala), false, String(mala))
  }
})

test('urlDeAsset: subidas al bucket, el resto a public/', () => {
  const c = claveNueva('png')
  assert.equal(urlDeAsset('obras/nudo.png', 'https://m.ejemplo/'), '/obras/nudo.png')
  assert.equal(urlDeAsset(c, 'https://m.ejemplo'), `https://m.ejemplo/${c}`)
  assert.equal(urlDeAsset(c, 'https://m.ejemplo/'), `https://m.ejemplo/${c}`)
  assert.equal(urlDeAsset(c, ''), `/${c}`)
})

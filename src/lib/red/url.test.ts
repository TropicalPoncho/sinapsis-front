import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { construirAdyacencia } from '../vista/adyacencia.ts'
import { resolverVista } from '../vista/resolverVista.ts'
import type { Subgrafo } from '../../types/vista.ts'
import { indexarSlugs } from './slugs.ts'
import { agrupadoresDe, obrasDe } from './menus.ts'
import { estadoDesdeUrl as d, urlDe, claveVista, vistaDe, profDefecto, LIMITE_VISTA, LIMITE_SUMA, sumarIds, subgrafoDe, type EstadoRed } from './url.ts'

const E = (o: Partial<EstadoRed> = {}): EstadoRed => ({ enfocado: null, red: null, prof: null, semilla: null, raiz: null, puentes: null, ...o })

test('home y raíz por defecto', () => {
  assert.deepEqual(d('/', ''), E())
  assert.deepEqual(d('/entidad/tp', ''), E({ enfocado: 'tp', red: 'tp' }))
})
test('red', () => {
  assert.equal(d('/obra/nudo', '?red=_').red, null)
  const e = d('/obra/nudo', '?red=tp&prof=3')
  assert.equal(e.red, 'tp'); assert.equal(e.prof, 3)
})
test('prof clamp', () => {
  assert.equal(d('/', '?prof=99').prof, 4)
  assert.equal(d('/', '?prof=0').prof, 1)
  assert.equal(d('/', '?prof=abc').prof, null)
  assert.equal(d('/', '?prof=').prof, null)
})
test('semilla', () => {
  assert.equal(d('/', '?semilla=ab_c-1').semilla, 'ab_c-1')
  assert.equal(d('/', '?semilla=a%20b').semilla, null)
  assert.equal(d('/', '?semilla=' + 'a'.repeat(33)).semilla, null)
})
test('raiz', () => {
  assert.equal(d('/', '?raiz=0').raiz, false)
  assert.equal(d('/', '?raiz=1').raiz, true)
  assert.equal(d('/', '').raiz, null)
  assert.equal(d('/', '?raiz=x').raiz, null)
})
test('slugs raros no rompen', () => {
  assert.equal(d('/entidad/a%2Fb', '').enfocado, 'a/b')
  assert.equal(d('/entidad/%E0%A4%A', '').enfocado, '%E0%A4%A')
  assert.equal(d('/entidad/' + 'X'.repeat(100), '').enfocado, 'X'.repeat(100))
})
test('ida y vuelta', () => {
  const casos: [string, EstadoRed][] = [
    ['/', E()],
    ['/entidad/tp', E({ enfocado: 'tp', red: null })],
    ['/entidad/tp', E({ enfocado: 'tp', red: 'tp' })],
    ['/obra/nudo', E({ enfocado: 'nudo', red: 'tp' })],
    ['/obra/nudo', E({ enfocado: 'nudo', red: 'tp', prof: 3, semilla: 'abc' })],
    ['/entidad/obras', E({ enfocado: 'obras', red: 'obras', raiz: false })],
  ]
  for (const [p, e] of casos) {
    const u = urlDe(p, e)
    const [path, q = ''] = u.split('?')
    assert.deepEqual(d(path, q ? '?' + q : ''), e, u)
  }
  assert.equal(urlDe('/entidad/tp', E({ enfocado: 'tp', red: 'tp' })), '/entidad/tp')
  assert.equal(urlDe('/entidad/tp', E({ enfocado: 'tp' })), '/entidad/tp?red=_')
})
test('claveVista ignora enfocado', () => {
  assert.equal(claveVista(E({ enfocado: 'a', red: 'r' })), claveVista(E({ enfocado: 'b', red: 'r' })))
  assert.notEqual(claveVista(E({ red: 'r' })), claveVista(E({ red: 'q' })))
  assert.notEqual(claveVista(E()), claveVista(E({ prof: 2 })))
  assert.notEqual(claveVista(E()), claveVista(E({ semilla: 's' })))
})
test('vistaDe', () => {
  const v = vistaDe(E(), 'r', 'ENTIDAD')
  assert.equal(v.raiz, 'r'); assert.equal(v.profundidad, 2); assert.equal(v.limite, LIMITE_VISTA)
  assert.equal(v.direccion, 'ambas'); assert.equal(v.incluirRaiz, true); assert.equal(v.modoOrden, 'grafo')
  // Entrar a una AGRUPACION muestra solo lo que compone (áreas, obras) y el orden curatorial
  // entre ellas (PRECEDE). Entrar a una ENTIDAD recorre todo a profundidad 2 pero muestra solo
  // ENTIDAD/AGRUPACION: eventos y obras quedan como nodos puente, no se dibujan.
  assert.deepEqual(v.filtroNodeTypes, ['ENTIDAD', 'AGRUPACION']); assert.deepEqual(v.filtroVinculos, [])
  const ag = vistaDe(E(), 'r', 'AGRUPACION')
  assert.deepEqual(ag.filtroNodeTypes, []); assert.deepEqual(ag.filtroVinculos, ['COMPONE', 'PRECEDE']); assert.equal(ag.profundidad, 1)
  assert.deepEqual(vistaDe(E(), 'r', 'OBRA').filtroVinculos, [])
  // La red de una obra o un evento no muestra el área que la contiene (UAT de cierre 2026-11-26). 261204-t5k: ahora queda afuera por
  // estructura (`areasInternas`), no por tipo: el filtro de tipos vuelve a estar vacío y una serie sin entidad dueña se vería.
  for (const t of ['OBRA', 'EVENTO'] as const) assert.deepEqual(vistaDe(E(), 'r', t).filtroNodeTypes, [])
  assert.equal(vistaDe(E({ prof: 4 }), 'r', 'OBRA').profundidad, 4)
  assert.equal(profDefecto('ENTIDAD'), 2); assert.equal(profDefecto('AGRUPACION'), 1); assert.equal(profDefecto(), 1)
  // Una AGRUPACION no se muestra a sí misma por defecto (estás "adentro"); una ENTIDAD sí. `raiz`
  // en la URL pisa el default en cualquier sentido.
  assert.equal(vistaDe(E(), 'r', 'ENTIDAD').incluirRaiz, true)
  assert.equal(vistaDe(E(), 'r', 'AGRUPACION').incluirRaiz, false)
  assert.equal(vistaDe(E({ raiz: false }), 'r', 'ENTIDAD').incluirRaiz, false)
  assert.equal(vistaDe(E({ raiz: true }), 'r', 'AGRUPACION').incluirRaiz, true)
})

test('vistaDe: toda Vista trae areasInternas (261204-t5k)', () => {
  for (const t of [undefined, 'ENTIDAD', 'AGRUPACION', 'OBRA', 'EVENTO'] as const) assert.equal(vistaDe(E(), 'r', t).areasInternas, true, String(t))
  assert.equal(vistaDe(E(), 'r', 'ENTIDAD', true).areasInternas, true); assert.equal(vistaDe(E(), 'r', 'ENTIDAD', false, true).areasInternas, true)
  assert.equal(vistaDe(E({ prof: 2 }), 'r', 'ENTIDAD', true).areasInternas, true)
})

test('vistaDe: entidad con áreas entra con sus áreas y sin la raíz (D-24, enmendada 261204-t5k)', () => {
  const v = vistaDe(E(), 'r', 'ENTIDAD', true)
  assert.equal(v.profundidad, 1); assert.deepEqual(v.filtroNodeTypes, ['AGRUPACION']); assert.deepEqual(v.filtroVinculos, ['COMPONE', 'PRECEDE'])
  // 261204-t5k: antes incluirRaiz era true por defecto; ahora false, y `?raiz=1` la vuelve a mostrar.
  assert.equal(v.direccion, 'sale'); assert.equal(v.incluirRaiz, false); assert.equal(v.limite, LIMITE_VISTA)
  assert.equal(vistaDe(E({ raiz: true }), 'r', 'ENTIDAD', true).incluirRaiz, true)
  assert.equal(v.vinculosEntreAgrupaciones, true); assert.equal(v.vinculosVirtuales, true)
  // `?prof` explícito, o sin áreas, da la Vista general; `?puentes=0` apaga los dos campos virtuales.
  assert.deepEqual(vistaDe(E({ prof: 2 }), 'r', 'ENTIDAD', true), vistaDe(E({ prof: 2 }), 'r', 'ENTIDAD'))
  assert.equal(vistaDe(E({ prof: 2 }), 'r', 'ENTIDAD', true).profundidad, 2)
  assert.equal(vistaDe(E(), 'r', 'ENTIDAD').vinculosEntreAgrupaciones, undefined)
  const sin = vistaDe(E({ puentes: false }), 'r', 'ENTIDAD', true)
  assert.equal(sin.vinculosVirtuales, false); assert.equal(sin.vinculosEntreAgrupaciones, false)
  assert.equal(vistaDe(E({ raiz: false }), 'r', 'ENTIDAD', true).incluirRaiz, false)
})

test('vistaDe: una entidad sin áreas con obras o eventos entra con lo que hizo, sin personas (D-45)', () => {
  const v = vistaDe(E(), 'r', 'ENTIDAD', false, true)
  assert.equal(v.profundidad, 1); assert.deepEqual(v.filtroNodeTypes, ['OBRA', 'EVENTO']); assert.deepEqual(v.filtroVinculos, [])
  assert.equal(v.direccion, 'ambas'); assert.equal(v.incluirRaiz, true); assert.equal(v.limite, LIMITE_VISTA); assert.equal(v.vinculosVirtuales, false)
  assert.equal(vistaDe(E({ puentes: true }), 'r', 'ENTIDAD', false, true).vinculosVirtuales, true)
  assert.equal(vistaDe(E({ raiz: false }), 'r', 'ENTIDAD', false, true).incluirRaiz, false)
  // Sin obras ni eventos, con `?prof` o con áreas (gana D-24), la Vista de antes; los otros tipos no cambian.
  assert.deepEqual(vistaDe(E(), 'r', 'ENTIDAD', false, false), vistaDe(E(), 'r', 'ENTIDAD'))
  assert.deepEqual(vistaDe(E({ prof: 2 }), 'r', 'ENTIDAD', false, true), vistaDe(E({ prof: 2 }), 'r', 'ENTIDAD'))
  assert.deepEqual(vistaDe(E(), 'r', 'ENTIDAD', true, true), vistaDe(E(), 'r', 'ENTIDAD', true))
  for (const t of ['AGRUPACION', 'OBRA', 'EVENTO'] as const) assert.deepEqual(vistaDe(E(), 'r', t, false, true), vistaDe(E(), 'r', t))
})

// Con la fixture (mismo contrato que la curaduría): ver qué trae de verdad cada red al entrar.
const topo = JSON.parse(readFileSync('src/lib/red/fixtures/topologia.json', 'utf8')) as Subgrafo
const ady = construirAdyacencia(topo)
// Igual que subgrafoDe: la Vista de entrada depende de si la entidad tiene áreas (D-24).
const redDe = (id: string) => { const t = ady.nodos.get(id)!.nodeType; return resolverVista(ady, vistaDe(E(), id, t, agrupadoresDe(ady, id).length > 0, obrasDe(ady, id).length > 0)) }

test('fixture: Tropical entra con sus 6 áreas, sin la raíz y unidas todas con todas (D-24, enmendada 261204-t5k)', () => {
  const { nodos, vinculos } = redDe('tp')
  const areas = ['area-audiovisuales', 'area-concepto', 'area-editorial', 'area-laboratorios', 'area-obras', 'area-tecnologia']
  // 261204-t5k: antes eran 7 nodos (con `tp`) y 1 virtual derivado; ahora 6 nodos y los 15 pares.
  assert.deepEqual(nodos.map((n) => n.id).sort(), areas)
  const pares = areas.flatMap((a, i) => areas.slice(i + 1).map((b) => `entre:${a}|${b}`))
  assert.deepEqual(vinculos.filter((l) => l.virtual).map((l) => l.id).sort(), pares)
  // Los 6 COMPONE desde `tp` siguen en `vinculos` (contrato de resolverVista), pero ninguno es dibujable: `tp` no está.
  const compone = vinculos.filter((l) => l.tipoVinculo === 'COMPONE' && !l.virtual)
  assert.equal(compone.length, 6)
  assert.ok(compone.every((l) => !nodos.some((n) => n.id === l.origen)))
  assert.ok(resolverVista(ady, vistaDe(E({ raiz: true }), 'tp', 'ENTIDAD', true)).nodos.some((n) => n.id === 'tp'))
})
test('fixture: una entidad sin áreas entra con la raíz y sus obras, sin otra ENTIDAD; sin obras ni eventos, a la Vista general (D-45)', () => {
  const r = redDe('creadxr-ana')
  assert.deepEqual(r, resolverVista(ady, vistaDe(E(), 'creadxr-ana', 'ENTIDAD', false, true)))
  assert.ok(r.nodos.some((n) => n.id === 'creadxr-ana') && r.nodos.some((n) => n.nodeType === 'OBRA' || n.nodeType === 'EVENTO'))
  assert.ok(r.nodos.every((n) => n.id === 'creadxr-ana' || n.nodeType === 'OBRA' || n.nodeType === 'EVENTO'))
  // Sin obras ni eventos (sintético): la Vista general, no una escena de un solo nodo.
  const sola = construirAdyacencia({ nodos: [{ ...topo.nodos[0], id: 'a', nodeType: 'ENTIDAD' }, { ...topo.nodos[0], id: 'b', nodeType: 'ENTIDAD' }], vinculos: [{ id: 'v', origen: 'a', destino: 'b', tipoVinculo: 'INTEGRA' }] })
  assert.equal(obrasDe(sola, 'a').length, 0)
  assert.deepEqual(resolverVista(sola, vistaDe(E(), 'a', 'ENTIDAD', false, obrasDe(sola, 'a').length > 0)).nodos.map((n) => n.id).sort(), ['a', 'b'])
})
test('vistaDe: una AGRUPACION recorre solo vínculos salientes (contenedor -> miembros)', () => {
  assert.equal(vistaDe(E(), 'r', 'AGRUPACION').direccion, 'sale')
  for (const t of ['ENTIDAD', 'OBRA', 'EVENTO'] as const) assert.equal(vistaDe(E(), 'r', t).direccion, 'ambas')
})
test('fixture: adentro de un área no aparece la entidad dueña', () => {
  const ids = redDe('area-obras').nodos.map((n) => n.id)
  assert.ok(!ids.includes('tp'))
  assert.ok(ids.includes('obra-nudo') && ids.includes('obra-espora'))
})
// D-45: ninguna red de entidad o área tiene nodos sin vínculo dibujable. Antes de D-45 la Vista general de una creadxr dejaba
// sueltos a 9 nodos de la fixture (colaboradores conocidos solo por un hub sin PRODUJO, que `puentesDe` no une a propósito);
// ahora las entidades con obras entran con la raíz y sus obras, todas unidas a la raíz por un vínculo real.
test('fixture: ninguna red de entidad o área tiene nodos sueltos (D-45)', () => {
  const conSueltos: string[] = []
  for (const n of topo.nodos.filter((n) => n.nodeType === 'ENTIDAD' || n.nodeType === 'AGRUPACION')) {
    const { nodos, vinculos } = redDe(n.id)
    if (nodos.length < 2) continue
    const ids = new Set(nodos.map((x) => x.id))
    const conVinculo = new Set(vinculos.filter((v) => ids.has(v.origen) && ids.has(v.destino)).flatMap((v) => [v.origen, v.destino]))
    if (nodos.some((x) => !conVinculo.has(x.id))) conSueltos.push(n.id)
  }
  assert.deepEqual(conSueltos, [])
})

// D-22: lo sumado al recorrer. La red base no cambia; el foco o lo guardado que no está se suma.
const idx = indexarSlugs(topo.nodos)
const sd = (e: Partial<EstadoRed>, guardados: string[] = []) => subgrafoDe(ady, idx, E(e), guardados, { semilla: 'abc', limiteHome: 40 })
const ids = (r: { sub: Subgrafo }) => r.sub.nodos.map((n) => n.id)
const vids = (r: { sub: Subgrafo }) => r.sub.vinculos.map((v) => v.id)

test('sumarIds: lo nuevo al final, lo re-tocado pasa al final, tope LIMITE_SUMA', () => {
  assert.deepEqual(sumarIds(['a', 'b'], ['b', 'c']), ['a', 'b', 'c'])
  assert.deepEqual(sumarIds(['a', 'b'], ['a']), ['b', 'a'])
  const quince = Array.from({ length: 15 }, (_, i) => 'n' + i)
  const r = sumarIds([], quince)
  assert.equal(r.length, LIMITE_SUMA); assert.equal(r[0], 'n3'); assert.equal(r.at(-1), 'n14')
})
test('subgrafoDe: un crédito fuera de la red se suma con su vínculo real, la red no se reemplaza (G-04)', () => {
  const r = sd({ enfocado: 'ana-ruiz', red: 'obras' })
  assert.equal(r.sub.nodos.length, 6)
  assert.ok(ids(r).includes('creadxr-ana') && ids(r).includes('obra-nudo'))
  assert.ok(vids(r).includes('v14') && !vids(r).includes('v22'))
  assert.deepEqual(r.sumados, ['creadxr-ana'])
})
test('subgrafoDe: lo guardado se conserva al enfocar otra cosa (Atrás)', () => {
  const r = sd({ enfocado: 'nudo', red: 'obras' }, ['creadxr-ana'])
  assert.equal(r.sub.nodos.length, 6); assert.ok(ids(r).includes('creadxr-ana'))
})
test('subgrafoDe: Tropical entra con 6 nodos (261204-t5k: antes 7, con la raíz) y `?prof=2` da la red general con creadxrs (D-24)', () => {
  const r = sd({ enfocado: 'tropical-poncho', red: 'tropical-poncho' })
  assert.equal(r.sub.nodos.length, 6); assert.deepEqual(r.sumados, [])
  assert.ok(ids(sd({ enfocado: 'tropical-poncho', red: 'tropical-poncho', prof: 2 })).includes('creadxr-ana'))
})
test('subgrafoDe: enfocar algo visible solo cambia el foco (G-05)', () => {
  const base = redDe('tp').nodos.map((n) => n.id).sort()
  const r = sd({ enfocado: 'obras', red: 'tropical-poncho' })
  assert.deepEqual(ids(r).sort(), base); assert.deepEqual(r.sumados, [])
})
test('subgrafoDe: enfocar un creadxr que ya no entra con la red lo suma (D-23)', () => {
  const r = sd({ enfocado: 'beto-sosa', red: 'tropical-poncho' })
  assert.equal(r.sub.nodos.length, redDe('tp').nodos.length + 1); assert.ok(ids(r).includes('creadxr-beto'))
})
test('subgrafoDe: enfocar algo no visible lo suma sin traer su red propia (G-05)', () => {
  const r = sd({ enfocado: 'fede-roca', red: 'tropical-poncho' })
  assert.equal(r.sub.nodos.length, redDe('tp').nodos.length + 1)
  assert.ok(ids(r).includes('creadxr-fede') && !ids(r).includes('obra-corto'))
  assert.ok(redDe('tp').nodos.every((n) => ids(r).includes(n.id)))
})
test('subgrafoDe: el área enfocada adentro de sí misma no se suma', () => {
  const r = sd({ enfocado: 'obras', red: 'obras' })
  assert.equal(r.sub.nodos.length, 5); assert.deepEqual(r.sumados, [])
})
test('subgrafoDe: ids desconocidos en guardados se ignoran', () => {
  const r = sd({ enfocado: 'nudo', red: 'obras' }, ['no-existe'])
  assert.equal(r.sub.nodos.length, 5); assert.deepEqual(r.sumados, [])
})
test('subgrafoDe: punto fijo (si no, el Shell entra en un ciclo de render)', () => {
  const e = { enfocado: 'ana-ruiz', red: 'obras' }
  const r = sd(e)
  assert.deepEqual(sd(e, r.sumados).sumados, r.sumados)
  const r2 = sd({ enfocado: 'beto-sosa', red: 'obras' }, r.sumados)
  assert.deepEqual(sd({ enfocado: 'beto-sosa', red: 'obras' }, r2.sumados).sumados, r2.sumados)
})
test('subgrafoDe: tope — nunca más de LIMITE_VISTA + LIMITE_SUMA y el foco no sale', () => {
  const base = new Set(redDe('area-obras').nodos.map((n) => n.id))
  const libres = topo.nodos.map((n) => n.id).filter((id) => !base.has(id) && id !== 'creadxr-ana')
  const r = sd({ enfocado: 'ana-ruiz', red: 'obras' }, libres.slice(0, 20))
  assert.equal(r.sumados.length, LIMITE_SUMA); assert.equal(r.sumados.at(-1), 'creadxr-ana')
  assert.ok(r.sub.nodos.length <= LIMITE_VISTA + LIMITE_SUMA)
})
test('subgrafoDe: en la home una obra enfocada se suma', () => {
  assert.ok(ids(sd({ enfocado: 'nudo' })).includes('obra-nudo'))
})

test('tipos: ida y vuelta, solo en el home, valores desconocidos afuera (04.4)', () => {
  const e = d('/', '?tipos=evento,nada,obra')
  assert.deepEqual(e.tipos, ['OBRA', 'EVENTO'])
  assert.equal(urlDe('/', e), '/?tipos=obra,evento')
  assert.notEqual(claveVista(e), claveVista(d('/', '')))
  assert.equal(d('/obra/x', '?tipos=obra').tipos, undefined)
  assert.deepEqual(d('/obra/x', '?red=_&tipos=obra').tipos, ['OBRA'])
})

test('el filtro de vínculos viaja en la URL, solo en el home, y no cambia la Vista', () => {
  const e = d('/', '?vinculos=colaboro,otros,nada')
  assert.deepEqual(e.vinculos, ['COLABORO_EN', 'OTROS'])
  assert.equal(urlDe('/', e), '/?vinculos=colaboro,otros')
  assert.equal(claveVista(e), claveVista(d('/', '')))
  assert.equal(d('/entidad/x', '?vinculos=colaboro').vinculos, undefined)
})

// D-41: qué neuronas aparecen en cada contexto, sobre la topología de los CSV (no la base viva), con el mismo `subgrafoDe` del
// Shell y el mismo `seccionesDe` del Overlay. Es una caracterización: un cambio deliberado de la Vista tiene que actualizar este
// archivo y `04.1-NEURONAS.md`, cuya tabla afirma cada número de acá.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { construirAdyacencia } from '../vista/adyacencia.ts'
import { resolverVista } from '../vista/resolverVista.ts'
import { leerCsv } from '../../../scripts/migracion/csv.ts'
import type { NodeType, NodoGrafo, TipoVinculo } from '../../types/vista.ts'
import { indexarSlugs } from './slugs.ts'
import { LIMITE_HOME } from './home.ts'
import { agrupadoresDe, obrasDe, padreDe, seccionesDe, type VocabularioRoles } from './menus.ts'
import { LIMITE_SUMA, LIMITE_VISTA, subgrafoDe, vistaDe, type EstadoRed } from './url.ts'

const vocab: VocabularioRoles = JSON.parse(readFileSync(new URL('./roles.json', import.meta.url), 'utf8'))
const leer = (f: string) => leerCsv(readFileSync(new URL(`../../../data/curaduria/${f}`, import.meta.url), 'utf8'))
const filas = leer('nodos.csv').filter((r) => r.descartar !== 'si')
const vivos = new Set(filas.map((r) => r.id))
const nodos: NodoGrafo[] = filas.map((r) => ({
  id: r.id, nodeType: r.node_type as NodeType, subtipo: r.subtipo, label: r.label, vizParams: { shape: 's', color: '#111' },
  isStub: r.is_stub === 'si', fecha: r.fecha || undefined,
}))
const vinculos = leer('vinculos.csv').filter((r) => r.descartar !== 'si' && vivos.has(r.origen) && vivos.has(r.destino))
  .map((r) => ({ id: r.id, origen: r.origen, destino: r.destino, tipoVinculo: r.tipo_vinculo as TipoVinculo, rol: r.rol || undefined, desde: r.desde || undefined, hasta: r.hasta || undefined }))
const ady = construirAdyacencia({ nodos, vinculos })
const idx = indexarSlugs(nodos)

const id = (slug: string) => idx.idPorSlug.get(slug)!
const E = (red: string | null, enfocado: string | null, prof: number | null = null): EstadoRed => ({ enfocado, red, prof, semilla: null, raiz: null, puentes: null })
const escena = (e: EstadoRed, guardados: string[] = []) => subgrafoDe(ady, idx, e, guardados, { semilla: 'auditoria', limiteHome: LIMITE_HOME })
const tiposDe = (sub: { nodos: NodoGrafo[] }) => {
  const t: Record<string, number> = {}
  for (const n of sub.nodos) t[n.nodeType] = (t[n.nodeType] ?? 0) + 1
  return t
}
const labels = (sub: { nodos: NodoGrafo[] }, tipo?: NodeType) => sub.nodos.filter((n) => !tipo || n.nodeType === tipo).map((n) => n.label).sort()
// La escena que tenía la red antes de D-45 (Vista general) y la que tendría sin tope: solo para medir.
const baseDe = (slug: string, conObras: boolean, limite?: number) => {
  const r = id(slug)
  return resolverVista(ady, { ...vistaDe(E(slug, slug), r, ady.nodos.get(r)!.nodeType, agrupadoresDe(ady, r).length > 0, conObras), ...(limite && { limite }) })
}
const secciones = (slug: string) => seccionesDe(ady, id(slug), vocab)
// D-49: la vigencia se mide con una fecha fija, nunca con el reloj.
const HOY = '2026-10-24'

// Contexto -> [escena antes de D-45, escena ahora, tipos ahora, vínculos PRECEDE dibujados]. 261204-t5k: la columna "antes de D-45" pierde 1 en las
// entidades cuya Vista general alcanzaba Obras (área de Tropical, interna desde 261204-t5k) y 5 en Laura Trotta (alcanzaba las 5 áreas): la misma Vista, sin áreas. Entrar a una red es `red = enfocado = slug` (Overlay: Entrar / irA(.., true)).
const entrar: [string, number, number, Record<string, number>, number][] = [
  ['tropical-poncho', 5, 5, { AGRUPACION: 5 }, 0], // 261204-t5k: antes 6 ({ ENTIDAD: 1, AGRUPACION: 5 }); la raíz ya no se dibuja. La columna "antes de D-45" es la misma Vista de D-24
  ['obras', 17, 17, { EVENTO: 17 }, 18],
  ['soma', 18, 18, { EVENTO: 3, ENTIDAD: 14, OBRA: 1 }, 2],
  ['tempistica-i', 40, 40, { EVENTO: 3, ENTIDAD: 37 }, 2],
  ['alterego', 7, 7, { EVENTO: 2, ENTIDAD: 5 }, 1],
  ['entropia-mapping', 3, 3, { OBRA: 1, ENTIDAD: 1, EVENTO: 1 }, 0],
  ['keuken-aonikenk', 15, 5, { ENTIDAD: 1, EVENTO: 4 }, 1],
  ['espacio-ave-fenix', 29, 5, { ENTIDAD: 1, EVENTO: 4 }, 1],
  ['rama-cerratto', 40, 17, { ENTIDAD: 1, EVENTO: 15, OBRA: 1 }, 14],
  ['rayo', 39, 3, { ENTIDAD: 1, EVENTO: 2 }, 1],
  ['club-weyba', 8, 3, { ENTIDAD: 1, EVENTO: 2 }, 1],
  ['in-session', 15, 2, { ENTIDAD: 1, EVENTO: 1 }, 0],
  ['kirtan-rock', 14, 2, { ENTIDAD: 1, EVENTO: 1 }, 0],
  ['cultura-del-sur', 22, 2, { ENTIDAD: 1, EVENTO: 1 }, 0],
  ['federico-urdinez', 6, 6, { ENTIDAD: 6 }, 0],
  ['luca-zisa', 15, 4, { ENTIDAD: 1, EVENTO: 3 }, 1],
  ['juan-balladobres', 18, 2, { ENTIDAD: 1, EVENTO: 1 }, 0],
  ['laura-trotta', 32, 3, { ENTIDAD: 1, EVENTO: 2 }, 0],
  ['melodrumma', 13, 2, { ENTIDAD: 1, EVENTO: 1 }, 0],
  ['julieta-agriano', 15, 2, { ENTIDAD: 1, EVENTO: 1 }, 0],
  ['aggromance', 22, 2, { ENTIDAD: 1, EVENTO: 1 }, 0],
  ['rochi', 1, 1, { ENTIDAD: 1 }, 0], // sin vínculos: la escena es ella sola
]
for (const [slug, antes, ahora, tipos, precede] of entrar) {
  test(`neuronas: entrar a ${slug} ve ${ahora} (antes de D-45, ${antes})`, () => {
    const r = escena(E(slug, slug))
    assert.equal(baseDe(slug, false).nodos.length, antes)
    assert.equal(r.sub.nodos.length, ahora); assert.deepEqual(tiposDe(r.sub), tipos); assert.deepEqual(r.sumados, [])
    assert.equal(r.sub.vinculos.filter((v) => v.tipoVinculo === 'PRECEDE').length, precede)
    // Lo que alcanzaría sin tope: solo Tempistica I se pasa (por 1). Sin el área que contiene la obra (UAT de cierre 2026-11-26; 261204-t5k: queda afuera por `areasInternas`), una menos.
    assert.equal(baseDe(slug, obrasDe(ady, id(slug)).length > 0, 1e9).nodos.length, slug === 'tempistica-i' ? 41 : ahora)
  })
}

test('neuronas: la home son las entidades colectivas, sin las áreas internas (261204-t5k), sin personas ni dúos ni integrantes', () => {
  const r = escena(E(null, null))
  // 261204-t5k: antes { ENTIDAD: 27, AGRUPACION: 5 }; las 5 áreas de Tropical se ven al entrar a ella.
  assert.deepEqual(tiposDe(r.sub), { ENTIDAD: 27 })
  assert.deepEqual(new Set(r.sub.nodos.filter((n) => n.nodeType === 'ENTIDAD').map((n) => n.subtipo)), new Set(['productora', 'centro_cultural', 'sello', 'colectivo', 'plataforma', 'banda', 'proyecto']))
  assert.ok(r.sub.nodos.length < LIMITE_HOME) // cabe entera: no hay muestra al azar, la semilla no cambia nada
  assert.deepEqual(escena(E(null, null)).sub.nodos.map((n) => n.id), r.sub.nodos.map((n) => n.id))
})

// Dibujable = los dos extremos están en la escena: lo que deja pasar el adaptador.
const dibujables = (sub: { nodos: NodoGrafo[]; vinculos: { origen: string; destino: string; virtual?: boolean }[] }) => {
  const ids = new Set(sub.nodos.map((n) => n.id))
  return sub.vinculos.filter((v) => ids.has(v.origen) && ids.has(v.destino))
}

test('D-24 enmendada (261204-t5k): Tropical son sus 5 áreas, sin la raíz y todas con todas', () => {
  const tp = id('tropical-poncho')
  const areas = agrupadoresDe(ady, tp).map((a) => a.id)
  assert.equal(areas.length, 5)
  const { sub } = escena(E('tropical-poncho', 'tropical-poncho'))
  assert.deepEqual(sub.nodos.map((n) => n.id).sort(), [...areas].sort()); assert.ok(!sub.nodos.some((n) => n.id === tp))
  // 10 = C(5,2): cada par de áreas unido por un virtual `entre:`, y ninguno real (las áreas no se vinculan entre sí en los CSV).
  const dib = dibujables(sub)
  assert.equal(dib.length, 10); assert.ok(dib.every((v) => v.virtual))
  const pares = new Set(areas.flatMap((a, i) => areas.slice(i + 1).map((b) => [a, b].sort().join('|'))))
  assert.deepEqual(new Set(dib.map((v) => [v.origen, v.destino].sort().join('|'))), pares)
  // `?raiz=1` la vuelve a mostrar con sus 5 COMPONE reales: 5 + 10.
  const conRaiz = subgrafoDe(ady, idx, { ...E('tropical-poncho', 'tropical-poncho'), raiz: true }, [], { semilla: 'auditoria', limiteHome: LIMITE_HOME }).sub
  assert.ok(conRaiz.nodos.some((n) => n.id === tp)); assert.equal(dibujables(conRaiz).length, 15)
  const p2 = escena(E('tropical-poncho', 'tropical-poncho', 2)).sub
  assert.equal(p2.nodos.length, 40); assert.deepEqual(tiposDe(p2), { ENTIDAD: 35, AGRUPACION: 5 })
  // D-23: lo que la ficha de Tropical sumaría a su red queda unido a algo, aunque la raíz ya no esté en la escena.
  for (const s of secciones('tropical-poncho')) for (const q of s.nodos) {
    const r = escena(E('tropical-poncho', idx.slugPorId.get(q.id)!))
    if (r.sumados.includes(q.id)) assert.ok(dibujables(r.sub).some((v) => v.origen === q.id || v.destino === q.id), `${ady.nodos.get(q.id)!.label} queda suelto`)
  }
})

test('D-45: una entidad sin áreas ve su raíz y sus eventos y obras, sin otras personas y con los PRECEDE', () => {
  const casos: [string, string[], number][] = [
    ['keuken-aonikenk', ['Alterego', 'Entropía', 'Punk Estelar', 'Punk Solar'], 1],
    ['espacio-ave-fenix', ['C.E.P.A.', 'Concierto Público #4 ft Tropical Poncho', 'ESPORA', 'Luca Zisa en Ave Fenix'], 1],
    ['rama-cerratto', ['Alterego', 'Anomalia', 'C.E.P.A.', 'ESPORA', 'Entropía', 'Entropía (Mapping)', 'Kutral', 'NUDO', 'Punk Estelar', 'Punk Solar', 'SOMA', 'SOMA beta', 'Tempistica I', 'Tempistica II', 'Tropical Posporno', 'Tropical Posporno: Distopia'], 14],
    ['club-weyba', ['Alterego', 'Luca Zisa en Ave Fenix'], 1],
    ['kirtan-rock', ['SOMA'], 0],
    ['in-session', ['SOMA'], 0],
    ['rayo', [], 1],
    ['cultura-del-sur', ['SOMA beta'], 0], // por SUCEDE_EN: festival -> espacio. Sin secciones, así que sin botón Entrar (D-36)
  ]
  for (const [slug, esperados, precede] of casos) {
    const { sub } = escena(E(slug, slug))
    const dueno = ady.nodos.get(id(slug))!.label
    assert.deepEqual(labels(sub, 'ENTIDAD'), [dueno], slug)
    assert.ok(sub.nodos.every((n) => n.id === id(slug) || n.nodeType === 'EVENTO' || n.nodeType === 'OBRA'), slug)
    if (esperados.length) for (const l of esperados) assert.ok(labels(sub).includes(l), `${slug} sin ${l}`)
    assert.equal(sub.vinculos.filter((v) => v.tipoVinculo === 'PRECEDE').length, precede, slug)
    assert.ok(sub.vinculos.every((v) => !v.virtual), `${slug}: puentes apagados`)
  }
  assert.deepEqual(labels(escena(E('keuken-aonikenk', 'keuken-aonikenk')).sub, 'EVENTO'), ['Alterego', 'Entropía', 'Punk Estelar', 'Punk Solar'])
  assert.deepEqual(labels(escena(E('espacio-ave-fenix', 'espacio-ave-fenix')).sub, 'EVENTO'), ['C.E.P.A.', 'Concierto Público #4 ft Tropical Poncho', 'ESPORA', 'Luca Zisa en Ave Fenix'])
  assert.equal(labels(escena(E('rama-cerratto', 'rama-cerratto')).sub, 'OBRA').length + labels(escena(E('rama-cerratto', 'rama-cerratto')).sub, 'EVENTO').length, obrasDe(ady, id('rama-cerratto')).length)
})

test('D-45: las entidades sin obras ni eventos entran a la Vista general; con ?prof=2 la tienen todas', () => {
  const sinAreas = nodos.filter((n) => n.nodeType === 'ENTIDAD' && agrupadoresDe(ady, n.id).length === 0)
  const sinObras = sinAreas.filter((n) => obrasDe(ady, n.id).length === 0)
  assert.equal(sinAreas.length, 166); assert.equal(sinObras.length, 11)
  assert.equal(Math.max(...sinAreas.map((n) => obrasDe(ady, n.id).length)), 16) // Rama: el tope de 40 no se toca
  const e = E('federico-urdinez', 'federico-urdinez')
  assert.deepEqual(escena(e).sub.nodos.map((n) => n.id), baseDe('federico-urdinez', false).nodos.map((n) => n.id))
  assert.equal(escena(E('rama-cerratto', 'rama-cerratto', 2)).sub.nodos.length, 40)
  // 261204-t5k: antes { ENTIDAD: 38, AGRUPACION: 2 } (Obras y Laboratorios, áreas de Tropical, entraban por la red de Tropical); ahora son
  // internas de su dueña, no entran a la red de Rama y, con el tope de 40, entran dos entidades más.
  assert.deepEqual(tiposDe(escena(E('rama-cerratto', 'rama-cerratto', 2)).sub), { ENTIDAD: 40 })
  // Sin tope serían 148 (antes 153): lo que queda afuera de la Vista general de Rama, sin las 5 áreas.
  assert.equal(baseDe('rama-cerratto', false, 1e9).nodos.length, 148)
})

// 261204-t5k: censo de fugas. El oráculo se arma acá desde los vínculos, sin `duenasDe`: área = AGRUPACION con un COMPONE entrante desde una
// ENTIDAD. En ninguna red (todo nodo, sin `?prof` y con `?prof=2`) entra un área ajena: solo la de su dueña o la del área misma.
test('D-24 enmendada (261204-t5k): ninguna red muestra un área ajena, ni con ?prof=2', () => {
  const duenas = new Map<string, Set<string>>()
  for (const v of vinculos) {
    if (v.tipoVinculo !== 'COMPONE' || ady.nodos.get(v.origen)?.nodeType !== 'ENTIDAD' || ady.nodos.get(v.destino)?.nodeType !== 'AGRUPACION') continue
    duenas.set(v.destino, (duenas.get(v.destino) ?? new Set()).add(v.origen))
  }
  assert.equal(duenas.size, 5)
  const redesConFuga: string[] = []
  for (const n of nodos) {
    const slug = idx.slugPorId.get(n.id)!
    for (const prof of [null, 2]) {
      const { sub } = escena(E(slug, slug, prof))
      if (sub.nodos.some((x) => duenas.has(x.id) && x.id !== n.id && !duenas.get(x.id)!.has(n.id))) redesConFuga.push(`${slug}?prof=${prof}`)
    }
  }
  assert.deepEqual(redesConFuga, []) // antes: 154 redes, todas con ?prof=2
  // La dueña con ?prof=2 conserva sus 5 áreas (y la raíz).
  const tp = escena(E('tropical-poncho', 'tropical-poncho', 2)).sub
  assert.ok(agrupadoresDe(ady, id('tropical-poncho')).every((a) => tp.nodos.some((x) => x.id === a.id)) && tp.nodos.some((x) => x.id === id('tropical-poncho')))
})

test('D-45: ninguna entidad sin áreas con obras o eventos pasa del tope ni queda con la escena vacía', () => {
  for (const n of nodos.filter((x) => x.nodeType === 'ENTIDAD' && agrupadoresDe(ady, x.id).length === 0)) {
    const slug = idx.slugPorId.get(n.id)!
    const { sub } = escena(E(slug, slug))
    assert.ok(sub.nodos.length <= LIMITE_VISTA, slug)
    if (obrasDe(ady, n.id).length) assert.ok(sub.nodos.length >= 2 && sub.nodos.every((x) => x.id === n.id || x.nodeType === 'EVENTO' || x.nodeType === 'OBRA'), slug)
  }
})

test('D-36: entrar a una obra o un evento muestra solo su red (SOMA, Alterego, Entropía (Mapping))', () => {
  assert.ok(labels(escena(E('soma', 'soma')).sub, 'ENTIDAD').includes('Rama Cerratto'))
  assert.equal(escena(E('alterego', 'alterego')).sub.nodos.length, 7) // sin Obras, el área que la contiene
  assert.deepEqual(labels(escena(E('entropia-mapping', 'entropia-mapping')).sub), ['Entropía', 'Entropía (Mapping)', 'Rama Cerratto'])
})

test('tope: Tempistica I alcanza 41 nodos y entran 40; lo que queda afuera sigue en sus secciones', () => {
  assert.equal(baseDe('tempistica-i', false, 1e9).nodos.length, 41)
  assert.equal(escena(E('tempistica-i', 'tempistica-i')).sub.nodos.length, LIMITE_VISTA)
})

test('abrir una sección no cambia la escena y sus nodos ya están (DJ en SOMA, Eventos en Keuken Aonikenk)', () => {
  for (const [slug, seccion, esperados] of [['soma', 'dj', 4], ['keuken-aonikenk', 'eventos', 4]] as const) {
    const sub = escena(E(slug, slug)).sub
    const s = secciones(slug).find((x) => x.id === seccion)!
    assert.equal(s.nodos.length, esperados)
    assert.ok(s.nodos.every((q) => sub.nodos.some((n) => n.id === q.id)), `${slug}/${seccion}`)
    for (const q of s.nodos) assert.deepEqual(escena(E(slug, idx.slugPorId.get(q.id)!)).sumados, []) // tocarlo lo enfoca sin sumar
  }
})

test('tocar un nodo de la lista que no está en la base suma uno (Organizaciones de Rama -> Tropical Poncho)', () => {
  const base = escena(E('rama-cerratto', 'rama-cerratto')).sub.nodos.length
  assert.equal(base, 17)
  const organizaciones = secciones('rama-cerratto').find((s) => s.id === 'organizaciones')!
  assert.deepEqual(organizaciones.nodos.map((q) => ady.nodos.get(q.id)!.label), ['Tropical Poncho'])
  const r = escena(E('rama-cerratto', 'tropical-poncho'))
  assert.equal(r.sub.nodos.length, 18); assert.deepEqual(r.sumados, [id('tropical-poncho')])
  assert.deepEqual(tiposDe(r.sub), { ENTIDAD: 2, EVENTO: 15, OBRA: 1 })
})

test('desde la ficha de SOMA, Rama Cerratto entra a la red de SOMA con Rama enfocada y sin sumar', () => {
  const r = escena(E('soma', 'rama-cerratto'))
  assert.equal(r.sub.nodos.length, 18); assert.deepEqual(r.sumados, [])
  assert.ok(r.sub.nodos.some((n) => n.id === id('rama-cerratto')))
})

test('"Sumar sus obras" de Rama en otra red: lo que falta, con tope de LIMITE_SUMA y 40 + 12 como máximo', () => {
  const faltan = (red: string) => {
    const en = new Set(escena(E(red, 'rama-cerratto')).sub.nodos.map((n) => n.id))
    return obrasDe(ady, id('rama-cerratto')).filter((x) => !en.has(x))
  }
  const tempistica = escena(E('tempistica-i', 'rama-cerratto'), faltan('tempistica-i'))
  assert.equal(tempistica.sumados.length, LIMITE_SUMA); assert.equal(tempistica.sub.nodos.length, LIMITE_VISTA + LIMITE_SUMA) // faltan 13, entran 12
  assert.deepEqual(tiposDe(tempistica.sub), { EVENTO: 14, ENTIDAD: 37, OBRA: 1 })
  const keuken = escena(E('keuken-aonikenk', 'rama-cerratto'), faltan('keuken-aonikenk'))
  assert.equal(keuken.sumados.length, LIMITE_SUMA); assert.equal(keuken.sub.nodos.length, 17) // faltan 12 más Rama: 13, entran 12
  // Con más de LIMITE_SUMA guardados gana lo último y el total no pasa de 40 + 12.
  const base = new Set(escena(E('tempistica-i', 'tempistica-i')).sub.nodos.map((n) => n.id))
  const libres = nodos.map((n) => n.id).filter((x) => !base.has(x))
  const lleno = escena(E('tempistica-i', 'tempistica-i'), libres.slice(0, 20))
  assert.equal(lleno.sumados.length, LIMITE_SUMA); assert.equal(lleno.sub.nodos.length, LIMITE_VISTA + LIMITE_SUMA)
})

test('menú de cada red: etiquetas y cantidad por sección (D-40, y D-46 para personas)', () => {
  // Producción(6) en SOMA: Tropical, In Session, Rama Cerratto, Mechi Botta (PRODUJO confirmados por el dueño, 2026-10-20), Malvon Di Ritta (2026-10-24) y Laura Trotta (2026-10-26).
  const menu = (slug: string) => secciones(slug).map((x) => `${x.label}(${x.nodos.length})`).join(', ')
  assert.equal(menu('soma'), 'Producción(6), Meditación(1), Actividades(1), Performance(1), Bandas en vivo(2), DJ(4), VJ(1), Otros(1)')
  assert.equal(menu('tempistica-i'), 'Producción(3), Creadxrs(1), Meditación(1), Performance(3), Bandas en vivo(1), DJ(3), Audiovisual(3), Exposición(1), Charlas(2), Pintura en vivo(1), Circo(2), Cocina(7), Armonía(2), Rush(5), Otros(6)')
  assert.equal(menu('alterego'), 'Producción(3), DJ(2), Espacio(1)')
  assert.equal(menu('entropia-mapping'), 'Mapping(2)')
  assert.equal(menu('keuken-aonikenk'), 'Eventos(4)'); assert.equal(menu('espacio-ave-fenix'), 'Eventos(4)')
  assert.equal(menu('rama-cerratto'), 'Participaciones(15), Obras(1), Organizaciones(1)')
  assert.equal(menu('rayo'), 'Participaciones(2)'); assert.equal(menu('club-weyba'), 'Eventos producidos(2), Integrantes(1)')
  assert.equal(menu('in-session'), 'Eventos producidos(1), Integrantes(2)'); assert.equal(menu('kirtan-rock'), 'Conciertos(1)')
  assert.equal(menu('cultura-del-sur'), ''); assert.equal(menu('federico-urdinez'), 'Organizaciones(2)')
})

test('etiquetas por contexto (D-40) sobre los CSV', () => {
  const ids = (slug: string) => secciones(slug).map((s) => s.id)
  assert.deepEqual(ids('keuken-aonikenk'), ['eventos'])
  assert.deepEqual(ids('espacio-ave-fenix'), ['eventos'])
  assert.deepEqual(ids('kirtan-rock'), ['conciertos'])
  assert.deepEqual(ids('rayo'), ['participaciones'])
  assert.deepEqual(ids('rama-cerratto'), ['participaciones', 'obras', 'organizaciones'])
  assert.deepEqual(ids('alterego'), ['produccion', 'dj', 'espacio'])
  assert.deepEqual(ids('soma'), ['produccion', 'meditacion', 'actividades', 'performance', 'bandas-en-vivo', 'dj', 'vj', 'otros'])
  assert.deepEqual(secciones('rama-cerratto').find((s) => s.id === 'participaciones')!.nodos.length, 15) // los 15 eventos, una vez cada uno
  assert.deepEqual(secciones('club-weyba').map((s) => s.id), ['eventos-producidos', 'integrantes'])
  // El área de Tropical y el menú de una entidad con áreas no usan secciones (D-24).
  assert.equal(padreDe(ady, id('obras'), 'ENTIDAD'), id('tropical-poncho'))
})

// D-46 / D-47: el portfolio de una persona sobre los CSV. `rol` son los chips; SOMA une el PRODUJO y el COLABORO_EN de Rama en una sola fila.
const portafolio = (slug: string, hoy?: string) => seccionesDe(ady, id(slug), vocab, hoy)
  .map((s) => `${s.label}: ` + s.nodos.map((q) => ady.nodos.get(q.id)!.label + (q.rol ? ` — ${q.rol}` : '')).join(' | '))

test('D-46: Rama Cerratto lee su portfolio; SOMA una vez, "Producción · DJ"', () => {
  assert.deepEqual(portafolio('rama-cerratto'), [
    'Participaciones: Alterego — Producción · DJ | Entropía — Producción · DJ · VJ | Anomalia — Producción · DJ | Punk Estelar — Producción · DJ | Punk Solar — Producción · DJ | ESPORA — Producción | Tropical Posporno: Distopia — Producción | C.E.P.A. — Producción | NUDO — Producción | SOMA — Producción · DJ | SOMA beta — Producción · DJ | Tropical Posporno — Producción | Tempistica II — Producción | Tempistica I — Producción · DJ | Kutral — Producción',
    'Obras: Entropía (Mapping) — Mapping',
    'Organizaciones: Tropical Poncho — Fundadxr',
  ])
})

test('D-47: con hoy = 2026-10-20 el único evento próximo de Rama y de Keuken Aonikenk es Alterego, arriba', () => {
  const p = seccionesDe(ady, id('rama-cerratto'), vocab, '2026-10-20').find((s) => s.id === 'participaciones')!
  assert.equal(p.proximos, 1); assert.equal(ady.nodos.get(p.nodos[0].id)!.label, 'Alterego')
  const e = seccionesDe(ady, id('keuken-aonikenk'), vocab, '2026-10-20').find((s) => s.id === 'eventos')!
  assert.equal(e.proximos, 1); assert.equal(ady.nodos.get(e.nodos[0].id)!.label, 'Alterego')
  assert.ok(!('proximos' in secciones('rama-cerratto')[0]))
})

test('D-46: personas de referencia, sección por sección (los números de 04.1-NEURONAS.md)', () => {
  assert.deepEqual(portafolio('luca-zisa'), [
    'Participaciones: Alterego — DJ | Punk Estelar — Producción · Live set | Punk Solar — Producción · Live set',
    'Organizaciones: Club Weyba — Fundador | Luca Zisa x Gaspar Fatum — Integra',
  ])
  assert.deepEqual(portafolio('juan-balladobres'), ['Participaciones: ESPORA — Live set · Charla', 'Organizaciones: Outro x Melodrumma — Integra | Sello Rojo — Integra'])
  assert.deepEqual(portafolio('laura-trotta'), [
    'Participaciones: Anomalia — Producción · Audiovisual | SOMA — Producción', 'Organizaciones: Post.xno — Integra | Tropical Poncho — Comunicación', 'Colaboraciones: Agus Mansilla',
  ])
  assert.deepEqual(portafolio('melodrumma'), ['Participaciones: C.E.P.A. — Producción · Convocade', 'Organizaciones: Outro x Melodrumma — Integra'])
  assert.deepEqual(portafolio('julieta-agriano'), ['Participaciones: ESPORA — Charla', 'Organizaciones: WIP — Producción · Fundadora'])
  assert.deepEqual(portafolio('rayo'), ['Participaciones: Tropical Posporno: Distopia — Convocade | Tropical Posporno — Invitade'])
  assert.deepEqual(portafolio('aggromance'), ['Participaciones: Anomalia — DJ'])
  assert.deepEqual(portafolio('rochi'), []); assert.deepEqual(portafolio('mailen-lazzarone'), [])
})

test('D-46: un PRODUJO y un COLABORO_EN "Artista" de la misma persona son UNA fila con dos chips (Mechi Botta, Malvon Di Ritta; 2026-10-24)', () => {
  const filasDe = (slug: string, evento: string) => seccionesDe(ady, id(slug), vocab).filter((s) => s.id === 'participaciones')
    .flatMap((s) => s.nodos.filter((q) => ady.nodos.get(q.id)!.label === evento).map((q) => q.rol))
  assert.deepEqual(filasDe('mechi-botta', 'Tempistica I'), ['Producción · Creadxr'])
  assert.deepEqual(filasDe('mechi-botta', 'Tempistica II'), ['Producción · Creadxr'])
  assert.deepEqual(filasDe('mechi-botta', 'Kutral'), ['Creadxr']) // sin PRODUJO: solo el chip de creadxr
  assert.deepEqual(filasDe('malvon-di-ritta', 'SOMA'), ['Producción']) // una sola fila
  assert.deepEqual(filasDe('malvon-di-ritta', 'Kutral'), ['Creadxr'])
})

test('D-46: una organización lee Eventos producidos, Participaciones e Integrantes (Tropical no: 261029-hui)', () => {
  assert.deepEqual(portafolio('club-weyba'), ['Eventos producidos: Alterego | Luca Zisa en Ave Fenix', 'Integrantes: Luca Zisa — Fundador'])
  assert.deepEqual(portafolio('in-session'), ['Eventos producidos: SOMA', 'Integrantes: Fede Fragas | Luciano Rodriguez'])
  // 261029-hui: roles.json `ocultar` saca Integrantes y Ex integrantes de Tropical (sus cinco INTEGRA siguen en el grafo). El PRODUJO al revés Tropical -> Malvon está descartado.
  assert.equal(secciones('tropical-poncho').map((s) => `${s.label}(${s.nodos.length})`).join(', '), 'Eventos producidos(16), Participaciones(2)')
  assert.deepEqual(portafolio('malvon-di-ritta').at(-1), 'Organizaciones: Post.xno — Fundador | Tropical Poncho — Integra')
  // Los dos COLABORO_EN sin rol de Tropical no se leen como producidos.
  const part = secciones('tropical-poncho').find((s) => s.id === 'participaciones')!.nodos.map((q) => ady.nodos.get(q.id)!.label).sort()
  assert.deepEqual(part, ['Concierto Público #4 ft Tropical Poncho', 'Luca Zisa en Ave Fenix'])
  assert.ok(secciones('tropical-poncho').find((s) => s.id === 'eventos-producidos')!.nodos.every((q) => !q.rol?.includes('Producción'))) // la sección ya lo dice
  // Su red sigue mostrando las 5 áreas en el menú (D-24): el portfolio es solo la ficha (04.1-09).
  assert.equal(agrupadoresDe(ady, id('tropical-poncho')).length, 5)
})

test('D-49: cada ex integrante ve su organización pasada; Tropical no muestra Integrantes ni Ex integrantes (261029-hui) y las otras sí', () => {
  const resumen = (slug: string) => seccionesDe(ady, id(slug), vocab, HOY).map((s) => `${s.label}(${s.nodos.length})`).join(', ')
  assert.equal(resumen('tropical-poncho'), 'Eventos producidos(16), Participaciones(2)')
  // Sin `ocultar` seguirían ahí: el dato está en el grafo, solo se esconde del portfolio.
  const sinOcultar = { ...vocab, portfolios: vocab.portfolios!.map((q) => ({ ...q, ocultar: undefined })) }
  assert.equal(seccionesDe(ady, id('tropical-poncho'), sinOcultar, HOY).map((s) => s.label).slice(2).join(', '), 'Integrantes, Ex integrantes')
  for (const slug of ['club-weyba', 'in-session', 'post-xno']) assert.ok(portafolio(slug, HOY).some((l) => l.startsWith('Integrantes')), slug)
  assert.equal(portafolio('mechi-botta', HOY).find((l) => l.startsWith('Organizaciones')), 'Organizaciones: Tropical Poncho — Producción · 2021–2023')
  assert.equal(portafolio('laura-trotta', HOY).find((l) => l.startsWith('Organizaciones')), 'Organizaciones: Post.xno — Integra | Tropical Poncho — Comunicación · hasta 2023')
  assert.equal(portafolio('la-er', HOY).find((l) => l.startsWith('Organizaciones')), 'Organizaciones: Tropical Poncho — Integró · 2023–2024')
  assert.equal(portafolio('malvon-di-ritta', HOY).find((l) => l.startsWith('Organizaciones')), 'Organizaciones: Post.xno — Fundador | Tropical Poncho — Integró · 2022–2024')
  // Sin cambio: Rama sigue integrando Tropical y Post.xno sigue con sus dos integrantes.
  assert.equal(portafolio('rama-cerratto', HOY).find((l) => l.startsWith('Organizaciones')), 'Organizaciones: Tropical Poncho — Fundadxr')
  assert.deepEqual(portafolio('post-xno', HOY), portafolio('post-xno'))
  assert.deepEqual(portafolio('post-xno', HOY).at(-1), 'Integrantes: Laura Trotta | Malvon Di Ritta — Fundador')
})

test('D-46: sin portfolio nada cambia (eventos, obras, lugares, bandas)', () => {
  assert.equal(secciones('tempistica-i').length, 15) // 14 + Creadxrs (Mechi Botta, 2026-10-24); assert.deepEqual(secciones('entropia-mapping').map((s) => s.id), ['mapping'])
  assert.deepEqual(secciones('espacio-ave-fenix').map((s) => s.id), ['eventos']); assert.deepEqual(secciones('cultura-del-sur'), [])
})

test('censo D-46: en toda entidad con portfolio ningún nodo se repite y ninguna contraparte de participación se pierde', () => {
  const PART = ['COLABORO_EN', 'CORREALIZO', 'PRODUJO', 'INTEGRA']
  let con = 0
  for (const hoy of [undefined, HOY]) for (const n of nodos.filter((x) => x.nodeType === 'ENTIDAD' && ['persona', 'productora', 'colectivo', 'sello'].includes(x.subtipo))) {
    const ids = seccionesDe(ady, n.id, vocab, hoy).flatMap((s) => s.nodos.map((q) => q.id))
    // Tropical oculta Integrantes y Ex integrantes (261029-hui): todas sus contrapartes persona.
    const contrapartes = new Set(vinculos.filter((v) => PART.includes(v.tipoVinculo) && (v.origen === n.id || v.destino === n.id)).map((v) => (v.origen === n.id ? v.destino : v.origen))
      .filter((x) => n.id !== id('tropical-poncho') || ady.nodos.get(x)!.subtipo !== 'persona'))
    assert.equal(new Set(ids).size, ids.length, `${n.label}: nodo repetido`)
    assert.deepEqual([...new Set(ids)].sort(), [...contrapartes].sort(), `${n.label}: contraparte perdida`)
    con++
  }
  assert.equal(con, 302) // 151 entidades, sin `hoy` y con HOY (D-49)
})

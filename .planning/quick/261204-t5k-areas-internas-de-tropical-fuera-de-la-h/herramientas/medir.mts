// Medicion pura de 261204-t5k (sin Next ni WebGL): que escena ve cada red, antes y despues del cambio.
// uso: node --experimental-strip-types medir.mts <csv|URL> [--chequear] [--contra <json>]  -> un JSON por stdout.
//   csv  = data/curaduria/{nodos,vinculos}.csv, mismo mapeo que neuronas.test.ts.
//   URL  = un unico GET al /api/topologia de un servidor local; ningun otro metodo.
// Con --chequear sale con codigo 1 e imprime `fallas`. Con --contra suma `cambian` (claves de `firmas` distintas de las del archivo).
// Con --volcar <archivo> escribe la topologia leida (la capturadora la sirve en lugar de /api/topologia: no hay base local levantada).
// La duena de un area se calcula ACA, desde los vinculos crudos (COMPONE entrante desde una ENTIDAD): un oraculo independiente,
// esta herramienta nunca importa `duenasDe`.
import { readFileSync, writeFileSync } from 'node:fs'
import { construirAdyacencia } from '../../../../src/lib/vista/adyacencia.ts'
import { resolverVista } from '../../../../src/lib/vista/resolverVista.ts'
import { leerCsv } from '../../../../scripts/migracion/csv.ts'
import { indexarSlugs } from '../../../../src/lib/red/slugs.ts'
import { LIMITE_HOME } from '../../../../src/lib/red/home.ts'
import { agrupadoresDe } from '../../../../src/lib/red/menus.ts'
import { LIMITE_VISTA, subgrafoDe, vistaDe, type EstadoRed } from '../../../../src/lib/red/url.ts'
import type { NodeType, NodoGrafo, Subgrafo, TipoVinculo, VinculoGrafo } from '../../../../src/types/vista.ts'

const args = process.argv.slice(2)
const fuente = args[0]
const chequear = args.includes('--chequear')
const contra = args.includes('--contra') ? args[args.indexOf('--contra') + 1] : null
if (!fuente) { console.error('uso: medir.mts <csv|URL> [--chequear] [--contra <json>]'); process.exit(2) }

async function leerTopologia(): Promise<Subgrafo> {
  if (fuente !== 'csv') {
    const r = await fetch(fuente) // GET, nada mas
    if (!r.ok) throw new Error(`GET ${fuente}: ${r.status}`)
    return (await r.json()) as Subgrafo
  }
  const leer = (f: string) => leerCsv(readFileSync(new URL(`../../../../data/curaduria/${f}`, import.meta.url), 'utf8'))
  const filas = leer('nodos.csv').filter((r) => r.descartar !== 'si')
  const vivos = new Set(filas.map((r) => r.id))
  const nodos: NodoGrafo[] = filas.map((r) => ({
    id: r.id, nodeType: r.node_type as NodeType, subtipo: r.subtipo, label: r.label, vizParams: { shape: r.shape || 'Marble', color: r.color || '#8AE2C8' },
    isStub: r.is_stub === 'si', fecha: r.fecha || undefined, ...(r.thumb && { thumb: r.thumb }),
  }))
  const vinculos: VinculoGrafo[] = leer('vinculos.csv').filter((r) => r.descartar !== 'si' && vivos.has(r.origen) && vivos.has(r.destino))
    .map((r) => ({ id: r.id, origen: r.origen, destino: r.destino, tipoVinculo: r.tipo_vinculo as TipoVinculo, rol: r.rol || undefined, desde: r.desde || undefined, hasta: r.hasta || undefined }))
  return { nodos, vinculos }
}

const topo = await leerTopologia()
if (args.includes('--volcar')) writeFileSync(args[args.indexOf('--volcar') + 1], JSON.stringify(topo))
const ady = construirAdyacencia(topo)
const idx = indexarSlugs(topo.nodos)
const nodoDe = (id: string) => ady.nodos.get(id)!
const slugDe = (id: string) => idx.slugPorId.get(id)!

// Oraculo: ENTIDAD -> COMPONE -> AGRUPACION. `duenas`: area -> ids de sus duenas; `areasDe`: entidad -> ids de sus areas.
const duenas = new Map<string, Set<string>>()
const areasDe = new Map<string, Set<string>>()
for (const v of topo.vinculos) {
  if (v.tipoVinculo !== 'COMPONE' || !ady.nodos.has(v.origen) || !ady.nodos.has(v.destino)) continue
  if (nodoDe(v.origen).nodeType !== 'ENTIDAD' || nodoDe(v.destino).nodeType !== 'AGRUPACION') continue
  if (!duenas.has(v.destino)) duenas.set(v.destino, new Set())
  duenas.get(v.destino)!.add(v.origen)
  if (!areasDe.has(v.origen)) areasDe.set(v.origen, new Set())
  areasDe.get(v.origen)!.add(v.destino)
}

const E = (slug: string | null, prof: number | null = null, raiz: boolean | null = null): EstadoRed =>
  ({ enfocado: slug, red: slug, prof, semilla: null, raiz, puentes: null })
const escena = (slug: string | null, prof: number | null = null, raiz: boolean | null = null) =>
  subgrafoDe(ady, idx, E(slug, prof, raiz), [], { semilla: 'auditoria', limiteHome: LIMITE_HOME }).sub

const tipos = (nodos: readonly NodoGrafo[]) => {
  const t: Record<string, number> = {}
  for (const n of nodos) t[n.nodeType] = (t[n.nodeType] ?? 0) + 1
  return t
}
// Dibujable = los dos extremos estan en la escena: lo que deja pasar el adaptador.
const dibujables = (s: Subgrafo) => { const ids = new Set(s.nodos.map((n) => n.id)); return s.vinculos.filter((v) => ids.has(v.origen) && ids.has(v.destino)) }
const resumen = (s: Subgrafo) => ({ n: s.nodos.length, tipos: tipos(s.nodos), dibujables: dibujables(s).length })
const hash = (xs: string[]) => { let h = 0; for (const c of xs.sort().join(',')) h = (Math.imul(31, h) + c.charCodeAt(0)) | 0; return (h >>> 0).toString(16) }
const firma = (s: Subgrafo) => `${s.nodos.length}:${hash(s.nodos.map((n) => n.id))}`

const fallas: string[] = []
const falla = (m: string) => fallas.push(m)

// Home
const home = escena(null)
const homeOut = { ...resumen(home), agrupaciones: home.nodos.filter((n) => n.nodeType === 'AGRUPACION').map((n) => n.label).sort() }

// Entidades con areas (la entrada de cada una)
const conAreas: Record<string, unknown> = {}
for (const n of topo.nodos) {
  if (n.nodeType !== 'ENTIDAD' || agrupadoresDe(ady, n.id).length === 0) continue
  const slug = slugDe(n.id)
  const s = escena(slug)
  const mias = areasDe.get(n.id) ?? new Set<string>()
  const ids = new Set(s.nodos.map((x) => x.id))
  const dib = dibujables(s)
  const areasEnEscena = [...mias].filter((a) => ids.has(a))
  const sinUnir: string[] = []
  for (let i = 0; i < areasEnEscena.length; i++) for (let j = i + 1; j < areasEnEscena.length; j++) {
    const [a, b] = [areasEnEscena[i], areasEnEscena[j]]
    if (!dib.some((v) => (v.origen === a && v.destino === b) || (v.origen === b && v.destino === a))) sinUnir.push(`${nodoDe(a).label}|${nodoDe(b).label}`)
  }
  const r1 = escena(slug, null, true)
  const p2 = escena(slug, 2)
  conAreas[slug] = {
    ...resumen(s), raizVisible: ids.has(n.id), areas: s.nodos.filter((x) => x.nodeType === 'AGRUPACION').map((x) => x.label).sort(),
    virtuales: dib.filter((v) => v.virtual).length, sinUnir,
    raiz1: { n: r1.nodos.length, raizVisible: r1.nodos.some((x) => x.id === n.id), dibujables: dibujables(r1).length },
    prof2: { ...resumen(p2), areasPresentes: [...mias].filter((a) => p2.nodos.some((x) => x.id === a)).length, areasDeLaEntidad: mias.size },
  }
  // E1: la escena son exactamente sus areas, sin la raiz, y cada par queda unido por un unico vinculo dibujable.
  if (mias.size <= LIMITE_VISTA) {
    const e1 = s.nodos.length === mias.size && s.nodos.every((x) => mias.has(x.id))
    const pares = (mias.size * (mias.size - 1)) / 2
    const unicos = new Set(dib.map((v) => [v.origen, v.destino].sort().join('|')))
    if (!e1 || dib.length !== pares || unicos.size !== pares || sinUnir.length) falla(`E1 ${slug}: ${s.nodos.length} nodos, ${dib.length} dibujables (esperado ${mias.size} y ${pares}), sinUnir ${sinUnir.length}`)
    // E2: con raiz=1 esta la raiz
    if (!r1.nodos.some((x) => x.id === n.id)) falla(`E2 ${slug}: con raiz=1 la raiz no esta`)
    // F2: la duena con ?prof=2 ve sus areas (entran en el tope).
    const p2o = (conAreas[slug] as { prof2: { areasPresentes: number } }).prof2
    if (p2o.areasPresentes !== mias.size) falla(`F2 ${slug}: con ?prof=2 ve ${p2o.areasPresentes} de sus ${mias.size} areas`)
  }
}

// Fugas: redes (todo nodo, sin ?prof y con ?prof=2) que muestran un area de otra entidad.
const fugas: string[] = []
const firmas: Record<string, string> = {}
for (const n of topo.nodos) {
  const slug = slugDe(n.id)
  for (const prof of [null, 2]) {
    const s = escena(slug, prof)
    const clave = prof === null ? slug : `${slug}?prof=${prof}`
    firmas[clave] = firma(s)
    const ajenas = s.nodos.filter((x) => x.nodeType === 'AGRUPACION' && duenas.has(x.id) && x.id !== n.id && !duenas.get(x.id)!.has(n.id)).map((x) => x.label)
    if (ajenas.length) fugas.push(`${clave}: ${ajenas.sort().join(', ')}`)
  }
}

// H1: el home no tiene areas con duena. F1: ninguna red muestra un area ajena.
for (const x of home.nodos) if (x.nodeType === 'AGRUPACION' && duenas.has(x.id)) falla(`H1: el home muestra el area ${x.label}`)
if (fugas.length) falla(`F1: ${fugas.length} redes muestran un area ajena (p. ej. ${fugas[0]})`)

const ref = (slug: string, prof: number | null = null) => (idx.idPorSlug.has(slug) ? resumen(escena(slug, prof)) : null)
const ramaP2 = idx.idPorSlug.has('rama-cerratto')
  ? resolverVista(ady, { ...vistaDe(E('rama-cerratto', 2), idx.idPorSlug.get('rama-cerratto')!, 'ENTIDAD', false, true), limite: 1e9 }).nodos.length
  : null
const salida: Record<string, unknown> = {
  fuente: fuente === 'csv' ? 'csv' : 'base local (GET /api/topologia)',
  totales: { nodos: topo.nodos.length, vinculos: topo.vinculos.length },
  home: homeOut,
  conAreas,
  referencias: {
    'rama-cerratto': ref('rama-cerratto'), 'rama-cerratto?prof=2': { ...ref('rama-cerratto', 2), sinTope: ramaP2 },
    soma: ref('soma'), alterego: ref('alterego'), 'federico-urdinez': ref('federico-urdinez'),
  },
  fugas: { cantidad: fugas.length, redes: fugas },
  firmas,
}

if (contra) {
  const antes = JSON.parse(readFileSync(contra, 'utf8')).firmas as Record<string, string>
  const cambian = Object.keys({ ...antes, ...firmas }).filter((k) => antes[k] !== firmas[k]).sort()
  salida.cambian = cambian
  // E3: sin ?prof solo cambian las entidades con areas.
  const raros = cambian.filter((k) => !k.includes('?prof=') && !(k in conAreas))
  if (raros.length) falla(`E3: cambian redes sin areas y sin ?prof: ${raros.join(', ')}`)
}

if (chequear) salida.fallas = fallas
console.log(JSON.stringify(salida, null, 2))
process.exit(chequear && fallas.length ? 1 : 0)

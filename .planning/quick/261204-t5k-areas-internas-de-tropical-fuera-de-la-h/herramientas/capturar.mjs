// Capturas y chequeos de 261204-t5k contra `next start -p 3002` (ANTES: control de base, ver el PLAN). Adaptada de 261126-owv.
// uso: node capturar.mjs <dirCapturas> <salida.jsonl> [filtro]   (`filtro` = subcadena de `${vp}-${escena}`)
// TOPOLOGIA=<json> sirve ese archivo en lugar de /api/topologia (medir.mts csv --volcar): no hay base levantada y no se toca ninguna.
// Con ANTES=1 captura y registra sin chequear. Sale con codigo 1 si algun chequeo falla (lista `fallas` al final).
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const require = createRequire(process.env.PLAYWRIGHT_DIR ?? 'file:///C:/Users/ramac/.claude/skills/gstack/node_modules/')
const { chromium } = require('playwright')
const [, , dir, salidaArchivo, filtro] = process.argv
mkdirSync(dir, { recursive: true })
const base = process.env.BASE ?? 'http://localhost:3002'
const ANTES = process.env.ANTES === '1'
const topologia = process.env.TOPOLOGIA ? readFileSync(process.env.TOPOLOGIA, 'utf8') : null
// Un navegador por escena: Chrome bloquea WebGL en el proceso despues de varias perdidas de contexto seguidas.
const lanzar = () => chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const salida = [], fallas = []
const log = (o) => { salida.push(o); console.log(JSON.stringify(o)) }
const falla = (donde, que) => { fallas.push(`${donde}: ${que}`) }
const VPS = [['desktop', { width: 1280, height: 800 }], ['mobile', { width: 390, height: 844 }]]
const ESCENAS = [
  ['home', '/?perf=1'],
  ['tropical', '/entidad/tropical-poncho?perf=1'],
  ['obras-en-tropical', '/entidad/obras?red=tropical-poncho&perf=1'],
  ['obras', '/entidad/obras?perf=1'],
  ['rama', '/entidad/rama-cerratto?perf=1'],
]

async function abrir(ctx, ruta, espera = 120000) {
  if (topologia) await ctx.route('**/api/topologia', (r) => r.fulfill({ contentType: 'application/json', body: topologia }))
  const p = await ctx.newPage()
  p.on('pageerror', (e) => { log({ pageerror: e.message }); falla(ruta, `pageerror ${e.message}`) })
  p.on('console', (m) => { if (m.type() === 'error') log({ consoleError: m.text().slice(0, 200) }) })
  await p.goto(base + ruta, { timeout: 120000 })
  await p.waitForFunction(() => window.__sinapsis && document.querySelector('.cargando--fuera'), null, { timeout: espera })
  await p.waitForTimeout(5000)
  return p
}
// Lo que la escena tiene adentro y lo que el navegador muestra: nodos [nombre, nodeType], links (virtuales con extremos por nombre), titulo y activo.
const medir = (p) => p.evaluate(async () => {
  const e = window.__sinapsis
  const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
  await frames()
  const nombreDe = (x) => (typeof x === 'object' ? x.name : e.graph.graphData().nodes.find((n) => n.id === x)?.name)
  const { nodes, links } = e.graph.graphData()
  const porTipo = {}
  for (const n of nodes) porTipo[n.nodeType] = (porTipo[n.nodeType] ?? 0) + 1
  const titulo = (sel) => {
    const el = document.querySelector(sel)
    if (!el) return { texto: null, visible: false }
    const cs = getComputedStyle(el)
    return { texto: el.textContent, visible: cs.display !== 'none' && cs.visibility !== 'hidden' && el.getClientRects().length > 0 }
  }
  return {
    ...e._perf(), ctxPerdido: e.renderer.getContext().isContextLost(),
    nodos: nodes.map((n) => [n.name, n.nodeType]), porTipo,
    links: links.length,
    virtuales: links.filter((l) => l.virtual).map((l) => [nombreDe(l.source), nombreDe(l.target)]),
    tituloEntidad: titulo('.tituloRed__entidad'), tituloRed: titulo('.tituloRed__red'),
    activo: document.querySelector('[aria-current="true"]')?.textContent ?? null,
  }
})
const norm = (s) => (s ?? '').trim().toLowerCase()
// El titulo que se ve: en escritorio el de la entidad, en mobile el de la red (overlay.css).
const tituloVisible = (m) => norm([m.tituloEntidad, m.tituloRed].filter((t) => t.visible).map((t) => t.texto).join(' '))
const nombres = (m) => m.nodos.map(([n]) => n)
const tiene = (m, n) => nombres(m).some((x) => norm(x) === norm(n))

function chequear(donde, escena, vp, m) {
  const t = m.porTipo
  const n = m.nodos.length
  if (m.ctxPerdido) falla(donde, 'contexto WebGL perdido')
  if (escena === 'home') {
    if (t.AGRUPACION) falla(donde, `${t.AGRUPACION} AGRUPACION en el home (esperado 0)`)
  } else if (escena === 'tropical') {
    if (n === 0 || Object.keys(t).some((k) => k !== 'AGRUPACION')) falla(donde, `tipos ${JSON.stringify(t)} (esperado solo AGRUPACION: la raiz no esta)`)
    if (m.virtuales.length !== (n * (n - 1)) / 2) falla(donde, `${m.virtuales.length} virtuales (esperado ${(n * (n - 1)) / 2})`)
    if (m.virtuales.some(([a, b]) => !tiene(m, a) || !tiene(m, b))) falla(donde, 'un virtual con un extremo fuera de la escena')
    if (!tituloVisible(m).includes('tropical poncho')) falla(donde, `titulo "${tituloVisible(m)}"`)
  } else if (escena === 'obras-en-tropical') {
    if (n === 0 || Object.keys(t).some((k) => k !== 'AGRUPACION') || !tiene(m, 'Obras')) falla(donde, `escena ${JSON.stringify(t)} sin Obras o con otro tipo`)
    if (norm(m.activo) !== 'obras') falla(donde, `activo "${m.activo}" (esperado Obras)`)
    if (vp === 'desktop' && !tituloVisible(m).includes('tropical poncho')) falla(donde, `titulo "${tituloVisible(m)}"`)
  } else if (escena === 'obras') {
    if (tiene(m, 'Obras') || tiene(m, 'Tropical Poncho')) falla(donde, 'Obras o Tropical Poncho estan en la escena de Obras')
    if (!tituloVisible(m).includes(vp === 'desktop' ? 'tropical poncho' : 'obras')) falla(donde, `titulo "${tituloVisible(m)}"`)
    if (norm(m.activo) !== 'obras') falla(donde, `activo "${m.activo}" (esperado Obras)`)
  } else if (escena === 'rama') {
    if (t.ENTIDAD !== 1 || Object.keys(t).some((k) => !['ENTIDAD', 'EVENTO', 'OBRA'].includes(k))) falla(donde, `tipos ${JSON.stringify(t)} (esperado 1 ENTIDAD, el resto EVENTO u OBRA)`)
  }
}

for (const [vp, viewport] of VPS) {
  for (const [nombre, ruta] of ESCENAS) {
    if (filtro && !`${vp}-${nombre}`.includes(filtro)) continue
    const b = await lanzar()
    const ctx = await b.newContext({ viewport, hasTouch: viewport.width < 800, isMobile: viewport.width < 800 })
    const p = await abrir(ctx, ruta)
    const m = await medir(p) // medir ANTES de capturar: la captura de Chrome headless puede hacer perder el contexto WebGL (es del arnes)
    m.captura = await p.screenshot({ path: `${dir}/${vp}-${nombre}.png` }).then(() => true, () => false)
    log({ vp, escena: nombre, ...m })
    if (!ANTES) chequear(`${vp}-${nombre}`, nombre, vp, m)
    await b.close()
  }
}
writeFileSync(salidaArchivo, salida.map((o) => JSON.stringify(o)).join('\n') + '\n')
console.log(JSON.stringify({ fallas }, null, 2))
process.exit(fallas.length ? 1 : 0)

// Segunda pasada de la migración: CSV curado + dump de Mongo -> Postgres.
// Falla todo junto antes de tocar la base si algo no valida (D-09).
import fs from 'node:fs'
import path from 'node:path'
import pg from 'pg'
import { leerCsv } from './csv.ts'
import { cargarFuentes, metadataPorId } from './dumps.ts'
import { esquemaDe, horarioOk, validarDetalle } from '../../src/lib/red/detalle.ts'
import type { BloqueDef } from '../../src/lib/red/detalle.ts'
// D-58: las reglas por fila (y el armado de viz_params) son las mismas que usa la web; acá queda solo lo que es del CSV.
import { erroresNodo, erroresVinculo, vizParamsDe } from '../../src/lib/red/validar.ts'
// leerCsv da Record<string, string>: las columnas las garantiza el header del CSV, como antes de la extracción.
import type { FilaNodo, FilaVinculo } from '../../src/lib/red/validar.ts'
// D-59: la misma derivación que pobló 005, así una base cargada desde CSV queda igual que la migrada.
import { indexarSlugs } from '../../src/lib/red/slugs.ts'

// La metadata sale de las dos fuentes, normalizada en dumps.ts — el mismo módulo que usa
// el export, para que ambas pasadas vean exactamente lo mismo.
const metadataDeFuentes = metadataPorId(cargarFuentes().nodos)

const csvDir = path.resolve(process.cwd(), 'data/curaduria')
const filasNodos = leerCsv(fs.readFileSync(path.join(csvDir, 'nodos.csv'), 'utf8'))
const filasVinculos = leerCsv(fs.readFileSync(path.join(csvDir, 'vinculos.csv'), 'utf8'))

// D-43: la ficha curada (bloques de contenido, horario, Entradas) viaja de fichas.json a metadata.ficha hasta que exista
// la UI de alta (M2). Clave = id del nodo; `_nodo` es el label, solo de control.
type EntradaFicha = { _nodo?: unknown; horario?: unknown } & Record<string, unknown>
const fichas = JSON.parse(fs.readFileSync(path.join(csvDir, 'fichas.json'), 'utf8')) as Record<string, EntradaFicha>
const bloquesPorDefecto = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'src/lib/red/bloques.json'), 'utf8')) as Record<string, BloqueDef[]>

const esSi = (v: string | undefined) => (v ?? '').trim().toLowerCase() === 'si'

// --- Validación: juntar todos los errores antes de escribir nada ---
const errores: string[] = []
const idsNodoVistos = new Set<string>()
const nodosVivos = new Set<string>() // sobreviven al filtrado por descartar

filasNodos.forEach((fila, i) => {
  const numeroFila = i + 2 // +1 header, +1 base 1
  if (idsNodoVistos.has(fila.id)) errores.push(`nodos.csv línea ${numeroFila}: id repetido "${fila.id}"`)
  idsNodoVistos.add(fila.id)

  if (esSi(fila.descartar)) return // no valida filas descartadas

  nodosVivos.add(fila.id)

  for (const e of erroresNodo(fila as FilaNodo)) errores.push(`nodos.csv línea ${numeroFila}: ${e}`)
})

const idsVinculoVistos = new Set<string>()
filasVinculos.forEach((fila, i) => {
  const numeroFila = i + 2
  if (idsVinculoVistos.has(fila.id)) errores.push(`vinculos.csv línea ${numeroFila}: id repetido "${fila.id}"`)
  idsVinculoVistos.add(fila.id)

  if (esSi(fila.descartar)) return

  for (const e of erroresVinculo(fila as FilaVinculo)) errores.push(`vinculos.csv línea ${numeroFila}: ${e}`)
})

// La ficha se valida con el mismo borde que la lee la API: lo que acá se descarta, allá se esconde. Falla entero.
for (const [id, { _nodo, ...ficha }] of Object.entries(fichas)) {
  const fila = filasNodos.find((f) => f.id === id && !esSi(f.descartar))
  const donde = `fichas.json "${String(_nodo ?? id)}"`
  if (!fila) { errores.push(`${donde}: el id "${id}" no es un nodo vivo de nodos.csv`); continue }
  if (_nodo !== fila.label) errores.push(`${donde}: _nodo no coincide con el label "${fila.label}"`)
  if (fila.node_type === 'AGRUPACION') errores.push(`${donde}: un área es una neurona navegable, no contenido; la ficha es solo de ENTIDAD, OBRA y EVENTO`)
  if (ficha.horario !== undefined && !horarioOk(ficha.horario)) errores.push(`${donde}: horario debe ser un texto de 1 a 40 sin HTML`)
  const descartes: string[] = []
  validarDetalle({ ficha }, esquemaDe(bloquesPorDefecto, fila.node_type, fila.subtipo.trim()), descartes)
  for (const dsc of descartes) errores.push(`${donde}: ${dsc}`)
  // D-52: las dos raíces de la estructura que crece tienen que ser nodos vivos, si no el motor no la puede colocar.
  const raices = (ficha.crecimiento as { raices?: unknown } | undefined)?.raices
  if (Array.isArray(raices)) for (const r of raices) { const id = String((r as { id?: unknown } | null)?.id); if (!nodosVivos.has(id)) errores.push(`${donde}: crecimiento.raices "${id}" no es un nodo vivo de nodos.csv`) }
}

if (errores.length > 0) {
  console.error(`${errores.length} error(es) de validación:`)
  for (const e of errores) console.error(`  - ${e}`)
  process.exit(1)
}

// --- Mapeo ---
let thumbsSinResolver = 0

const nodosACargar = filasNodos.filter((f) => !esSi(f.descartar))
const vinculosACargar = filasVinculos.filter(
  (f) => !esSi(f.descartar) && nodosVivos.has(f.origen) && nodosVivos.has(f.destino)
)

// Un nodo escrito a mano en la planilla no está en ningún dump: metadata vacía, no es un error.
function metadataDe(id: string): Record<string, unknown> {
  const { _nodo, ...ficha } = fichas[id] ?? {}
  return { ...metadataDeFuentes.get(id), ...(id in fichas && { ficha }) }
}

const { slugPorId } = indexarSlugs(nodosACargar.map((f) => ({ id: f.id, label: f.label })))

const nodosParaInsertar = nodosACargar.map((f) => {
  let thumb: string | null = f.thumb || null
  if (thumb?.startsWith('REVISAR:')) {
    // ponytail: thumb queda en NULL mientras el prefijo REVISAR: siga puesto. Los archivos están en
    // collectiveConscience (solo lectura). Se resuelve cuando se decida dónde se sirven los assets
    // — en la fase 4 o 5, editando la columna thumb del CSV.
    console.log(`thumb sin resolver: ${f.label}`)
    thumbsSinResolver++
    thumb = null
  }
  return {
    id: f.id,
    node_type: f.node_type,
    subtipo: f.subtipo.trim(),
    label: f.label,
    slug: slugPorId.get(f.id)!,
    descripcion_breve: f.descripcion_breve || null,
    disciplina: f.disciplina || null,
    thumb,
    viz_params: vizParamsDe(f.node_type, f.id, { shape: f.shape, color: f.color, thumb }),
    is_stub: esSi(f.is_stub),
    fecha: f.fecha.trim() === '' ? null : f.fecha,
    metadata: metadataDe(f.id),
  }
})

const vinculosParaInsertar = vinculosACargar.map((f) => ({
  id: f.id,
  origen: f.origen,
  destino: f.destino,
  tipo_vinculo: f.tipo_vinculo,
  rol: f.rol || null,
  desde: f.desde?.trim() || null,
  hasta: f.hasta?.trim() || null,
  descripcion: null as string | null,
}))

// --- Escritura ---
const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  console.error('Falta DATABASE_URL')
  process.exit(1)
}

const { Client } = pg
const client = new Client({ connectionString: databaseUrl })
await client.connect()

try {
  await client.query('BEGIN')
  // ponytail: reemplazo total de la base. Sirve mientras la planilla y fichas.json sean la única fuente; con edición en vivo (M2)
  // reimportar borraría lo cargado por lxs creadxrs, y el CASCADE vacía también permisos y slugs_anteriores. Correrlo con un
  // .env.local que apunte a Neon reemplaza producción entera (D-43). El guard de D-58 (solo localhost, y nada cargado desde la
  // web) llega en 04.2-06; hasta entonces, solo contra una base descartable.
  await client.query('TRUNCATE vinculos, nodos RESTART IDENTITY CASCADE')

  for (const n of nodosParaInsertar) {
    await client.query(
      `INSERT INTO nodos
        (id, node_type, subtipo, label, slug, descripcion_breve, thumb, viz_params, is_stub, fecha, disciplina, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        n.id, n.node_type, n.subtipo, n.label, n.slug, n.descripcion_breve, n.thumb,
        JSON.stringify(n.viz_params), n.is_stub, n.fecha, n.disciplina,
        JSON.stringify(n.metadata),
      ]
    )
  }

  for (const v of vinculosParaInsertar) {
    await client.query(
      `INSERT INTO vinculos (id, origen, destino, tipo_vinculo, rol, desde, hasta, descripcion)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [v.id, v.origen, v.destino, v.tipo_vinculo, v.rol, v.desde, v.hasta, v.descripcion]
    )
  }

  await client.query('COMMIT')
} catch (err) {
  await client.query('ROLLBACK')
  console.error(`import falló, sin cambios en la base: ${(err as Error).message}`)
  process.exit(1)
} finally {
  await client.end()
}

const nodosDescartados = filasNodos.length - nodosACargar.length
const vinculosDescartados = filasVinculos.length - vinculosParaInsertar.length

console.log(`nodos importados:    ${nodosParaInsertar.length} (descartados: ${nodosDescartados})`)
console.log(`vinculos importados: ${vinculosParaInsertar.length} (descartados: ${vinculosDescartados})`)
console.log(`thumbs sin resolver: ${thumbsSinResolver}`)

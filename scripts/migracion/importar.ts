// Segunda pasada de la migración: CSV curado + dump de Mongo -> Postgres, sin destruir nada (D-58 enmendada, DATA-14).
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
// D-59: el nickname de un nodo nuevo sale como en crearNodo (panel): derivado del label, válido, no reservado y libre.
import { slugCandidato, slugValido } from '../../src/lib/red/slugs.ts'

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

// Inserta la fila o, si el id ya existe y nadie la tocó desde la web, actualiza las columnas que trae el CSV (`propias`; el slug
// nunca) y solo si alguna cambió, así reimportar lo mismo no escribe nada. updated_at se mueve con el cambio: un formulario del
// panel abierto sobre esa fila ve el conflicto (D-62) en vez de pisarlo. Devuelve si escribió.
async function upsert(tabla: 'nodos' | 'vinculos', fila: Record<string, unknown>, propias: string[]): Promise<boolean> {
  const cols = Object.keys(fila)
  const nuevo = propias.map((c) => `EXCLUDED.${c}`).join(', ')
  const { rowCount } = await client.query(
    `INSERT INTO ${tabla} AS t (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')})
     ON CONFLICT (id) DO UPDATE SET (${propias.join(', ')}, updated_at) = (${nuevo}, now())
     WHERE t.updated_by IS NULL AND t.borrado_en IS NULL AND (${propias.map((c) => `t.${c}`).join(', ')}) IS DISTINCT FROM (${nuevo})`,
    Object.values(fila),
  )
  return rowCount === 1
}

type Cuenta = { nuevos: number; actualizados: number; sinCambios: number }
const cuentaNodos: Cuenta = { nuevos: 0, actualizados: 0, sinCambios: 0 }
const cuentaVinculos: Cuenta = { nuevos: 0, actualizados: 0, sinCambios: 0 }
const contar = (c: Cuenta, existia: boolean, escribio: boolean) => {
  if (!escribio) c.sinCambios++
  else if (existia) c.actualizados++
  else c.nuevos++
}
const salteados: string[] = []

try {
  await client.query('BEGIN')
  // ponytail: dos fuentes, la planilla y la web, y la web gana por fila entera (D-58 enmendada): lo editado desde el panel
  // (updated_by) o borrado (borrado_en) no se pisa ni se revive; se saltea y se lista. Nunca borra (sacar una fila del CSV no la
  // saca de la base: se borra desde el panel) y no toca cuentas, permisos, invitaciones, solicitudes, reclamos ni slugs_anteriores.
  // Techo: un cambio del CSV a una fila ya editada en la web no entra; se hace desde el panel. Salida: merge por campo si hace falta.
  const con005 = await client.query(
    `SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'nodos' AND column_name = 'slug'`,
  )
  if (!con005.rowCount) throw new Error('la base no tiene la migración 005 (nodos.slug); corré db/migrate.mjs contra esta base antes de importar')

  // FOR UPDATE: una edición web simultánea espera al COMMIT, así la lista de salteados es exacta.
  const nodosEnBase = new Map((await client.query<{ id: string; slug: string; editado: boolean; borrado: boolean }>(
    'SELECT id, slug, updated_by IS NOT NULL AS editado, borrado_en IS NOT NULL AS borrado FROM nodos FOR UPDATE',
  )).rows.map((r) => [r.id, r]))
  type Clave = { origen: string; destino: string; tipo_vinculo: string; rol: string | null }
  const vinculosEnBase = new Map((await client.query<Clave & { id: string; editado: boolean; borrado: boolean }>(
    `SELECT id, origen, destino, tipo_vinculo, rol, updated_by IS NOT NULL AS editado, borrado_en IS NOT NULL AS borrado
       FROM vinculos FOR UPDATE`,
  )).rows.map((r) => [r.id, r]))
  // vinculos_sin_duplicado (001) es sobre (origen, destino, tipo_vinculo, rol): el mismo vínculo creado desde la web con otro id gana.
  const clave = (v: Clave) => JSON.stringify([v.origen, v.destino, v.tipo_vinculo, v.rol])
  const idPorClave = new Map([...vinculosEnBase.values()].map((v) => [clave(v), v.id]))

  // Un nodo nuevo recibe nickname (D-59) en orden de id, como indexarSlugs, saltando reservados y lo ocupado en nodos y
  // slugs_anteriores; uno existente conserva el suyo aunque el CSV le cambie el label.
  const tomados = new Set((await client.query<{ slug: string }>('SELECT slug FROM nodos UNION ALL SELECT slug FROM slugs_anteriores')).rows.map((r) => r.slug))
  const slugNuevo = new Map<string, string>()
  for (const n of nodosParaInsertar.filter((n) => !nodosEnBase.has(n.id)).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    let i = 1
    let slug = slugCandidato(n.label, i)
    while (slugValido(slug) || tomados.has(slug)) slug = slugCandidato(n.label, ++i)
    tomados.add(slug)
    slugNuevo.set(n.id, slug)
  }

  for (const n of nodosParaInsertar) {
    const previo = nodosEnBase.get(n.id)
    if (previo?.borrado || previo?.editado) {
      salteados.push(`nodo ${previo.borrado ? 'borrado' : 'editado'} desde la web: ${n.label} (${n.id})`)
      continue
    }
    const fila = { ...n, slug: previo?.slug ?? slugNuevo.get(n.id)!, viz_params: JSON.stringify(n.viz_params), metadata: JSON.stringify(n.metadata) }
    const propias = Object.keys(fila).filter((c) => c !== 'id' && c !== 'slug')
    contar(cuentaNodos, !!previo, await upsert('nodos', fila, propias))
  }

  for (const v of vinculosParaInsertar) {
    const previo = vinculosEnBase.get(v.id)
    const extremoBorrado = [v.origen, v.destino].find((id) => nodosEnBase.get(id)?.borrado)
    const otro = idPorClave.get(clave(v))
    const porque = previo?.borrado ? 'borrado desde la web'
      : previo?.editado ? 'editado desde la web'
      : extremoBorrado ? `su extremo ${extremoBorrado} fue borrado desde la web`
      : otro && otro !== v.id ? `ya existe con otro id (${otro})`
      : null
    if (porque) {
      salteados.push(`vínculo ${porque}: ${v.id} (${v.origen} -> ${v.destino}, ${v.tipo_vinculo})`)
      continue
    }
    contar(cuentaVinculos, !!previo, await upsert('vinculos', v, Object.keys(v).filter((c) => c !== 'id')))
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
const total = (c: Cuenta) => c.nuevos + c.actualizados + c.sinCambios
const detalle = (c: Cuenta) => `nuevos: ${c.nuevos}, actualizados: ${c.actualizados}, sin cambios: ${c.sinCambios}`

console.log(`nodos importados:    ${total(cuentaNodos)} (descartados: ${nodosDescartados}; ${detalle(cuentaNodos)})`)
console.log(`vinculos importados: ${total(cuentaVinculos)} (descartados: ${vinculosDescartados}; ${detalle(cuentaVinculos)})`)
console.log(`thumbs sin resolver: ${thumbsSinResolver}`)
console.log(`salteados, la web gana: ${salteados.length}`)
for (const s of salteados) console.log(`  - ${s}`)

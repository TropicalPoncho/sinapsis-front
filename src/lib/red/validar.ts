// Reglas por fila de nodos y vínculos (D-58): las usan el import (scripts/migracion/importar.ts) y las Server Actions del panel,
// para que la misma regla dé el mismo texto en los dos bordes. Puro: sin fs ni efectos; importar.ts lo carga con strip-types.
// Los mensajes van sin prefijo de archivo ni de línea: el import se lo pone, las acciones los muestran tal cual.
import { HTML } from './detalle.ts'
import { vigenciaOk } from './fechas.ts'

export const NODE_TYPES = new Set(['ENTIDAD', 'OBRA', 'EVENTO', 'AGRUPACION'])
export const TIPOS_VINCULO = new Set([
  'COMPONE', 'COLABORO_EN', 'CORREALIZO', 'PRODUJO', 'INTEGRA', 'INSPIRO', 'REGISTRO', 'SUCEDE_EN', 'PRECEDE',
])

// DATA-03/DATA-06: paleta de marca (src/styles/style.css --ColorPalette-*, mismo array que
// COLORS_ARRAY en src/engine/graph/constants.js). Color elegido al azar (determinista por id) de
// acá por nodo — no por tipo: la primera versión mezclaba tonos de un único verde por node_type y
// se veía todo turquesa, nada distinto de sus vecinos. Sin negro: es el mismo color de fondo de
// la escena (background.js), un nodo negro sería invisible.
export const PALETA = ['#8AE2C8', '#578CCB', '#9900FF', '#FF0074', '#FFBC00', '#FFFFFF']

// Pool de formas por tipo para el nodo que no trae `shape` curado a mano en el CSV — sin esto,
// todo ENTIDAD (la gran mayoría del dataset) caía en la misma forma única y se veían todos
// idénticos. `shapeVariado` elige una del pool de forma determinista por id (ver seedDe): la
// misma red se ve siempre igual entre reimports, pero cada nodo del mismo tipo es visualmente
// distinto de sus pares.
// 'Noise' queda afuera a propósito: NoiseThreeObject es una esfera lisa con material estándar,
// un placeholder de cuando se sacó una textura rota (ver noiseThreeObject.js) — no aporta
// variedad visual, es indistinguible de "sin forma".
const SHAPES_POR_TIPO: Record<string, string[]> = {
  ENTIDAD: ['Marble', 'Perlin', 'CrossedLines', 'Lights', 'Twist'],
  OBRA: ['Perlin', 'Marble', 'CrossedLines'],
  EVENTO: ['Wave Line', 'Twist', 'Lights', 'Fire'],
  AGRUPACION: ['Twist', 'CrossedLines', 'Perlin Noise', 'Lights'],
}

// Si la fila trae `shape`, esa manda siempre — la forma 3D es curaduría visual y varias
// obras la tienen elegida a mano (Kutral es Fire, Tempistica es Twist, SOMA es Lights). Perderla
// por asignar del pool sería borrar una decisión de autorx.

// Los tipos que el motor tiene registrados con `static type`. Validar acá evita que un nombre
// mal escrito llegue a runtime, donde ThreeObjectManager tira "Invalid ThreeObject Class type"
// y el nodo simplemente no se dibuja.
export const SHAPES_VALIDAS = new Set([
  'BlackHole', 'CrossedLines', 'Fire', 'Image', 'Lights', 'Lines', 'Marble', 'Noise', 'Particles',
  'Perlin', 'Perlin Noise', 'Portal', 'SimpleText', 'Text', 'Twist', 'Wave Line',
])

// Controles numéricos del editor de forma (viz_params, escalares): rango, valor por defecto y en qué formas tienen efecto (sin
// `formas` = en todas). Los usan el editor, la acción que guarda y la vista previa, para que no diverjan.
const ANIMADAS = ['BlackHole', 'CrossedLines', 'Fire', 'Lights', 'Marble', 'Perlin', 'Perlin Noise', 'Portal', 'Twist', 'Wave Line']
export const CONTROLES: { clave: string; etiqueta: string; min: number; max: number; paso: number; defecto: number; formas?: string[] }[] = [
  { clave: 'size', etiqueta: 'Tamaño', min: 0.5, max: 2, paso: 0.1, defecto: 1 },
  { clave: 'speed', etiqueta: 'Velocidad', min: 0, max: 0.25, paso: 0.005, defecto: 0.05, formas: ANIMADAS },
  { clave: 'lineCount', etiqueta: 'Cantidad de líneas', min: 10, max: 200, paso: 5, defecto: 70, formas: ['CrossedLines'] },
  { clave: 'ringCount', etiqueta: 'Cantidad de anillos', min: 1, max: 8, paso: 1, defecto: 4, formas: ['BlackHole'] },
  { clave: 'openingWidth', etiqueta: 'Ancho de la abertura', min: 6, max: 20, paso: 1, defecto: 11, formas: ['Portal'] },
]
export const controlesDe = (shape: string) => CONTROLES.filter((c) => !c.formas || c.formas.includes(shape))

// Lo que el editor manda (texto) como escalares dentro de rango; lo vacío o ajeno a la forma no se toca.
export function escalaresDe(shape: string, campos: Record<string, string>): Record<string, number> {
  return Object.fromEntries(controlesDe(shape)
    .filter((c) => campos[c.clave]?.trim() && Number.isFinite(Number(campos[c.clave])))
    .map((c) => [c.clave, Math.min(c.max, Math.max(c.min, Number(campos[c.clave])))]))
}

// Velocidad base de la animación de cada forma (viz_params.speed), igual para todo nodo — sin
// variación por id (era ±40%, sacada a pedido: "quiero que sea igual para todes por ahora").
// Historial: 1.0 original -> 0.3 (-70%) -> 0.12 (-60% más; recién ahí se entendió que
// Lights/Fire/WaveLine tenían un `this.speed` hardcodeado que pisaba este valor, así que ninguno
// de los dos recortes anteriores se había aplicado de verdad en esos tres) -> 0.05 (-58% más).
const SPEED_DEFAULT = 0.05

// Seed determinista por (id, sal) — FNV-1a 32 bits normalizada a [0,1) con tres decimales. Sin
// fuente aleatoria: reimportar no puede reacomodar la animación de toda la red. La sal separa los
// distintos usos (shape/speed/noise) para que no varíen en lockstep unos con otros.
export function seedDe(id: string, sal = ''): number {
  const texto = id + sal
  let h = 0x811c9dc5
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  const normalizado = (h >>> 0) / 0xffffffff
  return Math.round(normalizado * 1000) / 1000
}

// Elige una forma del pool del tipo, determinista por id. Sin pool para el tipo (no debería
// pasar, los 4 node_type están cubiertos), cae a la primera forma válida como piso.
export function shapeVariado(nodeType: string, id: string): string {
  const pool = SHAPES_POR_TIPO[nodeType] ?? ['Marble']
  return pool[Math.floor(seedDe(id, ':shape') * pool.length) % pool.length]
}

// ±40% sobre la base: mismo mecanismo de variedad reproducible que `shapeVariado`, para que dos
// nodos del mismo tipo no se vean idénticos en velocidad/ruido además de en forma.
function variar(id: string, sal: string, base: number, amplitud: number): number {
  return Math.round((base + (seedDe(id, sal) - 0.5) * 2 * amplitud) * 100) / 100
}

// Color determinista por id: uno de la paleta, no una mezcla del mismo tono — la primera versión
// de esto (mezclar hacia blanco/negro un único verde por tipo) daba variación real pero seguía
// leyéndose "todo turquesa, todo lo mismo".
export function colorDeNodo(id: string): string {
  return PALETA[Math.floor(seedDe(id, ':color') * PALETA.length) % PALETA.length]
}

// viz_params de un nodo: solo escalares (T-04.2-08; el CHECK nodos_viz_params_escalares de 001 es la última red).
// Si hay thumb real, el shape por defecto es Image — el logo manda sobre el genérico por tipo. Solo cuando ni la fila ni el
// thumb dicen nada, cae al pool variado por tipo. `color` opcional: pisa el color por hash cuando se quiere uno puntual.
export function vizParamsDe(nodeType: string, id: string, o: { shape?: string; color?: string; thumb?: string | null } = {}) {
  return {
    shape: o.shape?.trim() || (o.thumb ? 'Image' : shapeVariado(nodeType, id)),
    color: o.color?.trim() || colorDeNodo(id),
    // Igual para todos los nodos por ahora — a pedido, sin variación por id (antes ±40%).
    speed: SPEED_DEFAULT,
    noise: variar(id, ':noise', 0.5, 0.2),
    seed: seedDe(id),
  }
}

export type FilaNodo = {
  node_type: string; subtipo: string; label: string; descripcion_breve?: string; fecha?: string; shape?: string; color?: string
}

export function erroresNodo(fila: FilaNodo): string[] {
  const errores: string[] = []
  if (!NODE_TYPES.has(fila.node_type)) errores.push(`node_type inválido "${fila.node_type}"`)
  // El vocabulario válido lo impone la FK contra `subtipos`; acá solo se atrapa el vacío,
  // que produciría un error de FK mucho menos legible.
  if (fila.subtipo.trim() === '') errores.push('subtipo vacío')
  const shape = fila.shape?.trim() ?? ''
  if (shape !== '' && !SHAPES_VALIDAS.has(shape)) errores.push(`shape "${shape}" no está registrada en el motor`)
  const color = fila.color?.trim() ?? ''
  if (color !== '' && !/^#[0-9a-fA-F]{6}$/.test(color)) errores.push(`color "${color}" no es #RRGGBB`)
  if (fila.label.trim() === '') errores.push('label vacío')
  if (fila.label.length > 120) errores.push('label de más de 120 caracteres')
  if (HTML.test(fila.label)) errores.push('label con HTML')
  if (fila.descripcion_breve && fila.descripcion_breve.length > 200) errores.push('descripcion_breve de más de 200 caracteres')
  const fecha = fila.fecha ?? ''
  if (fecha.trim() !== '' && isNaN(Date.parse(fecha))) errores.push(`fecha no parseable "${fecha}"`)
  return errores
}

export type FilaVinculo = { tipo_vinculo: string; rol?: string; origen: string; destino: string; desde?: string; hasta?: string }

export function erroresVinculo(fila: FilaVinculo): string[] {
  const errores: string[] = []
  if (fila.tipo_vinculo === 'CUSTOM') errores.push('CUSTOM no existe en tipo_vinculo, el matiz va en rol')
  else if (!TIPOS_VINCULO.has(fila.tipo_vinculo)) errores.push(`tipo_vinculo inválido "${fila.tipo_vinculo}"`)
  if (fila.rol && fila.rol.length > 60) errores.push('rol de más de 60 caracteres')
  if (fila.origen === fila.destino) errores.push(`origen y destino iguales "${fila.origen}"`)
  // D-49: el período solo se lee en INTEGRA; un evento ya tiene su fecha y un dato que la app no lee no entra callado.
  // ponytail: literal INTEGRA, el mismo que en seccionesDe; salida: sumar el tipo acá y allá cuando otro vínculo lea vigencia.
  const desde = fila.desde?.trim() ?? ''
  const hasta = fila.hasta?.trim() ?? ''
  if ((desde || hasta) && fila.tipo_vinculo !== 'INTEGRA') {
    errores.push('desde/hasta solo se leen en INTEGRA (D-49); un evento ya tiene su fecha')
  } else if (!vigenciaOk(desde, hasta)) {
    errores.push('desde/hasta deben ser AAAA, AAAA-MM o AAAA-MM-DD, y hasta no puede ser anterior a desde')
  }
  return errores
}

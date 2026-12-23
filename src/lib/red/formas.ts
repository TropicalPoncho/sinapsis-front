// Catálogo de formas: ÚNICO lugar donde se declara una forma fuera del motor. Sumar una = su clase en src/engine/threeObjects/
// (con `static type` igual a la clave de acá, registrada en registerTypes.js) + una entrada en FORMAS. El editor, la validación y
// el guardado salen de esto. Cada control es un escalar de viz_params que la clase lee como `node.<clave>` (nunca código).
// ponytail: el `defecto` se repite en la clase (`node.x ?? defecto`); si divergen, que la clase reciba los defectos del catálogo.
export type Control = { clave: string; etiqueta: string; min: number; max: number; paso: number; defecto: number }
// `oculta`: ya no se ofrece en el editor, pero los nodos que la tienen la siguen mostrando y se pueden guardar.
type Forma = { nombre: string; oculta?: boolean; animada?: boolean; controles?: Control[] }

const c = (clave: string, etiqueta: string, min: number, max: number, paso: number, defecto: number): Control => ({ clave, etiqueta, min, max, paso, defecto })

export const TAMANO = c('size', 'Tamaño', 0.5, 2, 0.1, 1)
export const VELOCIDAD = c('speed', 'Velocidad', 0, 0.25, 0.005, 0.05)

export const FORMAS: Record<string, Forma> = {
  SpikeStar: { nombre: 'Estrella de púas', animada: true, controles: [
    c('starPoints', 'Cantidad de puntas', 8, 80, 1, 30),
    c('starPointLength', 'Largo de las puntas', 0.2, 2, 0.1, 1),
    c('starPointWidth', 'Ancho de las puntas', 0.2, 3, 0.1, 1),
  ] },
  StripedOrb: { nombre: 'Capas', animada: true, controles: [
    c('layerCount', 'Cantidad de capas', 5, 40, 1, 16),
    c('layerWave', 'Ondulación', 0, 4, 0.1, 1),
    c('layerGap', 'Separación', 0.4, 1.6, 0.05, 1),
  ] },
  LoopKnot: { nombre: 'Lazos', animada: true, controles: [
    c('loopCount', 'Cantidad de lazos', 2, 18, 1, 7),
    c('loopTwist', 'Torsión', 0, 3, 0.1, 1),
    c('strokeWidth', 'Grosor del trazo', 0.4, 3, 0.1, 1),
  ] },
  BlackHole: { nombre: 'Agujero negro', animada: true, controles: [
    c('ringCount', 'Cantidad de anillos', 1, 8, 1, 4),
    c('ringWave', 'Ondulación de los anillos', 0, 3, 0.1, 1),
  ] },
  Cymatics: { nombre: 'Cimática', animada: true, controles: [
    c('symmetryCount', 'Pétalos', 2, 12, 1, 6),
    c('ringCount', 'Anillos', 1, 8, 1, 3),
    c('grainCount', 'Cantidad de granos', 1000, 12000, 500, 5000),
  ] },
  CrossedLines: { nombre: 'Líneas cruzadas', animada: true, controles: [
    c('lineCount', 'Cantidad de líneas', 10, 200, 5, 70),
    c('lineOpacity', 'Opacidad de las líneas', 0.05, 1, 0.05, 0.6),
  ] },
  Fire: { nombre: 'Fuego', animada: true, controles: [
    c('fireHeight', 'Altura de las llamas', 0, 30, 0.5, 10),
  ] },
  Image: { nombre: 'Imagen' },
  Lights: { nombre: 'Luces', animada: true, controles: [
    c('lightsStrength', 'Deformación', 0, 12, 0.1, 3),
    c('colorChange', 'Variación de color', 0, 10, 0.1, 2),
  ] },
  Lines: { nombre: 'Líneas', controles: [
    c('meshOpacity', 'Opacidad', 0.05, 1, 0.05, 0.3),
    c('meshDetail', 'Detalle', 1, 3, 1, 3),
  ] },
  Marble: { nombre: 'Mármol', animada: true, controles: [
    c('marbleIterations', 'Detalle de las vetas', 5, 200, 5, 100),
    c('marbleDepth', 'Profundidad', 0, 2, 0.05, 0.4),
    c('marbleSmoothing', 'Suavizado', 0, 1, 0.05, 0.5),
    c('marbleDisplacement', 'Movimiento de las vetas', 0, 3, 0.05, 0.8),
    c('marbleRoughness', 'Rugosidad', 0, 1, 0.05, 0.5),
  ] },
  Noise: { nombre: 'Esfera lisa', controles: [
    c('surfaceRoughness', 'Rugosidad', 0, 1, 0.05, 0.6),
  ] },
  Particles: { nombre: 'Partículas', controles: [
    c('particleCount', 'Cantidad de partículas', 10, 150, 5, 50),
    c('connectionDistance', 'Distancia a la que se unen', 5, 40, 1, 15),
    c('maxConnections', 'Uniones máximas por partícula', 1, 30, 1, 20),
    c('cloudSize', 'Dispersión', 15, 90, 1, 40),
  ] },
  Perlin: { nombre: 'Magma', animada: true, controles: [
    c('spikeLength', 'Largo de las puntas', 0, 8, 0.1, 2),
    c('spikeWidth', 'Ancho de las puntas', 0.3, 3, 0.1, 1),
    c('spikeCount', 'Cantidad de puntas', 0.5, 8, 0.1, 3),
  ] },
  'Perlin Noise': { nombre: 'Ruido', animada: true, controles: [
    c('dotCount', 'Cantidad de puntos', 10, 400, 10, 250),
    c('dotSize', 'Tamaño de punto', 0.005, 0.08, 0.005, 0.02),
    c('noiseScale', 'Escala del ruido', 0.5, 12, 0.5, 3),
  ] },
  Portal: { nombre: 'Portal', animada: true, controles: [
    c('openingWidth', 'Ancho de la abertura', 6, 20, 1, 11),
  ] },
  SimpleText: { nombre: 'Nombre' },
  Text: { nombre: 'Texto' },
  Twist: { nombre: 'Remolino', animada: true, controles: [
    c('noiseStrength', 'Fuerza del ruido', 0, 12, 0.1, 4),
    c('noiseDensity', 'Densidad del ruido', 0, 8, 0.1, 2.5),
    c('intensity', 'Intensidad', 0, 5, 0.1, 1.5),
    c('frequency', 'Frecuencia del giro', 0, 10, 0.1, 1),
    c('amplitude', 'Amplitud del giro', 0, 10, 0.1, 2),
    c('contrastR', 'Contraste rojo', 0, 1, 0.05, 0.5),
    c('contrastG', 'Contraste verde', 0, 1, 0.05, 0.5),
    c('contrastB', 'Contraste azul', 0, 1, 0.05, 0.5),
    c('oscillationR', 'Oscilación roja', 0, 5, 0.1, 2),
    c('oscillationG', 'Oscilación verde', 0, 5, 0.1, 1),
    c('oscillationB', 'Oscilación azul', 0, 5, 0.1, 0),
    c('phaseR', 'Fase roja', 0, 1, 0.05, 0.3),
    c('phaseG', 'Fase verde', 0, 1, 0.05, 0.6),
    c('phaseB', 'Fase azul', 0, 1, 0.05, 0.2),
  ] },
  'Wave Line': { nombre: 'Ondas', oculta: true, animada: true, controles: [
    c('waveWidth', 'Ancho', 2, 60, 1, 4),
    c('waveHeight', 'Alto', 2, 60, 1, 4),
    c('waveNoiseFrequency1', 'Ruido 1: frecuencia', 0, 10, 0.1, 3),
    c('waveNoiseAmplitude1', 'Ruido 1: amplitud', 0, 3, 0.05, 0.2),
    c('waveNoiseSpeed1', 'Ruido 1: velocidad', 0, 4, 0.1, 1),
    c('waveNoiseFrequency2', 'Ruido 2: frecuencia', 0, 10, 0.1, 2),
    c('waveNoiseAmplitude2', 'Ruido 2: amplitud', 0, 3, 0.05, 0.3),
    c('waveNoiseSpeed2', 'Ruido 2: velocidad', 0, 4, 0.1, 0.8),
    c('colorChange', 'Variación de color', 0, 10, 0.1, 2),
  ] },
}

export const controlesDe = (shape: string): Control[] =>
  [TAMANO, ...(FORMAS[shape]?.animada ? [VELOCIDAD] : []), ...(FORMAS[shape]?.controles ?? [])]

// Todos los controles que existen, sin repetir (los lee la acción que guarda y la página del atelier).
export const CONTROLES: Control[] = [...new Map(Object.keys(FORMAS).flatMap(controlesDe).map((x) => [x.clave, x])).values()]

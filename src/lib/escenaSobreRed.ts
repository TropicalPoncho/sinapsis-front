// Una escena que una pantalla (crear, agenda) le presta a la red de fondo mientras está abierta: la escribe la pantalla y la
// lee el puente (CanvasSinapsis). Mismo patrón que vistaPrevia. `nodos` trae ids de la red publicada o nodos que todavía no
// existen; `panel` es lo que tapa la red, para encuadrar en lo que queda libre.
import type { NodoGrafo, VinculoGrafo } from '../types/vista.ts'

export type EscenaSobreRed = { nodos: (string | NodoGrafo)[]; vinculos: VinculoGrafo[]; enfocado: string; panel: HTMLElement } | null

let actual: EscenaSobreRed = null
let oyente: ((b: EscenaSobreRed) => void) | null = null

export function pedirEscena(b: EscenaSobreRed) {
  actual = b
  oyente?.(b)
}

export function seguirEscena(f: (b: EscenaSobreRed) => void) {
  oyente = f
  if (actual) f(actual)
  return () => { if (oyente === f) oyente = null }
}

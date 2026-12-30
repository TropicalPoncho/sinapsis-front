// El borrador que se está creando, dibujado en la red de fondo: lo escribe el flujo de creación y lo lee el puente
// (CanvasSinapsis). Mismo patrón que vistaPrevia. `nodos` trae ids de la red publicada o nodos que todavía no existen.
import type { NodoGrafo, VinculoGrafo } from '../types/vista.ts'

export type Borrador = { nodos: (string | NodoGrafo)[]; vinculos: VinculoGrafo[]; enfocado: string; panel: HTMLElement } | null

let actual: Borrador = null
let oyente: ((b: Borrador) => void) | null = null

export function pedirBorrador(b: Borrador) {
  actual = b
  oyente?.(b)
}

export function seguirBorrador(f: (b: Borrador) => void) {
  oyente = f
  if (actual) f(actual)
  return () => { if (oyente === f) oyente = null }
}

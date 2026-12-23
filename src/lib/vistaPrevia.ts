// Pedido de vista previa de un nodo: lo escribe el editor de forma del atelier y lo lee el puente (CanvasSinapsis), que puede montar
// antes o después que el editor.
export type VistaPrevia = { nodo: Record<string, unknown>; elemento: HTMLElement } | null

let actual: VistaPrevia = null
let oyente: ((p: VistaPrevia) => void) | null = null

export function pedirVistaPrevia(p: VistaPrevia) {
  actual = p
  oyente?.(p)
}

export function seguirVistaPrevia(f: (p: VistaPrevia) => void) {
  oyente = f
  if (actual) f(actual)
  return () => { if (oyente === f) oyente = null }
}

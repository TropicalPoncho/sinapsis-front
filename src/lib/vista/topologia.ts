// VIST-04: la topología se pide una sola vez y todas las Vistas se resuelven sobre este índice.
// Explorar la red no dispara ninguna petición.
// ponytail: sin revalidación por pedido. Una edición propia se ve al salir del panel, porque el Shell
// olvida y vuelve a pedir la topología (Fase 4.2); la de otra persona, al recargar la página. Techo: sin
// ETag, cada salida del panel baja el dump entero. Salida: un ETag contra /api/topologia (D-19, D-20).

import { construirAdyacencia } from './adyacencia.ts'
import type { Adyacencia } from './adyacencia.ts'
import type { Subgrafo } from '@/types/vista'
import { offsetDeCabeceras } from '../crecimiento/tiempo.ts'

let pendiente: Promise<Adyacencia> | undefined
// Reloj del servidor menos el del cliente (D-52): la estructura que crece depende de la hora y la del visitante puede estar mal.
let offsetServidor = 0
export const ahoraServidor = (): number => Date.now() + offsetServidor

export function cargarAdyacencia(): Promise<Adyacencia> {
  if (!pendiente) {
    pendiente = fetch('/api/topologia')
      .then((res) => {
        if (!res.ok) {
          throw new Error(`topología: HTTP ${res.status}`)
        }
        offsetServidor = offsetDeCabeceras(res.headers.get('date'), res.headers.get('age'), Date.now())
        return res.json() as Promise<Subgrafo>
      })
      .then(construirAdyacencia)
      // Un rechazo (sin red, HTTP no-ok) no se cachea: el próximo llamador reintenta.
      .catch((e) => {
        pendiente = undefined
        throw e
      })
  }
  return pendiente
}

/** Para reintentar, para tests y para refrescar al salir del panel. */
export function olvidarTopologia(): void {
  pendiente = undefined
}

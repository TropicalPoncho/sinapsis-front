// Búsqueda de nodos del panel: sin mayúsculas ni tildes, y lo tipeado nunca es comodín de LIKE.
export const MIN_BUSQUEDA = 2
export const POR_PAGINA = 20

const CON_TILDE = 'áéíóúü'
const SIN_TILDE = 'aeiouu'

// ponytail: translate + LIKE recorre la tabla. Techo: decenas de miles de nodos. Salida: unaccent + índice pg_trgm (migración).
export const sinTildesSql = (columna: string) => `translate(lower(${columna}), '${CON_TILDE}', '${SIN_TILDE}')`

export function patronBusqueda(q: string): string | null {
  const limpio = q.trim().toLowerCase().slice(0, 60).replace(/[áéíóúü]/g, (c) => SIN_TILDE[CON_TILDE.indexOf(c)])
  return limpio.length < MIN_BUSQUEDA ? null : `%${limpio.replace(/[\\%_]/g, '\\$&')}%`
}

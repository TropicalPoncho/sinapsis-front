// Búsqueda de nodos del panel: sin mayúsculas ni tildes, y lo tipeado nunca es comodín de LIKE.
export const MIN_BUSQUEDA = 2
export const POR_PAGINA = 20

const CON_TILDE = 'áéíóúü'
const SIN_TILDE = 'aeiouu'

// ponytail: translate + LIKE recorre la tabla. Techo: decenas de miles de nodos. Salida: unaccent + índice pg_trgm (migración).
export const sinTildesSql = (columna: string) => `translate(lower(${columna}), '${CON_TILDE}', '${SIN_TILDE}')`

export const normalizar = (s: string) => s.trim().toLowerCase().slice(0, 60).replace(/[áéíóúü]/g, (c) => SIN_TILDE[CON_TILDE.indexOf(c)])

// Buscador del home: sobre la topología ya cargada. Primero los que empiezan con lo tipeado.
export function buscarNodos<T extends { label: string }>(nodos: Iterable<T>, q: string, max = 8): T[] {
  const buscado = normalizar(q)
  if (buscado.length < MIN_BUSQUEDA) return []
  return [...nodos]
    .map((n) => ({ n, en: normalizar(n.label).indexOf(buscado) }))
    .filter((r) => r.en >= 0)
    .sort((a, b) => Number(a.en > 0) - Number(b.en > 0) || a.n.label.localeCompare(b.n.label, 'es'))
    .slice(0, max)
    .map((r) => r.n)
}

export function patronBusqueda(q: string): string | null {
  const limpio = normalizar(q)
  return limpio.length < MIN_BUSQUEDA ? null : `%${limpio.replace(/[\\%_]/g, '\\$&')}%`
}

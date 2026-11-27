import type { NodoGrafo } from '../../types/vista.ts'

export interface IndiceSlugs {
  idPorSlug: Map<string, string>
  slugPorId: Map<string, string>
}

export const slugDe = (label: string): string =>
  label.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'nodo'

// D-59: las rutas de primer nivel de la app; un nickname igual pisaría una de ellas.
// ponytail: los reservados se validan solo acá, no con un CHECK; un import o un SQL a mano puede escribir uno.
// Salida: un CHECK en una migración si alguna vez pasa. La base solo valida la forma.
export const RESERVADOS = new Set(['panel', 'invitacion', 'api', 'entidad', 'obra', 'auth', 'admin'])
// La misma regla que el CHECK `nodos_slug_forma` de la migración 005; slugs.test.ts los ata (con 005, en 04.2-03): si se separan, falla.
export const FORMA_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/

export function slugValido(s: string): string | null {
  if (!FORMA_SLUG.test(s)) return 'El nickname tiene que ser minúsculas, números y guiones (sin espacios ni guiones al borde)'
  if (s.length > 80) return 'El nickname puede tener hasta 80 caracteres'
  if (RESERVADOS.has(s)) return 'Ese nickname está reservado'
  return null
}

// ponytail: slug derivado del label (D-19); renombrar un nodo cambia su URL.
// Salida: columna `slug` única en migración 002, poblada por el import con esta misma función.
export function indexarSlugs(nodos: readonly NodoGrafo[]): IndiceSlugs {
  const idPorSlug = new Map<string, string>()
  const slugPorId = new Map<string, string>()
  for (const n of [...nodos].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    const base = slugDe(n.label)
    let slug = base
    for (let i = 2; idPorSlug.has(slug); i++) slug = `${base}-${i}`
    idPorSlug.set(slug, n.id)
    slugPorId.set(n.id, slug)
  }
  return { idPorSlug, slugPorId }
}

export const rutaDe = (n: NodoGrafo, idx: IndiceSlugs): string =>
  `/${n.nodeType === 'OBRA' || n.nodeType === 'EVENTO' ? 'obra' : 'entidad'}/${idx.slugPorId.get(n.id) ?? slugDe(n.label)}`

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
export const RESERVADOS = new Set(['atelier', 'panel', 'recuperar', 'invitacion', 'api', 'entidad', 'obra', 'auth', 'admin'])
// La misma regla que el CHECK `nodos_slug_forma` de la migración 005; slugs.test.ts los ata: si se separan, falla.
export const FORMA_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/

export function slugValido(s: string): string | null {
  if (!FORMA_SLUG.test(s)) return 'El nickname tiene que ser minúsculas, números y guiones (sin espacios ni guiones al borde)'
  if (s.length > 80) return 'El nickname puede tener hasta 80 caracteres'
  if (RESERVADOS.has(s)) return 'Ese nickname está reservado'
  return null
}

// El i-ésimo candidato del nickname de un nodo nuevo (D-59, crearNodo): sufijo -i desde el segundo, cortado para que
// con sufijo no pase de 80 (nodos_slug_forma) y sin guion al final. Quien llama sigue hasta uno válido y libre.
export function slugCandidato(label: string, i: number): string {
  const suf = i > 1 ? `-${i}` : ''
  return slugDe(label).slice(0, 80 - suf.length).replace(/-+$/, '') + suf
}

// El slug es la columna `nodos.slug` (005, D-59): renombrar el label ya no cambia la URL. Se registran primero los que
// la traen; derivar del label (D-19) queda para lo que no la trae: la fixture, y el import, que la puebla con esto mismo.
export function indexarSlugs(nodos: readonly Pick<NodoGrafo, 'id' | 'label' | 'slug'>[]): IndiceSlugs {
  const idPorSlug = new Map<string, string>()
  const slugPorId = new Map<string, string>()
  for (const n of nodos) if (n.slug) { idPorSlug.set(n.slug, n.id); slugPorId.set(n.id, n.slug) }
  for (const n of [...nodos].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    if (n.slug) continue
    const base = slugDe(n.label)
    let slug = base
    for (let i = 2; idPorSlug.has(slug); i++) slug = `${base}-${i}`
    idPorSlug.set(slug, n.id)
    slugPorId.set(n.id, slug)
  }
  return { idPorSlug, slugPorId }
}

export const prefijoDe = (t: NodoGrafo['nodeType']): 'obra' | 'entidad' => (t === 'OBRA' || t === 'EVENTO' ? 'obra' : 'entidad')

export const rutaDe = (n: NodoGrafo, idx: IndiceSlugs): string => `/${prefijoDe(n.nodeType)}/${idx.slugPorId.get(n.id) ?? slugDe(n.label)}`

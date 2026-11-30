// La UI vive en el Shell persistente (layout). Esta ruta existe solo para links duros y NO debe
// renderizar contenido: atrás mostraría la página equivocada.
// Única excepción (D-59, DATA-12): un link duro con un nickname viejo (slugs_anteriores) redirige de forma
// permanente al vigente, con el prefijo de su node_type y la query original. /obra/[slug] reexporta esta página.
import { permanentRedirect } from 'next/navigation'
import { pool } from '../../../lib/db'
import { FORMA_SLUG, prefijoDe } from '../../../lib/red/slugs'
import type { NodeType } from '../../../types/vista'

export default async function Pagina({ params, searchParams }: {
  params: Promise<{ slug: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { slug } = await params
  if (process.env.TOPOLOGIA_FIXTURE === '1' || !FORMA_SLUG.test(slug)) return null
  let destino: string | null = null
  try {
    const { rows } = await pool.query<{ slug: string; node_type: NodeType }>(
      `SELECT n.slug, n.node_type FROM slugs_anteriores a JOIN nodos n ON n.id = a.nodo_id
       WHERE a.slug = $1 AND n.borrado_en IS NULL`,
      [slug],
    )
    if (rows[0]) destino = `/${prefijoDe(rows[0].node_type)}/${rows[0].slug}`
  } catch (error) {
    // Nunca rompe la carga dura: el Shell decide como si el slug no existiera.
    console.error('slugs_anteriores', error)
  }
  if (!destino) return null
  const query = new URLSearchParams()
  for (const [k, v] of Object.entries(await searchParams)) for (const x of [v ?? []].flat()) query.append(k, x)
  const q = query.toString()
  // Fuera del try: permanentRedirect lanza para cortar el render.
  permanentRedirect(q ? `${destino}?${q}` : destino)
}

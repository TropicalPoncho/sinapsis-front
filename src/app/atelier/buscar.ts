'use server'
import { usuarioId } from '../../lib/auth'
import { ID, pool } from '../../lib/db'
import { patronBusqueda, POR_PAGINA, sinTildesSql } from '../../lib/red/busqueda'

export type NodoHallado = { id: string; slug: string; label: string; node_type: string }

// De a POR_PAGINA: pide una fila de más para saber si queda otra tanda.
export async function buscarNodos(q: string, desde = 0, excluir = ''): Promise<{ nodos: NodoHallado[]; hayMas: boolean }> {
  const patron = patronBusqueda(String(q))
  if (!patron || !(await usuarioId())) return { nodos: [], hayMas: false }
  const { rows } = await pool.query<NodoHallado>(
    `SELECT id, slug, label, node_type FROM nodos
      WHERE borrado_en IS NULL AND id <> $2 AND (${sinTildesSql('label')} LIKE $1 OR slug LIKE $1)
      ORDER BY label, id LIMIT ${POR_PAGINA + 1} OFFSET $3`,
    [patron, ID.test(String(excluir)) ? excluir : '', Math.max(0, Math.trunc(Number(desde)) || 0)],
  )
  return { nodos: rows.slice(0, POR_PAGINA), hayMas: rows.length > POR_PAGINA }
}

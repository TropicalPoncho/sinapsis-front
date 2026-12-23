// Detalle profundo de un nodo (D-13, D-38), pedido al Expandir. Solo sale lo que validarDetalle proyecta de
// `metadata.ficha`: los bloques de contenido (el esquema por defecto sale de bloques.json por tipo y subtipo del
// nodo) y Entradas. El metadata legado nunca llega al cliente.

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { conImagenes, esquemaDe, esquemaDeFicha, validarDetalle } from '../../../../lib/red/detalle'
import type { BloqueDef } from '../../../../lib/red/detalle'
import bloques from '../../../../lib/red/bloques.json'
import { ID, pool } from '../../../../lib/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Ruta acotada a fixtures: con una ruta libre, el build de Next 16 mete todo el proyecto en el servidor.
const leer = async (archivo: string) => JSON.parse(await readFile(join(process.cwd(), 'src/lib/red/fixtures', archivo), 'utf8'))

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!ID.test(id)) return Response.json({ error: 'id inválido' }, { status: 400 })
  const config = bloques as Record<string, BloqueDef[]>
  try {
    if (process.env.TOPOLOGIA_FIXTURE === '1') {
      const detalles = await leer('detalles.json')
      const nodo = ((await leer('topologia.json')).nodos as { id: string; nodeType: string; subtipo: string }[]).find((n) => n.id === id)
      return Response.json(validarDetalle(detalles[id], nodo ? esquemaDe(config, nodo.nodeType, nodo.subtipo) : []))
    }
    const { rows } = await pool.query('SELECT node_type, subtipo, metadata FROM nodos WHERE id = $1 AND borrado_en IS NULL', [id])
    if (!rows.length) return Response.json({ error: 'Nodo no encontrado' }, { status: 404 })
    const porDefecto = esquemaDe(config, rows[0].node_type, rows[0].subtipo)
    const imagenes = await pool.query('SELECT clave, alt FROM imagenes WHERE nodo_id = $1 ORDER BY creada_en, id', [id])
    const ficha = rows[0].metadata?.ficha ?? {}
    return Response.json(conImagenes(validarDetalle(rows[0].metadata, porDefecto), esquemaDeFicha(ficha, porDefecto), imagenes.rows))
  } catch (error) {
    console.error('GET /api/nodo/[id]', error)
    return Response.json({ error: 'No se pudo leer el nodo' }, { status: 503 })
  }
}

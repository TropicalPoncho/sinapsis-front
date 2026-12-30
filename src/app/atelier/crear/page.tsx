// /atelier/crear?tipo=evento|obra|serie — sobre la red, sin el fondo opaco del Atelier.
import { redirect } from 'next/navigation'
import { usuarioId } from '../../../lib/auth'
import { pool } from '../../../lib/db'
import { TIPOS_CREAR, type Tipo } from '../../../lib/crear/tipos'
import Crear from './Crear'

export const dynamic = 'force-dynamic'

export default async function Pagina({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const pedido = (await searchParams).tipo ?? ''
  const tipo: Tipo = Object.hasOwn(TIPOS_CREAR, pedido) ? (pedido as Tipo) : 'evento'
  const uid = await usuarioId()
  if (!uid) redirect('/atelier')
  const [subtipos, mios] = await Promise.all([
    pool.query<{ codigo: string; label: string }>('SELECT codigo, label FROM subtipos WHERE node_type = $1 ORDER BY label', [TIPOS_CREAR[tipo].nodeType]),
    pool.query<{ id: string; label: string; node_type: string }>(
      `SELECT n.id, n.label, n.node_type FROM nodos n JOIN permisos p ON p.nodo_id = n.id AND p.usuario_id = $1
        WHERE n.borrado_en IS NULL ORDER BY n.label`, [uid]),
  ])
  return (
    <Crear key={tipo} tipo={tipo} subtipos={subtipos.rows} mios={mios.rows.map((n) => n.id)}
      organizadores={mios.rows.filter((n) => n.node_type === 'ENTIDAD').map(({ id, label }) => ({ id, label }))} />
  )
}

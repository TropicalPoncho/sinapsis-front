// Topes de creación por cuenta. Los números están en ajustes.ts. Cuentan también lo borrado o revocado: crear y borrar no los reinicia.
// ponytail: cuenta y después escribe, sin lock; pedidos simultáneos pueden pasarse por unos pocos. Salida: advisory lock por usuario.
// ponytail: los vínculos entre nodos propios no tienen tope (`vinculos` no tiene fecha de alta); salida: columna de fecha y migración.
import type { Pool } from 'pg'
import { DUENX } from './autorizar.ts'
import { limitesPorDia } from './ajustes.ts'

const DIA = `> now() - interval '24 hours'`
const CREADOS: Record<keyof typeof limitesPorDia, string> = {
  // `nodos` no tiene fecha de alta: cada nodo creado deja el permiso que su autorx se dio a sí mismx.
  nodos: `permisos WHERE usuario_id = $1 AND otorgado_por = $1 AND rol = '${DUENX}' AND creado_en ${DIA}`,
  solicitudes: `solicitudes_vinculo WHERE pedida_por = $1 AND creada_en ${DIA}`,
  invitaciones: `invitaciones WHERE creada_por = $1 AND creada_en ${DIA}`,
  reclamos: `reclamos WHERE usuario_id = $1 AND creado_en ${DIA}`,
}

// El mensaje de error si la cuenta ya llegó al tope, o null.
export async function topeAlcanzado(db: Pick<Pool, 'query'>, usuarioId: string, que: keyof typeof limitesPorDia): Promise<string | null> {
  const { rows } = await db.query<{ es_admin: boolean; n: number }>(
    `SELECT es_admin, (SELECT count(*)::int FROM ${CREADOS[que]}) AS n FROM "user" WHERE id = $1`,
    [usuarioId],
  )
  const max = limitesPorDia[que]
  return rows[0] && !rows[0].es_admin && rows[0].n >= max ? `Llegaste al máximo de ${max} ${que} por día. Probá mañana.` : null
}

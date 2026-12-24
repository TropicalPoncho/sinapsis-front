// Invitaciones (D-57, VINC-03, AUTH-01): el token viaja en el link /invitacion/<token> y, al entrar, en el callbackURL del flujo
// (estado del OAuth de Google o query de la verificación del link por email), nunca en una cookie: el link por email se abre en
// otro navegador y Google no anda dentro de WhatsApp o Instagram (Pitfall 1). En la base solo queda sha256(token).
// Sin `server-only` ni imports de valor de Next o de db.ts, para que node --test cargue lo puro (mismo patrón que autorizar.ts).
import { createHash, randomBytes } from 'node:crypto'
import type { Pool } from 'pg'
import { DUENX } from './autorizar.ts'

const FORMA = /^\/invitacion\/([A-Za-z0-9_-]{43})\/?$/

// 32 bytes aleatorios en base64url: 43 caracteres, sin relleno.
export const nuevoToken = () => randomBytes(32).toString('base64url')

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

// El token de un callbackURL relativo o absoluto (Better Auth valida el origen aparte). Cualquier otra ruta, null.
export function tokenDeCallback(cb: unknown): string | null {
  if (typeof cb !== 'string') return null
  try {
    return FORMA.exec(new URL(cb, 'http://x').pathname)?.[1] ?? null
  } catch {
    return null
  }
}

// A dónde vuelve quien entra (T-04.2-28, open redirect): solo /atelier o una invitación, escritos tal cual. Comparar el texto
// crudo, no un URL parseado, deja afuera '//host', esquemas, '..' y barras invertidas sin casos especiales.
export const destinoEntradaValido = (cb: unknown): cb is string =>
  typeof cb === 'string' && (cb === '/atelier' || /^\/invitacion\/[A-Za-z0-9_-]{43}$/.test(cb) || /^\/conectar\?[\w%.=&+-]+$/.test(cb))

// Condición SQL de una invitación que sirve (alias `i`): sin usar, sin revocar, sin vencer y creada por quien HOY puede invitar a ese
// nodo (admin o dueñx, la regla de 'invitar' de D-55). Sin lo último, quien perdió el permiso vuelve a entrar con un link guardado.
export const VIGENTE = `i.usada_en IS NULL AND i.revocada_en IS NULL AND i.vence_en > now()
  AND EXISTS (SELECT 1 FROM "user" c LEFT JOIN permisos cp ON cp.usuario_id = c.id AND cp.nodo_id = i.nodo_id
               WHERE c.id = i.creada_por AND (c.es_admin OR cp.rol = '${DUENX}'))`

// Vigente y con el nodo vivo. Solo lee: consumirla es aceptarInvitacion (un POST).
export async function invitacionValida(db: Pick<Pool, 'query'>, token: string | null): Promise<boolean> {
  if (!token) return false
  const { rowCount } = await db.query(
    `SELECT 1 FROM invitaciones i JOIN nodos n ON n.id = i.nodo_id AND n.borrado_en IS NULL
      WHERE i.token_hash = $1 AND ${VIGENTE}`,
    [hashToken(token)],
  )
  return !!rowCount
}

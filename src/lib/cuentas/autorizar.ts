// Autorización (D-55): solo editás lo que controlás. Toda escritura del panel pasa por `autorizar`, que lee
// `permisos` y `es_admin` en el momento: la sesión dice quién sos, nunca qué podés tocar (AUTH-06, PERM-02).
// Sin `server-only` ni imports de valor de Next o de db.ts, para que `puede` lo cargue node --test.
// ponytail: sin RLS mientras Next sea la única vía a la base (D-55). Techo: aparece otra vía de acceso (una API
// pública, un cliente directo a Postgres). Salida: RLS obligatorio sobre nodos, vinculos y permisos.

import type { Pool } from 'pg'

// NFC, cinco caracteres: el CHECK permisos_rol_valido compara bytes (Pitfall 6). El rol sale de acá, nunca del cliente.
export const DUENX = 'dueñx'
export const EDITORX = 'editorx'
export type Rol = typeof DUENX | typeof EDITORX
export type Accion = 'editar' | 'vincular' | 'borrar' | 'invitar' | 'otorgar'

// La tabla de D-55 (enmendada 2026-11-27): editorx edita contenido y crea y borra vínculos; dueñx, todo.
export const puede = (esAdmin: boolean, rol: Rol | null, accion: Accion): boolean =>
  esAdmin || rol === DUENX || (rol === EDITORX && (accion === 'editar' || accion === 'vincular'))

export async function autorizar(db: Pick<Pool, 'query'>, usuarioId: string, nodoId: string, accion: Accion): Promise<boolean> {
  const { rows } = await db.query(
    `SELECT u.es_admin, p.rol FROM "user" u
       LEFT JOIN permisos p ON p.usuario_id = u.id AND p.nodo_id = $2
      WHERE u.id = $1`,
    [usuarioId, nodoId],
  )
  return !!rows[0] && puede(rows[0].es_admin, rows[0].rol, accion)
}

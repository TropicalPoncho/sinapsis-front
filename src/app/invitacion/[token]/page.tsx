// Invitación (D-57, VINC-04, UI-23): overlay sobre el canvas persistente, como /atelier (el Shell la trata como ruta privada). Abrirla
// nunca escribe nada: los bots de vista previa de WhatsApp la abren. Consumirla es el botón Aceptar (aceptarInvitacion, un POST).
// Una invitación que no sirve muestra siempre el mismo mensaje, sin decir si no existe, se usó, se revocó, venció o su nodo se borró.
import { headers } from 'next/headers'
import { auth } from '../../../lib/auth'
import { pool } from '../../../lib/db'
import { DUENX } from '../../../lib/cuentas/autorizar'
import { hashToken, tokenDeCallback } from '../../../lib/cuentas/invitacion'
import { aceptarInvitacion } from '../../atelier/invitaciones'
import Cerrar from '../../atelier/Cerrar'
import Entrar from '../../atelier/Entrar'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ enviado?: string; error?: string }> }

export default async function Invitacion({ params, searchParams }: Props) {
  const [{ token: crudo }, { enviado, error }] = await Promise.all([params, searchParams])
  const token = tokenDeCallback('/invitacion/' + crudo)
  const { rows } = token
    ? await pool.query<{ label: string; rol: string }>(
      `SELECT n.label, i.rol FROM invitaciones i JOIN nodos n ON n.id = i.nodo_id AND n.borrado_en IS NULL
        WHERE i.token_hash = $1 AND i.usada_en IS NULL AND i.revocada_en IS NULL AND i.vence_en > now()`,
      [hashToken(token)],
    )
    : { rows: [] }
  const inv = rows[0]
  const sesion = inv ? await auth.api.getSession({ headers: await headers() }) : null
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 text-white">
      <main className="mx-auto flex max-w-[660px] flex-col gap-6 px-6 py-10">
        <header className="flex items-center justify-between">
          <h1 className="text-2xl">Invitación</h1>
          <Cerrar desde={false} />
        </header>
        {!token || !inv ? (
          <p role="alert">Esta invitación ya no sirve: pedile a quien te la mandó una nueva.</p>
        ) : (
          <>
            <p>Te invitaron a <strong>{inv.label}</strong> como {inv.rol === DUENX ? 'dueñx' : 'editorx'}.</p>
            {sesion ? (
              <form action={aceptarInvitacion.bind(null, token)} className="flex flex-col gap-3">
                <p className="text-sm text-white/70">Vas a aceptar con tu cuenta {sesion.user.email}.</p>
                <button type="submit" className="self-start rounded bg-white px-4 py-2 text-black">Aceptar</button>
              </form>
            ) : (
              <Entrar callbackURL={'/invitacion/' + token} enviado={!!enviado} error={!!error} />
            )}
          </>
        )}
      </main>
    </div>
  )
}

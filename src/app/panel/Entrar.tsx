// La entrada, compartida por /panel y /invitacion/<token> (RSC, sin JS de cliente). Primero el email: Google no anda dentro del
// navegador de WhatsApp o Instagram, que es por donde llegan las invitaciones (Pitfall 1). Los dos forms llevan el callbackURL,
// que es de donde el hook de auth.ts lee la invitación.
import { entrarConEmail, entrarConGoogle } from './acciones'
import Link from 'next/link'
import { linkLoginHoras } from '../../lib/cuentas/ajustes'
// Las clases de FormNodo, copiadas: sus constantes viven en un módulo 'use client' y en un RSC serían referencias de cliente.
const CAMPO = 'rounded border border-white/20 bg-black/40 p-2 text-white'
const ETIQUETA = 'flex flex-col gap-1 text-sm text-white/70'

type Props = { callbackURL: string; enviado?: boolean; error?: boolean }

export default function Entrar({ callbackURL, enviado, error }: Props) {
  // Sin credenciales de Google el botón fallaría: no se muestra.
  const conGoogle = !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)
  return (
    <div className="flex flex-col gap-4">
      {/* Mensajes fijos: el texto de los parámetros nunca se muestra. */}
      {enviado && <p role="status">Si este email puede entrar, te llegó un link. Vence en {linkLoginHoras} horas.</p>}
      {error && (
        <p role="alert" className="rounded border border-amber-300/60 bg-amber-300/10 p-3 text-amber-100">
          No pudimos hacerte entrar: el link pudo haber vencido (dura {linkLoginHoras} horas) o ya haberse usado. Pedí otro acá abajo.
          Si es tu primera vez, además necesitás una invitación.
        </p>
      )}
      <form action={entrarConEmail} className="flex flex-col gap-3">
        <input type="hidden" name="callbackURL" value={callbackURL} />
        <label className={ETIQUETA}>Tu email
          <input type="email" name="email" required maxLength={254} autoComplete="email" className={CAMPO} />
        </label>
        <label className={ETIQUETA}>Tu nombre (solo la primera vez; lo ve quien te invitó)
          <input name="nombre" maxLength={80} autoComplete="name" className={CAMPO} />
        </label>
        <button type="submit" className="self-start rounded bg-white px-4 py-2 text-black">Mandame un link</button>
        <p className="text-xs text-white/60">Al entrar aceptás los <Link className="underline" href="/terminos">términos</Link> y la <Link className="underline" href="/privacidad">política de privacidad</Link>.</p>
      </form>
      {conGoogle && (
        <>
          <form action={entrarConGoogle}>
            <input type="hidden" name="callbackURL" value={callbackURL} />
            <button type="submit" className="rounded border border-white/40 px-4 py-2">Entrar con Google</button>
          </form>
          <p className="text-sm text-white/70">Si abriste esto desde WhatsApp o Instagram, abrilo en tu navegador para entrar con Google.</p>
        </>
      )}
    </div>
  )
}

// La entrada, compartida por /atelier y /invitacion/<token> (RSC, sin JS de cliente). Primero el email: Google no anda dentro del
// navegador de WhatsApp o Instagram, que es por donde llegan las invitaciones (Pitfall 1). Los dos forms llevan el callbackURL,
// que es de donde el hook de auth.ts lee la invitación.
import { entrarConEmail, entrarConGoogle } from './acciones'
import Link from 'next/link'
import TarjetaEntrada from './TarjetaEntrada'
import { linkLoginHoras } from '../../lib/cuentas/ajustes'
// Las clases de FormNodo, copiadas: sus constantes viven en un módulo 'use client' y en un RSC serían referencias de cliente.
const CAMPO = 'h-10 rounded-lg border border-white/10 bg-white/5 px-3 text-white transition-colors focus:border-white/40 focus:bg-white/10'
const BOTON = 'boton-barrido flex h-10 w-full items-center justify-center gap-2 rounded-lg text-sm transition-transform hover:scale-[1.02] active:scale-[0.98] motion-reduce:transform-none'
const ETIQUETA = 'flex flex-col gap-1 text-sm text-white/70'

type Props = { callbackURL: string; enviado?: boolean; error?: boolean }

export default function Entrar({ callbackURL, enviado, error }: Props) {
  // Sin credenciales de Google el botón fallaría: no se muestra.
  const conGoogle = !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)
  return (
    <TarjetaEntrada>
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
        <button type="submit" className={`${BOTON} bg-white text-black`}>Mandame un link</button>
        <p className="text-xs text-white/60">Al entrar aceptás los <Link className="underline" href="/terminos">términos</Link> y la <Link className="underline" href="/privacidad">política de privacidad</Link>.</p>
      </form>
      {conGoogle && (
        <>
          <form action={entrarConGoogle}>
            <input type="hidden" name="callbackURL" value={callbackURL} />
            <button type="submit" className={`${BOTON} border border-white/15 bg-white/5 hover:border-white/30`}>
              <LogoGoogle />
              Entrar con Google
            </button>
          </form>
          <p className="text-sm text-white/70">Si abriste esto desde WhatsApp o Instagram, abrilo en tu navegador para entrar con Google.</p>
        </>
      )}
    </div>
    </TarjetaEntrada>
  )
}

// La "G" oficial en sus cuatro colores (guía de marca de Google: no se recolorea).
function LogoGoogle() {
  return (
    <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}

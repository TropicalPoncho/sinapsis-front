// Recuperar la contraseña (D-68), overlay privado como /atelier. Sin ?token pide el email; con él (llega del link del correo,
// que Better Auth redirige acá) pide la contraseña nueva. Sirve también para crear una a quien nunca tuvo.
import Link from 'next/link'
import { cambiarClave, pedirRecuperacion } from '../atelier/acciones'
import Cerrar from '../atelier/Cerrar'
import TarjetaEntrada from '../atelier/TarjetaEntrada'
import { BOTON_ENTRADA, CAMPO_ENTRADA as CAMPO, ETIQUETA_ENTRADA as ETIQUETA } from '../atelier/estilos'

export const dynamic = 'force-dynamic'
const BOTON = `${BOTON_ENTRADA} bg-white text-black`

export default async function Recuperar({ searchParams }: { searchParams: Promise<{ token?: string; error?: string; enviado?: string }> }) {
  const { token, error, enviado } = await searchParams
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#0d0d10] text-white [color-scheme:dark] [font-family:Gotham,sans-serif]">
      <main className="mx-auto flex min-h-full max-w-[420px] flex-col justify-center gap-4 px-6 py-10">
        <header className="flex items-center justify-between"><h1 className="text-xl">Tu contraseña</h1><Cerrar desde={false} /></header>
        <TarjetaEntrada>
          <div className="flex flex-col gap-4">
            {error && <p role="alert" className="text-sm text-amber-100">El link venció o ya se usó (o la contraseña es muy corta). Pedí otro.</p>}
            {enviado && <p role="status" className="text-sm">Si ese email tiene cuenta, te llegó un link. Vence en 1 hora.</p>}
            {token && !error ? (
              <form action={cambiarClave} className="flex flex-col gap-3">
                <input type="hidden" name="token" value={token} />
                <label className={ETIQUETA}>Contraseña nueva (8 o más)
                  <input type="password" name="clave" required minLength={8} maxLength={128} autoComplete="new-password" className={CAMPO} />
                </label>
                <button type="submit" className={BOTON}>Guardar</button>
              </form>
            ) : (
              <form action={pedirRecuperacion} className="flex flex-col gap-3">
                <label className={ETIQUETA}>Tu email
                  <input type="email" name="email" required maxLength={254} autoComplete="email" className={CAMPO} />
                </label>
                <button type="submit" className={BOTON}>Mandame el link</button>
              </form>
            )}
            <Link replace href="/atelier" className="text-sm text-white/70 underline">Volver a entrar</Link>
          </div>
        </TarjetaEntrada>
      </main>
    </div>
  )
}

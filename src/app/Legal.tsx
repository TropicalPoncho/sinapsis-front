// Marco de /privacidad y /terminos: overlay sobre el canvas, como /atelier (el Shell las trata como rutas privadas).
import Link from 'next/link'
import Cerrar from './atelier/Cerrar'
import { contactoPublico } from '../lib/cuentas/ajustes'

export default function Legal({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/85 text-white">
      <main className="mx-auto flex max-w-[660px] flex-col gap-4 px-6 py-10 text-sm leading-relaxed text-white/80 [&_h2]:mt-4 [&_h2]:text-base [&_h2]:text-white [&_ul]:list-disc [&_ul]:pl-5">
        <header className="flex items-center justify-between">
          <h1 className="text-2xl text-white">{titulo}</h1>
          <Cerrar desde={false} />
        </header>
        <p className="text-white/60">Última actualización: 18 de diciembre de 2026.</p>
        {children}
        <h2>Contacto</h2>
        <p>Tropical Poncho — <a className="underline" href={`mailto:${contactoPublico}`}>{contactoPublico}</a></p>
        <p className="flex gap-4"><Link className="underline" href="/privacidad">Privacidad</Link><Link className="underline" href="/terminos">Términos y condiciones</Link></p>
      </main>
    </div>
  )
}

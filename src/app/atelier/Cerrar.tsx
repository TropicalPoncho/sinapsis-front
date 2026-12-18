'use client'
// Decisión 5 de 04.2-04: el panel ocupa una sola entrada del historial. Entrado desde la red (`?desde=red`), Cerrar es Atrás y
// la red de abajo vuelve exactamente a donde estaba. Entrado directo, va a la home sin dejar el panel en el historial.
// ponytail: `desde=red` pegado como link directo hace que Atrás salga del sitio. Salida: navigation.canGoBack cuando todos los
// navegadores que importan tengan la Navigation API.
import Link from 'next/link'

export default function Cerrar({ desde }: { desde: boolean }) {
  return desde
    ? <button type="button" onClick={() => history.back()} className="underline">Cerrar</button>
    : <Link replace href="/" className="underline">Cerrar</Link>
}

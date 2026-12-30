'use client'
// Los eventos para scrollear, uno por pantalla, con la red detrás: la neurona del evento que se está mirando queda a la vista.
// Todo sale de la topología que la red ya tiene; la ficha (precio, entradas) se ve al entrar al evento.
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { pedirEscena } from '../../lib/escenaSobreRed'
import { urlDeAsset } from '../../lib/media/imagenes'
import { esFuturo } from '../../lib/red/fechas'
import type { Adyacencia } from '../../lib/vista/adyacencia'
import { cargarAdyacencia } from '../../lib/vista/topologia'
import type { NodoGrafo } from '../../types/vista'

const fecha = (iso?: string) => (iso
  ? new Intl.DateTimeFormat('es-AR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso))
  : 'Sin fecha')
const PILL = 'rounded-full border border-white/30 px-4 py-1.5 text-xs aria-pressed:border-white aria-pressed:bg-white aria-pressed:text-black'

export default function Agenda() {
  const [ady, setAdy] = useState<Adyacencia | null>(null)
  const [error, setError] = useState(false)
  const [elegido, setElegido] = useState<'proximos' | 'pasados' | null>(null)
  const [activo, setActivo] = useState<string | null>(null)
  const hueco = useRef<HTMLDivElement>(null)
  const lista = useRef<HTMLDivElement>(null)

  useEffect(() => {
    sessionStorage.setItem('agendaVista', '1')
    cargarAdyacencia().then(setAdy).catch(() => setError(true))
    return () => pedirEscena(null)
  }, [])

  const { proximos, pasados } = useMemo(() => {
    const hoy = new Date().toLocaleDateString('sv-SE') // YYYY-MM-DD local
    const eventos = [...(ady?.nodos.values() ?? [])].filter((n) => n.nodeType === 'EVENTO')
    const orden = (a: NodoGrafo, b: NodoGrafo) => (a.fecha ?? '').localeCompare(b.fecha ?? '')
    return {
      proximos: eventos.filter((e) => esFuturo(e.fecha, hoy)).sort(orden),
      pasados: eventos.filter((e) => !esFuturo(e.fecha, hoy)).sort((a, b) => orden(b, a)),
    }
  }, [ady])
  const cuando = elegido ?? (proximos.length ? 'proximos' : 'pasados')
  const eventos = cuando === 'proximos' ? proximos : pasados

  useEffect(() => {
    const caja = lista.current
    if (!caja) return
    caja.scrollTo({ top: 0 })
    const mira = new IntersectionObserver((vistos) => {
      for (const v of vistos) if (v.isIntersecting) setActivo((v.target as HTMLElement).dataset.id!)
    }, { root: caja, threshold: 0.6 })
    caja.querySelectorAll('article').forEach((a) => mira.observe(a))
    return () => mira.disconnect()
  }, [eventos])

  // La red sigue al scroll: el evento y con quién está unido. Se espera a que el dedo frene.
  useEffect(() => {
    if (!ady || !activo) return
    const reloj = setTimeout(() => {
      const vinculos = [...(ady.sale.get(activo) ?? []), ...(ady.entra.get(activo) ?? [])]
      const nodos = [...new Set([activo, ...vinculos.flatMap((v) => [v.origen, v.destino])])]
      if (hueco.current) pedirEscena({ nodos, vinculos, enfocado: activo, panel: hueco.current })
    }, 350)
    return () => clearTimeout(reloj)
  }, [ady, activo])

  const nombres = (id: string) => (ady?.entra.get(id) ?? []).filter((v) => ['PRODUJO', 'CORREALIZO', 'COLABORO_EN'].includes(v.tipoVinculo))
    .map((v) => ady?.nodos.get(v.origen)?.label).filter(Boolean)
  const lugar = (id: string) => ady?.nodos.get(ady.sale.get(id)?.find((v) => v.tipoVinculo === 'SUCEDE_EN')?.destino ?? '')?.label
  const slug = ady?.nodos.get(activo ?? '')?.slug

  return (
    <div className="agenda pointer-events-none fixed inset-0 z-50 text-white [font-family:Gotham,sans-serif]">
      {/* Lo que tapa la agenda, para que la cámara encuadre la neurona en lo que queda libre. */}
      <div ref={hueco} className="absolute inset-x-0 bottom-0 top-[32%] md:bottom-0 md:left-0 md:right-auto md:top-0 md:w-[440px]" />
      <header className="pointer-events-auto absolute inset-x-0 top-0 z-10 flex items-center gap-2 bg-gradient-to-b from-black via-black/85 to-transparent p-4 pb-8 md:right-auto md:w-[440px]">
        <h1 className="mr-auto text-xl font-bold">Agenda</h1>
        {([['proximos', 'Próximos'], ['pasados', 'Pasados']] as const).map(([v, texto]) => (
          <button key={v} type="button" className={PILL} aria-pressed={cuando === v} onClick={() => setElegido(v)}>{texto}</button>
        ))}
      </header>
      <div ref={lista} className="pointer-events-auto absolute inset-0 snap-y snap-mandatory overflow-y-auto px-4 pb-[6vh] pt-[30vh] md:right-auto md:w-[440px] md:pt-20">
        {error && <p role="alert">No se pudo cargar la agenda. Recargá la página.</p>}
        {ady && eventos.length === 0 && <p className="text-white/70">No hay eventos próximos.</p>}
        {eventos.map((e) => {
          const gente = nombres(e.id)
          return (
            <article key={e.id} data-id={e.id} className={`relative mb-3 flex h-[62vh] snap-center flex-col justify-end overflow-hidden rounded-3xl border border-white/15 md:h-[74vh] ${e.thumb ? 'bg-black/70' : 'bg-black/25'}`}>
              {e.thumb
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={urlDeAsset(e.thumb)} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-contain p-6 pb-32" />
                : <div aria-hidden="true" className="absolute inset-0 opacity-50" style={{ background: `linear-gradient(160deg, ${e.vizParams.color}, transparent 75%)` }} />}
              <div className="relative bg-gradient-to-t from-black via-black/85 to-transparent p-5 pt-10">
                <h2 className="text-3xl font-bold leading-tight">{e.label}</h2>
                <p className="mt-1 text-sm">{[fecha(e.fecha), e.horario, lugar(e.id)].filter(Boolean).join(' · ')}</p>
                {gente.length > 0 && <p className="mt-1 text-xs text-white/60">{gente.slice(0, 3).join(', ')}{gente.length > 3 && ` y ${gente.length - 3} más`}</p>}
                <Link href={`/?red=${e.slug}`} className="mt-3 inline-block rounded-full bg-white px-5 py-2 text-sm font-bold text-black">Ver evento</Link>
              </div>
            </article>
          )
        })}
      </div>
      <Link href={slug ? `/?red=${slug}` : '/'} className="pointer-events-auto absolute bottom-4 right-4 z-10 rounded-full border border-white/40 bg-black/80 px-5 py-3 text-sm font-bold">✦ Navegar la red</Link>
    </div>
  )
}

'use client'
// Carrusel de formas con sus controles; la vista previa la dibuja el motor en el canvas que queda a la vista (`.previa`).
import { useEffect, useRef, useState } from 'react'
import { urlDeAsset } from '../../lib/media/imagenes'
import { controlesDe, FORMAS } from '../../lib/red/formas'
import { pedirVistaPrevia } from '../../lib/vistaPrevia'
import { ETIQUETA } from './estilos'

const FLECHA = 'pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border border-white/30 bg-black/50 text-white hover:border-[#FF0074]'

function Flecha({ etiqueta, d, onClick }: { etiqueta: string; d: string; onClick: () => void }) {
  return (
    <button type="button" className={FLECHA} aria-label={etiqueta} onClick={onClick}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
    </button>
  )
}

export default function EditorForma({ nombre, shapes, thumb, inicial }: {
  nombre: string; shapes: string[]; thumb: string; inicial: Record<string, string>
}) {
  const [valores, setValores] = useState(inicial)
  const ventana = useRef<HTMLDivElement>(null)
  const opciones = shapes.filter((s) => (s !== 'Image' || thumb) && (!FORMAS[s]?.oculta || s === inicial.shape))
  const shape = opciones.includes(valores.shape) ? valores.shape : opciones[0]
  const poner = (clave: string, valor: string) => setValores((v) => ({ ...v, [clave]: valor }))
  const pasar = (paso: number) => poner('shape', opciones[(opciones.indexOf(shape) + paso + opciones.length) % opciones.length])
  const controles = controlesDe(shape)

  useEffect(() => {
    if (!ventana.current) return
    const numeros = Object.fromEntries(controlesDe(shape).map((c) => [c.clave, Number(valores[c.clave] ?? c.defecto)]))
    const { size, ...resto } = numeros
    pedirVistaPrevia({
      elemento: ventana.current,
      nodo: { id: 'previa', type: shape, name: nombre, color: valores.color, escala: size, img: thumb ? urlDeAsset(thumb) : undefined, ...resto },
    })
  }, [valores, shape, nombre, thumb])
  useEffect(() => () => pedirVistaPrevia(null), [])

  return (
    <fieldset className="flex flex-col gap-3 rounded-xl border border-[#26262c] p-3">
      <legend className="px-1 text-sm">Forma</legend>
      {/* arrastrar sobre la vista previa la gira */}
      <div ref={ventana} data-vista-previa data-giro="0" className="previa" aria-hidden="true"
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.dataset.giro = String(Number(e.currentTarget.dataset.giro) + e.movementX * 0.01)
        }} />
      {/* los chevrones flanquean el nodo, encima de la vista previa */}
      <div className="previa-flechas">
        <Flecha etiqueta="Forma anterior" d="M15 5l-7 7 7 7" onClick={() => pasar(-1)} />
        <Flecha etiqueta="Forma siguiente" d="M9 5l7 7-7 7" onClick={() => pasar(1)} />
      </div>
      <p aria-live="polite" className="text-center text-sm">
        {FORMAS[shape]?.nombre ?? shape} <span className="text-white/50">{opciones.indexOf(shape) + 1}/{opciones.length}</span>
      </p>
      <input type="hidden" name="shape" value={shape} />
      {shape === 'Image' ? (
        <input type="hidden" name="color" value={valores.color} />
      ) : (
        <label className={ETIQUETA}>Color
          <input type="color" name="color" value={valores.color} onChange={(e) => poner('color', e.target.value)} className="h-10 w-16 bg-transparent" />
        </label>
      )}
      {controles.map((c) => (
        <label key={c.clave} className={ETIQUETA}>
          <span className="flex justify-between gap-2">{c.etiqueta}<span className="text-white/50">{valores[c.clave] ?? c.defecto}</span></span>
          <input type="range" min={c.min} max={c.max} step={c.paso} value={valores[c.clave] ?? c.defecto}
            onChange={(e) => poner(c.clave, e.target.value)} className="w-full accent-[#FF0074]" />
          <input type="hidden" name={c.clave} value={valores[c.clave] ?? c.defecto} />
        </label>
      ))}
    </fieldset>
  )
}

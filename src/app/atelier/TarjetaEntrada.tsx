'use client'
// Tarjeta del login: se inclina hacia el puntero (solo mouse, no en táctil). El brillo del borde es CSS (styles/entrada.css).
import type { PointerEvent, ReactNode } from 'react'

const GRADOS = 6 // es un formulario: con más, cuesta apuntarle a los campos

export default function TarjetaEntrada({ children }: { children: ReactNode }) {
  const inclinar = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return
    const r = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--rx', `${(0.5 - (e.clientY - r.top) / r.height) * GRADOS}deg`)
    e.currentTarget.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * GRADOS}deg`)
  }
  const soltar = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.style.removeProperty('--rx')
    e.currentTarget.style.removeProperty('--ry')
  }
  return (
    <div className="tarjeta-entrada" onPointerMove={inclinar} onPointerLeave={soltar}>
      {children}
    </div>
  )
}

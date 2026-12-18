'use client'
// Buscador de nodos con lista debajo del campo (combobox). La búsqueda es del servidor, de a tandas: el panel no carga la red.
import { useRouter } from 'next/navigation'
import { useEffect, useId, useRef, useState } from 'react'
import { buscarNodos } from './buscar'
import type { NodoHallado } from './buscar'
import { MIN_BUSQUEDA } from '../../lib/red/busqueda'
import { CAMPO, ETIQUETA, NOMBRE_TIPO } from './estilos'

// Con `name`, elegir manda el slug en un input oculto. Con `irA` ('/atelier?…'), elegir navega a ese nodo.
export default function Buscador({ etiqueta, name, excluir, inicial = '', irA }: {
  etiqueta: string; name?: string; excluir?: string; inicial?: string; irA?: string
}) {
  const router = useRouter()
  const lista = useId()
  const [texto, setTexto] = useState(inicial)
  const [slug, setSlug] = useState(inicial)
  const [hallados, setHallados] = useState<NodoHallado[] | null>(null)
  const [hayMas, setHayMas] = useState(false)
  const [abierto, setAbierto] = useState(false)
  const [activo, setActivo] = useState(-1)
  const pedido = useRef(0) // una respuesta vieja no pisa a una más nueva

  const buscar = async (q: string, desde: number) => {
    const n = ++pedido.current
    const r = await buscarNodos(q, desde, excluir)
    if (n !== pedido.current) return
    setHallados((previos) => (desde ? [...(previos ?? []), ...r.nodos] : r.nodos))
    setHayMas(r.hayMas)
    if (!desde) setActivo(-1)
  }

  useEffect(() => {
    if (!abierto || texto.trim().length < MIN_BUSQUEDA) return setHallados(null)
    const t = setTimeout(() => buscar(texto, 0), 200)
    return () => clearTimeout(t)
  }, [texto, abierto]) // eslint-disable-line react-hooks/exhaustive-deps

  const elegir = (n: NodoHallado) => {
    setAbierto(false)
    if (irA) return router.replace(`${irA}&nodo=${encodeURIComponent(n.id)}`)
    setTexto(n.label)
    setSlug(n.slug)
  }

  const tecla = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && abierto) { e.stopPropagation(); setAbierto(false) }
    if (!hallados?.length) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setAbierto(true); setActivo((i) => Math.min(i + 1, hallados.length - 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActivo((i) => Math.max(i - 1, 0)) }
    if (e.key === 'Enter' && abierto) { e.preventDefault(); if (hallados[activo]) elegir(hallados[activo]) }
  }

  return (
    <div className="relative" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setAbierto(false) }}>
      <label className={ETIQUETA}>{etiqueta}
        <input type="text" role="combobox" aria-expanded={abierto} aria-controls={lista} aria-autocomplete="list"
          aria-activedescendant={activo >= 0 ? `${lista}-${activo}` : undefined} autoComplete="off" required={!!name}
          placeholder="Escribí un nombre…" value={texto} className={CAMPO} onKeyDown={tecla}
          onChange={(e) => { setTexto(e.target.value); setSlug(''); setAbierto(true) }} />
      </label>
      {name && <input type="hidden" name={name} value={slug} />}
      {abierto && texto.trim().length >= MIN_BUSQUEDA && hallados && (
        <div className="absolute left-0 right-0 top-full z-10 mt-1 max-h-72 overflow-y-auto rounded-lg border border-[#33333b] bg-[#17171b]">
          {hallados.length === 0 && <p className="p-3 text-sm text-white/60">Ningún nodo con “{texto.trim()}”.</p>}
          <ul id={lista} role="listbox">
            {hallados.map((n, i) => (
              <li key={n.id} id={`${lista}-${i}`} role="option" aria-selected={i === activo} tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()} onClick={() => elegir(n)}
                className={`flex cursor-pointer justify-between gap-3 px-3 py-2 text-sm hover:bg-[#222229] ${i === activo ? 'bg-[#222229]' : ''}`}>
                <span>{n.label}</span><span className="text-white/50">{NOMBRE_TIPO[n.node_type] ?? n.node_type}</span>
              </li>
            ))}
          </ul>
          {hayMas && (
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => buscar(texto, hallados.length)}
              className="w-full border-t border-[#26262c] px-3 py-2 text-left text-sm underline">Ver más</button>
          )}
        </div>
      )}
    </div>
  )
}

'use client'

import { useState } from 'react'
import Link from 'next/link'
import { HugeiconsIcon } from '@hugeicons/react'
import { Search01FreeIcons } from '@hugeicons/core-free-icons'
import { buscarNodos } from '../lib/red/busqueda.ts'
import { COLOR_VINCULO_DEFAULT, COLOR_POR_TIPO_VINCULO } from '../lib/red/coloresVinculo.ts'
import { TIPOS_FILTRABLES, VINCULOS_FILTRABLES, type GrupoVinculo } from '../lib/red/url.ts'
import type { Adyacencia } from '../lib/vista/adyacencia.ts'
import type { NodeType } from '../types/vista.ts'

const ETIQUETAS: Record<NodeType, string> = { ENTIDAD: 'Entidades', OBRA: 'Obras', EVENTO: 'Eventos', AGRUPACION: 'Agrupaciones' }

const LINEAS: Partial<Record<GrupoVinculo, string>> = { PRODUJO: 'Produjo', CORREALIZO: 'Correalizó', COLABORO_EN: 'Colaboró', INTEGRA: 'Integra', INSPIRO: 'Inspiró', OTROS: 'Otros' }

// Buscador y filtro por tipo del home (04.4). El filtro vive en la URL; lo tipeado, acá.
const ESTILOS = { red: '3D', plano: '2D', neurona: 'Neuronas' } as const
// El motor lee `?estilo=` una sola vez, al montarse: se captura acá igual (la navegación posterior puede sacar el parámetro) y
// cambiarlo recarga la página.
// ponytail: recarga completa; cambiarlo en vivo pide rearmar el layout y los objetos del motor.
const ESTILO = typeof window === 'undefined' ? 'red' : new URLSearchParams(window.location.search).get('estilo') ?? 'red'

function usarEstilo(estilo: string) {
  const url = new URL(window.location.href)
  if (estilo === 'red') url.searchParams.delete('estilo')
  else url.searchParams.set('estilo', estilo)
  window.location.assign(url)
}

export default function Explorar({ ady, tipos, vinculos, vacio, onTipos, onVinculos, onElegir }: {
  ady: Adyacencia
  tipos: NodeType[]
  vinculos: GrupoVinculo[]
  vacio: boolean
  onTipos: (tipos: NodeType[]) => void
  onVinculos: (vinculos: GrupoVinculo[]) => void
  onElegir: (id: string) => void
}) {
  const [q, setQ] = useState('')
  const resultados = buscarNodos(ady.nodos.values(), q)
  const elegir = (id: string) => { setQ(''); onElegir(id) }
  // Sin filtro se ven todas las líneas, así que se muestran todas marcadas y tocar una la apaga. Lista vacía = todas (también en la URL).
  const marcados = vinculos.length > 0 ? vinculos : VINCULOS_FILTRABLES
  const alternar = (g: GrupoVinculo) => {
    const quedan = VINCULOS_FILTRABLES.filter((x) => (x === g) !== marcados.includes(x))
    onVinculos(quedan.length === VINCULOS_FILTRABLES.length ? [] : quedan)
  }

  return (
    <div className="explorar">
      {vacio && <p className="explorar__aviso" role="status">Todavía no hay nada de ese tipo.</p>}
      {/* Referencias de 21st (Beam Search Bar y Chip Group) rehechas en CSS: ver overlay.css. */}
      <form className="explorar__buscador" role="search" onSubmit={(e) => { e.preventDefault(); if (resultados[0]) elegir(resultados[0].id) }}>
        <HugeiconsIcon icon={Search01FreeIcons} size={18} strokeWidth={1.8} className="explorar__lupa" aria-hidden="true" />
        <input
          type="search"
          value={q}
          placeholder="Buscar por nombre"
          aria-label="Buscar por nombre"
          autoComplete="off"
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Escape') setQ('') }}
        />
        {resultados.length > 0 && (
          <ul className="explorar__resultados" aria-label="Resultados">
            {resultados.map((n) => (
              <li key={n.id}>
                <button type="button" onClick={() => elegir(n.id)}>{n.label}<span>{n.subtipo}</span></button>
              </li>
            ))}
          </ul>
        )}
      </form>
      <div className="explorar__tipos" role="group" aria-label="Filtrar por tipo">
        {TIPOS_FILTRABLES.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={tipos.includes(t)}
            onClick={() => onTipos(TIPOS_FILTRABLES.filter((x) => (x === t) !== tipos.includes(x)))}
          >
            <svg className="explorar__check" viewBox="0 0 24 24" aria-hidden="true"><path pathLength={1} d="M4 12.5 9.5 18 20 6.5" /></svg>
            {ETIQUETAS[t]}
          </button>
        ))}
      </div>
      {/* Filtro y referencia de colores a la vez. */}
      <details className="explorar__vinculos">
        <summary>Vínculos{vinculos.length > 0 && ` · ${vinculos.length}`}</summary>
        <div role="group" aria-label="Filtrar por tipo de vínculo">
          {VINCULOS_FILTRABLES.map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={marcados.includes(g)}
              onClick={() => alternar(g)}
            >
              <i style={{ background: (g !== 'OTROS' && COLOR_POR_TIPO_VINCULO[g]) || COLOR_VINCULO_DEFAULT }} />
              {LINEAS[g]}
            </button>
          ))}
        </div>
      </details>
      <Link href="/agenda" className="explorar__agenda">Agenda →</Link>
      {/* Aparte de los filtros: esto no cambia qué se ve sino cómo se dibuja. */}
      <div className="estilos" role="group" aria-label="Estilo de visualización">
        {Object.entries(ESTILOS).map(([valor, nombre]) => (
          <button key={valor} type="button" aria-pressed={valor === ESTILO} onClick={() => { if (valor !== ESTILO) usarEstilo(valor) }}>{nombre}</button>
        ))}
      </div>
    </div>
  )
}

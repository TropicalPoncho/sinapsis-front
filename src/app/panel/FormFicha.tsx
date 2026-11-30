'use client'
// Ficha por bloques del nodo (D-58) y, para el admin, la configuración del crecimiento (D-52). Los nombres de campo son el contrato
// con guardarFicha (acciones.ts): `b:<id>`, `b:<id>:<i>:thumb|alt`, `b:<id>:<i>:etiqueta|url`, `entradas:*`, `horario`.
import { useActionState } from 'react'
import type { InputHTMLAttributes } from 'react'
import type { BloqueDef } from '../../lib/red/detalle'
import { ALGORITMOS } from '../../lib/crecimiento/config'
import { guardarCrecimiento, guardarFicha } from './acciones'
import type { Estado } from './acciones'
import { CAMPO } from './FormNodo'

const ETIQUETA = 'flex flex-col gap-1 text-sm text-white/70'
const TOPE = { galeria: 12, enlaces: 10 } as const
type Fila = Record<string, unknown>

// La ficha guardada, aplanada a los nombres de campo del form.
function camposDe(esquema: BloqueDef[], contenido: Record<string, unknown>, entradas: Record<string, unknown>, horario: unknown) {
  const c: Record<string, string> = {}
  const s = (k: string, x: unknown) => { if (typeof x === 'string') c[k] = x }
  for (const def of esquema) {
    const v = contenido[def.id]
    if (def.tipo === 'texto' || def.tipo === 'video') s(`b:${def.id}`, v)
    else if (Array.isArray(v)) v.forEach((f: Fila, i) => Object.entries(f ?? {}).forEach(([k, x]) => s(`b:${def.id}:${i}:${k}`, x)))
  }
  for (const k of ['texto', 'url', 'etiqueta']) s(`entradas:${k}`, entradas[k])
  s('horario', horario)
  return c
}

function Guardar({ estado, pendiente }: { estado: Estado; pendiente: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <button type="submit" disabled={pendiente} className="rounded bg-white px-4 py-2 text-black disabled:opacity-50">
        {pendiente ? 'Guardando…' : 'Guardar'}
      </button>
      <p aria-live="polite" className="text-sm text-white/80">{estado?.error ?? (estado?.ok ? 'Guardado' : '')}</p>
    </div>
  )
}

export function FormFicha({ nodo, esquema, contenido, entradas, horario }: {
  nodo: { id: string; version: string; nodeType: string }
  esquema: BloqueDef[]; contenido: Record<string, unknown>; entradas: Record<string, unknown>; horario: unknown
}) {
  const [estado, accion, pendiente] = useActionState(guardarFicha, null)
  // Con un error, lo tipeado (React 19 resetea el form al terminar la acción); si no, lo guardado.
  const vals = estado?.campos ?? camposDe(esquema, contenido, entradas, horario)
  // Las filas usadas más dos vacías para sumar, hasta el tope del bloque.
  const filasDe = (id: string, max: number) => {
    let n = 0
    for (const [k, x] of Object.entries(vals)) {
      const m = /^b:([^:]+):(\d+):/.exec(k)
      if (m && m[1] === id && x) n = Math.max(n, Number(m[2]) + 1)
    }
    return Math.min(max, n + 2)
  }
  const campo = (name: string, etiqueta: string, extra: InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label key={name} className={ETIQUETA}>{etiqueta}
      <input name={name} defaultValue={vals[name] ?? ''} className={CAMPO} {...extra} />
    </label>
  )

  return (
    <form action={accion} className="flex flex-col gap-4">
      <h2 className="text-xl">Ficha</h2>
      <input type="hidden" name="nodoId" value={nodo.id} />
      <input type="hidden" name="version" value={nodo.version} />
      {esquema.map((def) => {
        const k = `b:${def.id}`
        if (def.tipo === 'texto') return (
          <label key={k} className={ETIQUETA}>{def.nombre}
            <textarea name={k} rows={5} maxLength={5000} defaultValue={vals[k] ?? ''} className={CAMPO} />
          </label>
        )
        if (def.tipo === 'video') return campo(k, `${def.nombre} (id de YouTube, 11 caracteres)`)
        const [a, b, ea, eb] = def.tipo === 'galeria'
          ? ['thumb', 'alt', 'Imagen (clave relativa, por ejemplo obras/nudo.png)', 'Texto alternativo']
          : ['etiqueta', 'url', 'Etiqueta', 'URL (http o https)']
        return (
          <fieldset key={k} className="flex flex-col gap-2">
            <legend className="text-sm text-white/70">{def.nombre}</legend>
            {Array.from({ length: filasDe(def.id, TOPE[def.tipo]) }, (_, i) => (
              <div key={i} className="grid grid-cols-2 gap-2">
                {campo(`${k}:${i}:${a}`, `${ea} ${i + 1}`)}
                {campo(`${k}:${i}:${b}`, `${eb} ${i + 1}`)}
              </div>
            ))}
          </fieldset>
        )
      })}
      {nodo.nodeType === 'EVENTO' && (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm text-white/70">Horario y Entradas</legend>
          {campo('horario', 'Horario (por ejemplo 22–04hs)', { maxLength: 40 })}
          {campo('entradas:texto', 'Texto de Entradas', { maxLength: 280 })}
          {campo('entradas:url', 'URL de Entradas (http o https)')}
          {campo('entradas:etiqueta', 'Etiqueta del enlace', { maxLength: 60 })}
        </fieldset>
      )}
      <Guardar estado={estado} pendiente={pendiente} />
    </form>
  )
}

export function FormCrecimiento({ nodo, config, raices }: {
  nodo: { id: string; version: string }
  config: { semilla: number; algoritmo: string; inicio: string; fin: string; n: number }
  raices: string[]
}) {
  const [estado, accion, pendiente] = useActionState(guardarCrecimiento, null)
  const v = (k: keyof typeof config) => estado?.campos?.[k] ?? String(config[k])
  return (
    <form action={accion} className="flex flex-col gap-3">
      <h2 className="text-xl">Crecimiento</h2>
      <input type="hidden" name="nodoId" value={nodo.id} />
      <input type="hidden" name="version" value={nodo.version} />
      <label className={ETIQUETA}>Semilla (entero)
        <input name="semilla" inputMode="numeric" defaultValue={v('semilla')} className={CAMPO} />
      </label>
      <label className={ETIQUETA}>Algoritmo
        <select key={v('algoritmo')} name="algoritmo" defaultValue={v('algoritmo')} className={CAMPO}>
          {ALGORITMOS.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
      </label>
      <label className={ETIQUETA}>Inicio (ISO 8601 con zona)
        <input name="inicio" placeholder="2026-11-25T00:00:00-03:00" defaultValue={v('inicio')} className={CAMPO} />
      </label>
      <label className={ETIQUETA}>Fin (ISO 8601 con zona)
        <input name="fin" placeholder="2026-12-25T00:00:00-03:00" defaultValue={v('fin')} className={CAMPO} />
      </label>
      <label className={ETIQUETA}>Segmentos al terminar (n)
        <input name="n" inputMode="numeric" defaultValue={v('n')} className={CAMPO} />
      </label>
      <p className="text-sm text-white/70">Raíces (no se editan acá): {raices.join(', ')}</p>
      <Guardar estado={estado} pendiente={pendiente} />
    </form>
  )
}

'use client'
// Editor de un nodo que controlás (AUTH-04, OBRA-01). El node_type se muestra pero no se edita (Decisión 1 de 04.2-04).
import { useActionState } from 'react'
import { guardarNodo } from './acciones'

export type NodoEditable = {
  id: string; version: string; nodeType: string; label: string; descripcion: string; subtipo: string; fecha: string
  disciplina: string; thumb: string; color: string; shape: string
}

export const CAMPO = 'rounded border border-white/20 bg-black/40 p-2 text-white'
const ETIQUETA = 'flex flex-col gap-1 text-sm text-white/70'

export default function FormNodo({ nodo, subtipos, shapes }: {
  nodo: NodoEditable; subtipos: { codigo: string; label: string }[]; shapes: string[]
}) {
  const [estado, accion, pendiente] = useActionState(guardarNodo, null)
  // React 19 resetea el form al terminar la acción: con un error, el valor vuelve a lo tipeado y no se pierde.
  const v = (k: keyof NodoEditable) => estado?.campos?.[k] ?? nodo[k]
  return (
    <form action={accion} className="flex flex-col gap-3">
      <input type="hidden" name="nodoId" value={nodo.id} />
      <input type="hidden" name="version" value={nodo.version} />
      <p className="text-sm text-white/70">Tipo: {nodo.nodeType}</p>
      <label className={ETIQUETA}>Nombre
        <input name="label" required defaultValue={v('label')} className={CAMPO} />
      </label>
      <label className={ETIQUETA}>Descripción breve
        <textarea name="descripcion" maxLength={200} rows={3} defaultValue={v('descripcion')} className={CAMPO} />
      </label>
      <label className={ETIQUETA}>Subtipo
        <select name="subtipo" defaultValue={v('subtipo')} className={CAMPO}>
          {subtipos.map((s) => <option key={s.codigo} value={s.codigo}>{s.label}</option>)}
        </select>
      </label>
      <label className={ETIQUETA}>Fecha
        <input type="date" name="fecha" defaultValue={v('fecha')} className={CAMPO} />
      </label>
      <label className={ETIQUETA}>Disciplina
        <input name="disciplina" defaultValue={v('disciplina')} className={CAMPO} />
      </label>
      <label className={ETIQUETA}>Imagen (clave relativa en minúscula, por ejemplo obras/nudo.png)
        <input name="thumb" defaultValue={v('thumb')} className={CAMPO} />
      </label>
      <div className="flex gap-4">
        <label className={ETIQUETA}>Color
          <input type="color" name="color" defaultValue={v('color')} className="h-10 w-16 bg-transparent" />
        </label>
        <label className={ETIQUETA}>Forma
          <select name="shape" defaultValue={v('shape')} className={CAMPO}>
            {shapes.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pendiente} className="rounded bg-white px-4 py-2 text-black disabled:opacity-50">
          {pendiente ? 'Guardando…' : 'Guardar'}
        </button>
        <p aria-live="polite" className="text-sm text-white/80">{estado?.error ?? (estado?.ok ? 'Guardado' : '')}</p>
      </div>
    </form>
  )
}

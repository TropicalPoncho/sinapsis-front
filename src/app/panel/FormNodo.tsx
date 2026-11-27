'use client'
// Editor de un nodo que controlás. Hoy, la descripción breve; 04.2-04 lo amplía al formulario completo.
import { useActionState } from 'react'
import { guardarNodo } from './acciones'

export default function FormNodo({ nodo }: { nodo: { id: string; label: string; descripcion: string; version: string } }) {
  const [estado, accion, pendiente] = useActionState(guardarNodo, null)
  return (
    <form action={accion} className="flex flex-col gap-3">
      <input type="hidden" name="nodoId" value={nodo.id} />
      <input type="hidden" name="version" value={nodo.version} />
      <label htmlFor="descripcion" className="text-sm text-white/70">Descripción breve de {nodo.label}</label>
      {/* React 19 resetea el form al terminar la acción: con un error, el valor vuelve a lo tipeado y no se pierde. */}
      <textarea id="descripcion" name="descripcion" maxLength={200} rows={4}
        defaultValue={estado?.campos?.descripcion ?? nodo.descripcion}
        className="rounded border border-white/20 bg-black/40 p-2 text-white" />
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pendiente} className="rounded bg-white px-4 py-2 text-black disabled:opacity-50">
          {pendiente ? 'Guardando…' : 'Guardar'}
        </button>
        <p aria-live="polite" className="text-sm text-white/80">{estado?.error ?? (estado?.ok ? 'Guardado' : '')}</p>
      </div>
    </form>
  )
}

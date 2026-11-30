'use client'
// Invitar a un nodo y pedir el control de uno (D-57). El link de una invitación vive solo en el estado de esta acción: se muestra
// una vez y, al recargar, desaparece (en la base solo está su hash).
import { useActionState, useRef, useState } from 'react'
import { crearInvitacion, pedirReclamo } from './invitaciones'
import { CAMPO, ETIQUETA } from './FormNodo'
import type { Vinculable } from './FormVinculo'

const BOTON = 'rounded bg-white px-4 py-2 text-black disabled:opacity-50'

export function FormInvitacion({ nodoId }: { nodoId: string }) {
  const [estado, accion, pendiente] = useActionState(crearInvitacion, null)
  const [copiado, setCopiado] = useState(false)
  const link = useRef<HTMLInputElement>(null)
  const copiar = async () => {
    // Sin clipboard (http que no es localhost, navegador viejo): queda el texto seleccionado para copiarlo a mano.
    link.current?.select()
    try { await navigator.clipboard.writeText(estado?.url ?? ''); setCopiado(true) } catch { setCopiado(false) }
  }
  return (
    <div className="flex flex-col gap-3">
      <form action={accion} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="nodoId" value={nodoId} />
        <label className={ETIQUETA}>Como
          <select name="rol" defaultValue="duenx" className={CAMPO}>
            <option value="duenx">dueñx (controla el nodo)</option>
            <option value="editorx">editorx (edita contenido y vínculos)</option>
          </select>
        </label>
        <button type="submit" disabled={pendiente} className={BOTON}>{pendiente ? 'Generando…' : 'Generar link'}</button>
      </form>
      {estado?.error && <p role="alert" className="text-sm">{estado.error}</p>}
      {estado?.url && (
        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            <input ref={link} readOnly value={estado.url} aria-label="Link de invitación" onFocus={(e) => e.target.select()}
              className={`${CAMPO} flex-1`} />
            <button type="button" onClick={copiar} className="underline">{copiado ? 'Copiado' : 'Copiar'}</button>
          </div>
          <p className="text-sm text-white/70">Este link se muestra una sola vez y vence en 7 días.</p>
        </div>
      )}
    </div>
  )
}

export function FormReclamo({ opciones }: { opciones: Vinculable[] }) {
  const [estado, accion, pendiente] = useActionState(pedirReclamo, null)
  const v = (k: string) => estado?.campos?.[k] ?? ''
  return (
    <form action={accion} className="flex flex-col gap-3">
      <label className={ETIQUETA}>Nodo (su nickname)
        <input name="nodo" required list="nodos-reclamables" defaultValue={v('nodo')} className={CAMPO} />
      </label>
      <datalist id="nodos-reclamables">
        {opciones.map((o) => <option key={o.slug} value={o.slug}>{`${o.label} (${o.node_type})`}</option>)}
      </datalist>
      <label className={ETIQUETA}>Mensaje para el admin (opcional)
        <textarea name="mensaje" maxLength={500} rows={3} defaultValue={v('mensaje')} className={CAMPO} />
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pendiente} className={BOTON}>{pendiente ? 'Enviando…' : 'Pedir el control'}</button>
        <p aria-live="polite" className="text-sm text-white/80">{estado?.error ?? estado?.ok ?? ''}</p>
      </div>
    </form>
  )
}

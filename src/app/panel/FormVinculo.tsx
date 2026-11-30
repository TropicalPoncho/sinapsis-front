'use client'
// Alta de un vínculo del nodo que se está editando (VINC-01, OBRA-03). Directo o por solicitud lo decide la acción según lo que
// controla la persona; el form no lo sabe.
import { useActionState, useState } from 'react'
import { crearVinculo } from './vinculos'
import { CAMPO, ETIQUETA } from './FormNodo'
import { TIPOS_VINCULO } from '../../lib/red/validar'

export type Vinculable = { slug: string; label: string; node_type: string }

// ponytail: un datalist con todos los nodos vivos (~200). Techo: unos miles. Salida: búsqueda en el servidor mientras se tipea.
export default function FormVinculo({ nodoId, opciones }: { nodoId: string; opciones: Vinculable[] }) {
  const [estado, accion, pendiente] = useActionState(crearVinculo, null)
  const v = (k: string) => estado?.campos?.[k] ?? ''
  // El tipo es estado de React (el reset del form no lo toca): desde/hasta solo se habilitan con INTEGRA (D-49).
  const [tipo, setTipo] = useState('COLABORO_EN')
  const integra = tipo === 'INTEGRA'
  const sentido = v('sentido') || 'sale'
  return (
    <form action={accion} className="flex flex-col gap-3">
      <input type="hidden" name="nodoId" value={nodoId} />
      <label className={ETIQUETA}>Con qué nodo (su nickname)
        <input name="otro" required list="nodos-vinculables" defaultValue={v('otro')} className={CAMPO} />
      </label>
      <datalist id="nodos-vinculables">
        {opciones.map((o) => <option key={o.slug} value={o.slug}>{`${o.label} (${o.node_type})`}</option>)}
      </datalist>
      <fieldset className="flex flex-col gap-1 text-sm text-white/70">
        <legend>Sentido</legend>
        <label className="flex items-center gap-2"><input type="radio" name="sentido" value="sale" defaultChecked={sentido === 'sale'} /> Este nodo → el otro</label>
        <label className="flex items-center gap-2"><input type="radio" name="sentido" value="entra" defaultChecked={sentido === 'entra'} /> El otro → este nodo</label>
      </fieldset>
      <label className={ETIQUETA}>Tipo
        <select name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} className={CAMPO}>
          {[...TIPOS_VINCULO].map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </label>
      <p className="text-xs text-white/60">Para agrupar obras: desde la agrupación, un COMPONE hacia cada obra.</p>
      <label className={ETIQUETA}>Rol (opcional)
        <input name="rol" maxLength={60} defaultValue={v('rol')} className={CAMPO} />
      </label>
      <div className="flex gap-4">
        <label className={ETIQUETA}>Desde (AAAA, AAAA-MM o AAAA-MM-DD)
          <input name="desde" disabled={!integra} defaultValue={v('desde')} className={CAMPO} />
        </label>
        <label className={ETIQUETA}>Hasta
          <input name="hasta" disabled={!integra} defaultValue={v('hasta')} className={CAMPO} />
        </label>
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pendiente} className="rounded bg-white px-4 py-2 text-black disabled:opacity-50">
          {pendiente ? 'Vinculando…' : 'Vincular'}
        </button>
        <p aria-live="polite" className="text-sm text-white/80">{estado?.error ?? estado?.ok ?? ''}</p>
      </div>
    </form>
  )
}

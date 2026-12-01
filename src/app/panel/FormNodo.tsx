'use client'
// Editor de un nodo que controlás (AUTH-04, OBRA-01). El node_type se muestra pero no se edita (Decisión 1 de 04.2-04).
import { useActionState, useState } from 'react'
import { borrarNodo, crearNodo, guardarNodo, renombrarSlug } from './acciones'

export type NodoEditable = {
  id: string; version: string; nodeType: string; label: string; descripcion: string; subtipo: string; fecha: string
  disciplina: string; thumb: string; color: string; shape: string
}

export const CAMPO = 'rounded border border-white/20 bg-black/40 p-2 text-white'
export const ETIQUETA = 'flex flex-col gap-1 text-sm text-white/70'

export default function FormNodo({ nodo, subtipos, shapes, puedeBorrar, deRed }: {
  nodo: NodoEditable; subtipos: { codigo: string; label: string }[]; shapes: string[]; puedeBorrar: boolean; deRed: boolean
}) {
  const [estado, accion, pendiente] = useActionState(guardarNodo, null)
  const [borrado, borrar, borrando] = useActionState(borrarNodo, null)
  // React 19 resetea el form al terminar la acción: con un error, el valor vuelve a lo tipeado y no se pierde.
  // Un <select> toma defaultValue solo al montarse (el reset volvería a la opción original): por eso lleva key={valor}.
  const v = (k: keyof NodoEditable) => estado?.campos?.[k] ?? nodo[k]
  return (
    <>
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
        <select key={v('subtipo')} name="subtipo" defaultValue={v('subtipo')} className={CAMPO}>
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
          <select key={v('shape')} name="shape" defaultValue={v('shape')} className={CAMPO}>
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
    {/* Solo dueñx o admin (page.tsx pasa lo que dice autorizar 'borrar'); la acción lo vuelve a verificar. */}
    {puedeBorrar && (
      <details>
        <summary className="cursor-pointer text-sm text-white/70">Borrar este nodo</summary>
        <form action={borrar} className="mt-2 flex flex-col gap-3">
          <input type="hidden" name="nodoId" value={nodo.id} />
          <input type="hidden" name="version" value={nodo.version} />
          {deRed && <input type="hidden" name="desde" value="red" />}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" required /> Entiendo que el nodo y sus vínculos dejan de verse
          </label>
          <div className="flex items-center gap-3">
            <button type="submit" disabled={borrando} className="rounded border border-red-400 px-4 py-2 text-red-300 disabled:opacity-50">
              {borrando ? 'Borrando…' : 'Borrar'}
            </button>
            <p aria-live="polite" className="text-sm text-white/80">{borrado?.error ?? ''}</p>
          </div>
        </form>
      </details>
    )}
    </>
  )
}

export type Subtipo = { codigo: string; node_type: string; label: string }
const TIPOS = [['ENTIDAD', 'Entidad (persona, colectivo, productora…)'], ['OBRA', 'Obra'], ['EVENTO', 'Evento'], ['AGRUPACION', 'Agrupación (serie, ciclo, área…)']]

// Crear un nodo (D-55, PERM-01): quien lo crea queda dueñx. El subtipo se filtra en el cliente por el tipo elegido; la acción lo
// vuelve a validar contra la base.
export function FormCrear({ subtipos, deRed }: { subtipos: Subtipo[]; deRed: boolean }) {
  const [estado, accion, pendiente] = useActionState(crearNodo, null)
  const v = (k: string) => estado?.campos?.[k] ?? ''
  // El tipo es estado de React (el reset del form no lo toca): con él cambia la lista de subtipos.
  const [tipo, setTipo] = useState('ENTIDAD')
  const opciones = subtipos.filter((s) => s.node_type === tipo)
  return (
    <form action={accion} className="mt-3 flex flex-col gap-3">
      {deRed && <input type="hidden" name="desde" value="red" />}
      <label className={ETIQUETA}>Tipo
        <select name="node_type" value={tipo} onChange={(e) => setTipo(e.target.value)} className={CAMPO}>
          {TIPOS.map(([t, l]) => <option key={t} value={t}>{l}</option>)}
        </select>
      </label>
      <label className={ETIQUETA}>Subtipo
        <select key={`${tipo}:${v('subtipo')}`} name="subtipo" defaultValue={v('subtipo') || opciones[0]?.codigo} className={CAMPO}>
          {opciones.map((s) => <option key={s.codigo} value={s.codigo}>{s.label}</option>)}
        </select>
      </label>
      <label className={ETIQUETA}>Nombre
        <input name="label" required defaultValue={v('label')} className={CAMPO} />
      </label>
      <label className={ETIQUETA}>Descripción breve
        <textarea name="descripcion" maxLength={200} rows={2} defaultValue={v('descripcion')} className={CAMPO} />
      </label>
      <label className={ETIQUETA}>Nickname (la URL; si lo dejás vacío, sale del nombre)
        <input name="slug" defaultValue={v('slug')} maxLength={80} className={CAMPO} />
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
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="stub" defaultChecked={v('stub') === 'on'} /> Es de otra persona que todavía no tiene cuenta
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pendiente} className="rounded bg-white px-4 py-2 text-black disabled:opacity-50">
          {pendiente ? 'Creando…' : 'Crear'}
        </button>
        <p aria-live="polite" className="text-sm text-white/80">{estado?.error ?? ''}</p>
      </div>
    </form>
  )
}

// Cambiar el nickname (DATA-12): el viejo redirige al nuevo y queda reservado para este nodo.
export function FormSlug({ nodo }: { nodo: { id: string; version: string; slug: string } }) {
  const [estado, accion, pendiente] = useActionState(renombrarSlug, null)
  return (
    <form action={accion} className="flex flex-col gap-2">
      <input type="hidden" name="nodoId" value={nodo.id} />
      <input type="hidden" name="version" value={nodo.version} />
      <label className={ETIQUETA}>Nickname
        <input name="slug" required maxLength={80} defaultValue={estado?.campos?.slug ?? nodo.slug} className={CAMPO} />
      </label>
      <p className="text-xs text-white/60">La URL vieja va a seguir llevando acá.</p>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pendiente} className="rounded border border-white/40 px-4 py-2 disabled:opacity-50">
          {pendiente ? 'Cambiando…' : 'Cambiar nickname'}
        </button>
        <p aria-live="polite" className="text-sm text-white/80">{estado?.error ?? (estado?.ok ? 'Listo' : '')}</p>
      </div>
    </form>
  )
}

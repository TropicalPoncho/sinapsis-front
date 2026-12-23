'use client'
// La tabla del admin (D-70): un nodo por fila, con su email, el estado y qué hacer. El link copiado vive solo en el estado.
import { useActionState, useState, useTransition } from 'react'
import { copiarLink, enviarInvitaciones, guardarEmail, importarCsv } from './alta'
import type { EstadoAlta } from './alta'
import { revocarInvitacion } from './invitaciones'
import { ACCION, BOTON, CAMPO, ETIQUETA, FILA } from './estilos'

export type FilaAlta = { nodo_id: string; label: string; slug: string; invitacion: string | null; email: string | null; estado: string }

const Aviso = ({ e }: { e: EstadoAlta }) => (
  <div aria-live="polite" className="text-sm">
    {e?.ok && <p>{e.ok}</p>}
    {e?.error && <p className="text-amber-100">{e.error}</p>}
  </div>
)

export function ImportarCsv() {
  const [estado, accion, pendiente] = useActionState(importarCsv, null)
  return (
    <form action={accion} className="flex flex-col gap-2">
      <label className={ETIQUETA}>Importar CSV (dos columnas: nickname, email)
        <input type="file" name="csv" accept=".csv,text/csv" required className={CAMPO} />
      </label>
      <button type="submit" disabled={pendiente} className={`${BOTON} self-start`}>{pendiente ? 'Importando…' : 'Importar'}</button>
      <Aviso e={estado} />
    </form>
  )
}

function Fila({ f, elegida, elegir }: { f: FilaAlta; elegida: boolean; elegir: () => void }) {
  const [guardado, guardar, guardando] = useActionState(guardarEmail, null)
  const [estado, setEstado] = useState<EstadoAlta>(null)
  const [pendiente, empezar] = useTransition()
  const abierta = f.estado !== 'aceptada'
  const pendienteDeAlta = !!f.invitacion && abierta && f.estado !== 'revocada'
  const copiar = () => {
    if (f.estado !== 'sin enviar' && !confirm('El link anterior deja de andar. ¿Generar uno nuevo?')) return
    empezar(async () => {
      const r = await copiarLink(f.nodo_id)
      setEstado(r)
      if (r?.url) await navigator.clipboard?.writeText(r.url).then(() => setEstado({ ok: 'Link copiado', url: r.url }), () => {})
    })
  }
  return (
    <li className={`${FILA} flex-col !items-stretch gap-2`}>
      <div className="flex items-center justify-between gap-3">
        <label className="flex min-w-0 items-center gap-2">
          <input type="checkbox" checked={elegida} onChange={elegir} disabled={!pendienteDeAlta} />
          <span className="truncate">{f.label} <span className="text-white/50">@{f.slug}</span></span>
        </label>
        <span className="shrink-0 text-xs text-white/60">{f.estado}</span>
      </div>
      {abierta && (
        <div className="flex flex-wrap items-center gap-2">
          <form action={guardar} className="flex min-w-0 flex-1 gap-2">
            <input type="hidden" name="nodoId" value={f.nodo_id} />
            <input type="email" name="email" required maxLength={254} defaultValue={f.email ?? ''} key={f.email}
              aria-label={`Email de ${f.label}`} placeholder="email" className={`${CAMPO} min-w-0 flex-1`} />
            <button type="submit" disabled={guardando} className={ACCION}>Guardar</button>
          </form>
          {pendienteDeAlta && (
            <>
              <button type="button" disabled={pendiente} onClick={copiar} className={ACCION}>Copiar link</button>
              <button type="button" disabled={pendiente} className={ACCION}
                onClick={() => empezar(async () => { const r = await revocarInvitacion(f.invitacion!); setEstado(r) })}>Revocar</button>
            </>
          )}
        </div>
      )}
      {!abierta && <span className="text-xs text-white/50">{f.email}</span>}
      {estado?.url && <input readOnly value={estado.url} aria-label="Link de invitación" onFocus={(e) => e.target.select()} className={CAMPO} />}
      <Aviso e={estado ?? guardado} />
    </li>
  )
}

export default function TablaInvitaciones({ filas }: { filas: FilaAlta[] }) {
  const [elegidas, setElegidas] = useState<string[]>([])
  const [estado, setEstado] = useState<EstadoAlta>(null)
  const [pendiente, empezar] = useTransition()
  const elegibles = filas.filter((f) => f.invitacion && f.estado !== 'aceptada' && f.estado !== 'revocada').map((f) => f.nodo_id)
  // Solo lo que sigue a la vista: cambiar de página o de filtro no manda nada escondido.
  const marcadas = elegidas.filter((id) => elegibles.includes(id))
  const enviar = () => empezar(async () => {
    setEstado(await enviarInvitaciones(marcadas))
    setElegidas([])
  })
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={ACCION} disabled={!elegibles.length}
          onClick={() => setElegidas(marcadas.length === elegibles.length ? [] : elegibles)}>Elegir todas</button>
        <button type="button" className={BOTON} disabled={pendiente || !marcadas.length} onClick={enviar}>
          {pendiente ? 'Enviando…' : `Enviar (${marcadas.length})`}
        </button>
        <Aviso e={estado} />
      </div>
      <ul>
        {filas.map((f) => (
          <Fila key={f.nodo_id} f={f} elegida={marcadas.includes(f.nodo_id)}
            elegir={() => setElegidas((e) => (e.includes(f.nodo_id) ? e.filter((x) => x !== f.nodo_id) : [...e, f.nodo_id]))} />
        ))}
      </ul>
    </div>
  )
}

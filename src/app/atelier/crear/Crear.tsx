'use client'
// Crear sobre la red: un panel de pasos y, detrás, el borrador dibujado por el motor con quien se va sumando. Qué pasos y
// campos aparecen lo decide lib/crear/tipos.ts.
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { pedirBorrador } from '../../../lib/borradorRed'
import { HIZO, linkWhatsApp, NOMBRE_PASO, soloDigitos, telefonoOk, TIPOS_CREAR, type Tipo } from '../../../lib/crear/tipos'
import { FORMAS } from '../../../lib/red/formas'
import type { NodoGrafo, TipoVinculo, VinculoGrafo } from '../../../types/vista'
import { confirmarSubida, pedirSubida } from '../accionesImagenes'
import { buscarNodos, type NodoHallado } from '../buscar'
import { BOTON, CAMPO, ETIQUETA } from '../estilos'
import { equipoDe, publicar, type Persona, type Publicado } from './acciones'

const CHIP = 'rounded-full border border-white/25 px-3 py-1 text-xs hover:border-white aria-pressed:border-white aria-pressed:bg-white aria-pressed:text-black'
const CAJA = 'flex flex-col gap-2 rounded-xl border border-[#33333b] bg-[#17171b] p-3'
const SUGERIDOS = ['DJ', 'En vivo', 'Visuales', 'Fotos']
const SHAPES = Object.keys(FORMAS).filter((s) => s !== 'Image' && !FORMAS[s]?.oculta)
const MCP = '/api/mcp'
// Cuánto aire encuadra la cámara alrededor de lo que se está creando, para que se vea con quién queda unido.
const ENCUADRE = 180

// Buscar en la red, y opcionalmente sumar un nombre que no está.
function Buscar({ etiqueta, tipos, alElegir, alCrear }: {
  etiqueta: string; tipos: string[]; alElegir: (n: NodoHallado) => void; alCrear?: (nombre: string) => void
}) {
  const [q, setQ] = useState('')
  const [hallados, setHallados] = useState<NodoHallado[]>([])
  useEffect(() => {
    let vivo = true
    const t = setTimeout(async () => {
      const r = q.trim().length < 2 ? [] : (await buscarNodos(q)).nodos.filter((n) => tipos.includes(n.node_type))
      if (vivo) setHallados(r)
    }, 250)
    return () => { vivo = false; clearTimeout(t) }
  }, [q, tipos])
  const listo = () => { setQ(''); setHallados([]) }
  return (
    <div className="flex flex-col gap-1">
      <input className={CAMPO} aria-label={etiqueta} placeholder={etiqueta} value={q} onChange={(e) => setQ(e.target.value)} />
      {hallados.map((n) => (
        <button key={n.id} type="button" className="rounded-lg px-3 py-1 text-left text-sm hover:bg-[#222229]" onClick={() => { alElegir(n); listo() }}>
          {n.label} <span className="text-white/45">@{n.slug}</span>
        </button>
      ))}
      {alCrear && q.trim().length >= 2 && (
        <button type="button" className="rounded-lg border border-dashed border-white/30 px-3 py-1 text-left text-sm" onClick={() => { alCrear(q.trim()); listo() }}>
          + Sumar a “{q.trim()}” (no está en la red)
        </button>
      )}
    </div>
  )
}

function Agente({ tipo }: { tipo: string }) {
  const [copiado, setCopiado] = useState('')
  const url = () => new URL(MCP, location.origin).toString()
  const copiar = async (que: string, texto: string) => { await navigator.clipboard.writeText(texto); setCopiado(que) }
  return (
    <details className="rounded-xl border border-dashed border-white/30 p-3 text-sm">
      <summary className="cursor-pointer">✦ O armalo con tu agente</summary>
      <p className="mt-2 text-xs text-white/60">Conectá tu IA una sola vez (en Claude: Configuración → Conectores → Agregar conector, con la dirección) y pedile que lo cargue.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className={CHIP} onClick={() => copiar('prompt', `Usá el conector de Sinápsis (${url()}) y ayudame a crear ${tipo === 'evento' ? 'un evento' : `una ${tipo}`}. Preguntame los datos de a uno y quiénes participan.`)}>Copiar prompt</button>
        <button type="button" className={CHIP} onClick={() => copiar('dirección', url())}>Copiar dirección</button>
        <button type="button" className={CHIP} onClick={() => copiar('comando', `claude mcp add --transport http sinapsis ${url()}`)}>Copiar comando (Claude Code)</button>
      </div>
      <p aria-live="polite" className="mt-1 text-xs text-white/60">{copiado && `Copiado: ${copiado}`}</p>
    </details>
  )
}

export default function Crear({ tipo, subtipos, organizadores, mios }: {
  tipo: Tipo; subtipos: { codigo: string; label: string }[]; organizadores: { id: string; label: string }[]; mios: string[]
}) {
  const t = TIPOS_CREAR[tipo]
  const [paso, setPaso] = useState(0)
  const [d, setD] = useState({
    subtipo: subtipos.find((s) => s.codigo === t.subtipo)?.codigo ?? subtipos[0]?.codigo ?? '',
    label: '', descripcion: '', fecha: '', desde: '', hasta: '', disciplina: '', color: '#FF0074', shape: SHAPES[0],
    organizador: organizadores[0]?.id ?? '',
  })
  const [lugar, setLugar] = useState<{ id?: string; slug?: string; nombre: string } | null>(null)
  const [gente, setGente] = useState<(Persona & { id?: string; clave: string })[]>([])
  const [obras, setObras] = useState<NodoHallado[]>([])
  const [entradas, setEntradas] = useState({ precio: '', modo: 'ninguno' as 'ninguno' | 'link' | 'whatsapp', url: '', telefono: '', mensaje: '' })
  const [equipo, setEquipo] = useState<{ id: string; slug: string; label: string }[]>([])
  const [imagen, setImagen] = useState<File | null>(null)
  const [estado, setEstado] = useState<{ enviando?: boolean; error?: string; hecho?: Extract<Publicado, { id: string }> }>({})
  const panel = useRef<HTMLElement>(null)
  const poner = (k: keyof typeof d, v: string) => setD((x) => ({ ...x, [k]: v }))
  const actual = t.pasos[paso]

  useEffect(() => {
    if (!t.pasos.includes('gente')) return
    let vivo = true
    void equipoDe(d.organizador).then((r) => { if (vivo) setEquipo(r) })
    return () => { vivo = false }
  }, [d.organizador, t])

  // El borrador en la red. Línea llena: queda directo; punteada: hay que aceptarlo o todavía no tiene cuenta.
  const borrador = useMemo(() => {
    const nodo = (id: string, nodeType: NodoGrafo['nodeType'], label: string, color: string, shape: string): NodoGrafo =>
      ({ id, nodeType, subtipo: '', label: label || '…', slug: id, isStub: false, vizParams: { color, shape, speed: 1, noise: 0.5, seed: 0.5, ...(id === 'borrador' && { radioEncuadre: ENCUADRE }) } })
    const nodos: (string | NodoGrafo)[] = [nodo('borrador', t.nodeType, d.label || t.nombre, d.color, d.shape)]
    const vinculos: VinculoGrafo[] = []
    const unir = (id: string, sentido: 'entra' | 'sale', tipoVinculo: string, pendiente: boolean) => {
      nodos.push(id)
      vinculos.push({
        id: `b:${id}:${tipoVinculo}`, origen: sentido === 'entra' ? id : 'borrador', destino: sentido === 'entra' ? 'borrador' : id,
        tipoVinculo: tipoVinculo as TipoVinculo, ...(pendiente && { virtual: true }),
      })
    }
    if (t.pasos.includes('gente') && d.organizador) unir(d.organizador, 'entra', 'PRODUJO', false)
    if (lugar) {
      if (lugar.id) unir(lugar.id, 'sale', 'SUCEDE_EN', !mios.includes(lugar.id))
      else { unir('lugar', 'sale', 'SUCEDE_EN', false); nodos[nodos.length - 1] = nodo('lugar', 'ENTIDAD', lugar.nombre, '#00C2FF', 'Sphere') }
    }
    for (const g of gente) {
      unir(g.id ?? g.clave, 'entra', g.vinculo, !g.id || !mios.includes(g.id))
      if (!g.id) nodos[nodos.length - 1] = nodo(g.clave, 'ENTIDAD', `${g.nombre}${g.rol ? ` · ${g.rol}` : ''}`, '#8a8a96', 'Sphere')
    }
    for (const o of obras) unir(o.id, 'sale', 'COMPONE', !mios.includes(o.id))
    return { nodos, vinculos }
  }, [t, d.label, d.color, d.shape, d.organizador, lugar, gente, obras, mios])

  useEffect(() => {
    if (estado.hecho) return
    const reloj = setTimeout(() => { if (panel.current) pedirBorrador({ ...borrador, enfocado: 'borrador', panel: panel.current }) }, 400)
    return () => clearTimeout(reloj)
  }, [borrador, estado.hecho])
  useEffect(() => () => pedirBorrador(null), [])

  const sumar = (nombre: string, n?: { id: string; slug: string }) => setGente((g) =>
    g.some((x) => (n ? x.slug === n.slug : x.nombre === nombre)) ? g
      : [...g, { clave: n?.id ?? `nuevo-${g.length}-${nombre}`, id: n?.id, slug: n?.slug, nombre, vinculo: 'COLABORO_EN', rol: '', contacto: '' }])
  const cambiar = (clave: string, k: 'vinculo' | 'rol' | 'contacto', v: string) => setGente((g) => g.map((x) => (x.clave === clave ? { ...x, [k]: v } : x)))

  async function enviar() {
    if (!d.label.trim()) { setPaso(0); setEstado({ error: `Falta el ${t.nombre.toLowerCase()}` }); return }
    setEstado({ enviando: true })
    try {
      const r = await publicar({
        tipo, subtipo: d.subtipo, label: d.label, descripcion: d.descripcion, fecha: d.fecha, disciplina: d.disciplina,
        horario: d.desde && d.hasta ? `${d.desde} a ${d.hasta}` : d.desde, color: d.color, shape: d.shape,
        organizador: d.organizador, lugar: lugar && { slug: lugar.slug, nombre: lugar.nombre },
        gente: gente.map(({ slug, nombre, vinculo, rol, contacto }) => ({ slug, nombre, vinculo, rol, contacto })),
        obras: obras.map((o) => o.slug), entradas,
      })
      if ('error' in r) { setEstado({ error: r.error }); return }
      // La imagen necesita el nodo creado: se sube después.
      if (imagen) {
        const s = await pedirSubida(r.id, imagen.type, imagen.size)
        const ok = 'url' in s && (await fetch(s.url, { method: 'PUT', body: imagen, headers: { 'Content-Type': imagen.type } })).ok
        const c = ok && 'clave' in s ? await confirmarSubida(r.id, s.clave, d.label.slice(0, 120)) : null
        if (!c || 'error' in c) r.problemas.push(`El ${t.imagen}: ${c && 'error' in c ? c.error : 'error' in s ? s.error : 'no se pudo subir'}. Probá desde la ficha.`)
      }
      pedirBorrador(null)
      setEstado({ hecho: r })
    } catch {
      setEstado({ error: 'No se pudo publicar. Fijate en Mis nodos si quedó creado antes de probar de nuevo.' })
    }
  }

  const hecho = estado.hecho
  return (
    <div className="crear-evento pointer-events-none fixed inset-0 z-50 text-white [color-scheme:dark] [font-family:Gotham,sans-serif]">
      <Link href="/atelier" className="pointer-events-auto absolute left-5 top-4 text-xs text-white/70 underline">← Salir</Link>
      <aside ref={panel} className="pointer-events-auto absolute inset-x-0 bottom-0 flex h-[62%] flex-col gap-3 overflow-y-auto rounded-t-2xl border border-[#33333b] bg-[#111115]/95 p-4 md:inset-x-auto md:bottom-4 md:right-4 md:top-4 md:h-auto md:w-[460px] md:rounded-2xl">
        {hecho ? (
          <>
            <h1 className="text-2xl font-bold">Publicado</h1>
            {hecho.problemas.length > 0 && <ul className="flex flex-col gap-1 text-sm text-amber-300">{hecho.problemas.map((x) => <li key={x}>{x}</li>)}</ul>}
            {hecho.invitados.map((i) => (
              <div key={i.nombre} className={CAJA}>
                <span className="text-sm">{i.nombre}: {i.enviado ? 'invitación enviada por email' : i.wa ? 'falta mandarle la invitación' : i.url ? 'el email no salió, pasale el link' : 'sin invitación (llegaste al tope diario)'}</span>
                {i.wa && <a className={BOTON} href={i.wa} target="_blank" rel="noopener noreferrer">Mandar por WhatsApp</a>}
                {i.url && <button type="button" className={CHIP + ' self-start'} onClick={() => navigator.clipboard.writeText(i.url!)}>Copiar link</button>}
              </div>
            ))}
            <a className={BOTON} href={t.nodeType === 'OBRA' ? `/obra/${hecho.slug}` : `/?red=${hecho.slug}`}>Verlo en la red</a>
            <a className="text-sm underline" href={`/atelier?nodo=${hecho.id}`}>Seguir editando la ficha</a>
          </>
        ) : (
          <>
            <nav aria-label="Pasos" className="flex gap-2">
              {t.pasos.map((p, i) => <button key={p} type="button" className={CHIP} aria-pressed={i === paso} onClick={() => setPaso(i)}>{i + 1} · {NOMBRE_PASO[p]}</button>)}
            </nav>

            {actual === 'datos' && (
              <>
                <div className="flex flex-wrap gap-2">
                  <select aria-label="Tipo" className={CAMPO + ' !w-auto'} value={d.subtipo} onChange={(e) => poner('subtipo', e.target.value)}>
                    {subtipos.map((s) => <option key={s.codigo} value={s.codigo}>{s.label}</option>)}
                  </select>
                  {t.pasos.includes('gente') && organizadores.length > 0 && (
                    <select aria-label="Como quién lo creás" className={CAMPO + ' !w-auto'} value={d.organizador} onChange={(e) => poner('organizador', e.target.value)}>
                      {organizadores.map((o) => <option key={o.id} value={o.id}>como {o.label}</option>)}
                      <option value="">sin organización</option>
                    </select>
                  )}
                </div>
                <input className="w-full border-0 border-b border-white/15 bg-transparent py-1 text-3xl font-bold outline-none focus:border-white" aria-label={t.nombre} placeholder={t.nombre} maxLength={80} value={d.label} onChange={(e) => poner('label', e.target.value)} />
                <label className={ETIQUETA}>Fecha<input type="date" className={CAMPO} value={d.fecha} onChange={(e) => poner('fecha', e.target.value)} /></label>
                {t.horario && (
                  <div className="flex gap-3">
                    <label className={ETIQUETA + ' flex-1'}>Empieza<input type="time" className={CAMPO} value={d.desde} onChange={(e) => poner('desde', e.target.value)} /></label>
                    <label className={ETIQUETA + ' flex-1'}>Termina<input type="time" className={CAMPO} value={d.hasta} onChange={(e) => poner('hasta', e.target.value)} /></label>
                  </div>
                )}
                {t.lugar && (lugar ? (
                  <div className={CAJA}><span className="flex justify-between gap-2 text-sm">◎ {lugar.nombre}<button type="button" aria-label="Quitar lugar" onClick={() => setLugar(null)}>✕</button></span></div>
                ) : <Buscar etiqueta="Lugar" tipos={['ENTIDAD']} alElegir={(n) => setLugar({ id: n.id, slug: n.slug, nombre: n.label })} alCrear={(nombre) => setLugar({ nombre })} />)}
                {t.disciplina && <label className={ETIQUETA}>Disciplina<input className={CAMPO} value={d.disciplina} onChange={(e) => poner('disciplina', e.target.value)} /></label>}
                <textarea className={CAMPO} aria-label="De qué se trata" placeholder="Contá de qué se trata" rows={3} maxLength={200} value={d.descripcion} onChange={(e) => poner('descripcion', e.target.value)} />
                {t.imagen && (
                  <label className={CAJA + ' cursor-pointer border-dashed'}>
                    <span className="text-sm">{imagen ? `✓ ${imagen.name}` : `+ Subir ${t.imagen}`}</span>
                    <span className="text-xs text-white/55">JPG, PNG o WebP, hasta 5 MB. Pasa a ser su neurona.</span>
                    <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => setImagen(e.target.files?.[0] ?? null)} />
                  </label>
                )}
                <div className="flex items-center gap-3">
                  <label className={ETIQUETA}>Color<input type="color" className="h-9 w-14 bg-transparent" value={d.color} onChange={(e) => poner('color', e.target.value)} /></label>
                  <label className={ETIQUETA + ' flex-1'}>Forma
                    <select className={CAMPO} value={d.shape} onChange={(e) => poner('shape', e.target.value)}>
                      {SHAPES.map((s) => <option key={s} value={s}>{FORMAS[s]?.nombre ?? s}</option>)}
                    </select>
                  </label>
                </div>
                <Agente tipo={t.titulo} />
              </>
            )}

            {actual === 'gente' && (
              <>
                <Buscar etiqueta="Buscar creadxr o colectivo, o escribir un nombre" tipos={['ENTIDAD']} alElegir={(n) => sumar(n.label, n)} alCrear={(n) => sumar(n)} />
                {equipo.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-white/60">
                    De tu equipo:
                    {equipo.map((m) => <button key={m.id} type="button" className={CHIP} onClick={() => sumar(m.label, m)}>+ {m.label}</button>)}
                    <button type="button" className={CHIP} onClick={() => equipo.forEach((m) => sumar(m.label, m))}>Sumar a todxs</button>
                  </div>
                )}
                {gente.map((g) => (
                  <fieldset key={g.clave} className={CAJA}>
                    <div className="flex justify-between gap-2 text-sm">
                      <b>{g.nombre}</b>
                      <span className="text-xs text-white/55">{!g.id ? 'sin cuenta' : mios.includes(g.id) ? 'queda directo' : 'le llega una solicitud'}
                        <button type="button" className="ml-2 text-white" aria-label={`Quitar a ${g.nombre}`} onClick={() => setGente((x) => x.filter((y) => y.clave !== g.clave))}>✕</button>
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {HIZO.map(([v, nombre]) => <button key={v} type="button" className={CHIP} aria-pressed={g.vinculo === v} onClick={() => cambiar(g.clave, 'vinculo', v)}>{nombre}</button>)}
                    </div>
                    <input className={CAMPO} list="roles" aria-label={`Como qué, ${g.nombre}`} placeholder="Como qué (DJ, visuales, fotos…)" maxLength={60} value={g.rol} onChange={(e) => cambiar(g.clave, 'rol', e.target.value)} />
                    {!g.id && <input className={CAMPO} aria-label={`Email o teléfono de ${g.nombre}`} placeholder="Email o teléfono para invitar (+54 9 …)" value={g.contacto} onChange={(e) => cambiar(g.clave, 'contacto', e.target.value)} />}
                  </fieldset>
                ))}
                <datalist id="roles">{SUGERIDOS.map((r) => <option key={r} value={r} />)}</datalist>
              </>
            )}

            {actual === 'obras' && (
              <>
                <Buscar etiqueta="Buscar obras para la serie" tipos={['OBRA']} alElegir={(n) => setObras((o) => (o.some((x) => x.id === n.id) ? o : [...o, n]))} />
                {obras.map((o) => (
                  <div key={o.id} className={CAJA}><span className="flex justify-between gap-2 text-sm">{o.label}
                    <button type="button" aria-label={`Quitar ${o.label}`} onClick={() => setObras((x) => x.filter((y) => y.id !== o.id))}>✕</button></span></div>
                ))}
              </>
            )}

            {actual === 'entradas' && (
              <>
                <label className={ETIQUETA}>Precio<input className={CAMPO} maxLength={60} placeholder="$8.000, a la gorra, gratis…" value={entradas.precio} onChange={(e) => setEntradas({ ...entradas, precio: e.target.value })} /></label>
                <fieldset className="flex flex-col gap-2 text-sm">
                  <legend className="mb-1 text-xs text-white/65">¿Cómo se consiguen?</legend>
                  {([['ninguno', 'En la puerta / solo informo'], ['link', 'Link a una ticketera'], ['whatsapp', 'Por WhatsApp']] as const).map(([v, nombre]) => (
                    <label key={v} className="flex items-center gap-2"><input type="radio" name="modo" checked={entradas.modo === v} onChange={() => setEntradas({ ...entradas, modo: v })} /> {nombre}</label>
                  ))}
                  <span className="text-xs text-white/40">Vender acá: próximamente</span>
                </fieldset>
                {entradas.modo === 'link' && <input className={CAMPO} type="url" aria-label="Link de entradas" placeholder="https://…" value={entradas.url} onChange={(e) => setEntradas({ ...entradas, url: e.target.value })} />}
                {entradas.modo === 'whatsapp' && (
                  <div className={CAJA}>
                    <label className={ETIQUETA}>Número<input className={CAMPO} inputMode="tel" placeholder="+54 9 11 1234-5678" value={entradas.telefono} onChange={(e) => setEntradas({ ...entradas, telefono: e.target.value })} /></label>
                    <label className={ETIQUETA}>Mensaje que llega escrito<textarea className={CAMPO} rows={2} maxLength={200} placeholder={`Hola! Quiero entradas para ${d.label || 'el evento'}`} value={entradas.mensaje} onChange={(e) => setEntradas({ ...entradas, mensaje: e.target.value })} /></label>
                    {telefonoOk(entradas.telefono) && <a className="text-xs underline" href={linkWhatsApp(soloDigitos(entradas.telefono), entradas.mensaje)} target="_blank" rel="noopener noreferrer">Probar el link</a>}
                    <p className="text-xs text-amber-300">El número queda visible para cualquiera.</p>
                  </div>
                )}
              </>
            )}

            <div className="mt-auto flex flex-col gap-2 pt-2">
              <p aria-live="polite" className="text-sm text-amber-300">{estado.error}</p>
              <div className="flex gap-2">
                {paso < t.pasos.length - 1 && <button type="button" className={CHIP + ' !px-4 !py-2 !text-sm'} onClick={() => setPaso(paso + 1)}>Seguir: {NOMBRE_PASO[t.pasos[paso + 1]].toLowerCase()} →</button>}
                <button type="button" className={BOTON + ' ml-auto'} disabled={estado.enviando} onClick={enviar}>{estado.enviando ? 'Publicando…' : 'Publicar'}</button>
              </div>
            </div>
          </>
        )}
      </aside>
    </div>
  )
}

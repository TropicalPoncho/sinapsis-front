'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import CanvasSinapsis from './CanvasSinapsis'
import Overlay from './Overlay'
import DebugPanel from './DebugPanel'
import type { Fase } from './Overlay'
import { cargarAdyacencia, olvidarTopologia } from '../lib/vista/topologia.ts'
import type { Adyacencia } from '../lib/vista/adyacencia.ts'
import { indexarSlugs, rutaDe } from '../lib/red/slugs.ts'
import { estadoDesdeUrl, subgrafoDe, urlDe } from '../lib/red/url.ts'
import { LIMITE_HOME, semillaDeVisita } from '../lib/red/home.ts'
import type { EstadoRed } from '../lib/red/url.ts'
import { alPop, entradaValida } from '../lib/red/navegacion.ts'
import type { Entrada } from '../lib/red/navegacion.ts'
import { pasosAtras, registrar } from '../lib/red/historial.ts'
import type { Transicion } from '../types/vista.ts'

const HOME: EstadoRed = { enfocado: null, red: null, prof: null, semilla: null, raiz: null, puentes: null }
// Misma referencia siempre: dejar la red borra lo sumado sin invalidar el memo de la escena.
const SIN_GUARDAR: string[] = []

const esPrivada = (p: string) => /^\/(agenda|atelier|conectar|recuperar|invitacion|privacidad|terminos)(\/|$)/.test(p)

const limiteDe = () => {
  const n = Number(new URLSearchParams(window.location.search).get('limite'))
  return Number.isInteger(n) && n >= 5 && n <= 200 ? n : LIMITE_HOME
}

export default function Shell() {
  const [ady, setAdy] = useState<Adyacencia | null>(null)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [engine, setEngine] = useState<any>(null)
  const [errTopo, setErrTopo] = useState(false)
  const [fase, setFase] = useState<Fase>('cargando')
  // Lo que el panel está mostrando: va por detrás de la URL (oculta, cambia, mueve la cámara, muestra).
  const [mostrado, setMostrado] = useState<EstadoRed>(HOME)
  // Nodos sumados al recorrer (D-22), atados a la red en la que se sumaron. No viajan en la URL.
  // ponytail: un solo conjunto para la red actual; volver a una red anterior no restaura el suyo. El
  // feed futuro suma y saca nodos por este mismo estado (sumarIds, limpiar al dejar la red), sin historial. Hoy solo suma el recorrido
  // (aditivo): el botón "Sumar sus obras" se sacó en 261029-hui.
  const [sumados, setSumados] = useState<{ red: string | null; ids: string[] }>({ red: null, ids: SIN_GUARDAR })
  const pathname = usePathname()
  const router = useRouter()
  // En el celular la entrada a secas abre la agenda (se scrollea); la red 3D se habilita desde ahí, y no se vuelve a saltar en la visita.
  useEffect(() => {
    if (location.pathname === '/' && !location.search && matchMedia('(max-width: 799px)').matches && !sessionStorage.getItem('agendaVista')) router.replace('/agenda')
  }, [router])
  const search = useSearchParams().toString()
  const panelRef = useRef<HTMLElement | null>(null)
  const tituloRef = useRef<HTMLElement | null>(null)
  const entradaRef = useRef<Entrada | null>(null)
  const llegadaRef = useRef<{ t: Transicion }>({ t: 'reemplazo' })
  // Respaldo del historial sin Navigation API (D-51): URLs por `idx` de history.state. Con la API no se usa.
  const urlsRef = useRef<(string | undefined)[]>([])

  // Rutas privadas (/atelier, /invitacion): no son Vistas. La red de atrás se queda en la última Vista no privada (HOME si
  // se entró directo), guardada con el mismo ajuste durante el render que `sumados`.
  const privada = esPrivada(pathname)
  const pedido = useMemo(() => estadoDesdeUrl(pathname, search), [pathname, search])
  const [ultimaRed, setUltimaRed] = useState<EstadoRed>(HOME)
  if (!privada && ultimaRed !== pedido) setUltimaRed(pedido)
  const estadoUrl = privada ? ultimaRed : pedido
  const idx = useMemo(() => (ady ? indexarSlugs([...ady.nodos.values()]) : null), [ady])

  // Slug inexistente: cae a la home (Pitfall 5).
  const noEncontrado = !!idx && ((!!estadoUrl.enfocado && !idx.idPorSlug.has(estadoUrl.enfocado)) ||
    (!!estadoUrl.red && !idx.idPorSlug.has(estadoUrl.red)))
  const estado = useMemo(() => (noEncontrado ? HOME : estadoUrl), [noEncontrado, estadoUrl])
  const error = errTopo ? 'topologia' : noEncontrado ? 'no-encontrado' : null

  const guardados = sumados.red === estado.red ? sumados.ids : SIN_GUARDAR
  // `ady` llega por fetch en un effect: la escena solo existe en el cliente (limiteDe y semillaDeVisita usan el browser).
  const escena = useMemo(
    () => (ady && idx ? subgrafoDe(ady, idx, estado, guardados, { semilla: estado.semilla ?? semillaDeVisita(), limiteHome: limiteDe() }) : null),
    [ady, idx, estado, guardados],
  )
  // Ajustar estado durante el render (sin effect ni commit intermedio): lo que quedó visible se guarda
  // para que Atrás dentro de la red lo conserve; al cambiar de red se parte de cero.
  if (escena && (sumados.red !== estado.red || escena.sumados.length !== guardados.length || escena.sumados.some((id, i) => id !== guardados[i]))) {
    setSumados({ red: estado.red, ids: escena.sumados })
  }

  const cargar = useCallback(() => { cargarAdyacencia().then(setAdy).catch(() => setErrTopo(true)) }, [])
  useEffect(() => { cargar() }, [cargar])
  const reintentar = () => { olvidarTopologia(); setErrTopo(false); cargar() }
  // Al salir de una ruta donde se puede editar, la topología se vuelve a pedir: lo editado se ve sin recargar la página.
  // La agenda solo mira: volver a pedirla ahí redibujaba la red una vez más.
  const previoRef = useRef(pathname)
  useEffect(() => {
    if (esPrivada(previoRef.current) && !previoRef.current.startsWith('/agenda') && !esPrivada(pathname)) { olvidarTopologia(); cargar() }
    previoRef.current = pathname
  }, [pathname, cargar])

  // ponytail: para saber adelante/atrás alcanza history.state propio; la Navigation API solo se lee para el historial (D-51).
  useEffect(() => {
    entradaRef.current = entradaValida(history.state)
    urlsRef.current[entradaRef.current?.idx ?? 0] = location.pathname + location.search
    const onPop = () => {
      const nuevo = entradaValida(history.state)
      llegadaRef.current = { t: alPop(entradaRef.current, nuevo).t }
      entradaRef.current = nuevo
      urlsRef.current[nuevo?.idx ?? 0] = location.pathname + location.search
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  // Con /atelier o /invitacion arriba, el Overlay sigue montado detrás (y su Esc global escuchando): la red no navega. Un pushState
  // acá cambiaría la URL dejando el panel pintado encima (RESEARCH Patrón 6). Guarda única para navegar, volver e irAPaso.
  const bloqueada = () => esPrivada(location.pathname)

  // pushState (Next lo parchea y sincroniza usePathname/useSearchParams); nunca router.push.
  const navegar = (url: string, t: Transicion) => {
    if (bloqueada()) return
    // Una entrada idéntica a la actual deja un Atrás que no hace nada (G-09).
    if (url === location.pathname + location.search) return
    const i = (entradaRef.current?.idx ?? 0) + 1
    llegadaRef.current = { t }
    entradaRef.current = { idx: i, t }
    urlsRef.current = registrar(urlsRef.current, i, url)
    history.pushState({ sinapsis: { idx: i, t } }, '', url)
  }
  const volver = () => { if (!bloqueada()) { if ((entradaRef.current?.idx ?? 0) > 0) history.back(); else navegar('/', 'reemplazo') } }

  // Historial (D-51): los pasos hacia atrás de la pila del navegador, solo para mostrarlos. Con Navigation API se lee de ahí (sobrevive
  // a una recarga); sin ella, de `urlsRef`. Se lee en cada render: el Shell ya se renderiza en cada cambio de URL, y `ady` evita leerlo
  // antes de montar (el servidor no tiene pila).
  const pasos = (() => {
    if (!ady) return []
    const nav = (window as { navigation?: { entries(): { url: string | null }[]; currentEntry: { index: number } } }).navigation
    if (!nav) return pasosAtras(urlsRef.current, entradaRef.current?.idx ?? 0)
    const rel = (u: string | null) => { if (!u) return undefined; const { origin, pathname, search } = new URL(u); return origin === location.origin ? pathname + search : undefined }
    return pasosAtras(nav.entries().map((e) => rel(e.url)), nav.currentEntry.index)
  })()
  // Elegir un paso es retroceder esos pasos: la misma salida que el botón Atrás (popstate -> coreografía), sin apilar entradas nuevas.
  const irAPaso = (delta: number) => { if (!bloqueada()) history.go(delta) }

  // enfocar = misma Vista: red/prof/semilla se conservan.
  const enfocar = (id: string) => {
    const n = ady?.nodos.get(id)
    const slug = idx?.slugPorId.get(id)
    if (!n || !idx || !slug) return
    navegar(urlDe(rutaDe(n, idx), { ...estado, enfocado: slug }), 'aditivo')
  }

  return (
    <>
      <CanvasSinapsis ady={ady} idx={idx} estado={estado} escena={escena} llegadaRef={llegadaRef} panelRef={panelRef} tituloRef={tituloRef}
        onFase={setFase} onMostrar={setMostrado} onNodoClick={enfocar} onEngineReady={setEngine} />
      <Overlay estado={estado} mostrado={mostrado} ady={ady} idx={idx} escena={escena} fase={fase} error={error} panelRef={panelRef} tituloRef={tituloRef}
        navegar={navegar} volver={volver} pasos={pasos} irAPaso={irAPaso} reintentar={reintentar} />
      {process.env.NODE_ENV !== 'production' && engine && <DebugPanel engine={engine} />}
    </>
  )
}

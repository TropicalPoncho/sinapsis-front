'use client';

// Este es el único archivo que ve el framework de UI y el motor a la vez. Cualquier otro
// import de `src/engine/` desde `src/app/` es un defecto (invariante de CLAUDE.md).
import { seguirVistaPrevia } from '../lib/vistaPrevia';
import { seguirEscena, type EscenaSobreRed } from '../lib/escenaSobreRed';
import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import type { Fase } from './Overlay';
import type { Adyacencia } from '../lib/vista/adyacencia.ts';
import type { IndiceSlugs } from '../lib/red/slugs.ts';
import { claveEstado, claveVista } from '../lib/red/url.ts';
import { ahoraServidor } from '../lib/vista/topologia.ts';
import { perillasDe } from '../lib/crecimiento/tiempo.ts';
import type { EstadoRed, subgrafoDe } from '../lib/red/url.ts';
import type { Subgrafo, Transicion } from '../types/vista.ts';

interface Props {
  ady: Adyacencia | null;
  idx: IndiceSlugs | null;
  estado: EstadoRed;
  // Lo visible, calculado por el Shell (la Vista de la URL más lo sumado al recorrer, D-22).
  escena: ReturnType<typeof subgrafoDe> | null;
  llegadaRef: RefObject<{ t: Transicion }>;
  panelRef: RefObject<HTMLElement | null>;
  tituloRef: RefObject<HTMLElement | null>;
  onFase: (f: Fase) => void;
  onMostrar: (e: EstadoRed) => void;
  onNodoClick: (id: string) => void;
  onEngineReady?: (engine: unknown) => void;
}

interface Tarea { sub: Subgrafo; enfocadoId: string | null; transicion: Transicion; estado: EstadoRed; refresco: boolean }

const pausa = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const frame = () => new Promise<void>(r => requestAnimationFrame(() => r()));

export default function CanvasSinapsis({ ady, idx, estado, escena, llegadaRef, panelRef, tituloRef, onFase, onMostrar, onNodoClick, onEngineReady }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  // ponytail: `any` para el motor es deliberado — el motor es JS y `allowJs` infiere suelto.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const engineRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const motorListo = useRef<Promise<any>>(Promise.resolve(null));
  const resolverMotor = useRef<(e: unknown) => void>(() => {});
  const onClickRef = useRef(onNodoClick);
  const onEngineReadyRef = useRef(onEngineReady);
  const enCurso = useRef<Promise<void>>(Promise.resolve());
  const pendiente = useRef<Tarea | null>(null);
  const ultimaClave = useRef<string | null>(null);
  const ultimaVista = useRef<string | null>(null);
  // La topología con la que se armó la última escena: si el Shell la vuelve a pedir (al volver del panel), cambia de identidad.
  const ultimaAdy = useRef<Adyacencia | null>(null);
  const panelVisible = useRef(false);
  // Lo que el motor tiene en escena y el estado que se le mandó por última vez: se actualizan al
  // desencolar, porque la cola descarta intermedias y lo que importa es lo que el motor tiene.
  const idsEnEscena = useRef<Set<string>>(new Set());
  const ultimoEnviado = useRef<string | null>(null);
  // El borrador del flujo de creación tapa la Vista mientras dura; `escenaReal` es a lo que se vuelve.
  const borradorRef = useRef<EscenaSobreRed>(null);
  const escenaReal = useRef<{ sub: Subgrafo; nodoEnfocado: string | null; raiz: string | null } | null>(null);
  // Vacío = la escena del motor es la Vista; con valor, es la que prestó una pantalla (id enfocado|aspecto).
  const aspecto = useRef('');
  const adyRef = useRef(ady);
  const pintar = useRef(() => {});
  useEffect(() => { adyRef.current = ady; });

  useEffect(() => { onClickRef.current = onNodoClick; });
  useEffect(() => { onEngineReadyRef.current = onEngineReady; });

  // Effect 1: ciclo de vida, StrictMode-safe.
  useEffect(() => {
    let vivo = true;
    // Promesa nueva por montaje: StrictMode destruye y recrea el motor.
    motorListo.current = new Promise(r => { resolverMotor.current = r; });
    const unsub: (() => void)[] = [];
    let timer: ReturnType<typeof setInterval> | undefined;

    (async () => {
      const [{ SinapsisEngine }, { GLOBAL_DEFAULT_SETTINGS: ajustes }] = await Promise.all([
        import('../engine/SinapsisEngine.js'),
        import('../engine/graph/constants.js'),
      ]);
      const params = new URLSearchParams(window.location.search);
      const num = (k: string) => (params.has(k) ? Number(params.get(k)) : undefined);
      if (num('dist') !== undefined) ajustes.linkDistance = num('dist')!;
      if (num('grado') !== undefined) ajustes.linkDistanciaPorGrado = num('grado')!;
      // Las dendritas necesitan aire: en `neurona` los nodos van más separados y la cámara más lejos (ponytail: valores a ojo).
      const neurona = params.get('estilo') === 'neurona';
      if (neurona) {
        if (num('dist') === undefined) ajustes.linkDistance = 110;
        ajustes.cameraDistance = 520;
      }

      // Sin ningún await entre este chequeo y el constructor.
      if (!vivo || !ref.current) return;
      const engine = new SinapsisEngine(ref.current, {
        getAreaSegura: () => {
          const sin = { top: 0, right: 0, bottom: 0, left: 0 };
          const panel = borradorRef.current?.panel.getBoundingClientRect();
          if (panel) {
            if (window.innerWidth < 800) return { ...sin, bottom: Math.max(0, window.innerHeight - panel.top) };
            return panel.left < window.innerWidth / 2
              ? { ...sin, left: Math.max(0, panel.right) }
              : { ...sin, right: Math.max(0, window.innerWidth - panel.left) };
          }
          if (!panelRef.current) return sin; // siempre el rect del panel: el motor decide cuándo aplicarlo (_nodoEnfocado)
          const r = panelRef.current.getBoundingClientRect();
          // El puente le pasa al motor todo lo que tapa el canvas: el título grande de mobile tapa arriba.
          return window.innerWidth >= 800
            ? { ...sin, left: r.right }
            : { ...sin, top: tituloRef.current?.getBoundingClientRect().bottom ?? 0, bottom: Math.max(0, window.innerHeight - r.top) };
        },
        charge: num('charge') ?? (neurona ? -1000 : undefined),
        gravedad: num('gravedad'),
        escalaNodos: num('escala'),
        escalaRaices: num('escalaraiz'), // D-53: tamaño de las raíces de la estructura que crece (perilla, default en constants.js)
        forceEngine: params.get('engine') ?? undefined,
        // Estilo de dibujo (`neurona`, `plano`; sin el parámetro, la red de siempre). ponytail: se lee una vez, al crear el motor.
        estilo: params.get('estilo') ?? undefined,
        // D-52: la hora de la estructura que crece es la del servidor, no la del visitante; ?t= y ?dia= son perillas de desarrollo.
        ahora: ahoraServidor,
        perillasCrecimiento: perillasDe(window.location.search),
      });
      engineRef.current = engine;
      resolverMotor.current(engine);
      // El editor de forma del atelier pide la vista previa por acá (el formulario no conoce al motor)
      unsub.push(seguirVistaPrevia((p) => engine.previsualizar(p?.nodo ?? null, p?.elemento)));
      onEngineReadyRef.current?.(engine);

      pintar.current = () => {
        enCurso.current = enCurso.current.then(async () => {
          const motor = await motorListo.current; // tipado laxo, como el resto del puente
          const b = borradorRef.current;
          if (!b) {
            // Si ya hay una navegación encolada, dibuja ella: volver antes a la escena anterior la mostraba de paso.
            if (pendiente.current || !aspecto.current) return;
            const r = escenaReal.current;
            aspecto.current = '';
            if (r) await motor.setVista(r.sub, { transicion: 'reemplazo', nodoEnfocado: r.nodoEnfocado, raiz: r.raiz });
            return;
          }
          const nodos = b.nodos.flatMap((n) => (typeof n === 'string' ? adyRef.current?.nodos.get(n) ?? [] : n));
          // Color o forma nuevos del mismo nodo solo se ven si la escena se rehace entera; cambiar de nodo es un filtrado.
          const look = JSON.stringify(nodos.find((n) => n.id === b.enfocado)?.vizParams);
          const [id, previo] = aspecto.current.split('|');
          const transicion = !aspecto.current || (id === b.enfocado && previo !== look) ? 'reemplazo' : 'filtrado';
          aspecto.current = `${b.enfocado}|${look}`;
          await motor.setVista({ nodos, vinculos: b.vinculos }, { transicion, nodoEnfocado: b.enfocado, raiz: null });
        }).catch((e) => console.error(e));
      };
      unsub.push(seguirEscena((b) => {
        if (!b && !borradorRef.current) return;
        borradorRef.current = b;
        pintar.current();
      }));

      unsub.push(engine.on('nodeClick', (n: { id: string }) => onClickRef.current(n.id)));
      // Marca de "la red ya es visible": el LCP del navegador mide el título, no el WebGL.
      unsub.push(engine.on('vistaLista', () => { performance.mark('sinapsis:vistaLista'); }));
      // No suscribirse a nodeFocus: ~60/s.

      if (params.get('perf') === '1') {
        (window as unknown as { __sinapsis: unknown }).__sinapsis = engine;
        timer = setInterval(() => console.log('perf', engine._perf()), 2000);
      }
    })();

    return () => {
      vivo = false;
      unsub.forEach(f => f());
      if (timer) clearInterval(timer);
      engineRef.current?.destruir();
      engineRef.current = null;
      onEngineReadyRef.current?.(null);
    };
  }, [panelRef, tituloRef]);

  // Effect 2: navegación — sigue la URL, secuencia Vista, cámara, overlay.
  useEffect(() => {
    if (!ady || !idx || !escena) return;
    const redId = estado.red ? idx.idPorSlug.get(estado.red) ?? null : null;
    const enfocadoId = estado.enfocado ? idx.idPorSlug.get(estado.enfocado) ?? null : null;
    const tipo = (id: string | null) => (id ? ady.nodos.get(id)?.nodeType : undefined);
    // Entrar (red === enfocado, salvo obra/evento): se encuadra toda la red, sin foco ni panel.
    const entrado = redId !== null && redId === enfocadoId && tipo(redId) !== 'OBRA' && tipo(redId) !== 'EVENTO';

    const cvVista = claveVista(estado);
    // Lo sumado puede cambiar sin que cambie la URL.
    const clave = claveEstado(estado) + '|' + escena.sumados.join(',');
    // Topología nueva con la misma URL (04.2-04, Decisión 2): lo editado en el panel. El motor en aditivo no recrea los objetos que
    // ya están, así que un color o una forma nuevos solo se ven si la escena se rehace entera.
    // ponytail: reemplazo (un fundido) cada vez que se cierra el panel, aunque no se haya guardado nada. Salida: comparar los
    // vizParams de la escena con los de la topología nueva y hacer reemplazo solo si alguno cambió.
    const refresco = ultimaAdy.current !== null && ultimaAdy.current !== ady;
    if (clave === ultimaClave.current && !refresco) return; // cubre el doble effect de StrictMode
    const sub = escena.sub;

    const primera = ultimaClave.current === null;
    const transicion: Transicion = primera || refresco ? 'reemplazo'
      : cvVista === ultimaVista.current ? 'aditivo' // solo cambió el foco: nada entra ni sale
      : llegadaRef.current.t;
    ultimaClave.current = clave;
    ultimaVista.current = cvVista;
    ultimaAdy.current = ady;

    // ponytail: la cola descarta intermedias (la URL ya quedó bien, es la fuente de verdad);
    // atrás con filtrado<->aditivo no restaura posiciones.
    pendiente.current = { sub, enfocadoId: entrado ? null : enfocadoId, transicion, estado, refresco };
    enCurso.current = enCurso.current.then(async () => {
      const p = pendiente.current;
      pendiente.current = null;
      if (!p) return;
      // Solo cambió lo sumado (la URL es la misma que ya tiene el motor): no se mueve la cámara ni
      // se toca el panel, su contenido no cambia.
      const claveP = claveEstado(p.estado);
      const soloSuma = !p.refresco && claveP === ultimoEnviado.current;
      // ponytail: la intención de navegación elige la transición; el puente solo corrige el pedido
      // imposible. El motor en aditivo nunca quita: si algo de la escena ya no está, es filtrado.
      const nuevos = new Set(p.sub.nodos.map(n => n.id));
      // Sobre una escena prestada no hay nada que conservar (y `idsEnEscena` no la describe): se rehace entera.
      let transicion: Transicion = aspecto.current && !borradorRef.current ? 'reemplazo' : soloSuma ? 'aditivo' : p.transicion;
      if (transicion === 'aditivo' && [...idsEnEscena.current].some(id => !nuevos.has(id))) transicion = 'filtrado';
      idsEnEscena.current = nuevos;
      ultimoEnviado.current = claveP;
      try {
        if (!soloSuma) onFase(primera ? 'cargando' : 'moviendo');
        if (!soloSuma && panelVisible.current) {
          // el panel sale con el contenido viejo antes de que cambie nada (misma duración que el CSS)
          await pausa(window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 200 : 300);
        }
        if (primera) { await frame(); await frame(); } // pintar el loader antes de warmupTicks
        if (!soloSuma && p.enfocadoId) {
          // ya oculto: el contenido nuevo se pinta (invisible) y el rect del panel queda medido
          // antes de que el motor lo lea para encuadrar
          onMostrar(p.estado);
          await frame(); await frame();
        }
        const engine = await motorListo.current;
        // `raiz` = la red (de la URL): el motor dibuja el evento que crece como estructura completa solo en su propia red (D-53)
        const raiz = p.estado.red ? idx.idPorSlug.get(p.estado.red) ?? null : null;
        escenaReal.current = { sub: p.sub, nodoEnfocado: p.enfocadoId, raiz };
        // Con un borrador arriba la Vista queda anotada y se ve al salir. La topología recién llegada puede traer sus nodos.
        if (borradorRef.current) pintar.current();
        else {
          aspecto.current = '';
          await engine.setVista(p.sub, { transicion, nodoEnfocado: soloSuma ? undefined : p.enfocadoId, raiz });
        }
      } catch (e) {
        console.error(e);
      }
      // sin foco: el contenido se vacía recién cuando la cámara ya soltó el foco
      if (soloSuma) return;
      if (!p.enfocadoId) onMostrar(p.estado);
      // solo si nadie encoló durante el movimiento
      if (pendiente.current === null) { panelVisible.current = p.enfocadoId !== null; onFase('listo'); }
    });
  }, [ady, idx, estado, escena, llegadaRef, onFase, onMostrar]);

  // El filtro de líneas no es una Vista nueva: va aparte de la coreografía de navegación.
  const vinculos = estado.vinculos?.join(',') ?? ''
  useEffect(() => {
    void motorListo.current.then((e) => e.setVinculos(vinculos ? vinculos.split(',') : null));
  }, [vinculos]);

  return <div ref={ref} aria-hidden="true" style={{ position: 'fixed', inset: 0, zIndex: 0 }} />;
}

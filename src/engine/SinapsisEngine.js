// El esqueleto del motor: compone ForceGraph3D + ThreeObjectManager + CameraController +
// AnimationManager y expone únicamente `setVista`/`on` como superficie de datos (más
// `constructor`/`destruir`, que son ciclo de vida — existen porque el puente desmonta).
// Nada del framework de UI, nada de `next/`: el elemento del DOM llega por parámetro.
import ForceGraph3D from '3d-force-graph';
import { resolveTHREE } from './threeObjects/threeGlobal.js';
const THREE = resolveTHREE();
import { ThreeObjectManager } from './threeObjects/ThreeObjectManager.js';
import { ThreeObject } from './threeObjects/ThreeObject.js';
import { FONDO_NEURONA, TuboVinculo, lucesDeFondo } from './threeObjects/neurona.js';
import './threeObjects/registerTypes.js';        // efecto: registra los 16 tipos
import { CameraController } from './graph/cameraController.js';
import { AnimationManager } from './graph/animationManager.js';
import { Background } from './graph/background.js';
import { GLOBAL_DEFAULT_SETTINGS, ANIMATION_SETTINGS, CRECIMIENTO_SETTINGS } from './graph/constants.js';
import { adaptarSubgrafo, contextoCrecimiento, marcarVinculos } from './adaptador.js';
import { fuerzaGravedad } from './graph/utils.js';
import { clasificarCambio, pinear, fusionar, desvanecerYQuitar, sembrarJuntoAVecinos } from './graph/transiciones.js';
import { estructuraDe } from '../lib/crecimiento/estructura.ts';
import { pasosEn, tiempoDe } from '../lib/crecimiento/tiempo.ts';

export class SinapsisEngine {
    constructor(elemento, opciones = {}) {
        this.opciones = opciones; // guarda getAreaSegura, si viene (lo usa el Plan 05)
        this._handlers = {};
        this._subgrafo = null;
        this._areaSegura = undefined;
        this._nodoEnfocado = null;
        // D-52/D-53: el nodo que se dibuja como estructura que crece, si la escena lo trae ({ nodoId, config }); y en qué modo quedó la
        // última escena ('completo' | 'mini' | null). Perillas de desarrollo (?t=, ?dia=, slider).
        this._crec = null;
        this._modoCrec = null;
        this._perillasCrec = { ...opciones.perillasCrecimiento };
        this._fps = 0;
        this._fpsFrames = 0;
        this._fpsVentanaInicio = performance.now();

        this.graph = ForceGraph3D({ controlType: 'orbit' })(elemento)
            .nodeLabel((n) => {
                // El nombre lo escribe cualquier cuenta y el tooltip interpreta strings como HTML: va como texto.
                const etiqueta = document.createElement('span');
                etiqueta.textContent = n.name;
                return etiqueta;
            })
            .numDimensions(opciones.estilo === 'plano' ? 2 : GLOBAL_DEFAULT_SETTINGS.numDimensions)
            .dagLevelDistance(GLOBAL_DEFAULT_SETTINGS.dagLevelDistance)
            // Sólo fijable al construir: cambiarlo después de la primera carga rompe el tick
            // (three-forcegraph#layoutTick llama a state.layout['tick'|'step'] según este valor,
            // y el layout viejo no tiene el método del engine nuevo). Ver DebugPanel.tsx.
            .forceEngine(opciones.forceEngine ?? 'd3')
            // Pre-simula la física antes del primer frame: el grafo nace ya asentado y encuadrable.
            // ponytail: bloquea el hilo mientras corren los ticks (crece con los nodos, sin medir aún); la carga progresiva lo reemplazaría.
            .warmupTicks(300)
            .enableNodeDrag(true)
            .d3AlphaMin(GLOBAL_DEFAULT_SETTINGS.d3AlphaMin)
            .d3AlphaDecay(GLOBAL_DEFAULT_SETTINGS.d3AlphaDecay)
            .d3VelocityDecay(GLOBAL_DEFAULT_SETTINGS.d3VelocityDecay)
            .cameraPosition({ z: GLOBAL_DEFAULT_SETTINGS.cameraDistance });

        // ponytail: workaround de un bug ABIERTO de three.js (mrdoob/three.js#32116), no de
        // nuestro código. 3d-force-graph, al terminar un drag, despacha un pointerup sintético
        // (pointerType:'touch') para no dejar OrbitControls pegado. OrbitControls sólo puebla
        // `_pointerPositions` para punteros touch reales — el puntero de mouse real queda en
        // `_pointers` pero nunca en `_pointerPositions`, y onPointerUp lee `.x` de `undefined`
        // -> crash (root cause B, 03-06). El primer guard devolvía un objeto plano {x:0,y:0}
        // para keys ausentes, pero rompía OTRO camino real: `_trackPointer` (llamado desde
        // onTouchStart) chequea `position === undefined` para decidir si crea un Vector2 propio;
        // como nuestro objeto plano es truthy, nunca lo creaba, y el `position.set(...)` de
        // abajo tiraba porque un objeto plano no tiene `.set()` (crash nuevo, causado por este
        // mismo parche). Fix: memoizar un THREE.Vector2 real la primera vez que se lee una key
        // ausente, guardado en el target — así _trackPointer nunca ve undefined inesperadamente
        // (cae directo a position.set(), que sí existe) y onPointerUp sigue leyendo .x de un
        // Vector2 real. Sacar este Proxy el día que se actualice three.js con el fix del issue.
        const controls = this.graph.controls();
        // `?estilo=plano`: el mismo motor con el layout en 2 dimensiones, visto de frente; arrastrar desplaza en vez de girar.
        if (opciones.estilo === 'plano') {
            controls.enableRotate = false;
            controls.mouseButtons.LEFT = THREE.MOUSE.PAN;
            controls.touches.ONE = THREE.TOUCH.PAN;
        }
        if (controls?._pointerPositions) {
            controls._pointerPositions = new Proxy(controls._pointerPositions, {
                get: (target, prop) => {
                    if (!(prop in target)) target[prop] = new THREE.Vector2();
                    return target[prop];
                },
            });
        }
        // Perillas de tuning visual (llegan por query params desde el puente, ver CanvasSinapsis):
        // charge = fuerza de repulsión, gravedad = tirón al origen. Sin valor, el default de fuerzas.ts.
        this.graph.d3Force('charge').strength(opciones.charge ?? GLOBAL_DEFAULT_SETTINGS.chargeStrength);
        this.graph.d3Force('gravedad', fuerzaGravedad(opciones.gravedad ?? GLOBAL_DEFAULT_SETTINGS.gravedad));
        this._fuerzaCentro = this.graph.d3Force('center'); // la de three-forcegraph; _anclarCrecimiento la saca de la red de Ryzomatica
        // Distancia por link: `link.distance` si viene; si no, el default crece con el grado de
        // los extremos, así los hubs con muchos vínculos tienen más espacio (ver _distanciaPorGrado).
        this.graph.d3Force('link').distance(link => link.distance ?? this._distanciaPorGrado(link));

        // Se lee el accesor, nunca se le asigna encima: reemplazar `camera()` por una
        // instancia rompe `graph2ScreenCoords`/`screen2GraphCoords` (MOTR-12, Plan 05), que
        // llaman a `this.camera()` como función internamente. Ese es el bug de mundo.js:104
        // que no se porta acá.
        this.camera = this.graph.camera();
        this.renderer = this.graph.renderer();
        this.scene = this.graph.scene();
        if (opciones.estilo === 'neurona') {
            this.graph.backgroundColor(FONDO_NEURONA);
            this.scene.add(lucesDeFondo());
        } else this.background = new Background(this.scene);

        // 'Hover' como en la web original: sólo se anima el nodo bajo el mouse (PERF-01).
        this.threeObjectManager = new ThreeObjectManager({ animationType: 'Hover' });
        this.cameraController = new CameraController(this.graph, this.camera, this.renderer);
        this.cameraController.setupCamera();
        // Sin activateZoomToFit: con warmupTicks(300) la física ya llega asentada y el encuadre
        // se hace una vez, detrás del negro. Un zoomToFit al parar el motor pisaba, con retardo,
        // el encuadre del nodo enfocado (checklist 03-06 #7/#11/#12).
        this.animationManager = new AnimationManager(this.graph, this.threeObjectManager, this.cameraController);

        this.graph
            .nodeThreeObject(node => {
                // `neurona`: otra forma de mostrar el nodo, no un adorno sobre su shape (el que crece sigue siendo su estructura)
                const vista = opciones.estilo === 'neurona' && node.type !== 'Crecimiento' ? { ...node, type: 'Neurona' } : node;
                const mesh = this.threeObjectManager.createObject(vista);
                // Escala visual del nodo: las fuerzas no la ven (no cambia el layout), sólo el tamaño en pantalla.
                // Las raíces de la estructura que crece (Tropical y Bosque Gracias en la red de Ryzomatica) van más chicas.
                const escala = (this.opciones.escalaNodos ?? 1) * (node.escalaCrecimiento ?? 1) * (node.escala ?? 1);
                if (mesh) mesh.scale.setScalar(escala);
                // Nodos que entran por filtrado/aditivo: aparecen creciendo desde 0 (la creación
                // ocurre en el digest diferido de la librería, por eso se engancha acá).
                if (mesh && this._idsEntrando?.delete(node.id)) this._aparecer(mesh, escala);
                return mesh;
            })
            .linkThreeObject(link => {
                link.type = 'SinLink';
                const objetoLink = opciones.estilo === 'neurona' ? new TuboVinculo(link) : this.threeObjectManager.createObject(link);
                if (!objetoLink) return null; // createObject ya logueó el error del constructor
                link._threeObj = objetoLink;
                objetoLink.mesh.visible = !link.oculto; // ver marcarVinculos
                return objetoLink.mesh;
            })
            // El retorno `true` le dice a la librería que la geometría ya está actualizada
            // (falsy => pisa el mesh con su línea recta de 2 puntos).
            .linkVisibility(link => !link.dentroDelCrecimiento) // D-53: ver adaptarSubgrafo
            .linkPositionUpdate((line, { start, end }, link) => {
                link._threeObj?.setPosition(start, end);
                return true;
            })
            .onNodeHover(n => {
                this.animationManager.animateNode(n);
                this._emitir('nodeHover', n);
            })
            .onNodeClick(n => this._emitir('nodeClick', n));

        this.cameraController.resize();
        this._onResize = () => this.cameraController.resize();
        window.addEventListener('resize', this._onResize);

        this._tick();
    }

    // MOTR-08: el área segura se LEE cuadro a cuadro (pull) en vez de esperar que la UI la
    // empuje — con el scroll cambiando el rect a cada frame, pull es más barato que 60 llamadas
    // por segundo, y la superficie pública sigue siendo sólo `setVista`/`on`.
    _tick = () => {
        // MOTR-08 encuadra el NODO ENFOCADO dentro del área segura, no la vista general: sin
        // nodo enfocado, applySafeArea comprimiría el overview entero dentro del área libre
        // desde el primer frame (bug real de 03-06, la vista general no tiene por qué esquivar
        // un panel que todavía no está mostrando nada de ese nodo).
        const leida = this.opciones.getAreaSegura?.() ?? this._areaSegura;
        // Con foco el área se lee cuadro a cuadro y se recuerda; sin foco (mezcla bajando) se sigue
        // aplicando la recordada: el panel ya puede estar vacío o colapsado, y leerla de nuevo
        // hacía caer el offset a 0 de golpe antes de que la cámara empezara a moverse (G-01).
        if (this._nodoEnfocado && leida) this._areaFoco = leida;
        const area = this._nodoEnfocado ? leida : this._areaFoco;
        // El offset entra y sale de forma gradual (misma duración que el tween de cámara): aplicarlo
        // de golpe movía toda la red unos píxeles antes de que la cámara empezara a acercarse.
        const ahora = performance.now();
        const paso = (ahora - (this._ultimoTick ?? ahora)) / ANIMATION_SETTINGS.CAMERA_TRANSITION_DURATION;
        this._ultimoTick = ahora;
        const objetivo = area && this._nodoEnfocado ? 1 : 0;
        this._mezclaArea = Math.min(1, Math.max(0, (this._mezclaArea ?? 0) + (objetivo ? paso : -paso)));
        const k = this._mezclaArea * this._mezclaArea * (3 - 2 * this._mezclaArea); // smoothstep
        if (area && k > 0) this.cameraController.applySafeArea(area, window.innerWidth, window.innerHeight, k);
        else this.cameraController.clearSafeArea();
        // No se dispara un segundo pintado del frame acá: 3d-force-graph ya corre su propio
        // loop (incluido tweenGroup.update()) y hacerlo de nuevo duplicaría los draw calls
        // que PERF-01 va a medir — ése era el bug de doble render de mundo.js.
        this.animationManager.animate(); // uniforms de shaders + links
        if (this._crec) this._actualizarCrecimiento();
        this.background?.seguirCamara(this.camera);
        if (this._previa) this._pintarPrevia();
        this._emitirFocoSiSeMovio();
        this._actualizarFps();
        this._raf = requestAnimationFrame(this._tick);
    };

    // Vista previa del editor de forma: un solo nodo, dibujado en esta misma escena frente a la cámara, dentro de `elemento`; el resto
    // se oculta mientras dura. `elemento.dataset.giro` (radianes) lo rota. `previsualizar(null)` vuelve a la red.
    previsualizar(nodo, elemento) {
        if (this._previa) {
            this.scene.remove(this._previa.grupo);
            this._previa.objetos.disposeAll();
            if (!nodo) for (const o of this._previa.ocultos) o.visible = true;
        }
        if (!nodo) { this._previa = null; return; }
        const objetos = new ThreeObjectManager({ animationType: 'All' });
        const mesh = objetos.createObject(nodo);
        if (!mesh) return;
        mesh.scale.setScalar(nodo.escala ?? 1);
        const grupo = new THREE.Group();
        grupo.add(mesh);
        this.scene.add(grupo);
        this._previa = { grupo, objetos, elemento, ocultos: this._previa?.ocultos ?? new Set() };
        this._pintarPrevia();
    }

    _pintarPrevia() {
        const { grupo, objetos, elemento, ocultos } = this._previa;
        for (const o of this.scene.children) if (o !== grupo && o.visible && !o.isLight) { o.visible = false; ocultos.add(o); }
        const caja = elemento.getBoundingClientRect();
        const lienzo = this.renderer.domElement.getBoundingClientRect();
        const rayo = (y) => new THREE.Vector3(
            ((caja.left + caja.width / 2 - lienzo.left) / lienzo.width) * 2 - 1,
            1 - ((y - lienzo.top) / lienzo.height) * 2, 0.5,
        ).unproject(this.camera).sub(this.camera.position).normalize();
        const centro = rayo(caja.top + caja.height / 2);
        // distancia a la que 70 unidades (la forma más alta, con aire) llenan el lado corto de la ventana
        const porUnidad = Math.max(rayo(caja.top).distanceTo(rayo(caja.bottom)) * Math.min(1, caja.width / caja.height), 0.01);
        grupo.position.copy(this.camera.position).addScaledVector(centro, 70 / porUnidad);
        grupo.quaternion.copy(this.camera.quaternion);
        grupo.rotateY(Number(elemento.dataset.giro ?? 0));
        objetos.animate();
    }

    // Grado (cantidad de vínculos) de cada nodo, cacheado por identidad del array de links: se
    // recalcula solo cuando graphData() trae links nuevos. d3 llama a la distancia una vez por
    // link al inicializar, no por tick, así que no pesa en el loop.
    _distanciaPorGrado(link) {
        const links = this.graph.graphData().links;
        if (this._grados?.links !== links) {
            const mapa = new Map();
            for (const l of links) for (const e of [l.source, l.target]) mapa.set(e.id ?? e, (mapa.get(e.id ?? e) ?? 0) + 1);
            this._grados = { links, mapa };
        }
        const g = e => this._grados.mapa.get(e.id ?? e) ?? 1;
        // ponytail: raíz del grado y factor a ojo; un nodo de grado 1 con otro de grado 1 da la
        // distancia base. Si la red real necesita otra curva, es esta línea (o `link.distance`).
        return GLOBAL_DEFAULT_SETTINGS.linkDistance * (1 + GLOBAL_DEFAULT_SETTINGS.linkDistanciaPorGrado * (Math.sqrt(g(link.source)) + Math.sqrt(g(link.target)) - 2));
    }

    // graphData() se procesa diferido: hasta entonces los objetos viejos siguen en la escena. Si se
    // liberan antes, el siguiente render los vuelve a subir a la GPU (fuga vista en el checklist
    // 03-06 #10: 800 -> 12 nodos dejaba 257 texturas). Se libera recién después del procesamiento.
    async _liberarTrasDigest(idsQueSeQuedan) {
        await new Promise(r => setTimeout(r, 50));
        this.threeObjectManager.disposeUnusedObjects(idsQueSeQuedan);
    }

    _aparecer(mesh, escala) {
        const duracion = ANIMATION_SETTINGS.NODE_FADE_DURATION;
        const inicio = performance.now();
        mesh.scale.setScalar(0.001);
        const paso = ahora => {
            const t = Math.min((ahora - inicio) / duracion, 1);
            mesh.scale.setScalar(Math.max(escala * t, 0.001));
            if (t < 1) requestAnimationFrame(paso);
        };
        requestAnimationFrame(paso);
    }

    // PERF-01: promedio móvil de ~1s, no un delta crudo por frame (demasiado ruidoso para leer).
    _actualizarFps() {
        this._fpsFrames++;
        const ahora = performance.now();
        const transcurrido = ahora - this._fpsVentanaInicio;
        if (transcurrido >= 1000) {
            this._fps = Math.round((this._fpsFrames * 1000) / transcurrido);
            this._fpsFrames = 0;
            this._fpsVentanaInicio = ahora;
        }
    }

    // ponytail: método de debug, no parte de la superficie pública (que sigue siendo
    // setVista/on/destruir). Existe para PERF-01 y para el día que haya que volver a medir.
    // Barato: lee contadores que three ya mantiene.
    // Qué hay vivo de verdad: sirve para distinguir una fuga (memoria de GPU > lo que la escena
    // referencia) de objetos que la librería todavía no quitó de la escena.
    _censoEscena() {
        const texturas = new Set();
        let objetos = 0;
        this.scene.traverse(o => {
            objetos++;
            for (const m of [o.material].flat()) {
                if (!m) continue;
                for (const v of Object.values(m)) if (v?.isTexture) texturas.add(v);
                for (const u of Object.values(m.uniforms ?? {})) if (u?.value?.isTexture) texturas.add(u.value);
            }
        });
        // También las que las instancias tienen en sus uniforms (no cuelgan del material).
        for (const inst of Object.values(this.threeObjectManager._objectInstances)) {
            for (const g of [inst.uniforms, inst.localUniforms]) {
                for (const u of Object.values(g ?? {})) if (u?.value?.isTexture) texturas.add(u.value);
            }
        }
        return { objetosEscena: objetos, texturasEnEscena: texturas.size, instancias: Object.keys(this.threeObjectManager._objectInstances).length };
    }

    _perf() {
        const info = this.renderer.info;
        const nodos = this.graph.graphData().nodes.length;
        return {
            fps: this._fps,
            nodos,
            drawCalls: info.render.calls,
            drawCallsPorNodo: nodos ? info.render.calls / nodos : 0,
            triangulos: info.render.triangles,
            geometrias: info.memory.geometries,
            texturas: info.memory.textures,
            crecimientoModo: this._modoCrec,
            crecimientoPasos: this._instCrec()?.pasos ?? null,
            crecimientoSegmentos: this._instCrec()?.total ?? null,
            crecimientoMs: this._crec ? Math.round(this._msGenCrec ?? 0) : null,
            ...this._censoEscena(),
        };
    }

    // MOTR-12: un punto, no una región ni un lado — lo único que la UI necesita del nodo enfocado.
    _emitirFocoSiSeMovio() {
        const n = this._nodoEnfocado;
        if (!n) return;
        const p = this.graph.graph2ScreenCoords(n.x, n.y, n.z); // ya contempla el offset activo
        // ponytail: se emite cuando el punto se movió más de 1px, que durante una animación de
        // cámara son ~60 eventos/s. Si un consumidor re-renderiza de más, acá va un throttle.
        if (!this._ultimoFoco || Math.abs(p.x - this._ultimoFoco.x) > 1 || Math.abs(p.y - this._ultimoFoco.y) > 1) {
            this._ultimoFoco = p;
            this._emitir('nodeFocus', { nodeId: n.id, screen: p });
        }
    }

    // Debug: tuning en vivo de la simulación de fuerzas (3d-force-graph/d3-force-3d) desde un
    // panel de desarrollo — no es parte del flujo normal de navegación, que sigue siendo sólo
    // setVista. Cada campo es opcional; sólo se toca lo que venga definido.
    configurarFuerzas(cfg = {}) {
        const g = this.graph;
        if (cfg.numDimensions !== undefined) g.numDimensions(cfg.numDimensions);
        if (cfg.dagMode !== undefined) g.dagMode(cfg.dagMode || null);
        if (cfg.dagLevelDistance !== undefined) g.dagLevelDistance(cfg.dagLevelDistance);
        if (cfg.d3AlphaMin !== undefined) g.d3AlphaMin(cfg.d3AlphaMin);
        if (cfg.d3AlphaDecay !== undefined) g.d3AlphaDecay(cfg.d3AlphaDecay);
        if (cfg.d3VelocityDecay !== undefined) g.d3VelocityDecay(cfg.d3VelocityDecay);
        if (cfg.linkDistance !== undefined) GLOBAL_DEFAULT_SETTINGS.linkDistance = cfg.linkDistance;
        if (cfg.linkDistanciaPorGrado !== undefined) GLOBAL_DEFAULT_SETTINGS.linkDistanciaPorGrado = cfg.linkDistanciaPorGrado;
        if (cfg.linkDistance !== undefined || cfg.linkDistanciaPorGrado !== undefined) {
            this._grados = null; // el caché de grados quedó atado a los parámetros viejos
            g.d3Force('link').distance(link => link.distance ?? this._distanciaPorGrado(link));
        }
        if (cfg.chargeStrength !== undefined) g.d3Force('charge').strength(cfg.chargeStrength);
        if (cfg.gravedad !== undefined) g.d3Force('gravedad', fuerzaGravedad(cfg.gravedad));
        g.d3ReheatSimulation();
    }

    // D-53: cómo se dibuja el nodo con config de crecimiento en esta escena. Una instancia por escena: es la del renderer 'Crecimiento'.
    _instCrec() {
        return this._crec ? this.threeObjectManager._objectInstances[this._crec.nodoId] : undefined;
    }

    // Modo 'completo': el nodo del evento ES la estructura y sus raíces son nodos reales pegados al núcleo. El layout no lo logra solo
    // (un link tiene fuerza 1/grado y la repulsión lo estira), así que se anclan: el núcleo en el origen y cada raíz donde la estructura
    // la nace (posRaices * escala). Fijar fx/fy/fz es el mismo mecanismo de transiciones.js (pinear) y sobrevive al reheat.
    // ponytail: 3 nodos anclados en la red de ese evento; el resto (Laboratorios, participantes sin raíz) sigue libre por fuerzas.
    _anclarCrecimiento(nodos, ctx) {
        if (ctx?.modo !== 'completo') return;
        const t0 = performance.now();
        // ponytail: se genera acá, en el hilo principal (~0.2 s a n=5000 en escritorio, medido). Si en celulares pesa, a un Worker.
        const e = estructuraDe(ctx.config, 'grande');
        this._msGenCrec = performance.now() - t0;
        const S = CRECIMIENTO_SETTINGS.escalaCompleta;
        const fijar = (id, x, y, z) => { const n = nodos.find(m => m.id === id); if (n) { n.fx = x; n.fy = y; n.fz = z; } };
        fijar(ctx.nodoId, 0, 0, 0);
        ctx.config.raices.forEach((r, i) => fijar(r.id, e.posRaices[3 * i] * S, e.posRaices[3 * i + 1] * S, e.posRaices[3 * i + 2] * S));
    }

    // Por cuadro: revela la estructura hasta el paso del reloj. La forma no se rehace (prefijo exacto): solo cambia el drawRange.
    _actualizarCrecimiento() {
        const { config } = this._crec;
        this._instCrec()?.actualizar?.(pasosEn(config, tiempoDe(config, this._perillasCrec, this.opciones.ahora?.() ?? Date.now())));
    }

    // Debug (slider del DebugPanel): { fraccion } fija el momento en 0..1 del recorrido de inicio a fin; undefined vuelve al reloj.
    configurarCrecimiento({ fraccion } = {}) {
        this._perillasCrec = { ...this._perillasCrec, fraccion };
    }

    // Debug: multiplicador global de la animación interna de cada forma (shader/time, no la
    // posición del nodo en el layout — eso lo maneja configurarFuerzas). 1 = velocidad curada tal
    // cual; <1 la frena. Estático en ThreeObject, no hay que recorrer los objetos ya creados.
    configurarAnimacion({ velocidad } = {}) {
        if (velocidad !== undefined) ThreeObject.multiplicadorVelocidad = velocidad;
    }

    on(evento, handler) {
        (this._handlers[evento] ??= new Set()).add(handler);
        return () => this._handlers[evento]?.delete(handler);
    }

    _emitir(evento, payload) {
        this._handlers[evento]?.forEach(h => h(payload));
    }

    /** Filtro de líneas del home (`?vinculos=`): muestra u oculta sin tocar nodos, layout ni cámara. */
    setVinculos(tipos) {
        this._vinculos = tipos;
        this._marcarVinculos();
    }

    _marcarVinculos() {
        for (const l of marcarVinculos(this.graph.graphData().links, this._vinculos)) {
            if (l._threeObj?.mesh) l._threeObj.mesh.visible = !l.oculto;
        }
    }

    // nodoEnfocado: undefined no toca el foco, null desenfoca, un id enfoca.
    // NO es reentrante: el puente serializa las llamadas (UI-10).
    // `raiz`: id de la red (la raíz de la Vista), de la URL. Solo la usa D-53 para saber si la escena es la red del evento que crece.
    async setVista(subgrafo, { transicion: pedida = 'reemplazo', areaSegura, nodoEnfocado, raiz } = {}) {
        this._subgrafo = subgrafo;
        const ctx = contextoCrecimiento(subgrafo, raiz, {
            escalaRaices: this.opciones.escalaRaices ?? CRECIMIENTO_SETTINGS.escalaRaices,
            radioEncuadre: CRECIMIENTO_SETTINGS.escalaCompleta * CRECIMIENTO_SETTINGS.radioNormalizado * 1.1, // la estructura + aire
        });
        // Entrar al modo completo (o salir de él) cambia el renderer del evento y la forma de sus dos raíces: eso solo lo hace una escena
        // nueva. Las instancias que 'filtrado' y 'aditivo' conservan no se pueden convertir. ponytail: se pide 'reemplazo'; si hiciera
        // falta animarlo como filtrado, hay que recrear solo esos tres nodos.
        const transicion = (this._modoCrec === 'completo') !== (ctx?.modo === 'completo') ? 'reemplazo' : pedida;
        this._modoCrec = ctx?.modo ?? null;
        // forceCenter mueve TODOS los nodos por la media de las posiciones: con tres anclados cerca del origen arrastra al resto hacia ahí
        // (medido: Laboratorios colapsaba sobre el núcleo). Con la gravedad (tirón al origen) ya hay centrado, así que en esta red se saca.
        this.graph.d3Force('center', this._modoCrec === 'completo' ? null : this._fuerzaCentro);
        this._crec = ctx ? { nodoId: ctx.nodoId, config: ctx.config } : null;
        this._areaSegura = areaSegura ?? this._areaSegura;

        // MOTR-09/12: el encuadre corre después de la transición, nunca en paralelo — la
        // promesa de setVista resuelve recién cuando la cámara llegó. `nodoEnfocado` es un id;
        // si no está en el Subgrafo recién aplicado, no enfoca y no emite — sin throw.
        const enfocar = async () => {
            const nodo = await this._nodoConCoordenadas(nodoEnfocado);
            const area = this.opciones.getAreaSegura?.() ?? this._areaSegura;
            if (nodo && area) {
                // _nodoEnfocado se marca ANTES del await: _tick ya aplica applySafeArea durante
                // el tween (no sólo al final), si no el frustum saltaría recién al terminar la
                // animación en vez de acompañarla.
                this._nodoEnfocado = nodo;
                await this.cameraController.enfocarNodo(nodo, this.graph.graphData().nodes, area);
                this._ultimoFoco = null; // fuerza la emisión de nodeFocus en el próximo frame
                this._emitirFocoSiSeMovio();
            }
        };
        let yaEnfocado = false;

        switch (transicion) {
            case 'filtrado': {
                // Conserva instancias/posiciones de lo que sigue en la Vista, desvanece y
                // libera lo que sale. La transición sale sólo de `transicion`: no se mira
                // el Subgrafo (raíz, profundidad) para decidir la rama (MOTR-06).
                const actuales = this.graph.graphData().nodes;
                const datos = adaptarSubgrafo(subgrafo, undefined, ctx);
                this._anclarCrecimiento(datos.nodes, ctx);
                const { quedan, salen, entran } = clasificarCambio(actuales, datos.nodes);
                pinear(quedan); // sobreviven al reheat de graphData()
                this._idsEntrando = new Set(entran.map(n => n.id));
                await desvanecerYQuitar(this.threeObjectManager, salen.map(n => n.id), ANIMATION_SETTINGS.NODE_FADE_DURATION);
                this.graph.graphData({ nodes: fusionar(quedan, entran), links: datos.links });
                this._marcarVinculos();
                await this._liberarTrasDigest(datos.nodes.map(n => n.id)); // MOTR-07
                // ponytail: los nodos filtrados quedan pineados (no se llama soltarPin); si una
                // Vista futura los necesita libres para volver a responder a fuerzas, ahí se
                // llama `soltarPin` en `onEngineStop`.
                this._emitir('vistaLista', { transicion, nodos: datos.nodes, entran, salen });
                break;
            }
            case 'aditivo': {
                // Suma nodos nuevos sin tocar lo existente: nada sale de escena, no hay dispose.
                const actuales = this.graph.graphData().nodes;
                const datos = adaptarSubgrafo(subgrafo, undefined, ctx);
                this._anclarCrecimiento(datos.nodes, ctx);
                const { entran } = clasificarCambio(actuales, datos.nodes);
                pinear(actuales); // el esqueleto existente no se mueve
                // ponytail: siembra junto al primer vecino presente; sin vecino cae al origen como antes
                // y, si la física lo sigue moviendo, el encuadre no lo sigue.
                sembrarJuntoAVecinos(entran, datos.links, new Map(actuales.map(n => [n.id, n])), GLOBAL_DEFAULT_SETTINGS.linkDistance * 0.3);
                this._idsEntrando = new Set(entran.map(n => n.id));
                const linksPorId = new Map();
                for (const l of this.graph.graphData().links) linksPorId.set(l.id, l);
                for (const l of datos.links) linksPorId.set(l.id, l);
                this.graph.graphData({ nodes: [...actuales, ...entran], links: [...linksPorId.values()] });
                this._marcarVinculos();
                // Sin animación de entrada propia en esta fase: la promesa resuelve apenas
                // graphData() termina de aplicarse — no hay fundido para 'aditivo' (CONTEXT.md).
                // Mientras crecen desde 0 la física los acomoda (los presentes están pineados): el
                // encuadre llega después, sobre la posición casi final.
                if (entran.length) await new Promise(r => setTimeout(r, ANIMATION_SETTINGS.NODE_FADE_DURATION));
                this._emitir('vistaLista', { transicion, nodos: datos.nodes, entran, salen: [] });
                break;
            }
            case 'reemplazo':
            default: {
                // Primera carga: no hay red que ocultar, el fundido de salida sólo agrega negro.
                if (this.graph.graphData().nodes.length) await this.animationManager.fadeOutCanvasToBlack(this._nodoEnfocado ?? null, ANIMATION_SETTINGS.FADE_DURATION);
                const datos = adaptarSubgrafo(subgrafo, undefined, ctx);
                this._anclarCrecimiento(datos.nodes, ctx);
                performance.mark('sinapsis:graphData:inicio'); // PERF-01: dónde se va el tiempo de carga
                this.graph.graphData(datos);
                this._marcarVinculos();
                performance.mark('sinapsis:graphData:fin');
                // El objeto del enfocado ya no existe en la escena. Sin foco nuevo se suelta y el
                // área segura vuelve a 0 acá, bajo el negro: si no, la red interna aparece corrida
                // hacia el área libre y se desliza al centro cuando el foco se suelta después.
                if (!nodoEnfocado) { this._nodoEnfocado = null; this._ultimoFoco = null; this._mezclaArea = 0; }
                // Con foco destino la llegada es la entrada al revés (D-18): la cámara arranca dentro de
                // esa neurona, bajo el negro, y el propio foco la saca mientras el negro se retira.
                yaEnfocado = await this.animationManager.fadeInCanvasFromBlack(ANIMATION_SETTINGS.FADE_DURATION, nodoEnfocado ? { focoId: nodoEnfocado, enfocar } : undefined);
                await this._liberarTrasDigest(datos.nodes.map(n => n.id)); // MOTR-07
                this._emitir('vistaLista', { transicion, nodos: datos.nodes.length });
                // La promesa resuelve recién acá, después del último await: eso es MOTR-09.
                // `cameraPosition()` no expone `onComplete` (verificado contra el source
                // instalado, ver 03-RESEARCH.md); el `setTimeout(ms)` que usan
                // fadeOutCanvasToBlack/fadeInCanvasFromBlack por debajo es exacto, no una
                // aproximación — el tween de @tweenjs/tween.js termina justo en `ms`.
                break;
            }
        }

        if (nodoEnfocado) {
            if (!yaEnfocado) await enfocar();
        } else if (nodoEnfocado === null) {
            const habia = this._nodoEnfocado;
            this._nodoEnfocado = null;
            this._ultimoFoco = null;
            // En 'reemplazo' el fundido ya reencuadra; en las demás se anima y se espera a mano
            // porque backToBasicsView no devuelve promesa (MOTR-09).
            if (habia && transicion !== 'reemplazo') {
                this.cameraController.backToBasicsView();
                await new Promise(r => setTimeout(r, ANIMATION_SETTINGS.CAMERA_TRANSITION_DURATION));
            }
        }
    }

    // graphData() se procesa diferido: un nodo recién entrado no tiene x/y/z hasta entonces, y
    // enfocarlo dejaría la cámara en NaN (pantalla negra, G-04). Espera a que sean finitas.
    // ponytail: sondeo cada 50 ms con tope de 2 s; si no llegan no se enfoca (sin throw, como un id ausente).
    async _nodoConCoordenadas(id) {
        for (let i = 0; i <= 40; i++) {
            const n = this.graph.graphData().nodes.find(x => x.id === id);
            if (!n) return undefined;
            if ([n.x, n.y, n.z].every(Number.isFinite)) return n;
            await new Promise(r => setTimeout(r, 50));
        }
        console.warn('SinapsisEngine: el nodo', id, 'no tiene coordenadas finitas; no se enfoca');
        return undefined;
    }

    destruir() {
        // Ciclo de vida, no superficie pública — existe porque el puente desmonta y no puede
        // dejar el rAF ni el listener de resize corriendo huérfanos.
        cancelAnimationFrame(this._raf);
        window.removeEventListener('resize', this._onResize);
        this.animationManager.clearState();
        this.previsualizar(null);
        this.threeObjectManager.disposeAll();
        this.background?.destruir();
        this.graph._destructor?.();
        this._handlers = {};
    }
}

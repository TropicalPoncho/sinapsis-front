---
phase: quick-261204-t5k
plan: 01
subsystem: vista / red (traversal, home, escena de entrada)
tags: [vista, areas-internas, D-24, home, resolverVista]
requires: [D-24, D-25, D-45, db8e3de]
provides: [duenasDe, Vista.areasInternas, vinculosEntreAgrupaciones todas con todas, vistaDe sin raiz en entidades con areas]
affects: [home, red de Tropical, redes con ?prof=2, red de obra y evento]
key-files:
  created:
    - .planning/quick/261204-t5k-areas-internas-de-tropical-fuera-de-la-h/herramientas/medir.mts
    - .planning/quick/261204-t5k-areas-internas-de-tropical-fuera-de-la-h/herramientas/capturar.mjs
  modified:
    - src/types/vista.ts
    - src/lib/vista/resolverVista.ts
    - src/lib/red/url.ts
    - src/lib/red/home.ts
    - src/lib/vista/resolverVista.test.ts
    - src/lib/red/url.test.ts
    - src/lib/red/home.test.ts
    - src/lib/red/neuronas.test.ts
    - .planning/phases/04-ui-navigation/04-CONTEXT.md
    - .planning/phases/04-ui-navigation/04-UI-SPEC.md
    - .planning/phases/04.1-expandir-nodo-y-secciones-derivadas/04.1-NEURONAS.md
    - .planning/PROJECT.md
decisions:
  - "Area = AGRUPACION destino de un COMPONE desde una ENTIDAD (duenasDe); Vista.areasInternas; vistaDe lo prende en toda Vista"
  - "Entrar a una entidad con areas no dibuja la raiz (incluirRaiz e.raiz ?? false)"
  - "Las areas se unen todas con todas, sin condicion; se borra la derivacion por miembros"
  - "La red de obra y evento pasa del filtro por tipo (db8e3de) a la regla por estructura"
status: complete
metrics:
  completed: 2026-12-05
actuals:
  tokens: 23000
  tasks: 3
  commits: 7
plan_head_before: 878d8d9cb12e70cbd1004e6399a854910c9238b1
plan_head_after: 0d53c6719338e2c541567b3ba598a7653033c9b0
---

# Phase quick-261204-t5k Plan 01: areas internas de Tropical Summary

**Las 5 areas de Tropical dejan de verse en el home y en toda red ajena (por estructura, sin ids ni nombres), y la red de Tropical pasa a ser sus 5 areas, sin la raiz dibujada y unidas todas con todas por 10 vinculos virtuales.**

`plan_head_after` es el HEAD antes del commit de este SUMMARY (que es el septimo commit del plan).

## Decisiones que afectan el futuro

1. **"Area" se define por estructura: una AGRUPACION destino de un COMPONE que sale de una ENTIDAD.** Un solo predicado, `duenasDe(ady, id)`
   (`src/lib/vista/resolverVista.ts`), lo usan el home (`esDelHome`, `src/lib/red/home.ts`) y todas las Vistas, a traves de un campo opcional nuevo del
   contrato, `Vista.areasInternas` (`src/types/vista.ts`). `vistaDe` lo prende en toda Vista (`src/lib/red/url.ts`). Con el campo prendido un area
   entra a una Vista solo si la raiz es una de sus duenas o el area misma; se aplica en el filtro final de visibles (el area sale de `nodos` pero sigue
   en `alcanzados`, asi que sigue puenteando) y en la Vista global no entra ninguna.
   - **Por que:** el dueño pidio una regla por dato, no por id ni nombre; el contrato de la Vista es la configuracion (Core Value).
   - **Alternativas descartadas:** (a) `subtipo === 'area'` (vocabulario abierto); (b) sacar toda AGRUPACION por tipo, como hacia la red de una obra
     (db8e3de): esconde tambien las series sueltas y deja a Tropical con `?prof=2` sin sus areas; (c) filtrar despues, en `subgrafoDe`: el tope ya
     estaria contado con las areas adentro y la regla no viajaria con el traversal al servidor (VIST-07); (d) regla fija en `resolverVista`, sin campo:
     rompe VIST-01 y no se puede apagar.
   - **Riesgo:** toda AGRUPACION que una ENTIDAD COMPONE pasa a ser interna (area, serie, podcast o ciclo; el dueño lo confirmo). Con el panel de la 4.2,
     quien cargue un COMPONE de una persona a una serie la saca del home y de las redes ajenas. Hoy coincide con `subtipo 'area'`: las 5 AGRUPACION.
     "Interna" no es privada: sigue en `/api/topologia` y se abre por URL directa. Un solo nivel: un area dentro de un area no hereda la duena
     (`ponytail:` en `duenasDe`).
2. **Al entrar a una entidad con areas la Vista no dibuja la raiz** (`incluirRaiz: e.raiz ?? false`; `?raiz=1` la vuelve a mostrar). Mismo mecanismo
   que entrar a un area. Verificado que nada de la UI la necesitaba: el titulo sale de `ady` (`redNodo`/`entidadId` en Overlay), `entrado` encuadra la
   red entera sin foco, `subgrafoDe` ya excluye la raiz del foco y el adaptador descarta los COMPONE hacia una raiz ausente. Overlay, Shell y
   CanvasSinapsis no se tocaron.
   - **Alternativas descartadas:** esconderla en el motor (el motor no decide la Vista) y dibujarla invisible (un draw call y un blanco de raycast sin uso).
   - **Riesgo:** un nodo sumado (D-23) cuyo unico vinculo es con la raiz queda suelto en la red de Tropical: medido, 0 de los 18 de su ficha (`neuronas.test.ts`).
     Con `?puentes=0` (depuracion) las 5 areas quedan sueltas.
3. **Las areas quedan unidas todas con todas, sin condicion** (`entre:x|y`, `virtual: true`, `COLABORO_EN`, sin `rol`); un vinculo real dibujado entre dos areas
   (un PRECEDE) sigue reemplazando al virtual. Reemplaza la derivacion por miembros de D-24, que se borro con su rol "Comparten..." / "Vinculadas por...".
   - **Alternativas descartadas:** un anillo (el dueño eligio todas con todas); dejar la derivacion solo como rol; derivar y completar despues.
   - **Riesgo:** N(N-1)/2 lineas: 10 con 5 areas, 780 con el tope de 40 (PERF-01). Salida (`ponytail:` en `vinculosEntreAgrupaciones`): un anillo o volver a derivar
     por miembros si una entidad pasa de unas 12 areas.
4. **La red de una obra o un evento pasa de "ninguna AGRUPACION" (filtro por tipo, db8e3de) a la regla por estructura.** Hoy el resultado es el mismo;
   una serie sin entidad duena volveria a verse desde su obra. Se borro la constante de tipos y su `ponytail:`.

Respuestas del dueño aplicadas: areas "todas con todas"; series, podcasts y ciclos compuestos por una entidad tambien internos; `?prof=2` conserva raiz y areas;
no se bloquean las URLs viejas (`/entidad/obras?red=_`); el ADR de D-24 en Notion queda diferido (la enmienda esta en `04-CONTEXT.md`).

## Antes y despues (CSV: 195 nodos y 347 vinculos, semilla `auditoria`)

La base local no estaba levantada (ver Desvios): las mediciones son sobre los CSV. Coinciden exactamente con las del planner.

| Escena | Antes | Despues |
|--------|-------|---------|
| Home | 32 (ENTIDAD 27, AGRUPACION 5) | 27 (ENTIDAD 27), 36 dibujables |
| Tropical | 6 (ENTIDAD 1, AGRUPACION 5), 5 dibujables, 0 virtuales, 10 pares sin unir | 5 (AGRUPACION 5), sin raiz, 10 virtuales dibujables, 0 pares sin unir |
| Tropical `?raiz=1` | 6, 5 dibujables | 6, 15 dibujables |
| Tropical `?prof=2` | 40 (ENTIDAD 35, AGRUPACION 5) | igual, con las 5 areas |
| Rama Cerratto | 17 (1 ENTIDAD, 15 EVENTO, 1 OBRA) | igual |
| Rama `?prof=2` | 40 (ENTIDAD 38, AGRUPACION 2); sin tope 153 | 40 (ENTIDAD 40); sin tope 148 |
| Redes con un area ajena | 154 (todas con `?prof=2`) | 0 |
| SOMA / Alterego | 18 / 7 | igual |

Sin `?prof` solo cambia la red de Tropical (`cambian` en `medicion/despues-csv.json` lista solo `tropical-poncho` entre las redes sin `?prof`; 155 claves en total, el resto `?prof=2`).
Medicion: `medicion/antes-csv.json`, `tracer-csv.json`, `despues-csv.json`.

## Capturas (`capturas/antes/`, `capturas/despues/`; desktop 1280x800 y mobile 390x844)

- Antes: `home`, `tropical`, `obras-en-tropical` (las tres, en los dos viewports).
- Despues: `home`, `tropical`, `obras-en-tropical`, `obras`, `rama` (en los dos viewports). `capturas/verificacion.jsonl`: 0 fallas.
- Chequeos del navegador (cumplidos): home sin AGRUPACION; Tropical con solo AGRUPACION, 10 virtuales entre nodos de la escena, titulo "Tropical Poncho" visible en escritorio y mobile;
  Obras previsualizada en la red de Tropical queda activa en el menu y el titulo de escritorio dice Tropical Poncho; Obras por dentro no tiene a Obras ni a Tropical Poncho,
  titulo Tropical Poncho en escritorio y Obras en mobile, Obras activa; Rama con 1 ENTIDAD y el resto EVENTO u OBRA (17 nodos); 0 `pageerror`; contexto WebGL no perdido.

## Auditoria ponytail del diff (`git diff main...HEAD -- src`)

Ningun hallazgo cambio `src` (no hay commit `refactor`).
- (a) `areasInternas` siempre en true en `vistaDe`: se mantiene. Es el contrato (VIST-01) y la alternativa (c) de D-24; con el campo, apagarlo para una Vista guardada
  futura es una linea. No se propone la regla fija. Lo decide el dueño si quiere discutirlo.
- (b) `duenasDe` vs `agrupadoresDe` y `padreDe(..., 'ENTIDAD')`: se mantienen las tres. Leen la misma relacion pero en sentidos distintos (`entra` hacia el area, `sale` desde la
  entidad) y con otro resultado (todas las duenas / lista ordenada con color / una por nombre); unificarlas no acorta el diff.
- (c) el `rol` que se saco de los virtuales: bien sacado; ninguna capa lo leia (el adaptador lo pasa y ningun objeto 3D lo usa).
- (d) el censo de `neuronas.test.ts` frente a casos sueltos: se queda, es la guarda contra caminos de fuga nuevos (oraculo independiente de `duenasDe`).
- (e) las herramientas viven en `.planning/quick/.../herramientas`, no en `src`; son descartables.
- Extra: `nodosDeLaRed` (`src/lib/red/menus.ts`) todavia filtra "area" por `subtipo === 'area'`, una segunda definicion por vocabulario. Solo afecta la lista lateral
  de un area que tuviera otra AGRUPACION adentro; no se toco (cambiaria el lateral y no estaba pedido). Si el dueño quiere una unica definicion de area en toda la app, es una linea con `duenasDe`.

## Desvios del plan

1. **[Rule 3 - bloqueo] Sin base local.** El daemon de Docker estaba detenido y la regla dura prohibe tocar la base local `sinapsis` y Neon; no se leyo ningun `.env*`.
   `next build` y `next start -p 3002` corrieron sin `DATABASE_URL` y la capturadora sirve la topologia de los CSV (`medir.mts csv --volcar`, interceptando `/api/topologia` con
   Playwright: variable `TOPOLOGIA`). Consecuencias: el control de base (195 nodos y Ryzomatica con `crecimiento`) no aplica; no existen `antes-base.json`, `tracer-base.json` ni
   `despues-base.json`; `/api/nodo/*` da 503 (no se verifico la Ficha). La topologia servida es la de los CSV, no la de la base: los numeros de la base local (que el plan esperaba iguales
   o con diferencias de datos) quedan sin medir. `medir.mts` ya acepta una URL (un unico GET) para correrlo cuando la base este.
2. **`3002` queda con el build final pero sin base**: abrirlo en un navegador normal muestra error de topologia (503). Para mirar el resultado hace falta levantar la base local y reiniciar el servidor con su `DATABASE_URL`.
3. **[Rule 1 - consecuencia no prevista] Columna "antes de D-45" de `neuronas.test.ts`:** baja en 1 en 12 entidades sin areas cuya Vista general alcanzaba Obras (Keuken Aonikenk 15, Espacio Ave Fenix 29, Rayo 39,
   Club Weyba 8, In Session 15, Kirtan Rock 14, Cultura Del Sur 22, Luca Zisa 15, Juan Balladobres 18, Melodrumma 13, Julieta Agriano 15, Aggromance 22) y en 5 en Laura Trotta (37 a 32, la caida maxima que el planner ya
   conocia). Es la misma Vista sin las areas; las escenas "ahora" y los numeros de obras y eventos no cambian. Cada fila lleva su comentario.
4. **Imagenes de "antes" sin miniatura de Image:** el volcado de topologia de las capturas "antes" no traia `thumb`, asi que `Nosotrxs` (shape Image) no se veia; se corrigio antes de las capturas "despues" (que si lo traen). La estructura y los conteos de "antes" no se afectan; no se regeneraron porque exigiria el codigo viejo.
5. `medir.mts` calcula `fugas` desde el principio (da el 154 de "antes") y `capturar.mjs` trae las 5 escenas desde la Tarea 1; los chequeos H1, F1 y F2 se sumaron en la Tarea 2 como indica el plan. El filtro `tropical` de `capturar.mjs` tambien captura `obras-en-tropical`.
6. Rama `feat/areas-internas`, pedida por el caller: no esta en el espacio `agent-*` del chequeo de commit para worktrees; se uso igual (no es una rama protegida). La carpeta QD con el PLAN se copio y se commiteo en esta rama.
7. `STATE.md`, `ROADMAP.md` y `REQUIREMENTS.md` no se tocaron: difieren entre ramas (el plan lo avisa) y los actualiza el orquestador.

## Sin verificar

- Todo lo que dependa de la base local o de Neon (numeros sobre datos reales, `crecimiento` de Ryzomatica, Ficha, `/api/nodo/*`).
- Capturas en Chromium headless con GPU de la maquina de desarrollo; no hay GPU de gama media ni dispositivo real (PERF-01 sin re-medir: 10 lineas punteadas nuevas, 0 nodos nuevos).
- Navegacion interactiva (clicks en el menu, Entrar, VOLVER, Atras) y el comportamiento del historial con un link viejo `/entidad/obras?red=_`: la verificacion fue de escena y titulo por URL directa, no de los gestos.
- La estetica de los virtuales todas con todas y la ubicacion de la camara (el dueño la mira en `capturas/despues/*tropical*.png`).

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: sin endpoints, auth ni esquema nuevos. Mitigaciones del plan: T-t5k-02 (virtuales calculados en cada resolucion, nunca persistidos, los tests los afirman `virtual: true`), T-t5k-03 (sin `.env*`, sin Neon, sin base local), T-t5k-SC (sin instalaciones, Playwright de gstack).

## Preguntas abiertas para el dueño (con la respuesta que ya diste)

1. Serie, podcast o ciclo que una entidad COMPONE tambien es interno: **si** (regla por estructura). Si algun dia no, la regla pasa a "COMPONE desde una ENTIDAD y `subtipo 'area'`".
2. `?prof=2` en Tropical conserva la raiz y sus areas: **si**.
3. Un link viejo de un area enfocada fuera de su red (por ejemplo `/entidad/obras?red=_`) la suma como foco (D-22): **no se bloquea**.
4. ADR de la enmienda de D-24 en Notion: **diferido**. Texto listo abajo; se publica con `gestion-notion-rama` cuando lo pidas.
5. Nueva: ¿unificar `nodosDeLaRed` (lista lateral, `subtipo === 'area'`) con `duenasDe`? Ver auditoria.
6. Nueva: ¿se mide contra la base local cuando este levantada (`medir.mts <URL> --chequear --contra medicion/antes-csv.json`) y se reinicia `3002` con ella?

## ADR (texto listo para Notion; no publicado)

**ADR: D-24 enmendada, las areas son internas de su entidad (2026-12-04, quick 261204-t5k).**
- **Contexto:** el dueño, en el UAT de cierre del 2026-11-26 (confirmado el 2026-12-04): "Las areas 'tecnologia' 'obras' son internas de tp, no tienen que verse en la red general. Y dentro de tropical quiero ver todas conectadas entre si, y sin que se vea el nodo raiz de tropical."
- **Decision:** (1) area = AGRUPACION destino de un COMPONE desde una ENTIDAD (`duenasDe`); campo opcional `Vista.areasInternas`, prendido por `vistaDe` en toda Vista: un area entra solo si la raiz es su duena o ella misma. (2) la Vista de una entidad con areas no dibuja la raiz (`incluirRaiz: e.raiz ?? false`). (3) las areas se unen todas con todas por vinculos virtuales, sin condicion; reemplaza la derivacion por miembros. (4) la red de una obra o un evento usa la regla por estructura y no el filtro por tipo.
- **Alternativas descartadas:** `subtipo 'area'`; sacar toda AGRUPACION por tipo; filtrar en `subgrafoDe`; regla fija sin campo; esconder o dibujar invisible la raiz en el motor; un anillo; derivar y completar.
- **Consecuencias / riesgos:** toda AGRUPACION compuesta por una ENTIDAD es interna (series, podcasts, ciclos); "interna" no es privada (sigue en `/api/topologia` y en la URL directa); N(N-1)/2 lineas (780 con 40 areas; salida: anillo si pasa de ~12); un sumado cuyo unico vinculo es con la raiz queda suelto; un solo nivel de duena.
- **Estado:** aceptada por el dueño. Mediciones sobre los CSV (195/347): home 32 a 27, Tropical 6 a 5, Rama con `?prof=2` 38+2 a 40 ENTIDAD, redes con un area ajena 154 a 0.

## Self-Check: PASSED

- Archivos: `medir.mts`, `capturar.mjs`, `medicion/{antes,tracer,despues}-csv.json`, `capturas/antes` (6 png), `capturas/despues` (10 png) y los 4 documentos editados: presentes.
- Commits: d9f38b0, d08b1e3, 808b2b0, 26a60a5, 1956758, 0d53c67: presentes (`git log 878d8d9..HEAD`).
- Gates: `npm test` 295/295, `npx tsc --noEmit` limpio, `npm run lint` sin errores (solo los warnings previos), `npx next build` limpio, `capturar.mjs` sin filtro: 0 fallas; `medir.mts csv --chequear --contra antes-csv.json`: 0 fallas.
- Cero archivos de la 4.2 en el diff (`src/app/panel`, `src/lib/auth.ts`, `src/lib/cuentas`, `db/`, `src/lib/db.ts`); Overlay, Shell y CanvasSinapsis sin cambios.

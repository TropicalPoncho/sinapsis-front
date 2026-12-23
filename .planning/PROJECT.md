# Sinápsis

## What This Is

Red social para creadxrs y obra colectiva, visualizada como una red neuronal 3D navegable.
Cada creadxr, obra, agrupación y evento es un **nodo**; cada colaboración es un
**vínculo**. Está pensada para creadxrs, productoras, centros culturales y curadores que
quieren mostrar su trabajo y hacer visible con quién lo hicieron.

El descubrimiento es el producto: se explora siguiendo vínculos, no scrolleando un feed.

## Core Value

Que la red se pueda mirar desde cualquier punto de vista sin cambiar el modelo de datos.
La misma red tiene que poder mostrarse centrada en una entidad, en una obra, en un espacio
o de forma global — y eso es configuración de una **Vista**, nunca un campo del nodo.

## Requirements

### Validated

Capacidades ya probadas en producción en `collectiveConscience` (tropicalponcho.art).
Se migran, no se reinventan.

- ✓ Renderizado 3D de nodos con shaders GLSL propios por tipo de objeto — existente
- ✓ Registry de tipos de objeto 3D con auto-registro por convención (`ThreeObjectManager`) — existente
- ✓ Layout de fuerzas, picking y hover sobre el grafo (`3d-force-graph`) — existente
- ✓ Control de cámara: aim a nodo, vuelta a vista general, resize (`CameraController`) — existente
- ✓ Transiciones de red con fundido a negro y zoom (`AnimationManager`) — existente
- ✓ Liberación de geometrías/materiales/texturas al recambiar la red — existente

### Active

Milestone 1 — motor, Vistas y la web de Tropical Poncho como primer consumidor.

- [ ] Schema Postgres `nodos` / `vinculos` según el modelo de la ERS, sin `dimensionId`
- [ ] Migraciones SQL versionadas como única autoridad sobre el schema
- [ ] Migración de la data actual de Mongo (`config/dumps/`) al modelo nuevo
- [ ] Endpoint de Vista: dado raíz + profundidad + filtros, devuelve el subgrafo
- [ ] `incluirRaiz` como parámetro de Vista, no como caso especial del código
- [ ] `SinapsisEngine`: motor 3D vanilla con `setVista(vista, {transicion})` y `on()`
- [ ] Tres transiciones: `reemplazo`, `filtrado`, `aditivo`
- [ ] La Vista vive en la URL — el botón atrás del browser es el stack de navegación
- [ ] UI Next: home global, página de nodo ENTIDAD, página de nodo OBRA
- [ ] Menú lateral renderizado desde la misma data que el grafo
- [ ] tropicalponcho.art funcionando como página de perfil de la ENTIDAD Tropical Poncho

### Out of Scope

**Diferido a milestone 2** (decisión de alcance, no de valor):

- ~~Autenticación OAuth y registro por invitación~~ → **adelantado a la Fase 4.2** (D-54, D-57): Google y link por email, registro solo por invitación
- Carga de obras por creadxrs: **la carga y la edición desde la web (con permisos) pasaron a la Fase 4.2** (D-55, D-58). Siguen diferidos: subida de material audiovisual (R2) y moderación
- ~~Flujo de aceptación/rechazo de vínculos (`estado: PENDIENTE`)~~ → **Fase 4.2** (D-56), como tabla privada `solicitudes_vinculo`, no como `estado` en `vinculos`
- ~~Invitación por email a colaboradorxs no registradxs~~ → **Fase 4.2** (D-57), como link `/invitacion/<token>` que se manda por cualquier canal
- Búsqueda por nombre y filtros por disciplina/geografía
- Agrupaciones (series, áreas, podcasts, ciclos) como pantalla curatorial navegable

**Descartado con razón** (no volver a proponerlo sin dato nuevo):

- Neo4j o cualquier base de grafos — la exploración por frontera es una secuencia de saltos
  de profundidad 1, que es un join indexado; el traversal profundo no está en el roadmap.
  Dos bases significan escrituras sin transacción compartida y drift garantizado.
- `react-three-fiber` o cualquier wrapper React sobre THREE — ya se intentó en la rama
  `task/Refactor-en-React` de este repo y falló. El motor es imperativo por diseño.
- Monorepo o paquete npm para el motor — un solo consumidor, no hay nada que compartir
- `CUSTOM` en el enum de tipo de vínculo — un tipo libre no se puede traversar ni filtrar;
  el escape hatch es el campo `rol`, que es texto libre
- Segunda base de datos para la "data profunda" del nodo — es una columna `jsonb`
- Instancing y LOD — se difiere hasta medir el techo real de render, no antes
- Modo AR (`aframe` / `ar.js`) — es del prototipo viejo, no está en la ERS

## Context

**De dónde viene esto.** Existe `collectiveConscience`, el sitio institucional de la productora
Tropical Poncho, en producción. Es un prototipo Express + Mongo + jQuery + Materialize con un
motor 3D propio que funciona bien. Ese motor es lo único que se rescata; el resto es de otro
producto y se queda donde está — el sitio sigue vivo y no se toca.

**Este repo.** `sinapsis-front` ya existía (feb–may 2025): Next 15 + React 19 + TS + Tailwind,
con `threeObjects/` ya copiado. Contiene además un intento fallido de integrar el motor vía
`react-force-graph-3d`, en la rama `task/Refactor-en-React` con cambios sin commitear. Ese
intento se descarta pero la rama queda intacta. La copia de `threeObjects/` de este repo está
desactualizada respecto a la de `collectiveConscience` (le faltan `crossedLines`, `linkThreeObject`,
`threeGlobal`, `background`): la fuente de verdad es la de `collectiveConscience`.

**La deuda técnica central.** El prototipo usa `dimensionId` como campo persistente del nodo para
decidir en qué nivel se muestra. Eso rompe apenas el mismo nodo tiene que aparecer en niveles
distintos según desde dónde se lo mire. En el código vive en `dataLoader.insertNetworkByDimension`,
`mundo.dimension`, `mundo.goIntoNeuron` y `state.level` de `index.js`. No es un refactor: se
reemplaza por el traversal de la Vista.

**El dolor concreto que hay que resolver.** Entrar a una sub-red (tocar OBRAS y ver las obras de
Tropical) hoy es un solo camino hardcodeado: fundido a negro + reemplazo total + menú lateral.
El tipo de carga viaja como atributo HTML de un botón (`loadType`) hasta `loadNext()`, y el
"volver" tiene un solo slot de snapshot, o sea que solo se puede retroceder un nivel. Se necesita
poder elegir entre mostrar la sub-red reemplazando, filtrando en el lugar o sumando nodos — y
que eso sea independiente de qué nodos se traen.

**Documentación de producto.** La ERS completa, el modelo de grafo y los ADRs de data model viven
en Notion y son la fuente de verdad funcional:
- ERS: https://app.notion.com/p/3533d6cb9a588140a0f1f6c029ac160e
- Modelo de grafo y visualización: https://app.notion.com/p/3543d6cb9a588182998ad5462e20f491
- Architecture Decisions — Data Model: https://app.notion.com/p/3553d6cb9a5881249f41f248261752aa

## Constraints

- **Tech stack**: Next 15 + React 19 + TypeScript + Tailwind — ya está en el repo, no se reabre
- **Tech stack**: Postgres único como fuente de verdad, con el schema gobernado por migraciones SQL de este repo. Ninguna herramienta externa autora el DDL
- **Arquitectura**: el motor 3D es vanilla y no importa React; React no importa THREE.
  Un único archivo de puente entre ambos
- **Arquitectura**: el canvas 3D es fondo full-screen permanente y nunca se desmonta.
  Vive por encima del router; las rutas son overlays flotantes sobre un espacio 3D continuo.
  Toda acción de la UI va acompañada de una animación 3D — no son sistemas independientes
- **Performance**: la red 3D tiene que ir fluida en dispositivos de gama media (RNF-03 de la ERS).
  El techo real es la GPU, no la base: hoy cada nodo es un draw call
- **Datos**: los parámetros visuales del nodo son escalares en la base, nunca código.
  Si un nodo pudiera traer GLSL propio, instancing queda descartado para siempre
- **Compatibilidad**: `collectiveConscience` sigue en producción y no se modifica

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Repo existente `sinapsis-front`, no uno nuevo | Ya tiene el andamio de Next y `threeObjects/` portado; crear un tercero es trabajo sin ganancia | ✓ Validado en Fase 1 — el repo quedó limpio y compilando |
| `.planning/` versionado en `sinapsis-front` | El modo multi-repo de GSD fuerza planning local sin versionar; mover después es un `git mv` | ✓ Validado en Fase 1 |
| Postgres único, sin Neo4j | **Revisado dos veces — 2026-08-06.** El argumento cambió cuando el traversal se movió al cliente: la base ya no recorre nada, hace dos `SELECT` y listo. O sea que aquello en lo que una base de grafos es buena es justo lo que no ocurre en la base. Y lo que sí ocurre ahí es territorio de Postgres: CHECK constraints y enums (Neo4j no tiene), `metadata jsonb` anidado (las propiedades de Neo4j son planas), full-text y geo de v2 (`tsvector`, `pg_trgm`, PostGIS). Los algoritmos generativos futuros —PageRank, comunidades, caminos— corren sobre el mismo `Map` de adyacencia con `graphology`, no necesitan base. Se reabre solo si: la topología no entra en el cliente **y** resolver Vistas por request es el cuello de botella, o hacen falta caminos ponderados en el request path, o el grafo pasa el millón de aristas. Si algún día entra, entra como réplica de lectura alimentada desde Postgres, nunca como segunda fuente de verdad | — Pending |
| La topología vive en el cliente, no en el servidor | La topología es idéntica para todos; la Vista es de cada uno. A escala v1 el grafo entero son ~225KB de JSON, así que entra en el browser con margen. Explorar queda instantáneo, sin round trip por salto. El cruce donde conviene mover el traversal al servidor es ~20-50k nodos | — Pending |
| `resolverVista` es una función pura sin framework | Corre en el browser hoy y en el servidor el día que la topología no entre en el cliente, sin reescribirse. No es preparar el futuro: es una función sin dependencias que se puede ejecutar en los dos lados | — Pending |
| Postgres nunca traversa | Hace dos scans sin joins para dumpear la topología; el recorrido es un BFS sobre un Map de adyacencia. Por eso ninguna base de grafos aportaba: esa parte no la hace una base, la hace una estructura en memoria | — Pending |
| Tipado de vínculos en tres niveles | `tipoVinculo` estructural (cómo se traversa), `rol` semántico y filtrable ("dj", "cita directa"), `descripcion` narrativa. Los dos primeros viajan en la topología; el tercero se pide al abrir el vínculo | — Pending |
| Cuatro `nodeType`, y el nombre de la cosa en `subtipo` | Mismo patrón de dos niveles que `tipoVinculo` + `rol`: una banda, un dúo, un colectivo y una productora se comportan idéntico en el grafo, lo que cambia es cómo se llaman. La lista de "qué tipo de cosa es" no termina nunca, así que no puede vivir en el schema. Se cae `ESPACIO` (lo distinguía tener lugar físico, y `locationId` ya es columna de todo nodo) y se cae `STUB` (es un estado, y ya está en `is_stub`) | — Pending |
| `subtipo` es tabla, no texto libre ni CHECK | Es un campo filtrable: en texto libre "banda"/"Banda"/"bandas" fragmentan el filtro en silencio. Sumar un subtipo es un INSERT, no una migración | — Pending |
| El Usuario no es un nodo; controla N entidades | El vínculo entre las facetas de una persona no puede ser público por defecto: mucha gente mantiene sus alias deliberadamente separados. La cuenta es privada, las entidades son las caras públicas, y que estén vinculadas entre sí es una decisión por vínculo. No hace falta un tipo `PERSONA`: la persona privada *es* el Usuario | — Pending |
| La pertenencia es una arista, no un campo | Nada en el modelo tiene "pertenece a". Por eso el podcast puede ser de Rama y de Tropical a la vez, sin elegir: dos `PRODUJO` hacia el mismo nodo. En una jerarquía de carpetas habría que elegir | — Pending |
| Los permisos van en tabla propia, no en el vínculo | Los vínculos son contenido público que viaja en el dump; los permisos no pueden serlo. Y no coinciden: contratar a alguien para administrar una productora es un permiso, no una colaboración artística. Misma forma relacional, otro grafo, privado. Esa tabla contesta además "qué entidades son mías" | — Pending |
| Motor 3D vanilla, sin react-three-fiber | El motor es imperativo (uniforms mutables, registry por tipo); r3f obliga a un wrapper por objeto. Ya falló en este repo | ✓ Validado en Fase 1 — `src/engine/` no importa React |
| `tipoVinculo` (enum) + `rol` (texto libre) como ejes separados | El enum define cómo se traversa; el rol es el matiz humano. Autor de pintura, director de arte y dj son todos `COLABORO_EN` con rol distinto | — Pending |
| La Vista es la URL | Reemplaza `dimension`, `state.level` y `previousNetworkSnapshot`; regala historial de N niveles, deep links y vistas compartibles. **Enmienda 2026-10-07 (Fase 4, D-22):** la Vista ancla (red, foco, parámetros) sigue en la URL; los nodos sumados al recorrer son estado efímero de sesión en memoria del Shell (tope 12, se borran al dejar la red) y no viajan en el link. **Enmienda 2026-11-17 (D-51):** el historial desplegable del título es solo presentación de lo que el navegador ya guarda (Navigation API o lista en memoria del Shell por `idx`, tope 20); elegirlo es `history.go`, la URL sigue siendo la única fuente y no se guardan Vistas ni snapshots. | — Pending |
| Transición separada de la consulta | Cualquier Vista alcanzable con cualquier transición; hoy están atadas y por eso entrar a una sub-red obliga al fundido a negro | — Pending |
| `incluirRaiz` como campo de Vista | Ya existe enterrado como `hideRoot`; subirlo a la Vista es lo que habilita "las obras del artista sin el artista" | — Pending |
| Web de Tropical = página de perfil de una ENTIDAD | Si sale sin código especial, prueba que el modelo sirve para cualquier productora o centro cultural | — Pending |
| Instancing diferido hasta medir | El techo de render se estima pero no se midió; optimizar antes de medir es adivinar | — Pending |
| ~~Strapi en `strapi/` del mismo repo~~ → **descartado** | Se implementó en Fase 1 y se revirtió el 2026-08-06. Strapi 5 sincroniza el schema en cada boot sin opt-out confiable (`forceMigration: false` no funciona en Postgres, issue #15027 cerrado "not planned"), impone `document_id`/`published_at`/`locale` a toda tabla que administra, y sus propios docs advierten pérdida de datos contra bases preexistentes. El schema Nodo/Vínculo es el activo central del proyecto: no puede ser autorado por un CMS | ⚠️ Revertido — la decisión original no ponderó el costo sobre el DDL |
| El schema lo gobiernan migraciones SQL del repo | Foreign keys y CHECK reales, sin columnas de bookkeeping ajenas. El dataset de v1 son ~50 nodos curados en planilla, así que un panel de administración no se justifica; y la UI de carga hay que construirla igual para que lxs creadxrs suban sus obras en v2. **Enmienda 2026-11-26 (Fase 4.2):** la UI de carga se adelantó (`/panel`, D-55/D-60); las tablas de Better Auth también entran como DDL copiado a `004_cuentas.sql` (D-54) | — Pending |
| La arquitectura queda Next + Postgres | Sin el CMS, el endpoint de topología es un route handler de Next con dos `SELECT`. Como la topología vive en el cliente, no hay estado en memoria del servidor y funciona incluso serverless | — Pending |
| Canvas persistente bajo el router, páginas como overlays | El canvas es el corazón del sistema, no un componente de una página. Montarlo por ruta cortaría la continuidad 3D que es el producto. Además elimina la segunda instancia del motor que parecía necesitar la galería | — Pending |
| El puente React↔motor es bidireccional | React le pasa el área segura del viewport de forma continua —el scroll la modifica— y el motor devuelve la posición proyectada del nodo. Reemplaza a `aimAtNode` devolviendo `izq`/`der` | — Pending |
| El panel no cambia de lado; la cámara elige el ángulo | En el prototipo el panel saltaba de lado para que las aristas no cruzaran por detrás del texto. Mover el panel resuelve el problema del lado equivocado: es geometría 3D. Con el panel fijo (izquierda en escritorio, 62%) el layout deja de saltar y el texto se puede alinear a la izquierda, que es lo que se lee bien; la cámara orbita el nodo para mandar las aristas al lado libre | — Pending |
| Un nodo `Image` entra entero; un shader se derrama | La imagen **es** la obra y recortarla la mutila. Un shader recortado contra el borde se ve más grande y más inmersivo — así se ve hoy en el prototipo. La distinción sale del campo `shape`, que es data curada, no de un `switch` por tipo de nodo | — Pending |
| Contrato `Vista` definido antes que las fases 2 y 3 | Las dos corren en paralelo y las dos dependen de esa forma; sin un tipo compartido divergen y hay que remendar en la fase 4 | ✓ Validado en Fase 1 — `src/types/vista.ts`, 12 tipos |
| Expandir despliega hacia abajo en el mismo panel; la raíz no tiene panel (D-50, 2026-11-17) | La capa de ficha cortaba el recorrido (otra pantalla con el nombre repetido) y su negro sólido mostraba un corte al scrollear. Ahora el contenido (bloques, créditos/portfolio) se anima solo con CSS (`grid 0fr→1fr`) bajo los botones, con velo translúcido; con el foco en la raíz de la red el panel repetiría el título fijo, así que no se muestra y un chevron en el título abre la misma expansión. Riesgos: el cajón mobile crece sobre la escena y el puente no relee el rect; OBRA/EVENTO raíz sigue reservando el área segura. Reemplaza D-27/D-34 en lo de la capa | — Pending (UAT del dueño) |
| Historial desplegable en el título (D-51, 2026-11-17): excepción acotada a "la Vista vive en la URL" | Tocar Volver no llevaba a donde se estaba y no había forma de retroceder varios pasos de una. Un chevron hacia atrás junto al título abre la lista de lo visitado (más reciente primero, etiqueta "Red › Foco" derivada de los datos) y elegir un paso hace `history.go(delta)`. **No es un stack propio:** con la Navigation API (`navigation.entries()`) se lee del navegador (verificado en Chromium con el `pushState` de Next: sobrevive a la recarga); sin ella, una lista en memoria del Shell indexada por el `idx` que ya guarda `history.state`. Tope 20, la URL sigue siendo la única fuente de la Vista (sin snapshots ni Vistas guardadas). Alternativas descartadas: una lista propia con `navegar()` por cada paso (apila entradas y desalinea la pila del navegador); `sessionStorage` (duplica lo que ya guarda el navegador); restaurar Vistas. Riesgos: sin Navigation API la lista se pierde al recargar; solo cuenta lo de atrás (lo de adelante sigue siendo el botón Adelante); persistirlo por usuario espera a las cuentas. Reemplaza el Volver de la lista lateral | — Pending (UAT del dueño) |
| Estructura generativa que crece con el tiempo (D-52, 2026-11-24): la forma es función pura del tiempo | Ryzomatica (5 y 6 de diciembre) tiene una estructura (dendritas por colonización del espacio, 3D) que crece muy despacio desde la publicación hasta el evento. `estructura = f(semilla, versión, pasos(t))`, `pasos(t)` monótona: se recalcula al abrir, sin proceso en background, cron ni estado persistido; en la base solo vive la config escalar (`metadata.ficha.crecimiento`). La estructura en el paso k es prefijo exacto de la del k+1 (testeado) y el algoritmo queda congelado por versión (`dendrita-v1`, test de oro por hash; un ajuste es una versión nueva). Determinismo entre navegadores: solo `+ - * /`, `sqrt`, `Math.imul` y PRNG con semilla en la decisión. Un `LineSegments` con `drawRange`; existe solo si la Vista trae el nodo con config y sus dos raíces. Alternativas descartadas: persistir cada decisión, cron/Function que avance el estado, DLA como base. Riesgos: el reloj (se usa el del servidor, cabecera `Date` de `/api/topologia`), la generación en el hilo principal (~0.3 s en escritorio, celular sin medir), `inicio` a fijar al publicar, el subtipo `residencia` necesita la migración 003 en Neon antes de importar | — Pending (UAT del dueño) |
| El crecimiento es la neurona del evento; raíces sin segmento recto; participantes futuros (D-53, 2026-11-25, enmienda a D-52; enmendada 2026-11-26, quick 261126-owv) | En la red de Ryzomatica no hay esfera: la estructura (renderer `Crecimiento`, modo `completo`) ES el nodo, con blanco de raycast invisible; desde cualquier otra red se dibuja el perfil `mini`: un crecimiento de un solo soma centrado, del tamaño de un nodo común (`escalaMini` 22 = 15 / r95 medido; `radioMini` 0.8), con piso de dibujo `PISO_MINI` (100 de 400 pasos). La señal sale de `nodo.crecimiento` (datos validados), nunca de ids ni nombres. Tropical y Bosque Gracias van a 0.5 **con su forma curada de siempre** solo en esa red, anclados (`fx/fy/fz`) pegados al núcleo. **Ningún segmento recto entre raíces** (ni fundadoras ni tardías: se unen solo por crecimiento) y los vínculos entre el nodo y sus raíces ancladas no se dibujan en esa red (siguen en los datos). `dendrita-v2` reemplaza a v1 (nunca publicada) y se editó antes de publicarse: azar sin estado `azar(semilla, canal, k)`, caminos dominantes por vigor con crédito (soma sin atrofia), atracción incremental, grosor cerca del núcleo por copias en el mismo `LineSegments` (1 draw call); `raices: [{ id, desde? }]` suma una raíz tardía **sin cambiar ningún paso anterior a su ingreso** (testeado). Trazo de lápiz (núcleo denso, sinuoso, afinado por alfa) y sin uniones entre ramas. Alternativas descartadas: `link.distance` para acercar raíces, mini como sprite, instancing prematuro, puente para raíces tardías, `Line2` para grosor. Riesgos: generación en el hilo principal (~0.13 s escritorio; celular real sin medir), una raíz tardía puede no tocar a la vista la estructura, el mini se ve antes del inicio, v2 queda congelada al importar a Neon | — Pending (UAT del dueño) |
| Autenticación con Better Auth 1.7.28, sesión en base y DDL copiado a `004_cuentas.sql` (D-54, 2026-11-26, Fase 4.2) | La identidad es `account (providerId, accountId)` con UNIQUE, no el email; Google y link por email (Resend por `fetch`). El Usuario no es un nodo. Descartados: Auth.js, Neon Auth (schema fuera de las migraciones), `/admin` con clave. Riesgos: `getOAuthState` sin documentar (versión fijada), A4/A5 sin verificar con Google real, login imposible en previews. ADR: Notion, publicado 2026-12-01 (links en `04.2-ADRS-NOTION.md`) | — Aceptada; en `feat/cuentas`, no en producción |
| Autorización: solo editás lo que controlás (D-55) | `permisos (usuario_id, nodo_id, rol dueñx o editorx)` privada, `"user".es_admin`, y un solo punto de control `autorizar()` que lee permisos en cada escritura (la sesión dice quién sos, no qué podés tocar). editorx edita y vincula; dueñx además borra, invita y otorga. Crear un nodo da dueñx en la misma transacción. Sin RLS mientras Next sea la única vía (`ponytail:`). Gate de 04.2-08: 0 acciones fuera de la regla; `crearNodo` en la lista cerrada, pendiente de confirmación del dueño | — Aceptada; en `feat/cuentas` |
| Vínculos con nodos ajenos por solicitud (D-56) | Controlando un solo extremo, la propuesta va a `solicitudes_vinculo` (privada, con `para_nodo` = el extremo que acepta) y recién al aceptarse entra a `vinculos`. Reemplaza el `vinculos.estado` de ADR-M2-3: quién pidió es privado y una pendiente nunca puede viajar en el volcado | — Aceptada; en `feat/cuentas` |
| Registro solo por invitación; invitar y reclamar dan el mismo permiso (D-57) | Link `/invitacion/<token>` de un solo uso, 7 días, revocable, guardado como sha256; da dueñx o editorx y se consume en Aceptar (POST), no en el GET ni al crear la cuenta. Reclamos en tabla propia, los aprueba el admin. Token en el path aceptado por el dueño (2026-11-30): queda en los logs de acceso de la plataforma | — Aceptada; en `feat/cuentas` |
| La base es la fuente de verdad; import CSV no destructivo (D-58, enmendada 2026-11-30) | Las escrituras web validan con las mismas reglas que el import (`validar.ts`). El import hace upsert por id, nunca borra, no toca cuentas ni permisos y la web gana por fila (`updated_by` o `borrado_en` no nulos se saltean y listan). Respaldo: `pg_dump` + restauración a un punto en el tiempo de Neon. Reemplaza a ADR-M2-4. Riesgo: el import viejo con TRUNCATE sigue en `main` y `ryz2-cloud` y no se corre más contra Neon una vez que tenga 004+ | — Aceptada; en `feat/cuentas` |
| Nickname (`nodos.slug`) único, cambiable, con redirección del viejo (D-59) | Columna NOT NULL única poblada con la misma derivación que `indexarSlugs` (0 diferencias locales); `slugs_anteriores` reserva el viejo y redirige con 308. Es de la entidad pública, no de la cuenta. 005 es one-way en Neon: comparación de slugs en solo lectura antes de aplicarla (A6) | — Aceptada; en `feat/cuentas` |
| Panel privado `/panel` como overlay, avisos por contador (D-60) | Entidades que controla, solicitudes pendientes con contador e invitaciones generadas. Sin email de aviso por ahora. El Shell congela la Vista detrás y refresca la topología al salir | — Aceptada; en `feat/cuentas` |
| Organizaciones: quien se suma edita, con consentimiento de quien otorga (D-61, ajuste 2026-11-30) | Un INTEGRA vigente da editorx explícito y revocable sobre la organización a lxs dueñxs del integrante, solo si en la acción participa alguien que puede otorgar sobre la organización. Nunca se deriva del vínculo. Reemplaza a ADR-M2-3 en el permiso por defecto | — Aceptada; en `feat/cuentas` |
| Sin historial completo; auditoría mínima y compare-and-set (D-62) | `updated_by`, `updated_at` y borrado lógico en `nodos` y `vinculos`; el UPDATE exige `updated_at::text` igual a lo leído y si no da "Otra persona cambió esto, recargá". Historial y aprobación por organización quedan fuera | — Aceptada; en `feat/cuentas` |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd:transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd:complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
## Decisiones vigentes desde la Fase 4 (resumen; el detalle y la fecha de cada una viven en `.planning/phases/04-ui-navigation/04-CONTEXT.md` y `04.1-.../04.1-CONTEXT.md`)

- **La Vista es la URL, con una excepción acotada (D-22):** los nodos que se suman al recorrer viven en memoria del Shell, atados a la red actual (tope `LIMITE_SUMA`); la URL lleva solo el ancla (red y foco). Está escrita en CLAUDE.md.
- **Entrar y Expandir salen de los datos (D-26, D-33, D-36):** Entrar si el nodo compone algo o tiene secciones; Expandir si tiene contenido. Entrar es siempre reemplazo (zoom in).
- **Vistas de entrada:** entidad con áreas = sus áreas, sin la raíz dibujada y todas unidas entre sí (D-24, enmendada el 2026-12-04); las áreas son internas de su entidad (`areasInternas`: fuera del home y de toda red ajena); entidad sin áreas = raíz + sus eventos y obras, no otras personas (D-45); área = lo que compone (D-25).
- **Ficha expandida (D-27, D-34, D-38, D-39, D-42, D-50):** el contenido se despliega hacia abajo en el mismo panel (ya no es una capa; D-50, 2026-11-17), sin mover la cámara y sin tocar la URL; contenido en bloques configurables (texto, galería, video, enlaces; esquema por tipo en `src/lib/red/bloques.json`, override en `metadata.ficha`); créditos/portfolio por rol debajo; animación solo CSS. Con el foco en la raíz de la red no hay panel: el chevron del título abre la expansión de la raíz.
- **Secciones derivadas de los roles (D-32, D-40):** vocabulario curado en datos (`src/lib/red/roles.json`), "Otros" conserva la grafía; los roles son del productor. Pendiente de rehacer para personas como portfolio.
- **Producción:** sitio publicado en https://sinapsis.tropicalponcho.art (Vercel proyecto `sinapsis`, Postgres en Neon; `main` publica). El importador de curaduría es no destructivo **en `feat/cuentas`** (D-58 enmendada, 2026-11-30): upsert por id, nunca borra, no toca cuentas ni permisos, y no pisa ni revive lo editado o borrado desde la web (lo lista); se puede seguir importando a producción. Necesita la migración 005 en la base destino. **En `main` y `ryz2-cloud` sigue el import viejo con `TRUNCATE ... CASCADE`:** desde que Neon tenga 004+, ese import no se corre nunca más contra Neon (runbook de 04.2-09). Hoy Neon está en 001-003. DNS en GoDaddy; `tropicalponcho.art` sigue en el proyecto collective-conscience hasta la Fase 5.
- **Diseño:** prototipo en Claude Design (https://claude.ai/artifact/B4HQnt5UdtgZCq3pLS2bZX); el diseño final del dueño está en Figma (archivo `mYq7GwKitb3S4nvW2ZZCh8`).
- **ADRs pendientes en Notion (el dueño):** D-51, D-50, D-22, D-24, D-32, D-34, D-37, D-38, D-43, D-44, D-45 y la enmienda de D-16.
- **Fase 4.2 (cuentas y carga desde la web, D-54..D-62):** las decisiones están en Key Decisions y en `.planning/phases/04.2-cuentas-y-carga-desde-la-web/04.2-CONTEXT.md`. El texto de los nueve ADRs y los diagramas (DER, C4, secuencias) están en `04.2-ADRS-NOTION.md` y `04.2-DIAGRAMAS.md`, **pendientes de subir a Notion**; al subirlos, ADR-M2-1, M2-3, M2-4 y M2-5 pasan a reemplazadas.

*Last updated: 2026-12-01 — decisiones de la Fase 4.2 (D-54..D-62) en Key Decisions y Out of Scope al día (04.2-09)*

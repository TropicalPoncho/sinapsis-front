# Quick 261213-pnl: UX del panel

Aprobado por el dueño sobre un boceto (2026-12-13). No cambia permisos, acciones ni esquema.

## Decisiones
- **Búsqueda en el servidor** (`panel/buscar.ts`): desde 2 letras, de a 20, sin tildes. Reemplaza los `datalist` que cargaban todos los nodos.
  Descartado: una librería de combobox (un solo componente, ~80 líneas). Techo: `translate` + `LIKE` recorre la tabla; salida: `pg_trgm`.
- **Listados paginados de a 20** con `OFFSET` y `count(*) OVER()`. Descartado: cursor (no hay volumen que lo pida).
- **Navegación por URL:** `?seccion=&nodo=&solapa=&pagina=&paginaPedidas=&paginaReclamos=`, siempre `replace` (el panel sigue ocupando una sola entrada del historial).
- **Fondo opaco y Gotham** en el panel; Briller queda para los títulos de la red. El canvas sigue montado debajo.

## Verificado
`tsc`, 314 tests, lint. En pantalla: Administración paginada, buscador, solapa Perfil en escritorio y en 375 px.

## Sin verificar
Guardar, vincular, invitar y reclamar con la UI nueva (lo cubre el recorrido del dueño), teclado del buscador, paginado de Solicitudes e Invitaciones.

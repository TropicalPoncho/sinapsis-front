# Quick 261223-jya — Piloto sinapsis-marca

Validar la experiencia "sitio externo con ícono de Sinapsis + fichita al pasar el mouse" sin tocar base, API ni Neon.

## Alcance
- `design/piloto-marca/sinapsis-marca.js`: custom element `<sinapsis-marca nodo tono forma>`, Shadow DOM, sin dependencias.
- `design/piloto-marca/datos.js`: nodos de MUESTRA (no son datos reales de la red) para Julia Rossetti y Abelardo Morell.
- `julia.html`, `abelardo.html`: recreaciones estáticas locales (no se publican), cada una con su variante del ícono.
- `index.html`: enlace a las dos.

## Fuera de alcance
Atributo de sitio de la entidad, URL externa del vínculo, verificación de dominio, JSON-LD, API pública, panel.

## Nombres (aprobados por Rama)
`sinapsis-marca` (ícono), `nodo` (id del nodo), `tono` (claro|oscuro), `forma` (relleno|contorno).

## Hecho cuando
Las dos páginas abren por file:// y el ícono muestra la fichita con hover, foco por teclado y toque.

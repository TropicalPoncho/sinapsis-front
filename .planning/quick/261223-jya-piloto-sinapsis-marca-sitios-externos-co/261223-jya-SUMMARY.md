---
status: complete
---
# Quick 261223-jya — Piloto sinapsis-marca

Hecho en `design/piloto-marca/` (sin tocar base, API ni Neon):
- `sinapsis-marca.js`: custom element con Shadow DOM; atributos `nodo`, `tono` (claro|oscuro), `forma` (relleno|contorno); fichita con hover, foco por teclado, toque y Escape.
- `datos.js`: nodos de MUESTRA (Julia Rossetti con 8 proyectos; Abelardo Morell con 6 series, cada serie como una sola OBRA).
- `julia.html`, `abelardo.html`: recreaciones locales; `index.html`.

Verificado en el navegador (servidor local temporal, ya detenido): íconos visibles y fichita al hover en julia.html. Abelardo se vio renderizado; su hover no se probó a mano.

Hallazgos: los `<script src>` relativos no cargan en la vista previa por file:// del panel (hace falta servidor local); el ícono de 4 ramas se leía como "X", se pasó a 5 ramas curvas y asimétricas (a revisar con ojo humano).

Pendiente de decisión: nombres del atributo de sitio de la entidad y de URL externa del vínculo; verificar si Cargo permite inyectar un script.

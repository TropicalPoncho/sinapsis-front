---
created: 2026-12-14
title: El panel demora al cambiar de botón en la ficha
area: ui / panel
files: [src/app/panel/page.tsx]
---
"Anda mejor, aunque tarda por ej cuando toco otro btn de la ficha." (recorrido 4.2, corriendo `next start` local). Sin medir todavía; revisar al terminar el recorrido.

También: en el alta de vínculo (`src/app/panel/FormVinculo.tsx`) la ayuda dice "un COMPONE hacia cada obra"; tiene que decir el tipo en palabras, como el desplegable.

Entrada e invitación (recorrido, segunda cuenta):
- Los botones "Mandame un link" y "Aceptar" (`Entrar.tsx`, `invitacion/[token]/page.tsx`) no muestran nada mientras procesan: "desp de un rato apareció un cartel, no sé si fue lentitud". Falta un estado de "enviando/entrando".
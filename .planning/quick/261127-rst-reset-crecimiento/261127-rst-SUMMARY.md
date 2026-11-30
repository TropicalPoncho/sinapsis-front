---
quick_id: 261127-rst
---
# Reset del crecimiento por script

**Decisión (dueño, 2026-11-27):**
- **Qué es "resetear":** como no hay estado guardado (D-52), resetear es reescribir la config `metadata.ficha.crecimiento` en la base:
  - `--inicio ahora` arranca de cero;
  - `--semilla N` da otra forma con el mismo algoritmo;
  - cambiar el algoritmo sigue siendo una versión nueva (`dendrita-v3`), nunca este script.
- **Inicio en Neon:** desde que sube. Después del último import se corre `--inicio ahora` en Neon, así el `inicio` del CSV (25/11) no cuenta.
- **Por qué un script:** es la salida rápida hasta el `/panel` de la Fase 4.2, que lo va a editar pasando por `autorizar()` (comentario `ponytail:`).
- **Validación:** pasa por el mismo borde que el import (`validarCrecimiento`) y nunca crea un crecimiento que no existía.

**Qué cambió:**
- `ajustarCrecimiento` en `src/lib/crecimiento/config.ts`, con su test.
- `scripts/crecimiento.ts`: una transacción con `FOR UPDATE`. Sin flags solo muestra la config.
- `npm run crecimiento` en `package.json`.

**Prueba:**
- Docker local:
  - mostrar;
  - reset con semilla 7;
  - rechazo de un inicio posterior al fin, sin escribir;
  - nodo inexistente;
  - restauración a 25/11 con semilla 20261205.
- Tests: 286/286. `tsc` y lint sin errores.

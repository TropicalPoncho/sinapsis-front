-- 009_imagenes.sql — galería de imágenes subidas (Fase 4.3: D-64, DATA-15).
-- Privada: /api/topologia no la lee (solo viaja nodos.thumb); /api/nodo/[id] proyecta clave y alt.
-- Aditiva, corre una vez con db/migrate.mjs. Depende de 004 (FK a "user"). En Neon la aplica el dueño.
CREATE TABLE imagenes (
  id         text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  nodo_id    text NOT NULL REFERENCES nodos(id) ON DELETE CASCADE,
  clave      text NOT NULL,
  alt        text,
  -- El cupo de 12 por nodo: 12 valores posibles y uno solo por nodo. Sin trigger.
  -- ponytail: no hay reordenar (la galería sigue creada_en); si se pide mover imágenes, una columna de orden aparte.
  ranura     smallint NOT NULL,
  subida_por text REFERENCES "user"(id) ON DELETE SET NULL,
  creada_en  timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT imagenes_clave_unica  UNIQUE (clave),
  CONSTRAINT imagenes_clave_forma  CHECK (clave ~ '^subidas/[0-9a-f-]{36}\.(jpg|png|webp)$'),
  CONSTRAINT imagenes_alt_corto    CHECK (alt IS NULL OR length(alt) BETWEEN 1 AND 120),
  CONSTRAINT imagenes_ranura_cupo  CHECK (ranura BETWEEN 0 AND 11),
  CONSTRAINT imagenes_nodo_ranura  UNIQUE (nodo_id, ranura)
);

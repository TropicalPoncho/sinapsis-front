-- 005_slugs.sql — nickname único por nodo y redirección de los viejos (Fase 4.2: D-59, DATA-12).
--
-- `nodos.slug` es la URL pública del nodo (/entidad/<slug> u /obra/<slug>). Hasta hoy el cliente lo derivaba del
-- label en cada carga (indexarSlugs, src/lib/red/slugs.ts), así que renombrar un nodo cambiaba su URL. Desde acá
-- el slug es una columna: se puebla UNA vez con la misma derivación (minúsculas, NFD, sin diacríticos, todo lo que
-- no es [a-z0-9] pasa a '-', sin guiones al borde, 'nodo' si queda vacío; los choques se resuelven por id en orden
-- binario con sufijo -2, -3...) y después solo cambia cuando alguien lo renombra. Ninguna URL existente cambia: la
-- comparación SQL contra indexarSlugs dio 0 diferencias sobre la base local (04.2-03-SUMMARY).
--
-- El row_number coincide con el bucle de indexarSlugs mientras ningún label derive literalmente en `base-N`
-- (hoy ninguno). La forma es la misma que FORMA_SLUG en slugs.ts (slugs.test.ts falla si se separan). Los
-- nicknames reservados (panel, api, ...) se validan solo en código (RESERVADOS en slugs.ts), no acá.
--
-- `slugs_anteriores`: cada slug que un nodo dejó de usar, reservado para ese nodo. Un link duro con el viejo
-- redirige de forma permanente al vigente (src/app/entidad/[slug]/page.tsx). Es privada: no viaja en la topología.
--
-- Corre después de 004 con db/migrate.mjs: una vez y dentro de una transacción, sin cláusulas de existencia, como
-- 001. Es one-way: una vez en Neon, cambiar la derivación cambiaría URLs compartidas.
-- ANTES de aplicarla en Neon: correr la comparación de slugs SQL contra indexarSlugs sobre Neon, en solo lectura
-- (runbook de 04.2-09); la colación y la normalización de Neon podrían dar otro resultado (A6 del RESEARCH).
-- El código de esta fase la NECESITA: /api/topologia selecciona `slug` (y filtra `borrado_en`, de 004) y da 503
-- contra una base sin ellas. Migrar Neon con 004 y 005 ANTES de mergear a main (Pitfall 4).

ALTER TABLE nodos ADD COLUMN slug text;

-- '[̀-ͯ]' es el bloque de diacríticos combinantes, el mismo rango que slugDe; el escape lo resuelve el motor
-- de regex de Postgres, así no depende de la codificación de este archivo.
WITH b AS (
  SELECT id, COALESCE(NULLIF(btrim(regexp_replace(regexp_replace(normalize(lower(label), NFD),
           '[̀-ͯ]', '', 'g'), '[^a-z0-9]+', '-', 'g'), '-'), ''), 'nodo') AS base
  FROM nodos)
UPDATE nodos n SET slug = CASE WHEN x.k = 1 THEN x.base ELSE x.base || '-' || x.k END
FROM (SELECT id, base, row_number() OVER (PARTITION BY base ORDER BY id COLLATE "C") AS k FROM b) x
WHERE n.id = x.id;

ALTER TABLE nodos
  ALTER COLUMN slug SET NOT NULL,
  ADD CONSTRAINT nodos_slug_unico UNIQUE (slug),
  ADD CONSTRAINT nodos_slug_forma CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(slug) <= 80);

-- ponytail: que un slug vigente no esté en slugs_anteriores de otro nodo lo controla la acción de renombrar
-- (04.2-05) dentro de su transacción; dos renombres simultáneos al mismo slug viejo pueden carrerear. Salida: un
-- trigger que rechace el cruce si alguna vez pasa.
CREATE TABLE slugs_anteriores (
  slug    text PRIMARY KEY CONSTRAINT slugs_anteriores_forma CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  nodo_id text NOT NULL REFERENCES nodos(id) ON DELETE CASCADE
);

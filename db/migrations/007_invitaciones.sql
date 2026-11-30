-- 007_invitaciones.sql — invitaciones y reclamos (Fase 4.2: D-57, VINC-03, VINC-04, VINC-06, AUTH-01, AUTH-03).
--
-- Dos puertas al mismo permiso. Invitar: quien controla un nodo genera un link /invitacion/<token> atado a ese nodo, de un solo
-- uso, que vence (7 días, lo fija la acción) y se puede revocar; da `dueñx` o `editorx`. Reclamar: una persona con cuenta pide el
-- control de un nodo existente y el admin lo aprueba. Las dos son PRIVADAS: nunca viajan en la topología (/api/topologia solo lee
-- `nodos` y `vinculos` con columnas explícitas).
--
-- El token en claro nunca se guarda: solo su sha256 en hex (`invitaciones_hash_forma`). Una base filtrada no permite rearmar links.
-- Consumir es un UPDATE condicional (`usada_en IS NULL AND revocada_en IS NULL AND vence_en > now()` ... RETURNING) en el botón
-- Aceptar, nunca en un GET (los bots de vista previa abren el link).
--
-- `reclamos` es tabla propia (D-57 lo dejaba al plan, Decisión 2 de 04.2-07): no tiene vínculo propuesto ni dos extremos y lo
-- aprueba siempre el admin; mezclarlo con solicitudes_vinculo haría nulables origen, destino y tipo_vinculo.
-- El rol sale de constantes del código (autorizar.ts), NFC; el CHECK compara bytes igual que permisos_rol_valido (Pitfall 6).
--
-- Corre después de 006 con db/migrate.mjs: una vez y dentro de una transacción, sin cláusulas de existencia, como 001. Es
-- aditiva (dos tablas nuevas): el código desplegado hoy sigue andando con ella. El código de esta fase la NECESITA: migrar Neon
-- ANTES de mergear a main (04.2-09). Una vez en Neon es one-way.

CREATE TABLE invitaciones (
  id          text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  token_hash  text NOT NULL UNIQUE,
  nodo_id     text NOT NULL REFERENCES nodos(id) ON DELETE CASCADE,
  rol         text NOT NULL DEFAULT 'dueñx',
  creada_por  text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  creada_en   timestamptz NOT NULL DEFAULT now(),
  vence_en    timestamptz NOT NULL,
  usada_por   text REFERENCES "user"(id) ON DELETE SET NULL,
  usada_en    timestamptz,
  revocada_en timestamptz,

  CONSTRAINT invitaciones_hash_forma CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  CONSTRAINT invitaciones_rol_valido CHECK (rol IN ('dueñx', 'editorx')),
  CONSTRAINT invitaciones_vence_despues CHECK (vence_en > creada_en)
);
-- "Invitaciones que generaste" en el panel.
CREATE INDEX invitaciones_creada_por_idx ON invitaciones (creada_por);

CREATE TABLE reclamos (
  id           text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  nodo_id      text NOT NULL REFERENCES nodos(id) ON DELETE CASCADE,
  usuario_id   text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  mensaje      text,
  estado       text NOT NULL DEFAULT 'pendiente',
  resuelto_por text REFERENCES "user"(id) ON DELETE SET NULL,
  creado_en    timestamptz NOT NULL DEFAULT now(),
  resuelto_en  timestamptz,

  CONSTRAINT reclamos_estado_valido CHECK (estado IN ('pendiente', 'aprobado', 'rechazado')),
  CONSTRAINT reclamos_mensaje_corto CHECK (mensaje IS NULL OR length(mensaje) <= 500)
);
-- Un solo reclamo pendiente por persona y nodo; los resueltos quedan como historia.
CREATE UNIQUE INDEX reclamos_uno_pendiente ON reclamos (nodo_id, usuario_id) WHERE estado = 'pendiente';

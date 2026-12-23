-- 008_invitaciones_email.sql — el email de cada nodo vive en su invitación (D-70, Fase 4.2.1).
--
-- Una invitación puede existir sin link todavía (cargada o importada, "sin enviar"): token_hash y vence_en se generan juntos al
-- enviar o copiar. El email es PRIVADO, como el resto de la tabla: nunca viaja en la topología ni va en `nodos`.
-- Los estados (sin enviar, enviada, aceptada, vencida, revocada) se calculan, no se guardan. Aditiva: el código desplegado hoy
-- sigue andando. Migrar Neon ANTES de mergear a main.

ALTER TABLE invitaciones
  ADD COLUMN email      text,
  ADD COLUMN enviada_en timestamptz,
  ALTER COLUMN token_hash DROP NOT NULL,
  ALTER COLUMN vence_en DROP NOT NULL,
  ADD CONSTRAINT invitaciones_link_completo CHECK ((token_hash IS NULL) = (vence_en IS NULL));

-- Una sola invitación con email pendiente por nodo (las de "Acceso", sin email, no cuentan).
CREATE UNIQUE INDEX invitaciones_email_pendiente ON invitaciones (nodo_id)
  WHERE email IS NOT NULL AND usada_en IS NULL AND revocada_en IS NULL;

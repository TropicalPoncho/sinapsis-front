-- 004_cuentas.sql — cuentas, permisos y auditoría (Fase 4.2: D-54, D-55, D-58, D-62).
--
-- Identidad (D-54): Better Auth 1.7.28 con la sesión en la base. Sus tablas se copian textuales del DDL que
-- compila el paquete fijado (RESEARCH 04.2, "DDL de Better Auth 1.7.28"), sin `npx auth generate`, que
-- introspecta una base: el DDL lo autora este repo. Si cambia la versión fijada, se regenera con el mismo
-- script y va en una migración nueva. Las tablas de Better Auth van en camelCase y `"user"` se cita siempre:
-- sin comillas, `user` es el usuario de la sesión de Postgres. La identidad es la cuenta del proveedor
-- (`account` con UNIQUE ("providerId", "accountId")), no el email.
--
-- Autorización (D-55): `permisos` reemplaza el comentario de claims de 001 (líneas 131-147). Un rol por
-- persona y nodo (`dueñx` | `editorx`); subir de rol es UPDATE. Es privada: nunca viaja en la topología,
-- y nunca va en `vinculos`. `"user".es_admin` edita lo curado sin dueñx; el arranque es por ADMIN_EMAIL.
--
-- Auditoría y concurrencia (D-58, D-62): `updated_by`, `updated_at` y `borrado_en` en nodos y vinculos.
-- `updated_at` es la versión que el formulario compara al guardar (dos ediciones no se pisan en silencio).
-- `borrado_en` es el borrado lógico. `created_by` (001, nullable y sin FK hasta hoy) gana su FK a `"user"`:
-- todo `created_by` es NULL al aplicar, así que entra sin conflicto.
--
-- Corre después de 003 con db/migrate.mjs: una vez y dentro de una transacción, sin cláusulas de existencia,
-- como 001. Es aditiva (tablas nuevas, columnas nullable o con default): el código desplegado hoy sigue
-- andando con ella. El código de esta fase, en cambio, la NECESITA: migrar Neon ANTES de mergear a main.

-- Better Auth 1.7.28 (textual).
create table "user" ("id" text not null primary key, "name" text not null, "email" text not null unique, "emailVerified" boolean not null, "image" text, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz default CURRENT_TIMESTAMP not null);

create table "session" ("id" text not null primary key, "expiresAt" timestamptz not null, "token" text not null unique, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz not null, "ipAddress" text, "userAgent" text, "userId" text not null references "user" ("id") on delete cascade);

create table "account" ("id" text not null primary key, "accountId" text not null, "providerId" text not null, "userId" text not null references "user" ("id") on delete cascade, "accessToken" text, "refreshToken" text, "idToken" text, "accessTokenExpiresAt" timestamptz, "refreshTokenExpiresAt" timestamptz, "scope" text, "password" text, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz not null);

create table "verification" ("id" text not null primary key, "identifier" text not null, "value" text not null, "expiresAt" timestamptz not null, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz default CURRENT_TIMESTAMP not null);

create table "rateLimit" ("id" text not null primary key, "key" text not null unique, "count" integer not null, "lastRequest" bigint not null);

create index "session_userId_idx" on "session" ("userId");
create index "account_userId_idx" on "account" ("userId");
create index "verification_identifier_idx" on "verification" ("identifier");

-- Lo propio.
ALTER TABLE account ADD CONSTRAINT account_proveedor_unico UNIQUE ("providerId", "accountId");  -- identidad (D-54)
ALTER TABLE "user" ADD COLUMN es_admin boolean NOT NULL DEFAULT false;                          -- D-55

CREATE TABLE permisos (
  usuario_id   text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  nodo_id      text NOT NULL REFERENCES nodos(id) ON DELETE CASCADE,
  -- El rol sale de constantes del código, nunca del cliente: un ñ descompuesto no pasaría este CHECK.
  rol          text NOT NULL CONSTRAINT permisos_rol_valido CHECK (rol IN ('dueñx', 'editorx')),
  otorgado_por text REFERENCES "user"(id) ON DELETE SET NULL,
  creado_en    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (usuario_id, nodo_id)
);
-- "Quién controla el otro extremo" (D-56). La PK ya cubre "qué nodos controlo".
CREATE INDEX permisos_nodo_idx ON permisos (nodo_id);

ALTER TABLE nodos
  ADD COLUMN updated_by text REFERENCES "user"(id) ON DELETE SET NULL,
  ADD COLUMN updated_at timestamptz,
  ADD COLUMN borrado_en timestamptz,
  ADD CONSTRAINT nodos_created_by_fk FOREIGN KEY (created_by) REFERENCES "user"(id) ON DELETE SET NULL;

ALTER TABLE vinculos
  ADD COLUMN updated_by text REFERENCES "user"(id) ON DELETE SET NULL,
  ADD COLUMN updated_at timestamptz,
  ADD COLUMN borrado_en timestamptz,
  ADD CONSTRAINT vinculos_created_by_fk FOREIGN KEY (created_by) REFERENCES "user"(id) ON DELETE SET NULL;

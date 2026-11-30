-- 006_solicitudes.sql — solicitudes de vínculo (Fase 4.2: D-56, VINC-01, VINC-02).
--
-- Controlando los dos extremos, un vínculo se crea directo en `vinculos`. Controlando uno solo, se crea una fila acá: el
-- vínculo propuesto, quién lo pidió y su estado. Recién al aceptarla se escribe en `vinculos` (src/app/panel/vinculos.ts).
-- Es PRIVADA: quién pidió un vínculo, que esté pendiente o que fue rechazado nunca viaja en la topología. /api/topologia solo
-- lee `nodos` y `vinculos` con columnas explícitas; esta tabla no la lee nadie fuera del panel.
--
-- `para_nodo` es el extremo que tiene que aceptar (el que quien pidió no controlaba). Sin esa columna, cualquiera que
-- controle el extremo que pidió (un co-dueñx, un editorx) podría aprobar su propia solicitud sin el acuerdo del otro lado;
-- calcularlo al aceptar ("el que no controla quien pidió") cambiaría si cambian los permisos.
--
-- Los CHECKs de forma son los de `vinculos` (001 y 002), textuales: una solicitud nunca queda inaceptable por una forma que
-- `vinculos` rechazaría. `vinculos_hasta_no_antes_de_desde` no se copia: lo frena vigenciaOk (erroresVinculo) antes de
-- escribir, y si alguna vez pasara, aceptar daría error y la solicitud quedaría pendiente, sin pérdida.
-- ponytail: la lista de tipos queda en 001, acá y en validar.ts (TIPOS_VINCULO). Salida: una función IMMUTABLE compartida
-- cuando aparezca un tipo nuevo.
--
-- Corre después de 005 con db/migrate.mjs: una vez y dentro de una transacción, sin cláusulas de existencia, como 001. Es
-- aditiva (una tabla nueva): el código desplegado hoy sigue andando con ella. El código de esta fase la NECESITA: migrar
-- Neon ANTES de mergear a main (04.2-09). Una vez en Neon es one-way.

CREATE TABLE solicitudes_vinculo (
  id           text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  origen       text NOT NULL REFERENCES nodos(id) ON DELETE CASCADE,
  destino      text NOT NULL REFERENCES nodos(id) ON DELETE CASCADE,
  tipo_vinculo text NOT NULL,
  rol          text,
  desde        text,
  hasta        text,
  para_nodo    text NOT NULL REFERENCES nodos(id) ON DELETE CASCADE,
  pedida_por   text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  estado       text NOT NULL DEFAULT 'pendiente',
  resuelta_por text REFERENCES "user"(id) ON DELETE SET NULL,
  creada_en    timestamptz NOT NULL DEFAULT now(),
  resuelta_en  timestamptz,

  CONSTRAINT solicitudes_tipo_valido CHECK (
    tipo_vinculo IN ('COMPONE', 'COLABORO_EN', 'CORREALIZO', 'PRODUJO',
                     'INTEGRA', 'INSPIRO', 'REGISTRO', 'SUCEDE_EN', 'PRECEDE')),
  CONSTRAINT solicitudes_rol_corto CHECK (rol IS NULL OR length(rol) <= 60),
  CONSTRAINT solicitudes_no_reflexiva CHECK (origen <> destino),
  CONSTRAINT solicitudes_para_un_extremo CHECK (para_nodo = origen OR para_nodo = destino),
  CONSTRAINT solicitudes_estado_valido CHECK (estado IN ('pendiente', 'aceptada', 'rechazada', 'cancelada')),
  CONSTRAINT solicitudes_resuelta_coherente CHECK ((estado = 'pendiente') = (resuelta_en IS NULL)),
  CONSTRAINT solicitudes_desde_fecha CHECK (
    desde IS NULL OR desde ~ '^[0-9]{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12][0-9]|3[01]))?)?$'),
  CONSTRAINT solicitudes_hasta_fecha CHECK (
    hasta IS NULL OR hasta ~ '^[0-9]{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12][0-9]|3[01]))?)?$')
);

-- Una sola pendiente por vínculo propuesto (la misma clave que vinculos_sin_duplicado); las resueltas quedan como historia.
CREATE UNIQUE INDEX solicitudes_una_pendiente ON solicitudes_vinculo (origen, destino, tipo_vinculo, rol)
  NULLS NOT DISTINCT WHERE estado = 'pendiente';
-- El contador del panel: pendientes dirigidas a los nodos que controla la persona.
CREATE INDEX solicitudes_para_nodo_idx ON solicitudes_vinculo (para_nodo) WHERE estado = 'pendiente';

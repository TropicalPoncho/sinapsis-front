# API Coverage — Better Auth 1.7.28, Google OAuth, Resend

> Full coverage by default. Opt-outs are explicit, reasoned decisions.
> Fase 04.2. Cada INTEGRATE dice entre paréntesis el plan que lo implementa.

| capability | decision | reason |
|---|---|---|
| better-auth.signInSocial-google | INTEGRATE | (04.2-01) |
| better-auth.oauth-callback | INTEGRATE | (04.2-01) |
| better-auth.getSession | INTEGRATE | (04.2-01) usuarioId() en cada acción |
| better-auth.signOut | INTEGRATE | (04.2-01) |
| better-auth.toNextJsHandler | INTEGRATE | (04.2-01) /api/auth/[...all] |
| better-auth.nextCookies | INTEGRATE | (04.2-01) cookies desde Server Actions |
| better-auth.databaseHooks-user-create-before | INTEGRATE | (04.2-01, 04.2-07) cierre de registro por invitación |
| better-auth.rateLimit-database | INTEGRATE | (04.2-01) en memoria no sirve en serverless |
| better-auth.onAPIError-errorURL | INTEGRATE | (04.2-01) |
| better-auth.accountLinking-default | INTEGRATE | (04.2-07) mismo email por Google y por link: una cuenta (A4, UAT) |
| better-auth.magicLink-plugin | INTEGRATE | (04.2-07) storeToken hashed |
| better-auth.getOAuthState | INTEGRATE | (04.2-07) token de invitación desde el callbackURL; versión fijada por A7 |
| better-auth.emailAndPassword | OPT-OUT | explicitly out of scope: D-54 fija Google y link por email; sin contraseñas que custodiar |
| better-auth.emailVerification | OPT-OUT | not needed: el link por email ya prueba la posesión y Google entrega email verificado |
| better-auth.passwordReset | OPT-OUT | not needed: no hay contraseñas |
| better-auth.updateUser-changeEmail | OPT-OUT | not needed yet: la cuenta es privada y mínima; se suma si el dueño lo pide |
| better-auth.deleteUser | OPT-OUT | not needed yet: lo hace el admin por SQL (ON DELETE CASCADE/SET NULL ya está en 004) |
| better-auth.listSessions-revokeSessions-ui | OPT-OUT | not needed yet: AUTH-06 se cumple con DELETE en session; UI si el dueño la pide |
| better-auth.multiSession-plugin | OPT-OUT | not needed |
| better-auth.organization-plugin | OPT-OUT | explicitly out of scope: duplicaría nodos y pertenencia (ADR-M2-3; la pertenencia es una arista) |
| better-auth.admin-plugin | OPT-OUT | explicitly out of scope: es_admin + autorizar (D-55); tablas que el repo no autora |
| better-auth.username-plugin | OPT-OUT | explicitly out of scope: el nickname es de la entidad pública, no de la cuenta (D-59) |
| better-auth.twoFactor-passkey | OPT-OUT | not needed yet: sin contraseñas, el factor es el proveedor |
| better-auth.oauthProxy-previews | OPT-OUT | explicitly out of scope: login solo en localhost y producción (Pitfall 8) |
| better-auth.instagram-provider | OPT-OUT | explicitly out of scope: espera el App Review de Meta (Fuera de alcance del CONTEXT) |
| better-auth.genericOAuth-mastodon | OPT-OUT | explicitly out of scope: D-54 lo deja para después |
| better-auth.jwt-bearer-apiKey | OPT-OUT | not needed: Next es la única vía de acceso (D-55) |
| better-auth.cli-generate-migrate | OPT-OUT | explicitly out of scope: el DDL lo gobiernan las migraciones del repo (D-54); generate introspecta una base |
| better-auth.telemetry | OPT-OUT | not needed: apagada de forma explícita si la opción existe |
| google.openid-email-profile | INTEGRATE | (04.2-01) |
| google.prompt-select_account | INTEGRATE | (04.2-01) |
| google.offline-access-refresh-token | OPT-OUT | not needed: no se llama ninguna API de Google después del login |
| google.extra-api-scopes | OPT-OUT | not needed: solo identidad |
| resend.emails-send | INTEGRATE | (04.2-07) fetch POST /emails, sin SDK |
| resend.emails-batch | OPT-OUT | not needed: un email por pedido de link |
| resend.emails-get-cancel-scheduled | OPT-OUT | not needed |
| resend.domains-api | OPT-OUT | not needed: el dueño verifica el dominio en el dashboard (user_setup) |
| resend.audiences-contacts-broadcasts | OPT-OUT | explicitly out of scope: sin avisos por email (D-60, Fuera de alcance) |
| resend.webhooks-delivery-events | OPT-OUT | not needed yet: si hay quejas de links que no llegan, se suma |

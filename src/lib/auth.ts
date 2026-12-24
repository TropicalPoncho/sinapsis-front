// Identidad (D-54): Better Auth 1.7.28 sobre el Pool único, sesión en la base (AUTH-06), identidad = account
// (proveedor + id externo, UNIQUE en 004), nunca el email. La cuenta no es un nodo: nada de acá viaja en la topología.
// Dos formas de entrar (D-68): Google y email con contraseña. Resend solo manda la recuperación (y las invitaciones).
import 'server-only'
import { AsyncLocalStorage } from 'node:async_hooks'
import { headers } from 'next/headers'
import { after } from 'next/server'
import { betterAuth } from 'better-auth'
import { APIError, createAuthMiddleware, getOAuthState } from 'better-auth/api'
import { nextCookies } from 'better-auth/next-js'
import { jwt } from 'better-auth/plugins'
import { mcp } from '@better-auth/mcp'
import { pool } from './db'
import { invitacionValida, tokenDeCallback } from './cuentas/invitacion'
import { enviarEmail } from './cuentas/email'
import { sesionDias } from './cuentas/ajustes'

const esAdminEmail = (email: string) => {
  const admin = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  return !!admin && email.toLowerCase() === admin
}

// El recurso que protege OAuth: el servidor MCP (/api/mcp) de este mismo sitio.
// El respaldo es para compilar sin entorno (CI, build local): el plugin exige una URL absoluta al cargar el módulo.
export const RECURSO_MCP = `${process.env.BETTER_AUTH_URL || 'http://localhost:3000'}/api/mcp`

export const auth = betterAuth({
  database: pool,
  socialProviders: {
    google: { clientId: process.env.GOOGLE_CLIENT_ID!, clientSecret: process.env.GOOGLE_CLIENT_SECRET!, prompt: 'select_account' },
  },
  // Sin verificar el email al registrarse (gastaría un envío): lo que cierra el alta es la invitación (hooks, abajo).
  emailAndPassword: {
    enabled: true,
    // Recuperar cierra las otras sesiones: es la salida si alguien registró tu email con un link de invitación.
    revokeSessionsOnPasswordReset: true,
    // Enviar después de responder (after): la respuesta tarda lo mismo exista o no la cuenta.
    sendResetPassword: async ({ user, url }) => {
      after(async () => {
        await enviarEmail(user.email, 'Tu contraseña de Sinápsis',
          `Poné una contraseña nueva con este link (vence en 1 hora):\n\n${url}\n\nSi no lo pediste, ignorá este mensaje.`)
      })
    },
    // El link llegó al buzón: eso sí prueba el email, y habilita entrar también con Google (no se vincula sin verificar).
    onPasswordReset: async ({ user }) => {
      await pool.query('UPDATE "user" SET "emailVerified" = true WHERE id = $1', [user.id])
    },
  },
  session: { expiresIn: sesionDias * 86400 },
  // El default "memory" es por instancia: inútil en serverless.
  rateLimit: { storage: 'database' },
  onAPIError: { errorURL: '/atelier' },
  telemetry: { enabled: false },
  // El alta con contraseña exige invitación también para ADMIN_EMAIL (D-68): sin verificación, cualquiera podría registrarse
  // como admin. Va antes del endpoint, así tampoco sirve para averiguar qué emails ya tienen cuenta.
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === '/sign-up/email' && !(await invitacionValida(pool, tokenDeCallback(ctx.body?.callbackURL)))) {
        throw new APIError('FORBIDDEN', { code: 'HACE_FALTA_INVITACION', message: 'Hace falta una invitación' })
      }
    }),
  },
  databaseHooks: {
    user: {
      create: {
        // Registro solo por invitación (D-57, AUTH-01): entra ADMIN_EMAIL (arranque, AUTH-05, solo con Google) o quien trae una
        // invitación vigente en el callbackURL del flujo: el body del alta con contraseña, o el estado del OAuth de Google
        // (getOAuthState no está en los docs, A7: por eso better-auth queda fijado en 1.7.28). Solo valida; la invitación se
        // consume en Aceptar (Decisión 1 de 04.2-07).
        before: async (user, ctx) => {
          if (esAdminEmail(user.email)) return
          const cb = ctx?.body?.callbackURL ?? (await getOAuthState())?.callbackURL
          // Con `code`, la vuelta de Google redirige a errorCallbackURL con ?error= en vez de un 403 crudo.
          if (!(await invitacionValida(pool, tokenDeCallback(cb)))) {
            throw new APIError('FORBIDDEN', { code: 'HACE_FALTA_INVITACION', message: 'Hace falta una invitación' })
          }
        },
      },
    },
  },
  // `/token` es del plugin jwt: acá los accesos salen solo por el flujo OAuth, con permiso explícito.
  disabledPaths: ['/token'],
  plugins: [
    jwt({ disableSettingJwtHeader: true }),
    // Claude se registra solo (registro dinámico) y la persona aprueba en /conectar/permitir: registrarse no da acceso a nada.
    mcp({
      loginPage: '/conectar', consentPage: '/conectar/permitir', resource: RECURSO_MCP,
      allowDynamicClientRegistration: true, allowUnauthenticatedClientRegistration: true,
      // Claude Code vuelve a http://localhost y no declara su tipo; con el default 'web' se lo rechazaría. https sigue valiendo.
      clientRegistrationDefaultApplicationType: 'native',
    }),
    nextCookies(), // último plugin (docs)
  ],
})

// Las herramientas MCP llaman a las mismas Server Actions que el Atelier: no hay cookie, la identidad la fija la ruta MCP
// después de verificar el token. Nada más puede escribir acá.
export const comoUsuario = new AsyncLocalStorage<string>()

export async function usuarioId(): Promise<string | null> {
  const porMcp = comoUsuario.getStore()
  if (porMcp) return porMcp
  const sesion = await auth.api.getSession({ headers: await headers() })
  return sesion?.user.id ?? null
}

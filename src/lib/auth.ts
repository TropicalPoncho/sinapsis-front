// Identidad (D-54): Better Auth 1.7.28 sobre el Pool único, sesión en la base (AUTH-06), identidad = account
// (proveedor + id externo, UNIQUE en 004), nunca el email. La cuenta no es un nodo: nada de acá viaja en la topología.
// Dos proveedores: Google y el link por email (magicLink, enviado con Resend por fetch, sin SDK).
import 'server-only'
import { headers } from 'next/headers'
import { after } from 'next/server'
import { betterAuth } from 'better-auth'
import { APIError, getOAuthState } from 'better-auth/api'
import { magicLink } from 'better-auth/plugins'
import { nextCookies } from 'better-auth/next-js'
import { pool } from './db'
import { invitacionValida, tokenDeCallback } from './cuentas/invitacion'
import { linkLoginHoras, sesionDias } from './cuentas/ajustes'

const esAdminEmail = (email: string) => {
  const admin = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  return !!admin && email.toLowerCase() === admin
}

// Quién recibe un link por email (Pitfall 2): una cuenta que ya existe, el admin, o alguien con una invitación vigente en el
// callbackURL. Al resto no se le manda nada y la respuesta HTTP es la misma (sin enumeración, T-04.2-26).
async function puedeRecibirLink(email: string, callbackURL: unknown): Promise<boolean> {
  if (esAdminEmail(email)) return true
  const { rowCount } = await pool.query('SELECT 1 FROM "user" WHERE lower(email) = lower($1)', [email])
  return !!rowCount || invitacionValida(pool, tokenDeCallback(callbackURL))
}

async function enviarLink(email: string, url: string) {
  const clave = process.env.RESEND_API_KEY
  if (!clave) {
    // ponytail: sin clave y fuera de producción, el link va a la consola del servidor para probar el cierre por invitación sin
    // credenciales (Decisión 4 de 04.2-07). Es el único lugar donde un link de entrada se loguea. Techo: quien lea la consola del
    // servidor de desarrollo entra como cualquiera. Salida: borrar esta rama cuando haya una clave de prueba de Resend en desarrollo.
    if (process.env.NODE_ENV !== 'production') console.log('[magic link]', email, url)
    else console.error('sendMagicLink: falta RESEND_API_KEY')
    return
  }
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${clave}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.MAIL_FROM,
        to: email,
        subject: 'Tu link para entrar a Sinápsis',
        text: `Entrá a Sinápsis con este link (vence en ${linkLoginHoras} horas):\n\n${url}\n\nSi no lo pediste, ignorá este mensaje.`,
      }),
    })
    // Decisión 5 de 04.2-07: un fallo de Resend se loguea y se responde igual que un éxito (la no-enumeración gana).
    if (!r.ok) console.error('sendMagicLink', r.status)
  } catch (e) {
    console.error('sendMagicLink', e)
  }
}

export const auth = betterAuth({
  database: pool,
  socialProviders: {
    google: { clientId: process.env.GOOGLE_CLIENT_ID!, clientSecret: process.env.GOOGLE_CLIENT_SECRET!, prompt: 'select_account' },
  },
  session: { expiresIn: sesionDias * 86400 },
  // El default "memory" es por instancia: inútil en serverless.
  rateLimit: { storage: 'database' },
  onAPIError: { errorURL: '/atelier' },
  telemetry: { enabled: false },
  databaseHooks: {
    user: {
      create: {
        // Registro solo por invitación (D-57, AUTH-01): entra ADMIN_EMAIL (arranque, AUTH-05) o quien trae una invitación vigente
        // en el callbackURL del flujo: la query de la verificación del link por email, o el estado del OAuth de Google
        // (getOAuthState no está en los docs, A7: por eso better-auth queda fijado en 1.7.28). Solo valida; la invitación se
        // consume en Aceptar (Decisión 1 de 04.2-07).
        before: async (user, ctx) => {
          if (esAdminEmail(user.email)) return
          const cb = ctx?.query?.callbackURL ?? (await getOAuthState())?.callbackURL
          // Con `code`, la verificación del link por email redirige a errorCallbackURL con ?error= en vez de un 403 crudo.
          if (!(await invitacionValida(pool, tokenDeCallback(cb)))) {
            throw new APIError('FORBIDDEN', { code: 'HACE_FALTA_INVITACION', message: 'Hace falta una invitación' })
          }
        },
      },
    },
  },
  plugins: [
    magicLink({
      storeToken: 'hashed',
      expiresIn: linkLoginHoras * 3600,
      // Decidir y enviar después de responder (after): la respuesta tarda lo mismo exista o no la cuenta, sin oráculo de tiempo.
      sendMagicLink: ({ email, url }, ctx) => {
        const cb = ctx?.body?.callbackURL
        after(async () => { if (await puedeRecibirLink(email, cb)) await enviarLink(email, url) })
      },
    }),
    nextCookies(), // último plugin (docs)
  ],
})

export async function usuarioId(): Promise<string | null> {
  const sesion = await auth.api.getSession({ headers: await headers() })
  return sesion?.user.id ?? null
}

// Identidad (D-54): Better Auth 1.7.28 sobre el Pool único, sesión en la base (AUTH-06), identidad = account
// (proveedor + id externo, UNIQUE en 004), nunca el email. La cuenta no es un nodo: nada de acá viaja en la topología.
import 'server-only'
import { headers } from 'next/headers'
import { betterAuth } from 'better-auth'
import { APIError } from 'better-auth/api'
import { nextCookies } from 'better-auth/next-js'
import { pool } from './db'

export const auth = betterAuth({
  database: pool,
  socialProviders: {
    google: { clientId: process.env.GOOGLE_CLIENT_ID!, clientSecret: process.env.GOOGLE_CLIENT_SECRET!, prompt: 'select_account' },
  },
  // El default "memory" es por instancia: inútil en serverless.
  rateLimit: { storage: 'database' },
  onAPIError: { errorURL: '/panel' },
  telemetry: { enabled: false },
  databaseHooks: {
    user: {
      create: {
        // Registro solo por invitación (D-57, AUTH-01). Hoy entra solo ADMIN_EMAIL (arranque del admin, AUTH-05);
        // las invitaciones se suman a este mismo hook en 04.2-07.
        before: async (user) => {
          const admin = process.env.ADMIN_EMAIL?.trim().toLowerCase()
          if (!admin || user.email.toLowerCase() !== admin) throw new APIError('FORBIDDEN', { message: 'Hace falta una invitación' })
        },
      },
    },
  },
  plugins: [nextCookies()], // último plugin (docs)
})

export async function usuarioId(): Promise<string | null> {
  const sesion = await auth.api.getSession({ headers: await headers() })
  return sesion?.user.id ?? null
}

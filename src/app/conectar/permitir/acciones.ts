'use server'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { auth } from '../../../lib/auth'

export async function responder(formData: FormData) {
  const r = await auth.api.oauth2Consent({
    body: { accept: formData.get('respuesta') === 'si', oauth_query: String(formData.get('pedido') ?? '') },
    headers: await headers(),
  }) as { url?: string; redirect_uri?: string }
  redirect(r.url ?? r.redirect_uri ?? '/')
}

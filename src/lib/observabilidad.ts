// Lo que sale hacia Sentry y Vercel no lleva datos personales: ni tokens de invitación o de login (dan acceso) ni emails.
export function limpiar<T>(dato: T): T {
  return JSON.parse(
    JSON.stringify(dato)
      .replace(/(invitacion(?:\/|%2F))(?!\[)[^/?#&"'\\\s%]+/gi, '$1[token]')
      .replace(/(token(?:=|%3D))[^&#"'\\\s%]+/gi, '$1[token]')
      .replace(/[\w.+-]+(?:@|%40)[\w-]+(?:\.[\w-]+)+/g, '[email]'),
  )
}

type Evento = { user?: unknown; request?: { cookies?: unknown; headers?: unknown; data?: unknown } }

// Sin DSN no se envía nada. Sin trazas: solo errores (entra en el plan gratis).
export const opcionesSentry = {
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? 'local',
  sendDefaultPii: false,
  beforeSend<E extends Evento>(evento: E): E {
    delete evento.user
    if (evento.request) {
      delete evento.request.cookies
      delete evento.request.headers
      delete evento.request.data
    }
    return limpiar(evento)
  },
  beforeBreadcrumb<B>(miga: B): B {
    return limpiar(miga)
  },
}

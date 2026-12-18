// El único envío de correo (D-68): Resend por fetch, sin SDK. Solo lo usan la recuperación de contraseña y las invitaciones.
// `cupo` es el 429 de Resend (tope diario o por segundo): quien manda en tanda corta ahí.
export type Envio = 'ok' | 'cupo' | 'error'

export async function enviarEmail(para: string, asunto: string, texto: string): Promise<Envio> {
  const clave = process.env.RESEND_API_KEY
  if (!clave) {
    // ponytail: sin clave y fuera de producción el correo (con su link) va a la consola del servidor, para probar sin
    // credenciales. Es el único lugar donde un link se loguea. Salida: una clave de prueba de Resend en desarrollo.
    if (process.env.NODE_ENV !== 'production') { console.log('[email]', para, asunto, '\n' + texto); return 'ok' }
    console.error('enviarEmail: falta RESEND_API_KEY')
    return 'error'
  }
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${clave}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.MAIL_FROM, to: para, subject: asunto, text: texto }),
    })
    if (r.ok) return 'ok'
    console.error('enviarEmail', r.status)
    return r.status === 429 ? 'cupo' : 'error'
  } catch (e) {
    console.error('enviarEmail', e)
    return 'error'
  }
}

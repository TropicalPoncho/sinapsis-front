'use client'

// Un error de render que llega a la raíz no pasa por window.onerror: se reporta acá.
import * as Sentry from '@sentry/nextjs'
import { useEffect } from 'react'

export default function ErrorGlobal({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    Sentry.captureException(error)
  }, [error])
  return (
    <html lang="es">
      <body>
        <p>Algo falló. Recargá la página.</p>
      </body>
    </html>
  )
}

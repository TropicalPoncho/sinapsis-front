// Errores del servidor a Sentry: los no atrapados (onRequestError) y los que las rutas y acciones ya loguean con console.error.
import * as Sentry from '@sentry/nextjs'
import { opcionesSentry } from './lib/observabilidad'

export function register() {
  Sentry.init({ ...opcionesSentry, integrations: [Sentry.captureConsoleIntegration({ levels: ['error'] })] })
}

export const onRequestError = Sentry.captureRequestError

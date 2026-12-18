// Errores del navegador a Sentry. Next lo carga antes de la app.
import * as Sentry from '@sentry/nextjs'
import { opcionesSentry } from './lib/observabilidad'

Sentry.init({ ...opcionesSentry, integrations: [Sentry.captureConsoleIntegration({ levels: ['error'] })] })

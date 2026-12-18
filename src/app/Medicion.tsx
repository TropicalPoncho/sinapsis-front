'use client'

// Visitas (Web Analytics) y velocidad real por dispositivo (Speed Insights) de Vercel, sin cookies y con las URLs limpias.
import { Analytics } from '@vercel/analytics/next'
import { SpeedInsights } from '@vercel/speed-insights/next'
import { limpiar } from '../lib/observabilidad'

export default function Medicion() {
  return (
    <>
      <Analytics beforeSend={limpiar} />
      <SpeedInsights beforeSend={limpiar} />
    </>
  )
}

import type { Metadata } from 'next'
import Legal from '../Legal'
import { sesionDias } from '../../lib/cuentas/ajustes'

export const metadata: Metadata = { title: 'Privacidad — Sinápsis' }

export default function Privacidad() {
  return (
    <Legal titulo="Privacidad">
      <p>Sinápsis es un proyecto de Tropical Poncho, que es responsable de los datos que se describen acá.</p>
      <h2>Qué es público</h2>
      <p>Lo que se muestra en la red: nombres, obras, eventos, agrupaciones, sus fichas y quién colaboró con quién. Cualquiera puede verlo sin tener cuenta.</p>
      <h2>Qué guardamos de tu cuenta (no es público)</h2>
      <ul>
        <li>Tu email, el nombre que escribas al crear la cuenta y, si la usás, tu contraseña cifrada (no la podemos leer).</li>
        <li>El email al que te invitamos, aunque todavía no tengas cuenta.</li>
        <li>De cada sesión: dirección IP y navegador. La sesión vence a los {sesionDias} días sin usarla.</li>
        <li>Qué nodos podés editar y las invitaciones y solicitudes que hagas.</li>
      </ul>
      <p>Usamos una sola cookie, la que mantiene tu sesión iniciada. No usamos cookies de publicidad ni vendemos datos.</p>
      <h2>Medición y errores</h2>
      <p>Medimos visitas y velocidad de carga (sin cookies) y registramos errores con datos del dispositivo y el navegador, para arreglarlos. Antes de enviarlos les quitamos emails y códigos de acceso.</p>
      <h2>Quiénes procesan datos</h2>
      <p>Usamos proveedores que pueden estar fuera de tu país: Vercel (alojamiento y medición), Neon (base de datos), Resend (envío de emails) y Sentry (errores). Algunas imágenes se cargan desde Imgur y los videos desde YouTube, que reciben tu dirección IP al mostrarlos.</p>
      <h2>Tus derechos</h2>
      <p>Podés pedir ver, corregir o borrar tus datos escribiendo al contacto de abajo (ley 25.326 de Protección de Datos Personales). La Agencia de Acceso a la Información Pública es el órgano de control y atiende reclamos.</p>
      <h2>¿Aparecés en la red sin tener cuenta?</h2>
      <p>Si un nodo te nombra a vos o a tu obra y querés corregirlo o que lo saquemos, escribinos.</p>
    </Legal>
  )
}

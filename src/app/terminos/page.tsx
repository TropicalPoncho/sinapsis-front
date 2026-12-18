import type { Metadata } from 'next'
import Legal from '../Legal'

export const metadata: Metadata = { title: 'Términos y condiciones — Sinápsis' }

export default function Terminos() {
  return (
    <Legal titulo="Términos y condiciones">
      <p>Sinápsis es una red de creadxrs y obra colectiva, a cargo de Tropical Poncho. Usar tu cuenta implica aceptar estos términos.</p>
      <h2>Cuenta</h2>
      <p>Se entra con invitación y hay que tener 18 años o más. Sos responsable de lo que se haga desde tu cuenta; no compartas tus links de acceso.</p>
      <h2>Lo que publicás</h2>
      <ul>
        <li>Publicá solo obras, imágenes y datos que tengas derecho a mostrar.</li>
        <li>Cargá a otras personas solo si la colaboración es real y no expongas datos privados de nadie.</li>
        <li>Nada ilegal, discriminatorio, violento, sexual explícito ni engañoso.</li>
      </ul>
      <p>Tus obras siguen siendo tuyas. Nos das permiso para mostrarlas, junto con tu nombre y tus vínculos, dentro de Sinápsis.</p>
      <h2>Qué podemos hacer</h2>
      <p>Podemos corregir u ocultar contenido y suspender cuentas que no cumplan esto, o ante el reclamo de la persona afectada.</p>
      <h2>El servicio</h2>
      <p>Sinápsis está en desarrollo y se ofrece como está: puede cambiar, fallar o dejar de funcionar. Guardá tus propias copias de tu obra.</p>
      <h2>Cambios y ley aplicable</h2>
      <p>Si estos términos cambian, actualizamos la fecha de arriba. Rigen las leyes de la República Argentina.</p>
    </Legal>
  )
}

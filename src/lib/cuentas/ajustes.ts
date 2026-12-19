// Ajustes de cuentas: el único lugar donde se cambian las duraciones. El vencimiento real y los textos que lo nombran salen de acá.
export const sesionDias = 7 // cuánto sigue iniciada la sesión sin volver a entrar
export const invitacionDias = 30 // link de invitación a un nodo (un solo uso)

// Cuánto puede crear una cuenta en 24 horas (el admin no tiene tope).
export const limitesPorDia = {
  nodos: 20,
  solicitudes: 30, // vínculos hacia nodos ajenos
  invitaciones: 20,
  reclamos: 5,
}

// Se publica en /privacidad y /terminos.
export const contactoPublico = 'ramacerratto@gmail.com'

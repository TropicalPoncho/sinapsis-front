// El CSV de invitaciones: `nodo,email` por línea (nodo = nickname o id), con `,` o `;`, encabezado opcional. Puro, con test.
// ponytail: sin comillas ni comas dentro de un campo (ni nicknames, ids o emails las llevan). Salida: un parser de CSV.
export type Fila = { nodo: string; email: string; linea: number }
export type Rechazo = { linea: number; motivo: string }

const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/
export const MAX_FILAS = 2000

export const emailValido = (e: string) => e.length <= 254 && EMAIL.test(e)

export function leerCsv(texto: string): { validas: Fila[]; rechazadas: Rechazo[] } {
  const validas: Fila[] = []
  const rechazadas: Rechazo[] = []
  const vistos = new Set<string>()
  texto.replace(/^\uFEFF/, '').split(/\r?\n/).forEach((cruda, i) => {
    const linea = i + 1
    if (!cruda.trim()) return
    const [nodo = '', email = '', ...resto] = cruda.split(/[,;]/).map((c) => c.trim().replace(/^"(.*)"$/, '$1').trim())
    if (i === 0 && email.toLowerCase() === 'email') return
    if (!email) return // nodo sin email: no hay nada que cargar (la planilla puede venir a medio llenar)
    const clave = nodo.replace(/^@/, '')
    if (resto.some(Boolean)) rechazadas.push({ linea, motivo: 'tiene más de dos columnas' })
    else if (!clave) rechazadas.push({ linea, motivo: 'falta el nodo' })
    else if (!emailValido(email)) rechazadas.push({ linea, motivo: 'email inválido' })
    else if (vistos.has(clave)) rechazadas.push({ linea, motivo: 'nodo repetido' })
    else if (validas.length >= MAX_FILAS) rechazadas.push({ linea, motivo: `más de ${MAX_FILAS} filas` })
    else { vistos.add(clave); validas.push({ nodo: clave, email: email.toLowerCase(), linea }) }
  })
  return { validas, rechazadas }
}

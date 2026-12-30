// Qué se pide al crear cada cosa. Un solo flujo (app/atelier/crear) y una fila por tipo: sumar un tipo es sumar una fila.
// Puro (sin Next ni base) para que node --test lo cargue.
export type Tipo = 'evento' | 'obra' | 'serie'

export interface FichaTipo {
  nodeType: 'EVENTO' | 'OBRA' | 'AGRUPACION'
  titulo: string; nombre: string; subtipo: string
  pasos: readonly ('datos' | 'gente' | 'obras' | 'entradas')[]
  horario: boolean; lugar: boolean; disciplina: boolean
  imagen: string | null // cómo se llama la imagen que se sube; null = ese tipo no tiene galería
}

export const TIPOS_CREAR: Record<Tipo, FichaTipo> = {
  evento: { nodeType: 'EVENTO', titulo: 'evento', nombre: 'Nombre del evento', subtipo: 'fiesta', pasos: ['datos', 'gente', 'entradas'], horario: true, lugar: true, disciplina: false, imagen: 'flyer' },
  obra: { nodeType: 'OBRA', titulo: 'obra', nombre: 'Nombre de la obra', subtipo: '', pasos: ['datos', 'gente'], horario: false, lugar: false, disciplina: true, imagen: 'imagen' },
  serie: { nodeType: 'AGRUPACION', titulo: 'serie', nombre: 'Nombre de la serie', subtipo: 'serie', pasos: ['datos', 'obras'], horario: false, lugar: false, disciplina: false, imagen: null },
}
export const NOMBRE_PASO = { datos: 'Lo básico', gente: 'Gente', obras: 'Obras', entradas: 'Entradas' } as const

// Qué hizo cada quien: la persona es el origen del vínculo y lo que se crea, el destino.
export const HIZO = [['COLABORO_EN', 'Participa'], ['PRODUJO', 'Produce'], ['CORREALIZO', 'Coproduce'], ['REGISTRO', 'Registra']] as const

export const soloDigitos = (t: string) => t.replace(/\D/g, '')
// Un teléfono internacional: de 8 a 15 dígitos (E.164), sin el 00 ni el +.
export const telefonoOk = (t: string) => /^\d{8,15}$/.test(soloDigitos(t))
export const linkWhatsApp = (telefono: string, mensaje: string) =>
  `https://wa.me/${soloDigitos(telefono)}${mensaje.trim() ? `?text=${encodeURIComponent(mensaje.trim())}` : ''}`

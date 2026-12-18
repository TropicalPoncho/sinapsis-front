// Estilo único del panel: fondo opaco, Gotham para todo (Briller queda para los títulos de la red).
export const CAMPO = 'w-full rounded-lg border border-[#33333b] bg-[#17171b] px-3 py-2 text-sm text-white disabled:opacity-40'
export const ETIQUETA = 'flex flex-col gap-1 text-xs text-white/65'
export const BOTON = 'self-start rounded-lg bg-white px-5 py-2 text-sm text-black disabled:opacity-50'
export const ACCION = 'rounded-lg border border-[#33333b] px-3 py-1 text-sm hover:bg-[#222229]'
export const FILA = 'flex flex-wrap items-center justify-between gap-3 border-b border-[#222228] py-3 text-sm'
export const NOMBRE_TIPO: Record<string, string> = { ENTIDAD: 'Entidad', OBRA: 'Obra', EVENTO: 'Evento', AGRUPACION: 'Agrupación' }
// En pantalla se lee en palabras; el valor que viaja y se guarda sigue siendo el de tipo_vinculo.
export const NOMBRE_VINCULO: Record<string, string> = {
  COMPONE: 'Compone', COLABORO_EN: 'Colaboró en', CORREALIZO: 'Correalizó', PRODUJO: 'Produjo', INTEGRA: 'Integra',
  INSPIRO: 'Inspiró', REGISTRO: 'Registró', SUCEDE_EN: 'Sucede en', PRECEDE: 'Precede',
}

// La tarjeta de entrada (login, alta y recuperación).
export const CAMPO_ENTRADA = 'h-10 rounded-lg border border-white/10 bg-white/5 px-3 text-white transition-colors focus:border-white/40 focus:bg-white/10'
export const BOTON_ENTRADA = 'boton-barrido flex h-10 w-full items-center justify-center gap-2 rounded-lg text-sm transition-transform hover:scale-[1.02] active:scale-[0.98] motion-reduce:transform-none'
export const ETIQUETA_ENTRADA = 'flex flex-col gap-1 text-sm text-white/70'

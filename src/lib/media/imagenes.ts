// Reglas de las imágenes subidas, sin imports: lo cargan la ficha, el panel, las acciones y node --test.
export const PREFIJO = 'subidas/'
export const LIMITES = {
  bytes: 5 * 1024 * 1024,
  porNodo: 12,
  tipos: { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as Record<string, Ext>,
}
export type Ext = 'jpg' | 'png' | 'webp'

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const ascii = (b: Uint8Array, desde: number, hasta: number) => String.fromCharCode(...b.subarray(desde, hasta))

// El tipo real, por los primeros bytes. SVG y GIF quedan afuera a propósito.
export const firma = (b: Uint8Array): Ext | null =>
  b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'jpg'
  : PNG.every((x, i) => b[i] === x) ? 'png'
  : ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP' ? 'webp'
  : null

export const claveNueva = (ext: Ext) => `${PREFIJO}${crypto.randomUUID()}.${ext}`
// La misma forma que el CHECK imagenes_clave_forma de 009.
export const claveOk = (c: unknown): c is string => typeof c === 'string' && /^subidas\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(c)

// ponytail: dos orígenes según el prefijo (D-65): lo subido va al bucket, el resto a public/. Salida: mover public/ al bucket
// y dejar una sola base. NEXT_PUBLIC_MEDIA_BASE va escrito literal para que Next lo incruste en el cliente.
export const urlDeAsset = (clave: string, base = process.env.NEXT_PUBLIC_MEDIA_BASE): string =>
  clave.startsWith(PREFIJO) && base ? base.replace(/\/?$/, '/') + clave : '/' + clave

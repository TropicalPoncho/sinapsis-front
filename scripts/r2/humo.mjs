// Prueba contra el bucket configurado: sube, lee, lee en público y borra un PNG mínimo. Lo corre el dueño:
// node --env-file=.env.local --experimental-strip-types scripts/r2/humo.mjs
import { borrar, leer, presignarPut, r2Configurado } from '../../src/lib/media/r2.ts'
import { claveNueva, firma, urlDeAsset } from '../../src/lib/media/imagenes.ts'

if (!r2Configurado()) throw new Error('Faltan variables de R2 (ver 04.3-RUNBOOK.md)')
const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82])
const clave = claveNueva('png')
let mal = 0
const paso = (nombre, ok) => { console.log(`${ok ? 'ok   ' : 'FALLA'} ${nombre}`); if (!ok) mal++ }
const subir = async (bytes, cuerpo) => fetch(await presignarPut(clave, 'image/png', bytes), {
  method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: cuerpo,
})
try {
  // El stub no valida firmas: este paso solo dice algo contra R2.
  if (!process.env.R2_ENDPOINT) paso('rechaza un cuerpo más largo que el firmado', !(await subir(png.length, new Uint8Array(png.length + 1))).ok)
  paso('sube con la URL firmada', (await subir(png.length, png)).ok)
  const o = await leer(clave)
  paso('lee tamaño y firma', o?.total === png.length && firma(o.bytes) === 'png')
  paso('se ve por la URL pública', (await fetch(urlDeAsset(clave))).ok)
  // CORS: el navegador sube con PUT y la neurona pide la imagen en modo CORS. El stub no tiene la regla del bucket.
  for (const origin of ['http://localhost:3000', 'https://sinapsis.tropicalponcho.art']) {
    const pre = await fetch(await presignarPut(clave, 'image/png', png.length), {
      method: 'OPTIONS', headers: { origin, 'access-control-request-method': 'PUT', 'access-control-request-headers': 'content-type' },
    })
    const get = await fetch(urlDeAsset(clave), { headers: { origin } })
    const permite = (r) => ['*', origin].includes(r.headers.get('access-control-allow-origin'))
    paso(`CORS de subida para ${origin}`, pre.ok && permite(pre))
    paso(`CORS de lectura para ${origin}`, get.ok && permite(get))
  }
} finally {
  await borrar(clave)
  paso('borra', (await leer(clave)) === null)
}
process.exit(mal ? 1 : 0)

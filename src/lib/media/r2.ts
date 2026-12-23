// R2 por su API S3. Solo lo importan archivos 'use server' y scripts: las variables no llevan NEXT_PUBLIC_, así que no llegan
// al cliente. Sin `server-only` para que node --test y los scripts del dueño lo carguen. No loguea claves ni URLs firmadas.
import { AwsClient } from 'aws4fetch'

const env = () => process.env
// R2_ENDPOINT apunta al stub local; sin él, el R2 real de la cuenta.
const urlDe = (clave: string) =>
  `${env().R2_ENDPOINT || `https://${env().R2_ACCOUNT_ID}.r2.cloudflarestorage.com`}/${env().R2_BUCKET}/${clave}`
// retries 0: el default de aws4fetch es 10 con espera creciente, demasiado para una Server Action.
const cliente = () => new AwsClient({
  accessKeyId: env().R2_ACCESS_KEY_ID!, secretAccessKey: env().R2_SECRET_ACCESS_KEY!, service: 's3', region: 'auto', retries: 0,
})

export const r2Configurado = () => !!(env().R2_ACCESS_KEY_ID && env().R2_SECRET_ACCESS_KEY && env().R2_BUCKET
  && env().NEXT_PUBLIC_MEDIA_BASE && (env().R2_ENDPOINT || env().R2_ACCOUNT_ID))

// PUT firmado por 120 s con content-type y content-length dentro de la firma (D-63).
export async function presignarPut(clave: string, tipo: string, bytes: number): Promise<string> {
  const req = new Request(`${urlDe(clave)}?X-Amz-Expires=120`, {
    method: 'PUT', headers: { 'Content-Type': tipo, 'Content-Length': String(bytes) },
  })
  return (await cliente().sign(req, { aws: { signQuery: true, allHeaders: true } })).url
}

// Un solo GET de rango: tamaño total, tipo y los primeros 12 bytes. null si no está.
export async function leer(clave: string): Promise<{ total: number; tipo: string; bytes: Uint8Array } | null> {
  const r = await cliente().fetch(urlDe(clave), { headers: { Range: 'bytes=0-11' } })
  if (r.status === 404) return null
  if (r.status !== 206 && r.status !== 200) throw new Error(`R2 GET ${r.status}`)
  const total = Number(r.status === 206 ? r.headers.get('content-range')?.split('/')[1] : r.headers.get('content-length'))
  return { total, tipo: r.headers.get('content-type') ?? '', bytes: new Uint8Array(await r.arrayBuffer()).subarray(0, 12) }
}

export async function borrar(clave: string): Promise<void> {
  const r = await cliente().fetch(urlDe(clave), { method: 'DELETE' })
  if (!r.ok && r.status !== 404) throw new Error(`R2 DELETE ${r.status}`)
}

// Todo lo que hay bajo subidas/, con su fecha: para el barrido de huérfanas.
export async function listar(): Promise<{ clave: string; modificada: Date }[]> {
  const salida: { clave: string; modificada: Date }[] = []
  let sigue = ''
  do {
    const r = await cliente().fetch(`${urlDe('')}?list-type=2&prefix=subidas%2F${sigue && `&continuation-token=${encodeURIComponent(sigue)}`}`)
    if (!r.ok) throw new Error(`R2 LIST ${r.status}`)
    const xml = await r.text()
    for (const [, c] of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
      salida.push({ clave: /<Key>(.*?)<\/Key>/.exec(c)![1], modificada: new Date(/<LastModified>(.*?)<\/LastModified>/.exec(c)![1]) })
    }
    sigue = /<NextContinuationToken>(.*?)<\/NextContinuationToken>/.exec(xml)?.[1] ?? ''
  } while (sigue)
  return salida
}

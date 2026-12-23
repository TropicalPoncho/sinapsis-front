// S3 en memoria para desarrollar y recorrer sin bucket real: node scripts/r2/stub.mjs
// ponytail: no valida firmas ni vencimientos; lo real lo prueba scripts/r2/humo.mjs contra el bucket.
import { createServer } from 'node:http'

const objetos = new Map()
createServer(async (req, res) => {
  const clave = new URL(req.url, 'http://x').pathname
  res.setHeader('Access-Control-Allow-Origin', '*')
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Methods': 'GET, HEAD, PUT, DELETE', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '600',
    }).end()
  } else if (req.method === 'PUT') {
    const partes = []
    for await (const p of req) partes.push(p)
    objetos.set(clave, { cuerpo: Buffer.concat(partes), tipo: req.headers['content-type'] ?? '', cuando: new Date() })
    res.writeHead(200).end()
  } else if (req.method === 'DELETE') {
    objetos.delete(clave)
    res.writeHead(204).end()
  } else if (req.url.includes('list-type=2')) {
    const [, bucket] = clave.split('/')
    const filas = [...objetos].filter(([k]) => k.startsWith(`/${bucket}/`))
      .map(([k, o]) => `<Contents><Key>${k.slice(bucket.length + 2)}</Key><LastModified>${o.cuando.toISOString()}</LastModified></Contents>`)
    res.writeHead(200, { 'Content-Type': 'application/xml' }).end(`<ListBucketResult>${filas.join('')}</ListBucketResult>`)
  } else {
    const o = objetos.get(clave)
    if (!o) return res.writeHead(404).end()
    const r = /^bytes=(\d+)-(\d+)$/.exec(req.headers.range ?? '')
    const cuerpo = r ? o.cuerpo.subarray(+r[1], +r[2] + 1) : o.cuerpo
    res.writeHead(r ? 206 : 200, {
      'Content-Type': o.tipo, 'Content-Length': cuerpo.length,
      ...(r && { 'Content-Range': `bytes ${r[1]}-${+r[1] + cuerpo.length - 1}/${o.cuerpo.length}` }),
    }).end(req.method === 'HEAD' ? undefined : cuerpo)
  }
}).listen(Number(process.env.STUB_PORT ?? 9000), () => console.log('stub S3 listo'))

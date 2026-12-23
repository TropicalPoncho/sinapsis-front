// Recorrido de punta a punta de las imágenes contra el stub y una base descartable (nunca R2 ni Neon).
// PLAYWRIGHT=<ruta a node_modules/playwright> node scripts/r2/recorrido.mjs
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { connect } from 'node:net'
import pg from 'pg'

if (!process.env.PLAYWRIGHT) throw new Error('Seteá PLAYWRIGHT con la ruta a node_modules/playwright')
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT)

const APP = 'http://localhost:3100'
const MEDIA = 'http://localhost:9000/prueba/'
const ADMIN_DB = 'postgres://sinapsis:sinapsis@localhost:5432/postgres'
const DB = 'postgres://sinapsis:sinapsis@localhost:5432/sinapsis_prueba'
const env = {
  ...process.env, DATABASE_URL: DB, BETTER_AUTH_SECRET: randomBytes(32).toString('hex'), BETTER_AUTH_URL: APP,
  ADMIN_EMAIL: 'admin@prueba.local', RESEND_API_KEY: '', GOOGLE_CLIENT_ID: 'falsa', GOOGLE_CLIENT_SECRET: 'falsa',
  R2_ENDPOINT: 'http://localhost:9000', R2_BUCKET: 'prueba', R2_ACCESS_KEY_ID: 'falsa', R2_SECRET_ACCESS_KEY: 'falsa', R2_ACCOUNT_ID: '',
  NEXT_PUBLIC_MEDIA_BASE: MEDIA, TOPOLOGIA_FIXTURE: '',
}

const ocupado = (port) => new Promise((ok) => {
  const s = connect(port, 'localhost')
  s.on('connect', () => { s.destroy(); ok(true) }).on('error', () => ok(false))
})
const sql = async (url, texto, valores) => {
  const c = new pg.Client({ connectionString: url })
  await c.connect()
  try { return (await c.query(texto, valores)).rows } finally { await c.end() }
}
const esperar = async (f, ms = 90000) => {
  for (const fin = Date.now() + ms; Date.now() < fin; await new Promise((r) => setTimeout(r, 500))) if (await f().catch(() => false)) return
  throw new Error('tiempo agotado')
}

for (const p of [3100, 9000]) if (await ocupado(p)) throw new Error(`El puerto ${p} está ocupado`)

const hijos = []
const puntos = []
let browser
const punto = (nombre, ok) => { puntos.push(ok); console.log(`${ok ? 'ok   ' : 'FALLA'} ${nombre}`) }
try {
  await sql(ADMIN_DB, 'DROP DATABASE IF EXISTS sinapsis_prueba WITH (FORCE)')
  await sql(ADMIN_DB, 'CREATE DATABASE sinapsis_prueba')
  for (const a of [['db/migrate.mjs'], ['--experimental-strip-types', 'scripts/migracion/importar.ts']]) {
    execFileSync('node', a, { env, stdio: 'pipe' })
  }
  hijos.push(spawn('node', ['scripts/r2/stub.mjs'], { env, stdio: 'ignore' }))
  hijos.push(spawn('node', ['node_modules/next/dist/bin/next', 'dev', '--turbopack', '-p', '3100'], { env, stdio: 'ignore' }))
  await esperar(async () => (await fetch(`${APP}/api/topologia`)).ok)

  const [obra] = await sql(DB, `SELECT id, slug FROM nodos WHERE node_type = 'OBRA' AND thumb IS NULL AND borrado_en IS NULL ORDER BY id LIMIT 1`)
  // Alta por invitación (D-68): la crea un admin de prueba y la usa quien va a subir, que queda sin es_admin.
  await sql(DB, `INSERT INTO "user" (id, name, email, "emailVerified", es_admin) VALUES ('admin-prueba', 'Admin', 'admin@prueba.local', true, true)`)
  const token = randomBytes(32).toString('base64url')
  await sql(DB, `INSERT INTO invitaciones (token_hash, nodo_id, rol, creada_por, vence_en) VALUES ($1, $2, 'dueñx', 'admin-prueba', now() + interval '1 day')`,
    [createHash('sha256').update(token).digest('hex'), obra.id])

  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const reales = []
  page.on('request', (r) => { if (/r2\.(cloudflarestorage\.com|dev)/.test(new URL(r.url()).hostname)) reales.push(r.url()) })
  const alta = await page.request.post(`${APP}/api/auth/sign-up/email`, {
    headers: { origin: APP },
    data: { email: 'duenx@prueba.local', name: 'Duenx', password: randomBytes(12).toString('hex'), callbackURL: `/invitacion/${token}` },
  })
  const [uno] = await sql(DB, `SELECT id, es_admin FROM "user" WHERE email = 'duenx@prueba.local'`)
  await sql(DB, `INSERT INTO permisos (usuario_id, nodo_id, rol, otorgado_por) VALUES ($1, $2, 'dueñx', 'admin-prueba')`, [uno.id, obra.id])
  punto('1. dueñx se registra por invitación y queda sin es_admin', alta.ok() && uno.es_admin === false)

  const foto = `public/obras/${readdirSync('public/obras').find((f) => f.endsWith('.png'))}`
  const aviso = page.locator('section p[aria-live]')
  const subir = async (archivo) => {
    // Antes de hidratar, el cambio del input se pierde.
    await page.waitForFunction(() => Object.keys(document.querySelector('input[type=file]') ?? {}).some((k) => k.startsWith('__reactProps')), null, { timeout: 90000 })
    await page.locator('input[type=file]').setInputFiles(archivo)
    await esperar(async () => !['', 'Subiendo…'].includes((await aviso.textContent()) ?? ''))
    return aviso.textContent()
  }
  await page.goto(`${APP}/atelier?nodo=${obra.id}&solapa=ficha`)
  await page.waitForLoadState('networkidle')
  const dicho = await subir(foto)
  const filas = await sql(DB, 'SELECT clave, subida_por FROM imagenes WHERE nodo_id = $1', [obra.id])
  const clave = filas[0]?.clave
  punto(`2. sube un PNG (${dicho})`, dicho === 'Imagen guardada' && filas.length === 1 && filas[0].subida_por === uno.id
    && /^subidas\/.+\.png$/.test(clave) && (await fetch(MEDIA + clave)).ok)

  const detalle = await (await fetch(`${APP}/api/nodo/${obra.id}`)).json()
  punto('3. /api/nodo trae la subida en la galería', detalle.bloques?.find((b) => b.tipo === 'galeria')?.imagenes[0]?.thumb === clave)

  await page.goto(`${APP}/obra/${obra.slug}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
  const img = page.locator(`img[src="${MEDIA}${clave}"]`)
  let ancho = 0
  try {
    await page.getByRole('button', { name: /Desplegar/ }).first().click({ timeout: 40000 })
    await img.scrollIntoViewIfNeeded({ timeout: 30000 })
    await esperar(async () => (ancho = await img.evaluate((e) => e.naturalWidth)) > 0, 30000)
  } catch (e) { console.log(String(e)); await page.screenshot({ path: process.env.SHOT, timeout: 120000 }) }
  punto('4. la ficha muestra la imagen servida desde el bucket', ancho > 0)

  await page.goto(`${APP}/atelier?nodo=${obra.id}&solapa=ficha`)
  await page.waitForLoadState('networkidle')
  let firmada = ''
  page.on('request', (r) => { if (r.method() === 'PUT') firmada = r.url() })
  const rechazo = await subir({ name: 'falso.png', mimeType: 'image/png', buffer: Buffer.from('esto no es una imagen') })
  const [{ n }] = await sql(DB, 'SELECT count(*)::int AS n FROM imagenes')
  punto(`5. rechaza un archivo falso y lo borra (${rechazo})`, rechazo === 'El archivo no es una imagen JPG, PNG o WebP'
    && n === 1 && !!firmada && (await fetch(firmada.split('?')[0])).status === 404)
  punto('6. ningún pedido a dominios de R2', reales.length === 0)

  const nodo = async () => (await sql(DB, `SELECT thumb, viz_params->>'shape' AS shape, updated_by FROM nodos WHERE id = $1`, [obra.id]))[0]
  const estadoDe = async (c) => (await fetch(MEDIA + c)).status
  let n7 = await nodo()
  punto('7. la primera subida es la principal', n7.thumb === clave && n7.shape === 'Image' && n7.updated_by === uno.id)

  // 8. Guardar el nodo sin recargar después de subir no pisa la principal.
  await page.goto(`${APP}/atelier?nodo=${obra.id}&solapa=perfil`)
  await page.waitForLoadState('networkidle')
  const form = page.locator('form').filter({ has: page.locator('input[name=thumb]') })
  const guardar = async () => {
    await form.getByRole('button', { name: /Guardar/ }).click()
    await esperar(async () => /Guardado|Image|subidas/.test(await form.innerText()) && !/Guardando/.test(await form.innerText()))
  }
  await form.locator('textarea[name=descripcion], input[name=descripcion]').fill('Descripción de prueba')
  await guardar()
  punto('8. guardar el nodo conserva la principal', (await nodo()).thumb === clave)

  await page.goto(`${APP}/atelier?nodo=${obra.id}&solapa=ficha`)
  await page.waitForLoadState('networkidle')
  await subir(foto)
  const dos = (await sql(DB, 'SELECT clave FROM imagenes ORDER BY creada_en, id'))[1]?.clave
  await page.getByRole('button', { name: 'Usar como principal' }).click()
  await esperar(async () => (await nodo()).thumb === dos)
  punto('9. se elige otra principal', (await nodo()).shape === 'Image')

  page.on('dialog', (d) => d.accept())
  const borrar = async (i, quedan) => {
    await esperar(async () => page.getByRole('button', { name: 'Borrar' }).nth(i).isEnabled())
    await page.getByRole('button', { name: 'Borrar' }).nth(i).click()
    await esperar(async () => (await sql(DB, 'SELECT count(*)::int AS n FROM imagenes'))[0].n === quedan)
  }
  await borrar(1, 1)
  await esperar(async () => (await estadoDe(dos)) === 404)
  punto('10. borrar la principal promueve la otra', (await nodo()).thumb === clave)
  await borrar(0, 0)
  await esperar(async () => (await estadoDe(clave)) === 404)
  n7 = await nodo()
  punto(`11. borrar la última deja forma ${n7.shape}`, n7.thumb === null && ['Perlin', 'Marble', 'CrossedLines'].includes(n7.shape))

  await page.goto(`${APP}/atelier?nodo=${obra.id}&solapa=perfil`)
  await page.waitForLoadState('networkidle')
  await form.locator('input[name=thumb]').fill('subidas/00000000-0000-0000-0000-000000000000.png')
  await guardar()
  punto('12. no se puede apuntar a una subida ajena', (await nodo()).thumb === null)
} finally {
  await browser?.close()
  for (const h of hijos) {
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(h.pid), '/T', '/F'], { stdio: 'ignore' })
    else h.kill()
  }
  await sql(ADMIN_DB, 'DROP DATABASE IF EXISTS sinapsis_prueba WITH (FORCE)').catch((e) => console.error(e.message))
}
process.exit(puntos.length === 12 && puntos.every(Boolean) ? 0 : 1)

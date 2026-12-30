'use server'
// Publicar lo armado en el flujo de creación. Todo se valida antes de crear nada; después usa las mismas piezas que el resto
// del Atelier (altaNodo, guardarFicha, crearVinculo), con su autorización y sus topes.
// ponytail: no es una sola transacción. Si falla un vínculo o una invitación, el nodo queda creado y el problema se informa;
// salida: pasar esas piezas a recibir la conexión de la transacción.
import { revalidatePath } from 'next/cache'
import { usuarioId } from '../../../lib/auth'
import { ID, pool } from '../../../lib/db'
import { DUENX } from '../../../lib/cuentas/autorizar'
import { invitacionDias } from '../../../lib/cuentas/ajustes'
import { emailValido } from '../../../lib/cuentas/csvEmails'
import { enviarEmail } from '../../../lib/cuentas/email'
import { hashToken, nuevoToken } from '../../../lib/cuentas/invitacion'
import { topeAlcanzado } from '../../../lib/cuentas/limites'
import { HIZO, linkWhatsApp, telefonoOk, TIPOS_CREAR, type Tipo } from '../../../lib/crear/tipos'
import { horarioOk, validarDetalle } from '../../../lib/red/detalle'
import { guardarFicha } from '../acciones'
import { altaNodo } from '../altaNodo'
import { crearVinculo } from '../vinculos'

export interface Persona { slug?: string; nombre: string; vinculo: string; rol: string; contacto: string }
export interface Pedido {
  tipo: Tipo; subtipo: string; label: string; descripcion: string; fecha: string; horario: string; disciplina: string
  color: string; shape: string; organizador: string
  lugar: { slug?: string; nombre: string } | null
  gente: Persona[]; obras: string[]
  entradas: { precio: string; modo: 'ninguno' | 'link' | 'whatsapp'; url: string; telefono: string; mensaje: string }
}
export interface Invitado { nombre: string; enviado?: boolean; url?: string; wa?: string }
export type Publicado = { error: string } | { id: string; slug: string; problemas: string[]; invitados: Invitado[] }

const fd = (campos: Record<string, string>) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(campos)) f.set(k, v)
  return f
}

// Lxs integrantes vigentes (INTEGRA sin `hasta`) de quien organiza: se ofrecen para sumar.
export async function equipoDe(organizador: string): Promise<{ id: string; slug: string; label: string }[]> {
  if (!(await usuarioId()) || !ID.test(organizador)) return []
  const { rows } = await pool.query<{ id: string; slug: string; label: string }>(
    `SELECT n.id, n.slug, n.label FROM vinculos v JOIN nodos n ON n.id = v.origen AND n.borrado_en IS NULL
      WHERE v.destino = $1 AND v.tipo_vinculo = 'INTEGRA' AND v.hasta IS NULL AND v.borrado_en IS NULL ORDER BY n.label LIMIT 30`,
    [organizador])
  return rows
}

// Invitar a quien todavía no está: link de un solo uso sobre su nodo. Con email sale el correo; con teléfono se devuelve un
// link de WhatsApp para que lo mande quien organiza (no hay servicio de mensajes). El teléfono no se guarda.
async function invitar(uid: string, nodoId: string, nombre: string, contacto: string, que: string): Promise<Invitado> {
  if (await topeAlcanzado(pool, uid, 'invitaciones')) return { nombre }
  const email = contacto.includes('@') ? contacto.toLowerCase() : null
  const token = nuevoToken()
  const url = new URL('/invitacion/' + token, process.env.BETTER_AUTH_URL).toString()
  await pool.query(
    `INSERT INTO invitaciones (token_hash, nodo_id, rol, creada_por, vence_en, email)
     VALUES ($1, $2, $3, $4, now() + make_interval(days => $5::int), $6)`,
    [hashToken(token), nodoId, DUENX, uid, invitacionDias, email])
  const mensaje = `Te sumé a "${que}" en Sinápsis, la red de creadxrs y sus obras. Tomá tu lugar acá: ${url}`
  if (!email) return { nombre, url, wa: linkWhatsApp(contacto, mensaje) }
  const envio = await enviarEmail(email, `Te sumaron a ${que}`, `${mensaje}\n\nEl link sirve una sola vez y vence en ${invitacionDias} días.`)
  if (envio !== 'ok') return { nombre, url, enviado: false }
  await pool.query('UPDATE invitaciones SET enviada_en = now() WHERE token_hash = $1', [hashToken(token)])
  return { nombre, enviado: true }
}

export async function publicar(p: Pedido): Promise<Publicado> {
  const uid = await usuarioId()
  if (!uid) return { error: 'Tu sesión venció, volvé a entrar' }
  const t = TIPOS_CREAR[p?.tipo]
  if (!t || !Array.isArray(p.gente) || !Array.isArray(p.obras) || p.gente.length > 40 || p.obras.length > 40) return { error: 'Pedido inválido' }

  const e = p.entradas
  const entradas: Record<string, string> = {}
  if (t.pasos.includes('entradas')) {
    if (e.precio.trim()) entradas.precio = e.precio.trim()
    if (e.modo === 'link') { entradas.url = e.url.trim(); entradas.etiqueta = 'Conseguir entradas' }
    if (e.modo === 'whatsapp') {
      if (!telefonoOk(e.telefono)) return { error: 'El número de WhatsApp va con código de país, por ejemplo +54 9 11 1234-5678' }
      entradas.url = linkWhatsApp(e.telefono, e.mensaje); entradas.etiqueta = 'Pedir entrada por WhatsApp'
    }
  }
  const horario = t.horario ? p.horario.trim() : ''
  const errores: string[] = []
  validarDetalle({ ficha: { entradas } }, [], errores)
  if (horario && !horarioOk(horario)) errores.push('El horario va en hasta 40 caracteres')
  for (const g of p.gente) {
    const c = g.contacto.trim()
    if (!g.slug && c && !(c.includes('@') ? emailValido(c) : telefonoOk(c))) errores.push(`${g.nombre}: el contacto tiene que ser un email o un teléfono con código de país`)
    if (!HIZO.some(([v]) => v === g.vinculo)) errores.push(`${g.nombre}: elegí qué hizo`)
  }
  if (errores.length) return { error: errores.join(' · ') }

  const alta = await altaNodo(uid, {
    node_type: t.nodeType, subtipo: p.subtipo, label: p.label, descripcion: p.descripcion, fecha: p.fecha,
    disciplina: t.disciplina ? p.disciplina : '', shape: p.shape, color: p.color,
  })
  if ('error' in alta) return alta
  const id = alta.id
  const problemas: string[] = []
  const invitados: Invitado[] = []

  if (horario || Object.keys(entradas).length) {
    const { rows } = await pool.query<{ version: string }>('SELECT updated_at::text AS version FROM nodos WHERE id = $1', [id])
    const r = await guardarFicha(null, fd({
      nodoId: id, version: rows[0].version, horario,
      ...Object.fromEntries(Object.entries(entradas).map(([k, v]) => [`entradas:${k}`, v])),
    }))
    if (r?.error) problemas.push(`Horario y entradas: ${r.error}`)
  }

  const unir = async (otro: string, sentido: 'entra' | 'sale', tipo: string, rol: string, quien: string) => {
    const r = await crearVinculo(null, fd({ nodoId: id, otro, sentido, tipo, rol: rol.trim() }))
    if (r?.error) problemas.push(`${quien}: ${r.error}`)
  }
  // Quien no está en la red se crea como persona (o espacio) sin cuenta, a cargo de quien lo suma hasta que lo reclame.
  const nuevo = async (nombre: string, subtipo: string) => {
    const r = await altaNodo(uid, { node_type: 'ENTIDAD', subtipo, label: nombre, stub: 'on' })
    if ('error' in r) { problemas.push(`${nombre}: ${r.error}`); return null }
    const { rows } = await pool.query<{ slug: string }>('SELECT slug FROM nodos WHERE id = $1', [r.id])
    return { id: r.id, slug: rows[0].slug }
  }

  if (p.organizador && t.pasos.includes('gente') && ID.test(p.organizador)) {
    const { rows } = await pool.query<{ slug: string; label: string }>('SELECT slug, label FROM nodos WHERE id = $1 AND borrado_en IS NULL', [p.organizador])
    if (rows[0]) await unir(rows[0].slug, 'entra', 'PRODUJO', '', rows[0].label)
  }
  if (t.lugar && p.lugar) {
    const slug = p.lugar.slug ?? (await nuevo(p.lugar.nombre, 'centro_cultural'))?.slug
    if (slug) await unir(slug, 'sale', 'SUCEDE_EN', '', p.lugar.nombre)
  }
  for (const g of t.pasos.includes('gente') ? p.gente : []) {
    if (g.slug) { await unir(g.slug, 'entra', g.vinculo, g.rol, g.nombre); continue }
    const n = await nuevo(g.nombre, 'persona')
    if (!n) continue
    await unir(n.slug, 'entra', g.vinculo, g.rol, g.nombre)
    if (g.contacto.trim()) invitados.push(await invitar(uid, n.id, g.nombre, g.contacto.trim(), p.label.trim()))
  }
  if (t.pasos.includes('obras')) for (const obra of p.obras) await unir(obra, 'sale', 'COMPONE', '', obra)

  const { rows } = await pool.query<{ slug: string }>('SELECT slug FROM nodos WHERE id = $1', [id])
  revalidatePath('/atelier')
  return { id, slug: rows[0].slug, problemas, invitados }
}

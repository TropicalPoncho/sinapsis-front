// Herramientas MCP. Escriben llamando a las Server Actions del Atelier: misma autorización, validación y topes. Acá solo se
// arma el FormData y se completa con lo que ya hay, porque los forms mandan todos los campos y Claude manda los que cambian.
import { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { guardarFicha, guardarNodo } from '../../app/atelier/acciones'
import { altaNodo } from '../../app/atelier/altaNodo'
import { buscarNodos } from '../../app/atelier/buscar'
import { confirmarSubida, pedirSubida } from '../../app/atelier/accionesImagenes'
import { crearVinculo } from '../../app/atelier/vinculos'
import { usuarioId } from '../auth'
import { autorizar } from '../cuentas/autorizar'
import { ID, pool } from '../db'
import bloquesJson from '../red/bloques.json'
import { esquemaDe, esquemaDeFicha, type BloqueDef } from '../red/detalle'
import { CONTROLES } from '../red/validar'

const salida = (datos: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(datos) }] })
const falla = (error: string) => ({ ...salida({ error }), isError: true })
const resultado = (r: object | null) => ((r as { error?: string } | null)?.error ? falla((r as { error: string }).error) : salida(r ?? { ok: true }))

const fd = (campos: Record<string, unknown>) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(campos)) if (v !== undefined && v !== null) f.set(k, String(v))
  return f
}

type Nodo = {
  id: string; slug: string; node_type: string; subtipo: string; label: string; descripcion: string | null; fecha: string | null
  disciplina: string | null; thumb: string | null; viz: Record<string, unknown>; ficha: Record<string, unknown> | null; version: string | null
}

// Por id o por nickname; solo lo que la cuenta puede editar.
async function nodoPropio(nodo: string): Promise<Nodo | null> {
  const uid = await usuarioId()
  const { rows } = await pool.query<Nodo>(
    `SELECT id, slug, node_type, subtipo, label, descripcion_breve AS descripcion, fecha::text AS fecha, disciplina, thumb,
            viz_params AS viz, metadata->'ficha' AS ficha, updated_at::text AS version
       FROM nodos WHERE (id = $1 OR slug = $1) AND borrado_en IS NULL`, [nodo])
  return uid && rows[0] && (await autorizar(pool, uid, rows[0].id, 'editar')) ? rows[0] : null
}

const bloquesDe = (n: Nodo) =>
  n.node_type === 'AGRUPACION' ? [] : esquemaDeFicha(n.ficha ?? {}, esquemaDe(bloquesJson as Record<string, BloqueDef[]>, n.node_type, n.subtipo), [])

const AJENO = 'No existe o no tenés permiso sobre ese nodo'
const NODO = z.string().regex(ID).describe('id o nickname del nodo')

export function servidorMcp() {
  const s = new McpServer({ name: 'sinapsis', version: '1.0.0' })

  s.registerTool('misNodos', {
    description: 'Lista los nodos (obras, eventos, entidades, agrupaciones) que podés editar.',
    inputSchema: z.object({ buscar: z.string().max(80).optional() }),
    annotations: { readOnlyHint: true },
  }, async ({ buscar }) => {
    const uid = await usuarioId()
    const { rows } = await pool.query(
      `SELECT n.id, n.slug, n.node_type, n.subtipo, n.label, n.fecha::text AS fecha
         FROM nodos n JOIN "user" u ON u.id = $1 LEFT JOIN permisos p ON p.usuario_id = u.id AND p.nodo_id = n.id
        WHERE n.borrado_en IS NULL AND (u.es_admin OR p.rol IS NOT NULL) AND ($2 = '' OR position(lower($2) in lower(n.label)) > 0)
        ORDER BY p.rol IS NULL, n.label LIMIT 200`, [uid, buscar ?? ''])
    return salida(rows)
  })

  s.registerTool('verNodo', {
    description: 'Ficha, bloques editables, vínculos e imágenes de un nodo tuyo.',
    inputSchema: z.object({ nodoId: NODO }),
    annotations: { readOnlyHint: true },
  }, async ({ nodoId }) => {
    const n = await nodoPropio(nodoId)
    if (!n) return falla(AJENO)
    const [vinculos, imagenes] = await Promise.all([
      pool.query(
        `SELECT v.tipo_vinculo AS tipo, v.rol, v.desde::text, v.hasta::text, o.slug AS origen, d.slug AS destino
           FROM vinculos v JOIN nodos o ON o.id = v.origen AND o.borrado_en IS NULL JOIN nodos d ON d.id = v.destino AND d.borrado_en IS NULL
          WHERE (v.origen = $1 OR v.destino = $1) AND v.borrado_en IS NULL`, [n.id]),
      pool.query('SELECT clave, alt FROM imagenes WHERE nodo_id = $1 ORDER BY ranura', [n.id]),
    ])
    return salida({ ...n, version: undefined, bloques: bloquesDe(n), vinculos: vinculos.rows, imagenes: imagenes.rows })
  })

  s.registerTool('crearNodo', {
    description: 'Crea un nodo y te deja como dueñx. Para la ficha, usá después editarNodo.',
    inputSchema: z.object({
      node_type: z.enum(['ENTIDAD', 'OBRA', 'EVENTO', 'AGRUPACION']),
      subtipo: z.string(), label: z.string(), descripcion: z.string().optional(), slug: z.string().optional().describe('nickname'),
      fecha: z.string().optional().describe('AAAA-MM-DD'), disciplina: z.string().optional(),
    }),
  }, async (campos) => {
    const uid = await usuarioId()
    if (!uid) return falla('Tu sesión venció, volvé a entrar')
    const r = await altaNodo(uid, Object.fromEntries(Object.entries(campos).filter(([, v]) => v !== undefined)) as Record<string, string>)
    return 'error' in r ? falla(r.error) : salida({ ok: true, nodoId: r.id })
  })

  s.registerTool('buscarNodos', {
    description: 'Busca cualquier nodo público de la red por nombre o nickname, para vincularlo (no hace falta que sea tuyo).',
    inputSchema: z.object({ buscar: z.string().min(2).max(80) }),
    annotations: { readOnlyHint: true },
  }, async ({ buscar }) => salida((await buscarNodos(buscar)).nodos))

  s.registerTool('editarNodo', {
    description: 'Cambia datos, forma, color o ficha de un nodo tuyo. Mandá solo lo que cambia. Los ids de `ficha` salen de verNodo.',
    inputSchema: z.object({
      nodoId: NODO, label: z.string().optional(), descripcion: z.string().optional(), subtipo: z.string().optional(),
      fecha: z.string().optional().describe('AAAA-MM-DD'), disciplina: z.string().optional(), color: z.string().optional(), shape: z.string().optional(),
      ficha: z.record(z.string(), z.union([z.string(), z.array(z.object({ etiqueta: z.string(), url: z.string() })).max(10)])).optional()
        .describe('por id de bloque: texto, o lista de enlaces'),
      horario: z.string().max(40).optional().describe('solo eventos, p. ej. 22:00 a 05:00'),
      entradas: z.object({ precio: z.string().max(60), texto: z.string().max(280), url: z.string(), etiqueta: z.string().max(60) }).partial().optional()
        .describe('solo eventos. Para WhatsApp, url = https://wa.me/<número con país>?text=<mensaje codificado>; el número queda público'),
    }),
  }, async ({ nodoId, ficha, horario, entradas, ...cambios }) => {
    const n = await nodoPropio(nodoId)
    if (!n) return falla(AJENO)
    if (Object.values(cambios).some((v) => v !== undefined)) {
      const viz = Object.fromEntries(['color', 'shape', ...CONTROLES.map((c) => c.clave)].map((k) => [k, n.viz[k]]))
      const r = await guardarNodo(null, fd({
        ...viz, label: n.label, descripcion: n.descripcion, subtipo: n.subtipo, fecha: n.fecha, disciplina: n.disciplina, thumb: n.thumb,
        ...cambios, nodoId: n.id, version: n.version ?? '',
      }))
      if (r?.error) return falla(r.error)
    }
    if (ficha || horario !== undefined || entradas) {
      const actual = await nodoPropio(n.id)
      const bloques = bloquesDe(actual!)
      const ajeno = Object.keys(ficha ?? {}).find((k) => !bloques.some((b) => b.id === k && b.tipo !== 'galeria'))
      if (ajeno) return falla(`El bloque "${ajeno}" no se edita en este nodo`)
      const guardada = (actual!.ficha ?? {}) as { contenido?: Record<string, unknown>; entradas?: Record<string, string>; horario?: string }
      const contenido: Record<string, unknown> = { ...guardada.contenido, ...ficha }
      const campos: Record<string, unknown> = { nodoId: n.id, version: actual!.version ?? '', horario: horario ?? guardada.horario }
      for (const [k, v] of Object.entries({ ...guardada.entradas, ...entradas })) campos[`entradas:${k}`] = v
      for (const b of bloques) {
        const v = contenido[b.id]
        if (typeof v === 'string') campos[`b:${b.id}`] = v
        else if (Array.isArray(v) && b.tipo !== 'galeria') (v as { etiqueta: string; url: string }[]).forEach((x, i) => {
          campos[`b:${b.id}:${i}:etiqueta`] = x.etiqueta
          campos[`b:${b.id}:${i}:url`] = x.url
        })
      }
      const r = await guardarFicha(null, fd(campos))
      if (r?.error) return falla(r.error)
    }
    return salida({ ok: true })
  })

  s.registerTool('vincular', {
    description: 'Vincula un nodo tuyo con otro. Si el otro no es tuyo, queda como solicitud.',
    inputSchema: z.object({
      nodoId: z.string().regex(ID), otro: z.string().describe('nickname del otro nodo'),
      sentido: z.enum(['sale', 'entra']).describe('sale: nodoId es el origen'), tipo: z.string().describe('tipo de vínculo, p. ej. PRODUJO'),
      rol: z.string().optional(), desde: z.string().optional(), hasta: z.string().optional(),
    }),
  }, async (campos) => resultado(await crearVinculo(null, fd(campos))))

  s.registerTool('subirImagen', {
    description: 'Paso 1: con `tipo` y `bytes` devuelve `url` y `clave`; subí el archivo con PUT a esa url (2 minutos, con esos Content-Type y Content-Length). Paso 2: llamá de nuevo con `clave` para guardarlo.',
    inputSchema: z.object({
      nodoId: z.string().regex(ID), tipo: z.enum(['image/jpeg', 'image/png', 'image/webp']).optional(), bytes: z.number().int().positive().optional(),
      clave: z.string().optional(), alt: z.string().max(120).optional(),
    }),
  }, async ({ nodoId, tipo, bytes, clave, alt }) =>
    resultado(clave ? await confirmarSubida(nodoId, clave, alt ?? '') : await pedirSubida(nodoId, tipo ?? '', bytes ?? 0)))

  return s
}

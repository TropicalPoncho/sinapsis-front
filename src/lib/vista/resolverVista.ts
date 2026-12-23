// resolverVista — pura, sin framework, sin base, sin browser (VIST-01, VIST-07). Corre igual en
// el cliente hoy y en el servidor el día que la topología no entre en el browser.
// La profundidad de cada nodo se calcula acá, en el BFS, y muere con el resultado: nunca se
// persiste ni se cachea (ver CLAUDE.md, invariante sobre el campo de nivel por nodo que ya no existe).

import type { Vista, Subgrafo, NodoGrafo, VinculoGrafo } from '@/types/vista'
import type { Adyacencia } from './adyacencia.ts'

function pasaFiltroVinculo(vista: Vista, v: VinculoGrafo): boolean {
  if (vista.filtroVinculos.length > 0 && !vista.filtroVinculos.includes(v.tipoVinculo)) return false
  if (vista.filtroRoles && vista.filtroRoles.length > 0) {
    if (v.rol === undefined || !vista.filtroRoles.includes(v.rol)) return false
  }
  return true
}

function pasaFiltroNodo(vista: Vista, n: NodoGrafo): boolean {
  if (vista.filtroNodeTypes.length > 0 && !vista.filtroNodeTypes.includes(n.nodeType)) return false
  // node_type es lo estructural; subtipo es el nombre de la cosa. "solo bandas" filtra acá.
  if (vista.filtroSubtipos && vista.filtroSubtipos.length > 0) {
    if (!vista.filtroSubtipos.includes(n.subtipo)) return false
  }
  const fa = vista.filtroAtributos
  if (!fa) return true
  // Fechas ISO 8601 comparadas como string: el mismo formato ordena lexicográficamente
  // igual que cronológicamente.
  if (fa.fechaDesde && (n.fecha === undefined || n.fecha < fa.fechaDesde)) return false
  if (fa.fechaHasta && (n.fecha === undefined || n.fecha > fa.fechaHasta)) return false
  if (fa.disciplinas && fa.disciplinas.length > 0) {
    if (n.disciplina === undefined || !fa.disciplinas.includes(n.disciplina)) return false
  }
  if (fa.locationIds && fa.locationIds.length > 0) {
    if (n.locationId === undefined || !fa.locationIds.includes(n.locationId)) return false
  }
  return true
}

// 261204-t5k: ÚNICA definición de "área de una entidad" para el home (`esDelHome`) y para las Vistas (`areasInternas`): los ids de las
// ENTIDAD que tienen un COMPONE hacia `id`, solo si `id` es una AGRUPACION; si no, []. Vive en la capa vista porque `resolverVista` no
// puede importar de `src/lib/red`. `agrupadoresDe` (lee la misma relación desde la dueña, para el menú) y `padreDe(…, 'ENTIDAD')` (elige
// una por nombre, para el título) quedan en `menus.ts`.
// ponytail: un solo nivel; un área dentro de un área no hereda la dueña. Salida: recorrer COMPONE hacia arriba si aparece ese caso.
export function duenasDe(ady: Adyacencia, id: string): string[] {
  if (ady.nodos.get(id)?.nodeType !== 'AGRUPACION') return []
  return (ady.entra.get(id) ?? []).filter((v) => v.tipoVinculo === 'COMPONE' && ady.nodos.get(v.origen)?.nodeType === 'ENTIDAD').map((v) => v.origen)
}

// D-puentes: un nodo alcanzado por el BFS pero que no entró en la Vista (filtrado por tipo, o
// simplemente sin lugar tras el límite) conectaba entre sí a los nodos que sí quedaron. Sin esto
// ese camino se pierde entero y esos nodos quedan sueltos. Nunca se persiste — se recalcula acá
// cada vez, como el resto de lo que sale del traversal.
// Con exactamente dos vecinos visibles es un pasaje real: se puentean sin condición. Con más de
// dos, el excluido es un hub (evento, obra con varios créditos) y conectar a todos sus vecinos
// entre sí formaría un clique falso — ahí sólo se puentea a través de quien lo PRODUJO (productora
// u organizador), nunca entre dos participantes/asistentes entre sí.
export function puentesDe(
  ady: Adyacencia,
  excluidos: Iterable<string>,
  visibles: ReadonlySet<string>,
  yaConectados: Set<string>, // pares "a|b" ya unidos por un vínculo real o un puente anterior
): VinculoGrafo[] {
  const puentes: VinculoGrafo[] = []
  for (const id of excluidos) {
    if (visibles.has(id)) continue
    const nodo = ady.nodos.get(id)
    const vecinos = new Set<string>()
    const productores = new Set<string>()
    for (const v of [...(ady.sale.get(id) ?? []), ...(ady.entra.get(id) ?? [])]) {
      const vecino = v.origen === id ? v.destino : v.origen
      if (!visibles.has(vecino)) continue
      vecinos.add(vecino)
      if (v.tipoVinculo === 'PRODUJO' && v.destino === id) productores.add(vecino)
    }
    const lista = [...vecinos]
    for (let i = 0; i < lista.length; i++) {
      for (let j = i + 1; j < lista.length; j++) {
        const a = lista[i]
        const b = lista[j]
        if (lista.length > 2 && !productores.has(a) && !productores.has(b)) continue
        const [x, y] = [a, b].sort()
        const clave = `${x}|${y}`
        if (yaConectados.has(clave)) continue
        yaConectados.add(clave)
        puentes.push({
          id: `puente:${clave}:${id}`,
          origen: x,
          destino: y,
          tipoVinculo: 'COLABORO_EN',
          rol: nodo ? `Colaboró en ${nodo.label}`.slice(0, 60) : undefined,
          virtual: true,
        })
      }
    }
  }
  return puentes
}

// D-24 (enmendada 2026-12-04, quick 261204-t5k): las áreas (AGRUPACION) visibles se unen TODAS CON TODAS, sin condición. Regla del
// dueño (UAT de cierre del 2026-11-26, confirmada el 2026-12-04): "dentro de tropical quiero ver todas conectadas entre sí". Reemplaza
// la derivación por miembros. Un vínculo virtual por par (`entre:x|y`, ids ordenados), sin `rol`; un par ya unido por un vínculo real
// dibujado (un PRECEDE curado) no recibe el virtual. Nunca se persiste.
// ponytail: N(N-1)/2 líneas: 10 con 5 áreas, 780 con el tope de 40 (PERF-01). Salida: un anillo, o derivar por miembros otra vez,
// si una entidad pasa de unas 12 áreas.
function vinculosEntreAgrupaciones(nodos: readonly NodoGrafo[], yaConectados: Set<string>): VinculoGrafo[] {
  const ids = nodos.filter((n) => n.nodeType === 'AGRUPACION').map((n) => n.id).sort()
  const out: VinculoGrafo[] = []
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const clave = `${ids[i]}|${ids[j]}`
      if (yaConectados.has(clave)) continue
      yaConectados.add(clave)
      out.push({ id: `entre:${clave}`, origen: ids[i], destino: ids[j], tipoVinculo: 'COLABORO_EN', virtual: true })
    }
  }
  return out
}

export function resolverVista(
  ady: Adyacencia,
  vista: Vista,
  yaCargados?: ReadonlySet<string>,
): Subgrafo {
  const esGlobal = !(yaCargados && yaCargados.size > 0) && vista.raiz === null

  let inicial: Set<string>
  if (yaCargados && yaCargados.size > 0) {
    inicial = new Set([...yaCargados].filter((id) => ady.nodos.has(id)))
  } else if (vista.raiz !== null) {
    inicial = ady.nodos.has(vista.raiz) ? new Set([vista.raiz]) : new Set()
  } else {
    inicial = new Set(ady.nodos.keys())
  }

  // BFS: alcanza todo lo conectado dentro de la profundidad sin filtro de nodo. El filtro de
  // nodo se aplica recién al armar la lista final — si no, un nodo que no matchea cortaría el
  // camino hacia lo que sí matchea detrás suyo.
  const alcanzados = new Map<string, number>()
  for (const id of inicial) {
    if (esGlobal && !pasaFiltroNodo(vista, ady.nodos.get(id)!)) continue
    alcanzados.set(id, 0)
  }

  for (let profundidadActual = 0; profundidadActual < vista.profundidad; profundidadActual++) {
    const nivelActual = [...alcanzados].filter(([, d]) => d === profundidadActual).map(([id]) => id)
    for (const id of nivelActual) {
      const candidatas: readonly VinculoGrafo[] =
        vista.direccion === 'sale'
          ? (ady.sale.get(id) ?? [])
          : vista.direccion === 'entra'
            ? (ady.entra.get(id) ?? [])
            : [...(ady.sale.get(id) ?? []), ...(ady.entra.get(id) ?? [])]

      for (const v of candidatas) {
        if (!pasaFiltroVinculo(vista, v)) continue
        const vecino = v.origen === id ? v.destino : v.origen
        if (alcanzados.has(vecino)) continue
        if (!ady.nodos.has(vecino)) continue
        alcanzados.set(vecino, profundidadActual + 1)
      }
    }
  }

  // En la vista global no hay raíz que sacar, así que incluirRaiz no aplica.
  if (!vista.incluirRaiz && !esGlobal) {
    for (const id of inicial) alcanzados.delete(id)
  }

  // La raíz (o yaCargados) queda exenta del filtro de nodo: es el ancla de la Vista, no un
  // resultado de búsqueda. En la vista global no hay ancla, así que el filtro aplica siempre.
  // `areasInternas` (261204-t5k): un área entra solo si la raíz es una de sus dueñas (la raíz misma ya está exenta). Igual que el filtro de
  // tipo, la saca de `nodos` pero sigue en `alcanzados`, así `puentesDe` puede puentear a través de ella. En la Vista global no entra ninguna.
  const ajena = (id: string) => {
    if (!vista.areasInternas) return false
    const d = duenasDe(ady, id)
    return d.length > 0 && !(vista.raiz !== null && d.includes(vista.raiz))
  }
  let visibles = new Map(
    [...alcanzados].filter(
      ([id]) => (!esGlobal && inicial.has(id)) || (pasaFiltroNodo(vista, ady.nodos.get(id)!) && !ajena(id)),
    ),
  )

  if (vista.limite !== undefined && visibles.size > vista.limite) {
    // Corta por relevancia, no por orden de recorrido: primero la cercanía a la raíz y, dentro de
    // cada nivel, quien se conecta a más nodos ya alcanzados (para una entidad: con quién compartió
    // más eventos). Así lo que queda afuera es lo que menos pesa en esta red.
    // ponytail: modoOrden 'geo' y 'aleatorio' siguen sin implementarse (ver contrato de Vista);
    // 'grafo' es este criterio.
    const peso = (id: string): number => {
      let c = 0
      for (const v of [...(ady.sale.get(id) ?? []), ...(ady.entra.get(id) ?? [])]) {
        if (alcanzados.has(v.origen === id ? v.destino : v.origen)) c++
      }
      return c
    }
    const pesos = new Map([...visibles.keys()].map((id) => [id, peso(id)]))
    visibles = new Map(
      [...visibles]
        .sort(([ia, da], [ib, db]) => da - db || pesos.get(ib)! - pesos.get(ia)!)
        .slice(0, vista.limite),
    )
  }

  const nodos: NodoGrafo[] = [...visibles.keys()].map((id) => ady.nodos.get(id)!)

  // El conjunto visible para las aristas suma la raíz/yaCargados de vuelta aunque incluirRaiz
  // los haya sacado de `nodos`: evita aristas huérfanas en el modo aditivo del motor. En la
  // vista global no hay ancla que sumar.
  const idsVisiblesParaVinculos = esGlobal
    ? new Set(visibles.keys())
    : new Set([...visibles.keys(), ...inicial])

  const vistoVinculos = new Set<string>()
  const vinculos: VinculoGrafo[] = []
  for (const id of idsVisiblesParaVinculos) {
    for (const v of ady.sale.get(id) ?? []) {
      if (vistoVinculos.has(v.id)) continue
      if (!idsVisiblesParaVinculos.has(v.origen) || !idsVisiblesParaVinculos.has(v.destino)) continue
      if (!pasaFiltroVinculo(vista, v)) continue
      vistoVinculos.add(v.id)
      vinculos.push(v)
    }
  }

  if (vista.vinculosVirtuales || vista.vinculosEntreAgrupaciones) {
    const yaConectados = new Set(vinculos.map((v) => [v.origen, v.destino].sort().join('|')))
    if (vista.vinculosVirtuales) vinculos.push(...puentesDe(ady, alcanzados.keys(), idsVisiblesParaVinculos, yaConectados))
    if (vista.vinculosEntreAgrupaciones) vinculos.push(...vinculosEntreAgrupaciones(nodos, yaConectados))
  }

  return { nodos, vinculos }
}

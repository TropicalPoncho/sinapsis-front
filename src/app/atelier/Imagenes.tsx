'use client'
import { useState } from 'react'
import { borrarImagen, confirmarSubida, fijarPrincipal, pedirSubida } from './accionesImagenes'
import { LIMITES, urlDeAsset } from '../../lib/media/imagenes'
import { ACCION, CAMPO, ETIQUETA } from './estilos'

export type Imagen = { id: string; clave: string; alt: string | null }

export default function Imagenes({ nodoId, imagenes, principal, configurado }: {
  nodoId: string; imagenes: Imagen[]; principal: string | null; configurado: boolean
}) {
  const [estado, setEstado] = useState('')
  const [alt, setAlt] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const hacer = async (mientras: string, f: () => Promise<string>) => {
    setOcupado(true)
    setEstado(mientras)
    try { setEstado(await f()) } catch { setEstado('No se pudo, probá de nuevo') }
    setOcupado(false)
  }

  const subir = async (input: HTMLInputElement) => {
    const file = input.files?.[0]
    if (!file) return
    // El servidor vuelve a validar: esto solo evita el viaje.
    if (!LIMITES.tipos[file.type]) return setEstado('Solo JPG, PNG o WebP')
    if (file.size > LIMITES.bytes) return setEstado('Cada imagen puede pesar hasta 5 MB')
    await hacer('Subiendo…', async () => {
      const pedido = await pedirSubida(nodoId, file.type, file.size)
      if ('error' in pedido) return pedido.error
      const put = await fetch(pedido.url, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } })
      if (!put.ok) return 'No se pudo subir, probá de nuevo'
      const r = await confirmarSubida(nodoId, pedido.clave, alt)
      if ('error' in r) return r.error
      setAlt('')
      return 'Imagen guardada'
    })
    input.value = ''
  }

  const accion = (f: () => Promise<{ ok: true } | { error: string }>, listo: string) =>
    hacer('Guardando…', async () => { const r = await f(); return 'error' in r ? r.error : listo })

  return (
    <section className="space-y-3">
      <h2 className="text-sm text-white/70">Imágenes ({imagenes.length} de {LIMITES.porNodo})</h2>
      <ul className="grid grid-cols-3 gap-2">
        {imagenes.map((i) => (
          <li key={i.id} className="flex flex-col gap-1">
            {/* eslint-disable-next-line @next/next/no-img-element -- la sirve el bucket, sin optimizador */}
            <img src={urlDeAsset(i.clave)} alt={i.alt ?? ''} loading="lazy" className="aspect-square w-full rounded-lg object-cover" />
            {i.clave === principal
              ? <span className="text-xs text-white/60">Principal</span>
              : <button type="button" disabled={ocupado} className={ACCION} onClick={() => accion(() => fijarPrincipal(nodoId, i.id), 'Principal cambiada')}>Usar como principal</button>}
            <button type="button" disabled={ocupado} className={ACCION}
              onClick={() => window.confirm('¿Borrar esta imagen? No se puede deshacer') && accion(() => borrarImagen(nodoId, i.id), 'Imagen borrada')}>
              Borrar
            </button>
          </li>
        ))}
      </ul>
      {!configurado ? <p className="text-xs text-white/60">La subida de imágenes no está configurada</p> : (
        <>
          <p className="text-xs text-white/60">Una foto puede llevar guardado el lugar donde se sacó, y se publica tal cual.</p>
          <label className={ETIQUETA}>Texto que describe la imagen (opcional)
            <input value={alt} onChange={(e) => setAlt(e.target.value)} maxLength={120} className={CAMPO} />
          </label>
          <label className={ETIQUETA}>Subir una imagen (JPG, PNG o WebP, hasta 5 MB)
            <input type="file" accept="image/jpeg,image/png,image/webp" disabled={ocupado || imagenes.length >= LIMITES.porNodo}
              onChange={(e) => subir(e.currentTarget)} className="block text-sm" />
          </label>
        </>
      )}
      <p role="status" aria-live="polite" className="text-xs text-white/60">{estado}</p>
    </section>
  )
}

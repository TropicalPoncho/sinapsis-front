// Entrada del flujo OAuth (MCP). Claude llega acá con su pedido firmado en la query; después de entrar, "Continuar" lo retoma.
import { usuarioId } from '../../lib/auth'
import Entrar from '../atelier/Entrar'
import Marco from './Marco'

export const dynamic = 'force-dynamic'

export default async function Conectar({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const crudos = await searchParams
  const pedido = new URLSearchParams()
  for (const [k, v] of Object.entries(crudos)) {
    if (k !== 'error' && k !== 'modo' && typeof v === 'string') pedido.set(k, v)
  }
  const uid = await usuarioId()
  if (!pedido.has('client_id')) return <Marco><p>Esta página se abre desde la aplicación que querés conectar.</p></Marco>
  // `prompt=login` volvería a pedir la entrada en bucle; la firma la vuelve a poner el servidor de autorización.
  const retomar = new URLSearchParams(pedido)
  for (const k of ['sig', 'exp', 'prompt', 'ba_iat', 'ba_pl']) retomar.delete(k)
  return (
    <Marco>
      {uid
        ? <a className="self-start rounded bg-white px-4 py-2 text-black" href={`/api/auth/oauth2/authorize?${retomar}`}>Continuar</a>
        : <><p className="text-sm">Entrá para conectar tu cuenta.</p><Entrar callbackURL={`/conectar?${pedido}`} error={typeof crudos.error === 'string' ? crudos.error : undefined} /></>}
    </Marco>
  )
}

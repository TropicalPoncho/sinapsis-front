"""Logo elegido (G, hebra) con puntas afiladas. Genera los SVG finales, los íconos y src/app/Marca.tsx. Uso: python generar.py (requiere numpy)."""
import importlib.util, pathlib
import numpy as np
AQUI = pathlib.Path(__file__).parent
esp = importlib.util.spec_from_file_location('ronda3', AQUI.parent/'ronda-3'/'generar.py')
r3 = importlib.util.module_from_spec(esp); esp.loader.exec_module(r3)
f, K, N = r3.f, r3.K, r3.N

def curva(P):  # Catmull-Rom a cúbicas; sin el M inicial
    n = len(P); at = lambda i: P[min(max(i, 0), n-1)]
    return ''.join(f'C{f(*(at(i)+(at(i+1)-at(i-1))/6))} {f(*(at(i+1)-(at(i+2)-at(i))/6))} {f(*at(i+1))}' for i in range(n-1))
def trazo(tramos, sw, punta=None, n=11):
    """Contorno relleno de una línea; `punta` ('ini' | 'fin') se afila hasta cero."""
    t = np.linspace(0, 1, 400)[:, None]; p = np.concatenate([(1-t)**3*b[0]+3*(1-t)**2*t*b[1]+3*(1-t)*t*t*b[2]+t**3*b[3] for b in tramos])
    p = p[np.r_[True, np.hypot(*np.diff(p, axis=0).T) > 1e-9]]
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; s /= s[-1]
    tg = np.gradient(p, s, axis=0); tg /= np.hypot(*tg.T)[:, None]; nor = np.c_[-tg[:, 1], tg[:, 0]]
    u = np.linspace(0, 1, n); en = lambda a: np.c_[np.interp(u, s, a[:, 0]), np.interp(u, s, a[:, 1])]
    d = {'ini': 1-u, 'fin': u, None: u*0}[punta]           # 0 en el nodo, 1 en la punta
    w = (sw/2*(1-np.clip((d-.2)/.8, 0, 1)**1.6))[:, None]
    c, m = en(p), en(nor); A, B = c+m*w, (c-m*w)[::-1]
    return f'M{f(*A[0])}{curva(A)}L{f(*B[0])}{curva(B)}Z'
def hilos(sw, r, sx=1., sy=1., cola=1., pasar=lambda p: p, k=1.):
    """Los dos hilos, cada uno un `d` relleno con sus tres partes. `pasar` lleva del dibujo al lienzo, con escala k."""
    M = np.array([sx, sy]); n = N*M; tr = [b*M for b in r3.HILO]
    if cola < 1: tr[0] = r3.partir(tr[0], 1-cola)[1]; tr[-1] = r3.partir(tr[-1], cola)[0]
    out = []
    for s in (1, -1):
        b = [pasar(r3.recortar(r3.recortar(x*s, n, r), -n, r)) for x in tr]
        out.append(trazo(b[:2], sw*k, 'ini') + trazo(b[2:4], sw*k, n=17) + trazo(b[4:], sw*k, 'fin'))
    return out, pasar(-n), pasar(n)
def nodos(a, b, r, sw):
    return (f'<circle cx="{a[0]:.2f}" cy="{a[1]:.2f}" r="{r+sw/2:.2f}" fill="{K}"/>'
            f'<circle cx="{b[0]:.2f}" cy="{b[1]:.2f}" r="{r:.2f}" fill="none" stroke="{K}" stroke-width="{sw:.2f}"/>')
def simbolo(alto, sw, r, **o):
    M = r3.HILO[0][0][1]*o.get('sy', 1.) if o.get('cola', 1.) == 1 else r3.partir(r3.HILO[0], 1-o['cola'])[1][0][1]*o['sy']
    k = alto/(2*abs(M)); h, a, b = hilos(sw, r, pasar=lambda p: 128+p*k, k=k, **o)
    return f'<path fill="{K}" d="{h[0]}{h[1]}"/>'+nodos(a, b, r*k, sw*k), (h, a, b, r*k, sw*k)
def guardar(n, vb, cuerpo): (AQUI/n).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" role="img"><title>Sinapsis</title>{cuerpo}</svg>\n', encoding='utf-8')

sim, (h, a, b, rk, swk) = simbolo(232, 21, 26)
guardar('simbolo.svg', '0 0 256 256', sim)
let, fin, _ = r3.palabra(200, 84, 88, 13, 34)
VB = f'24 12 {round(fin+9-24)} 232'
guardar('horizontal.svg', VB, f'<g transform="translate(-70 0)">{sim}</g>{let}')

# Versión chica: entre G e I, para que a 16 px no se vuelva una S ni un signo de párrafo.
chica = lambda alto: simbolo(alto, 32, 29, sx=1.22, sy=.9, cola=.82)[0]
guardar('simbolo-chico.svg', '0 0 256 256', chica(240))
for n, rx, alto in (('icono.svg', 56, 226), ('icono-apple.svg', 0, 186)):  # iOS redondea solo
    guardar(n, '0 0 256 256', f'<rect width="256" height="256" rx="{rx}" fill="#0a0a0a"/>{chica(alto).replace(K, "#fff")}')

# Loader: la hebra acostada (girada -90 grados: el nodo lleno queda a la izquierda), en unidades del dibujo.
G = np.array([[0, 1], [-1, 0]])
(h1, h2), n1, n2 = hilos(21, 26, pasar=lambda p: p@G.T)
guardar('acostado.svg', '-288 -92 576 184', f'<path fill="{K}" d="{h1}{h2}"/>'+nodos(n1, n2, 26, 21))

letras = let.split(' d="')[1].split('"')[0]
open(AQUI/'../../../src/app/Marca.tsx', 'w', encoding='utf-8', newline='\n').write(f'''// Marca de Sinapsis: la hebra de dos nodos. Generado por design/logo/final/generar.py (el trazo se cambia ahí, no acá).
// Toma el color y el tamaño del texto que la rodea.
const HEBRA = '{h[0]}{h[1]}'
const LETRAS = '{letras}'
// La hebra acostada, un hilo por constante: en el loader cada uno lleva su propio brillo.
const HILO_1 = '{h1}'
const HILO_2 = '{h2}'

export function Logo() {{
  return (
    <svg className="logo" viewBox="{VB}" role="img" aria-label="Sinapsis" fill="none" stroke="currentColor">
      <g transform="translate(-70 0)" strokeWidth="{swk:.2f}">
        <path d={{HEBRA}} fill="currentColor" stroke="none" />
        <circle cx="{a[0]:.2f}" cy="{a[1]:.2f}" r="{rk:.2f}" fill="currentColor" />
        <circle cx="{b[0]:.2f}" cy="{b[1]:.2f}" r="{rk:.2f}" />
      </g>
      <path strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" d={{LETRAS}} />
    </svg>
  )
}}

const Acostada = ({{ d }}: {{ d: string }}) => (
  <svg viewBox="-288 -92 576 184" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="21">
    <path d={{d}} fill="currentColor" stroke="none" />
    <circle cx="{n1[0]:g}" cy="{n1[1]:g}" r="26" />
    <circle cx="{n2[0]:g}" cy="{n2[1]:g}" r="26" />
  </svg>
)

// Loader: un brillo por hilo, en sentidos opuestos; se cruzan en el medio y el relleno pasa de un nodo al otro. Solo anima transform
// y opacity (overlay.css): el hilo principal está ocupado armando el motor mientras se ve, y cualquier otra propiedad se congelaría.
export function Loader() {{
  return (
    <div className="loader">
      <div className="loader__base"><Acostada d={{HILO_1 + HILO_2}} /></div>
      <div className="loader__ventana"><div className="loader__impulso"><Acostada d={{HILO_1}} /></div></div>
      <div className="loader__ventana loader__ventana--vuelta"><div className="loader__impulso"><Acostada d={{HILO_2}} /></div></div>
      <i className="loader__nodo loader__nodo--a" />
      <i className="loader__nodo loader__nodo--b" />
    </div>
  )
}}
''')

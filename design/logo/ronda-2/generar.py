"""Ronda 2: dos nodos, sin S, sin centro. Uso: python generar.py (requiere numpy y contourpy)."""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
import numpy as np
from contourpy import contour_generator
import generar as g1
g1.OUT = pathlib.Path(__file__).parent
from generar import svg, stroke, ring, palabra, ajustar, f, K

def curva(P, cerrada=False):  # Catmull-Rom a cúbicas
    n = len(P); at = (lambda i: P[i % n]) if cerrada else (lambda i: P[min(max(i, 0), n-1)])
    s = f'M{f(*P[0])}'
    for i in range(n if cerrada else n-1):
        a, b, c, e = at(i-1), at(i), at(i+1), at(i+2)
        s += f'C{f(*(b+(c-a)/6))} {f(*(c-(e-b)/6))} {f(*c)}'
    return s + ('Z' if cerrada else '')
def remuestrear(p, n, cerrada=False):
    if cerrada: p = np.r_[p, p[:1]]
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    t = np.linspace(0, d[-1], n, endpoint=not cerrada)
    return np.c_[np.interp(t, d, p[:, 0]), np.interp(t, d, p[:, 1])]
disco = lambda x, y, r: f'<circle cx="{x:g}" cy="{y:g}" r="{r:g}" fill="{K}"/>'

# ---------- onda: dos ondas opuestas que se cruzan solo en dos nodos ----------
def onda(cx, y, lam, amp, cola, r, sw, medias=1):  # medias: medias ondas entre nodo y nodo
    n = [cx-lam/2, cx+lam/2]; d = ''
    A = lambda x, s: s*amp*np.sin(np.pi*medias*(x-cx+lam/2)/lam)
    for s in (1, -1):
        for a, b in ((cx-lam/2-cola*(1 if s > 0 else .74), n[0]), (n[0], n[1]), (n[1], cx+lam/2+cola*(.74 if s > 0 else 1))):
            x = np.linspace(a, b, 600); p = np.c_[x, y-A(x, s)]
            ok = np.all([np.hypot(p[:, 0]-m, p[:, 1]-y) >= r for m in n], axis=0)
            d += curva(remuestrear(p[ok], 9*medias))
    return stroke(d, sw) + ring(n[0], y, r, sw) + disco(n[1], y, r+sw/2)
D = ajustar(f'<g transform="rotate(-24 128 128)">{onda(128, 128, 98, 46, 62, 15, 13)}</g>', 1.12, 0, 0)
svg('d-simbolo.svg', 256, 256, D)

# ---------- palabra: los dos nodos son los puntos de las íes ----------
let, fin, ies = palabra(20, 122, 88, 13, 34)
svg('d-palabra.svg', round(fin+20), 230, let + onda(sum(ies)/2, 66, ies[1]-ies[0], 25, 112, 13, 10, 2))

# ---------- deformación orgánica, pariente del logo de Tropical ----------
def organico(p, c=(128, 128), k=1.0, fase=0.0):
    v = p-np.array(c); r = np.hypot(*v.T); t = np.arctan2(v[:, 1], v[:, 0]); R = np.minimum(r/105, 1.1)
    e = 1+k*R*(.085*np.cos(3*t+.6+fase)+.055*np.cos(5*t+1.9+fase))
    return np.array(c)+v*e[:, None]

# ---------- E: dos hilos, cada uno nace en su nodo y rodea al otro ----------
def espiral(p=44, vueltas=2, sw=15, k=.9, giro=-28):
    # arcos superiores con centro en un nodo, inferiores en el otro: el corrimiento es un paso
    c0, c1 = 128-p/2, 128+p/2; d = ''; R = np.deg2rad(giro); M = np.array([[np.cos(R), -np.sin(R)], [np.sin(R), np.cos(R)]])
    def arco(c, r, a, b): t = np.linspace(a, b, 200); return np.c_[c+r*np.cos(t), 128-r*np.sin(t)]
    def hilo(q):  # q=0: nace en c0; q=1: nace en c1 (simétrico)
        ps = []; n = 1
        for i in range(1, vueltas+1):
            ps.append(arco(c1, i*p, np.pi, 2*np.pi) if i % 2 else arco(c0, i*p, 0, np.pi))
        P = np.concatenate(ps)
        return P if q == 0 else 256-P
    nodos = []
    for q in (0, 1):
        P = organico(128+(hilo(q)-128)@M.T, k=k); nodos.append(P[0]); d += curva(remuestrear(P, 14*vueltas))
    return stroke(d, sw)+f'<circle cx="{nodos[0][0]:.1f}" cy="{nodos[0][1]:.1f}" r="14" fill="#fff" stroke="{K}" stroke-width="13"/>'+disco(*nodos[1].round(1), 20.5)
E = ajustar(espiral(), 1, -7.3, 2.3)
svg('e-simbolo.svg', 256, 256, E)

# ---------- F: dos nodos distintos, anillos propios adentro y compartidos afuera ----------
def compartido(bandas=((19, 29), (38, 51), (61, 78)), a=(92, 158), b=(166, 100), mezcla=11):
    g = np.linspace(-60, 316, 760); X, Y = np.meshgrid(g, g)
    def dist(c, fase, tam):  # distancia al nodo con lóbulos, como el logo de Tropical
        dx, dy = X-c[0], Y-c[1]; r = np.hypot(dx, dy); t = np.arctan2(dy, dx); q = np.minimum(r/70, 1)
        return r/tam/(1+q*(.09*np.cos(3*t+fase)+.06*np.cos(5*t+2*fase)))
    d1, d2 = dist(a, .5, 1.06), dist(b, 2.2, .94)
    u = -mezcla*np.log(np.exp(-d1/mezcla)+np.exp(-d2/mezcla)); cg = contour_generator(g, g, u); d = ''
    for nv in [v for banda in bandas for v in banda]:
        for l in cg.lines(nv):
            L = np.hypot(*np.diff(l, axis=0).T).sum()
            d += curva(remuestrear(l[:-1], max(10, int(L/18)), True), True)
    return f'<path fill="{K}" fill-rule="evenodd" d="{d}"/>'+f'<circle cx="{a[0]}" cy="{a[1]}" r="7" fill="none" stroke="{K}" stroke-width="6"/>'+disco(*b, 9.5)
F = ajustar(compartido(), 1, 5.5, -7.7)
svg('f-simbolo.svg', 256, 256, F)

for k, s in (('d', D), ('e', E), ('f', F)):
    let, fin, _ = palabra(296, 84, 88, 13, 34)
    svg(f'{k}-horizontal.svg', round(fin+20), 256, s+let)

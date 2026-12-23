"""Ronda 3: la hebra vertical de dos nodos, trazada del dibujo de Rama. Uso: python generar.py (requiere numpy)."""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
import numpy as np
import generar as g1
g1.OUT = pathlib.Path(__file__).parent
from generar import svg, stroke, palabra, f, K

# Un hilo en coordenadas del dibujo (centro entre nodos = 0,0). El otro es el mismo girado 180 grados.
# Tramos cúbicos: punta de arriba, panza izquierda, NODO 1, panza derecha, NODO 2, punta de abajo.
N = np.array([27.5, 94.])
HILO = [np.array(b, float) for b in (
    [(64, -276), (10, -240), (-51, -195), (-51, -150)],
    [(-51, -150), (-51, -125), (-42, -109), (-27.5, -94)],
    [(-27.5, -94), (-3, -68.5), (65, -18), (65, 27)],
    [(65, 27), (65, 55), (48, 73), (27.5, 94)],
    [(27.5, 94), (0, 122), (-45, 182), (-78, 218)])]

def partir(b, t):  # De Casteljau
    a = [b]
    while len(a[-1]) > 1: a.append(a[-1][:-1]*(1-t)+a[-1][1:]*t)
    return np.array([x[0] for x in a]), np.array([x[-1] for x in a[::-1]])
def recortar(b, c, r):  # quita la parte del tramo que cae dentro del nodo c
    p0, p1 = (np.hypot(*(b[i]-c)) < 1e-6 for i in (0, -1))
    if not (p0 or p1): return b
    ts = np.linspace(0, 1, 4001); P = np.array([partir(b, t)[0][-1] for t in ts[::20]])
    fuera = np.hypot(*(P-c).T) >= r; t = ts[::20][np.argmax(fuera)] if p0 else ts[::20][len(P)-1-np.argmax(fuera[::-1])]
    return partir(b, t)[1] if p0 else partir(b, t)[0]

def hebra(alto=228, sw=20, r=26, sx=1., sy=1., cruz=False, cola=1.):
    M = np.array([sx, sy]); n = N*M; tr = [b*M for b in HILO]
    if cola < 1: tr[0] = partir(tr[0], 1-cola)[1]; tr[-1] = partir(tr[-1], cola)[0]
    k = alto/(2*abs(np.concatenate(tr)[:, 1]).max()+sw); P = lambda b: 128+b*k; d = ''
    for s in (1, -1):
        ant = None
        for b in tr:
            b = b*s
            if not cruz: b = recortar(b, n, r)
            if ant is None or np.hypot(*(ant-b[0])) > 1e-6: d += f'M{f(*P(b[0]))}'
            d += f'C{f(*P(b[1]))} {f(*P(b[2]))} {f(*P(b[3]))}'; ant = b[3]
    c1, c2 = P(-n), P(n)
    return (stroke(d, round(sw*k, 2)) + f'<circle cx="{c1[0]:.2f}" cy="{c1[1]:.2f}" r="{(r+sw/2)*k:.2f}" fill="{K}"/>'
            + f'<circle cx="{c2[0]:.2f}" cy="{c2[1]:.2f}" r="{r*k:.2f}" fill="none" stroke="{K}" stroke-width="{sw*k:.2f}"/>')

VERSIONES = {'g': dict(), 'h': dict(cruz=True, sw=15, r=33), 'i': dict(sx=1.42, sy=.86, cola=.8, sw=24, r=29, alto=222)}
for v, o in VERSIONES.items():
    s = hebra(**o); svg(f'{v}-simbolo.svg', 256, 256, s)
    dx = 70 if v != 'i' else 48
    let, fin, _ = palabra(200, 84, 88, 13, 34)
    svg(f'{v}-horizontal.svg', round(fin+20), 256, f'<g transform="translate({-dx} 0)">{s}</g>'+let)

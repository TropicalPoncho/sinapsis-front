"""Genera los SVG de las propuestas de logo. Uso: python generar.py (requiere numpy)."""
import math, pathlib
import numpy as np
OUT = pathlib.Path(__file__).parent
K = '#111'

def svg(name, w, h, body, title='Sinapsis'):
    (OUT / name).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" role="img"><title>{title}</title>{body}</svg>\n', encoding='utf-8')

def stroke(d, sw):
    return f'<path fill="none" stroke="{K}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round" d="{d}"/>'

def ring(x, y, r, sw):
    return f'<circle cx="{x:g}" cy="{y:g}" r="{r:g}" fill="none" stroke="{K}" stroke-width="{sw:g}"/>'

f = lambda *v: ' '.join(f'{a:.2f}'.rstrip('0').rstrip('.') for a in v)
def borde(x, y, r, grados):  # punto del aro donde nace un hilo
    a = math.radians(grados); return x + r*math.cos(a), y - r*math.sin(a)
def hilo(n1, a1, k1, n2, a2, k2):  # hilo entre dos nodos: sale y llega perpendicular al aro
    p, q = borde(*n1, a1), borde(*n2, a2)
    c = p[0]+k1*math.cos(math.radians(a1)), p[1]-k1*math.sin(math.radians(a1))
    d = q[0]+k2*math.cos(math.radians(a2)), q[1]-k2*math.sin(math.radians(a2))
    return f'M{f(*p)}C{f(*c)} {f(*d)} {f(*q)}'

# ---------- letras: monolínea ancha, una sola curva (semicírculo de radio q) ----------
def palabra(x0, y0, h, sw, gap, nodo_i=None):
    q = h/4; W = h*1.5; out = []; ies = []; x = x0
    for ch in 'SINAPSIS':
        X = lambda v: x+v
        Y = lambda v: y0+v
        if ch == 'S':
            w = W*.98
            out.append(f'M{f(X(w-q*.35),Y(0))}H{f(X(q))}A{f(q,q)} 0 0 0 {f(X(q),Y(2*q))}H{f(X(w-q))}A{f(q,q)} 0 0 1 {f(X(w-q),Y(h))}H{f(X(q*.35))}')
        elif ch == 'I': w = 0; ies.append(x); out.append(f'M{f(X(0),Y(0))}V{f(Y(h))}')
        elif ch == 'N': w = W*.92; out.append(f'M{f(X(0),Y(h))}V{f(Y(0))}L{f(X(w),Y(h))}V{f(Y(0))}')
        elif ch == 'A':
            w = W*1.12; t = .68
            out.append(f'M{f(X(0),Y(h))}L{f(X(w/2),Y(0))}L{f(X(w),Y(h))}M{f(X(w/2*(1-t)),Y(h*t))}H{f(X(w/2*(1+t)))}')
        elif ch == 'P': w = W*.95; r = h*.31; out.append(f'M{f(X(0),Y(h))}V{f(Y(0))}H{f(X(w-r))}A{f(r,r)} 0 0 1 {f(X(w-r),Y(2*r))}H{f(X(0))}')
        x += w + gap
        if ch in 'A': x -= gap*.35
        if ch == 'N': x -= gap*.35
    return stroke(''.join(out), sw), x-gap, ies

# ---------- A: S de dos hilos ----------
def hebra(sw=13, r=17):
    n1, n2, n3 = (190, 58), (128, 128), (66, 198)
    ext = hilo((*n1, r), 128, 66, (*n2, r), 188, 150)
    inte = hilo((*n1, r), 205, 42, (*n2, r), 138, 46)
    return n1, n2, n3, ext, inte
def simbolo_a(sw=13, r=17):
    n1, n2, n3, e, i = hebra(sw, r)
    g = stroke(e+i, sw)
    return g + f'<g transform="rotate(180 128 128)">{g}</g>' + ''.join(ring(*n, r, sw) for n in (n1, n2, n3))
def ajustar(g, k, dx, dy):  # centra y lleva a tamaño dentro de 256x256
    return f'<g transform="translate({128+dx*k:g} {128+dy*k:g}) scale({k}) translate(-128 -128)">{g}</g>'
A = ajustar(simbolo_a(), 1.2, 0, 0)
if __name__ == "__main__": svg('a-simbolo.svg', 256, 256, A)

# ---------- B: la hebra del dibujo apoyada en las dos íes ----------
def hebra_b(xs, y, r, sw, amp, cola, abajo=None):
    abajo = abajo or amp
    a, m, b = [(x, y, r) for x in xs]
    m = (m[0], y, r*1.25)
    d = ''
    for p, q in ((a, m), (m, b)):
        L = (q[0]-p[0])*.36
        d += hilo(p, amp, L, q, 180-amp, L) + hilo(p, -abajo, L, q, 180+abajo, L)
    for n, s in ((a, -1), (b, 1)):
        for sg, l in ((1, 1), (-1, .72)):
            an = sg*amp if s > 0 else 180-sg*amp
            p = borde(*n, an); L = cola*l
            d += f'M{f(*p)}q{f(s*L*.38, -sg*L*.36, s*L, -sg*L*.2)}'
    return stroke(d, sw) + ''.join(ring(*n, sw) for n in (a, m, b))
let, fin, ies = palabra(20, 142, 88, 13, 34)
medio = sum(ies)/2
if __name__ == "__main__": svg('b-palabra.svg', round(fin+20), 250, let + hebra_b((ies[0], medio, ies[1]), 84, 15, 11, 40, 118, 20))
# símbolo B: el mismo cruce, en diagonal
if __name__ == "__main__": svg('b-simbolo.svg', 256, 256, ajustar(f'<g transform="rotate(-38 128 128)">{hebra_b((46,128,210),128,13,13,36,46)}</g>', 1, 5.8, 5))

# ---------- C: el nodo de la red, curvas de nivel alrededor de un centro ----------
def suave(p, n):
    p = p[:-1]; d = np.r_[0, np.cumsum(np.hypot(*np.diff(np.r_[p, p[:1]], axis=0).T))]
    pp = np.r_[p, p[:1]]; t = np.linspace(0, d[-1], n, endpoint=False)
    P = np.c_[np.interp(t, d, pp[:, 0]), np.interp(t, d, pp[:, 1])]
    s = f'M{f(*P[0])}'
    for i in range(n):
        a, b, c, e = P[i-1], P[i], P[(i+1) % n], P[(i+2) % n]
        s += f'C{f(*(b+(c-b)*0+(c-a)/6))} {f(*(c-(e-b)/6))} {f(*c)}'
    return s+'Z'
def simbolo_c(sw=14):
    d = ''; t = np.linspace(0, 2*np.pi, 721)
    for k, R in enumerate((44, 75, 106)):
        e = .05+.035*k
        rr = R*(1+e*np.cos(5*t+.35*k)*.72+e*np.cos(2*t+1.1+.2*k)*.45)
        d += suave(np.c_[128+rr*np.cos(t), 128+rr*np.sin(t)], 40)
    return stroke(d, sw)+f'<circle cx="128" cy="128" r="17" fill="{K}"/>'
C = ajustar(simbolo_c(), 1.02, -6.2, 5.3)
if __name__ == "__main__": svg('c-simbolo.svg', 256, 256, C)

# ---------- lockups horizontales A y C ----------
for k, s in (('a', A), ('c', C)):
    let, fin, _ = palabra(300, 84, 88, 13, 34)
    if __name__ == "__main__": svg(f'{k}-horizontal.svg', round(fin+20), 256, s+let)

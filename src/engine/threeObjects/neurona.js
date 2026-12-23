// Estilo `?estilo=neurona`: la piel de "neurona real". No cambia los datos: cada nodo se dibuja como una neurona (en lugar de su
// shape o logo) y cada vínculo como un tubo orgánico, grueso en las puntas y fino al medio.
// ponytail: prototipo. Sin bloom ni desenfoque (caros en celular): el brillo es mezcla aditiva y un sprite. Cada nodo suma 3 draw calls;
// si el celular no llega, instancing de membranas y dendritas.
import { resolveTHREE } from './threeGlobal.js';
const THREE = resolveTHREE();
import { ThreeObject } from './ThreeObject.js';
import { ThreeObjectManager } from './ThreeObjectManager.js';
import { colorDeVinculo } from '../../lib/red/coloresVinculo.ts';

export const FONDO_NEURONA = '#061e27';
const RADIO_SOMA = 20;
const BASE = new THREE.Color('#8fb8ff'); // el celeste violáceo del tejido; el color curado lo tiñe

function azar(semilla) {
    let a = 2166136261;
    for (const c of String(semilla)) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
    return () => ((a = Math.imul(a ^ (a >>> 15), 2246822519) + 1) >>> 0) / 4294967296;
}

// Brillo en el borde (fresnel): la membrana se ve translúcida y deja pasar el núcleo.
const VERTEX = `varying vec3 vN; varying vec3 vV;
void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -p.xyz; gl_Position = projectionMatrix * p; }`;
const FRAGMENT = `uniform vec3 color; uniform float base; uniform float borde; varying vec3 vN; varying vec3 vV;
void main() { float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(color + f * f * 0.5, base + borde * pow(f, 2.0)); }`;
const membrana = (color, base, borde) => new THREE.ShaderMaterial({
    uniforms: { color: { value: color }, base: { value: base }, borde: { value: borde } },
    vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
});

function geometriaSoma() {
    const g = new THREE.IcosahedronGeometry(RADIO_SOMA, 4);
    const p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        const n = v.clone().normalize();
        v.multiplyScalar(1 + 0.16 * Math.sin(n.x * 4.1 + n.y * 2.3) * Math.sin(n.z * 3.7 + n.x * 1.9) + 0.07 * Math.sin(n.y * 9 + n.z * 7));
        p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
}

// Ramitas que salen del soma y se afinan, con una bifurcación cada una. Una sola geometría por variante.
function geometriaDendritas(variante) {
    const r = azar('dendritas' + variante), pos = [], nor = [];
    const alAzar = () => new THREE.Vector3(r() - 0.5, r() - 0.5, (r() - 0.5) * 0.7).normalize();
    const rama = (desde, dir, largo, grosor, hijas) => {
        const medio = desde.clone().addScaledVector(dir, largo * 0.5).addScaledVector(alAzar(), largo * 0.22);
        const fin = desde.clone().addScaledVector(dir, largo).addScaledVector(alAzar(), largo * 0.3);
        const curva = new THREE.CatmullRomCurve3([desde, medio, fin]);
        const tubo = new THREE.TubeGeometry(curva, 10, grosor, 5).toNonIndexed();
        const p = tubo.attributes.position, centro = new THREE.Vector3(), v = new THREE.Vector3();
        for (let i = 0; i < p.count; i++) {
            const t = tubo.attributes.uv.getX(i);
            curva.getPointAt(t, centro);
            v.fromBufferAttribute(p, i).sub(centro).multiplyScalar(1 - 0.85 * t).add(centro);
            pos.push(v.x, v.y, v.z);
        }
        nor.push(...tubo.attributes.normal.array);
        tubo.dispose();
        if (hijas) rama(curva.getPointAt(0.55), dir.clone().add(alAzar()).normalize(), largo * 0.6, grosor * 0.45, hijas - 1);
    };
    for (let i = 0; i < 6; i++) {
        const dir = alAzar();
        rama(dir.clone().multiplyScalar(RADIO_SOMA * 0.8), dir, 28 + r() * 30, 3.4, 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return g;
}

let resplandor;
function texturaResplandor() {
    if (resplandor) return resplandor;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.3)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    return (resplandor = new THREE.CanvasTexture(c));
}

const halo = (color, lado, opacidad) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texturaResplandor(), color, opacity: opacidad, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.scale.setScalar(lado);
    return s;
};

// La neurona reemplaza al objeto del nodo (shape o logo): soma, núcleo encendido, dendritas y halo. El color curado solo la tiñe.
export class NeuronaThreeObject extends ThreeObject {
    static type = 'Neurona';

    constructor(node) {
        super(node);
        const r = azar(node.id);
        const color = BASE.clone().lerp(new THREE.Color(node.color ?? '#8fb8ff'), 0.4);
        const variante = Math.floor(r() * 4);
        const soma = new THREE.Mesh(ThreeObject.getSharedGeometry('soma', geometriaSoma), membrana(color, 0.12, 0.75));
        const nucleo = new THREE.Mesh(ThreeObject.getSharedGeometry('nucleo', geometriaSoma), membrana(color.clone().lerp(new THREE.Color('#ffffff'), 0.6), 0.55, 0.4));
        nucleo.scale.setScalar(0.45);
        const ramas = new THREE.Mesh(ThreeObject.getSharedGeometry(`dendritas-${variante}`, () => geometriaDendritas(variante)), membrana(color, 0.18, 0.5));
        for (const o of [soma, nucleo, ramas]) o.rotation.z = r() * Math.PI * 2;
        const luces = [halo(color, RADIO_SOMA * 4.5, 0.35), halo(new THREE.Color('#ffffff'), RADIO_SOMA * 1.7, 0.6)];
        // el clic y el hover son los del soma: las ramas y la luz no atajan
        for (const o of [nucleo, ramas, ...luces]) o.raycast = () => {};
        this.mesh.add(soma, nucleo, ramas, ...luces);
    }

    animate() {} // quieta: el movimiento son los pulsos de los tubos
}
ThreeObjectManager.registerType(NeuronaThreeObject.type, NeuronaThreeObject);

// Luces sueltas del fondo, en el lugar del paisaje.
export function lucesDeFondo() {
    const r = azar('fondo'), grupo = new THREE.Group();
    for (let i = 0; i < 70; i++) {
        const s = halo(new THREE.Color(['#7fe7ff', '#b48cff', '#ffb070', '#ff7ad9'][i % 4]), 12 + r() ** 3 * 90, 0.1 + r() * 0.2);
        s.position.set((r() - 0.5) * 2400, (r() - 0.5) * 1600, -250 - r() * 900);
        s.raycast = () => {};
        grupo.add(s);
    }
    return grupo;
}

// El tubo se deforma en la GPU: la geometría es un cilindro unitario (ángulo, t) compartido y cada vínculo pasa solo sus dos puntas.
function geometriaTubo(largo = 40, lados = 7) {
    const pos = [], idx = [];
    for (let i = 0; i <= largo; i++) for (let j = 0; j <= lados; j++) {
        const a = (j / lados) * Math.PI * 2;
        pos.push(Math.cos(a), Math.sin(a), i / largo);
    }
    for (let i = 0; i < largo; i++) for (let j = 0; j < lados; j++) {
        const a = i * (lados + 1) + j, b = a + lados + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    return g;
}

const TUBO_VERTEX = `uniform vec3 desde; uniform vec3 hasta; uniform float fase; uniform float virtualidad;
varying float vT; varying vec3 vN; varying vec3 vV;
vec3 punto(float t, vec3 u, vec3 w, float largo) {
    float curva = sin(t * 3.14159);
    return mix(desde, hasta, t) + u * curva * largo * (0.12 * sin(fase) + 0.035 * sin(t * 11.0 + fase * 3.0))
                                + w * curva * largo * (0.08 * cos(fase * 1.7) + 0.025 * sin(t * 17.0 + fase));
}
void main() {
    float t = position.z;
    vec3 d = hasta - desde; float largo = max(length(d), 0.001); vec3 dir = d / largo;
    vec3 u = normalize(cross(dir, abs(dir.z) < 0.9 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0))); vec3 w = cross(dir, u);
    vec3 eje = normalize(punto(min(t + 0.01, 1.0), u, w, largo) - punto(max(t - 0.01, 0.0), u, w, largo));
    vec3 a = normalize(cross(eje, w)); vec3 b = cross(eje, a);
    vec3 n = a * position.x + b * position.y;
    float radio = 1.9 + 8.0 * pow(abs(2.0 * t - 1.0), 5.0) + 0.5 * sin(t * 29.0 + fase * 5.0);
    // El puente virtual no es un vínculo curado: fibra más fina (un punteado sobre tubos se lee como bloques)
    vec4 p = modelViewMatrix * vec4(punto(t, u, w, largo) + n * radio * (1.0 - 0.6 * virtualidad), 1.0);
    vT = t; vN = normalize(normalMatrix * n); vV = -p.xyz;
    gl_Position = projectionMatrix * p;
}`;
const TUBO_FRAGMENT = `uniform vec3 color; uniform float time; uniform float fase; uniform float virtualidad;
varying float vT; varying vec3 vN; varying vec3 vV;
void main() {
    float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
    float pulso = exp(-pow((fract(vT - time * 0.18 + fase * 0.16) - 0.5) * 22.0, 2.0));
    gl_FragColor = vec4(color + f * 0.25 + pulso, (0.45 + 0.5 * f * f + pulso * 0.6) * (virtualidad > 0.5 ? 0.7 : 1.0));
}`;

export class TuboVinculo {
    constructor(link) {
        const color = new THREE.Color(colorDeVinculo(link.tipoVinculo)).lerp(BASE, 0.3);
        this.material = new THREE.ShaderMaterial({
            uniforms: {
                desde: { value: new THREE.Vector3() }, hasta: { value: new THREE.Vector3() }, time: { value: 0 },
                color: { value: color }, fase: { value: azar(link.id)() * Math.PI * 2 }, virtualidad: { value: link.virtual ? 1 : 0 },
            },
            vertexShader: TUBO_VERTEX, fragmentShader: TUBO_FRAGMENT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        });
        this.mesh = new THREE.Mesh(ThreeObject.getSharedGeometry('tubo', geometriaTubo), this.material);
        this.mesh.frustumCulled = false; // la forma real sale del shader, la caja de la geometría no sirve
        this.mesh.raycast = () => {};
        this.mesh.onBeforeRender = () => { this.material.uniforms.time.value = performance.now() / 1000; };
    }

    setPosition(start, end) {
        this.material.uniforms.desde.value.set(start.x, start.y, start.z || 0);
        this.material.uniforms.hasta.value.set(end.x, end.y, end.z || 0);
    }
}

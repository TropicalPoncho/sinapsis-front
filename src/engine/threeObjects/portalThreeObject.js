import { resolveTHREE } from './threeGlobal.js';
const THREE = resolveTHREE();
import { ThreeObject } from './ThreeObject.js';

// La abertura es el lóbulo central entre dos ondas en contrafase, x = ±ANCHO·sin(πu): media altura ALTO, medio ancho ANCHO.
const ALTO = 24;
const ANCHO = 11; // por defecto; `openingWidth` lo cambia
const ANCHO_MAX = 20; // las texturas del bosque cubren la abertura más ancha
const PX = 12; // píxeles de textura por unidad del mundo

// Capas de atrás hacia adelante: [profundidad, color del follaje, cantidad de árboles, altura máxima]. La más lejana es el cielo.
const CAPAS = [
    [-34, null, 0, 0],
    [-22, '#5f8f86', 26, 26],
    [-13, '#3d6b5c', 15, 30],
    [-7, '#24493a', 8, 34],
    [-2.5, '#0d2419', 4, 30],
];

// Azar fijo por capa: todos los portales comparten las mismas texturas.
const azarDe = (semilla) => () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;

function hojas(ctx, x, y, radio, color, azar) {
    for (let i = 0; i < 70; i++) {
        const a = azar() * Math.PI * 2;
        const d = Math.sqrt(azar()) * radio;
        const py = y + Math.sin(a) * d * 0.7;
        // arriba de cada mata entra luz, abajo queda en sombra
        ctx.fillStyle = color.clone().offsetHSL(0, 0, (y - py) / radio * 0.09 + (azar() - 0.5) * 0.06).getStyle();
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(a) * d, py, radio * 0.13, radio * 0.06, azar() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
    }
}

// Árbol de copa: ramas que se abren y se afinan, con matas de hojas en las puntas.
function rama(ctx, x, y, angulo, largo, grosor, nivel, color, azar) {
    const x2 = x + Math.cos(angulo) * largo;
    const y2 = y + Math.sin(angulo) * largo;
    ctx.strokeStyle = color.clone().multiplyScalar(0.45).getStyle();
    ctx.lineWidth = grosor;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo((x + x2) / 2 + (azar() - 0.5) * largo * 0.3, (y + y2) / 2, x2, y2);
    ctx.stroke();
    if (nivel <= 1) hojas(ctx, x2, y2, largo * 0.95, color, azar);
    if (nivel === 0) return;
    for (const lado of [-1, 1]) {
        rama(ctx, x2, y2, angulo + lado * (0.25 + azar() * 0.45), largo * (0.68 + azar() * 0.14), grosor * 0.6, nivel - 1, color, azar);
    }
}

// Conífera: tronco recto y pisos de ramas caídas hechas de agujas.
function pino(ctx, x, base, alto, color, azar) {
    ctx.fillStyle = color.clone().multiplyScalar(0.45).getStyle();
    ctx.beginPath();
    ctx.moveTo(x - alto * 0.022, base);
    ctx.lineTo(x, base - alto);
    ctx.lineTo(x + alto * 0.022, base);
    ctx.fill();
    for (let t = 0.18; t < 0.98; t += 0.035) {
        const y = base - alto * t;
        const vuelo = alto * 0.24 * (1 - t) + alto * 0.02;
        for (const lado of [-1, 1]) {
            const largo = vuelo * (0.65 + azar() * 0.55);
            for (let i = 0; i < 22; i++) {
                const d = i / 22;
                const px = x + lado * largo * d;
                const py = y + largo * 0.45 * d * d;
                ctx.strokeStyle = color.clone().offsetHSL(0, 0, (azar() - 0.5) * 0.1).getStyle();
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.moveTo(px, py);
                ctx.lineTo(px + lado * azar() * 6, py + 3 + azar() * largo * 0.14 * (1 - d));
                ctx.stroke();
            }
        }
    }
}

function pintarCapa(indice) {
    const [z, tono, cantidad, altura] = CAPAS[indice];
    const ancho = 2 * (ANCHO_MAX - z * 1.2);
    const alto = 2 * ALTO - z * 1.5;
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(ancho * PX);
    lienzo.height = Math.round(alto * PX);
    const ctx = lienzo.getContext('2d');
    const azar = azarDe(11 + indice * 97);
    const { width: w, height: h } = lienzo;
    if (!tono) {
        // cielo con un claro de luz detrás del bosque
        const cielo = ctx.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, h * 0.6);
        cielo.addColorStop(0, '#f4ffe9');
        cielo.addColorStop(0.35, '#9ccfc0');
        cielo.addColorStop(1, '#0f2f33');
        ctx.fillStyle = cielo;
        ctx.fillRect(0, 0, w, h);
    } else {
        const color = new THREE.Color(tono);
        const suelo = h / 2 + ALTO * PX * 0.6;
        for (let i = 0; i < cantidad; i++) {
            const x = ((i + azar()) / cantidad) * w;
            const base = suelo + azar() * 2 * PX;
            const tam = altura * PX * (0.55 + azar() * 0.45);
            ctx.lineCap = 'round';
            if (azar() < 0.55) pino(ctx, x, base, tam, color, azar);
            else rama(ctx, x, base, -Math.PI / 2 + (azar() - 0.5) * 0.2, tam * 0.3, tam * 0.045, 4, color, azar);
        }
        ctx.fillStyle = color.clone().multiplyScalar(0.6).getStyle();
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w + PX; x += PX) ctx.lineTo(x, suelo + Math.sin(x * 0.011 + indice) * 1.5 * PX);
        ctx.lineTo(w, h);
        ctx.fill();
    }
    const textura = new THREE.CanvasTexture(lienzo);
    textura.colorSpace = THREE.SRGBColorSpace;
    return { textura, ancho, alto, z };
}

let capas; // se pintan una sola vez, con el primer portal

// El recorte sale de la mirada: un punto de una capa se ve solo si el rayo cámara→punto cruza el plano del portal por dentro de la abertura.
// Sin stencil y con paralaje real. Visto desde atrás, el bosque se espeja al otro lado.
function materialCapa(textura, abertura) {
    return new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { mapa: { value: textura }, abertura },
        vertexShader: `
            uniform float profundidad;
            varying vec2 vUv; varying vec3 vPunto; varying vec3 vCamara;
            void main() {
                vUv = uv;
                vCamara = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
                vPunto = vec3(position.xy, profundidad * (vCamara.z < 0.0 ? -1.0 : 1.0));
                gl_Position = projectionMatrix * modelViewMatrix * vec4(vPunto, 1.0);
            }`,
        fragmentShader: `
            uniform sampler2D mapa; uniform float abertura;
            varying vec2 vUv; varying vec3 vPunto; varying vec3 vCamara;
            void main() {
                vec2 cruce = mix(vCamara.xy, vPunto.xy, vCamara.z / (vCamara.z - vPunto.z));
                if (abs(cruce.y) > ${ALTO.toFixed(1)} || abs(cruce.x) > abertura * cos(cruce.y / ${ALTO.toFixed(1)} * 1.5708)) discard;
                gl_FragColor = texture2D(mapa, vUv);
                #include <colorspace_fragment>
            }`,
    });
}

// Una de las dos ondas; `lado` la pone en contrafase. Fuera de 0..1 el seno cambia de signo y las colas se cruzan.
function onda(lado, ancho) {
    const puntos = [];
    for (let i = 0; i <= 120; i++) {
        const u = -0.4 + 1.8 * (i / 120);
        puntos.push(new THREE.Vector3(lado * ancho * Math.sin(Math.PI * u), (u * 2 - 1) * ALTO, 0));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(puntos), 160, 0.35, 6);
}

// Portal: dos ondas sinusoidales y, solo en la abertura que forman en el centro, un bosque en profundidad.
export class PortalThreeObject extends ThreeObject {

    static type = 'Portal';

    constructor(node) {
        super(node);
        capas ??= CAPAS.map((_, i) => pintarCapa(i));
        this.ancho = node.openingWidth ?? ANCHO;
        this.abertura = { value: this.ancho };
        const interior = capas.map(({ textura, ancho, alto, z }, i) => {
            const material = materialCapa(textura, this.abertura);
            material.uniforms.profundidad = { value: z };
            const plano = new THREE.Mesh(ThreeObject.getSharedGeometry(`portal-capa-${i}`, () => new THREE.PlaneGeometry(ancho, alto)), material);
            plano.renderOrder = i + 1;
            plano.frustumCulled = false;
            return plano;
        });
        this.ondas = [-1, 1].map((lado) => new THREE.Mesh(
            ThreeObject.getSharedGeometry(`portal-onda-${lado}-${this.ancho}`, () => onda(lado, this.ancho)),
            new THREE.MeshBasicMaterial({ color: node.color ?? 0xffffff }),
        ));

        for (const o of [...interior, ...this.ondas]) o.raycast = () => {}; // el clic es de la hitbox
        this.mesh.add(...interior, ...this.ondas);
        this.agregarHitbox(this.size);
    }

    // Las ondas respiran y la abertura las sigue
    animate() {
        super.animate();
        const escala = 1 + 0.08 * Math.sin(this.globalUniforms.time.value * 2);
        this.abertura.value = this.ancho * escala;
        for (const o of this.ondas) o.scale.x = escala;
    }
}

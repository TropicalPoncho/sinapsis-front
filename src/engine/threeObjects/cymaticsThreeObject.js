import { resolveTHREE } from './threeGlobal.js';
const THREE = resolveTHREE();
import { ThreeObject } from './ThreeObject.js';
import { azar } from './trazo.js';

const VERTEX = `
uniform float time;
uniform float radio;
uniform float petalos;
uniform float anillos;
attribute float semilla;
varying float junto;

// Figura estacionaria sobre el disco: petalos alrededor por anillos hacia afuera. Cada paso i es otra "nota".
float figura(vec2 p, float i) {
    float r = length(p);
    float n = petalos * (1.0 + mod(i, 2.0));
    float k = anillos + mod(i, 3.0);
    return cos(n * atan(p.y, p.x)) * sin(3.14159 * k * r) * r + 0.45 * cos(3.14159 * (k + 0.5) * r);
}
float onda(vec2 p) {
    float paso = time * 0.17;
    return mix(figura(p, floor(paso)), figura(p, floor(paso) + 1.0), smoothstep(0.65, 1.0, fract(paso)));
}

void main() {
    vec2 p = position.xy;
    // la arena corre desde donde vibra hacia las líneas quietas; el resto de los granos queda flotando y dibuja el agua
    bool agua = semilla < 0.4;
    for (int j = 0; j < (agua ? 0 : 3); j++) {
        float f = onda(p);
        vec2 g = vec2(onda(p + vec2(0.004, 0.0)) - f, onda(p + vec2(0.0, 0.004)) - f) / 0.004;
        vec2 salto = f * g / (dot(g, g) + 1.0);
        p -= salto * min(1.0, 0.06 / max(length(salto), 0.0001));
    }
    p /= max(1.0, length(p));
    float resto = abs(onda(p));
    junto = 1.0 - smoothstep(0.0, 0.35, resto);
    if (agua) junto = 0.55 * smoothstep(0.2, 1.1, resto); // en el agua brillan las crestas
    vec2 temblor = vec2(sin(time * 13.0 + semilla * 40.0), cos(time * 11.0 + semilla * 71.0)) * (0.004 + 0.02 * resto);
    float alto = 0.18 * onda(position.xy) * sin(time * 6.0);
    vec4 mv = modelViewMatrix * vec4(vec3(p + temblor, alto) * radio, 1.0);
    gl_PointSize = clamp(radio * 0.02 * length(modelViewMatrix[0].xyz) * projectionMatrix[1][1] * 450.0 / -mv.z, 1.0, 5.0);
    gl_Position = projectionMatrix * mv;
}`;

const FRAGMENT = `
uniform vec3 tono;
varying float junto;
void main() {
    if (length(gl_PointCoord - 0.5) > 0.5) discard;
    gl_FragColor = vec4(mix(tono * 0.55, mix(tono, vec3(1.0), 0.7), junto), 0.35 + 0.65 * junto);
}`;

// Cimática: granos (arena o agua) sobre un disco que vibra y va pasando de una figura a otra.
export class CymaticsThreeObject extends ThreeObject {

    static type = 'Cymatics';

    constructor(node) {
        super(node);
        const granos = Math.round(node.grainCount ?? 5000);
        const posiciones = new Float32Array(granos * 3);
        const semillas = new Float32Array(granos);
        for (let i = 0; i < granos; i++) {
            const r = Math.sqrt((i + 0.5) / granos); // espiral: cubre el disco parejo
            posiciones.set([r * Math.cos(i * 2.39996), r * Math.sin(i * 2.39996), 0], i * 3);
            semillas[i] = azar(i);
        }
        const geometria = new THREE.BufferGeometry();
        geometria.setAttribute('position', new THREE.BufferAttribute(posiciones, 3));
        geometria.setAttribute('semilla', new THREE.BufferAttribute(semillas, 1));
        const material = new THREE.ShaderMaterial({
            vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false,
            uniforms: {
                time: this.globalUniforms.time,
                radio: { value: this.size },
                petalos: { value: Math.round(node.symmetryCount ?? 6) },
                anillos: { value: Math.round(node.ringCount ?? 3) },
                tono: { value: new THREE.Color(node.color ?? 0xffffff) },
            },
        });
        this.disco = new THREE.Points(geometria, material);
        this.disco.raycast = () => {}; // el clic es de la esfera invisible
        this.disco.frustumCulled = false; // el shader mueve los granos
        this.mesh.add(this.disco);
        this.agregarHitbox(this.size);
    }

    animate() {
        super.animate();
        const t = this.globalUniforms.time.value;
        this.disco.rotation.set(Math.sin(t * 0.23) * 0.25, Math.sin(t * 0.31) * 0.25, t * 0.05);
    }
}

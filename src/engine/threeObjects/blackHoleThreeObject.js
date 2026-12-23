import { resolveTHREE } from './threeGlobal.js';
const THREE = resolveTHREE();
import { ThreeObject } from './ThreeObject.js';

const PUNTOS = 360;

// Zigzag de 0 a 1 (dientes parejos); el desorden lo ponen las fases y amplitudes de `lazo`.
const diente = (x) => Math.abs((x - Math.floor(x)) * 2 - 1);

// Un lazo cerrado, dentado e irregular: trazo de lapicera. Las frecuencias de las ondas lentas son enteras para que cierre sin salto.
function lazo(radio, fase, onda) {
    const posiciones = new Float32Array(PUNTOS * 3);
    for (let i = 0; i < PUNTOS; i++) {
        const t = i / PUNTOS;
        const a = t * Math.PI * 2;
        const largoDiente = 0.5 + 0.5 * Math.abs(Math.sin(a * 3 + fase) * Math.cos(a * 5 - fase));
        const r = radio * (1 + onda * (0.05 * Math.sin(a * 2 + fase) + 0.07 * Math.sin(a * 9 - fase)
            + 0.14 * largoDiente * diente(t * 34 + 0.35 * Math.sin(a * 7 + fase))));
        posiciones.set([Math.cos(a) * r, radio * 0.05 * onda * Math.sin(a * 4 + fase), Math.sin(a) * r], i * 3);
    }
    const geometria = new THREE.BufferGeometry();
    geometria.setAttribute('position', new THREE.BufferAttribute(posiciones, 3));
    return geometria;
}

// Agujero negro: esfera negra que tapa lo de atrás y, en vez del disco de acreción rojo, lazos blancos irregulares inclinados que
// giran a distinta velocidad.
export class BlackHoleThreeObject extends ThreeObject {

    static type = 'BlackHole';

    constructor(node) {
        super(node);
        const nucleo = new THREE.Mesh(
            ThreeObject.getSharedGeometry('blackHole-nucleo', () => new THREE.SphereGeometry(this.size * 0.55, 32, 16)),
            new THREE.MeshBasicMaterial({ color: 0x000000 }),
        );
        const disco = new THREE.Group();
        disco.rotation.set(0.35, 0, 0.55);
        this.lazos = Array.from({ length: node.ringCount ?? 4 }, (_, i) => {
            const escala = 0.9 + i * 0.19;
            const linea = new THREE.LineLoop(
                lazo(this.size * escala, i * 1.7, node.ringWave ?? 1), // geometría propia: depende de sus controles
                new THREE.LineBasicMaterial({ color: node.color ?? 0xffffff, transparent: true, opacity: Math.max(0.3, 0.95 - i * 0.12) }),
            );
            linea.rotation.x = ((i % 4) - 1.5) * 0.07;
            linea.raycast = () => {}; // el clic es del núcleo
            disco.add(linea);
            return linea;
        });
        this.mesh.add(nucleo, disco);
    }

    animate() {
        super.animate();
        const t = this.globalUniforms.time.value;
        this.lazos.forEach((linea, i) => { linea.rotation.y = t * (0.6 - i * 0.11); });
    }
}

import { resolveTHREE } from './threeGlobal.js';
const THREE = resolveTHREE();
import { ThreeObject } from './ThreeObject.js';
import { azar, trazos } from './trazo.js';

// Estrella de púas: puntas de distinto largo en todas las direcciones, dibujadas como dos V cruzadas.
export class SpikeStarThreeObject extends ThreeObject {

    static type = 'SpikeStar';

    constructor(node) {
        super(node);
        const cantidad = Math.round(node.starPoints ?? 30);
        const largo = node.starPointLength ?? 1;
        const ancho = node.starPointWidth ?? 1;
        const curvas = [];
        for (let i = 0; i < cantidad; i++) {
            // espiral de Fibonacci: reparte las puntas parejo sobre la esfera
            const y = 1 - (2 * (i + 0.5)) / cantidad;
            const a = i * 2.39996;
            const eje = new THREE.Vector3(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y));
            const u = new THREE.Vector3(0, 1, 0).cross(eje).normalize();
            if (!u.lengthSq()) u.set(1, 0, 0);
            const v = eje.clone().cross(u);
            const base = eje.clone().multiplyScalar(this.size * 0.4);
            const punta = eje.clone().multiplyScalar(this.size * (0.4 + (0.4 + 0.8 * azar(i)) * largo));
            for (const lado of [u, v]) {
                const borde = lado.clone().multiplyScalar(this.size * 0.14 * ancho);
                const izquierda = base.clone().add(borde);
                const derecha = base.clone().sub(borde);
                curvas.push({ puntos: [izquierda, izquierda.clone().lerp(punta, 0.5), punta] });
                curvas.push({ puntos: [punta, derecha.clone().lerp(punta, 0.5), derecha] });
            }
        }
        this.giro = trazos(curvas, this.size * 0.012, node.color);
        this.mesh.add(this.giro);
        this.agregarHitbox(this.size);
    }

    animate() {
        super.animate();
        this.giro.rotation.y = this.globalUniforms.time.value * 0.4;
    }
}

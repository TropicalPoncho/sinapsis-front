import { resolveTHREE } from './threeGlobal.js';
const THREE = resolveTHREE();
import { ThreeObject } from './ThreeObject.js';
import { trazos } from './trazo.js';

// Capas onduladas apiladas que casi forman una esfera.
export class StripedOrbThreeObject extends ThreeObject {

    static type = 'StripedOrb';

    constructor(node) {
        super(node);
        const capas = Math.round(node.layerCount ?? 16);
        const onda = node.layerWave ?? 1;
        const separacion = node.layerGap ?? 1;
        const curvas = Array.from({ length: capas }, (_, i) => {
            const h = 1 - (2 * (i + 0.5)) / capas;
            const radio = this.size * Math.sqrt(1 - h * h);
            return { cerrada: true, puntos: Array.from({ length: 36 }, (_, j) => {
                const a = (j / 36) * Math.PI * 2;
                const sube = Math.sin(a * 3 + i * 0.6) + 0.5 * Math.sin(a * 5 - i * 0.9);
                return new THREE.Vector3(Math.cos(a) * radio, this.size * (h * separacion + sube * 0.06 * onda), Math.sin(a) * radio);
            }) };
        });
        this.giro = trazos(curvas, this.size * 0.014, node.color);
        this.giro.rotation.z = 0.35;
        this.mesh.add(this.giro);
        this.agregarHitbox(this.size);
    }

    animate() {
        super.animate();
        this.giro.rotation.y = this.globalUniforms.time.value * 0.5;
    }
}

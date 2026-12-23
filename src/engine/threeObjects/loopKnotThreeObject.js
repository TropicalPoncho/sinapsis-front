import { resolveTHREE } from './threeGlobal.js';
const THREE = resolveTHREE();
import { ThreeObject } from './ThreeObject.js';
import { azar, trazos } from './trazo.js';

// Líneas retorcidas en lazos: pétalos que salen del centro y vuelven, cada uno en otra dirección.
export class LoopKnotThreeObject extends ThreeObject {

    static type = 'LoopKnot';

    constructor(node) {
        super(node);
        const lazos = Math.round(node.loopCount ?? 7);
        const torsion = node.loopTwist ?? 1;
        const curvas = Array.from({ length: lazos }, (_, i) => {
            const giro = new THREE.Euler(azar(i) * Math.PI * 2, azar(i + 50) * Math.PI * 2, (i / lazos) * Math.PI * 2);
            return { cerrada: true, puntos: Array.from({ length: 32 }, (_, j) => {
                const a = (j / 32) * Math.PI * 2;
                const radio = this.size * (0.5 - 0.5 * Math.cos(a)) * (0.85 + 0.3 * azar(i + 9));
                const abre = Math.sin(a) * 0.7;
                return new THREE.Vector3(radio * Math.cos(abre), radio * Math.sin(abre), this.size * 0.28 * torsion * Math.sin(a * 2 + i)).applyEuler(giro);
            }) };
        });
        this.giro = trazos(curvas, this.size * 0.018 * (node.strokeWidth ?? 1), node.color,
            new THREE.Color(node.color ?? 0xffffff).offsetHSL(0.33, 0, 0.1)); // el otro extremo: el mismo color corrido en la rueda
        this.mesh.add(this.giro);
        this.agregarHitbox(this.size);
    }

    animate() {
        super.animate();
        const t = this.globalUniforms.time.value;
        this.giro.rotation.set(Math.sin(t * 0.7) * 0.25, t * 0.4, 0);
        this.giro.scale.setScalar(1 + 0.05 * Math.sin(t * 2)); // "respira"
    }
}

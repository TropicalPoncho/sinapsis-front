import { resolveTHREE } from './threeGlobal.js';
const THREE = resolveTHREE();
import { ThreeObject } from './ThreeObject.js';
import { trazos } from './trazo.js';

// Planos ondulados, parados uno al lado del otro, que juntos casi forman una esfera.
export class StripedOrbThreeObject extends ThreeObject {

    static type = 'StripedOrb';

    constructor(node) {
        super(node);
        const capas = Math.round(node.layerCount ?? 16);
        const onda = node.layerWave ?? 1;
        const separacion = node.layerGap ?? 1;
        const color = new THREE.Color(node.color ?? 0xffffff);
        this.giro = new THREE.Group();
        const bordes = [];
        for (let i = 0; i < capas; i++) {
            const h = 1 - (2 * (i + 0.5)) / capas;
            const radio = this.size * Math.sqrt(1 - h * h);
            // el plano vive en YZ y se ondula hacia X
            const punto = (y, z) => new THREE.Vector3(
                this.size * (h * separacion + 0.07 * onda * Math.sin((y / this.size) * 5 + i * 0.6) * Math.cos((z / this.size) * 4 - i * 0.9)), y, z);
            const hoja = new THREE.RingGeometry(0, radio, 32, 6);
            const p = hoja.attributes.position;
            for (let j = 0; j < p.count; j++) {
                const v = punto(p.getY(j), p.getX(j));
                p.setXYZ(j, v.x, v.y, v.z);
            }
            const plano = new THREE.Mesh(hoja, new THREE.MeshBasicMaterial({
                color: color.clone().multiplyScalar(0.45 + 0.55 * (i / capas)), side: THREE.DoubleSide, transparent: true, opacity: 0.55, depthWrite: false,
            }));
            plano.raycast = () => {};
            this.giro.add(plano);
            bordes.push({ cerrada: true, puntos: Array.from({ length: 36 }, (_, j) => {
                const a = (j / 36) * Math.PI * 2;
                return punto(Math.sin(a) * radio, Math.cos(a) * radio);
            }) });
        }
        this.giro.add(trazos(bordes, this.size * 0.008, node.color));
        this.mesh.add(this.giro);
        this.agregarHitbox(this.size);
    }

    animate() {
        super.animate();
        // se hamaca sin dar la vuelta entera, para que siempre se lean como planos
        this.giro.rotation.y = 0.6 + 0.5 * Math.sin(this.globalUniforms.time.value * 0.5);
    }
}

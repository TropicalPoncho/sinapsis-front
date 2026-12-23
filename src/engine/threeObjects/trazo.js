import { resolveTHREE } from './threeGlobal.js';
const THREE = resolveTHREE();

// Azar fijo: la misma entrada da siempre el mismo dibujo (un nodo no cambia de forma al recargar).
export const azar = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// Trazo de lapicera: cada curva es un tubo fino con pulso tembloroso, y todas van en UNA sola geometría (un draw call por nodo).
// `curvas`: [{ puntos: Vector3[], cerrada }]. La geometría es propia del nodo (depende de sus controles): el manager la libera.
export function trazos(curvas, grosor, color) {
    const posiciones = [];
    curvas.forEach(({ puntos, cerrada }, i) => {
        const temblor = puntos.map((p, j) => p.clone().addScalar((azar(i * 97 + j) - 0.5) * grosor * 2.5));
        const curva = new THREE.CatmullRomCurve3(temblor, cerrada, 'centripetal');
        const tubo = new THREE.TubeGeometry(curva, puntos.length * 3, grosor, 4, cerrada);
        const suelto = tubo.toNonIndexed();
        for (const v of suelto.attributes.position.array) posiciones.push(v);
        tubo.dispose();
        suelto.dispose();
    });
    const geometria = new THREE.BufferGeometry();
    geometria.setAttribute('position', new THREE.Float32BufferAttribute(posiciones, 3));
    const malla = new THREE.Mesh(geometria, new THREE.MeshBasicMaterial({ color: color ?? 0xffffff }));
    malla.raycast = () => {}; // el clic es de la esfera invisible de cada forma
    return malla;
}

import { resolveTHREE } from './threeGlobal.js';
const THREE = resolveTHREE();

// Azar fijo: la misma entrada da siempre el mismo dibujo (un nodo no cambia de forma al recargar).
export const azar = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// Trazo de lapicera: cada curva es un tubo fino con pulso tembloroso, y todas van en UNA sola geometría (un draw call por nodo).
// `curvas`: [{ puntos: Vector3[], cerrada }]. La geometría es propia del nodo (depende de sus controles): el manager la libera.
// Con `colorFin`, el color va en gradiente a lo largo de cada línea (de ida y vuelta, así un lazo cerrado no muestra costura).
export function trazos(curvas, grosor, color, colorFin) {
    const posiciones = [];
    const colores = [];
    const inicio = new THREE.Color(color ?? 0xffffff), tono = new THREE.Color();
    curvas.forEach(({ puntos, cerrada }, i) => {
        const temblor = puntos.map((p, j) => p.clone().addScalar((azar(i * 97 + j) - 0.5) * grosor * 2.5));
        const curva = new THREE.CatmullRomCurve3(temblor, cerrada, 'centripetal');
        const tubo = new THREE.TubeGeometry(curva, puntos.length * 3, grosor, 4, cerrada);
        const suelto = tubo.toNonIndexed();
        for (const v of suelto.attributes.position.array) posiciones.push(v);
        if (colorFin) {
            const uv = suelto.attributes.uv.array;
            for (let k = 0; k < uv.length; k += 2) {
                tono.lerpColors(inicio, colorFin, Math.sin(uv[k] * Math.PI));
                colores.push(tono.r, tono.g, tono.b);
            }
        }
        tubo.dispose();
        suelto.dispose();
    });
    const geometria = new THREE.BufferGeometry();
    geometria.setAttribute('position', new THREE.Float32BufferAttribute(posiciones, 3));
    if (colorFin) geometria.setAttribute('color', new THREE.Float32BufferAttribute(colores, 3));
    const malla = new THREE.Mesh(geometria, new THREE.MeshBasicMaterial(colorFin ? { vertexColors: true } : { color: inicio }));
    malla.raycast = () => {}; // el clic es de la esfera invisible de cada forma
    return malla;
}

import { resolveTHREE } from './threeGlobal.js';
const THREE = resolveTHREE();
import { ThreeObject } from './ThreeObject.js';
import { cubeMapCompartido } from './perlinThreeObject.js';
import { parDeTonos } from './colorUtils.js';
import { azar } from './trazo.js';

// Núcleo y puntas (conos de distinto largo, hacia afuera) en una sola geometría: un draw call por nodo.
function erizo(radio, cantidad, largo, ancho) {
    const piezas = [new THREE.IcosahedronGeometry(radio, 3)];
    for (let i = 0; i < cantidad; i++) {
        // espiral de Fibonacci: reparte las puntas parejo sobre la esfera
        const y = 1 - (2 * (i + 0.5)) / cantidad;
        const a = i * 2.39996;
        const eje = new THREE.Vector3(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y));
        const alto = radio * (0.7 + 1.5 * azar(i)) * largo;
        const cono = new THREE.ConeGeometry(radio * 0.3 * ancho, alto, 10, 6, true).toNonIndexed();
        cono.translate(0, alto / 2 + radio * 0.85, 0);
        cono.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), eje));
        piezas.push(cono);
    }
    const posiciones = [], normales = [];
    for (const pieza of piezas) {
        for (const v of pieza.attributes.position.array) posiciones.push(v);
        for (const v of pieza.attributes.normal.array) normales.push(v);
        pieza.dispose();
    }
    const geometria = new THREE.BufferGeometry();
    geometria.setAttribute('position', new THREE.Float32BufferAttribute(posiciones, 3));
    geometria.setAttribute('normal', new THREE.Float32BufferAttribute(normales, 3));
    return geometria;
}

// Estrella de púas: cuerpo macizo con el brillo metálico y las vetas encendidas del Magma.
export class SpikeStarThreeObject extends ThreeObject {

    static type = 'SpikeStar';

    constructor(node) {
        super(node);
        const radio = this.size * 0.45;
        const { claro, oscuro } = parDeTonos(node.color);
        const material = new THREE.MeshStandardMaterial({ roughness: 0.125, metalness: 0.875, envMap: cubeMapCompartido() });
        material.onBeforeCompile = (shader) => {
            Object.assign(shader.uniforms, { color1: { value: oscuro }, color2: { value: claro }, radio: { value: radio } });
            shader.vertexShader = 'varying vec3 rPos;\n' + shader.vertexShader.replace('#include <begin_vertex>',
                '#include <begin_vertex>\n rPos = transformed;');
            shader.fragmentShader = 'uniform vec3 color1;\nuniform vec3 color2;\nuniform float radio;\nvarying vec3 rPos;\n' + shader.fragmentShader
                .replace('vec4 diffuseColor = vec4( diffuse, opacity );',
                    'vec3 col = mix(color1, color2, smoothstep(radio, radio * 2.6, length(rPos)));\n vec4 diffuseColor = vec4(col, opacity);')
                .replace('#include <dithering_fragment>', `#include <dithering_fragment>
                    float coord = length(rPos) / radio * 6.0;
                    float linea = abs(fract(coord - 0.5) - 0.5) / fwidth(coord) / 1.25;
                    gl_FragColor.rgb = mix(gl_FragColor.rgb, col * 2.0, 1.0 - min(linea, 1.0));`);
        };
        // ponytail: geometría propia del nodo (depende de sus controles); el manager la libera con él
        this.giro = new THREE.Mesh(erizo(radio, Math.round(node.starPoints ?? 30), node.starPointLength ?? 1, node.starPointWidth ?? 1), material);
        this.giro.raycast = () => {}; // el clic es de la esfera invisible
        this.mesh.add(this.giro);
        this.agregarHitbox(this.size);
    }

    animate() {
        super.animate();
        const t = this.globalUniforms.time.value;
        this.giro.rotation.set(Math.sin(t * 0.3) * 0.3, t * 0.4, 0);
        this.giro.scale.setScalar(1 + 0.04 * Math.sin(t * 2));
    }
}

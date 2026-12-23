import { resolveTHREE } from './threeGlobal.js';
const THREE = resolveTHREE();
const { Vector3 } = THREE;

import { ThreeObject } from "./ThreeObject.js";
import { noiseFS } from '../shaders/noise.js';
import { parDeTonos } from './colorUtils.js';

// ponytail: antes cada PerlinThreeObject creaba 6 canvases nuevos y los llenaba de píxeles al
// azar para el envMap (N nodos Perlin = 6N canvases + fillRect en un loop) — es sólo textura de
// ruido genérica, no hace falta una distinta por nodo. Una sola instancia, compartida.
let _cubeMap;
export function cubeMapCompartido() {
    return (_cubeMap ??= createCubeMap());
}

export class PerlinThreeObject extends ThreeObject{

    static type = 'Perlin';

    constructor(node){
        super(node);
        const cubeMap = cubeMapCompartido();

        // <OBJECT>
        // ponytail: tope 16 (20*17² ≈ 5.8k triángulos) como las demás formas; con el 64 heredado eran 84.5k por nodo y ruido 4D
        // por vértice, lo más caro de la escena en GPUs integradas (quick 261126-prl). Si se ve facetado de cerca, subir a 24.
        const detail = Math.max(4, Math.min(16, this.segmentWidth || 16));
        const geometryKey = `perlin-core-1-${detail}`;
        const g = ThreeObject.getSharedGeometry(geometryKey, () => new THREE.IcosahedronGeometry(1, detail));
        // Antes fijo (#FF0074/#9900FF) para todos los nodos — ahora deriva del color curado.
        const { claro, oscuro } = parDeTonos(node.color);
        let localUniforms = {
            color1: {value: oscuro},
            color2: {value: claro},
            bloom: {value: 0}
        }

        if(node.style){
            $.extend(localUniforms, node.style);
        }

        let m = new THREE.MeshStandardMaterial({
            roughness: 0.125,
            metalness: 0.875,
            envMap: cubeMap,
            onBeforeCompile: shader => {
                shader.uniforms.time = this.globalUniforms.time;
                shader.uniforms.bloom = localUniforms.bloom;
                shader.uniforms.spikeLength = { value: node.spikeLength ?? 2 };
                shader.uniforms.spikeCount = { value: node.spikeCount ?? 3 };
                shader.uniforms.spikeWidth = { value: node.spikeWidth ?? 1 };
                shader.uniforms.color1 = localUniforms.color1;
                shader.uniforms.color2 = localUniforms.color2;
                shader.vertexShader = `
                uniform float time;
                uniform float spikeLength;
                uniform float spikeCount;
                uniform float spikeWidth;
                varying vec3 rPos;
                ${noiseFS}
                float tnoise(vec3 p){
                    return cnoise(vec4(p, time));
                }
                vec3 getPos(vec3 p){
                    float n = tnoise(p * spikeCount);
                    // exponente > 1 afina las puntas, < 1 las ensancha
                    return p * (4. + sign(n) * pow(abs(n), 1. / spikeWidth) * spikeLength);
                }
                ${shader.vertexShader}
                `.replace(
                `#include <beginnormal_vertex>`,
                `#include <beginnormal_vertex>
                
                    vec3 p0 = getPos(position);
                    
                    // https://stackoverflow.com/a/39296939/4045502
                    
                    float theta = .1; 
                    vec3 vecTangent = normalize(cross(p0, vec3(1.0, 0.0, 0.0)) + cross(p0, vec3(0.0, 1.0, 0.0)));
                    vec3 vecBitangent = normalize(cross(vecTangent, p0));
                    vec3 ptTangentSample = getPos(normalize(p0 + theta * normalize(vecTangent)));
                    vec3 ptBitangentSample = getPos(normalize(p0 + theta * normalize(vecBitangent)));
                    
                    objectNormal = normalize(cross(ptBitangentSample - p0, ptTangentSample - p0));
                    
                    ///////////////////////////////////////////////
                `
                )
                .replace(
                `#include <begin_vertex>`,
                `#include <begin_vertex>
                    transformed = p0;
                    rPos = transformed;
                `
                );
                shader.fragmentShader = `
                #define ss(a, b, c) smoothstep(a, b, c)
                uniform float bloom;
                uniform vec3 color1;
                uniform vec3 color2;
                varying vec3 rPos;
                ${shader.fragmentShader}
                `.replace(
                `vec4 diffuseColor = vec4( diffuse, opacity );`,
                `
                vec3 col = mix(color1, color2, ss(2., 6., length(rPos)));
                vec4 diffuseColor = vec4( col, opacity );
                `
                )
                .replace(
                `#include <dithering_fragment>`,
                `#include <dithering_fragment>
                    
                    //https://madebyevan.com/shaders/grid/
                    float coord = length(rPos) * 4.;
                    float line = abs(fract(coord - 0.5) - 0.5) / fwidth(coord) / 1.25;
                    float grid = 1.0 - min(line, 1.0);
                    //////////////////////////////////////
                    
                    gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0), bloom);
                    gl_FragColor.rgb = mix(gl_FragColor.rgb, col * 2., grid);
                    
                `
                );
            }
        });
        const perlinMesh = new THREE.Mesh(g, m);
        perlinMesh.scale.set( 3, 3, 3 );
        this.mesh.add(perlinMesh);

        const widthSegments = Math.max(8, Math.min(32, this.segmentWidth || 16));
        const heightSegments = Math.max(6, Math.min(24, this.segmentHeight || 12));
        const sphereKey = `perlin-shell-${this.size}-${widthSegments}-${heightSegments}`;
        const geometry = ThreeObject.getSharedGeometry(sphereKey, () => new THREE.SphereGeometry(this.size, widthSegments, heightSegments));
        const material = new THREE.MeshStandardMaterial({ transparent: true });
        const obj = new THREE.Mesh(geometry, material);
        obj.visible = false;
        this.mesh.add(obj);

    }

    animate(){
        super.animate();
    }
}

// ponytail: CubeTexture síncrona con un canvas por cara. La versión anterior usaba
// CubeTextureLoader con data URLs (carga asíncrona): el material podía renderizar antes de que
// las 6 caras estuvieran cargadas y three subía texturas de 0x0 (warnings de WebGL
// "texSubImage2D: no canvas" / "glTexStorage2D: dimensions not positive", checklist 03-06 #16).
function createCubeMap(){
    const caras = [];
    for (let i = 0; i < 6; i++) {
      const c = document.createElement("canvas");
      c.width = c.height = 4;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
      for (let j = 0; j < (c.width * c.height) / 2; j++) {
        ctx.fillStyle = Math.random() < 0.5 ? "#a8a9ad" : "#646464";
        ctx.fillRect(Math.floor(Math.random() * c.width), Math.floor(Math.random() * c.height), 2, 1);
      }
      caras.push(c);
    }
    const cubo = new THREE.CubeTexture(caras);
    cubo.needsUpdate = true;
    return cubo;
}

import { resolveTHREE } from './threeGlobal.js';
const THREE = resolveTHREE();
import {ThreeObject}  from './ThreeObject.js';
import { noiseFS } from '../shaders/noise.js';

export class TwistThreeObject extends ThreeObject  {

    static type = 'Twist';

    constructor (node, config){
        super(node);

        // uBrightness fijo (0.5,0.5,0.5) para todos los nodos: el color cosPalette() del shader
        // oscila alrededor de este valor, así que era el que de verdad definía el matiz visible —
        // ahora sale del color curado. uContrast/uOscilation/uPhase quedan fijos: son el "carácter"
        // del ciclo animado, no el color de fondo, y no todos combinan bien si varían al azar.
        const c = new THREE.Color(node.color ?? 0xffffff);
        // uFrequency/uNoiseDensity bajados (2->1, 4->2.5): con `time` avanzando cada frame, estas
        // frecuencias multiplican el ritmo del distorsión — aunque `this.speed` esté bajo, con las
        // originales el patrón igual se veía muy agitado (root de la queja "sigue tan rápida").
        this.uniforms = {
            uNoiseStrength: { type: "f", value: node.noiseStrength ?? 4 },
            uNoiseDensity: { type: "f", value: node.noiseDensity ?? 2.5 },
            uIntensity: { type: "f", value: node.intensity ?? 1.5 },
            uFrequency: { type: "f", value: node.frequency ?? 1 },
            uAmplitude: { type: "f", value: node.amplitude ?? 2 },
            uBrightness: { value: new THREE.Vector3(c.r, c.g, c.b) },
            uContrast: { value: new THREE.Vector3(node.contrastR ?? 0.5, node.contrastG ?? 0.5, node.contrastB ?? 0.5) },
            uOscilation: { value: new THREE.Vector3(node.oscillationR ?? 2, node.oscillationG ?? 1, node.oscillationB ?? 0) },
            uPhase: { value: new THREE.Vector3(node.phaseR ?? 0.3, node.phaseG ?? 0.6, node.phaseB ?? 0.2) }
        };

        if(node.style){
            $.extend(this.uniforms, node.style);
        }

        const material = new THREE.ShaderMaterial( {
            uniforms: { ...this.globalUniforms, ...this.uniforms },
            vertexShader: `
                ${noiseFS}

                mat3 rotation3dY(float angle) {
                    float s = sin(angle);
                    float c = cos(angle);
                    
                    return mat3(
                        c, 0.0, -s,
                        0.0, 1.0, 0.0,
                        s, 0.0, c
                    );
                }
                    
                vec3 rotateY(vec3 v, float angle) {
                    return rotation3dY(angle) * v;
                }
                    
                varying vec3 vNormal;
                varying float vDistort;
                uniform float time;
                uniform float uNoiseDensity;
                uniform float uNoiseStrength;
                uniform float uFrequency;
                uniform float uAmplitude;

                void main() {

                    float distortion = pnoise( normal + time, vec3( 10.0 ) * uNoiseDensity) * uNoiseStrength; 
                    
                    vDistort = distortion; // Train goes to the fragment shader! Tchu tchuuu
                    vNormal = normal;

                    // Disturb each vertex along the direction of its normal
                    vec3 pos = position + (normal * distortion);

                    // Create a sine wave from top to bottom of the sphere
                    // To increase the amount of waves, we'll use uFrequency
                    // To make the waves bigger we'll use uAmplitude
                    float angle = sin(uv.y * uFrequency + time) * uAmplitude;
                    pos = rotateY(pos, angle);  

                    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);

                }
            `,
            fragmentShader: `
                varying float vDistort;

                uniform float uIntensity;

                uniform vec3 uBrightness;
                uniform vec3 uContrast;
                uniform vec3 uOscilation;
                uniform vec3 uPhase;
                
                vec3 cosPalette(float t, vec3 a, vec3 b, vec3 c, vec3 d) {
                    return a + b * cos(6.28318 * (c * t + d));
                }  

                void main() {
                    float distort = vDistort * uIntensity;

                    // These values are my fav combination, 
                    // they remind me of Zach Lieberman's work.
                    // You can find more combos in the examples from IQ:
                    // https://iquilezles.org/www/articles/palettes/palettes.htm
                    // Experiment with these!
                    vec3 brightness = vec3(0.5, 0.5, 0.5);
                    vec3 contrast = vec3(0.5, 0.5, 0.5);
                    vec3 oscilation = vec3(2, 1.0, 0);
                    vec3 phase = vec3(0.6, 0.2, 0.1);
                  
                    // Pass the distortion as input of cospalette
                    vec3 color = cosPalette(distort, uBrightness, uContrast, uOscilation, uPhase);

                    //vec3 color = vec3(distort);

                    gl_FragColor = vec4(color, 1.0);
                }`
        } );

        // create a sphere and assign the material
        const detail = Math.max(1, Math.min(3, this.segmentWidth || 1));
        const geometryKey = `twist-${this.size}-${detail}`;
        const geometry = ThreeObject.getSharedGeometry(geometryKey, () => new THREE.IcosahedronGeometry(this.size, detail));

        this.mesh.add(new THREE.Mesh(geometry, material));
        
    }

    animate(){
        super.animate();
    }

}


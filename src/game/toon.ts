import * as THREE from 'three'

/**
 * Shared look of the world: palette, the coloured toon ramp, the patched toon material (coloured
 * shadows + rim light), the screen-space inverted-hull outline, and the uniforms every shader reads.
 */

/** Sky / fog colours: the world fades into the horizon haze (aerial perspective). */
export const HORIZON = '#d4e9f2'
export const ZENITH = '#3d86d4'
export const SUN_COLOR = '#ffe7c2'
/** Direction *towards* the sun (low afternoon sun from the left / front). */
export const SUN_DIR = new THREE.Vector3(-0.62, 0.52, -0.58).normalize()

/** Uniforms shared by every animated shader (updated once per frame by `<WorldClock>`). */
export const world = {
  time: { value: 0 },
  /** Character position, used by the grass to bend away (trample). */
  player: { value: new THREE.Vector3(0, -999, 0) },
  sunDir: { value: SUN_DIR.clone() },
}

let gradient: THREE.DataTexture | null = null

/**
 * Coloured 4-band ramp for the toon lighting (indexed by N·L): the shadow side is a cool lavender,
 * not black, and the lit side is warm, like painted cel-shading.
 */
export function toonGradient(): THREE.DataTexture {
  if (!gradient) {
    const bands = [
      [92, 96, 150], // core shadow (cool)
      [150, 150, 188], // terminator
      [236, 228, 214], // lit
      [255, 250, 238], // key light
    ]
    const data = new Uint8Array(bands.length * 4)
    bands.forEach(([r, g, b], i) => data.set([r, g, b, 255], i * 4))
    gradient = new THREE.DataTexture(data, bands.length, 1, THREE.RGBAFormat)
    gradient.minFilter = gradient.magFilter = THREE.NearestFilter
    gradient.generateMipmaps = false
    gradient.needsUpdate = true
  }
  return gradient
}

const GRADIENT_PARS = /* glsl */ `
#ifdef USE_GRADIENTMAP
  uniform sampler2D gradientMap;
#endif
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
  float dotNL = dot( normal, lightDirection );
  vec2 coord = vec2( dotNL * 0.5 + 0.5, 0.0 );
  #ifdef USE_GRADIENTMAP
    return textureLod( gradientMap, coord, 0.0 ).rgb;
  #else
    return vec3( 1.0 );
  #endif
}`

export interface ToonOptions extends THREE.MeshToonMaterialParameters {
  /** Fresnel rim light strength (0 disables). */
  rim?: number
  rimColor?: THREE.ColorRepresentation
  /** Extra GLSL injected after `#include <begin_vertex>` (can read `uTime`). */
  vertex?: string
  /** Dither the surface away when the camera gets very close (props never block the view). */
  nearFade?: boolean
}

/** MeshToonMaterial patched to use the coloured ramp and to add a warm rim light. */
export function toonMaterial({ rim = 0.35, rimColor = '#fff3d6', vertex, nearFade = false, ...params }: ToonOptions = {}) {
  const mat = new THREE.MeshToonMaterial({ gradientMap: toonGradient(), ...params })
  const rimCol = new THREE.Color(rimColor)
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = world.time
    shader.uniforms.uRim = { value: rim }
    shader.uniforms.uRimColor = { value: rimCol }
    shader.uniforms.uSunDir = world.sunDir
    if (vertex) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertex}`)
    }
    if (nearFade) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        float nearK = smoothstep( 1.2, 3.2, length( vViewPosition ) );
        if ( nearK < fract( sin( dot( floor( gl_FragCoord.xy ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) ) discard;`,
      )
    }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <gradientmap_pars_fragment>', GRADIENT_PARS)
      .replace('#include <common>', '#include <common>\nuniform float uRim;\nuniform vec3 uRimColor;\nuniform vec3 uSunDir;')
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        {
          vec3 V = normalize( vViewPosition );
          float fres = 1.0 - max( dot( normal, V ), 0.0 );
          vec3 sunV = normalize( ( viewMatrix * vec4( uSunDir, 0.0 ) ).xyz );
          float sunSide = 0.45 + 0.55 * max( dot( normal, sunV ), 0.0 );
          outgoingLight += uRimColor * uRim * smoothstep( 0.62, 0.78, fres ) * sunSide * diffuseColor.rgb;
        }
        #include <opaque_fragment>`,
      )
  }
  mat.customProgramCacheKey = () => `toon-botw-${rim > 0}-${nearFade}-${vertex ?? ''}`
  return mat
}

const OUTLINE_VERT = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
uniform float uWidth;
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  vec3 vn = normalize( normalMatrix * objectNormal );
  vec4 cn = projectionMatrix * vec4( vn, 0.0 );
  vec2 d = normalize( cn.xy + vec2( 1e-5 ) );
  d.x *= projectionMatrix[0][0] / projectionMatrix[1][1];
  // Constant on-screen width, thinner when the camera is far away.
  gl_Position.xy += d * uWidth * gl_Position.w * clamp( 9.0 / gl_Position.w, 0.45, 1.0 );
}`

const OUTLINE_FRAG = /* glsl */ `
uniform vec3 uColor;
void main() {
  gl_FragColor = vec4( uColor, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

/** Inverted-hull outline (back faces pushed out in screen space). Works on skinned and static meshes. */
export function outlineMaterial(color: THREE.ColorRepresentation = '#2a1c18', width = 0.0032) {
  return new THREE.ShaderMaterial({
    vertexShader: OUTLINE_VERT,
    fragmentShader: OUTLINE_FRAG,
    uniforms: { uColor: { value: new THREE.Color(color) }, uWidth: { value: width } },
    side: THREE.BackSide,
  })
}

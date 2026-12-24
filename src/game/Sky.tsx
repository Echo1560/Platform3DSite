import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { GLSL_NOISE, rng } from './noise'
import { HORIZON, SUN_COLOR, ZENITH, world } from './toon'

const DOME_RADIUS = 2400

const domeVert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

/**
 * Painted sky: zenith→horizon gradient, warm glow and halo around the sun, and a layer of soft
 * cel-shaded cumulus (fbm thresholded with a soft edge, self-shadowed away from the sun).
 */
const domeFrag = /* glsl */ `
uniform vec3 uHorizon;
uniform vec3 uZenith;
uniform vec3 uSun;
uniform vec3 uSunDir;
uniform float uTime;
varying vec3 vDir;
${GLSL_NOISE}
void main() {
  vec3 dir = normalize(vDir);
  float h = dir.y;
  float sd = max(dot(dir, uSunDir), 0.0);

  vec3 col = mix(uHorizon, uZenith, pow(smoothstep(-0.02, 0.85, h), 0.62));
  // warm haze near the sun, low on the horizon
  col = mix(col, vec3(1.0, 0.9, 0.74), pow(sd, 6.0) * 0.45 * (1.0 - smoothstep(0.0, 0.6, h)));
  // below the horizon: slightly deeper haze so the far valley blends in
  col = mix(col, uHorizon * vec3(0.86, 0.93, 0.98), smoothstep(0.0, -0.25, h));

  // cloud layer, projected on a virtual plane above the camera
  if (h > 0.0) {
    vec2 uv = dir.xz / (h + 0.12) * 1.15 + vec2(uTime * 0.006, uTime * 0.002);
    float n = fbm(uv * 1.6);
    float cover = smoothstep(0.52, 0.6, n) * smoothstep(0.0, 0.16, h);
    float shade = smoothstep(0.5, 0.72, fbm(uv * 1.6 + uSunDir.xz * 0.12));
    vec3 cloud = mix(vec3(1.0, 0.99, 0.97), vec3(0.72, 0.76, 0.9), shade * 0.75);
    cloud = mix(cloud, vec3(1.0, 0.95, 0.85), pow(sd, 4.0) * 0.5);
    col = mix(col, cloud, cover * 0.92);
  }

  // sun disc + halo (bloom picks up the disc)
  col += uSun * (smoothstep(0.9993, 0.9996, sd) * 3.5 + pow(sd, 220.0) * 0.9 + pow(sd, 18.0) * 0.18);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

const puffVert = /* glsl */ `
varying vec3 vN;
varying vec3 vView;
#include <fog_pars_vertex>
void main() {
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vec4 mvPosition = viewMatrix * wp;
  vView = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`

/** Cel-shaded cloud puffs: 3 soft bands, lavender undersides and a silver lining towards the sun. */
const puffFrag = /* glsl */ `
uniform vec3 uSunDir;
varying vec3 vN;
varying vec3 vView;
#include <fog_pars_fragment>
void main() {
  vec3 n = normalize(vN);
  float l = dot(n, uSunDir) * 0.75 + n.y * 0.35;
  vec3 shadow = vec3(0.66, 0.71, 0.86);
  vec3 mid = vec3(0.88, 0.91, 0.97);
  vec3 lit = vec3(1.0, 0.99, 0.96);
  vec3 col = mix(shadow, mid, smoothstep(-0.25, -0.15, l));
  col = mix(col, lit, smoothstep(0.2, 0.3, l));
  float fres = 1.0 - max(dot(n, normalize(vView)), 0.0);
  col += vec3(1.0, 0.95, 0.85) * smoothstep(0.55, 0.9, fres) * 0.35;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`

/** Cloud clusters around and below the islands, plus far ones on the horizon. */
function useCloudLayout(count: number) {
  return useMemo(() => {
    const r = rng(7)
    const puffs: THREE.Matrix4[] = []
    const q = new THREE.Quaternion()
    for (let c = 0; c < count; c++) {
      const near = c % 2 === 0
      const ang = r() * Math.PI * 2
      const dist = near ? 30 + r() * 60 : 160 + r() * 260
      const cx = Math.cos(ang) * dist
      const cz = Math.sin(ang) * dist - 20
      const cy = near ? -14 - r() * 18 : -10 + r() * 70
      const size = near ? 3 + r() * 3 : 10 + r() * 14
      const n = 5 + Math.floor(r() * 5)
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1) - 0.5
        const s = size * (1 - Math.abs(t) * 0.9) * (0.7 + r() * 0.5)
        const p = new THREE.Vector3(cx + t * size * 3.2 + (r() - 0.5) * size, cy + (r() - 0.2) * size * 0.5, cz + (r() - 0.5) * size * 1.4)
        puffs.push(new THREE.Matrix4().compose(p, q, new THREE.Vector3(s, s * 0.72, s)))
      }
    }
    return puffs
  }, [count])
}

export function Sky({ clouds }: { clouds: number }) {
  const dome = useRef<THREE.Mesh>(null)
  const field = useRef<THREE.Group>(null)
  const puffsRef = useRef<THREE.InstancedMesh>(null)
  const domeUniforms = useMemo(
    () => ({
      uHorizon: { value: new THREE.Color(HORIZON) },
      uZenith: { value: new THREE.Color(ZENITH) },
      uSun: { value: new THREE.Color(SUN_COLOR) },
      uSunDir: world.sunDir,
      uTime: world.time,
    }),
    [],
  )
  const puffUniforms = useMemo(() => THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uSunDir: { value: world.sunDir.value } }]), [])
  const puffs = useCloudLayout(clouds * 2)

  useLayoutEffect(() => {
    const m = puffsRef.current
    if (!m) return
    puffs.forEach((mat, i) => m.setMatrixAt(i, mat))
    m.instanceMatrix.needsUpdate = true
  }, [puffs])

  useFrame(({ camera }, dt) => {
    dome.current?.position.copy(camera.position)
    if (field.current) field.current.rotation.y += Math.min(dt, 0.05) * 0.004
  })

  return (
    <>
      <mesh ref={dome} renderOrder={-1} frustumCulled={false}>
        <sphereGeometry args={[DOME_RADIUS, 48, 24]} />
        <shaderMaterial vertexShader={domeVert} fragmentShader={domeFrag} uniforms={domeUniforms} side={THREE.BackSide} depthWrite={false} />
      </mesh>
      <group ref={field}>
        <instancedMesh key={puffs.length} ref={puffsRef} args={[undefined, undefined, puffs.length]} frustumCulled={false}>
          <icosahedronGeometry args={[1, 3]} />
          <shaderMaterial vertexShader={puffVert} fragmentShader={puffFrag} uniforms={puffUniforms} fog />
        </instancedMesh>
      </group>
    </>
  )
}

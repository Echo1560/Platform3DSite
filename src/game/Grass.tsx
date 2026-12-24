import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { groundColor, type IslandShape } from './islandGeometry'
import { rng } from './noise'
import { world } from './toon'

/**
 * Dense blade-card grass: each blade is a tapered, slightly curved 3-segment card coloured like the
 * ground under it (so the field reads as one painted surface), darker at the root and bright at the
 * tip. Wind is a travelling gust wave plus flutter, with a "sheen" that rolls across the field; blades
 * bend away from the character.
 */
const vert = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
uniform float uTime;
uniform vec3 uPlayer;
varying float vH;
varying float vGust;
varying vec3 vCol;
#include <fog_pars_vertex>
void main() {
  vH = position.y;
  #ifdef USE_INSTANCING_COLOR
    vCol = instanceColor;
  #else
    vCol = vec3(0.47, 0.68, 0.27);
  #endif
  vec4 origin = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float bladeH = length(instanceMatrix[1].xyz);
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);

  vec2 wdir = normalize(vec2(1.0, 0.35));
  float phase = dot(origin.xz, wdir) * 0.25 - uTime * 1.7;
  float gust = sin(phase) * 0.5 + 0.5;
  gust *= gust;
  float flutter = sin(uTime * 4.3 + origin.x * 2.1 + origin.z * 1.7) * 0.07;
  float bend = (0.15 + gust * 0.5 + flutter) * vH * vH;
  wp.xz += wdir * bend * bladeH;
  wp.y -= bend * bend * 0.35 * bladeH;

  vec2 dp = origin.xz - uPlayer.xz;
  float near = (1.0 - smoothstep(0.35, 1.2, length(dp))) * step(abs(origin.y - uPlayer.y + 0.85), 1.2);
  wp.xz += normalize(dp + vec2(1e-4)) * near * 0.55 * vH * bladeH;
  wp.y -= near * 0.4 * vH * bladeH;

  vGust = gust;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  // shadow lookup at the blade's root, so a blade is shaded as a whole (painted look)
  vec4 worldPosition = vec4(origin.xyz + vec3(0.0, 0.05, 0.0), 1.0);
  vec3 transformedNormal = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
  #include <shadowmap_vertex>
  #include <fog_vertex>
}`

const frag = /* glsl */ `
#include <common>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
varying float vH;
varying float vGust;
varying vec3 vCol;
#include <fog_pars_fragment>
void main() {
  vec3 root = vCol * vec3(0.55, 0.6, 0.7);
  vec3 tip = vCol * 1.14 + vec3(0.05, 0.05, 0.0);
  vec3 col = mix(root, tip, smoothstep(0.0, 1.0, vH));
  col += vec3(0.12, 0.12, 0.05) * vGust * vH;
  col *= mix(vec3(0.5, 0.56, 0.8), vec3(1.0), getShadowMask());
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`

function bladeGeometry() {
  const hw = [0.5, 0.42, 0.26]
  const hs = [0, 0.36, 0.72]
  const pos: number[] = []
  hs.forEach((h, i) => {
    const z = h * h * 0.18
    pos.push(-hw[i], h, z, hw[i], h, z)
  })
  pos.push(0, 1, 0.2)
  const idx = [0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6]
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

export interface Exclusion {
  x: number
  z: number
  r: number
}

/** Grass covering an island cap (local origin = top centre, `ox/oz` = world offset for colours). */
export function Grass({
  shape,
  ox,
  oz,
  perM2,
  seed,
  exclude,
}: {
  shape: IslandShape
  ox: number
  oz: number
  perM2: number
  seed: number
  exclude: Exclusion[]
}) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(() => bladeGeometry(), [])
  const uniforms = useMemo(
    () => ({ ...THREE.UniformsUtils.merge([THREE.UniformsLib.fog, THREE.UniformsLib.lights]), uTime: world.time, uPlayer: world.player }),
    [],
  )
  const area = useMemo(() => {
    let a = 0
    for (let i = 0; i < 64; i++) a += 0.5 * shape.radius((i / 64) * Math.PI * 2) ** 2 * ((Math.PI * 2) / 64)
    return a
  }, [shape])
  const count = Math.round(area * 0.86 * perM2)

  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh || count === 0) return
    const rnd = rng(seed)
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    const p = new THREE.Vector3()
    const s = new THREE.Vector3()
    const c = new THREE.Color()
    let placed = 0
    for (let tries = 0; placed < count && tries < count * 3; tries++) {
      const ang = rnd() * Math.PI * 2
      const t = Math.sqrt(rnd()) * 0.93
      const r = shape.radius(ang) * t
      const x = Math.cos(ang) * r
      const z = Math.sin(ang) * r
      if (exclude.some((ex) => (x - ex.x) ** 2 + (z - ex.z) ** 2 < ex.r * ex.r)) continue
      const edge = t > 0.85 ? 0.7 : 1
      e.set((rnd() - 0.5) * 0.3, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.3)
      q.setFromEuler(e)
      const h = (0.32 + rnd() * 0.34) * edge
      p.set(x, -0.02, z)
      s.set(0.085 + rnd() * 0.05, h, 1)
      m.compose(p, q, s)
      mesh.setMatrixAt(placed, m)
      groundColor(ox + x, oz + z, c)
      c.multiplyScalar(0.9 + rnd() * 0.2)
      mesh.setColorAt(placed, c)
      placed++
    }
    mesh.count = placed
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [count, shape, seed, ox, oz, exclude])

  if (count === 0) return null
  return (
    <instancedMesh key={count} ref={ref} args={[geometry, undefined, count]} frustumCulled={false} receiveShadow>
      <shaderMaterial vertexShader={vert} fragmentShader={frag} uniforms={uniforms} side={THREE.DoubleSide} fog lights />
    </instancedMesh>
  )
}

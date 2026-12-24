import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { sections } from '../content/sections'
import { capGeometry, islandShape, rockGeometry } from './islandGeometry'
import { fbm2, GLSL_NOISE, noise2, noise3, rng } from './noise'
import { HORIZON, toonMaterial, world } from './toon'

/**
 * Far scenery under and around the islands: a painted valley (meadows, forests, lakes) far below,
 * three rings of mountains fading into the haze (aerial perspective), and distant floating islands.
 */

const GROUND_Y = -105
const WATER_Y = -110
const SIZE = 1500

// Centre of the island path, so the valley under it stays low and open.
const pathX = sections.reduce((a, s) => a + s.position[0], 0) / sections.length
const pathZ = sections.reduce((a, s) => a + s.position[2], 0) / sections.length

function heightAt(x: number, z: number) {
  const big = fbm2(x * 0.0035 + 3, z * 0.0035 - 5, 5)
  const detail = fbm2(x * 0.02, z * 0.02, 3)
  let h = GROUND_Y + (big - 0.45) * 110 + (detail - 0.5) * 10
  const dist = Math.hypot(x - pathX, (z - pathZ) * 0.6)
  h = THREE.MathUtils.lerp(WATER_Y - 6 + detail * 4, h, THREE.MathUtils.smoothstep(dist, 60, 320))
  return Math.min(h, -55)
}

const C = {
  sand: new THREE.Color('#dccf98'),
  meadow: new THREE.Color('#86b24c'),
  dry: new THREE.Color('#b7bb5c'),
  forest: new THREE.Color('#3f7136'),
  rock: new THREE.Color('#9a8f86'),
}

function forestMask(x: number, z: number) {
  return fbm2(x * 0.012 + 50, z * 0.012 + 50, 3)
}

function terrainGeometry(seg: number) {
  const g = new THREE.PlaneGeometry(SIZE, SIZE, seg, seg)
  g.rotateX(-Math.PI / 2)
  g.translate(pathX, 0, pathZ)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i)))
  g.computeVertexNormals()
  const n = g.attributes.normal as THREE.BufferAttribute
  const col = new Float32Array(p.count * 3)
  const c = new THREE.Color()
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    const dry = fbm2(x * 0.008, z * 0.008, 3)
    c.copy(C.meadow).lerp(C.dry, THREE.MathUtils.smoothstep(dry, 0.45, 0.65))
    if (forestMask(x, z) > 0.56) c.lerp(C.forest, 0.8)
    if (n.getY(i) < 0.8) c.lerp(C.rock, THREE.MathUtils.smoothstep(n.getY(i), 0.8, 0.6))
    if (y < WATER_Y + 1.5) c.copy(C.sand)
    c.multiplyScalar(0.93 + noise2(x * 0.15, z * 0.15) * 0.14)
    col.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}

const waterVert = /* glsl */ `
varying vec3 vWorld;
#include <fog_pars_vertex>
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`
const waterFrag = /* glsl */ `
uniform float uTime;
uniform vec3 uSunDir;
varying vec3 vWorld;
${GLSL_NOISE}
#include <fog_pars_fragment>
void main() {
  vec3 v = normalize(cameraPosition - vWorld);
  float fres = pow(1.0 - max(v.y, 0.0), 3.0);
  vec3 col = mix(vec3(0.24, 0.55, 0.68), vec3(0.72, 0.88, 0.94), fres);
  float ripple = vnoise(vWorld.xz * 0.12 + vec2(uTime * 0.05, uTime * 0.03)) * vnoise(vWorld.xz * 0.3 - uTime * 0.04);
  col += vec3(1.0) * smoothstep(0.42, 0.5, ripple) * 0.35;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`

/** Low-poly tree used for the far forests (trunk + canopy, vertex coloured; tinted per instance). */
function forestTreeGeometry() {
  const trunk = new THREE.CylinderGeometry(0.25, 0.4, 2, 5).translate(0, 1, 0).toNonIndexed()
  const canopy = new THREE.IcosahedronGeometry(1.6, 0).scale(1, 1.3, 1).translate(0, 3, 0)
  const paint = (g: THREE.BufferGeometry, hex: string) => {
    const c = new THREE.Color(hex)
    const n = g.attributes.position.count
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3))
    g.deleteAttribute('uv')
    return g
  }
  return mergeGeometries([paint(trunk, '#6b4a33'), paint(canopy, '#ffffff')])!
}

function Forest({ count }: { count: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(() => forestTreeGeometry(), [])
  const material = useMemo(() => toonMaterial({ vertexColors: true, rim: 0.3 }), [])
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const r = rng(11)
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const greens = ['#3f7a38', '#4f8c3e', '#2f6635', '#5e9a44'].map((h) => new THREE.Color(h))
    let placed = 0
    for (let tries = 0; placed < count && tries < count * 20; tries++) {
      const x = pathX + (r() - 0.5) * SIZE * 0.7
      const z = pathZ + (r() - 0.5) * SIZE * 0.7
      if (forestMask(x, z) < 0.52) continue
      const y = heightAt(x, z)
      if (y < WATER_Y + 2) continue
      const s = 1.3 + r() * 1.1
      m.compose(new THREE.Vector3(x, y - 0.3, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6), new THREE.Vector3(s, s * (0.9 + r() * 0.5), s))
      mesh.setMatrixAt(placed, m)
      mesh.setColorAt(placed, greens[Math.floor(r() * greens.length)])
      placed++
    }
    mesh.count = placed
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [count])
  return <instancedMesh key={count} ref={ref} args={[geometry, material, count]} frustumCulled={false} />
}

const mountainVert = /* glsl */ `
varying vec3 vN;
varying float vH;
varying float vDist;
varying vec3 vTint;
varying float vSnow;
void main() {
  vH = position.y;
  vSnow = step(240.0, length(instanceMatrix[1].xyz));
  #ifdef USE_INSTANCING_COLOR
    vTint = instanceColor;
  #else
    vTint = vec3(0.5);
  #endif
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vDist = length(wp.xz - cameraPosition.xz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`
/** Flat-lit mountains: sunny/shadow facets, snow caps, and layered haze towards the horizon colour. */
const mountainFrag = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uHaze;
varying vec3 vN;
varying float vH;
varying float vDist;
varying vec3 vTint;
varying float vSnow;
void main() {
  vec3 n = normalize(vN);
  float l = dot(n, uSunDir);
  vec3 base = vTint * mix(vec3(0.78, 0.9, 0.8), vec3(1.05, 1.0, 0.95), smoothstep(0.0, 0.6, vH));
  vec3 col = base * mix(vec3(0.64, 0.68, 0.86), vec3(1.1, 1.05, 0.96), smoothstep(-0.05, 0.1, l));
  float snow = smoothstep(0.7, 0.74, vH + n.y * 0.1) * vSnow;
  col = mix(col, mix(vec3(0.76, 0.8, 0.94), vec3(1.0, 0.99, 0.97), smoothstep(-0.05, 0.1, l)), snow);
  float haze = smoothstep(200.0, 1250.0, vDist);
  col = mix(col, uHaze, clamp(0.12 + haze * 0.5 + (1.0 - smoothstep(0.0, 0.4, vH)) * 0.4, 0.0, 0.9));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

function mountainGeometry() {
  const g = new THREE.ConeGeometry(1, 1, 12, 8).translate(0, 0.5, 0).toNonIndexed()
  const p = g.attributes.position as THREE.BufferAttribute
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    if (v.y > 0.02 && v.y < 0.98) {
      const n = noise3(v.x * 2.3, v.y * 3.1, v.z * 2.3)
      v.x *= 0.75 + n * 0.55
      v.z *= 0.75 + n * 0.55
      v.y += (noise3(v.x * 4, 3, v.z * 4) - 0.5) * 0.08
    }
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

const RINGS = [
  { r: 520, spread: 60, n: 46, h: [70, 130], tint: '#6f9282' },
  { r: 720, spread: 80, n: 40, h: [130, 230], tint: '#7590ad' },
  { r: 1000, spread: 100, n: 34, h: [200, 360], tint: '#8aa0c4' },
]

function Mountains() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(() => mountainGeometry(), [])
  const uniforms = useMemo(() => ({ uSunDir: world.sunDir, uHaze: { value: new THREE.Color(HORIZON) } }), [])
  const total = RINGS.reduce((a, r) => a + r.n, 0) + 1
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const r = rng(23)
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    let k = 0
    for (const ring of RINGS) {
      const tint = new THREE.Color(ring.tint)
      for (let i = 0; i < ring.n; i++) {
        const a = (i / ring.n) * Math.PI * 2 + r() * 0.1
        const rad = ring.r + (r() - 0.5) * ring.spread
        const h = ring.h[0] + (ring.h[1] - ring.h[0]) * Math.pow(r(), 1.4)
        const wdt = h * (1.5 + r() * 1.1)
        m.compose(new THREE.Vector3(pathX + Math.cos(a) * rad, -140, pathZ + Math.sin(a) * rad), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6), new THREE.Vector3(wdt, h, wdt))
        mesh.setMatrixAt(k, m)
        mesh.setColorAt(k++, tint)
      }
    }
    // one landmark peak, visible behind the last island
    m.compose(new THREE.Vector3(pathX + 260, -140, pathZ - 980), q.identity(), new THREE.Vector3(520, 470, 520))
    mesh.setMatrixAt(k, m)
    mesh.setColorAt(k, new THREE.Color('#90a3c4'))
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [])
  return (
    <instancedMesh ref={ref} args={[geometry, undefined, total]} frustumCulled={false}>
      <shaderMaterial vertexShader={mountainVert} fragmentShader={mountainFrag} uniforms={uniforms} />
    </instancedMesh>
  )
}

const FAR_ISLANDS: { p: [number, number, number]; s: number; seed: number }[] = [
  { p: [-95, 14, -70], s: 1.4, seed: 21 },
  { p: [120, 26, -150], s: 2.2, seed: 22 },
  { p: [-180, 40, -260], s: 3, seed: 23 },
  { p: [70, -6, 60], s: 1.1, seed: 24 },
  { p: [-60, 30, -320], s: 2.6, seed: 25 },
]

function FarIslands() {
  const parts = useMemo(() => {
    const cap = toonMaterial({ vertexColors: true, rim: 0.2 })
    const tree = toonMaterial({ color: '#4f8a3c', rim: 0.3 })
    const rock = toonMaterial({ vertexColors: true, rim: 0.3 })
    return {
      cap,
      rock,
      tree,
      list: FAR_ISLANDS.map(({ p, s, seed }) => {
        const shape = islandShape(9, 8, seed, 0.5)
        return { p, s, cap: capGeometry(shape, p[0], p[2], 40), rock: rockGeometry(shape, 9, seed, 18, 7) }
      }),
    }
  }, [])
  return (
    <>
      {parts.list.map((it, i) => (
        <group key={i} position={[pathX + it.p[0], it.p[1], pathZ + it.p[2]]} scale={it.s}>
          <mesh geometry={it.cap} material={parts.cap} />
          <mesh geometry={it.rock} material={parts.rock} />
          <mesh material={parts.tree} position={[1.5, 1.8, -0.5]} scale={[1.6, 2, 1.6]}>
            <icosahedronGeometry args={[1, 1]} />
          </mesh>
        </group>
      ))}
    </>
  )
}

const mistVert = /* glsl */ `
varying float vV;
void main() {
  vV = uv.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`
const mistFrag = /* glsl */ `
uniform vec3 uHaze;
uniform float uOpacity;
varying float vV;
void main() {
  float a = (1.0 - smoothstep(0.0, 1.0, vV)) * uOpacity;
  gl_FragColor = vec4(uHaze, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

/** Bands of valley mist in front of each mountain ring: the classic layered aerial-perspective look. */
function MistRings() {
  const rings = useMemo(
    () =>
      [
        { r: 470, h: 120, y: -95, o: 0.85 },
        { r: 660, h: 170, y: -80, o: 0.8 },
        { r: 930, h: 230, y: -70, o: 0.75 },
      ].map((m) => ({ ...m, uniforms: { uHaze: { value: new THREE.Color(HORIZON) }, uOpacity: { value: m.o } } })),
    [],
  )
  return (
    <>
      {rings.map((m, i) => (
        <mesh key={i} position={[pathX, m.y + m.h / 2, pathZ]} renderOrder={1}>
          <cylinderGeometry args={[m.r, m.r, m.h, 64, 1, true]} />
          <shaderMaterial vertexShader={mistVert} fragmentShader={mistFrag} uniforms={m.uniforms} transparent depthWrite={false} side={THREE.BackSide} />
        </mesh>
      ))}
    </>
  )
}

export function Vista({ terrainSegments, forest }: { terrainSegments: number; forest: number }) {
  const terrain = useMemo(() => terrainGeometry(terrainSegments), [terrainSegments])
  const terrainMat = useMemo(() => toonMaterial({ vertexColors: true, rim: 0 }), [])
  const waterUniforms = useMemo(() => ({ ...THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), uTime: world.time, uSunDir: world.sunDir }), [])
  return (
    <>
      <mesh geometry={terrain} material={terrainMat} />
      <mesh position={[pathX, WATER_Y, pathZ]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[SIZE, SIZE]} />
        <shaderMaterial vertexShader={waterVert} fragmentShader={waterFrag} uniforms={waterUniforms} fog />
      </mesh>
      <Forest count={forest} />
      <Mountains />
      <MistRings />
      <FarIslands />
    </>
  )
}

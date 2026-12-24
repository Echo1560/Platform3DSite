import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { blobGeometry, type IslandShape } from './islandGeometry'
import { GLSL_NOISE, rng } from './noise'
import { toonMaterial, world } from './toon'

/** Island dressing, all generated in code: broadleaf tree, bushes, flowers, stone ruins, banner, waterfall. */

const SWAY = /* glsl */ `
  float swayK = max(transformed.y - 1.8, 0.0) * 0.025;
  transformed.x += sin(uTime * 1.3 + position.y * 0.8) * swayK;
  transformed.z += cos(uTime * 1.1 + position.x * 0.9) * swayK;
`

const mats = {
  bark: toonMaterial({ color: '#6b4a33', rim: 0.2, nearFade: true }),
  leaves: toonMaterial({ color: '#4a8a3e', rim: 0.45, rimColor: '#fff1b0', vertex: SWAY, nearFade: true }),
  leavesLight: toonMaterial({ color: '#64a246', rim: 0.45, rimColor: '#fff1b0', vertex: SWAY, nearFade: true }),
  bush: toonMaterial({ color: '#4f8a3c', rim: 0.4, rimColor: '#fff1b0', nearFade: true }),
  stone: toonMaterial({ color: '#d4c7ad', rim: 0.25, nearFade: true }),
  stoneDark: toonMaterial({ color: '#b2a58e', rim: 0.2, nearFade: true }),
  moss: toonMaterial({ color: '#6c9944', rim: 0.2, nearFade: true }),
  wood: toonMaterial({ color: '#7a5537', rim: 0.2, nearFade: true }),
  flower: toonMaterial({ color: '#ffffff', rim: 0 }),
}

export function Tree({ position, seed, scale = 1 }: { position: [number, number, number]; seed: number; scale?: number }) {
  const parts = useMemo(() => {
    const r = rng(seed)
    const blobs = [
      { p: [0, 3.5, 0], s: 1.55 },
      { p: [0.95, 3.05, 0.35], s: 1.15 },
      { p: [-0.9, 3.15, -0.25], s: 1.2 },
      { p: [0.2, 4.35, -0.2], s: 1.05 },
      { p: [-0.3, 2.9, 0.85], s: 0.95 },
    ].map((b, i) => ({ ...b, g: blobGeometry(b.s, seed * 10 + i, 2, 0.2, true), light: i % 2 === 1 }))
    const trunk = new THREE.CylinderGeometry(0.17, 0.3, 3.1, 7, 3)
    trunk.translate(0, 1.55, 0)
    const tp = trunk.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < tp.count; i++) tp.setX(i, tp.getX(i) + Math.sin(tp.getY(i) * 0.9) * 0.12)
    trunk.computeVertexNormals()
    return { blobs, trunk, rot: r() * Math.PI * 2 }
  }, [seed])
  return (
    <group position={position} rotation={[0, parts.rot, 0]} scale={scale}>
      <mesh geometry={parts.trunk} material={mats.bark} castShadow receiveShadow />
      {[-1, 1].map((s) => (
        <mesh key={s} material={mats.bark} position={[s * 0.25, 0.08, s * 0.1]} rotation={[0, 0, s * 1.1]} castShadow>
          <cylinderGeometry args={[0.05, 0.13, 0.6, 5]} />
        </mesh>
      ))}
      {parts.blobs.map((b, i) => (
        <mesh key={i} geometry={b.g} material={b.light ? mats.leavesLight : mats.leaves} position={b.p as [number, number, number]} castShadow receiveShadow />
      ))}
    </group>
  )
}

export function Bush({ position, seed, scale = 1 }: { position: [number, number, number]; seed: number; scale?: number }) {
  const blobs = useMemo(
    () => [
      { p: [0, 0.3, 0], g: blobGeometry(0.55, seed, 2, 0.2, true) },
      { p: [0.45, 0.22, 0.15], g: blobGeometry(0.42, seed + 1, 2, 0.2, true) },
      { p: [-0.4, 0.2, -0.1], g: blobGeometry(0.4, seed + 2, 2, 0.2, true) },
    ],
    [seed],
  )
  return (
    <group position={position} scale={scale}>
      {blobs.map((b, i) => (
        <mesh key={i} geometry={b.g} material={mats.bush} position={b.p as [number, number, number]} castShadow receiveShadow />
      ))}
    </group>
  )
}

/** Broken colonnade: two pillars (one standing with capital, one snapped), a fallen drum and a low wall. */
export function Ruins({ position, rotation = 0 }: { position: [number, number, number]; rotation?: number }) {
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <group position={[-0.7, 0, 0]}>
        <mesh material={mats.stoneDark} position={[0, 0.12, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.95, 0.24, 0.95]} />
        </mesh>
        <mesh material={mats.stone} position={[0, 1.45, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.3, 0.34, 2.5, 10]} />
        </mesh>
        <mesh material={mats.stone} position={[0, 2.82, 0]} castShadow>
          <boxGeometry args={[0.9, 0.24, 0.9]} />
        </mesh>
        <mesh material={mats.moss} position={[0, 0.26, 0]}>
          <cylinderGeometry args={[0.37, 0.42, 0.12, 10]} />
        </mesh>
      </group>
      <group position={[0.85, 0, -0.2]}>
        <mesh material={mats.stoneDark} position={[0, 0.12, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.95, 0.24, 0.95]} />
        </mesh>
        <mesh material={mats.stone} position={[0, 0.85, 0]} rotation={[0.05, 0, -0.06]} castShadow receiveShadow>
          <cylinderGeometry args={[0.31, 0.34, 1.3, 10]} />
        </mesh>
        <mesh material={mats.stone} position={[0.05, 1.56, 0]} rotation={[0.3, 0.4, -0.25]} castShadow>
          <cylinderGeometry args={[0.3, 0.31, 0.22, 10]} />
        </mesh>
      </group>
      <mesh material={mats.stone} position={[0.2, 0.3, 0.95]} rotation={[0, 0.7, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[0.3, 0.3, 0.75, 10]} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh key={i} material={i === 1 ? mats.stoneDark : mats.stone} position={[-0.55 + i * 0.62, 0.2 + (i === 2 ? -0.08 : 0), -0.75]} rotation={[0, (i - 1) * 0.05, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.58, i === 2 ? 0.26 : 0.42, 0.4]} />
        </mesh>
      ))}
    </group>
  )
}

/** Flower heads poking above the grass (instanced, coloured per instance). */
export function Flowers({ shape, count, seed, accent }: { shape: IslandShape; count: number; seed: number; accent: string }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(() => {
    const g = new THREE.IcosahedronGeometry(0.075, 0)
    g.scale(1, 0.55, 1)
    return g
  }, [])
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const r = rng(seed + 0.5)
    const palette = ['#fffaf0', '#ffd84a', '#c3b2ff', accent, '#ff9fb3'].map((c) => new THREE.Color(c))
    const m = new THREE.Matrix4()
    for (let i = 0; i < count; i++) {
      // flowers grow in small patches
      const patch = Math.floor(i / 6)
      const pr = rng(seed * 7 + patch)
      const ang = pr() * Math.PI * 2
      const t = 0.25 + pr() * 0.6
      const rad = shape.radius(ang) * t
      const x = Math.cos(ang) * rad + (r() - 0.5) * 1.1
      const z = Math.sin(ang) * rad + (r() - 0.5) * 1.1
      m.makeTranslation(x, 0.42 + r() * 0.25, z)
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, palette[(patch + (r() > 0.8 ? 1 : 0)) % palette.length])
    }
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [shape, count, seed, accent])
  if (count === 0) return null
  return <instancedMesh key={count} ref={ref} args={[geometry, mats.flower, count]} frustumCulled={false} receiveShadow />
}

const BANNER_W = 1.25
const BANNER_H = 1.7
const BANNER_WIND = /* glsl */ `
  float hang = clamp(-position.y / ${BANNER_H.toFixed(2)}, 0.0, 1.0);
  transformed.z += sin(uTime * 2.3 + position.x * 2.4 - hang * 2.0) * 0.09 * hang + hang * hang * 0.1;
  transformed.x += sin(uTime * 1.6 + hang * 3.0) * 0.025 * hang;
`

/** Painted cloth banner texture: woven cloth tinted with the section colour, border, emblem and label. */
function bannerTexture(label: string, color: string) {
  const c = document.createElement('canvas')
  c.width = 320
  c.height = 440
  const g = c.getContext('2d')!
  const tint = new THREE.Color(color)
  const cloth = new THREE.Color('#efe3c4').lerp(tint, 0.18)
  g.fillStyle = `#${cloth.getHexString()}`
  g.fillRect(0, 0, c.width, c.height)
  // weave
  g.globalAlpha = 0.06
  g.fillStyle = '#5a4630'
  for (let y = 0; y < c.height; y += 4) g.fillRect(0, y, c.width, 1)
  for (let x = 0; x < c.width; x += 5) g.fillRect(x, 0, 1, c.height)
  g.globalAlpha = 1
  // borders
  const band = new THREE.Color(color).multiplyScalar(0.85)
  g.fillStyle = `#${band.getHexString()}`
  g.fillRect(0, 0, c.width, 34)
  g.fillRect(0, c.height - 70, c.width, 34)
  g.strokeStyle = '#3b2c20'
  g.lineWidth = 3
  g.strokeRect(14, 46, c.width - 28, c.height - 128)
  // swallow-tail bottom (transparent cut)
  g.globalCompositeOperation = 'destination-out'
  g.beginPath()
  g.moveTo(0, c.height)
  g.lineTo(c.width / 2, c.height - 34)
  g.lineTo(c.width, c.height)
  g.fill()
  g.globalCompositeOperation = 'source-over'
  // emblem: concentric rings with a four-point star
  const cx = c.width / 2
  const cy = 150
  g.strokeStyle = `#${band.getHexString()}`
  g.lineWidth = 6
  g.beginPath()
  g.arc(cx, cy, 58, 0, Math.PI * 2)
  g.stroke()
  g.lineWidth = 2
  g.beginPath()
  g.arc(cx, cy, 44, 0, Math.PI * 2)
  g.stroke()
  g.fillStyle = '#3b2c20'
  g.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2
    const rr = i % 2 === 0 ? 38 : 10
    g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr)
  }
  g.fill()
  // label
  g.fillStyle = '#2e2218'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  let size = 54
  const font = (s: number) => `600 ${s}px "Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif`
  g.font = font(size)
  while (g.measureText(label).width > c.width - 48 && size > 22) g.font = font((size -= 2))
  g.fillText(label, cx, 280)
  g.fillRect(cx - 50, 316, 100, 3)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** Wooden signpost with a wind-blown cloth banner (replaces the old floating 3D text). */
export function Banner({ position, rotation = 0, label, color, active }: { position: [number, number, number]; rotation?: number; label: string; color: string; active: boolean }) {
  const cloth = useMemo(() => {
    const g = new THREE.PlaneGeometry(BANNER_W, BANNER_H, 10, 14)
    g.translate(0, -BANNER_H / 2, 0)
    const m = toonMaterial({ map: bannerTexture(label, color), side: THREE.DoubleSide, alphaTest: 0.5, rim: 0.15, vertex: BANNER_WIND, nearFade: true })
    return { g, m }
  }, [label, color])
  useLayoutEffect(() => {
    cloth.m.emissive.set(color)
    cloth.m.setValues({ emissiveIntensity: active ? 0.22 : 0 })
  }, [cloth, color, active])
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      {[-1, 1].map((s) => (
        <mesh key={s} material={mats.wood} position={[s * 0.75, 1.35, 0]} castShadow>
          <cylinderGeometry args={[0.06, 0.08, 2.7, 6]} />
        </mesh>
      ))}
      <mesh material={mats.wood} position={[0, 2.62, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.05, 0.05, 1.75, 6]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={`k${s}`} material={mats.wood} position={[s * 0.75, 2.75, 0]} castShadow>
          <sphereGeometry args={[0.09, 8, 6]} />
        </mesh>
      ))}
      <mesh geometry={cloth.g} material={cloth.m} position={[0, 2.58, 0.03]} castShadow />
    </group>
  )
}

const fallVert = /* glsl */ `
varying vec2 vUv;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`
const fallFrag = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
${GLSL_NOISE}
#include <fog_pars_fragment>
void main() {
  float streak = vnoise(vec2(vUv.x * 14.0, vUv.y * 3.0 + uTime * 2.6));
  float foam = smoothstep(0.55, 0.75, streak);
  vec3 col = mix(vec3(0.55, 0.8, 0.92), vec3(0.97, 0.99, 1.0), foam);
  float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
  float a = edge * (0.55 + foam * 0.45) * smoothstep(0.0, 0.45, vUv.y);
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`

/** Thin waterfall pouring out of the rock under the lip and dissolving into mist below. */
export function Waterfall({ position, rotation = 0, height = 26 }: { position: [number, number, number]; rotation?: number; height?: number }) {
  const uniforms = useMemo(() => ({ ...THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), uTime: world.time }), [])
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, height, 1, 12)
    g.translate(0, -height / 2, 0)
    const p = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const t = Math.max(0, -p.getY(i) / height)
      p.setX(i, p.getX(i) * (0.7 + t * 1.6))
      p.setZ(i, Math.sqrt(t) * 1.6)
    }
    return g
  }, [height])
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <mesh geometry={geometry} renderOrder={2}>
        <shaderMaterial vertexShader={fallVert} fragmentShader={fallFrag} uniforms={uniforms} transparent depthWrite={false} side={THREE.DoubleSide} fog />
      </mesh>
    </group>
  )
}

import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { useAnimations, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { AnimState } from './movement'
import { ANIM_FADE } from './tuning'
import { outlineMaterial, toonMaterial } from './toon'

const URL = `${import.meta.env.BASE_URL}models/hero.glb`
const ONE_SHOT = new Set<AnimState>(['jump', 'land'])
/** Bones raised to a "wings out" pose while gliding (rest pose of the rig is a T-pose). */
const GLIDE_BONES = ['upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r']

/** Character motion written by the Player every frame (drives lean, cape and hair). */
export interface HeroMotion {
  speed: number
  vy: number
  /** Yaw rate (rad/s), positive = turning left. */
  turn: number
}

const PALETTE = {
  skin: '#f1c8a2',
  tunic: '#2f7f79',
  sleeve: '#ece0c4',
  bracer: '#7b4f2e',
  trousers: '#d8c59a',
  boots: '#5a3a26',
  belt: '#4e3324',
  hair: '#5b321f',
  cape: '#b5452f',
  capeInner: '#8a3424',
  gold: '#e0ad4a',
  line: '#2a1c18',
}

/** Outfit colour for each bone of the rig (dominant skin weight decides). */
function zoneColor(bone: string, y: number) {
  if (bone === 'Head' || bone.startsWith('neck')) return PALETTE.skin
  if (bone.startsWith('upperarm')) return PALETTE.sleeve
  if (bone.startsWith('lowerarm')) return PALETTE.bracer
  if (/^(hand|thumb|index|middle|ring|pinky)/.test(bone)) return PALETTE.skin
  if (bone.startsWith('thigh')) return y < 0.62 ? PALETTE.boots : PALETTE.trousers
  if (bone.startsWith('calf') || bone.startsWith('foot') || bone.startsWith('ball')) return PALETTE.boots
  if (y > 0.955 && y < 1.035) return PALETTE.belt
  return PALETTE.tunic
}

/** Cross-fade `from` → `to`; one-shots play once and hold their last frame. */
function crossFade(to: THREE.AnimationAction | null | undefined, from: THREE.AnimationAction | null | undefined, next: AnimState) {
  if (!to) return
  if (to !== from) {
    to.reset()
    to.setLoop(ONE_SHOT.has(next) ? THREE.LoopOnce : THREE.LoopRepeat, Infinity)
    to.clampWhenFinished = true
    to.fadeIn(ANIM_FADE).play()
    from?.fadeOut(ANIM_FADE)
  }
  to.timeScale = next === 'glide' ? 0.35 : 1
}

const clipFor = (s: AnimState) => (s === 'glide' ? 'fall' : s)

/** Attach `obj` (placed in rest-pose model space) to `bone`, keeping its rest placement. */
function attach(bone: THREE.Object3D, obj: THREE.Object3D) {
  obj.updateMatrix()
  const offset = bone.matrixWorld.clone().invert().multiply(obj.matrix)
  offset.decompose(obj.position, obj.quaternion, obj.scale)
  bone.add(obj)
}

const CAPE_COLS = 4
const CAPE_ROWS = 8

interface Rig {
  root: THREE.Group
  arms: { bone: THREE.Object3D; rest: THREE.Quaternion }[]
  cape: { mesh: THREE.Mesh; length: number; wTop: number; wBot: number }
  tail: THREE.Group
}

/**
 * Dress the CC0 rig as an original stylised adventurer: outfit colours baked per vertex from the
 * skin weights, plus hair, ponytail, eyes, scarf, belt, satchel, tunic skirt and a cloth cape,
 * all attached to bones; an inverted-hull outline on the body.
 */
function dress(source: THREE.Object3D): Rig {
  const root = cloneSkinned(source) as THREE.Group
  root.updateMatrixWorld(true)
  const skin = toonMaterial({ vertexColors: true, rim: 0.55, rimColor: '#fff0d0' })
  const outline = outlineMaterial(PALETTE.line)
  const bones = new Map<string, THREE.Object3D>()
  root.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones.set(o.name, o)
  })

  const head = new THREE.Box3()
  const waist: number[] = []
  let backZ = 0
  const meshes: THREE.SkinnedMesh[] = []
  root.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh)
  })
  for (const mesh of meshes) {
    const g = mesh.geometry
    const idx = g.attributes.skinIndex as THREE.BufferAttribute
    const wgt = g.attributes.skinWeight as THREE.BufferAttribute
    const count = g.attributes.position.count
    const colors = new Float32Array(count * 3)
    const v = new THREE.Vector3()
    const c = new THREE.Color()
    for (let i = 0; i < count; i++) {
      let best = 0
      let bw = -1
      for (let k = 0; k < 4; k++) {
        const w = wgt.getComponent(i, k)
        if (w > bw) {
          bw = w
          best = idx.getComponent(i, k)
        }
      }
      const name = mesh.skeleton.bones[best]?.name ?? ''
      mesh.getVertexPosition(i, v)
      v.applyMatrix4(mesh.matrixWorld)
      if (name === 'Head') head.expandByPoint(v)
      if (name.startsWith('spine')) backZ = Math.min(backZ, v.z)
      if (v.y > 0.97 && v.y < 1.03 && !name.startsWith('hand') && Math.abs(v.x) < 0.3) waist.push(Math.hypot(v.x, (v.z + 0.02) * 1.25))
      c.set(zoneColor(name, v.y))
      colors.set([c.r, c.g, c.b], i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    mesh.material = skin
    mesh.castShadow = true
    mesh.frustumCulled = false
    const hull = new THREE.SkinnedMesh(g, outline)
    hull.bind(mesh.skeleton, mesh.bindMatrix)
    hull.frustumCulled = false
    mesh.parent!.add(hull)
  }

  const hc = head.getCenter(new THREE.Vector3())
  const hs = head.getSize(new THREE.Vector3()).multiplyScalar(0.5)
  const waistR = waist.length ? Math.max(...waist) : 0.15
  const mat = (color: string, extra: Partial<THREE.MeshToonMaterialParameters> = {}) => toonMaterial({ color, rim: 0.5, rimColor: '#fff0d0', ...extra })
  const withOutline = (m: THREE.Mesh) => {
    const o = new THREE.Mesh(m.geometry, outline)
    m.add(o)
    m.castShadow = true
    return m
  }
  const place = (bone: string, obj: THREE.Object3D) => {
    const b = bones.get(bone)
    if (b) attach(b, obj)
  }

  // Hair: rounded cap with a side-swept fringe, plus a ponytail on a spring.
  const hairMat = mat(PALETTE.hair)
  const hair = new THREE.Group()
  hair.position.copy(hc)
  const r = Math.max(hs.x, hs.z) * 1.13
  const cap = withOutline(new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat))
  cap.position.set(0, hs.y * 0.12, -hs.z * 0.08)
  cap.scale.set(1, 1.02, 1.1)
  hair.add(cap)
  ;[-0.55, -0.15, 0.25, 0.6].forEach((t, i) => {
    const lock = withOutline(new THREE.Mesh(new THREE.ConeGeometry(r * 0.32, r * 0.75, 6), hairMat))
    lock.position.set(t * r, hs.y * 0.42, r * 0.78)
    lock.rotation.set(Math.PI * 0.82, 0, -0.35 - i * 0.08)
    hair.add(lock)
  })
  ;[-1, 1].forEach((s) => {
    const side = withOutline(new THREE.Mesh(new THREE.ConeGeometry(r * 0.3, r * 1.1, 6), hairMat))
    side.position.set(s * r * 0.9, -hs.y * 0.05, r * 0.25)
    side.rotation.set(Math.PI, 0, -s * 0.12)
    hair.add(side)
  })
  const tail = new THREE.Group()
  tail.position.set(0, hs.y * 0.35, -r * 0.95)
  ;[0.055, 0.05, 0.04, 0.028].forEach((rad, i) => {
    const seg = withOutline(new THREE.Mesh(new THREE.SphereGeometry(rad, 10, 8), hairMat))
    seg.position.set(0, -0.02 - i * 0.065, -0.03 - i * 0.012)
    seg.scale.set(1, 1.35, 1)
    tail.add(seg)
  })
  const tie = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.012, 6, 12), mat(PALETTE.cape))
  tie.rotation.x = Math.PI / 2.4
  tail.add(tie)
  hair.add(tail)
  // Eyes + brows.
  const eyeMat = new THREE.MeshBasicMaterial({ color: PALETTE.line })
  ;[-1, 1].forEach((s) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), eyeMat)
    eye.position.set(s * hs.x * 0.4, -hs.y * 0.08, hs.z * 0.93)
    eye.scale.set(0.9, 1.4, 0.5)
    hair.add(eye)
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.008, 0.01), eyeMat)
    brow.position.set(s * hs.x * 0.42, hs.y * 0.12, hs.z * 0.96)
    brow.rotation.z = s * -0.15
    hair.add(brow)
  })
  place('Head', hair)

  // Scarf around the neck, tail flapping on the back.
  const scarfMat = mat(PALETTE.cape)
  const neck = bones.get('neck_01')!.getWorldPosition(new THREE.Vector3())
  const scarf = withOutline(new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.036, 8, 18), scarfMat))
  scarf.position.set(0, neck.y - 0.03, neck.z + 0.005)
  scarf.rotation.x = Math.PI / 2 + 0.15
  scarf.scale.set(1, 1.15, 1)
  place('neck_01', scarf)

  // Belt with buckle and a satchel on the hip.
  const belt = withOutline(new THREE.Mesh(new THREE.TorusGeometry(waistR + 0.012, 0.022, 6, 20), mat(PALETTE.belt)))
  belt.position.set(0, 1.0, -0.02)
  belt.rotation.x = Math.PI / 2
  belt.scale.set(1, 0.8, 1)
  place('pelvis', belt)
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.02), mat(PALETTE.gold))
  buckle.position.set(0, 1.0, -0.02 + (waistR + 0.012) * 0.8 + 0.012)
  place('pelvis', buckle)
  const satchel = withOutline(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.13, 0.16), mat(PALETTE.bracer)))
  satchel.position.set(waistR + 0.04, 0.9, -0.03)
  satchel.rotation.z = 0.08
  place('pelvis', satchel)

  // Tunic skirt flaring from the belt.
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(waistR + 0.005, waistR + 0.085, 0.27, 16, 1, true), mat(PALETTE.tunic, { side: THREE.DoubleSide }))
  skirt.position.set(0, 0.86, -0.02)
  skirt.scale.set(1, 1, 0.85)
  skirt.castShadow = true
  place('pelvis', skirt)

  // Cloth cape hanging from the shoulders (vertices animated every frame in `useFrame`).
  const length = 0.74
  const capeGeo = new THREE.PlaneGeometry(1, 1, CAPE_COLS, CAPE_ROWS)
  const capeCol = new Float32Array(capeGeo.attributes.position.count * 3)
  const cc = new THREE.Color()
  for (let i = 0; i < capeGeo.attributes.position.count; i++) {
    const v = 0.5 - capeGeo.attributes.position.getY(i)
    cc.set(v > 0.86 ? PALETTE.gold : PALETTE.cape)
    capeCol.set([cc.r, cc.g, cc.b], i * 3)
  }
  capeGeo.setAttribute('color', new THREE.BufferAttribute(capeCol, 3))
  const capeMesh = new THREE.Mesh(capeGeo, toonMaterial({ vertexColors: true, side: THREE.DoubleSide, rim: 0.4 }))
  capeMesh.castShadow = true
  capeMesh.frustumCulled = false
  capeMesh.position.set(0, neck.y - 0.06, backZ - 0.035)
  place('spine_03', capeMesh)

  const arms: Rig['arms'] = []
  for (const name of GLIDE_BONES) {
    const b = bones.get(name)
    if (b) arms.push({ bone: b, rest: b.quaternion.clone() })
  }
  return { root, arms, cape: { mesh: capeMesh, length, wTop: 0.3, wBot: 0.46 }, tail }
}

/** Paraglider: striped arched canopy with lines down to the hands. */
function Glider() {
  const { canopy, lines } = useMemo(() => {
    const cells = 10
    const R = 1.25
    const span = 0.85
    const pos: number[] = []
    const col: number[] = []
    const ca = new THREE.Color('#f1e4c4')
    const cb = new THREE.Color(PALETTE.cape)
    const pt = (phi: number, z: number) => [R * Math.sin(phi), R * Math.cos(phi) - R + (Math.abs(z) < 0.01 ? 0.06 : 0), z]
    for (let i = 0; i < cells; i++) {
      const a0 = -span + (2 * span * i) / cells
      const a1 = -span + (2 * span * (i + 1)) / cells
      const c = i % 2 === 0 ? ca : cb
      for (const [z0, z1] of [[-0.4, 0], [0, 0.4]]) {
        const quad = [pt(a0, z0), pt(a1, z0), pt(a1, z1), pt(a0, z0), pt(a1, z1), pt(a0, z1)]
        quad.forEach((p) => {
          pos.push(...p)
          col.push(c.r, c.g, c.b)
        })
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    g.computeVertexNormals()
    const lineList: { p: THREE.Vector3; q: THREE.Quaternion; len: number }[] = []
    for (const s of [-1, 1]) {
      const hand = new THREE.Vector3(s * 0.72, 1.44 - 2.45, 0)
      for (const phi of [0.35, 0.8]) {
        const top = new THREE.Vector3(...(pt(s * phi, 0) as [number, number, number]))
        const dir = top.clone().sub(hand)
        lineList.push({ p: hand.clone().add(top).multiplyScalar(0.5), q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()), len: dir.length() })
      }
    }
    return { canopy: { g, m: toonMaterial({ vertexColors: true, side: THREE.DoubleSide, rim: 0.3 }) }, lines: lineList }
  }, [])
  return (
    <>
      <mesh geometry={canopy.g} material={canopy.m} castShadow />
      {lines.map((l, i) => (
        <mesh key={i} position={l.p} quaternion={l.q}>
          <cylinderGeometry args={[0.006, 0.006, l.len, 3]} />
          <meshBasicMaterial color="#3b2c20" />
        </mesh>
      ))}
    </>
  )
}

/**
 * Rigged CC0 character (Quaternius rig + animations, see public/models/LICENSES.md) dressed in code.
 * Clips are cross-faded from `state`; glide reuses the slowed `fall` loop with arms out and a
 * paraglider. Secondary motion: cape and ponytail springs, lean into turns.
 */
export function Hero({ state, motion }: { state: RefObject<AnimState>; motion: RefObject<HeroMotion> }) {
  const group = useRef<THREE.Group>(null)
  const lean = useRef<THREE.Group>(null)
  const glider = useRef<THREE.Group>(null)
  const { scene, animations } = useGLTF(URL)
  const rig = useMemo(() => dress(scene), [scene])
  const { actions } = useAnimations(animations, group)
  const current = useRef<AnimState | null>(null)
  const glide = useRef(0)
  const spring = useRef({ cape: 0.2, capeV: 0, tail: 0.1, tailV: 0, lean: 0 })

  // Per-frame mutation goes through a ref (the memoised rig itself stays untouched during render).
  const live = useRef<Rig | null>(null)
  useEffect(() => {
    live.current = rig
    return () => {
      live.current = null
      rig.root.removeFromParent()
    }
  }, [rig])

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const next = state.current ?? 'idle'
    if (next !== current.current) {
      const to = actions[clipFor(next)]
      const from = current.current ? actions[clipFor(current.current)] : null
      crossFade(to, from, next)
      current.current = next
    }
    // Runs after the mixer update (registered later), so overriding bone rotations here sticks.
    glide.current += ((next === 'glide' ? 1 : 0) - glide.current) * (1 - Math.exp(-12 * dt))
    const g = glide.current
    const rig = live.current
    if (!rig) return
    if (g > 0.01) for (const a of rig.arms) a.bone.quaternion.slerp(a.rest, g)
    if (glider.current) {
      glider.current.visible = g > 0.02
      glider.current.scale.setScalar(Math.max(0.001, g))
    }

    const m = motion.current ?? { speed: 0, vy: 0, turn: 0 }
    const sp = spring.current
    // Lean into turns and slightly forward with speed.
    sp.lean += (THREE.MathUtils.clamp(-m.turn * m.speed * 0.025, -0.32, 0.32) - sp.lean) * (1 - Math.exp(-8 * dt))
    if (lean.current) {
      lean.current.rotation.z = sp.lean
      lean.current.rotation.x = g > 0.5 ? 0 : Math.min(m.speed * 0.008, 0.06)
    }
    // Cape: damped spring towards a lift angle driven by speed and falling speed.
    const lift = THREE.MathUtils.clamp(0.14 + Math.min(m.speed, 9) * 0.09 + THREE.MathUtils.clamp(-m.vy, 0, 12) * 0.075 - Math.max(m.vy, 0) * 0.02 + g * 0.4, 0.05, 1.45)
    sp.capeV += (60 * (lift - sp.cape) - 9 * sp.capeV) * dt
    sp.cape += sp.capeV * dt
    sp.tailV += (80 * (lift * 0.8 - sp.tail) - 7 * sp.tailV) * dt
    sp.tail += sp.tailV * dt
    rig.tail.rotation.set(sp.tail + Math.sin(clock.elapsedTime * 7) * 0.04 * (0.3 + m.speed * 0.1), 0, 0)

    const { mesh, length, wTop, wBot } = rig.cape
    const pos = mesh.geometry.attributes.position as THREE.BufferAttribute
    const t = clock.elapsedTime
    const amp = 0.05 + m.speed * 0.014 + Math.abs(m.vy) * 0.01
    const ds = length / CAPE_ROWS
    for (let row = 0; row <= CAPE_ROWS; row++) {
      const v = row / CAPE_ROWS
      for (let col = 0; col <= CAPE_COLS; col++) {
        const u = col / CAPE_COLS - 0.5
        let y = 0
        let z = 0
        for (let k = 1; k <= row; k++) {
          const vk = k / CAPE_ROWS
          const a = sp.cape * Math.pow(vk, 0.9) + Math.sin(t * 9 + vk * 5 + u * 3) * amp * vk
          y -= Math.cos(a) * ds
          z -= Math.sin(a) * ds
        }
        const w = wTop + (wBot - wTop) * v
        pos.setXYZ(row * (CAPE_COLS + 1) + col, u * w, y, z - Math.abs(u) * 0.06 * (1 - v))
      }
    }
    pos.needsUpdate = true
    mesh.geometry.computeVertexNormals()
  })

  return (
    <group ref={group} position={[0, -0.85, 0]} scale={0.93}>
      <group ref={lean}>
        <primitive object={rig.root} />
      </group>
      <group ref={glider} position={[0, 2.45, -0.05]}>
        <Glider />
      </group>
    </group>
  )
}

useGLTF.preload(URL)

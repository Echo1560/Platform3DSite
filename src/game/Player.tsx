import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CapsuleCollider, RigidBody, useRapier, type RapierRigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { sections } from '../content/sections'
import { consumeJump, installInput, readAxes } from './input'
import { emitLanding } from './landings'
import { gameStore } from './store'

export const GRAVITY = -24
const SPEED = 7
const JUMP_SPEED = 10
const HALF = 0.45 // capsule cylinder half height
const RADIUS = 0.4
const FOOT = HALF + RADIUS
const FALL_LIMIT = -20
const CAM_OFFSET = new THREE.Vector3(0, 8, 13)

const start = sections[0].position
const spawnOf = (p: [number, number, number]): [number, number, number] => [p[0], p[1] + 2, p[2]]

/** Section whose top surface the character is standing on (if any). */
function sectionUnder(x: number, y: number, z: number) {
  return sections.find((s) => {
    const [w, d] = s.size
    return (
      Math.abs(x - s.position[0]) <= w / 2 &&
      Math.abs(z - s.position[2]) <= d / 2 &&
      Math.abs(y - FOOT - s.position[1]) < 0.5
    )
  })
}

/** Initial velocity for a ballistic arc from `from` to `to` (feet positions) in time t. */
function launchVelocity(from: THREE.Vector3, to: THREE.Vector3) {
  const dx = to.x - from.x
  const dz = to.z - from.z
  const dy = to.y - from.y
  const dist = Math.hypot(dx, dz)
  const t = THREE.MathUtils.clamp(0.7 + dist * 0.045, 0.7, 1.8)
  return new THREE.Vector3(dx / t, dy / t - 0.5 * GRAVITY * t, dz / t)
}

export function Player() {
  const body = useRef<RapierRigidBody>(null)
  const visual = useRef<THREE.Group>(null)
  const { world, rapier } = useRapier()
  const auto = useRef<{ vx: number; vz: number } | null>(null)
  const lastSafe = useRef<[number, number, number]>(spawnOf(start))
  const wasGrounded = useRef(false)
  const body3d = useRef<THREE.Group>(null)
  const squash = useRef(0)
  const lastVy = useRef(0)
  const clock = useRef(0)
  const smooth = useRef(new THREE.Vector3())
  const camPos = useRef(new THREE.Vector3())
  const ray = useRef(new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 }))

  useEffect(() => installInput(() => gameStore.setTarget(null)), [])

  useFrame(({ camera }, rawDelta) => {
    const rb = body.current
    if (!rb) return
    const dt = Math.min(rawDelta, 0.05)
    const p = rb.translation()
    const v = rb.linvel()

    // Respawn when falling off the world.
    if (p.y < FALL_LIMIT) {
      const [sx, sy, sz] = lastSafe.current
      rb.setTranslation({ x: sx, y: sy, z: sz }, true)
      rb.setLinvel({ x: 0, y: 0, z: 0 }, true)
      auto.current = null
      return
    }

    const r = ray.current
    r.origin = { x: p.x, y: p.y, z: p.z }
    const hit = world.castRay(r, FOOT + 0.12, true, undefined, undefined, undefined, rb)
    const grounded = !!hit && v.y <= 0.5
    const under = grounded ? sectionUnder(p.x, p.y, p.z) : undefined

    if (grounded && !wasGrounded.current) {
      auto.current = null // landed
      if (lastVy.current < -4) {
        squash.current = Math.min(1, -lastVy.current / 14)
        emitLanding(p.x, p.y - FOOT, p.z)
      }
    }
    lastVy.current = v.y
    wasGrounded.current = grounded
    if (under) {
      lastSafe.current = spawnOf(under.position)
      if (gameStore.get().activeId !== under.id) gameStore.setActive(under.id)
    }

    // Menu-requested jump.
    const targetId = gameStore.get().targetId
    const jumpPressed = consumeJump()
    let vx: number
    let vz: number
    let vy = v.y

    if (targetId && under?.id === targetId) {
      gameStore.setTarget(null)
    } else if (targetId && grounded && !auto.current) {
      const target = sections.find((s) => s.id === targetId)
      if (target) {
        const from = new THREE.Vector3(p.x, p.y - FOOT, p.z)
        const to = new THREE.Vector3(target.position[0], target.position[1], target.position[2])
        const l = launchVelocity(from, to)
        auto.current = { vx: l.x, vz: l.z }
        vy = l.y
      } else gameStore.setTarget(null)
    }

    if (auto.current) {
      vx = auto.current.vx
      vz = auto.current.vz
    } else {
      const { x, z } = readAxes()
      const len = Math.hypot(x, z) || 1
      const accel = 1 - Math.exp(-(grounded ? 18 : 6) * dt)
      smooth.current.x += ((x / len) * SPEED * (x || z ? 1 : 0) - smooth.current.x) * accel
      smooth.current.z += ((z / len) * SPEED * (x || z ? 1 : 0) - smooth.current.z) * accel
      vx = smooth.current.x
      vz = smooth.current.z
      if (jumpPressed && grounded) vy = JUMP_SPEED
    }
    if (auto.current) smooth.current.set(vx, 0, vz)
    rb.setLinvel({ x: vx, y: vy, z: vz }, true)

    // Face movement direction.
    if (visual.current && Math.hypot(vx, vz) > 0.5) {
      const target = Math.atan2(vx, vz)
      let diff = target - visual.current.rotation.y
      diff = Math.atan2(Math.sin(diff), Math.cos(diff))
      visual.current.rotation.y += diff * (1 - Math.exp(-14 * dt))
    }

    // Procedural animation: idle breathing, run bob, jump stretch, landing squash.
    if (body3d.current) {
      clock.current += dt
      const speed = Math.hypot(vx, vz)
      squash.current = Math.max(0, squash.current - dt * 4)
      let sy: number
      let by = 0
      if (!grounded) sy = 1 + Math.min(0.25, Math.abs(vy) * 0.02)
      else if (speed > 0.5) {
        const ph = Math.sin(clock.current * 16)
        sy = 1 + ph * 0.05
        by = Math.abs(ph) * 0.08
      } else sy = 1 + Math.sin(clock.current * 2.5) * 0.02
      sy -= squash.current * 0.3
      const sxz = 1 / Math.sqrt(sy)
      body3d.current.scale.set(sxz, sy, sxz)
      body3d.current.position.y = by - (1 - sy) * FOOT
    }

    // Follow camera.
    const desired = new THREE.Vector3(p.x, p.y, p.z).add(CAM_OFFSET)
    if (camPos.current.lengthSq() === 0) camPos.current.copy(desired)
    else camPos.current.lerp(desired, 1 - Math.exp(-5 * dt))
    camera.position.copy(camPos.current)
    camera.lookAt(p.x, p.y + 1, p.z)
  })

  return (
    <RigidBody
      ref={body}
      position={spawnOf(start)}
      lockRotations
      colliders={false}
      gravityScale={1}
      ccd
    >
      <CapsuleCollider args={[HALF, RADIUS]} friction={0} />
      <group ref={visual}>
        <group ref={body3d}>
        <mesh castShadow>
          <capsuleGeometry args={[RADIUS, HALF * 2, 4, 8]} />
          <meshStandardMaterial color="#ff5d8f" flatShading />
        </mesh>
        <mesh position={[0.17, 0.35, 0.34]}>
          <sphereGeometry args={[0.07, 8, 8]} />
          <meshBasicMaterial color="#222" />
        </mesh>
        <mesh position={[-0.17, 0.35, 0.34]}>
          <sphereGeometry args={[0.07, 8, 8]} />
          <meshBasicMaterial color="#222" />
        </mesh>
        </group>
      </group>
    </RigidBody>
  )
}

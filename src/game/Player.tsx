import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { CapsuleCollider, RigidBody, useRapier, type RapierRigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { sections } from '../content/sections'
import { cam, installCameraInput } from './camera'
import { Hero, type HeroMotion } from './Hero'
import { consumeJump, installInput, isJumpHeld, readMove } from './input'
import { emitLanding } from './landings'
import {
  accelRate,
  approachVelocity,
  angleDiff,
  applyJumpCut,
  initialJumpTimers,
  pickAnimState,
  shouldGlide,
  stepJumpTimers,
  stepStamina,
  targetSpeed,
  yawBehind,
  type AnimState,
} from './movement'
import { gameStore } from './store'
import { world as shared } from './toon'
import {
  CAM_RECENTER_DELAY,
  CAM_RECENTER_RATE,
  GLIDE_ACCEL,
  GLIDE_FALL_SPEED,
  GLIDE_SPEED,
  JUMP_SPEED,
  LAND_TIME,
  STAMINA_ENABLED,
  STAMINA_GLIDE_DRAIN,
  STAMINA_REGEN,
  STAMINA_RUN_DRAIN,
} from './tuning'

export const GRAVITY = -24
const HALF = 0.45 // capsule cylinder half height
const RADIUS = 0.4
const FOOT = HALF + RADIUS
const FALL_LIMIT = -20
const CAM_MARGIN = 0.4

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
  const gl = useThree((s) => s.gl)
  const auto = useRef<{ vx: number; vz: number } | null>(null)
  const lastSafe = useRef<[number, number, number]>(spawnOf(start))
  const wasGrounded = useRef(false)
  const lastVy = useRef(0)
  const timers = useRef(initialJumpTimers())
  const jumping = useRef(false)
  const landTimer = useRef(0)
  const stamina = useRef(1)
  const anim = useRef<AnimState>('idle')
  const vel = useRef({ x: 0, z: 0 })
  const facing = useRef(0)
  const motion = useRef<HeroMotion>({ speed: 0, vy: 0, turn: 0 })
  const camPos = useRef(new THREE.Vector3())
  const camDist = useRef(0)
  const tmp = useRef({ dir: new THREE.Vector3(), cam: new THREE.Vector3() })
  const ray = useRef(new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 }))
  const camRay = useRef(new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }))

  useEffect(() => installInput(() => gameStore.setTarget(null)), [])
  useEffect(() => installCameraInput(gl.domElement), [gl])

  useFrame(({ camera, size }, rawDelta) => {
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
      vel.current = { x: 0, z: 0 }
      timers.current = initialJumpTimers()
      jumping.current = false
      return
    }

    const r = ray.current
    r.origin = { x: p.x, y: p.y, z: p.z }
    const hit = world.castRay(r, FOOT + 0.12, true, undefined, undefined, undefined, rb)
    const grounded = !!hit && v.y <= 0.5
    const under = grounded ? sectionUnder(p.x, p.y, p.z) : undefined

    if (grounded && !wasGrounded.current) {
      auto.current = null // landed
      jumping.current = false
      if (lastVy.current < -3) landTimer.current = LAND_TIME
      if (lastVy.current < -4) emitLanding(p.x, p.y - FOOT, p.z)
    }
    lastVy.current = v.y
    wasGrounded.current = grounded
    if (under) {
      lastSafe.current = spawnOf(under.position)
      if (gameStore.get().activeId !== under.id) gameStore.setActive(under.id)
    }
    landTimer.current = Math.max(0, landTimer.current - dt)

    // Menu-requested jump (automatic: input and glide are ignored until it lands).
    const targetId = gameStore.get().targetId
    const pressed = consumeJump()
    const jumpHeld = isJumpHeld()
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
        timers.current = initialJumpTimers()
      } else gameStore.setTarget(null)
    }

    let gliding = false
    if (auto.current) {
      vel.current = { x: auto.current.vx, z: auto.current.vz }
    } else {
      // Camera-relative movement: W goes where the camera looks.
      const m = readMove()
      const sy = Math.sin(cam.yaw)
      const cy = Math.cos(cam.yaw)
      const wantX = m.x * cy + m.z * sy // right * x + forward * (-z)
      const wantZ = -m.x * sy + m.z * cy
      const canRun = !STAMINA_ENABLED || stamina.current > 0.02
      gliding = shouldGlide({ grounded, vy, jumpHeld, auto: false, canGlide: !STAMINA_ENABLED || stamina.current > 0.02 })
      let speed = targetSpeed(m.mag, m.run && canRun)
      if (gliding) speed = m.mag > 0 ? GLIDE_SPEED : 0
      const rate = gliding ? GLIDE_ACCEL : accelRate(grounded, m.mag > 0)
      vel.current = approachVelocity(vel.current.x, vel.current.z, wantX * speed, wantZ * speed, rate, dt)

      const step = stepJumpTimers(timers.current, dt, { grounded, pressed })
      timers.current = step.timers
      if (step.jump) {
        vy = JUMP_SPEED
        jumping.current = true
      }
      vy = applyJumpCut(vy, jumpHeld, jumping.current)
      if (jumping.current && (!jumpHeld || vy <= 0)) jumping.current = false
      if (gliding) vy = Math.max(vy, -GLIDE_FALL_SPEED)

      if (STAMINA_ENABLED) {
        const drain = gliding ? STAMINA_GLIDE_DRAIN : m.run && m.mag > 0 && grounded ? STAMINA_RUN_DRAIN : 0
        stamina.current = stepStamina(stamina.current, dt, drain, STAMINA_REGEN)
        gameStore.setStamina(stamina.current)
      }
    }
    rb.setLinvel({ x: vel.current.x, y: vy, z: vel.current.z }, true)

    // Face movement direction.
    const speed2d = Math.hypot(vel.current.x, vel.current.z)
    let turn = 0
    if (speed2d > 0.5) {
      turn = angleDiff(facing.current, Math.atan2(vel.current.x, vel.current.z)) * (1 - Math.exp(-14 * dt))
      facing.current += turn
      if (visual.current) visual.current.rotation.y = facing.current
    }
    motion.current.speed = speed2d
    motion.current.vy = vy
    motion.current.turn = dt > 0 ? turn / dt : 0
    shared.player.value.set(p.x, p.y, p.z)

    anim.current = pickAnimState({
      grounded: grounded && vy <= 0.5,
      vy,
      speed: speed2d,
      gliding,
      landTimer: landTimer.current,
    })

    // Orbit camera: auto-recenter behind the character after a while without input.
    cam.idle += dt
    if (!auto.current && speed2d > 1 && cam.idle > CAM_RECENTER_DELAY) {
      cam.yaw += angleDiff(cam.yaw, yawBehind(facing.current)) * (1 - Math.exp(-CAM_RECENTER_RATE * dt))
    }
    const t = tmp.current
    const cp = Math.cos(cam.pitch)
    t.dir.set(Math.sin(cam.yaw) * cp, Math.sin(cam.pitch), Math.cos(cam.yaw) * cp)
    const ox = p.x
    const oy = p.y + 1
    const oz = p.z
    // Keep the camera from going through platforms: raycast from the character toward the camera.
    let dist = cam.dist
    const cr = camRay.current
    cr.origin = { x: ox, y: oy, z: oz }
    cr.dir = { x: t.dir.x, y: t.dir.y, z: t.dir.z }
    const camHit = world.castRay(cr, cam.dist + CAM_MARGIN, true, undefined, undefined, undefined, rb)
    if (camHit) dist = Math.max(1.5, Math.min(dist, camHit.timeOfImpact - CAM_MARGIN))
    // Snap in fast (never clip), ease out slowly.
    if (camDist.current === 0 || dist < camDist.current) camDist.current = dist
    else camDist.current += (dist - camDist.current) * (1 - Math.exp(-4 * dt))
    t.cam.set(ox, oy, oz).addScaledVector(t.dir, camDist.current)
    if (camPos.current.lengthSq() === 0) camPos.current.copy(t.cam)
    else camPos.current.lerp(t.cam, 1 - Math.exp(-14 * dt))
    camera.position.copy(camPos.current)
    // Portrait screens: aim a bit below the character so it sits above the content panel.
    const portrait = size.width < size.height
    camera.lookAt(ox, oy - (portrait ? 1.6 : 0), oz)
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
        <Hero state={anim} motion={motion} />
      </group>
    </RigidBody>
  )
}

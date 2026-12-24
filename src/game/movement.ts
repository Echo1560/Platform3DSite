import {
  AIR_ACCEL,
  AIR_BRAKE,
  COYOTE_TIME,
  GROUND_ACCEL,
  GROUND_BRAKE,
  JUMP_BUFFER,
  JUMP_CUT,
  RUN_SPEED,
  WALK_SPEED,
} from './tuning'

export interface JumpTimers {
  coyote: number
  buffer: number
}

export const initialJumpTimers = (): JumpTimers => ({ coyote: 0, buffer: 0 })

/**
 * Coyote time + jump buffer. Returns the next timers and whether a jump fires this step.
 * Standing on the ground refills `coyote`; a press fills `buffer`; both > 0 triggers the jump.
 */
export function stepJumpTimers(
  t: JumpTimers,
  dt: number,
  input: { grounded: boolean; pressed: boolean },
): { timers: JumpTimers; jump: boolean } {
  let coyote = input.grounded ? COYOTE_TIME : Math.max(0, t.coyote - dt)
  let buffer = input.pressed ? JUMP_BUFFER : Math.max(0, t.buffer - dt)
  const jump = coyote > 0 && buffer > 0
  if (jump) {
    coyote = 0
    buffer = 0
  }
  return { timers: { coyote, buffer }, jump }
}

/** Variable jump height: releasing early while rising cuts the upward speed. */
export function applyJumpCut(vy: number, jumpHeld: boolean, jumping: boolean): number {
  return jumping && !jumpHeld && vy > 0 ? vy * JUMP_CUT : vy
}

/** Glide while airborne, falling, not in an automatic menu jump, with the jump button held. */
export function shouldGlide(s: { grounded: boolean; vy: number; jumpHeld: boolean; auto: boolean; canGlide?: boolean }) {
  return !s.grounded && !s.auto && s.jumpHeld && s.vy < 0 && s.canGlide !== false
}

/** Speed for the given input: keyboard walks, Shift runs; a partial stick walks slower, full stick runs. */
export function targetSpeed(mag: number, run: boolean): number {
  if (mag <= 0) return 0
  if (run) return RUN_SPEED
  return WALK_SPEED * Math.min(1, Math.max(0.35, mag))
}

/** Move (cx, cz) toward (tx, tz) by at most `rate * dt` (linear acceleration). */
export function approachVelocity(cx: number, cz: number, tx: number, tz: number, rate: number, dt: number) {
  const dx = tx - cx
  const dz = tz - cz
  const dist = Math.hypot(dx, dz)
  const max = rate * dt
  if (dist <= max || dist === 0) return { x: tx, z: tz }
  return { x: cx + (dx / dist) * max, z: cz + (dz / dist) * max }
}

/** Acceleration rate: accelerate when input is held, brake otherwise; weaker in the air. */
export function accelRate(grounded: boolean, hasInput: boolean): number {
  if (grounded) return hasInput ? GROUND_ACCEL : GROUND_BRAKE
  return hasInput ? AIR_ACCEL : AIR_BRAKE
}

export type AnimState = 'idle' | 'walk' | 'run' | 'jump' | 'fall' | 'land' | 'glide'

/** Pick the animation from physics/input state. */
export function pickAnimState(s: {
  grounded: boolean
  vy: number
  speed: number
  gliding: boolean
  landTimer: number
}): AnimState {
  if (!s.grounded) {
    if (s.gliding) return 'glide'
    return s.vy > 1 ? 'jump' : 'fall'
  }
  const moving = s.speed > 0.5
  if (s.landTimer > 0 && s.speed < WALK_SPEED * 0.7) return 'land'
  if (!moving) return 'idle'
  return s.speed > (WALK_SPEED + RUN_SPEED) / 2 ? 'run' : 'walk'
}

/** Camera yaw that puts the camera behind a character facing `facing` (radians, atan2(x, z)). */
export function yawBehind(facing: number) {
  return facing + Math.PI
}

/** Shortest signed angle difference a → b. */
export function angleDiff(a: number, b: number) {
  const d = b - a
  return Math.atan2(Math.sin(d), Math.cos(d))
}

/** Stamina step: drains while running/gliding, regenerates otherwise. Result clamped to 0..1. */
export function stepStamina(value: number, dt: number, drain: number, regen: number) {
  return Math.min(1, Math.max(0, value + (drain > 0 ? -drain : regen) * dt))
}

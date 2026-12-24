import { describe, expect, it } from 'vitest'
import {
  angleDiff,
  applyJumpCut,
  approachVelocity,
  initialJumpTimers,
  pickAnimState,
  shouldGlide,
  stepJumpTimers,
  stepStamina,
  targetSpeed,
} from './movement'
import { COYOTE_TIME, JUMP_BUFFER, JUMP_CUT, RUN_SPEED, WALK_SPEED } from './tuning'

const idle = { grounded: true, vy: 0, speed: 0, gliding: false, landTimer: 0 }

describe('coyote time + jump buffer', () => {
  it('jumps immediately when grounded and pressed', () => {
    const r = stepJumpTimers(initialJumpTimers(), 1 / 60, { grounded: true, pressed: true })
    expect(r.jump).toBe(true)
  })

  it('still allows a jump shortly after leaving the ground (coyote)', () => {
    let t = stepJumpTimers(initialJumpTimers(), 1 / 60, { grounded: true, pressed: false }).timers
    t = stepJumpTimers(t, COYOTE_TIME * 0.5, { grounded: false, pressed: false }).timers
    expect(stepJumpTimers(t, 0.01, { grounded: false, pressed: true }).jump).toBe(true)
  })

  it('rejects a jump once coyote time has expired', () => {
    let t = stepJumpTimers(initialJumpTimers(), 1 / 60, { grounded: true, pressed: false }).timers
    t = stepJumpTimers(t, COYOTE_TIME + 0.05, { grounded: false, pressed: false }).timers
    expect(stepJumpTimers(t, 0.01, { grounded: false, pressed: true }).jump).toBe(false)
  })

  it('fires a buffered press when landing within the buffer window', () => {
    let t = stepJumpTimers(initialJumpTimers(), 0.01, { grounded: false, pressed: true }).timers
    expect(t.buffer).toBeCloseTo(JUMP_BUFFER - 0)
    t = stepJumpTimers(t, JUMP_BUFFER * 0.5, { grounded: false, pressed: false }).timers
    expect(stepJumpTimers(t, 0.01, { grounded: true, pressed: false }).jump).toBe(true)
  })

  it('drops a buffered press that is too old', () => {
    let t = stepJumpTimers(initialJumpTimers(), 0.01, { grounded: false, pressed: true }).timers
    t = stepJumpTimers(t, JUMP_BUFFER + 0.05, { grounded: false, pressed: false }).timers
    expect(stepJumpTimers(t, 0.01, { grounded: true, pressed: false }).jump).toBe(false)
  })

  it('does not double-jump: consuming resets both timers', () => {
    const first = stepJumpTimers(initialJumpTimers(), 0.01, { grounded: true, pressed: true })
    expect(first.timers).toEqual({ coyote: 0, buffer: 0 })
    expect(stepJumpTimers(first.timers, 0.01, { grounded: false, pressed: true }).jump).toBe(false)
  })
})

describe('variable jump height', () => {
  it('cuts upward speed when released early', () => {
    expect(applyJumpCut(10, false, true)).toBeCloseTo(10 * JUMP_CUT)
  })
  it('keeps speed while held, when falling, or when not jumping', () => {
    expect(applyJumpCut(10, true, true)).toBe(10)
    expect(applyJumpCut(-3, false, true)).toBe(-3)
    expect(applyJumpCut(10, false, false)).toBe(10)
  })
})

describe('glide', () => {
  const base = { grounded: false, vy: -2, jumpHeld: true, auto: false }
  it('glides when airborne, falling and holding jump', () => expect(shouldGlide(base)).toBe(true))
  it('not while rising, grounded or without holding jump', () => {
    expect(shouldGlide({ ...base, vy: 3 })).toBe(false)
    expect(shouldGlide({ ...base, grounded: true })).toBe(false)
    expect(shouldGlide({ ...base, jumpHeld: false })).toBe(false)
  })
  it('is disabled during an automatic menu jump', () => expect(shouldGlide({ ...base, auto: true })).toBe(false))
})

describe('movement speed', () => {
  it('walks with keys, runs with run flag, scales partial stick', () => {
    expect(targetSpeed(0, false)).toBe(0)
    expect(targetSpeed(1, false)).toBe(WALK_SPEED)
    expect(targetSpeed(1, true)).toBe(RUN_SPEED)
    expect(targetSpeed(0.5, false)).toBeLessThan(WALK_SPEED)
  })
  it('approaches the target at a bounded rate', () => {
    const v = approachVelocity(0, 0, 10, 0, 20, 0.1)
    expect(v).toEqual({ x: 2, z: 0 })
    expect(approachVelocity(9.9, 0, 10, 0, 20, 0.1)).toEqual({ x: 10, z: 0 })
  })
})

describe('animation state selection', () => {
  it('idle / walk / run by ground speed', () => {
    expect(pickAnimState(idle)).toBe('idle')
    expect(pickAnimState({ ...idle, speed: WALK_SPEED })).toBe('walk')
    expect(pickAnimState({ ...idle, speed: RUN_SPEED })).toBe('run')
  })
  it('jump while rising, fall while descending', () => {
    expect(pickAnimState({ ...idle, grounded: false, vy: 6 })).toBe('jump')
    expect(pickAnimState({ ...idle, grounded: false, vy: -4 })).toBe('fall')
  })
  it('glide when gliding in the air', () => {
    expect(pickAnimState({ ...idle, grounded: false, vy: -2, gliding: true })).toBe('glide')
  })
  it('land right after touching down, then returns to idle/run', () => {
    expect(pickAnimState({ ...idle, landTimer: 0.2 })).toBe('land')
    expect(pickAnimState({ ...idle, landTimer: 0 })).toBe('idle')
    expect(pickAnimState({ ...idle, landTimer: 0.2, speed: RUN_SPEED })).toBe('run')
  })
})

describe('helpers', () => {
  it('angleDiff takes the shortest way round', () => {
    expect(angleDiff(3, -3)).toBeCloseTo(2 * Math.PI - 6)
  })
  it('stamina drains and regenerates within 0..1', () => {
    expect(stepStamina(1, 1, 0.25, 0.5)).toBeCloseTo(0.75)
    expect(stepStamina(0.9, 1, 0, 0.5)).toBe(1)
    expect(stepStamina(0.1, 1, 0.5, 0.5)).toBe(0)
  })
})

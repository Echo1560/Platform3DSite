const down = new Set<string>()
let jumpQueued = false
let jumpHeld = false
const touch = { x: 0, z: 0 }

export function setTouchAxes(x: number, z: number) {
  touch.x = x
  touch.z = z
}

/** Touch jump button pressed (also starts holding, for glide / variable height). */
export function queueJump() {
  jumpQueued = true
  jumpHeld = true
}

export function releaseJump() {
  jumpHeld = false
}

export function isJumpHeld() {
  return jumpHeld
}

const MOVE_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
])
const RUN_KEYS = ['ShiftLeft', 'ShiftRight']

function isInteractive(t: EventTarget | null) {
  return t instanceof HTMLElement && !!t.closest('button, a, input, textarea, select, [role="menuitem"]')
}

export function installInput(onMove: () => void) {
  const clear = () => {
    down.clear()
    jumpHeld = false
  }
  const onDown = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (e.code === 'Space') {
      // Space on a focused button/link must activate it, not make the character jump.
      if (isInteractive(e.target)) return
      e.preventDefault()
      if (!e.repeat) jumpQueued = true
      jumpHeld = true
      return
    }
    if (RUN_KEYS.includes(e.code)) {
      down.add(e.code)
      return
    }
    if (MOVE_KEYS.has(e.code)) {
      if (e.code.startsWith('Arrow')) e.preventDefault()
      down.add(e.code)
      onMove()
    }
  }
  const onUp = (e: KeyboardEvent) => {
    down.delete(e.code)
    if (e.code === 'Space') jumpHeld = false
  }
  window.addEventListener('keydown', onDown)
  window.addEventListener('keyup', onUp)
  window.addEventListener('blur', clear)
  return () => {
    window.removeEventListener('keydown', onDown)
    window.removeEventListener('keyup', onUp)
    window.removeEventListener('blur', clear)
    clear()
  }
}

/**
 * Movement input in screen space: x right, z back(+)/forward(-). `mag` is 0..1 (stick deflection),
 * `run` is true with Shift or a fully deflected stick.
 */
export function readMove() {
  const kx = (down.has('KeyD') || down.has('ArrowRight') ? 1 : 0) - (down.has('KeyA') || down.has('ArrowLeft') ? 1 : 0)
  const kz = (down.has('KeyS') || down.has('ArrowDown') ? 1 : 0) - (down.has('KeyW') || down.has('ArrowUp') ? 1 : 0)
  if (kx || kz) {
    const len = Math.hypot(kx, kz)
    return { x: kx / len, z: kz / len, mag: 1, run: RUN_KEYS.some((k) => down.has(k)) }
  }
  const tl = Math.hypot(touch.x, touch.z)
  if (tl < 0.01) return { x: 0, z: 0, mag: 0, run: false }
  return { x: touch.x / tl, z: touch.z / tl, mag: Math.min(1, tl), run: tl > 0.92 }
}

export function consumeJump() {
  const j = jumpQueued
  jumpQueued = false
  return j
}

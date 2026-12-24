import {
  CAM_DIST,
  CAM_DIST_MAX,
  CAM_DIST_MIN,
  CAM_PITCH,
  CAM_PITCH_MAX,
  CAM_PITCH_MIN,
} from './tuning'

/** Orbit camera state (module-level so input handlers and the render loop share it). */
export const cam = { yaw: 0, pitch: CAM_PITCH, dist: CAM_DIST, idle: 0 }

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

export function orbitBy(dx: number, dy: number) {
  cam.yaw -= dx * 0.006
  cam.pitch = clamp(cam.pitch + dy * 0.005, CAM_PITCH_MIN, CAM_PITCH_MAX)
  cam.idle = 0
}

export function zoomBy(delta: number) {
  cam.dist = clamp(cam.dist + delta * 0.012, CAM_DIST_MIN, CAM_DIST_MAX)
  cam.idle = 0
}

/**
 * Drag to orbit (no pointer lock, so UI clicks keep working). Mouse: any drag on the canvas;
 * touch: only the right half of the screen (the left half is the joystick area). Wheel zooms.
 */
export function installCameraInput(el: HTMLElement) {
  let id: number | null = null
  let lx = 0
  let ly = 0
  const onDown = (e: PointerEvent) => {
    if (id !== null) return
    if (e.pointerType === 'touch' && e.clientX < window.innerWidth / 2) return
    id = e.pointerId
    lx = e.clientX
    ly = e.clientY
    el.setPointerCapture(e.pointerId)
  }
  const onMove = (e: PointerEvent) => {
    if (e.pointerId !== id) return
    orbitBy(e.clientX - lx, e.clientY - ly)
    lx = e.clientX
    ly = e.clientY
  }
  const onEnd = (e: PointerEvent) => {
    if (e.pointerId === id) id = null
  }
  const onWheel = (e: WheelEvent) => {
    e.preventDefault()
    zoomBy(e.deltaY)
  }
  el.style.touchAction = 'none'
  el.addEventListener('pointerdown', onDown)
  el.addEventListener('pointermove', onMove)
  el.addEventListener('pointerup', onEnd)
  el.addEventListener('pointercancel', onEnd)
  el.addEventListener('wheel', onWheel, { passive: false })
  return () => {
    el.removeEventListener('pointerdown', onDown)
    el.removeEventListener('pointermove', onMove)
    el.removeEventListener('pointerup', onEnd)
    el.removeEventListener('pointercancel', onEnd)
    el.removeEventListener('wheel', onWheel)
  }
}

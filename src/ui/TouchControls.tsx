import { useRef } from 'react'
import { queueJump, releaseJump, setTouchAxes } from '../game/input'

const RADIUS = 48

export function TouchControls() {
  const base = useRef<HTMLDivElement>(null)
  const knob = useRef<HTMLDivElement>(null)
  const pointer = useRef<number | null>(null)

  const update = (e: React.PointerEvent) => {
    const r = base.current!.getBoundingClientRect()
    let dx = e.clientX - (r.left + r.width / 2)
    let dy = e.clientY - (r.top + r.height / 2)
    const len = Math.hypot(dx, dy)
    if (len > RADIUS) {
      dx = (dx / len) * RADIUS
      dy = (dy / len) * RADIUS
    }
    knob.current!.style.transform = `translate(${dx}px, ${dy}px)`
    const dead = len < 8
    setTouchAxes(dead ? 0 : dx / RADIUS, dead ? 0 : dy / RADIUS)
  }
  const release = () => {
    pointer.current = null
    knob.current!.style.transform = ''
    setTouchAxes(0, 0)
  }

  return (
    <div className="touch" aria-hidden="true">
      <div
        ref={base}
        className="joystick"
        onPointerDown={(e) => {
          pointer.current = e.pointerId
          e.currentTarget.setPointerCapture(e.pointerId)
          update(e)
        }}
        onPointerMove={(e) => pointer.current === e.pointerId && update(e)}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <div ref={knob} className="knob" />
      </div>
      <button
        type="button"
        tabIndex={-1}
        className="jump"
        onPointerDown={(e) => {
          e.preventDefault()
          e.currentTarget.setPointerCapture(e.pointerId)
          queueJump()
        }}
        onPointerUp={releaseJump}
        onPointerCancel={releaseJump}
      >
        Saltar / planear
      </button>
    </div>
  )
}

import { lazy, Suspense, useState } from 'react'
import { Nav } from './ui/Nav'
import { Panel } from './ui/Panel'
import { Fallback2D } from './ui/Fallback2D'
import { TouchControls } from './ui/TouchControls'
import { StaminaRing } from './ui/StaminaRing'
import { STAMINA_ENABLED } from './game/tuning'

const Scene = lazy(() => import('./game/Scene'))

function hasWebGL() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const isTouch = () => window.matchMedia('(pointer: coarse)').matches

export default function App() {
  const [webgl] = useState(hasWebGL)
  const [force3D, setForce3D] = useState(false)

  if (!webgl) return <Fallback2D />
  if (reducedMotion() && !force3D) return <Fallback2D onTry3D={() => setForce3D(true)} />

  return (
    <>
      <Suspense fallback={<div className="loading" role="status">Cargando escena…</div>}>
        <Scene />
        <Nav />
        <Panel />
        {STAMINA_ENABLED && <StaminaRing />}
        {isTouch() ? <TouchControls /> : <p className="hint">WASD mover · Shift correr · Espacio saltar (mantén: planear) · Arrastra: cámara</p>}
      </Suspense>
    </>
  )
}

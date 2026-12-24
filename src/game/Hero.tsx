import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { useAnimations, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import type { AnimState } from './movement'
import { ANIM_FADE } from './tuning'
import { toonGradient } from './toon'

const URL = `${import.meta.env.BASE_URL}models/hero.glb`
const ONE_SHOT = new Set<AnimState>(['jump', 'land'])
/** Bones raised to a "wings out" pose while gliding (rest pose of the rig is a T-pose). */
const GLIDE_BONES = ['upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r']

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

/**
 * Rigged CC0 adventurer (Quaternius, see public/models/LICENSES.md). Animation clips are cross-faded
 * from `state`. There is no glide clip in the pack, so glide reuses the slowed `fall` loop and blends
 * the arms toward the rig's T-pose, plus a small procedural paraglider.
 */
export function Hero({ state }: { state: RefObject<AnimState> }) {
  const group = useRef<THREE.Group>(null)
  const glider = useRef<THREE.Group>(null)
  const { scene, animations } = useGLTF(URL)
  const { actions } = useAnimations(animations, group)
  const current = useRef<AnimState | null>(null)
  const glide = useRef(0)

  const arms = useMemo(() => {
    const out: { bone: THREE.Object3D; rest: THREE.Quaternion }[] = []
    scene.traverse((o) => {
      if (GLIDE_BONES.includes(o.name)) out.push({ bone: o, rest: o.quaternion.clone() })
    })
    return out
  }, [scene])

  useEffect(() => {
    scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true
      o.frustumCulled = false
    })
  }, [scene])

  useFrame((_, dt) => {
    const next = state.current ?? 'idle'
    if (next !== current.current) {
      const to = actions[clipFor(next)]
      const from = current.current ? actions[clipFor(current.current)] : null
      crossFade(to, from, next)
      current.current = next
    }
    // Runs after the mixer update (registered later), so overriding bone rotations here sticks.
    glide.current += ((next === 'glide' ? 1 : 0) - glide.current) * (1 - Math.exp(-12 * Math.min(dt, 0.05)))
    const g = glide.current
    if (g > 0.01) for (const a of arms) a.bone.quaternion.slerp(a.rest, g)
    if (glider.current) {
      glider.current.visible = g > 0.02
      glider.current.scale.setScalar(Math.max(0.001, g))
    }
  })

  return (
    <group ref={group} position={[0, -0.85, 0]} scale={0.93}>
      <primitive object={scene} />
      <group ref={glider} position={[0, 2.35, -0.05]}>
        <mesh castShadow scale={[1.7, 0.14, 1.2]}>
          <sphereGeometry args={[0.6, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshToonMaterial color="#f2c14e" side={THREE.DoubleSide} gradientMap={toonGradient()} />
        </mesh>
        <mesh position={[0, 0.02, 0]} scale={[1.72, 0.04, 1.22]}>
          <sphereGeometry args={[0.6, 16, 4, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
          <meshToonMaterial color="#d9534f" gradientMap={toonGradient()} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.32, -0.28, 0]} rotation={[0, 0, -s * 0.5]}>
            <cylinderGeometry args={[0.012, 0.012, 0.6, 4]} />
            <meshBasicMaterial color="#4a3b2a" />
          </mesh>
        ))}
      </group>
    </group>
  )
}

useGLTF.preload(URL)

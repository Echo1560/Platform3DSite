import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { drainLandings } from './landings'

const COUNT = 48
const LIFE = 0.6

interface Particle {
  pos: THREE.Vector3
  vel: THREE.Vector3
  age: number
}

/** Small dust burst when the character lands. One instanced mesh, no per-frame allocations. */
export function Particles() {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const pool = useRef<Particle[] | null>(null)
  if (pool.current == null)
    pool.current = Array.from({ length: COUNT }, () => ({
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      age: LIFE,
    }))
  const next = useRef(0)

  useFrame((_, rawDelta) => {
    const m = mesh.current
    const data = pool.current
    if (!m || !data) return
    const dt = Math.min(rawDelta, 0.05)
    for (const [x, y, z] of drainLandings()) {
      for (let i = 0; i < 10; i++) {
        const d = data[next.current++ % COUNT]
        const a = Math.random() * Math.PI * 2
        d.pos.set(x, y + 0.1, z)
        d.vel.set(Math.cos(a) * 2.5, 1 + Math.random() * 1.5, Math.sin(a) * 2.5)
        d.age = 0
      }
    }
    for (let i = 0; i < COUNT; i++) {
      const d = data[i]
      d.age += dt
      const k = Math.max(0, 1 - d.age / LIFE)
      d.pos.addScaledVector(d.vel, dt)
      d.vel.y -= 6 * dt
      dummy.position.copy(d.pos)
      dummy.scale.setScalar(0.18 * k)
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)
    }
    m.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, COUNT]} frustumCulled={false}>
      <icosahedronGeometry args={[1, 0]} />
      <meshBasicMaterial color="#ffffff" transparent opacity={0.8} />
    </instancedMesh>
  )
}

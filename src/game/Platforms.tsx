import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { Text } from '@react-three/drei'
import { sections } from '../content/sections'
import { Grass } from './Grass'
import type { QualitySettings } from './quality'
import { toonGradient } from './toon'
import { useGame } from './store'

const THICKNESS = 1
const GRASS_CAP = 0.35

/** Floating islands: grass cap + low-poly rock underside. The collider stays a cuboid matching `size`. */
export function Platforms({ quality }: { quality: QualitySettings }) {
  const activeId = useGame((s) => s.activeId)
  const gradientMap = toonGradient()
  return (
    <>
      {sections.map((s, i) => {
        const [w, d] = s.size
        const [x, y, z] = s.position
        const active = s.id === activeId
        const rockR = Math.min(w, d) * 0.5
        return (
          <RigidBody key={s.id} type="fixed" colliders={false} friction={0} position={[x, y - THICKNESS / 2, z]}>
            <CuboidCollider args={[w / 2, THICKNESS / 2, d / 2]} friction={0} />
            {/* rock body */}
            <mesh receiveShadow castShadow position={[0, -GRASS_CAP / 2, 0]}>
              <boxGeometry args={[w, THICKNESS - GRASS_CAP, d]} />
              <meshToonMaterial color="#8b7a6b" gradientMap={gradientMap} />
            </mesh>
            {/* grass cap, tinted by the section colour when active */}
            <mesh receiveShadow position={[0, THICKNESS / 2 - GRASS_CAP / 2, 0]}>
              <boxGeometry args={[w + 0.1, GRASS_CAP, d + 0.1]} />
              <meshToonMaterial color="#6fbf4a" emissive={s.color} emissiveIntensity={active ? 0.35 : 0.06} gradientMap={gradientMap} />
            </mesh>
            {/* rock underside */}
            <mesh castShadow position={[0, -THICKNESS / 2 - 1.8, 0]} rotation={[Math.PI, i, 0]}>
              <coneGeometry args={[rockR * 1.15, 3.6, 6]} />
              <meshToonMaterial color="#7a6a8a" gradientMap={gradientMap} />
            </mesh>
            <mesh castShadow position={[w * 0.18, -THICKNESS / 2 - 3.2, -d * 0.12]} rotation={[Math.PI, i * 2, 0]}>
              <coneGeometry args={[rockR * 0.45, 2.2, 5]} />
              <meshToonMaterial color="#6a5b78" gradientMap={gradientMap} />
            </mesh>
            <group position={[0, THICKNESS / 2, 0]}>
              <Grass w={w} d={d} density={quality.grassDensity} seed={i + 1} />
            </group>
            <Text
              position={[0, THICKNESS / 2 + 0.03, d / 2 - 1]}
              rotation={[-Math.PI / 2, 0, 0]}
              fontSize={0.9}
              color="#ffffff"
              outlineWidth={0.07}
              outlineColor="#243b2f"
              anchorX="center"
              anchorY="middle"
            >
              {s.label}
            </Text>
          </RigidBody>
        )
      })}
    </>
  )
}

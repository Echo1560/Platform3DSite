import { useMemo } from 'react'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { sections, type Section } from '../content/sections'
import { Grass, type Exclusion } from './Grass'
import { capGeometry, islandShape, rockGeometry } from './islandGeometry'
import { Banner, Bush, Flowers, Ruins, Tree, Waterfall } from './Props'
import type { QualitySettings } from './quality'
import { toonMaterial } from './toon'
import { useGame } from './store'

const THICKNESS = 1
const capMat = toonMaterial({ vertexColors: true, rim: 0.15 })
const rockMat = toonMaterial({ vertexColors: true, rim: 0.3, rimColor: '#ffe9c9' })

/**
 * Layout of the props on an island (local coords, origin = top centre). Everything is derived from the
 * section's size and its neighbour, so new sections in sections.json get dressed automatically and the
 * jump line towards the next island stays clear.
 */
function layout(s: Section, i: number) {
  const [w, d] = s.size
  const next = sections[i + 1] ?? sections[i - 1]
  const side = next && next.position[0] < s.position[0] ? -1 : 1
  const tree: [number, number, number] = [-side * (w / 2 - 1.0), 0, -0.3]
  const ruins: [number, number, number] = [side * (w / 2 - 1.2), 0, d / 2 - 1.5]
  const banner: [number, number, number] = [-side * Math.max(0, w / 2 - 2.9), 0, d / 2 - 0.8]
  const bushes: [number, number, number][] = [
    [tree[0] + side * 0.4, 0, tree[2] + 1.6],
    [side * (w / 2 - 0.8), 0, -(d / 2 - 1.0)],
  ]
  const exclude: Exclusion[] = [
    { x: tree[0], z: tree[2], r: 0.45 },
    { x: ruins[0] - 0.75, z: ruins[2], r: 0.6 },
    { x: ruins[0] + 0.75, z: ruins[2], r: 0.6 },
  ]
  return { side, tree, ruins, banner, bushes, exclude }
}

function Island({ s, i, quality, active }: { s: Section; i: number; quality: QualitySettings; active: boolean }) {
  const [w, d] = s.size
  const [x, y, z] = s.position
  const geo = useMemo(() => {
    const shape = islandShape(w, d, i + 1)
    const depth = 5 + Math.min(w, d) * 0.45
    return {
      shape,
      depth,
      cap: capGeometry(shape, x, z),
      rock: rockGeometry(shape, depth, i + 1),
      lay: layout(s, i),
    }
  }, [s, i, w, d, x, z])
  const { lay, shape } = geo
  const fallX = -lay.side * (shape.radius(lay.side > 0 ? Math.PI : 0) - 0.15)
  return (
    <RigidBody type="fixed" colliders={false} friction={0} position={[x, y - THICKNESS / 2, z]}>
      <CuboidCollider args={[w / 2, THICKNESS / 2, d / 2]} friction={0} />
      {/* tree trunk + standing pillars are solid */}
      <CylinderCollider args={[1.6, 0.3]} position={[lay.tree[0], THICKNESS / 2 + 1.6, lay.tree[2]]} />
      <CylinderCollider args={[1.4, 0.36]} position={[lay.ruins[0] - 0.7 * lay.side, THICKNESS / 2 + 1.4, lay.ruins[2]]} />
      <group position={[0, THICKNESS / 2, 0]}>
        <mesh geometry={geo.cap} material={capMat} receiveShadow />
        <mesh geometry={geo.rock} material={rockMat} castShadow receiveShadow />
        <Grass shape={shape} ox={x} oz={z} perM2={quality.grassDensity} seed={i + 1} exclude={lay.exclude} />
        <Flowers shape={shape} count={quality.flowers} seed={i + 1} accent={s.color} />
        <Tree position={lay.tree} seed={i + 3} scale={0.95 + (i % 3) * 0.08} />
        {lay.bushes.map((p, k) => (
          <Bush key={k} position={p} seed={i * 5 + k} scale={0.85 + k * 0.2} />
        ))}
        <Ruins position={lay.ruins} rotation={lay.side > 0 ? 0 : Math.PI} />
        <Banner position={lay.banner} rotation={lay.side * 0.25} label={s.label} color={s.color} active={active} />
        {i % 2 === 1 && <Waterfall position={[fallX, -0.5, 0]} rotation={lay.side > 0 ? -Math.PI / 2 : Math.PI / 2} height={22 + geo.depth} />}
      </group>
    </RigidBody>
  )
}

/** Floating islands, one per section (data-driven). The walkable collider stays a cuboid matching `size`. */
export function Platforms({ quality }: { quality: QualitySettings }) {
  const activeId = useGame((s) => s.activeId)
  return (
    <>
      {sections.map((s, i) => (
        <Island key={s.id} s={s} i={i} quality={quality} active={s.id === activeId} />
      ))}
    </>
  )
}

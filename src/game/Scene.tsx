import { useMemo, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { PerformanceMonitor } from '@react-three/drei'
import { Physics } from '@react-three/rapier'
import * as THREE from 'three'
import { sections } from '../content/sections'
import { Platforms } from './Platforms'
import { GRAVITY, Player } from './Player'
import { Particles } from './Particles'
import { PostFX } from './PostFX'
import { Sky } from './Sky'
import { Vista } from './Vista'
import { detectDevice, initialLevel, levelForFps, QUALITY, type QualityLevel } from './quality'
import { HORIZON, SUN_COLOR, SUN_DIR, world } from './toon'

/** Advances the shared shader clock (grass, banners, clouds, water, waterfalls). */
function WorldClock() {
  useFrame((_, dt) => {
    world.time.value += Math.min(dt, 0.05)
  })
  return null
}

/** Warm key light from the sun direction; its shadow frustum covers every island (data-driven). */
function SunLight({ shadows, mapSize }: { shadows: boolean; mapSize: number }) {
  const { center, half, light } = useMemo(() => {
    const xs = sections.flatMap((s) => [s.position[0] - s.size[0], s.position[0] + s.size[0]])
    const zs = sections.flatMap((s) => [s.position[2] - s.size[1], s.position[2] + s.size[1]])
    const c = new THREE.Vector3((Math.min(...xs) + Math.max(...xs)) / 2, 0, (Math.min(...zs) + Math.max(...zs)) / 2)
    const h = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) / 2 + 8
    return { center: c, half: h, light: c.clone().addScaledVector(SUN_DIR, 80) }
  }, [])
  const target = useMemo(() => {
    const o = new THREE.Object3D()
    o.position.copy(center)
    return o
  }, [center])
  return (
    <>
      <primitive object={target} />
      <directionalLight
        position={light}
        target={target}
        color={SUN_COLOR}
        intensity={2.7}
        castShadow={shadows}
        shadow-mapSize={[mapSize, mapSize]}
        shadow-camera-left={-half}
        shadow-camera-right={half}
        shadow-camera-top={half}
        shadow-camera-bottom={-half}
        shadow-camera-near={10}
        shadow-camera-far={200}
        shadow-bias={-0.0006}
        shadow-normalBias={0.04}
      />
    </>
  )
}

export default function Scene() {
  const [level, setLevel] = useState<QualityLevel>(() => {
    // `?quality=low|medium|high` forces a starting level (handy to compare tiers).
    const forced = new URLSearchParams(window.location.search).get('quality')
    return forced && forced in QUALITY ? (forced as QualityLevel) : initialLevel(detectDevice())
  })
  const q = QUALITY[level]
  return (
    <Canvas
      shadows={q.shadows}
      dpr={q.dpr}
      gl={{ powerPreference: 'high-performance', antialias: !q.post }}
      camera={{ fov: 55, near: 0.3, far: 3000, position: [0, 8, 13] }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.NeutralToneMapping
        gl.toneMappingExposure = 1.02
      }}
      aria-label="Escena 3D interactiva"
    >
      <PerformanceMonitor onDecline={({ fps }) => setLevel((l) => levelForFps(l, fps, 45))} flipflops={2} />
      <WorldClock />
      <fog attach="fog" args={[HORIZON, 25, 520]} />
      <hemisphereLight args={['#b9d4ff', '#8c9a6a', 1.25]} />
      <SunLight shadows={q.shadows} mapSize={q.shadowMapSize} />
      <Sky clouds={q.clouds} />
      <Vista terrainSegments={q.terrainSegments} forest={q.forest} />
      <Physics gravity={[0, GRAVITY, 0]}>
        <Platforms quality={q} />
        <Player />
        <Particles />
      </Physics>
      {q.post && <PostFX samples={q.msaa} bloom={q.bloom} />}
    </Canvas>
  )
}

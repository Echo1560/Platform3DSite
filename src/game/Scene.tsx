import { useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { PerformanceMonitor } from '@react-three/drei'
import { Physics } from '@react-three/rapier'
import { Platforms } from './Platforms'
import { GRAVITY, Player } from './Player'
import { Particles } from './Particles'
import { Sky } from './Sky'
import { detectDevice, initialLevel, levelForFps, QUALITY } from './quality'
import { HORIZON } from './toon'

export default function Scene() {
  const [level, setLevel] = useState(() => initialLevel(detectDevice()))
  const q = QUALITY[level]
  return (
    <Canvas
      shadows={q.shadows}
      dpr={q.dpr}
      gl={{ powerPreference: 'high-performance' }}
      camera={{ fov: 55, position: [0, 8, 13] }}
      aria-label="Escena 3D interactiva"
    >
      <PerformanceMonitor onDecline={({ fps }) => setLevel((l) => levelForFps(l, fps, 45))} flipflops={2} />
      <Sky clouds={q.clouds} />
      <fogExp2 attach="fog" args={[HORIZON, 0.011]} />
      <hemisphereLight args={['#bfe0ff', '#7d9a5a', 1.1]} />
      <directionalLight
        position={[18, 28, 12]}
        color="#ffe2b5"
        intensity={2}
        castShadow={q.shadows}
        shadow-mapSize={[q.shadowMapSize, q.shadowMapSize]}
        shadow-camera-left={-40}
        shadow-camera-right={40}
        shadow-camera-top={40}
        shadow-camera-bottom={-40}
        shadow-camera-far={120}
        shadow-bias={-0.0004}
      />
      <Physics gravity={[0, GRAVITY, 0]}>
        <Platforms quality={q} />
        <Player />
        <Particles />
      </Physics>
    </Canvas>
  )
}

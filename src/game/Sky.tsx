import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { toonGradient, HORIZON, ZENITH } from './toon'

const vert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`
const frag = /* glsl */ `
uniform vec3 horizon;
uniform vec3 zenith;
varying vec3 vDir;
void main() {
  float h = clamp(vDir.y, 0.0, 1.0);
  gl_FragColor = vec4(mix(horizon, zenith, pow(h, 0.55)), 1.0);
}`

const CLOUD_SPOTS: [number, number, number, number][] = [
  [-70, 38, -40, 1.1], [60, 46, -90, 1.4], [-40, 52, -150, 1.2], [80, 40, -20, 0.9], [10, 60, -200, 1.6],
  [-90, 44, -110, 1.3], [35, 34, 40, 1], [-30, 48, 30, 0.8], [100, 55, -160, 1.5], [-110, 50, -60, 1.2],
]

function Cloud({ position, scale }: { position: [number, number, number]; scale: number }) {
  const ref = useRef<THREE.Group>(null)
  const drift = useMemo(() => 0.4 + (Math.abs(position[0]) % 5) * 0.12, [position])
  useFrame((_, dt) => {
    const g = ref.current
    if (!g) return
    g.position.x += drift * Math.min(dt, 0.05)
    if (g.position.x > 140) g.position.x = -140
  })
  return (
    <group ref={ref} position={position} scale={scale}>
      {[[0, 0, 0, 5], [4.5, -0.8, 0.5, 3.6], [-4.2, -0.6, -0.4, 3.9], [1, 1.6, 0, 3.2]].map(([x, y, z, r], i) => (
        <mesh key={i} position={[x, y, z]} scale={[1, 0.6, 0.8]}>
          <icosahedronGeometry args={[r, 1]} />
          <meshToonMaterial color="#ffffff" gradientMap={toonGradient()} fog={false} />
        </mesh>
      ))}
    </group>
  )
}

/** Gradient sky dome (warm horizon → blue zenith) that follows the camera, plus low-poly clouds. */
export function Sky({ clouds }: { clouds: number }) {
  const dome = useRef<THREE.Mesh>(null)
  const uniforms = useMemo(() => ({ horizon: { value: new THREE.Color(HORIZON) }, zenith: { value: new THREE.Color(ZENITH) } }), [])
  useFrame(({ camera }) => dome.current?.position.copy(camera.position))
  return (
    <>
      <mesh ref={dome} renderOrder={-1} frustumCulled={false}>
        <sphereGeometry args={[450, 24, 12]} />
        <shaderMaterial vertexShader={vert} fragmentShader={frag} uniforms={uniforms} side={THREE.BackSide} depthWrite={false} fog={false} />
      </mesh>
      {CLOUD_SPOTS.slice(0, clouds).map(([x, y, z, s], i) => (
        <Cloud key={i} position={[x, y, z]} scale={s * 2.2} />
      ))}
    </>
  )
}

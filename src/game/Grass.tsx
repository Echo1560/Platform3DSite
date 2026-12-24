import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

const vert = /* glsl */ `
uniform float time;
varying float vTip;
#include <fog_pars_vertex>
void main() {
  vTip = position.y;
  vec4 world = instanceMatrix * vec4(position, 1.0);
  vec4 origin = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float sway = sin(time * 1.8 + origin.x * 0.7 + origin.z * 0.55) * 0.18 + sin(time * 3.1 + origin.z * 1.3) * 0.05;
  world.x += sway * position.y;
  world.z += sway * 0.5 * position.y;
  vec4 mvPosition = viewMatrix * modelMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`
const frag = /* glsl */ `
uniform vec3 base;
uniform vec3 tip;
varying float vTip;
#include <fog_pars_fragment>
void main() {
  gl_FragColor = vec4(mix(base, tip, clamp(vTip, 0.0, 1.0)), 1.0);
  #include <fog_fragment>
}`

/** Wind-swayed instanced grass covering an island top of `w`×`d` m (local origin at the top face centre). */
export function Grass({ w, d, density, seed }: { w: number; d: number; density: number; seed: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const mat = useRef<THREE.ShaderMaterial>(null)
  const count = Math.max(0, Math.round((w * d * density) / 100))
  const uniforms = useMemo(
    () => THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 }, base: { value: new THREE.Color('#3f8f3a') }, tip: { value: new THREE.Color('#b6e36a') } }]),
    [],
  )

  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    let s = Math.floor(seed * 9973) + 1
    const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    for (let i = 0; i < count; i++) {
      const x = (rnd() - 0.5) * (w - 0.6)
      const z = (rnd() - 0.5) * (d - 0.6)
      e.set(0, rnd() * Math.PI * 2, 0)
      q.setFromEuler(e)
      const h = 0.6 + rnd() * 0.7
      m.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(1, h, 1))
      mesh.setMatrixAt(i, m)
    }
    mesh.instanceMatrix.needsUpdate = true
  }, [count, w, d, seed])

  useFrame(({ clock }) => {
    if (mat.current) mat.current.uniforms.time.value = clock.elapsedTime
  })

  if (count === 0) return null
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      <coneGeometry args={[0.07, 1, 3, 1, true]} onUpdate={(g) => g.translate(0, 0.5, 0)} />
      <shaderMaterial ref={mat} vertexShader={vert} fragmentShader={frag} uniforms={uniforms} side={THREE.DoubleSide} fog />
    </instancedMesh>
  )
}

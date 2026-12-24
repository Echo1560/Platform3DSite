import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'

/**
 * Final grade, applied in display space after tone mapping: warm split-toning (cool shadows, warm
 * highlights), a gentle S-curve, a touch of saturation and a light vignette.
 */
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uVignette: { value: 0.28 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, 1.1);
      c += mix(vec3(-0.012, 0.0, 0.03), vec3(0.03, 0.012, -0.02), smoothstep(0.2, 0.8, l));
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);
      vec2 d = vUv - 0.5;
      c *= 1.0 - uVignette * smoothstep(0.35, 0.85, length(d * vec2(1.1, 1.0)) * 1.25);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
}

/** Bloom + grade pipeline (three's own EffectComposer, no extra dependency). Takes over rendering. */
export function PostFX({ samples, bloom }: { samples: number; bloom: number }) {
  const { gl, scene, camera, size } = useThree()
  const dpr = useThree((s) => s.viewport.dpr)
  const composer = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples })
    const c = new EffectComposer(gl, target)
    c.addPass(new RenderPass(scene, camera))
    const b = new UnrealBloomPass(new THREE.Vector2(256, 256), bloom, 0.5, 0.95)
    c.addPass(b)
    c.addPass(new OutputPass())
    c.addPass(new ShaderPass(GradeShader))
    return c
  }, [gl, scene, camera, samples, bloom])

  useEffect(() => {
    composer.setPixelRatio(dpr)
    composer.setSize(size.width, size.height)
  }, [composer, dpr, size])

  useEffect(() => () => composer.dispose(), [composer])

  // Priority 1: R3F stops its own render and we draw through the composer instead.
  useFrame((_, dt) => composer.render(dt), 1)
  return null
}

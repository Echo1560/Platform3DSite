/** Small deterministic noise helpers used to generate geometry in code (no textures). */

/** Seeded PRNG (Park–Miller). Returns a function giving floats in [0, 1). */
export function rng(seed: number) {
  let s = (Math.floor(Math.abs(seed) * 9973) % 2147483646) + 1
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
}

function hash2(x: number, y: number) {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123
  return h - Math.floor(h)
}

function hash3(x: number, y: number, z: number) {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123
  return h - Math.floor(h)
}

const fade = (t: number) => t * t * (3 - 2 * t)

/** 2D value noise in [0, 1]. */
export function noise2(x: number, y: number) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = fade(x - ix)
  const fy = fade(y - iy)
  const a = hash2(ix, iy)
  const b = hash2(ix + 1, iy)
  const c = hash2(ix, iy + 1)
  const d = hash2(ix + 1, iy + 1)
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
}

/** 3D value noise in [0, 1]. */
export function noise3(x: number, y: number, z: number) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const iz = Math.floor(z)
  const fx = fade(x - ix)
  const fy = fade(y - iy)
  const fz = fade(z - iz)
  const l = (dx: number, dy: number, dz: number) => hash3(ix + dx, iy + dy, iz + dz)
  const x00 = l(0, 0, 0) + (l(1, 0, 0) - l(0, 0, 0)) * fx
  const x10 = l(0, 1, 0) + (l(1, 1, 0) - l(0, 1, 0)) * fx
  const x01 = l(0, 0, 1) + (l(1, 0, 1) - l(0, 0, 1)) * fx
  const x11 = l(0, 1, 1) + (l(1, 1, 1) - l(0, 1, 1)) * fx
  const y0 = x00 + (x10 - x00) * fy
  const y1 = x01 + (x11 - x01) * fy
  return y0 + (y1 - y0) * fz
}

/** Fractal 2D noise in roughly [0, 1]. */
export function fbm2(x: number, y: number, octaves = 4) {
  let sum = 0
  let amp = 0.5
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    sum += noise2(x, y) * amp
    norm += amp
    x = x * 2.03 + 17.1
    y = y * 2.03 - 9.4
    amp *= 0.5
  }
  return sum / norm
}

/** GLSL counterpart of the value noise / fbm above (used by sky, water and waterfall shaders). */
export const GLSL_NOISE = /* glsl */ `
float hash12(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float vnoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i), b = hash12(i + vec2(1.0, 0.0)), c = hash12(i + vec2(0.0, 1.0)), d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += vnoise(p) * a; p = p * 2.03 + vec2(17.1, -9.4); a *= 0.5; }
  return s / 0.96875;
}
`

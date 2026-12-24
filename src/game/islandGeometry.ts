import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { fbm2, noise2, noise3 } from './noise'

/**
 * Procedural floating island: an organic grass cap (flat walkable top with a rounded lip) over a
 * faceted rock body with painted strata, moss and a cool, darker base. Everything is generated in code.
 */

export interface IslandShape {
  /** Outline radius (m) of the grass cap at polar angle `a` (0 = +x, π/2 = +z). */
  radius: (a: number) => number
}

const GRASS = [new THREE.Color('#6fa446'), new THREE.Color('#93b851'), new THREE.Color('#b9bd62'), new THREE.Color('#548f42')]
const ROCK = [new THREE.Color('#a89582'), new THREE.Color('#c9b79c'), new THREE.Color('#8f7b6d'), new THREE.Color('#b8a48c')]
const DIRT = new THREE.Color('#6e5038')
const MOSS = new THREE.Color('#6f9a45')
const BASE = new THREE.Color('#6d6a86')

/** Superellipse outline that always covers the w×d collider, wobbled with periodic noise. */
export function islandShape(w: number, d: number, seed: number, margin = 0.75): IslandShape {
  const a = w / 2 + margin
  const b = d / 2 + margin
  const n = 5
  return {
    radius: (ang) => {
      const c = Math.abs(Math.cos(ang)) / a
      const s = Math.abs(Math.sin(ang)) / b
      const r = Math.pow(Math.pow(c, n) + Math.pow(s, n), -1 / n)
      const wob = noise2(Math.cos(ang) * 1.6 + seed * 3.1, Math.sin(ang) * 1.6 - seed)
      return r * (1 + 0.09 * wob)
    },
  }
}

/** Grass colour of the island top at a world position (shared by the cap vertices and the grass blades). */
export function groundColor(x: number, z: number, out = new THREE.Color()) {
  const n = fbm2(x * 0.18 + 31, z * 0.18 - 7, 3)
  const m = noise2(x * 0.9, z * 0.9)
  if (n < 0.45) out.copy(GRASS[3]).lerp(GRASS[0], n / 0.45)
  else if (n < 0.62) out.copy(GRASS[0]).lerp(GRASS[1], (n - 0.45) / 0.17)
  else out.copy(GRASS[1]).lerp(GRASS[2], Math.min(1, (n - 0.62) / 0.2))
  return out.multiplyScalar(0.94 + m * 0.12)
}

/** Grass cap: concentric rings with a flat top (y = 0) and a rounded lip. `ox/oz` = world offset for colours. */
export function capGeometry(shape: IslandShape, ox: number, oz: number, segments = 72) {
  const rings: [number, number][] = [] // [radius fraction, y]
  for (let k = 1; k <= 8; k++) rings.push([(k / 8) * 0.93, 0])
  rings.push([0.985, -0.05], [1.0, -0.2], [0.985, -0.42])
  const pos: number[] = [0, 0, 0]
  const col: number[] = []
  const c = new THREE.Color()
  groundColor(ox, oz, c)
  col.push(c.r, c.g, c.b)
  rings.forEach(([t, y], k) => {
    for (let i = 0; i < segments; i++) {
      const ang = (i / segments) * Math.PI * 2
      const r = shape.radius(ang) * t
      const x = Math.cos(ang) * r
      const z = Math.sin(ang) * r
      pos.push(x, y, z)
      groundColor(ox + x, oz + z, c)
      if (k === rings.length - 2) c.multiplyScalar(0.82)
      if (k === rings.length - 1) c.copy(DIRT)
      col.push(c.r, c.g, c.b)
    }
  })
  const idx: number[] = []
  for (let i = 0; i < segments; i++) idx.push(0, 1 + ((i + 1) % segments), 1 + i)
  for (let k = 0; k < rings.length - 1; k++) {
    const a0 = 1 + k * segments
    const b0 = 1 + (k + 1) * segments
    for (let i = 0; i < segments; i++) {
      const i1 = (i + 1) % segments
      idx.push(a0 + i, a0 + i1, b0 + i, a0 + i1, b0 + i1, b0 + i)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Faceted rock body hanging under the cap (non-indexed → flat facets), with per-face painted colours. */
export function rockGeometry(shape: IslandShape, depth: number, seed: number, segments = 26, rows = 9) {
  const grid: THREE.Vector3[][] = []
  for (let j = 0; j <= rows; j++) {
    const f = j / rows
    const y = -0.32 - f * depth
    const profile = Math.pow(1 - f, 0.85) * (1 + 0.1 * Math.sin(f * 7 + seed)) + 0.02
    const row: THREE.Vector3[] = []
    for (let i = 0; i < segments; i++) {
      const ang = (i / segments) * Math.PI * 2 + (j % 2) * (Math.PI / segments) * 0.6
      const jag = j === 0 ? 0.97 : 0.8 + 0.42 * noise3(Math.cos(ang) * 2 + seed, y * 0.35, Math.sin(ang) * 2)
      const r = shape.radius(ang) * profile * jag
      row.push(new THREE.Vector3(Math.cos(ang) * r, y + (j > 0 && j < rows ? (noise2(i * 3.1, j * 1.7 + seed) - 0.5) * 0.5 : 0), Math.sin(ang) * r))
    }
    grid.push(row)
  }
  const pos: number[] = []
  const col: number[] = []
  const c = new THREE.Color()
  const tri = (a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3) => {
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, d.x, d.y, d.z)
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a)).normalize()
    const cy = (a.y + b.y + d.y) / 3
    const cx = (a.x + b.x + d.x) / 3
    const cz = (a.z + b.z + d.z) / 3
    // horizontal strata, wobbled
    const band = Math.floor((cy + noise2(cx * 0.4, cz * 0.4) * 0.9) / 0.75)
    c.copy(ROCK[((band % ROCK.length) + ROCK.length) % ROCK.length])
    if (cy > -1.1) c.lerp(DIRT, 0.75) // soil just under the grass
    if (n.y > 0.35 && cy > -depth * 0.6) c.lerp(MOSS, 0.65) // moss on ledges
    else if (cy > -2.2 && noise2(cx * 1.3 + seed, cz * 1.3) > 0.62) c.lerp(MOSS, 0.5) // hanging moss
    c.lerp(BASE, Math.min(1, (-cy / depth) * 0.75)) // cooler, darker towards the tip
    for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b)
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < segments; i++) {
      const i1 = (i + 1) % segments
      const a = grid[j][i]
      const b = grid[j][i1]
      const d = grid[j + 1][i]
      const e = grid[j + 1][i1]
      tri(a, b, d)
      tri(b, e, d)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

/** Lumpy blob (bush / canopy / boulder): an icosphere displaced with 3D noise. `smooth` = soft shading. */
export function blobGeometry(radius: number, seed: number, detail = 2, amount = 0.22, smooth = false) {
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(radius, detail)
  if (smooth) {
    g.deleteAttribute('normal')
    g.deleteAttribute('uv')
    g = mergeVertices(g)
  }
  const p = g.attributes.position as THREE.BufferAttribute
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const n = noise3(v.x * 1.4 / radius + seed, v.y * 1.4 / radius, v.z * 1.4 / radius - seed)
    v.multiplyScalar(1 + (n - 0.5) * 2 * amount)
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

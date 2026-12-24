import * as THREE from 'three'

let gradient: THREE.DataTexture | null = null

/** Shared 4-band gradient map (generated in code) for MeshToonMaterial. */
export function toonGradient(): THREE.DataTexture {
  if (!gradient) {
    const bands = new Uint8Array([70, 130, 195, 255])
    gradient = new THREE.DataTexture(bands, bands.length, 1, THREE.RedFormat)
    gradient.minFilter = gradient.magFilter = THREE.NearestFilter
    gradient.generateMipmaps = false
    gradient.needsUpdate = true
  }
  return gradient
}

/** Horizon / fog colour shared by sky and fog so the world fades into the sky. */
export const HORIZON = '#f3d9b8'
export const ZENITH = '#4f9bdc'

// Builds public/models/hero.glb from the CC0 Quaternius "Universal Animation Library [Standard]" GLB.
// Usage: node scripts/optimize-hero.mjs <path/to/UAL1_Standard.glb>
import { NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { prune, dedup, quantize, meshopt, resample } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'

const KEEP = {
  Idle_Loop: 'idle',
  Walk_Loop: 'walk',
  Sprint_Loop: 'run',
  Jump_Start: 'jump',
  Jump_Loop: 'fall',
  Jump_Land: 'land',
}
const [src] = process.argv.slice(2)
if (!src) throw new Error('missing input glb')

await MeshoptEncoder.ready
await MeshoptDecoder.ready
const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
const doc = await io.read(src)
const root = doc.getRoot()
for (const a of root.listAnimations()) {
  if (KEEP[a.getName()]) a.setName(KEEP[a.getName()])
  else a.dispose()
}
const tint = { M_Main: [0.86, 0.36, 0.2, 1], M_Joints: [0.16, 0.14, 0.2, 1] }
for (const m of root.listMaterials()) if (tint[m.getName()]) m.setBaseColorFactor(tint[m.getName()]).setRoughnessFactor(0.85).setMetallicFactor(0)
await doc.transform(prune(), dedup(), resample(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }), meshopt({ encoder: MeshoptEncoder, level: 'high' }))
await io.write('public/models/hero.glb', doc)

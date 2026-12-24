# Platform3DSite

React Three Fiber + Rapier. Move with WASD/arrows, jump with Space; each platform is a section. The navbar makes the character jump to a section automatically.

```sh
npm ci
npm run dev     # dev server
npm run lint
npm run build   # tsc + vite build into dist/
```

## Adding a section

Add an entry to `src/content/sections.json` (`id`, `label`, `title`, `color`, `body`, optional `links`). A platform is created automatically, laid out along the path; `position` / `size` are optional overrides. No 3D code changes needed.

## Character, movement and camera

- Hero: CC0 rigged model `public/models/hero.glb` (Quaternius; see `public/models/LICENSES.md`), rebuilt from the original pack with `node scripts/optimize-hero.mjs <UAL1_Standard.glb>`.
- Controls: WASD/arrows move relative to the camera, Shift runs, Space jumps (coyote time + jump buffer, variable height), hold Space while falling to glide. Drag to orbit the camera, wheel to zoom (touch: drag the right half of the screen).
- All gameplay constants (speeds, jump, glide, camera, optional stamina) live in `src/game/tuning.ts`; the pure logic is in `src/game/movement.ts`.

## Look & rendering (stylised open-world look)

Everything below is generated in code — no textures or third-party art beyond the CC0 rig.

- **Toon shading** (`src/game/toon.ts`): `MeshToonMaterial` patched to read an RGB ramp (cool lavender shadows instead of black, warm lit side) plus a warm Fresnel rim light; inverted-hull outline in screen space for the character.
- **Sky** (`Sky.tsx`): gradient dome with sun disc/halo and a cel-shaded fbm cloud layer, plus instanced puffy clouds with lavender undersides.
- **Vista** (`Vista.tsx`): valley far below (meadows, forests, lakes), three mountain rings and mist bands that fade into the horizon (aerial perspective), distant floating islands.
- **Islands** (`islandGeometry.ts`, `Platforms.tsx`, `Props.tsx`): organic grass cap + faceted rock body with strata and moss, dense blade-card grass with wind gusts, trample and shadows (`Grass.tsx`), flowers, bushes, a tree, stone ruins, a cloth banner with the section name, and waterfalls. Props derive from each section's size, so new sections are dressed automatically.
- **Character** (`Hero.tsx`): the CC0 rig dressed in code (outfit colours from skin weights, hair + ponytail, scarf, belt, satchel, tunic, cloth cape), with cape/ponytail springs, lean into turns and a paraglider.
- **Post** (`PostFX.tsx`): bloom + warm colour grade + vignette with three's own `EffectComposer`.
- **Quality**: `low` / `medium` / `high` (`quality.ts`) scale DPR, grass density, shadows, post, MSAA, clouds and far detail; drops automatically when fps falls. Force a tier with `?quality=low|medium|high`.

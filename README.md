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

# Model licenses

| File | Source | Author | License |
| --- | --- | --- | --- |
| `hero.glb` | "Universal Animation Library [Standard]" (Mannequin model + `Idle_Loop`, `Walk_Loop`, `Sprint_Loop`, `Jump_Start`, `Jump_Loop`, `Jump_Land`), https://quaternius.itch.io/universal-animation-library | Quaternius | CC0 1.0 Universal (public domain), per the pack's `License.txt` — https://creativecommons.org/publicdomain/zero/1.0/ |

Modifications: unused clips removed, clips renamed (`idle`, `walk`, `run`, `jump`, `fall`, `land`), material colours changed, mesh/animation quantized and meshopt-compressed with `scripts/optimize-hero.mjs` (glTF-Transform).

The glide pose and paraglider are procedural (code + primitives in `src/game/Hero.tsx`); no extra assets.

No third-party trademarked assets are included.

## Environment (TITA-267)
Islands, rock bases, clouds, sky dome, grass and the toon gradient map are generated in code (`src/game/Platforms.tsx`, `Sky.tsx`, `Grass.tsx`, `toon.ts`); no new binary assets, no textures. No Nintendo/Zelda assets.

## Stylised look (TITA-268)
The character outfit (vertex colours, hair, scarf, belt, satchel, tunic, cape, paraglider), islands, grass, trees, ruins, banners (painted on a canvas at runtime), waterfalls, sky, clouds, mountains and valley are all generated in code in `src/game/`. UI ornaments are inline CSS/SVG written for this project, and the UI uses system serif fonts (no font files shipped). No Nintendo/Zelda assets, names or designs are used.

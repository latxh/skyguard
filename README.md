# Skyguard

A 3D pixel-art arcade shooter for the browser — a spiritual successor to Williams' **Defender** (1981).

Aliens drop out of the sky and try to carry the humans on the ground away. Shoot a lander while it
lifts someone and they fall — catch them with your ship and fly low to set them down. If a lander
makes it to the top with a human, it turns into a mutant. Lose every human and the planet goes with
them.

Every five waves you jump to a new planet — Verdant Vale, Scorched Dunes, Frozen Reach, Magma Forge
and The Hive — and the fifth wave on each is a boss: the Mothership, the Dune Worm, the Prism, the
Forge Walker and the Hive Mind. Then the tour starts again, harder.

## Play

```sh
pnpm install
pnpm dev        # http://localhost:5201
pnpm build && pnpm preview   # http://localhost:5202
```

| Key           |                                   |
| ------------- | --------------------------------- |
| Arrows / WASD | fly (left/right thrust and turn)  |
| Space / J / Z | fire                              |
| X / K / B     | smart bomb (everything on screen) |
| H / L         | hyperspace                        |
| P / Esc       | pause                             |
| M             | sound on/off                      |
| C / V         | camera: side / chase / cockpit    |
| I             | install as an app (title screen)  |

The chase cam rides behind the ship looking down the lane; the cockpit view looks down the nose with a
gunsight. Controls stay the same in every view (left/right fly that way along the ring); when the ship
turns round the chase cam swings out over the sea and the cockpit view pans past the mountains. The
choice is remembered.

## How it's built

- TypeScript + React 19 (just the shell) + Vite 8 + Vitest, no runtime deps beyond React.
- `src/game/` — pure simulation (Game.ts rules, world.ts ring-wrap maths, terrain.ts heightfield styles,
  sections.ts planets, bosses.ts boss parts / movement / attack rotations), unit tested.
- `src/render/` — own WebGL2 renderer. Every model is a voxel grid built in code (`models.ts`), meshed with
  per-vertex AO (`voxel.ts`); the terrain is a wrapping voxel heightfield in 16-column chunks
  (`terrainMesh.ts`). The scene renders into a ~270 px tall target, then a post pass adds 1-px outlines at
  depth edges, glow round emissive voxels and ordered dithering, and the image is blown up with NEAREST.
  The world bends away at the screen edges (planet curvature in the vertex shader). The cameras (`view.ts`
  `camera()`) blend eye/target/FOV/curvature between side, chase and cockpit poses; a sea beyond the
  front cliff draws only from the lane-level views.
- `src/render/themes.ts` — each planet's ground colours, scenery (`worldModels.ts`), sky shader effect,
  light, fog and sea; terrain is built the first time a planet is shown. Boss meshes: `bossModels.ts`.
- `src/ui/hud.ts` — HUD + Defender-style scanner on a low-res 2D canvas with a built-in 5×7 bitmap font.
- `src/audio/sfx.ts` — synthesized WebAudio sound effects.

`?debug` exposes `window.skyguard` (`game`, `view`, `renderer`, `debug.freeze`); `skyguard.game.warp(10)`
jumps straight to a wave (10 = the Dune Worm).

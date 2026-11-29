# Changelog

## 0.6.7 — 2026-11-28

Performance (measured in headless Chrome's software renderer: side view 30 → 22 ms a frame, chase
and cockpit views 51 → 32 ms; at 2× pixel density 35 → 25 and 60 → 34 ms):

- The sea in the chase and cockpit views is a few flat quads per chunk with its cell colours made in
  a shader, instead of 5,120 triangles per chunk — about half the triangles in those views.
- The game canvas is now the low-res image itself, blown up by the page (like the HUD), instead of
  a full-screen buffer filled and blitted every frame. Less GPU work and memory on high-DPI screens.
- No more freeze the first time you reach a planet (or the title tour shows one): the other
  planets are built a couple of milliseconds a frame in the background, the next one first.
- Terrain chunks off screen are culled with their real bounds (about 20% fewer drawn).
- Smaller things: mesh building writes typed arrays directly, instance buffers are reused, and the
  game loop no longer reads localStorage every frame.

## 0.6.6 — 2026-11-28

- The moon, gas giant, sun, stars, aurora and nebula no longer jump when you fly all the way round
  the planet: the sky now scrolls with the distance flown instead of the wrapped position.

## 0.6.5 — 2026-11-28

- Lives are pixel-art hearts instead of little ships.
- Pause menu with buttons: RESUME, SOUND ON / OFF and VIEW (side / chase / cockpit) — tap them on a
  phone, click them or use P / M / C on a computer. The camera eases to the new view right away,
  behind the menu. A stray tap outside the buttons no longer un-pauses.
- Phones: the only button at the top during play is pause (sound and camera moved into the pause
  menu).
- Title screen: dropped the "shoot them down…" line; phones no longer list the controls.
- Arriving on a planet just says SECTOR N and its name (no wave / "protect the humans" line).
- HUD: the planet name under the wave number is gone.

## 0.6.4 — 2026-11-28

- iPhone/iPad: double-tapping (or pinching) the screen no longer zooms the page in. Safari ignores
  `user-scalable=no`, so the game now cancels those browser gestures itself.

## 0.6.3 — 2026-11-28

- Title screen: the "5 planets 5 bosses" line is gone, and the high score names its difficulty first
  ("EASY HIGH SCORE 12450").

## 0.6.2 — 2026-11-28

- Title screen: the top line is just "5 planets 5 bosses" (the high score replaces it once you have
  one), so it stays clear of the taller new logo.

## 0.6.1 — 2026-11-28

- Title screen: the "5 planets 5 bosses / now showing" line is split in two so it no longer runs
  into the INSTALL APP button on narrow screens.

## 0.6.0 — 2026-11-28

Branding.

- A new SKYGUARD logo: chunky hand-drawn pixel letters, gold to orange, bevelled, with a black
  outline. On the title screen it floats in the world as a lit voxel model, swaying in front of the
  planet like the old one. `scripts/logo.py` draws it (SVG and PNGs in `public/brand/`) and writes
  the voxel data the game uses (`src/render/logoArt.ts`).
- New favicon and app icons: the logo's S on a purple plate (including the maskable Android icon).
- A share image for link previews (`og.png`, Open Graph and Twitter tags): the five planets in
  stair-stepped diagonal slices under the logo. `scripts/og/` makes it.

## 0.5.2 — 2026-11-28

- `?debug` panel for testing (top right; `hides and shows it): pick any wave (boss waves marked ★),
jump to the start of any planet or straight to its boss, and choose which time round the tour
(later tours are tougher). Boss buttons take a quarter off, drop it just under half (angry mode) or
kill it. Cheats: god mode, +3 ships, +3 bombs, clear the wave, freeze.`?debug&wave=N` starts a
  game at wave N.

## 0.5.1 — 2026-11-28

- Install as an app: the title screen offers INSTALL APP (top left; I on a keyboard). On Chrome, Edge
  and Android it opens the browser's install dialog; on iPhone and iPad it shows how to use Share →
  Add to Home Screen. X hides the offer for a week, and it never shows inside the installed app.
- Manifest: an app id, categories and a maskable icon for Android's round and squircle icon shapes.

## 0.5.0 — 2026-11-28

Planets and bosses.

- Every five waves the ship jumps to a new planet, each with its own landscape, scenery, sky, light
  and sea: Verdant Vale (the original), Scorched Dunes (dunes, mesas, cacti, a huge low sun), Frozen
  Reach (snowy peaks, pines, ice spikes, aurora), Magma Forge (basalt, obsidian spires, lava pools and
  a lava sea, embers) and The Hive (purple moss, glowing mushrooms, alien spires, a nebula). Arriving
  on a new planet brings a fresh set of ten humans. After The Hive the tour starts over, tougher.
- The fifth wave on every planet is a boss fight, with a warning siren, a health bar and a big
  explosion at the end:
  - **The Mothership** — a giant saucer battleship you have to keep shooting. Its five turrets fire
    at once, it sprays fans of shots from its belly, launches landers, and below half health adds a
    spinning four-way spray. Now and then it crosses over the top of you.
  - **The Dune Worm** — tunnels under the sand (watch for the plume) and bursts out in an arc across
    your ship, throwing a ring of sand at the top. The head takes triple damage.
  - **The Prism** — an ice crystal shielded by six orbiting shards. Break the shards and the core turns
    brittle (they grow back after a while). Fires rings of ice, a freeze ray across the whole sky (a
    flickering warning line first) and blinks to the other side of you.
  - **The Forge Walker** — a giant mech that drops out of the sky. Only its glowing furnace band hurts
    it; the armour plates and legs just spark. Lobs fireballs, uses a flamethrower, stomps shockwaves
    along the ground and, when hurt, rains lava.
  - **The Hive Mind** — a floating brain with an eye: shots glance off until the eye opens. Spore
    spirals, slow rings with fast shots through them, births mutants, and lashes its tentacles.
- Smart bombs still work on bosses (a chunk of damage, and they break shards). Easy bosses have less
  health and fire less; hard ones more.
- The title screen tours all five planets; the HUD shows the planet's name.

## 0.4.0 — 2026-11-28

Phones and tablets.

- On-screen controls: a floating thumb stick on the left half (it moves under your thumb), big FIRE
  (hold to keep firing), BOMB and HYPER buttons on the right, and pause / camera / sound buttons at the
  top, all labelled in the game's pixel font. Multi-touch, so you can steer and fire at once.
- Title screen by touch: tap a difficulty, then START (a real button, so picking a difficulty never
  starts the game by accident). Tap to resume from pause and to continue after game over.
- Holding the phone upright pauses the game and asks you to turn it sideways.
- The page no longer scrolls, zooms, selects text or opens the long-press menu; HUD and buttons keep
  clear of the notch; sound starts on the first tap (including iOS, and through the ringer switch).
- Android goes fullscreen in landscape when you start; "Add to Home Screen" gives a fullscreen,
  landscape app with a pixel icon.

## 0.3.1 — 2026-11-28

- Enemy explosions sound like explosions: a crack, a closing noise body, a low rumble, a sub thump
  and debris crackles, soft-clipped with a little reverb, slightly different every time.

## 0.3.0 — 2026-11-28

- Camera views: C / V cycles the side view, a chase cam behind the ship and a cockpit view (with a
  gunsight), blending smoothly between them; the pick is remembered. Turning round swings the chase
  cam out over the sea and pans the cockpit view past the mountains. A sea now lies beyond the front
  cliff (seen from the lane-level views).
- In the chase and cockpit views the rules' "screen" (smart bombs, who may shoot) runs from just
  behind the ship to about laser range ahead, and out-of-sight abductions get an ahead / behind alert.

## 0.2.0 — 2026-11-28

- Difficulty: Easy, Medium (the original tuning) and Hard, picked on the title screen with ← → or
  1 2 3 and remembered. Easy gives 5 ships and 5 smart bombs, fewer and slower landers that wait
  longer before hunting and lift people more slowly, rare slow shots that don't lead you, slower
  falling humans that survive drops from much higher, a bigger catch radius, a smaller hit box and
  longer invulnerability after a respawn. Hard turns everything the other way.
- High scores are kept per difficulty; the difficulty shows next to the wave number.

## 0.1.0 — 2026-11-28

First playable prototype.

- Voxel ship, landers, mutants, bombers, baiters and humans on a wrapping voxel planet with mountains,
  trees and crystals, rendered as 3D pixel art (low-res target, outlines, glow, dithering, curvature).
- Defender rules: landers drop from the sky, hunt humans and beam them up; shoot one mid-lift and the
  human falls (dies from high up, lands safely from low); catch them and fly low to bring them home;
  a lander that reaches the top becomes a mutant; lose every human and the planet explodes (restored
  every fifth wave).
- Waves with a human bonus, smart bombs, hyperspace, extra ship + bomb every 10,000.
- Scanner, score popups, edge alerts for abductions off screen, title/attract mode with a 3D voxel logo.
- Synthesized sound effects.

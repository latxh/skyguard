# Changelog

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

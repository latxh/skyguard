# Share image (public/og.png)

1200×630: the five planets in vertical slices with the in-game 3D logo over them.

1. `vite build`, serve `dist/` on :8123 (`python3 -m http.server 8123 -d dist`), copy `compose.html` into `dist/`.
2. `playwright-cli open about:blank`, then `playwright-cli run-code --filename=capture.js` — renders each
   planet's title scene with `?debug` (frozen, HUD hidden, logo off) plus one with the logo, into `dist/og*.png`.
3. `playwright-cli run-code --filename=compose.js` — cuts the middle slice of each planet, adds the seams, pastes
   the logo (every pixel that changed when it was drawn) and writes `/tmp/sg/og-image.png` → `public/og.png`.

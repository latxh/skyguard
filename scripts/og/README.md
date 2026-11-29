# Share image (public/og.png)

1200×630: the five planets in slices with the flat wordmark over them.

1. `vite build`, serve `dist/` on :8123 (`python3 -m http.server 8123 -d dist`), copy `compose.html` into `dist/`.
2. `playwright-cli open about:blank`, then `playwright-cli run-code --filename=capture.js` — renders each
   planet's title scene with `?debug` (frozen; HUD, 3D logo and people hidden) into `dist/og*.png`.
3. `playwright-cli run-code --filename=compose.js` — splits the frame into five planets along stair-stepped
   diagonal seams, puts the flat wordmark (`brand/logo-1x.png` ×8) on top and writes `/tmp/sg/og-image.png` → `public/og.png`.

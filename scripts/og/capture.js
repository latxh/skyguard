async (page) => {
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.goto('http://localhost:8123/?debug');
  await page.waitForTimeout(3000);
  await page.evaluate(() => {
    const sg = window.skyguard;
    for (const c of document.querySelectorAll('canvas'))
      if (!c.getContext('webgl2')) c.style.visibility = 'hidden';
    sg.debug.freeze = true;
    const f0 = sg.view.frame.bind(sg.view);
    window.ogLogo = false;
    sg.view.frame = (g, dt) => {
      const f = f0(g, dt);
      const i = f.models.findIndex((m) => m.mesh === 'logo');
      if (i >= 0) {
        if (!window.ogLogo) f.models.splice(i, 1);
        else Object.assign(f.models[i], { s: 1.45, y: 80, ry: 0, rx: -0.1 });
      }
      return f;
    };
  });
  for (let k = 0; k < 5; k++) {
    for (const logo of k === 0 ? [false, true] : [false]) {
      await page.evaluate(
        ([k, logo]) => {
          window.ogLogo = logo;
          window.skyguard.game.time = 9 * k + 4.5;
        },
        [k, logo],
      );
      await page.waitForTimeout(400);
      await page.evaluate(() => (window.skyguard.view.flash[3] = 0));
      await page.waitForTimeout(400);
      await page.screenshot({ path: `/tmp/sg/dist/og${k}${logo ? '-logo' : ''}.png` });
    }
  }
};

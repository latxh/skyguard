async (page) => {
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.goto('http://localhost:8123/?debug');
  await page.waitForTimeout(3000);
  await page.evaluate(() => {
    const sg = window.skyguard;
    for (const c of document.querySelectorAll('canvas'))
      if (!c.getContext('webgl2')) c.style.visibility = 'hidden';
    for (const el of document.querySelectorAll('.debug')) el.style.display = 'none';
    sg.debug.freeze = true;
    const f0 = sg.view.frame.bind(sg.view);
    sg.view.frame = (g, dt) => {
      const f = f0(g, dt);
      // No 3D logo (the flat one goes on top) and no people (they'd stand in the same spot on every planet).
      f.models = f.models.filter((m) => m.mesh !== 'logo' && !m.mesh.startsWith('human'));
      return f;
    };
  });
  for (let k = 0; k < 5; k++) {
    await page.evaluate((k) => (window.skyguard.game.time = 9 * k + 4.5), k);
    await page.waitForTimeout(400);
    await page.evaluate(() => (window.skyguard.view.flash[3] = 0));
    await page.waitForTimeout(400);
    await page.screenshot({ path: `/tmp/sg/dist/og${k}.png` });
  }
}

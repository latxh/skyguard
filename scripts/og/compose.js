async (page) => {
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.goto('http://localhost:8123/compose.html');
  await page.waitForFunction(() => document.title === 'done');
  await page.locator('#c').screenshot({ path: '/tmp/sg/og-image.png' });
};

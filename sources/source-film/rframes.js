const { chromium } = require('playwright');
(async () => {
  const [,, out, fps, from, to, only] = process.argv;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('http://localhost:8766/index.html');
  await p.waitForFunction(() => window.ready, null, { timeout: 60000 });
  const times = only ? only.split(',').map(Number) : null;
  const list = times || Array.from({ length: Math.round((+to - +from) * +fps) }, (_, i) => +from + i / +fps);
  let i = times ? 0 : Math.round(+from * +fps);
  for (const t of list) {
    await p.evaluate(t => window.renderAt(t), t);
    await p.locator('canvas').screenshot({ path: `${out}/f${String(i++).padStart(4, '0')}.png` });
  }
  await b.close();
})();

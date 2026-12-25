const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  b.on('disconnected', () => console.log('BROWSER DISCONNECTED'));
  const c = await b.newContext({ viewport: { width: 1400, height: 950 } }); const p = await c.newPage();
  p.on('crash', () => console.log('CRASH')); p.on('close', () => console.log('CLOSE')); p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('http://127.0.0.1:8123/index.html#solo'); await p.waitForSelector('#sdeck'); await p.selectOption('#sn', '3'); await p.click('[data-act=solo]');
  await p.waitForTimeout(1500);
  await p.evaluate(() => { const T = window.__ts; const h = T.zoneList('s0', 'hand'); const cards = {}; h.slice(0, 2).forEach(i => cards[i] = { z: 'resource', ex: false, k: T.nk() }); T.sp('s0', { cards, setup: 2 }); });
  const cdp = await c.newCDPSession(p); await cdp.send('Performance.enable');
  for (let i = 0; i < 40; i++) { await p.waitForTimeout(1500); const m = await cdp.send('Performance.getMetrics').catch(() => null); const h = m?.metrics.find(x => x.name === 'JSHeapUsedSize')?.value; const n = m?.metrics.find(x => x.name === 'Nodes')?.value; console.log(i, Math.round(h / 1e6) + 'MB', n, await p.evaluate(() => window.__ts.GAME.meta.phase + ' ' + window.__ts.GAME.meta.active).catch(e => e.message.slice(0, 60))); }
  await b.close();
})();

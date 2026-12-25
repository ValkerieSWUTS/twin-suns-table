const { chromium } = require('playwright-core');
(async () => { const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const p = await b.newPage({ viewport: { width: 1500, height: 1000 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:8123/index.html#solo'); await p.waitForSelector('#sdeck'); await p.waitForTimeout(500);
  await p.selectOption('#sn', '1'); await p.selectOption('#sai', 'off'); await p.click('[data-act=solo]'); await p.waitForTimeout(1500);
  const out = {};
  for (const [id, kind] of [['s0-X1', 'Space'], ['s0-X2', 'Ground'], ['s0-X3', 'Upgrade']]) {
    await p.evaluate(([id, kind]) => { const T = window.__ts, C = T.CARDS; const c = kind === 'Upgrade' ? C.find(c => c.t === 'Upgrade') : C.find(c => c.t === 'Unit' && (c.ar || []).includes(kind)); T.sp('s0', { cards: { [id]: { c: c.id, z: 'discard', k: T.nk() } } }); T.UI.sel = id; T.mp({ status: 'playing' }); }, [id, kind]);
    await p.waitForTimeout(400); out[kind] = await p.$$eval('button', e => e.map(x => x.innerText).filter(t => /Play to/.test(t)));
  }
  out.errs = errs; console.log(JSON.stringify(out)); await b.close(); })();

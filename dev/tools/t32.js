const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = []; const c = await b.newContext({ viewport: { width: 1440, height: 950 } }); const p = await c.newPage();
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/404|favicon/.test(m.text())) errs.push('C ' + m.text()); });
  p.on('dialog', d => d.dismiss());
  const T = f => p.evaluate(f);
  await p.goto('http://127.0.0.1:8123/index.html#solo'); await p.waitForSelector('#sdeck');
  await p.selectOption('#sn', '1'); await p.selectOption('#sai', 'normal'); await p.click('[data-act=solo]');
  await p.waitForFunction(() => window.__ts.GAME?.meta?.phase === 'setup' && window.__ts.zoneList('s0', 'hand').length === 6, null, { timeout: 15000 });
  await p.waitForTimeout(500);
  // 2. pick 2 cards then resource both
  const hand = await T(() => window.__ts.zoneList('s0', 'hand'));
  await p.click(`.hand .cd[data-i="${hand[0]}"]`); await p.click(`.hand .cd[data-i="${hand[1]}"]`); await p.click(`.hand .cd[data-i="${hand[2]}"]`);
  console.log('picked', await T(() => [...document.querySelectorAll('.cd.rpick')].map(x => x.dataset.i).join(',')), 'btn', await p.textContent('[data-act=rselgo]'));
  await p.screenshot({ path: '/root/tools/six1.png' });
  await p.click('[data-act=rselgo]'); await p.waitForTimeout(400);
  console.log('after resource', await T(() => ({ res: window.__ts.zoneList('s0', 'resource').length, setup: window.__ts.GAME.seats.s0.setup })));
  await p.waitForFunction(() => window.__ts.GAME.meta.phase === 'action', null, { timeout: 15000 });
  await T(() => { const t = window.__ts; const dk = t.zoneList('s0', 'deck').slice(0, 5); const cards = {}; dk.forEach(i => cards[i] = { z: 'resource', ex: false, k: t.nk() }); t.sp('s0', { cards }); });
  // wait for my turn
  await p.waitForFunction(() => window.__ts.GAME.meta.active === 's0' && !document.querySelector('.trig'), null, { timeout: 30000 });
  await p.waitForTimeout(600);
  // 3. hover menu
  const info = await T(() => { const t = window.__ts; return t.zoneList('s0', 'hand').map(i => { const d = t.def(t.inst(i)); return { i, n: d.n, t: d.t, c: (d.c || 0) + t.penalty('s0', d) }; }); });
  const ready = await T(() => window.__ts.readyRes('s0').length); console.log('ready', ready, JSON.stringify(info.map(x => x.n + ':' + x.c)));
  const cheap = info.find(x => x.t === 'Unit' && x.c <= ready) , dear = info.find(x => x.c > ready);
  if (dear) { await p.click(`.hand .cd[data-i="${dear.i}"]`); await p.waitForTimeout(300); console.log('dear menu', await T(() => { const h = document.querySelector('#hmenu'); return h.hidden ? 'hidden' : h.innerText.replace(/\n/g, ' | ') + ' disabled=' + h.querySelector('[data-act=hplay]').disabled; })); await p.screenshot({ path: '/root/tools/six2.png' }); }
  if (cheap) {
    await p.click(`.hand .cd[data-i="${cheap.i}"]`); await p.waitForTimeout(300);
    console.log('cheap menu', await T(() => { const h = document.querySelector('#hmenu'); return h.hidden ? 'hidden' : h.innerText.replace(/\n/g, ' | ') + ' disabled=' + h.querySelector('[data-act=hplay]').disabled; }));
    await p.evaluate(() => document.querySelector('#hmenu [data-act=hplay]').click()); await p.waitForTimeout(300);
    console.log('played', await T(() => ({ z: window.__ts.inst(document.querySelector('#hmenu')?.dataset.i || '')?.z, acted: window.__ts.GAME.meta.acted, active: window.__ts.GAME.meta.active, trig: !!document.querySelector('.trig') })));
    // resolve any trigger by skipping
    for (let i = 0; i < 6; i++) { await T(() => document.querySelectorAll('.trig button').forEach(x => { if (/Skip|Done/.test(x.textContent)) x.click(); })); await p.waitForTimeout(300); }
    await p.waitForTimeout(2200);
    console.log('auto end', await T(() => ({ active: window.__ts.GAME.meta.active, acted: window.__ts.GAME.meta.acted })), await T(() => [...document.querySelectorAll('.logline')].slice(0, 3).map(x => x.innerText).join(' / ')));
  }
  // 4. detail popup
  await p.waitForTimeout(500); const anyc = await T(() => document.querySelector('.opps .cd[data-i]')?.dataset.i);
  await p.click(`.cd[data-i="${anyc}"]`); await p.waitForTimeout(300); await p.evaluate(() => document.querySelector('#hmenu [data-act=cinfo]')?.click()); await p.waitForTimeout(300);
  console.log('popup', await T(() => { const d = document.querySelector('.detbox'); if (!d) return 'none'; const r = d.getBoundingClientRect(); return Math.round(r.left + r.width / 2) + ',' + Math.round(r.top + r.height / 2) + ' of ' + innerWidth + 'x' + innerHeight; }));
  await p.screenshot({ path: '/root/tools/six3.png' });
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); console.log('popup closed', await T(() => !document.querySelector('.detbox')));
  // 1. banners order: banners before hand inside my board
  console.log('banner pos', await T(() => { const bs = document.querySelectorAll('.banners'); const h = document.querySelector('.hand'); return [...bs].map(x => (x.compareDocumentPosition(h) & 4) ? 'before-hand' : 'after').join(','); }));
  await p.screenshot({ path: '/root/tools/six4.png', fullPage: false });
  console.log('errors', errs.length, errs.slice(0, 5).join('\n')); await b.close();
})();

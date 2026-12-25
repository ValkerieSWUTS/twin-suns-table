const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = []; const c = await b.newContext({ viewport: { width: 1400, height: 950 } }); const p = await c.newPage();
  p.on('crash', () => console.log('PAGE CRASH')); p.on('close', () => console.log('PAGE CLOSE')); p.on('dialog', d => { console.log('DIALOG', d.message()); d.dismiss(); }); p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/404|favicon/.test(m.text())) errs.push('C ' + m.text()); });
  await p.goto('http://127.0.0.1:8123/index.html#play'); await p.waitForSelector('#nav'); await p.waitForTimeout(1500);
  console.log('font', await p.evaluate(async () => { await document.fonts.ready; return [getComputedStyle(document.body).fontFamily, document.fonts.check('16px "Atkinson Hyperlegible"')]; }));
  await p.screenshot({ path: '/root/tools/nd1.png' });
  await p.click('#menubtn'); await p.waitForSelector('.menu'); await p.screenshot({ path: '/root/tools/nd2.png' });
  await p.fill('#vs-ui', '1.2').catch(() => {}); await p.$eval('#vs-ui', el => { el.value = '1.2'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await p.click('[data-act=vstog][data-k=light]'); console.log('classes', await p.evaluate(() => document.body.className + ' ui=' + getComputedStyle(document.documentElement).getPropertyValue('--ui')));
  await p.click('[data-act=vstog][data-k=light]'); await p.$eval('#vs-ui', el => { el.value = '1'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  console.log('step nav'); await p.click('[data-act=mnav][data-nav=solo]'); await p.waitForSelector('#sdeck');
  await p.selectOption('#sn', '3'); await p.click('[data-act=solo]'); await p.waitForFunction(() => window.__ts.GAME?.meta?.phase === 'action' || window.__ts.GAME?.meta?.phase === 'setup', null, { timeout: 15000 });
  await p.waitForTimeout(800);
  await p.evaluate(() => { const T = window.__ts; const h = T.zoneList('s0', 'hand'); const cards = {}; h.slice(0, 2).forEach(i => cards[i] = { z: 'resource', ex: false, k: T.nk() }); T.sp('s0', { cards, setup: 2 }); });
  await p.waitForFunction(() => window.__ts.GAME.meta.phase === 'action', null, { timeout: 15000 });
  console.log('step game');
  // let bots act a bit, then chat
  for (let i = 0; i < 25; i++) { console.log('it', i, p.url()); await p.waitForTimeout(700); console.log(await p.evaluate(() => { const T = window.__ts, m = T.GAME.meta; const out = [m.active, m.phase, document.querySelector('#modal:not([hidden])')?.innerText.slice(0,80)]; document.querySelectorAll('.trig button').forEach(x => { if (/Skip|Done/.test(x.textContent)) x.click(); }); if (m.phase === 'regroup' && !T.GAME.seats.s0.regroup) { document.querySelector('[data-act=rgready]')?.click(); } if (m.active === 's0') { const c = document.querySelector('[data-act=counter]:not([disabled])'); if (c) return c.click(); (document.querySelector('[data-act=pass]') || document.querySelector('[data-act=endturn]'))?.click(); } return JSON.stringify(out); })); await p.evaluate(() => document.querySelector('#modal:not([hidden]) [data-act=mclose]')?.click()); }
  await p.fill('#chat', 'Good luck everyone!'); await p.press('#chat', 'Enter'); await p.waitForTimeout(500);
  console.log('log', await p.evaluate(() => [...document.querySelectorAll('.logline')].slice(0, 10).map(x => x.className + ' | ' + x.innerText).join('\n')));
  await p.screenshot({ path: '/root/tools/nd3.png' });
  await p.click('[data-act=logtog]'); await p.waitForTimeout(300); console.log('log hidden', await p.evaluate(() => getComputedStyle(document.querySelector('.log')).display));
  await p.click('[data-act=logtog]');
  await p.evaluate(() => { document.querySelector('[data-act=menu]').click(); }); await p.click('[data-act=vstog][data-k=hc]'); await p.click('[data-act=mclose]'); await p.waitForTimeout(300); await p.screenshot({ path: '/root/tools/nd4.png' });
  await p.evaluate(() => { document.querySelector('[data-act=menu]').click(); }); await p.click('[data-act=vstog][data-k=hc]'); await p.click('[data-act=vstog][data-k=light]'); await p.click('[data-act=mclose]'); await p.waitForTimeout(300); await p.screenshot({ path: '/root/tools/nd5.png' });
  console.log('errors', errs.length, errs.slice(0, 5).join('\n')); await b.close();
})();

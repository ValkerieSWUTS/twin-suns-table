const { chromium } = require('playwright-core');
const U = 'http://127.0.0.1:8123/index.html?peerhost=127.0.0.1&peerport=9000';
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const errs = [];
  const mk = async (tag) => { const c = await b.newContext({ viewport: { width: 1300, height: 950 }, permissions: ['microphone'] }); await c.addInitScript(() => { try { localStorage.setItem('ts-terms', JSON.stringify({ v: '2026-12-29', t: 1 })); } catch { } }); const p = await c.newPage(); p.on('pageerror', e => errs.push(tag + ' PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/404|favicon/.test(m.text())) errs.push(tag + ' C ' + m.text()); }); return p; };
  const A = await mk('A'), B = await mk('B');
  await A.goto(U + '#play'); await A.waitForSelector('#myname', { timeout: 15000 });
  await A.fill('#myname', 'Scotty'); await A.selectOption('#tmax', '2'); await A.click('[data-act=create]');
  await A.waitForFunction(() => window.__ts.NET.code, null, { timeout: 15000 });
  const code = await A.evaluate(() => window.__ts.NET.code);
  await A.click('[data-act=mclose]').catch(() => {});
  await B.goto(U + '#join-' + code); await B.waitForSelector('#jdeck', { timeout: 15000 });
  await B.fill('#myname', 'Friend'); await B.selectOption('#jdeck', { index: 1 }); await B.click('[data-act=netjoin]');
  await A.waitForFunction(() => window.__ts.GAME?.meta?.seats?.s1, null, { timeout: 15000 });
  // host adds two bots with chosen decks
  await A.waitForSelector('#bd-s2'); const opts = await A.$$eval('#bd-s2 option', o => o.map(x => x.value));
  await A.selectOption('#bai', 'hard'); console.log('decks', opts.length); await A.selectOption('#bd-s2', opts[1 % opts.length]); await A.selectOption('#bd-s3', opts[0]);
  await A.click('[data-act=fillbots]'); await A.waitForFunction(() => window.__ts.GAME.meta.seats.s3, null, { timeout: 5000 });
  await B.waitForFunction(() => window.__ts.GAME?.meta?.seats?.s3 && window.__ts.GAME.seats.s3, null, { timeout: 5000 });
  await A.screenshot({ path: '/root/tools/bot1.png' }); await B.screenshot({ path: '/root/tools/bot2.png' });
  console.log('meta', await A.evaluate(() => JSON.stringify({ seats: window.__ts.GAME.meta.seats, max: window.__ts.GAME.meta.max, ai: window.__ts.GAME.meta.ai })));
  console.log('guest sees', await B.evaluate(() => document.querySelector('.botpanel, .center')?.innerText.slice(0, 300)));
  // remove + re-add check
  await A.click('[data-act=rmbot][data-s=s3]'); await A.waitForFunction(() => !window.__ts.GAME.meta.seats.s3);
  await A.click('[data-act=addbot][data-s=s3]'); await A.waitForFunction(() => window.__ts.GAME.meta.seats.s3);
  await A.click('[data-act=start]'); await B.waitForFunction(() => window.__ts.GAME?.meta?.phase === 'setup', null, { timeout: 10000 });
  await A.waitForTimeout(1500);
  for (const [P, s] of [[A, 's0'], [B, 's1']]) await P.evaluate(s => { const T = window.__ts; const h = T.zoneList(s, 'hand'); const cards = {}; h.slice(0, 2).forEach(i => cards[i] = { z: 'resource', ex: false, k: T.nk() }); T.sp(s, { cards, setup: 2 }); }, s);
  await A.waitForFunction(() => window.__ts.GAME.meta.phase === 'action', null, { timeout: 15000 });
  console.log('bot setup', await A.evaluate(() => ['s2', 's3'].map(s => window.__ts.zoneList(s, 'resource').length + ' res ' + window.__ts.zoneList(s, 'hand').length + ' hand').join(' | ')));
  // humans just pass; bots play. run until round 3 or timeout
  const t0 = Date.now(); let lastLog = 0;
  while (Date.now() - t0 < 150000) {
    const st = await A.evaluate(() => { const m = window.__ts.GAME.meta; return { r: m.round, ph: m.phase, act: m.active, st: m.status }; });
    if (st.st === 'over' || st.r >= 4) break;
    for (const [P, s] of [[A, 's0'], [B, 's1']]) {
      await P.evaluate(s => { const T = window.__ts, G = T.GAME, m = G.meta; if (G.view !== s) return;
        document.querySelectorAll('.trig button').forEach(x => { if (/Skip|Done/.test(x.textContent)) x.click(); });
        if (m.phase === 'action' && m.active === s) { const c = document.querySelector('[data-act=counter]:not([disabled])'); if (c) { c.click(); return; } const btn = document.querySelector('[data-act=pass]') || document.querySelector('[data-act=endturn]'); btn && btn.click(); }
        if (m.phase === 'regroup' && !G.seats[s].regroup) { const d = document.querySelector('[data-act=rgdraw]'); d && d.click(); const btn = document.querySelector('[data-act=rgready]'); btn && btn.click(); }
      }, s).catch(() => {});
      await P.click('[data-act=mclose]').catch(() => {});
    }
    await A.waitForTimeout(700);
    if (Date.now() - lastLog > 15000) { lastLog = Date.now(); console.log(JSON.stringify(st)); }
  }
  const fin = await A.evaluate(() => { const T = window.__ts, G = T.GAME; return { r: G.meta.round, ph: G.meta.phase, status: G.meta.status, units: ['s2', 's3'].map(s => ['ground', 'space'].map(z => T.zoneList(s, z).length).join('/')), dmg: ['s0', 's1', 's2', 's3'].map(s => { const b = Object.values(G.seats[s].cards).find(x => x.z === 'base'); return b?.d || 0; }) }; });
  const finB = await B.evaluate(() => { const T = window.__ts, G = T.GAME; return { r: G.meta.round, units: ['s2', 's3'].map(s => ['ground', 'space'].map(z => T.zoneList(s, z).length).join('/')), handHidden: !document.body.innerText.includes('AI 1’s hand') }; });
  console.log('host', JSON.stringify(fin)); console.log('guest', JSON.stringify(finB));
  // host must not see bot hands
  const peek = await A.evaluate(() => { const T = window.__ts; const h = T.zoneList('s2', 'hand')[0]; return h ? T.detailHtml?.(h) : 'n/a'; }).catch(e => 'err ' + e.message);
  console.log('peek', String(peek).slice(0, 120));
  await A.screenshot({ path: '/root/tools/bot3.png' });
  console.log('errors', errs.length, errs.slice(0, 8).join('\n'));
  await b.close();
})();

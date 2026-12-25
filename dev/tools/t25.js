const { chromium } = require('playwright-core');
(async () => { const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const p = await b.newPage({ viewport: { width: 1500, height: 1000 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:8123/index.html#solo'); await p.waitForSelector('#sdeck'); await p.waitForTimeout(500);
  await p.selectOption('#sn', '1'); await p.selectOption('#sai', 'normal'); await p.click('[data-act=solo]'); await p.waitForTimeout(1500);
  await p.evaluate(() => { const T = window.__ts, C = T.CARDS; const F = (n, s) => C.find(c => c.n === n && (!s || c.s === s));
    const g = C.find(c => c.t === 'Unit' && (c.ar || []).includes('Ground') && !c.tx && c.h >= 4 && c.c >= 3), small = C.find(c => c.t === 'Unit' && (c.ar || []).includes('Ground') && !c.tx && c.c === 1);
    const ch = F('Chimaera', 'A Frightening Reality'), bk = F('Bo-Katan Kryze', 'Alone'), hk = F('HK-47'), po = F('Punishing One', "Dengar's Jumpmaster"), sd = C.find(c => c.n === 'Darth Sidious' && c.t === 'Unit' && /non-token unit is defeated/.test(c.tx));
    const cards = { 's0-CH': { c: ch.id, z: 'space', k: T.nk() }, 's0-BK': { c: bk.id, z: 'ground', k: T.nk() }, 's0-HK': { c: hk.id, z: 'ground', k: T.nk() }, 's0-PO': { c: po.id, z: 'space', k: T.nk(), ex: true }, 's0-SD': { c: sd.id, z: 'ground', k: T.nk() } };
    T.sp('s0', { cards }); T.setCard(T.baseOf('s0'), { d: 10 });
    T.sp('s1', { cards: { 's1-A': { c: g.id, z: 'ground', k: T.nk(), d: 0 }, 's1-B': { c: small.id, z: 'ground', k: T.nk(), d: 0 }, 's1-U': { c: F('Academy Training').id, z: 'up', at: 's1-A', k: T.nk() } } });
    T.mp({ phase: 'action', round: 1, active: 's0', status: 'playing' }); });
  await p.waitForTimeout(300);
  const st = () => p.evaluate(() => { const T = window.__ts; return { base0: T.inst(T.baseOf('s0')).d, base1: T.inst(T.baseOf('s1')).d, xp: ['s0-CH', 's0-BK', 's0-HK', 's0-SD'].map(i => T.inst(i).xp || 0), poEx: T.inst('s0-PO').ex, droids: T.unitsOf('s0').filter(o => o.x.tok).length, trig: T.pendingTrigs().map(t => t.n + ':' + t.lab), ann: document.querySelector('.ann')?.innerText.replace(/\s+/g, ' ').slice(0, 160) }; });
  const out = { start: await st() };
  await p.evaluate(() => window.__ts.defeat('s1-A')); await p.waitForTimeout(900); out.afterA = await st();
  out.panel = await p.$eval('.trig', e => e.innerText.replace(/\s+/g, ' ').slice(0, 220)).catch(() => null);
  await p.screenshot({ path: '/root/tools/watch1.png' });
  // resolve queued prompts: Bo-Katan exp (pick BK), Punishing One may ready (apply)
  for (let i = 0; i < 4; i++) { const pan = await p.$eval('.trig', e => e.innerText).catch(() => null); if (!pan) break;
    if (await p.$('.trig [data-act=trig-pick]')) { await p.click('.trig [data-act=trig-pick]'); await p.waitForTimeout(200); await p.click('.cd[data-i="s0-BK"]'); }
    else if (await p.$('.trig [data-act=trig-apply]')) await p.click('.trig [data-act=trig-apply]'); else await p.click('.trig [data-act=trig-skip]');
    await p.waitForTimeout(400); await p.click('[data-act=ann-ok]').catch(() => {}); }
  out.resolved = await st();
  await p.evaluate(() => window.__ts.defeat('s1-B')); await p.waitForTimeout(900); out.afterB = await st();
  out.errs = errs; console.log(JSON.stringify(out, null, 1)); await b.close(); })();

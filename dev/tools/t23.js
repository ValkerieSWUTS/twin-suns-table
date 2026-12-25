const { chromium } = require('playwright-core');
(async () => { const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const p = await b.newPage({ viewport: { width: 1500, height: 1000 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:8123/index.html#solo'); await p.waitForSelector('#sdeck'); await p.waitForTimeout(500);
  await p.selectOption('#sn', '1'); await p.selectOption('#sai', 'normal'); await p.click('[data-act=solo]'); await p.waitForTimeout(1500);
  await p.evaluate(() => { const T = window.__ts, C = T.CARDS; const F = (n, s) => C.find(c => c.n === n && (!s || c.s === s));
    const g = C.find(c => c.t === 'Unit' && (c.ar || []).includes('Ground') && !c.tx && c.h >= 4), po = F('Punishing One', 'Takes No Prisoners'), numa = C.find(c => /If this unit would be dealt damage, prevent 1/.test(c.tx || '')), mo = F('IG-2000'), dm = C.find(c => c.t === 'Event' && /^Deal 1 damage to a unit and 1 damage to a different unit/.test(c.tx || ''));
    const cards = { 's0-PO': { c: po.id, z: 'space', k: T.nk() }, 's0-MO': { c: mo.id, z: 'hand', k: T.nk() } }; if (dm) cards['s0-DM'] = { c: dm.id, z: 'hand', k: T.nk() };
    for (let i = 0; i < 20; i++) cards['s0-r' + i] = { c: g.id, z: 'resource', k: T.nk(), ex: false }; T.sp('s0', { cards });
    T.sp('s1', { cards: { 's1-A': { c: g.id, z: 'ground', k: T.nk(), d: 1 }, 's1-B': { c: g.id, z: 'ground', k: T.nk(), d: 1 }, 's1-C': { c: g.id, z: 'ground', k: T.nk(), d: 0 }, 's1-N': { c: numa.id, z: (numa.ar || ['Ground'])[0].toLowerCase(), k: T.nk(), d: 0 } } });
    T.mp({ phase: 'action', round: 1, active: 's0', status: 'playing' }); window.__x = { mo: mo.n, dm: dm && dm.n, numa: numa.n }; });
  await p.waitForTimeout(300); const out = { names: await p.evaluate(() => window.__x) };
  out.raid = await p.evaluate(() => window.__ts.kwNum(window.__ts.def(window.__ts.inst('s0-PO')), 'Raid', 's0-PO'));
  out.numa = await p.evaluate(() => { const T = window.__ts; T.applyFx2('s0', T.readFx('Deal 2 damage to a unit'), 's1-N', 'Test', null); return T.inst('s1-N').d; });
  // each of up to 3
  await p.click('[data-i="s0-MO"]'); await p.waitForTimeout(200); await p.click('[data-act=play]'); await p.waitForTimeout(500);
  const picks = [];
  for (const t of ['s1-A', 's1-B', 's1-C']) { const pan = await p.$eval('.trig', e => e.innerText.replace(/\s+/g, ' ').slice(0, 160)).catch(() => null); picks.push(pan); await p.click('.trig [data-act=trig-pick]').catch(() => {}); await p.waitForTimeout(200); await p.click(`.cd[data-i="${t}"]`).catch(() => {}); await p.waitForTimeout(400); }
  out.uptoPanels = picks; out.afterUpto = await p.evaluate(() => ['s1-A', 's1-B', 's1-C'].map(i => window.__ts.inst(i).d));
  out.chain = await p.evaluate(() => { const T = window.__ts; T.applyFx2('s0', T.readFx('Deal 1 damage to a unit and 1 damage to a different unit.'), 's1-C', 'Maul', null); const tr = T.pendingTrigs().slice(-1)[0]; return { lab: tr && tr.lab, tg: tr && T.fxTargets(T.trigFxT(tr), 's0', null) }; });
  if (out.names.dm) { await p.click('[data-i="s0-DM"]'); await p.waitForTimeout(200); await p.click('[data-act=play]'); await p.waitForTimeout(500);
    await p.click('.trig [data-act=trig-pick]'); await p.waitForTimeout(200); await p.click('.cd[data-i="s1-C"]'); await p.waitForTimeout(500);
    out.dmPanel2 = await p.$eval('.trig', e => e.innerText.replace(/\s+/g, ' ').slice(0, 160)).catch(() => null);
    await p.click('.trig [data-act=trig-pick]'); await p.waitForTimeout(200); out.dmTargets2 = await p.$$eval('.glow-trig', e => e.map(x => x.dataset.i)); await p.click('.cd[data-i="s1-A"]'); await p.waitForTimeout(500);
    out.afterDM = await p.evaluate(() => ['s1-A', 's1-B', 's1-C'].map(i => window.__ts.inst(i).z + window.__ts.inst(i).d)); }
  out.errs = errs; console.log(JSON.stringify(out, null, 1)); await b.close(); })();

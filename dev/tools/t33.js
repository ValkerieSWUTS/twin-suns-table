const { chromium } = require('playwright-core');
(async () => { const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const p = await b.newPage({ viewport: { width: 1500, height: 1000 } }); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.dismiss());
  await p.goto('http://127.0.0.1:8123/index.html#solo'); await p.waitForSelector('#sdeck'); await p.waitForTimeout(500);
  await p.selectOption('#sn', '1'); await p.selectOption('#sai', 'normal'); await p.click('[data-act=solo]'); await p.waitForTimeout(1500);
  const out = {};
  out.supportCards = await p.evaluate(() => window.__ts.CARDS.filter(c => (c.kw || []).includes('Support')).length);
  await p.evaluate(() => { const T = window.__ts, C = T.CARDS; const F = n => C.find(c => c.n === n);
    const vanG = C.find(c => c.t === 'Unit' && (c.ar || []).includes('Ground') && !c.tx && c.p >= 2 && c.h >= 3);
    const blurrg = F('Blurrg'), nite = F('Honorable Nite Owl');
    for (const s of ['s0', 's1']) { const old = {}; for (const i in T.GAME.seats[s].cards) { const z = T.inst(s + '-' + i.split('-')[1])?.z; if (!['base', 'leader'].includes(T.GAME.seats[s].cards[i].z)) old[i] = { z: 'gone' }; } T.sp(s, { cards: old, deck: [] }); }
    const cards = { 's0-A': { c: vanG.id, z: 'ground', k: T.nk(), ex: false, d: 0 }, 's0-BL': { c: blurrg.id, z: 'hand', k: T.nk() }, 's0-NO': { c: nite.id, z: 'hand', k: T.nk() } };
    for (let i = 0; i < 8; i++) cards['s0-r' + i] = { c: vanG.id, z: 'resource', k: T.nk(), ex: false };
    T.sp('s0', { cards }); T.sp('s1', { cards: { 's1-E': { c: C.find(c => c.t === 'Unit' && (c.ar || []).includes('Ground') && !c.tx && c.h <= 2 && c.p <= 2).id, z: 'ground', k: T.nk(), ex: false, d: 0 } } });
    T.mp({ phase: 'action', round: 1, active: 's0', status: 'playing', acted: null }); window.__names = { A: vanG.n, E: T.def(T.inst('s1-E')).n };
  });
  await p.waitForTimeout(400); out.names = await p.evaluate(() => window.__names);
  // play Blurrg from the hover menu
  await p.click('.hand .cd[data-i="s0-BL"]'); await p.waitForTimeout(300); await p.evaluate(() => document.querySelector('#hmenu [data-act=hplay]').click()); await p.waitForTimeout(500);
  out.trig = await p.$eval('.trig', e => e.innerText.replace(/\s+/g, ' ').slice(0, 220)).catch(() => null);
  out.glow = await p.$$eval('.glow-trig,.glow-ok', e => e.map(x => x.dataset.i));
  console.log('TRIG', out.trig, out.glow, await p.$$eval('.trig button', e => e.map(x => x.dataset.act + ':' + x.innerText)));
  await p.click('.trig [data-act=trig-pick]'); await p.waitForTimeout(300); out.glow = await p.$$eval('.glow-trig,.glow-ok', e => e.map(x => x.dataset.i)); await p.click('.cd[data-i="s0-A"]'); await p.waitForTimeout(400);
  out.atx = await p.evaluate(() => JSON.stringify(window.__ts.inst('s0-A').atx)); out.kw = await p.evaluate(() => window.__ts.def(window.__ts.inst('s0-A')).kw);
  out.mode = await p.evaluate(() => document.querySelector('.modebar')?.innerText.replace(/\s+/g, ' '));
  await p.click('.cd[data-i="s1-E"]'); await p.waitForTimeout(400);
  out.modal = await p.evaluate(() => ({ ow: document.querySelector('#ow')?.checked, ap: document.querySelector('#ap')?.value, txt: document.querySelector('#modal .box')?.innerText.replace(/\s+/g, ' ').slice(0, 200) }));
  await p.click('[data-act=m-resolve]'); await p.waitForTimeout(1200);
  for (let i = 0; i < 4; i++) { await p.evaluate(() => document.querySelectorAll('.trig button').forEach(x => { if (/Skip|Done/.test(x.textContent)) x.click(); })); await p.waitForTimeout(250); }
  out.after = await p.evaluate(() => { const T = window.__ts; return { A: T.inst('s0-A').z + '/ex' + T.inst('s0-A').ex + '/atx' + JSON.stringify(T.inst('s0-A').atx), E: T.inst('s1-E').z, base1: T.inst(T.baseOf('s1')).d, active: T.GAME.meta.active }; });
  out.log = await p.evaluate(() => Object.values(window.__ts.GAME.log?.e || {}).sort((a, b) => a[0] - b[0]).slice(-8).map(x => x[2]));
  // passives: Red Leader either arena, Scion Shuttle -1/-1, Carson Teva first strike (engine level)
  out.passives = await p.evaluate(() => { const T = window.__ts, C = T.CARDS; const F = n => C.find(c => c.n === n); const r = {};
    T.sp('s0', { cards: { 's0-RL': { c: F('Red Leader').id, z: 'space', k: T.nk(), ex: false, d: 0 }, 's0-SC': { c: F('Scion Shuttle').id, z: 'space', k: T.nk(), ex: false, d: 0 }, 's0-CT': { c: F('Carson Teva').id, z: 'ground', k: T.nk(), ex: false, d: 0 } } });
    T.sp('s1', { cards: { 's1-G2': { c: C.find(c => c.t === 'Unit' && (c.ar || []).includes('Ground') && !c.tx && c.h === 3 && c.p >= 2).id, z: 'ground', k: T.nk(), ex: false, d: 0 }, 's1-S2': { c: C.find(c => c.t === 'Unit' && (c.ar || []).includes('Space') && !c.tx && c.h === 3).id, z: 'space', k: T.nk(), ex: false, d: 0 } } });
    r.redLeaderTargets = T.targets('s0-RL'); r.ctTargets = T.targets('s0-CT');
    return r; });
  out.errs = errs; console.log(JSON.stringify(out, null, 1)); await b.close(); })();

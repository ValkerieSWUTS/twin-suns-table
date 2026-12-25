const { chromium } = require('playwright-core');
(async () => { const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const p = await b.newPage({ viewport: { width: 1500, height: 1000 } }); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.dismiss());
  await p.goto('http://127.0.0.1:8123/index.html#solo'); await p.waitForSelector('#sdeck'); await p.waitForTimeout(500);
  await p.selectOption('#sn', '1'); await p.selectOption('#sai', 'hard'); await p.click('[data-act=solo]'); await p.waitForTimeout(1500);
  const W = ms => p.waitForTimeout(ms);
  await p.evaluate(() => { const T = window.__ts, C = T.CARDS; window.F = n => C.find(c => c.n === n && (c.kw || []).includes('Support')) || C.find(c => c.n === n); window.V = (ar, h, pw) => C.find(c => c.t === 'Unit' && (c.ar || []).includes(ar) && !c.tx && c.h === h && (pw == null || c.p === pw)) || C.find(c => c.t === 'Unit' && (c.ar || []).includes(ar) && c.h === h && !(c.kw || []).length);
    for (const s of ['s0', 's1']) { const old = {}; for (const i in T.GAME.seats[s].cards) if (!['base', 'leader'].includes(T.GAME.seats[s].cards[i].z)) old[i] = { z: 'gone' }; T.sp(s, { cards: old, deck: [] }); }
    T.mp({ phase: 'action', round: 1, active: 's0', status: 'playing', acted: null }); });
  await W(300);
  const r = {};
  // Scion Shuttle: defender gets -1/-1 while defending
  r.scion = await p.evaluate(async () => { const T = window.__ts; const sc = F('Scion Shuttle'); const d = V('Space', 3);
    T.sp('s0', { cards: { 's0-SC': { c: sc.id, z: 'space', k: T.nk(), ex: false, d: 0 } } }); T.sp('s1', { cards: { 's1-D': { c: d.id, z: 'space', k: T.nk(), ex: false, d: 0 } } });
    const ap = T.stats('s0-SC').p; T.resolveAttack('s0-SC', 's1-D', ap, 3, false); await new Promise(r => setTimeout(r, 300));
    return { scP: ap, scHP: T.stats('s0-SC').h, scDmg: T.inst('s0-SC')?.d, defender: T.inst('s1-D').z, defMods: [T.inst('s1-D').mh || 0, T.inst('s1-D').mp || 0] }; });
  // Carson Teva: strikes first
  r.carson = await p.evaluate(async () => { const T = window.__ts; const ct = F('Carson Teva'); const d = V('Ground', 2);
    T.sp('s0', { cards: { 's0-CT': { c: ct.id, z: 'ground', k: T.nk(), ex: false, d: 0 } } }); T.sp('s1', { cards: { 's1-G': { c: d.id, z: 'ground', k: T.nk(), ex: false, d: 0 } } });
    T.resolveAttack('s0-CT', 's1-G', T.stats('s0-CT').p, T.stats('s1-G').p, false); await new Promise(r => setTimeout(r, 300)); return { ctDmg: T.inst('s0-CT').d, defender: T.inst('s1-G').z }; });
  // Support gives Raid (Nite Owl) and gained On Attack / When Attack Ends (Thrawn)
  r.gain = await p.evaluate(() => { const T = window.__ts; const a = V('Ground', 4);
    T.sp('s0', { cards: { 's0-X': { c: a.id, z: 'ground', k: T.nk(), ex: false, d: 0 }, 's0-TH': { c: F('Grand Admiral Thrawn').id, z: 'ground', k: T.nk(), ex: true, d: 0 }, 's0-NO': { c: F('Honorable Nite Owl').id, z: 'space', k: T.nk(), ex: true, d: 0 } } });
    T.applyFx2('s0', { k: 'attackwith', sup: true, other: true, w: '', bonus: { p: 0 } }, 's0-X', 'Thrawn', 's0-TH'); const tx = T.inst('s0-X');
    const wae = T.timedAbilities('s0-X', 'When Attack Ends').map(x => x.body);
    return { atx: !!tx.atx, wae }; });
  await p.evaluate(() => { const T = window.__ts; document.querySelector('[data-act=cancelmode]')?.click(); }); await W(200);
  r.cleared = await p.evaluate(() => window.__ts.inst('s0-X').atx);
  r.raid = await p.evaluate(() => { const T = window.__ts; T.applyFx2('s0', { k: 'attackwith', sup: true, other: true, w: '', bonus: { p: 0 } }, 's0-X', 'Nite Owl', 's0-NO'); const v = T.kwNum(T.def(T.inst('s0-X')), 'Raid'); document.querySelector('[data-act=cancelmode]')?.click(); return v; });
  // AI bot uses Support when it plays the unit
  r.ai = await p.evaluate(async () => { const T = window.__ts; const a = V('Ground', 5); const e = V('Ground', 2);
    T.sp('s1', { cards: { 's1-A': { c: a.id, z: 'ground', k: T.nk(), ex: false, d: 0 }, 's1-BL': { c: F('Blurrg').id, z: 'ground', k: T.nk(), ex: true, d: 0 } } });
    T.sp('s0', { cards: { 's0-E': { c: e.id, z: 'ground', k: T.nk(), ex: false, d: 0 }, 's0-CT': { z: 'gone' }, 's0-X': { z: 'gone' }, 's0-TH': { z: 'gone' } } });
    T.mp({ active: 's1' }); T.withSeat('s1', () => T.fire([{ src: 's1-BL', n: 'Blurrg', lab: 'Support', body: 'Attack with another unit. It gains this unit’s other abilities for this attack.' }], 's1'));
    await new Promise(r => setTimeout(r, 2500)); return { attacker: T.inst('s1-A').ex, enemy: T.inst('s0-E').z, base0: T.inst(T.baseOf('s0')).d, atx: T.inst('s1-A').atx || null }; });
  r.log = await p.evaluate(() => Object.values(window.__ts.GAME.log?.e || {}).sort((a, b) => a[0] - b[0]).slice(-10).map(x => x[2]));
  r.errs = errs; console.log(JSON.stringify(r, null, 1)); await b.close(); })();

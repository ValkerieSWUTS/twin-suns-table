const { chromium } = require('playwright-core');
(async () => { const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const p = await b.newPage({ viewport: { width: 1500, height: 1000 } }); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.dismiss());
  await p.goto('http://127.0.0.1:8123/index.html#solo'); await p.waitForSelector('#sdeck'); await p.waitForTimeout(500);
  await p.selectOption('#sn', '1'); await p.selectOption('#sai', 'normal'); await p.click('[data-act=solo]'); await p.waitForTimeout(1500);
  const W = ms => p.waitForTimeout(ms); const r = {};
  await p.evaluate(() => { const T = window.__ts, C = T.CARDS; window.F = (n, s) => C.find(c => c.n === n && (!s || c.s === s));
    window.CLR = () => { for (const s of ['s0', 's1']) { const old = {}; for (const i in T.GAME.seats[s].cards) if (!['base', 'leader'].includes(T.GAME.seats[s].cards[i].z)) old[i] = { z: 'gone' }; T.sp(s, { cards: old, deck: [] }); } };
    window.PUT = (s, id, c, z, extra = {}) => T.sp(s, { cards: { [id]: { c: c.id, z, k: T.nk(), ex: false, d: 0, ...extra } } });
    window.RES = (s, n) => { const g = C.find(c => c.t === 'Unit' && !c.tx); const cards = {}; for (let i = 0; i < n; i++) cards[s + '-r' + i] = { c: g.id, z: 'resource', k: T.nk(), ex: false }; T.sp(s, { cards }); };
    CLR(); T.mp({ phase: 'action', round: 1, active: 's0', status: 'playing', acted: null, disc: null, dph: null }); });
  await W(300);
  // 1. self reductions
  r.self = await p.evaluate(() => { const T = window.__ts, C = T.CARDS; const o = {};
    const cc = F('Moff Gideon', 'Cold Calling'); PUT('s0', 's0-CC', cc, 'hand'); const imp = C.find(c => c.t === 'Unit' && (c.tr || []).includes('Imperial') && !c.tx && (c.ar || []).includes('Ground')); PUT('s0', 's0-IM', imp, 'ground');
    o.coldBefore = T.costOf('s0', T.def(T.inst('s0-CC')), 's0-CC'); T.defeat('s0-IM'); o.coldAfter = T.costOf('s0', T.def(T.inst('s0-CC')), 's0-CC'); o.why = T.discInfo('s0', T.def(T.inst('s0-CC')), 's0-CC').why;
    const enc = F('Encircle'); PUT('s0', 's0-EN', enc, 'hand'); o.encircle0 = T.costOf('s0', T.def(T.inst('s0-EN')), 's0-EN'); PUT('s0', 's0-U1', C.find(c => c.t === 'Unit' && !c.tx), 'ground'); PUT('s0', 's0-U2', C.find(c => c.t === 'Unit' && !c.tx), 'ground'); o.encircle2 = T.costOf('s0', T.def(T.inst('s0-EN')), 's0-EN'); o.encPrinted = enc.c;
    const ag = F('Aggrocrab'); PUT('s0', 's0-AG', ag, 'hand'); T.mp({ init: 's1' }); o.aggroNoInit = T.costOf('s0', T.def(T.inst('s0-AG')), 's0-AG'); T.mp({ init: 's0' }); o.aggroInit = T.costOf('s0', T.def(T.inst('s0-AG')), 's0-AG');
    return o; });
  await W(300);
  // 2. Moff Gideon Indomitable Warlord action window (human)
  await p.evaluate(() => { CLR(); RES('s0', 8); const T = window.__ts, C = T.CARDS; T.mp({ dph: null, disc: null, acted: null, active: 's0' }); window.UNIT = C.find(c => c.t === 'Unit' && !c.tx && c.c === 3 && !(c.as || []).length) || C.find(c => c.t === 'Unit' && !c.tx && c.c === 3); PUT('s0', 's0-H1', UNIT, 'hand'); });
  await W(200);
  r.noDefeat = await p.evaluate(async () => { const T = window.__ts; T.fire([{ src: 's0-LD', n: 'Moff Gideon', lab: 'Action', body: 'If a friendly Imperial unit was defeated this phase, play a unit from your hand. It costs{cost_1}less.' }], 's0'); await new Promise(r => setTimeout(r, 400)); return { ann: document.querySelector('.ann')?.innerText.replace(/\s+/g, ' '), wins: T.openWins('s0').length, trig: document.querySelector('.trig')?.innerText.replace(/\s+/g, ' ').slice(0, 120) }; });
  await p.evaluate(() => document.querySelectorAll('.trig button').forEach(x => { if (/Apply|Skip/.test(x.textContent)) x.click(); })); await p.click('[data-act=ann-ok]').catch(() => {}); await W(300);
  r.withDefeat = await p.evaluate(async () => { const T = window.__ts, C = T.CARDS; const imp = C.find(c => c.t === 'Unit' && (c.tr || []).includes('Imperial') && !c.tx); PUT('s0', 's0-I2', imp, 'ground'); T.defeat('s0-I2'); await new Promise(r => setTimeout(r, 200));
    T.fire([{ src: 's0-LD', n: 'Moff Gideon', lab: 'Action', body: 'If a friendly Imperial unit was defeated this phase, play a unit from your hand. It costs{cost_1}less.' }], 's0'); await new Promise(r => setTimeout(r, 500));
    return { trig: document.querySelector('.trig')?.innerText.replace(/\s+/g, ' ').slice(0, 160), ann: document.querySelector('.ann')?.innerText.replace(/\s+/g, ' '), wins: JSON.stringify(T.openWins('s0')), cost: T.costOf('s0', T.def(T.inst('s0-H1')), 's0-H1'), printed: UNIT.c }; });
  await p.evaluate(() => document.querySelectorAll('.trig button').forEach(x => { if (/Apply|Do it|Resolve/.test(x.textContent)) x.click(); })); await W(400);
  r.afterApply = await p.evaluate(() => ({ wins: window.__ts.openWins('s0').length, cost: window.__ts.costOf('s0', window.__ts.def(window.__ts.inst('s0-H1')), 's0-H1') }));
  await p.click('[data-act=ann-ok]').catch(() => {});
  await p.hover('.hand .cd[data-i="s0-H1"]'); await W(300); r.hmenu = await p.evaluate(() => document.querySelector('#hmenu')?.hidden ? 'hidden' : document.querySelector('#hmenu').innerText.replace(/\s+/g, ' '));
  await p.evaluate(() => document.querySelector('#hmenu [data-act=hplay]')?.click()); await W(500);
  r.played = await p.evaluate(() => { const T = window.__ts; return { z: T.inst('s0-H1').z, wins: T.openWins('s0').length, ready: T.readyRes('s0').length }; });
  for (let i = 0; i < 4; i++) { await p.evaluate(() => document.querySelectorAll('.trig button').forEach(x => { if (/Skip|Done/.test(x.textContent)) x.click(); })); await W(300); }
  await W(1800); r.autoEnd = await p.evaluate(() => window.__ts.GAME.meta.active);
  // 3. Han Solo rider + 4. bot plays from a window
  r.han = await p.evaluate(async () => { const T = window.__ts, C = T.CARDS; CLR(); RES('s1', 8); T.mp({ active: 's1', disc: null }); const u = C.find(c => c.t === 'Unit' && !c.tx && c.h >= 4 && c.c <= 5); PUT('s1', 's1-HU', u, 'hand');
    T.withSeat('s1', () => T.fire([{ src: 's1-LD', n: 'Han Solo', lab: 'Action', body: 'Play a unit from your hand. It costs{cost_1}less. Deal 2 damage to it.' }], 's1')); await new Promise(r => setTimeout(r, 1500)); const x = T.inst('s1-HU'); return { z: x.z, d: x.d, printed: u.c, readyLeft: T.readyRes('s1').length }; });
  // 5. phase window (Tranquility)
  r.tranq = await p.evaluate(async () => { const T = window.__ts, C = T.CARDS; T.mp({ active: 's0', disc: null }); const rep = C.find(c => c.t === 'Unit' && (c.tr || []).includes('Republic') && !c.tx); PUT('s0', 's0-RP', rep, 'hand'); const before = T.costOf('s0', T.def(T.inst('s0-RP')), 's0-RP');
    T.fire([{ src: 's0-TQ', n: 'Tranquility', lab: 'On Attack', body: 'Each of the next 3 Republic cards you play this phase costs{cost_1}less.' }], 's0'); await new Promise(r => setTimeout(r, 500)); return { before, after: T.costOf('s0', T.def(T.inst('s0-RP')), 's0-RP'), wins: JSON.stringify(T.openWins('s0').map(w => [w.left, w.n, w.until])) }; });
  r.log = await p.evaluate(() => Object.values(window.__ts.GAME.log?.e || {}).sort((a, b) => a[0] - b[0]).slice(-12).map(x => x[2]));
  r.errs = errs; console.log(JSON.stringify(r, null, 1)); await b.close(); })();

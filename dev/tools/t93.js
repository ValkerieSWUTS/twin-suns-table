// playing cards by drag and drop, with a real mouse (2026-12-28): arenas, attach limits, pilots, payment, wrong turn/phase
const { chromium } = require('playwright-core');
(async () => { const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const p = await b.newPage({ viewport: { width: 1500, height: 1500 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const ok = (n, v, x) => console.log((v ? 'ok   ' : 'FAIL ') + n + (v ? '' : ' ' + JSON.stringify(x)));
  await p.goto((process.env.TSURL || 'http://127.0.0.1:8123') + '/index.html#solo'); await p.waitForSelector('#sdeck'); await p.selectOption('#sn', '1'); await p.click('[data-act=solo]'); await p.waitForTimeout(1500);
  await p.evaluate(() => { const T = window.T = window.__ts, C = T.CARDS; T.AIS.paused = true; T.hold = true; const has = (c, t) => (c.tr || []).some(q => q.toLowerCase() === t); const U = ar => C.filter(c => c.t === 'Unit' && (c.ar || []).includes(ar) && !c.tx && !c.ax); const N = n => C.find(c => c.n === n && c.t !== 'Leader');
    window.K = { g: U('Ground').find(c => !has(c, 'vehicle') && !has(c, 'force') && c.c > 1), gv: U('Ground').find(c => has(c, 'vehicle')), s: U('Space').find(c => has(c, 'vehicle')), force: C.find(c => c.t === 'Unit' && has(c, 'force') && !has(c, 'vehicle') && (c.ar || []).includes('Ground')), turret: N('Dorsal Turret'), saber: N("Luke's Lightsaber"), holo: N('Jedi Holocron'), prow: N('Nimble Prowess'), any: N('Academy Training') || C.find(c => c.t === 'Upgrade' && !/Attach to|Fortify/.test(c.tx || '')), fort: C.find(c => c.t === 'Upgrade' && /(^|\n)Fortify\b/.test(c.tx || '')), pilG: C.find(c => c.t === 'Unit' && (c.kw || []).includes('Piloting') && (c.ar || []).includes('Ground')), ev: C.find(c => c.t === 'Event') };
    window.SETUP = (hand, o = {}) => { for (const s in T.GAME.seats) { const old = {}; for (const i in T.GAME.seats[s].cards) if (!['base', 'leader'].includes(T.GAME.seats[s].cards[i].z)) old[i] = { z: 'gone' }; T.sp(s, { cards: old, deck: [], credits: 0 }); }
      T.mp({ phase: 'action', round: 1, active: 's0', status: 'playing', acted: null, trig: null, patk: null, ann: null, cpick: null, disc: null }); const put = (s, id, c, z) => T.sp(s, { cards: { [id]: { c: c.id, z, k: T.nk(), ex: false, d: 0, at: null, pil: null } } });
      put('s0', 's0-ng', K.g, 'ground'); put('s0', 's0-ngv', K.gv, 'ground'); put('s0', 's0-ns', K.s, 'space'); put('s0', 's0-nf', K.force, 'ground'); put('s1', 's1-ng', K.g, 'ground'); put('s1', 's1-ns', K.s, 'space');
      put('s0', 's0-h', K[hand], 'hand'); for (let i = 0; i < (o.res ?? 20); i++) put('s0', 's0-r' + i, K.g, 'resource'); if (o.cred) T.sp('s0', { credits: o.cred }); if (o.mp) T.mp(o.mp); };
    window.ST = () => { const c = T.GAME.seats.s0.cards, h = c['s0-h']; return { z: h.z, at: h.at, ctrl: h.ctrl || null, paid: Object.keys(c).filter(i => /^s0-r\d/.test(i) && c[i].ex).length, toast: document.querySelector('#toast').hidden ? '' : document.querySelector('#toast').textContent, modal: document.querySelector('#modal').hidden ? '' : document.querySelector('#modal').innerText, pop: !!document.querySelector('.detpop') }; }; });
  const zn = (s, z) => `.zone[data-drop="${z}"][data-seat="${s}"]`, cd = i => `.cd[data-i="${i}"]`; let glow, zoom;
  const drag = async (hand, sel, o) => { await p.evaluate(([h, o]) => { document.querySelector('#toast').hidden = true; SETUP(h, o); }, [hand, o || {}]); await p.waitForTimeout(350); const A = await p.locator(cd('s0-h')).boundingBox(), B = await p.locator(sel).first().boundingBox(); const bx = /zone/.test(sel) ? B.x + B.width - 30 : B.x + B.width / 2;
    await p.mouse.move(A.x + A.width / 2, A.y + A.height / 2); await p.mouse.down(); await p.mouse.move(A.x + A.width / 2 + 9, A.y + A.height / 2 - 9, { steps: 3 }); await p.mouse.move(bx, B.y + B.height / 2, { steps: 6 }); await p.waitForTimeout(80);
    glow = await p.evaluate(() => [...document.querySelectorAll('.zone.glow-zone')].map(e => e.dataset.seat + e.dataset.drop).concat([...document.querySelectorAll('.cd.glow-ok')].map(e => e.dataset.i)).sort().join()); zoom = await p.evaluate(() => !document.querySelector('#zoom').hidden); if (o?.shot) await p.screenshot({ path: o.shot }); await p.mouse.up(); await p.waitForTimeout(350); return p.evaluate(() => ST()); };
  const cost = (h, t) => p.evaluate(([h, t]) => t ? T.costOf0('s0', K[h], 's0-h', t) : T.costOf('s0', K[h], 's0-h'), [h, t]); let r;
  // units
  r = await drag('g', zn('s0', 'ground'), { shot: '/tmp/t93-unit.png' }); ok('ground unit into my ground arena is played and paid', r.z === 'ground' && r.paid === await cost('g'), r); ok('only my ground arena glows', glow === 's0ground', glow);
  ok('the big preview doesn’t cover the board during a drag', zoom === false, zoom);
  r = await drag('s', zn('s0', 'space')); ok('space unit into my space arena', r.z === 'space' && r.paid > 0, r); ok('only my space arena glows', glow === 's0space', glow);
  r = await drag('g', cd('s0-ng')); ok('dropped on a card in the right arena counts as the arena', r.z === 'ground', r);
  r = await drag('g', zn('s0', 'space')); ok('ground unit into space is refused, nothing paid', r.z === 'hand' && !r.paid && /ground unit/.test(r.toast), r);
  r = await drag('s', zn('s0', 'ground')); ok('space unit into ground is refused', r.z === 'hand' && !r.paid && /space unit/.test(r.toast), r);
  r = await drag('g', zn('s1', 'ground')); ok('an opponent’s arena is refused', r.z === 'hand' && !r.paid && /own ground/.test(r.toast), r);
  r = await drag('g', zn('s0', 'ground'), { res: 0 }); ok('too few resources: refused with the cost', r.z === 'hand' && /You need/.test(r.toast) && glow === '', [r, glow]);
  r = await drag('g', zn('s0', 'ground'), { mp: { active: 's1' } }); ok('not my turn: refused', r.z === 'hand' && /turn/.test(r.toast) && glow === '', r);
  r = await drag('g', zn('s0', 'ground'), { mp: { phase: 'regroup' } }); ok('regroup phase: refused', r.z === 'hand' && /action phase/.test(r.toast), r);
  // payment question
  r = await drag('g', zn('s0', 'ground'), { cred: 1 }); ok('with a Credit token the payment question opens first', r.z === 'hand' && /Credit/.test(r.modal), r); await p.locator('#modal [data-act=credgo]').last().click(); await p.waitForTimeout(300); const c2 = await p.evaluate(() => ({ ...ST(), cr: T.GAME.seats.s0.credits })); ok('then the card is played with the Credit', c2.z === 'ground' && c2.cr === 0 && c2.paid === await cost('g') - 1, c2);
  r = await drag('any', cd('s0-ng'), { cred: 1 }); await p.locator('#modal [data-act=credgo]').first().click(); await p.waitForTimeout(300); r = await p.evaluate(() => ST()); ok('an upgrade attaches to the drop target after the payment question', r.at === 's0-ng', r);
  // upgrades
  r = await drag('turret', cd('s0-ns'), { shot: '/tmp/t93-upg.png' }); ok('Vehicle upgrade onto a Vehicle, paid, no pop-up', r.z === 'up' && r.at === 's0-ns' && r.paid === await cost('turret', 's0-ns') && !r.pop && !r.toast, r); ok('only Vehicles glow', glow === 's0-ngv,s0-ns,s1-ns', glow);
  r = await drag('turret', cd('s0-ng'), { shot: '/tmp/t93-no.png' }); ok('Vehicle upgrade onto a non-Vehicle is refused, nothing paid', r.z === 'hand' && !r.paid && /Vehicle/.test(r.toast), r);
  r = await drag('saber', cd('s0-ns')); ok('non-Vehicle upgrade onto a Vehicle is refused', r.z === 'hand' && !r.paid, r);
  r = await drag('saber', cd('s0-ng')); ok('non-Vehicle upgrade onto a non-Vehicle', r.at === 's0-ng', r);
  r = await drag('holo', cd('s0-ng')); ok('Force upgrade onto a non-Force unit is refused', r.z === 'hand' && !r.paid && /Force/.test(r.toast), r);
  r = await drag('holo', cd('s0-nf')); ok('Force upgrade onto a Force unit', r.at === 's0-nf', r);
  r = await drag('prow', cd('s1-ng')); ok('friendly-only upgrade onto an enemy unit is refused', r.z === 'hand' && !r.paid, r);
  r = await drag('any', cd('s1-ng')); ok('an unlimited upgrade may go on an enemy unit', r.at === 's1-ng', r);
  r = await drag('any', zn('s0', 'ground')); ok('upgrade on empty arena space is refused', r.z === 'hand' && !r.paid && /drop it on a unit/.test(r.toast), r);
  r = await drag('any', cd('s0-ng'), { res: 0 }); ok('upgrade without resources is refused', r.z === 'hand' && /You need/.test(r.toast), r);
  const base = await p.evaluate(() => Object.keys(T.GAME.seats.s0.cards).find(i => T.GAME.seats.s0.cards[i].z === 'base'));
  r = await drag('fort', cd(base)); ok('Fortify upgrade onto my base', r.at === base, r); ok('only my base glows', glow === base, glow);
  r = await drag('fort', cd('s0-ng')); ok('Fortify upgrade onto a unit is refused', r.z === 'hand' && !r.paid, r);
  r = await drag('any', cd(base)); ok('normal upgrade onto a base is refused', r.z === 'hand' && !r.paid, r);
  // pilots
  r = await drag('pilG', cd('s0-ns')); ok('ground pilot onto my space Vehicle becomes its pilot', r.z === 'up' && r.at === 's0-ns' && r.paid > 0, r);
  r = await drag('pilG', cd('s0-ngv')); ok('pilot onto a Vehicle in its own arena asks which way', r.z === 'hand' && /How do you want to play/.test(r.modal), r); await p.locator('[data-act=dragunit]').click(); await p.waitForTimeout(300); r = await p.evaluate(() => ST()); ok('… as a unit', r.z === 'ground' && r.paid > 0, r);
  r = await drag('pilG', cd('s0-ngv')); await p.locator('[data-act=dragpilot]').click(); await p.waitForTimeout(300); r = await p.evaluate(() => ST()); ok('… or as a pilot', r.at === 's0-ngv', r);
  r = await drag('pilG', cd('s1-ns')); ok('pilot onto an enemy Vehicle is refused', r.z === 'hand' && !r.paid, r);
  r = await drag('ev', zn('s0', 'ground')); ok('event into an arena is refused with a hint', r.z === 'hand' && /Click it/.test(r.toast), r);
  // a redraw in mid-drag, then letting go on nothing, leaves no glow behind
  await p.evaluate(() => SETUP('g')); await p.waitForTimeout(350); const A = await p.locator(cd('s0-h')).boundingBox(); await p.mouse.move(A.x + 40, A.y + 40); await p.mouse.down(); await p.mouse.move(A.x + 60, A.y + 20, { steps: 4 }); await p.evaluate(() => T.mp({ round: 2 })); await p.waitForTimeout(200); await p.mouse.move(1300, 1300, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(300);
  ok('no glow left after a redraw during a drag', await p.evaluate(() => !document.querySelector('.glow-zone,.drop,.nodrop')));
  // auto-end: with hold off the turn passes after a dragged unit
  await drag('g', zn('s0', 'ground')); await p.waitForTimeout(1800); ok('a dragged card counts as the action, so the turn moves on', await p.evaluate(() => T.GAME.meta.active !== 's0'), await p.evaluate(() => T.GAME.meta.active));
  ok('no page errors', !errs.length, errs); await b.close(); })().catch(e => { console.log('THROW ' + e.message); process.exit(1); });

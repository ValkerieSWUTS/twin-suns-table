// setup resourcing: mulligan, resource 2 once, no extra draw/resource until regroup (human UI + bots)
const { chromium } = require('/root/tools/node_modules/playwright-core');
const URL = process.env.TSURL || 'http://127.0.0.1:8123';
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1400, height: 1000 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { localStorage.setItem('ts-aispeed', '40'); });
  await p.goto(URL + '/index.html#solo'); await p.waitForSelector('#sdeck'); await p.waitForTimeout(400);
  await p.selectOption('#sn', '3'); await p.selectOption('#sai', 'hard');
  await p.selectOption('#sdeck', 'sample-master-and-apprentice');
  for (let i = 0; i < 2; i++) await p.selectOption('#sdd' + i, 'sample-master-and-apprentice');
  await p.click('[data-act=solo]'); await p.waitForTimeout(2500);
  const out = []; const ok = (c, m) => out.push((c ? 'ok ' : 'FAIL ') + m);
  const S = () => p.evaluate(() => { const T = window.__ts, G = T.GAME; return { ph: G.meta.phase, r: G.meta.round, s: Object.fromEntries(G.meta.order.map(s => [s, { res: T.resCount(s).all, hand: T.zoneList(s, 'hand').length, deck: (G.seats[s].deck || []).length, setup: G.seats[s].setup, mull: G.seats[s].mull }])) }; });
  let st = await S();
  ok(st.s.s1.res === 2 && st.s.s2.res === 2 && st.s.s1.setup === 2, 'bots resource exactly 2 at setup ' + JSON.stringify([st.s.s1, st.s.s2]));
  // a bot that mulligans: force a hand of 5+ cost cards so the AI mulligans, then check it resources 2 once
  for (let k = 0; k < 3; k++) { const r = await p.evaluate(async () => { const T = window.__ts, G = T.GAME, s = 's2'; const cards = {};
      for (const i of [...T.zoneList(s, 'resource'), ...T.zoneList(s, 'hand')]) cards[i] = { z: 'deck' };
      const deck = [...new Set([...(G.seats[s].deck || []), ...Object.keys(cards)])]; const dear = deck.filter(i => (T.def(T.inst(i)).c || 0) >= 5).slice(0, 6);
      for (const i of dear) cards[i] = { z: 'hand' };
      T.sp(s, { cards, deck: deck.filter(i => !dear.includes(i)), mull: false, setup: 0 }); T.sp(s, { setup: 1 }); await new Promise(r => setTimeout(r, 600));
      return { res: T.resCount(s).all, hand: T.zoneList(s, 'hand').length, mull: G.seats[s].mull, setup: G.seats[s].setup }; });
    ok(r.mull && r.res === 2 && r.hand === 4 && r.setup === 2, 'bot that mulligans resources 2, not 4 ' + JSON.stringify(r)); }
  // human: mulligan
  await p.click('[data-act=mull]'); await p.waitForTimeout(300); st = await S();
  ok(st.s.s0.mull && st.s.s0.hand === 6 && st.s.s0.res === 0, 'human mulligan gives a new 6');
  ok(!(await p.$('[data-act=mull]')), 'mulligan button gone after a mulligan');
  // drawing at setup is blocked (deck modal Draw…)
  await p.evaluate(() => { const T = window.__ts; }); 
  await p.click('.pile[data-act=deck][data-s=s0]'); await p.waitForTimeout(200); await p.fill('#nn', '2'); await p.click('[data-act=m-drawn]'); await p.waitForTimeout(200); st = await S();
  ok(st.s.s0.hand === 6, 'manual Draw 2 blocked at setup');
  // resource 2 through the Setup panel
  const hand = await p.evaluate(() => window.__ts.zoneList('s0', 'hand'));
  await p.click(`.hand .cd[data-i="${hand[0]}"]`); await p.click(`.hand .cd[data-i="${hand[1]}"]`); await p.waitForTimeout(150);
  await p.click('[data-act=rselgo]'); await p.waitForTimeout(400); st = await S();
  ok(st.s.s0.res === 2 && st.s.s0.hand === 4, 'human resources 2 from the new hand ' + JSON.stringify(st.s.s0));
  ok(st.ph === 'action' && st.r === 1, 'game moves to round 1 action phase ' + st.ph + st.r);
  // now try every manual way to resource from hand / draw during round 1
  const h2 = await p.evaluate(() => window.__ts.zoneList('s0', 'hand'));
  const blk = await p.evaluate(() => [window.__ts.resBlock('s0', 'hand'), window.__ts.drawBlock('s0')]);
  ok(!!blk[0], 'resBlock in action phase: ' + blk[0]);
  // drag hand card onto resources
  await p.dragAndDrop(`.hand .cd[data-i="${h2[0]}"]`, '.res[data-drop=resource][data-seat=s0]').catch(e => out.push('drag err ' + e.message.slice(0, 80)));
  await p.waitForTimeout(300); st = await S();
  ok(st.s.s0.res === 2 && st.s.s0.hand === 4, 'drag hand → resources blocked in round 1 ' + JSON.stringify(st.s.s0));
  // deck modal: Resource top card
  await p.click('.pile[data-act=deck][data-s=s0]'); await p.waitForTimeout(200);
  const rt = await p.$('[data-act=m-restop]'); if (rt) { await rt.click(); await p.waitForTimeout(200); } else await p.keyboard.press('Escape');
  st = await S(); ok(st.s.s0.res === 3, 'Resource top card stays open in the action phase for card text: ' + st.s.s0.res);
  // a card ability still resources (Resupply-style fx)
  const r0 = st.s.s0.res;
  await p.evaluate(() => { const T = window.__ts; const tp = T.GAME.seats.s0.deck[0]; T.moveTo(tp, 'resource', { ex: true }); });
  st = await S(); ok(st.s.s0.res === r0 + 1, 'card ability resourcing still works');
  // regroup: 1 resource after Draw 2, not twice
  await p.evaluate(() => { const T = window.__ts; T.mp({ phase: 'regroup' }); for (const s of T.GAME.meta.order) T.sp(s, { regroup: s !== 's0', passed: true }); });
  await p.waitForTimeout(300);
  const blk2 = await p.evaluate(() => window.__ts.resBlock('s0', 'hand')); ok(!!blk2, 'regroup before Draw 2 blocks resourcing: ' + blk2);
  await p.click('[data-act=rgdraw]'); await p.waitForTimeout(200); st = await S(); const hR = st.s.s0.hand, resR = st.s.s0.res;
  const h3 = await p.evaluate(() => window.__ts.zoneList('s0', 'hand'));
  await p.dragAndDrop(`.hand .cd[data-i="${h3[0]}"]`, '.res[data-drop=resource][data-seat=s0]'); await p.waitForTimeout(300);
  await p.dragAndDrop(`.hand .cd[data-i="${h3[1]}"]`, '.res[data-drop=resource][data-seat=s0]'); await p.waitForTimeout(300);
  st = await S(); ok(st.s.s0.res === resR + 1 && st.s.s0.hand === hR - 1, 'regroup: only 1 manual resource ' + JSON.stringify(st.s.s0));
  ok(!(await p.$('[data-act=rgres]')), 'Resource button gone after resourcing in regroup');
  ok(!errs.length, 'no page errors ' + errs.join(' | ').slice(0, 300));
  console.log(out.join('\n')); console.log(`t76 ${out.filter(x => x.startsWith('ok')).length} of ${out.length}`);
  await b.close();
})();

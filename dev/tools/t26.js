const { chromium } = require('playwright-core');
(async () => { const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const p = await b.newPage({ viewport: { width: 1500, height: 1000 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:8123/index.html#solo'); await p.waitForSelector('#sdeck'); await p.waitForTimeout(500);
  await p.selectOption('#sn', '1'); await p.selectOption('#sai', 'normal'); await p.click('[data-act=solo]'); await p.waitForTimeout(1500);
  await p.evaluate(() => { const T = window.__ts, C = T.CARDS; const F = (n, s) => C.find(c => c.n === n && (!s || c.s === s));
    const g = C.find(c => c.t === 'Unit' && (c.ar || []).includes('Ground') && !c.tx && c.c <= 2);
    const lp = F('Lom Pyke'), sm = F('Sly Moore', 'Witness to Power'), arm = F('The Armorer', 'Steel Shapes Us'), up = C.find(c => c.t === 'Upgrade' && c.c === 2 && !(c.as||[]).length) || F('Academy Training');
    const old = {}; for (const i in T.GAME.seats.s0.cards) old[i] = { z: 'gone' }; T.sp('s0', { cards: old, deck: [] });
    const cards = { 's0-LD': { c: arm.id, z: 'leader', k: T.nk(), side: 'L' }, 's0-LP': { c: lp.id, z: 'resource', k: T.nk(), ex: false }, 's0-SM': { c: sm.id, z: 'resource', k: T.nk(), ex: false }, 's0-UP': { c: up.id, z: 'resource', k: T.nk(), ex: false } };
    for (let i = 0; i < 9; i++) cards['s0-r' + i] = { c: g.id, z: 'resource', k: T.nk(), ex: false };
    const deck = []; for (let i = 0; i < 6; i++) { cards['s0-d' + i] = { c: g.id, z: 'deck', k: T.nk() }; deck.push('s0-d' + i); }
    T.sp('s0', { cards, deck }); T.mp({ phase: 'action', round: 1, active: 's0', status: 'playing' }); window.__up = up.n; });
  await p.waitForTimeout(300);
  const st = () => p.evaluate(() => { const T = window.__ts; const r = T.resCount('s0'); return { res: r.all + '/' + r.ready + 'ready', LP: T.inst('s0-LP').z + (T.inst('s0-LP').ex ? '/ex' : ''), SM: T.inst('s0-SM').z, UP: T.inst('s0-UP').z + (T.inst('s0-UP').at ? '@' + T.inst('s0-UP').at : ''), deck: T.GAME.seats.s0.deck.length, d0: T.inst('s0-d0').z + (T.inst('s0-d0').ex ? '/ex' : ''), plays: ['s0-LP', 's0-SM', 's0-UP'].map(i => T.resPlays(i).map(o => o.label + o.cost).join('|')) }; });
  const out = { upName: await p.evaluate(() => window.__up), start: await st() };
  out.badge = await p.$eval('.res .resplayable', e => e.innerText).catch(() => null);
  await p.click('.res[data-s="s0"]'); await p.waitForTimeout(300); await p.screenshot({ path: '/root/tools/res1.png' });
  out.listButtons = await p.$$eval('[data-act=m-resplay]', e => e.map(x => x.dataset.i + ':' + x.innerText));
  await p.click('[data-act=m-resplay][data-i="s0-LP"]'); await p.waitForTimeout(600); await p.click('[data-act=ann-ok]').catch(() => {}); out.afterSmuggle = await st();
  await p.evaluate(() => { const T = window.__ts; T.setCard('s0-LP', { ex: false }); for (const i of Object.keys(T.GAME.seats.s0.cards)) if (T.inst(i).z === 'resource') T.setCard(i, { ex: false }); });
  // deploy The Armorer: Plot window opens
  await p.evaluate(() => window.__ts.deployLeader('s0-LD')); await p.waitForTimeout(500); out.plotAnn = await p.$eval('.ann', e => e.innerText.replace(/\s+/g, ' ')).catch(() => null); await p.click('[data-act=ann-ok]').catch(() => {});
  out.afterDeploy = await st();
  await p.click('.res[data-s="s0"]'); await p.waitForTimeout(300); await p.click('[data-act=m-resplay][data-i="s0-SM"]'); await p.waitForTimeout(600); await p.click('[data-act=ann-ok]').catch(() => {}); out.afterPlot = await st();
  // Armorer's leader ability is on the leader side only; simulate its Action effect text
  await p.evaluate(() => { const T = window.__ts; T.fire([{ src: 's0-LD', n: 'The Armorer', lab: 'Action', body: 'Play an upgrade from your resources on a unit that entered play this phase (paying its cost). If you do, resource the top card of your deck.' }], 's0'); }); await p.waitForTimeout(400);
  await p.click('.trig [data-act=trig-skip]').catch(() => {}); await p.waitForTimeout(300);
  out.armPanel = await p.$eval('.trig', e => e.innerText.replace(/\s+/g, ' ').slice(0, 200)).catch(() => null);
  out.preArm = await st(); await p.click('.trig [data-act=trig-apply]', { timeout: 3000 }).catch(() => {}); await p.waitForTimeout(400); out.armAnn = await p.$eval('.ann', e => e.innerText.replace(/\s+/g, ' ')).catch(() => null); await p.click('[data-act=ann-ok]').catch(() => {}); out.afterArmor = await st();
  await p.click('.res[data-s="s0"]'); await p.waitForTimeout(300); out.listUp = await p.$$eval('[data-act=m-resplay]', e => e.map(x => x.dataset.i + ':' + x.innerText)); await p.click('[data-act=m-resplay][data-i="s0-UP"]', { timeout: 3000 }).catch(() => {}); await p.waitForTimeout(500);
  out.glow = await p.$$eval('.glow-ok', e => e.map(x => x.dataset.i)); await p.click('.cd[data-i="s0-SM"]', { timeout: 3000 }).catch(() => {}); await p.waitForTimeout(500); out.afterUpgrade = await st();
  out.log = await p.evaluate(() => Object.values(window.__ts.GAME.log?.e || {}).sort((a, b) => a[0] - b[0]).slice(-8).map(x => x[2]));
  out.errs = errs; console.log(JSON.stringify(out, null, 1)); await b.close(); })();

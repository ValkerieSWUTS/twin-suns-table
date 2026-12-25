const { chromium } = require('playwright-core');
async function setup(b, ai) {
  const p = await b.newPage({ viewport: { width: 1500, height: 1000 } }); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto('http://127.0.0.1:8123/index.html#solo'); await p.waitForSelector('#sdeck'); await p.waitForTimeout(500);
  await p.selectOption('#sn', '1'); await p.selectOption('#sai', ai); await p.click('[data-act=solo]'); await p.waitForTimeout(1500);
  await p.evaluate(() => { const T = window.__ts, C = T.CARDS; const F = (n, s) => C.find(c => c.n === n && (!s || c.s === s));
    const mj = F('Miraj Scintel'), po = F('Punishing One', 'Takes No Prisoners'), lt = F('Lurking TIE Phantom'), sk = F('Supreme Leader Snoke', 'Shadow Ruler');
    const g2 = C.find(c => c.t === 'Unit' && (c.ar || []).includes('Ground') && !c.tx && c.h === 2), g5 = C.find(c => c.t === 'Unit' && (c.ar || []).includes('Ground') && !c.tx && c.h >= 5), sp4 = C.find(c => c.t === 'Unit' && (c.ar || []).includes('Space') && !c.tx && c.h >= 4);
    const cards = { 's0-MJ': { c: mj.id, z: 'hand', k: T.nk() }, 's0-PO': { c: po.id, z: 'hand', k: T.nk() }, 's0-SK': { c: sk.id, z: 'hand', k: T.nk() } };
    for (let i = 0; i < 20; i++) cards['s0-r' + i] = { c: g2.id, z: 'resource', k: T.nk(), ex: false };
    T.sp('s0', { cards }); T.sp('s1', { cards: { 's1-A': { c: g2.id, z: 'ground', k: T.nk(), d: 0 }, 's1-B': { c: g5.id, z: 'ground', k: T.nk(), d: 1 }, 's1-T': { c: lt.id, z: 'space', k: T.nk(), d: 0 }, 's1-S': { c: sp4.id, z: 'space', k: T.nk(), d: 0 } } });
    T.mp({ phase: 'action', round: 1, active: 's0', status: 'playing' }); });
  await p.waitForTimeout(300); return p;
}
const st = p => p.evaluate(() => { const T = window.__ts, o = {}; for (const i of ['s1-A', 's1-B', 's1-T', 's1-S', 's0-PO', 's0-MJ']) { const x = T.inst(i); o[i] = x.z + '/d' + (x.d || 0) + (['ground', 'space'].includes(x.z) ? '/' + T.stats(i).p + '-' + T.stats(i).h : ''); } return o; });
const panel = p => p.$eval('.trig', e => e.innerText.replace(/\s+/g, ' ').slice(0, 200)).catch(() => null);
const glow = p => p.$$eval('.glow-trig', e => e.map(x => x.dataset.i));
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const out = {};
  const p = await setup(b, 'normal');
  out.start = await st(p);
  // Miraj: may deal 3 to an undamaged unit (B is damaged, T is immune to enemy abilities)
  await p.click('[data-i="s0-MJ"]'); await p.waitForTimeout(200); await p.click('[data-act=play]'); await p.waitForTimeout(500);
  out.mjPanel = await panel(p); await p.click('.trig [data-act=trig-pick]'); await p.waitForTimeout(200); out.mjTargets = await glow(p);
  await p.click('.cd[data-i="s1-S"]'); await p.waitForTimeout(500); out.afterMiraj = await st(p);
  // Punishing One: When Played deal 1 to a unit — T must not be offered
  await p.click('[data-i="s0-PO"]'); await p.waitForTimeout(200); await p.click('[data-act=play]'); await p.waitForTimeout(500);
  out.poPanel = await panel(p); await p.click('.trig [data-act=trig-pick]'); await p.waitForTimeout(200); out.poTargets = await glow(p);
  await p.click('.cd[data-i="s1-A"]'); await p.waitForTimeout(500); out.afterPO = await st(p);
  out.poRaid = await p.evaluate(() => window.__ts.kwNum ? null : null);
  // Punishing One On Attack
  await p.evaluate(() => { const T = window.__ts; T.setCard('s0-PO', { ex: false, pr: 0 }); T.mp({ active: 's0' }); }); await p.waitForTimeout(200);
  await p.evaluate(() => window.__ts.startAttack('s0-PO', 's1-S', { ap: window.__ts.stats('s0-PO').p, dp: 0 })); await p.waitForTimeout(500);
  out.poAtkPanel = await panel(p); await p.click('.trig [data-act=trig-pick]').catch(() => {}); await p.waitForTimeout(200); out.poAtkTargets = await glow(p);
  await p.click('.cd[data-i="s1-B"]').catch(() => {}); await p.waitForTimeout(800); out.afterPOatk = await st(p);
  await p.click('[data-act=ann-ok]').catch(() => {});
  // Snoke: every enemy non-leader unit gets -2/-2, A (2 HP) should be defeated, rest shrink; ends when Snoke leaves
  await p.click('[data-i="s0-SK"]'); await p.waitForTimeout(200); await p.click('[data-act=play]'); await p.waitForTimeout(800);
  out.afterSnoke = await st(p);
  out.bAura = await p.evaluate(() => window.__ts.stats('s1-B').aura);
  await p.screenshot({ path: '/root/tools/aura1.png' });
  await p.evaluate(() => window.__ts.defeat('s0-SK')); await p.waitForTimeout(500); out.afterSnokeGone = await st(p);
  // direct: phase buff & immunity checks
  out.unit = await p.evaluate(() => { const T = window.__ts; const r = {};
    r.ltDmg = T.fxTargets(T.readFx('Deal 2 damage to each enemy unit'), 's0', null).includes('s1-T');
    const e = T.readFx('Deal 1 damage to a unit and 1 damage to a different unit.'); r.chainRest = e.rest;
    r.upto = T.readFx('Deal 1 damage to each of up to 3 ground units.');
    r.orBase = T.fxTargets(T.readFx('Deal 1 damage to an enemy unit or base'), 's0', null).filter(i => T.inst(i).z === 'base').length;
    r.q = T.readFx('Deal 1 damage to a unit with 2 or more remaining HP.').q;
    return r; });
  out.errs = p.errs; console.log(JSON.stringify(out, null, 1)); await b.close();
})();

const { chromium } = require('playwright-core');
async function setup(b, extra) {
  const p = await b.newPage({ viewport: { width: 1500, height: 1000 } }); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto('http://127.0.0.1:8123/index.html#solo'); await p.waitForSelector('#sdeck'); await p.waitForTimeout(500);
  await p.selectOption('#sn', '1'); await p.selectOption('#sai', 'normal'); await p.click('[data-act=solo]'); await p.waitForTimeout(1500);
  await p.evaluate(extra => { const T = window.__ts, C = T.CARDS;
    const ch = C.find(c => c.n === 'Chopper' && c.s === 'Spectre Three' && true);
    const zb = C.find(c => c.n === 'Zeb Orrelios' || c.n === 'Zeb Orellios' ? c.s === 'Spectre Four' : false);
    const plain = C.find(c => c.t === 'Unit' && (c.ar||[]).includes('Ground') && !c.tx && (c.as||[]).length===1 && c.as[0]==='Aggression');
    const cun = C.find(c => c.t === 'Unit' && (c.ar||[]).includes('Ground') && !c.tx && (c.as||[]).includes('Cunning'));
    const big = C.find(c => c.t === 'Unit' && (c.ar||[]).includes('Ground') && !c.tx && c.h >= 7);
    const cards = { 's0-CH': { c: ch.id, z: 'hand', k: T.nk() }, 's0-ZB': { c: zb.id, z: 'hand', k: T.nk() } };
    for (let i = 0; i < 14; i++) cards['s0-r' + i] = { c: plain.id, z: 'resource', k: T.nk(), ex: false };
    if (extra) cards['s0-X'] = { c: cun.id, z: 'ground', k: T.nk(), d: 0 };
    T.sp('s0', { cards }); T.sp('s1', { cards: { 's1-B': { c: big.id, z: 'ground', k: T.nk(), d: 0 } } });
    T.mp({ phase: 'action', round: 1, active: 's0', status: 'playing' }); window.__ids = { ch: ch.id, zb: zb.id, cunAs: cun.as }; }, extra);
  await p.waitForTimeout(300); return p;
}
const st = p => p.evaluate(() => { const T = window.__ts; const c = T.inst('s0-CH'); return { chXP: c.xp || 0, chZ: c.z, bigD: T.inst('s1-B').d, trig: T.pendingTrigs().length, ann: document.querySelector('.ann')?.innerText.replace(/\s+/g,' ').slice(0,160) }; });
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const out = {};
  for (const extra of [false, true]) { const p = await setup(b, extra); const k = extra ? 'with' : 'without';
    await p.click('[data-i="s0-CH"]'); await p.waitForTimeout(200); await p.evaluate(() => document.querySelector('#hmenu [data-act=cinfo]')?.click()); await p.waitForTimeout(150); await p.click('[data-act=play]'); await p.waitForTimeout(500);
    out[k + 'Chopper'] = await st(p); await p.click('[data-act=ann-ok]').catch(()=>{}); await p.waitForTimeout(200);
    if (!extra) await p.evaluate(() => window.__ts.setCard('s0-CH', { z: 'discard' })); await p.waitForTimeout(150);
    await p.click('[data-i="s0-ZB"]'); await p.waitForTimeout(200); await p.evaluate(() => document.querySelector('#hmenu [data-act=cinfo]')?.click()); await p.waitForTimeout(150); await p.click('[data-act=play]'); await p.waitForTimeout(500);
    out[k + 'ZebPanel'] = await p.$eval('.trig', e => e.innerText.replace(/\s+/g, ' ').slice(0, 260)).catch(() => null);
    if (!extra) await p.screenshot({ path: '/root/tools/cond1.png' });
    await p.click('.trig [data-act=trig-pick]').catch(()=>{}); await p.waitForTimeout(200); await p.click('.cd[data-i="s1-B"]').catch(()=>{}); await p.waitForTimeout(400);
    out[k + 'Zeb'] = await st(p); out[k + 'Errs'] = p.errs; await p.close(); }
  // pure evaluations over the card DB
  const p = await setup(b, true);
  out.unit = await p.evaluate(() => { const T = window.__ts, C = T.CARDS; const r = {};
    for (const n of ['Kanan Jarrus', 'Whirlwind of Power', 'Planetary Bombardment', 'Ezra Bridger', 'Sabine Wren', 'Torrent', "Fett's Firespray", 'The Ghost', 'Mystic Reflection']) {
      const c = C.find(x => x.n === n && /If you control[^.]*instead/.test(x.tx || '')); if (!c) continue; const m = c.tx.match(/[^:]*If you control[^.]*instead\.?/); r[n] = T.applyConditions(c.tx.split(/\n/).find(l => /instead/.test(l)).replace(/^.*?:\s*/, ''), 's0', null); }
    let n = 0, unk = 0, unkList = []; for (const c of C) for (const m of (c.tx || '').matchAll(/If you control ((?:[^,(]|\([^)]*\))+?),/g)) { n++; if (T.evalControl('s0', m[1], null) === null) { unk++; if (unkList.length < 40) unkList.push(m[1]); } }
    r.stats = { n, unk, unkList }; return r; });
  out.errsU = p.errs; console.log(JSON.stringify(out, null, 1)); await b.close();
})();

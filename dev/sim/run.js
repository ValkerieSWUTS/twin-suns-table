// bot-only Twin Suns games with the 4 precons. usage: node run.js <startIdx> <count> <outfile>
const { chromium } = require('/root/tools/node_modules/playwright-core');
const fs = require('fs');
const DECKS = ['sample-against-the-odds', 'sample-master-and-apprentice', 'sample-blood-brothers', 'sample-aggressive-negotiations'];
const perms = []; (function p(a, l) { if (!a.length) return perms.push(l); a.forEach((x, i) => p([...a.slice(0, i), ...a.slice(i + 1)], [...l, x])); })(DECKS, []);
(async () => {
  const [start, count, outf, lvl] = [+process.argv[2] || 0, +process.argv[3] || 1, process.argv[4] || '/root/sim/out.jsonl', process.argv[5] || 'hard'];
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  for (let g = start; g < start + count; g++) {
    const order = perms[g % perms.length]; const t0 = Date.now();
    const p = await b.newPage({ viewport: { width: 1400, height: 1000 } });
    const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message.slice(0, 300))); p.on('console', m => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) errs.push('C ' + m.text().slice(0, 300)); });
    await p.addInitScript(() => { localStorage.setItem('ts-aispeed', '40'); localStorage.setItem('ts-view', JSON.stringify({ autoEnd: true })); });
    await p.goto('http://127.0.0.1:8123/index.html#solo'); await p.waitForSelector('#sdeck', { timeout: 20000 }); await p.waitForTimeout(400);
    await p.selectOption('#sn', '3'); await p.selectOption('#sai', lvl);
    await p.selectOption('#sdeck', order[0]); for (let i = 0; i < 3; i++) await p.selectOption('#sdd' + i, order[i + 1]);
    await p.evaluate(() => { window.__mkbot = setInterval(() => { const T = window.__ts; const m = T?.GAME?.meta; if (!m?.seats?.s0) return; if (!m.seats.s0.bot) { T.mp({ seats: { ...m.seats, s0: { ...m.seats.s0, bot: true, label: 'Bot 0' } } }); } if (m.phase === 'setup' && T.GAME.seats.s0.setup !== 2) { try { T.aiSetup('s0'); } catch (e) { console.error('setup ' + e.message); } } }, 200); });
    await p.click('[data-act=solo]');
    let last = '', lastT = Date.now(), stall = null, res = null;
    while (true) {
      await p.waitForTimeout(1000);
      const st = await p.evaluate(() => { const T = window.__ts, m = T.GAME?.meta; if (!m) return null; const lg = Object.keys(T.GAME.log?.e || {}).length; return { status: m.status, ph: m.phase, r: m.round, a: m.active, lg, trig: T.pendingTrigs().map(t => `${t.s} ${t.n} · ${t.lab}: ${t.body.slice(0, 120)}`), cp: m.cpick ? `${m.cpick.s}: ${m.cpick.title}` : null, patk: !!m.patk, dec: !!m.dec, mode: T.UI.mode?.kind || null }; }).catch(e => ({ err: e.message }));
      if (!st) continue;
      if (st.status === 'over') break;
      const sig = JSON.stringify([st.lg, st.ph, st.a, st.r]);
      if (sig !== last) { last = sig; lastT = Date.now(); }
      // nudge: the bots never get stuck on a human-only prompt; if a trigger or pick waits >8s, record it and clear it
      if (Date.now() - lastT > 8000) {
        stall = stall || []; stall.push(st);
        const fixed = await p.evaluate(() => { const T = window.__ts, m = T.GAME.meta; let n = 0; for (const t of T.pendingTrigs()) { T.mp({ trig: { [t.id]: null } }); n++; } if (m.cpick) { T.mp({ cpick: null, cpq: [] }); n++; } if (m.patk && !T.pendingTrigs().length) n += 0; T.AIS.timer = 0; T.aiTick(); return n; });
        lastT = Date.now();
        if (stall.length > 25) break;
      }
      if ((st.r || 0) > 30 || Date.now() - t0 > 12 * 60000) { stall = stall || []; stall.push({ timeout: true, ...st }); break; }
    }
    res = await p.evaluate(() => { const T = window.__ts, m = T.GAME.meta; const lg = Object.values(T.GAME.log?.e || {}).sort((a, b) => a[0] - b[0]).map(e => e[2]); return { result: m.result, round: m.round, seats: Object.fromEntries(Object.entries(m.seats).map(([k, v]) => [k, T.GAME.seats[k].deckName])), log: lg }; });
    const rec = { g, order, ms: Date.now() - t0, errs, stall, ...res };
    fs.appendFileSync(outf, JSON.stringify(rec) + '\n');
    console.log(g, res.result ? 'over r' + res.round : 'NOT OVER', (Date.now() - t0) / 1000 | 0, 's errs', errs.length, 'stalls', stall?.length || 0);
    await p.close();
  }
  await b.close();
})();

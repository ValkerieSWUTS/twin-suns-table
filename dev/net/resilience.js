// resilience: random latency, guest refresh, host refresh, then compare
const auto = p => p.evaluate(() => { const T = window.__ts; localStorage.setItem('ts-aispeed', '60'); window.__auto = T.GAME.view; clearInterval(window.__ai); window.__ai = setInterval(() => { const G = T.GAME; if (!G || !G.meta) return; const me = G.view, m = G.meta; try { if (m.phase === 'setup' && G.seats[me].setup === 1) T.withSeat(me, () => T.aiSetup(me)); else { T.settleTrigs(); T.aiTick(); } } catch (e) { console.error('AUTO ' + e.message); } }, 120); });
const freeze = async P => { await Promise.all(P.map(p => p.evaluate(() => { window.__auto = null; clearInterval(window.__ai); window.__ts.AIS.paused = true; }))); await P[0].waitForTimeout(1500); };
const go = P => Promise.all(P.map(async p => { await p.evaluate(() => { window.__ts.AIS.paused = false; }); await auto(p); }));
const cmp = async (P, tag) => { const f = await Promise.all(P.map(p => p.evaluate(() => { const T = window.__ts; const o = {}; const w = (x, k) => { if (x && typeof x === 'object') { for (const j in x) w(x[j], k + '.' + j); } else if (x !== null && x !== undefined) o[k] = x; }; w(T.GAME.meta, 'm'); w(T.GAME.seats, 's'); o.pend = T.NET.store.pend.length; return o; })));
  for (let i = 1; i < f.length; i++) { const d = [...new Set([...Object.keys(f[0]), ...Object.keys(f[i])])].filter(k => f[0][k] !== f[i][k]); console.log(tag, 'host vs', i, d.length, d.slice(0, 6).map(k => `${k}: ${f[0][k]} / ${f[i][k]}`).join(' ; ').slice(0, 400)); } console.log(tag, 'round', f[0]['m.round'], f[0]['m.phase'], f[0]['m.active']); };
module.exports = async ({ P, h, U, code }) => { const W = +(process.env.LEG || 12) * 1000;
  await go(P); await h.waitForTimeout(W); await freeze(P); await cmp(P, 'play');
  // a guest refreshes its page and joins again
  await P[1].reload(); await P[1].waitForSelector('[data-act=netjoin]'); await P[1].click('[data-act=netjoin]'); await P[1].waitForFunction(() => window.__ts?.GAME?.meta, null, { timeout: 15000 }); await go(P); await h.waitForTimeout(W); await freeze(P); await cmp(P, 'guest refreshed');
  // the host refreshes: the table comes back and the guests connect by themselves
  await h.waitForTimeout(4500); await h.reload(); await h.waitForFunction(() => window.__ts?.GAME?.meta, null, { timeout: 30000 }); await h.waitForFunction(n => window.__ts.NET.conns.size >= n, P.length - 1, { timeout: 40000 }); await h.waitForTimeout(1500); await cmp(P, 'host refreshed'); await go(P); await h.waitForTimeout(W); await freeze(P); await cmp(P, 'after host refresh');
  // break a guest's copy on purpose: the check puts it right
  await P[1].evaluate(() => { window.__ts.GAME.meta.round = 99; }); await h.waitForTimeout(5000); await cmp(P, 'broken copy'); };

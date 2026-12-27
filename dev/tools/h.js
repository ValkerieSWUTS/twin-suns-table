// shared harness: node h.js "<async js body>"  (helpers: T, C, F(name,sub), CLR(), PUT(s,id,card,z,extra), RES(s,n), W(ms), TR() pending triggers, PICK(i) click trig-pick then card, BTN(re))
const { chromium } = require('playwright-core');
(async () => { const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const p = await b.newPage({ viewport: { width: 1500, height: 1000 } }); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.dismiss()); p.on('console', m => { if (m.type() === 'warning' || m.type() === 'error') errs.push('console: ' + m.text()); });
  await p.goto((process.env.TSURL || 'http://127.0.0.1:8123') + '/index.html#solo'); await p.waitForSelector('#sdeck'); await p.waitForTimeout(500);
  await p.selectOption('#sn', process.env.N || '1'); await p.selectOption('#sai', 'normal'); await p.click('[data-act=solo]'); await p.waitForTimeout(1500);
  await p.evaluate(() => { const T = window.__ts, C = T.CARDS; T.hold = true; window.T = T; window.C = C; window.F = (n, s) => C.find(c => c.n === n && (!s || c.s === s));
    window.W = ms => new Promise(r => setTimeout(r, ms));
    window.CLR = () => { for (const s of Object.keys(T.GAME.seats)) { const old = {}; for (const i in T.GAME.seats[s].cards) if (!['base', 'leader'].includes(T.GAME.seats[s].cards[i].z)) old[i] = { z: 'gone' }; T.sp(s, { cards: old, deck: [] }); } T.mp({ phase: 'action', round: 1, active: 's0', status: 'playing', acted: null, disc: null, dph: null, trig: null, patk: null, ann: null }); };
    window.PUT = (s, id, c, z, extra = {}) => { T.sp(s, { cards: { [id]: { c: c.id, z, k: T.nk(), ex: false, d: 0, ...extra } } }); return id; };
    window.V = (ar, h) => C.find(c => c.t === 'Unit' && (c.ar || []).includes(ar) && !c.tx && (h == null || c.h === h));
    window.RES = (s, n) => { const g = C.find(c => c.t === 'Unit' && !c.tx); const cards = {}; for (let i = 0; i < n; i++) cards[s + '-r' + i] = { c: g.id, z: 'resource', k: T.nk(), ex: false }; T.sp(s, { cards }); };
    window.DECK = (s, list) => { const cards = {}, deck = []; list.forEach((c, i) => { const id = s + '-dk' + i; cards[id] = { c: c.id, z: 'deck', k: T.nk() }; deck.push(id); }); T.sp(s, { cards, deck }); };
    window.TR = () => T.pendingTrigs().map(t => t.n + ' · ' + t.lab + ': ' + t.body.slice(0, 90));
    window.TXT = sel => (document.querySelector(sel)?.innerText || '').replace(/\s+/g, ' ').slice(0, 300);
    window.BTN = re => { const b = [...document.querySelectorAll('button')].find(x => re.test(x.textContent) && !x.disabled && x.offsetParent); if (b) b.click(); return !!b; };
    window.PICK = async iid => { document.querySelector("[data-act=trig-pick]")?.click(); await W(150); const el = document.querySelector(`.cd[data-i="${iid}"]`) || document.querySelector(`[data-i="${iid}"]`); el?.click(); await W(250); return !!el; };
    window.LOG = n => Object.values(T.GAME.log?.e || {}).sort((a, b) => a[0] - b[0]).slice(-(n || 10)).map(x => x[2]);
    CLR(); });
  await p.waitForTimeout(300);
  let r; try { r = await p.evaluate(`(async () => { ${process.argv[2]} })()`); } catch (e) { r = 'THROW ' + e.message; }
  console.log(typeof r === 'string' ? r : JSON.stringify(r, null, 1)); if (errs.length) console.log('ERRS', errs.slice(0, 8)); await b.close(); })();

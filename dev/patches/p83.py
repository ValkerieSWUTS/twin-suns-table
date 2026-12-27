# p83: aspect penalties by the comprehensive rules (8.1, 1.8, 6.2). Usage: python3 p83.py <app.js in> <app.js out>
import sys
s=open(sys.argv[1]).read()
def R(a,b,n=1):
    global s
    c=s.count(a)
    if c!=n: raise SystemExit(f'p83: expected {n}, found {c}: {a[:110]}')
    s=s.replace(a,b)

# ---- 1. one icon on a leader or base covers one icon on the card; Palpatine provides the icons of the side that is up ----
R("function seatAspects(sid) { const s = GAME.seats[sid]; return [...(s.leaders || []), s.base].flatMap(id => BY[id]?.as || []).concat(pvAspects(sid)); }",
"""function ldrFlipped(sid, id) { return !!BY[id]?.b?.as && Object.values(GAME.seats[sid].cards || {}).some(x => x.c === id && x.flp); }
function seatAspects(sid) { const s = GAME.seats[sid]; return [...(s.leaders || []), s.base].flatMap(id => (ldrFlipped(sid, id) ? BY[id].b.as : BY[id]?.as) || []).concat(pvAspects(sid)); }
// comp rules 8.1.2: each aspect icon on a leader or base provides only 1 icon, so a card with 2 of the same icon needs 2 of them
function missFrom(pool0, as) { const pool = {}; for (const a of pool0) pool[a] = (pool[a] || 0) + 1; return (as || []).filter(a => pool[a] > 0 ? (pool[a]--, false) : true); }""")
R("return 0; const pool = new Set(seatAspects(sid)); return (c.as || []).filter(a => !pool.has(a)).length * 2; }", "return 0; return missFrom(seatAspects(sid), c.as).length * 2; }")
R("function pvMiss(sid, c) { const pool = new Set(seatAspects(sid)); return (c.as || []).filter(a => !pool.has(a)); }", "function pvMiss(sid, c) { return missFrom(seatAspects(sid), c.as); }")
R("const pool = new Set(deckAspects(d)); const off = (d.cards || []).filter(id => (BY[id]?.as || []).some(a => !pool.has(a))).length;", "const pool = deckAspects(d); const off = (d.cards || []).filter(id => missFrom(pool, BY[id]?.as).length).length;")
R("  if (c.t === 'Leader' && inst.side === 'U' && c.b) return {", "  if (inst.flp && c.t === 'Leader' && c.b?.as) return { ...c, ...c.b, s: c.b.s || c.s, t: 'Leader', c: c.c, front: c };\n  if (c.t === 'Leader' && inst.side === 'U' && c.b) return {")

# ---- 2. "ignore the aspect penalty" effects: count each ignored icon once, and look at the card's printed aspects ----
R("const ok = /^\\{/.test(b) ? (c.as || []).includes(ASPI[b.slice(1, -1)])", "const ok = /^\\{/.test(b) ? (c.pas || c.as || []).includes(ASPI[b.slice(1, -1)])")
R("  let m; const self = pvNorm(c.tx); if ((m = self.match(/While playing this unit, ignore", "  let m, part = 0; const self = pvNorm(c.tx); if ((m = self.match(/While playing this unit, ignore")
R("&& whileOk('you control ' + m[2].trim(), sid, null)) return 2;", "&& whileOk('you control ' + m[2].trim(), sid, null)) part = miss.filter(a => a === ASPI[m[1]]).length * 2;")
R("&& c.n === m[1].trim()) return all;\n  return 0; }", "&& c.n === m[1].trim()) return all;\n  return part; }")
R("function discInfo(sid, c, iid) { const out = { n: 0, why: [] };", "function discInfo(sid, c, iid) { const out = { n: 0, why: [], ign: 0 };")
R("let n = w.n; if (w.riders?.ignAll) n += penalty(sid, c); if (w.riders?.free) n += 99; if (w.f?.ign1) { const pool = new Set(seatAspects(sid)); if ((c.as || []).some(a => w.f.ign1.includes(a) && !pool.has(a))) n += 2; }",
  "let n = w.n; const left = penalty(sid, c) - out.ign; let ig = 0; if (w.riders?.ignAll) ig = left; if (w.riders?.free) n += 99; if (w.f?.ign1 && pvMiss(sid, c).some(a => w.f.ign1.includes(a))) ig = Math.max(ig, Math.min(2, left)); out.ign += ig; n += ig;")
R("function costOf0(sid, c, iid, t) { return pvHalf(sid, Math.max(0, costRaw(sid, c, iid) - pvOnDisc(sid, c, t))); }",
"""function costOf0(sid, c, iid, t) { return pvHalf(sid, Math.max(0, costRaw(sid, c, iid) - pvOnDisc(sid, c, t, iid))); }
// the cost when an ability says to ignore the card's aspect penalties ('*', or one aspect); every other change to the cost still counts
function costIgn(sid, c, iid, only) { return costOf(sid, { ...c, pas: c.as, as: only ? (c.as || []).filter(a => a !== only) : [] }, iid); }""")
R("function pvOnDisc(sid, c, t) {", "function pvOnDisc(sid, c, t, iid) {")
R("let n = pvIgnore(sid, c, t) - pvIgnore(sid, c), m; const o =", "let n = Math.min(pvIgnore(sid, c, t) - pvIgnore(sid, c), Math.max(0, penalty(sid, c) - discInfo(sid, c, iid).ign)), m; const o =")
R("b = Math.max(b, pvOnDisc(sid, c, o.iid)); return b; }", "b = Math.max(b, pvOnDisc(sid, c, o.iid, iid)); return b; }")
# smuggle, piloting: the bracket's icons set the penalty, the printed ones decide what an "ignore" effect covers
R("smc = q => pvHalf(sid, Math.max(0, sm.c + penalty(sid, { ...d, as: sm.as })", "smc = q => pvHalf(sid, Math.max(0, sm.c + penalty(sid, { ...d, as: sm.as, pas: d.as })")
R("penalty(sid, { ...c, t: 'Upgrade', as: pi.as })", "penalty(sid, { ...c, t: 'Upgrade', as: pi.as, pas: c.as })")
R("const base = (d.c || 0) + penalty(sid, { ...d, as: (d.as || []).filter(a => a !== fw.ignore) }) + pvTax(sid, d) - pvDisc(sid, d);", "const dp = { ...d, pas: d.as, as: (d.as || []).filter(a => a !== fw.ignore) }, base = (d.c || 0) + penalty(sid, dp) + pvTax(sid, d) - pvDisc(sid, d) - pvBestOn(sid, dp);")
# plays from a discard pile "ignoring its aspect penalties": Obi-Wan, Mother Talzin ...
R("(q.ign ? (d.c || 0) + namedTax(q.A, d) : costOf(q.A, d, q.card))", "(q.ign ? costIgn(q.A, d, q.card) : costOf(q.A, d, q.card))")
R(": (d.c || 0); }\nfunction useLplay", ": costIgn(q.A, d, q.card); }\nfunction useLplay")
R("const d = def(inst(c)); const cost = d.c || 0; if (readyPay(e.A).length < cost) { log(`${sn}: not enough resources`); return; } payRes(e.A, cost); playForeign(e.A, c, sn); return; }", "const d = def(inst(c)); const cost = costIgn(e.A, d, c); if (readyPay(e.A).length < cost) { log(`${sn}: not enough resources`); return; } payRes(e.A, cost); playForeign(e.A, c, sn, cost); return; }")
R("if (e.type === 'talzin') return readyPay(e.A).length >= (def(inst(e.card)).c || 0);", "if (e.type === 'talzin') return readyPay(e.A).length >= costIgn(e.A, def(inst(e.card)), e.card);")
R("if (e.type === 'boga') return readyPay(e.A).length >= Math.max(0, (def(inst(e.card)).c || 0) - e.disc);", "if (e.type === 'boga') return readyPay(e.A).length >= Math.max(0, costOf(e.A, def(inst(e.card)), e.card) - e.disc);")
R("if (e.type === 'foresee') { const c = Math.max(0, (def(inst(e.card)).c || 0) - e.disc);", "if (e.type === 'foresee') { const c = Math.max(0, costOf(e.A, def(inst(e.card)), e.card) - e.disc);")
R("payRes(e.A, cost); playForeign(e.A, c, sn); return; }\n  if (e.type === 'rwalk')", "payRes(e.A, cost); playForeign(e.A, c, sn, cost); return; }\n  if (e.type === 'rwalk')")
R("takes ${cname(i)} to play it for free`, [i]); return true; }\n  log(", "takes ${cname(i)} to play it${paid ? ` (paid ${paid})` : ' for free'}`, [i]); return true; }\n  log(")

# ---- 3. upgrades: the price for the unit it really goes on, worked out before one-time discounts are used up ----
R("function pvOnExtra(sid, iid, t) { const c = def(inst(iid)); return", "let PLAY_FREE = false;\nfunction onExtras(sid, iid) { const out = {}; for (const o of allCards()) if (pvUnit(o)) out[o.iid] = PLAY_FREE ? 0 : pvOnExtra(sid, iid, o.iid); return out; }\nfunction pvOnExtra(sid, iid, t) { const c = def(inst(iid)); return")
R("  try { if (x0z === 'hand') useDiscWins(sid, iid, d);", "  const xt0 = d.t === 'Upgrade' ? onExtras(sid, iid) : null;\n  try { if (x0z === 'hand') useDiscWins(sid, iid, d);")
R("UI.mode = { kind: 'attach', iid, paid, ...(isFortify(d)", "UI.mode = { kind: 'attach', iid, paid, xt: xt0, ...(isFortify(d)")
R("const ex = md.paid != null && inst(md.iid)?.z !== 'up' ? pvOnExtra(iidSeat(md.iid), md.iid, iid) : 0;", "const ex = md.paid != null && inst(md.iid)?.z !== 'up' ? md.xt?.[iid] ?? pvOnExtra(iidSeat(md.iid), md.iid, iid) : 0;")
R("withSeat(pk.s, () => playCard(i, cost, cost)); if (d.t === 'Unit') later(() => { const x = inst(i); if (!x ||", "PLAY_FREE = pk.act === 'playfree'; try { withSeat(pk.s, () => playCard(i, cost, cost)); } finally { PLAY_FREE = false; } if (d.t === 'Unit') later(() => { const x = inst(i); if (!x ||")
# upgrades played straight onto a unit the ability names
R("const cost = pk.e?.n || 0; if (readyPay(A).length < cost) { log(`${sn}: not enough resources`); break; } if (cost) payRes(A, cost); moveTo(src, 'up', { at: t });", "const cost = costOf0(A, def(inst(src)), src, t); if (readyPay(A).length < cost) { log(`${sn}: not enough resources`); break; } if (cost) payRes(A, cost); moveTo(src, 'up', { at: t });")
R("const c = Math.max(0, costOf(A, def(inst(i)), i) - d); payRes(A, c); attach(i, h);", "const c = Math.max(0, costOf0(A, def(inst(i)), i, h) - d); payRes(A, c); attach(i, h);")
R("!attachErr(i, h) && Math.max(0, costOf(A, def(inst(i)), i) - e.d) <= rr", "!attachErr(i, h) && Math.max(0, costOf0(A, def(inst(i)), i, h) - e.d) <= rr")
R("def(inst(i)).t === 'Upgrade' && costOf(A, def(inst(i)), i) <= readyPay(A).length); if (!ids.length) { log(`${srcName}: no upgrade in your discard pile", "def(inst(i)).t === 'Upgrade' && costOf0(A, def(inst(i)), i, src) <= readyPay(A).length); if (!ids.length) { log(`${srcName}: no upgrade in your discard pile")
R("const d = def(inst(i)); const cost = costOf(pk.s, d, i); if (readyPay(pk.s).length < cost) { toast('Not enough resources'); return; }", "const d = def(inst(i)); const cost = costOf0(pk.s, d, i, pk.host); if (readyPay(pk.s).length < cost) { toast('Not enough resources'); return; }")

# ---- 4. dragging a card from hand onto the table plays it and pays its cost; nothing is played without enough resources (6.2.4) ----
R("function arenaBlock(iid, z) {", """function dragPlay(iid, tid) { const sid = iid.split('-')[0], x = inst(iid), d = def(x), m = GAME.meta; if (pendingTrigs().length || m.patk) { const tr = pendingTrigs()[0]; toast(tr ? `Resolve ⚡ ${tr.n} (${tr.lab}) first` : 'Finish the current attack first'); return schedule(); } if (m.phase !== 'action') { toast('You can only play cards in the action phase'); return schedule(); } if (m.active !== sid && !openWins(sid).length) { toast('You can only play cards on your turn'); return schedule(); }
  if (!tid && pvAlt(sid, iid)) return act(() => pvAltPlay(sid, iid)); const cost = costOf(sid, d, iid), all = tid ? costOf0(sid, d, iid, tid) : cost, pen = penalty(sid, d); if (readyPay(sid).length < all) { toast(`You need ${all} ready resources${pen ? ` (${pen} of it is aspect penalty)` : ''}`); return schedule(); }
  UI.sel = null; const r = act(() => playCard(iid, cost)); if (tid && UI.mode?.kind === 'attach' && UI.mode.iid === iid) clickCard(tid); return r; }
function arenaBlock(iid, z) {""")
R("if (attachErr(iid, tid)) { toast(attachErr(iid, tid)); return schedule(); } return act(() => attach(iid, tid)); }", "if (attachErr(iid, tid)) { toast(attachErr(iid, tid)); return schedule(); } if (x.z === 'hand') return dragPlay(iid, tid); return act(() => attach(iid, tid)); }")
R("  if (zone === 'resource' && from !== 'resource') { const why = resBlock(owner, from);", "  if (from === 'hand' && (zone === 'ground' || zone === 'space')) return dragPlay(iid);\n  if (zone === 'resource' && from !== 'resource') { const why = resBlock(owner, from);")
R("    case 'play': { const pay = +($('#pay')?.textContent || 0); UI.sel = null;", "    case 'play': { const pay = +($('#pay')?.textContent || 0); if (readyPay(iid.split('-')[0]).length < pay) return toast(`You need ${pay} ready resources`); UI.sel = null;")
R("if (!pilotTargets(sid).length) return toast('No friendly vehicle without a pilot'); const got = payRes(sid, n); if (got < n) toast(`Only ${got} ready resources, so ${n - got} weren’t paid`);", "if (!pilotTargets(sid).length) return toast('No friendly vehicle without a pilot'); if (readyPay(sid).length < n) return toast(`You need ${n} ready resources`); const got = payRes(sid, n);")

# ---- 5. Chancellor Palpatine / Darth Sidious (Playing Both Sides) flips, and never deploys ----
R("  { id: '1558034495', n: 'Tireless Magnaguard',", "  { id: '26166404', n: 'Chancellor Palpatine', from: 'heal 2 damage from your base, then flip this leader.', to: 'heal 2 damage from your base. card fix: flipldr.' },\n  { id: '26166404', b: 1, n: 'Darth Sidious', from: 'deal 2 damage to each enemy base, then flip this leader.', to: 'deal 2 damage to each enemy base. card fix: flipldr.' },\n  { id: '1558034495', n: 'Tireless Magnaguard',")
R("function applyCardFixes() { for (const f of CARD_FIX) { const c = BY[f.id]; if (!c) continue;", "function applyCardFixes() { for (const f of CARD_FIX) { const c = f.b ? BY[f.id]?.b : BY[f.id]; if (!c) continue;")
R("const CFIX = {\n", "const CFIX = {\n  // Chancellor Palpatine <-> Darth Sidious: the other side has its own name, traits, action and aspect icons\n  flipldr: (A, src, sn) => { const x = src && inst(src); if (!x || x.z !== 'leader') return; setCard(src, { flp: x.flp ? null : true }); announce(`${sn}: ${seatName(A)} flips this leader. It is now ${def(inst(src)).n} (${def(inst(src)).as.join(' + ')})`, [src]); },\n")
R("if (!c?.b || x.side === 'U' || x.epic) continue;", "if (!c?.b || c.b.as || x.side === 'U' || x.epic) continue;")
R("if (!x.epic) a.push(B('deploy',", "if (!x.epic && !BY[x.c]?.b?.as) a.push(B('deploy',")
R("const back = real && real.t === 'Leader' && x.side === 'U'; const src =", "const back = real && real.t === 'Leader' && (x.side === 'U' || x.flp); const src =")
R("(x.z === 'leader' && !back)); let mod", "(x.z === 'leader' && (!back || x.flp))); let mod")
R('<div class="tx">${icons(tr.body)}</div>', '<div class="tx">${icons(fixWords(tr.body))}</div>')
R("function applyCardFixes() {", "// the prompt shows the printed sentence, not our internal marker\nfunction fixWords(b) { b = String(b || ''); if (!/card fix: /i.test(b)) return b; for (const f of CARD_FIX) if (b.includes(f.to)) b = b.replace(f.to, f.from); return b; }\nfunction applyCardFixes() {")
R("window.__ts = { attachErr,", "window.__ts = { dragPlay, clickCard, seatAspects, pilotCost, costIgn, lplayCost, discInfo, pvMiss, missFrom, attachErr,")
open(sys.argv[2],'w').write(s); print('p83 ok')

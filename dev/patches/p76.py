p='/root/build/app.js'; s=open(p).read()
def R(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:90]); s=s.replace(a,b)
# ---- per-card fix list: cards whose printed wording the general reader can't follow. Each entry rewrites one sentence of the card's
# engine text (the card detail still shows the printed text, kept as txd) into wording the reader knows, or into "Card fix: <name>."
# which runs the matching CFIX handler. Every entry has a check in /root/tools/t80.
reg = r'''
// ---------- per-card fix list (Force Table review, 2026-12-25) ----------
const CARD_FIX = [
  { id: '1705806419', n: 'Force Throw', from: 'you may deal damage to a unit equal to the cost of the discarded card.', to: 'card fix: forcethrow.' },
  { id: '7072861308', n: 'Profundity', from: 'Then, if they have more cards in their hand than you, they discard a card from their hand.', to: 'Then, card fix: profundity.' },
  { id: '8641698344', n: 'The Ghost, Home of the Spectres', from: 'If you control a{vigilance}or{aggression}unit, you may give an Experience token and a Shield token to each of up to 2 units instead.', to: 'If you control a{vigilance}or{aggression}unit, card fix: ghost2.' },
  { id: '8624812581', n: 'Dathomiri Magicks', from: 'Play up to 3 non-Vehicle units that each cost 2 or less from your discard pile for free.', to: 'Card fix: dathomiri.' },
  { id: '1558034495', n: 'Tireless Magnaguard', from: 'for this phase you may play this unit from your discard pile for free and give 2 Weakness tokens to it.', to: 'card fix: tireless.' },
];
function applyCardFixes() { for (const f of CARD_FIX) { const c = BY[f.id]; if (!c) continue; const t = String(c.tx || ''); if (!t.includes(f.from)) { console.warn('card fix no longer matches', f.n); continue; } if (c.txd == null) c.txd = t; c.tx = t.replace(f.from, f.to); } }
const CFIX = {
  // Force Throw: "you may deal damage to a unit equal to the cost of the discarded card"
  forcethrow: (A, src, sn) => { const i = GAME.meta.lastdc; const n = i && inst(i) ? def(inst(i)).c || 0 : 0; if (!n) { log(`${sn}: the discarded card costs 0, so no damage`); return; } fire([{ src, n: sn, lab: 'then', body: `You may deal ${n} damage to a unit.` }], A); },
  // Profundity: "if they have more cards in their hand than you, they discard a card from their hand"
  profundity: (A, src, sn) => { const p = (GAME.meta.lastpl || [])[0]; if (!p || !GAME.seats[p]) { log(`${sn}: no chosen player`); return; } const h = o => zoneList(o, 'hand').length; if (h(p) > h(A)) { log(`${sn}: ${seatName(p)} has more cards in hand than ${seatName(A)}, so they discard another`); applyPlClauses(A, p, [{ v: 'discard', n: 1 }], sn, src); } else log(`${sn}: ${seatName(p)} doesn't have more cards in hand, so nothing more happens`); },
  // The Ghost: "you may give an Experience token and a Shield token to each of up to 2 units instead" = the first unit plus another one
  ghost2: (A, src, sn) => { fire([{ src, n: sn, lab: 'second unit', body: 'You may give an Experience token and a Shield token to another unit.' }], A); },
  // Dathomiri Magicks: up to 3 non-Vehicle units that each cost 2 or less, from the discard pile, for free (one at a time)
  dathomiri: (A, src, sn) => { const ok = i => { const d = def(inst(i)); return d.t === 'Unit' && !hasTraitW(d, 'Vehicle') && (d.c || 0) <= 2; }; const l = zoneList(A, 'discard').filter(ok); if (!l.length) { log(`${sn}: no non-Vehicle unit costing 2 or less in the discard pile`); return; } const n = Math.min(3, l.length); for (let k = 0; k < n; k++) fire([{ src, n: sn, lab: `unit ${k + 1} of up to ${n}`, body: 'You may play a non-Vehicle unit that costs 2 or less from your discard pile for free.' }], A); },
  // Tireless Magnaguard: play it from the discard pile for free this phase, with 2 Weakness tokens
  tireless: (A, src, sn) => { if (!src || inst(src)?.z !== 'discard') { log(`${sn}: not in the discard pile`); return; } mp({ lplay: { ['l' + rid(5)]: { type: 'dp', A, card: src, free: true, disc: 0, k: phaseKey(), sn, src, wk: 2 } } }); log(`${sn}: for this phase ${seatName(A)} may play it from the discard pile for free (click it there); it gets 2 Weakness tokens`); },
};
'''
R("const OK1 = ['dblpow2',", reg + "const OK1 = ['cfix', 'dblpow2',")
R("  if (R(/^\\s*(?:you may )?double (?:his|her|its) power for this attack\\.?\\s*/i)) return E({ k: 'dblpow2' }, m);",
  "  if (R(/^\\s*card fix: (\\w+)\\.?\\s*/i)) return E({ k: 'cfix', fx: m[1] }, m);\n  if (R(/^\\s*(?:you may )?double (?:his|her|its) power for this attack\\.?\\s*/i)) return E({ k: 'dblpow2' }, m);")
R("    case 'dblpow2': {", "    case 'cfix': { const f = CFIX[e.fx]; if (!f) { log(`${sn}: card fix “${e.fx}” is missing`); return 'chain'; } f(A, src, sn, e); return 'chain'; }\n    case 'dblpow2': {")
# card load: apply the fix list once
R("  ARTMAP = art; CARDS = cards;", "  ARTMAP = art; CARDS = cards; setTimeout(() => { try { applyCardFixes(); } catch (e) { console.warn(e); } }, 0);")
# remember the last card discarded from a hand or deck, and the players chosen by "Choose a player"
R("  if (['hand', 'deck'].includes(from) && z === 'discard') { try { phAdd('dc', sid, { iid, from }); } catch { }",
  "  if (['hand', 'deck'].includes(from) && z === 'discard') { try { phAdd('dc', sid, { iid, from }); mp({ lastdc: iid }); } catch { }")
R("function applyPlayers(A, e, seats, srcName, src) {\n  if (!seats.length) { log(`${srcName}: no players chosen`); return; }",
  "function applyPlayers(A, e, seats, srcName, src) {\n  if (!seats.length) { log(`${srcName}: no players chosen`); return; } try { mp({ lastpl: seats }); GAME.meta.lastpl = seats; } catch { }")
# Osi Sobeck: "with cost equal to or less than the number of resources paid to play this unit"
R("  if (/that attacked your base|equal to or less than the number/.test(rest)) e.check = true;\n  return e;",
  "  if (/equal to or less than the number of resources paid to play this unit/.test(rest) && PAY_LAST) { e.costLe = PAY_LAST.n || 0; } else if (/that attacked your base|equal to or less than the number/.test(rest)) e.check = true;\n  return e;")
open(p,'w').write(s); print('ok')
s=open(p).read()
R("if (cost) payRes(e.A, cost); playForeign(e.A, c, sn, cost); return; }","if (cost) payRes(e.A, cost); playForeign(e.A, c, sn, cost); if (e.wk) later(() => { if (inPlayU(c)) { setCard(c, { wk: (inst(c).wk || 0) + e.wk }); log(`${sn}: ${cname(c)} gets ${e.wk} Weakness token${e.wk > 1 ? 's' : ''}`); } }); return; }")
open(p,'w').write(s)

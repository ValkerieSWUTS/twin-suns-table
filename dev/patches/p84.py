#!/usr/bin/env python3
"""Play cards by dragging them from the hand (2026-12-28). usage: python3 p84.py <build folder>"""
import sys
d = sys.argv[1]; p = d + '/app.js'; s = open(p, encoding='utf8').read()
def rep(a, b):
    global s
    assert s.count(a) == 1, (s.count(a), a[:90]); s = s.replace(a, b)

# --- playing by drag: one place decides where a hand card may be dropped (glow, hover and drop all use it)
a = s.index('function dragPlay(iid, tid) {'); b = s.index('function arenaBlock(iid, z) {')
s = s[:a] + r'''// why nothing can be played from this hand right now ('' when it can)
function dragBlock(iid) { const sid = iid.split('-')[0], x = inst(iid), m = GAME.meta, md = UI.mode; if (!x || x.z !== 'hand' || !mine(sid)) return 'That card isn’t in your hand';
  const tr = pendingTrigs()[0]; if (tr) return `Resolve ⚡ ${tr.n} (${tr.lab}) first`; if (m.patk) return 'Finish the current attack first'; if (m.cpick) return 'Finish the current pick first';
  if (md && !(['attach', 'pilot'].includes(md.kind) && md.iid === iid)) return 'Finish or cancel your current choice first';
  if (m.phase !== 'action') return 'You can only play cards in the action phase'; if (m.active !== sid && !openWins(sid).length) return 'You can only play cards on your turn'; return namedBlock(sid, def(x), iid) || ''; }
const needRes = (n, pen) => `You need ${n} ready resources${pen ? ` (${pen} of it is aspect penalty)` : ''}`;
// why this hand card can't be played as a unit / on this unit or base ('' when it can)
function dragUnitWhy(iid) { const sid = iid.split('-')[0], d = def(inst(iid)); if (pvAlt(sid, iid)) return ''; const c = costOf(sid, d, iid); return readyPay(sid).length < c ? needRes(c, penalty(sid, d)) : ''; }
function dragOnWhy(iid, tid) { const sid = iid.split('-')[0], d = def(inst(iid)), t = inst(tid); if (!t || !['ground', 'space', 'base'].includes(t.z)) return 'Drop it on a unit'; const w = attachErr(iid, tid); if (w) return w;
  if (UI.mode?.kind === 'attach') return UI.mode.only && !UI.mode.only.includes(tid) ? 'Pick one of the glowing units' : ''; const c = costOf0(sid, d, iid, tid); return readyPay(sid).length < c ? needRes(c, penalty(sid, d)) : ''; }
function dragPilotWhy(iid, tid) { const sid = iid.split('-')[0], d = def(inst(iid)); if (!pilotInfo(d) || !pilotTargets(sid, d).includes(tid)) return `${d.n} can only pilot a friendly Vehicle unit without a Pilot`; if (UI.mode?.kind === 'pilot') return ''; const c = pilotCost(sid, d); return readyPay(sid).length < c ? `You need ${c} ready resources to play it as a pilot` : ''; }
// what dropping a hand card here does: { why } when it isn't allowed, { go, hot } when it is, null when this isn't a place to play cards
function dropInfo(iid, el) { const x = inst(iid); if (x?.z !== 'hand') return null; const sid = iid.split('-')[0], d = def(x), slot = el.closest?.('.slot'), tEl = slot?.querySelector('.cd[data-i]:not(.capback)') || el.closest?.('.cd[data-i]'), tid = tEl?.dataset.i, t = tid && tid !== iid ? inst(tid) : null;
  const zEl = el.closest?.('[data-drop]'), z = zEl?.dataset.drop, arena = ['ground', 'space'].includes(z), onU = !!t && ['ground', 'space'].includes(t.z), onB = t?.z === 'base'; if (!arena && !onU && !(onB && d.t === 'Upgrade')) return null;
  const blk = dragBlock(iid); if (blk) return { why: blk };
  if (d.t === 'Upgrade') { if (!onU && !onB) return { why: isFortify(d) ? `${d.n} attaches to your base: drop it there` : `${d.n} is an upgrade: drop it on a unit` }; const why = dragOnWhy(iid, tid); return why ? { why, hot: tEl } : { hot: tEl, go: () => dragPlay(iid, tid) }; }
  if (d.t !== 'Unit') return { why: `${d.n} is an ${String(d.t || 'event').toLowerCase()}, so it can’t go into an arena. Click it to play it` };
  const own = zEl?.dataset.seat === sid, uw = UI.mode ? 'Pick a friendly Vehicle for it to pilot' : !arena ? 'Drop it in an arena' : arenaBlock(iid, z) || (own ? dragUnitWhy(iid) : `Play it to your own ${z} arena`);
  if (onU && pilotInfo(d)) { const pw = dragPilotWhy(iid, tid); if (!pw) return { hot: tEl, go: () => uw ? dragPilot(iid, tid) : dragAsk(iid, tid) }; if (uw && ctrlOf({ sid: tid.split('-')[0], x: t }) === sid && arenaBlock(iid, z)) return { why: hasTraitW(def(t), 'Vehicle') ? pw : uw, hot: tEl }; }
  return uw ? { why: uw } : { hot: zEl, go: () => dragPlay(iid) }; }
function dragAsk(iid, tid) { const sid = iid.split('-')[0], d = def(inst(iid)); modal(`<h3>How do you want to play ${esc(d.n)}?</h3><div class="row"><button class="pri" data-act="dragpilot" data-i="${esc(iid)}" data-u="${esc(tid)}">✈ Pilot on ${esc(cname(tid))} (${pilotCost(sid, d)})</button><button data-act="dragunit" data-i="${esc(iid)}">As a ${esc(homeArena(inst(iid)))} unit (${costOf(sid, d, iid)})</button></div>`); credCancel(); }
function dragPilot(iid, tid) { const sid = iid.split('-')[0], why = dragBlock(iid) || dragPilotWhy(iid, tid); if (why) { toast(why); return schedule(); } if (UI.mode?.kind === 'pilot') return clickCard(tid);
  const d = def(inst(iid)), n = pilotCost(sid, d); UI.sel = null; return creditAsk(sid, n, `${cname(iid)} (Piloting)`, () => act(() => { const got = payRes(sid, n); useDiscWins(sid, iid, asPilotUp(def(inst(iid)))); PAY_LAST = { iid, n: got || 0 }; attachPilot(iid, tid); if (got) log(`(paid ${got} for Piloting)`); schedule(); })); }
function dragPlay(iid, tid) { const sid = iid.split('-')[0], x = inst(iid), d = def(x), why = dragBlock(iid) || (tid ? dragOnWhy(iid, tid) : d.t === 'Upgrade' ? 'Drop it on a unit' : dragUnitWhy(iid)); if (why) { toast(why); return schedule(); }
  const put = () => { if (tid && UI.mode?.kind === 'attach' && UI.mode.iid === iid) { clickCard(tid); if (inst(iid)?.z === 'up') { UI.sel = null; const t = $('#toast'); if (t) t.hidden = true; schedule(); } } };
  if (UI.mode) return put(); if (!tid && pvAlt(sid, iid)) return act(() => pvAltPlay(sid, iid)); const cost = costOf(sid, d, iid);
  UI.sel = null; return creditAsk(sid, cost, cname(iid), () => { const r = act(() => playCard(iid, cost)); put(); return r; }); }
''' + s[b:]

rep("    case 'hplay': {", "    case 'dragpilot': mclose(); return dragPilot(iid, el.dataset.u);\n    case 'dragunit': mclose(); return dragPlay(iid);\n    case 'hplay': {")

# --- glows
rep("  if (DRAG && UI.dragDests) UI.dragDests.forEach(t => add(t, 'glow-ok'));",
    "  if (DRAG && UI.dragDests) UI.dragDests.forEach(t => t.startsWith('zone:') ? document.querySelectorAll(`.zone[data-drop=\"${t.split(':')[1]}\"][data-seat=\"${t.split(':')[2]}\"]`).forEach(el => el.classList.add('glow-zone')) : add(t, 'glow-ok'));")
rep("const GLOWS = ['glow-ok', 'glow-trig', 'glow-tgt', 'glow-src'];", "const GLOWS = ['glow-ok', 'glow-trig', 'glow-tgt', 'glow-src', 'glow-zone'];")

# --- events
a = s.index("document.addEventListener('dragstart', e => {"); b = s.index('function dragDests(iid) {')
s = s[:a] + r'''let DRAG_WHY = '';
const dropMark = (el, c) => { document.querySelectorAll('.drop,.nodrop').forEach(x => x.classList.remove('drop', 'nodrop')); if (el) el.classList.add(c); };
// also bound to the card itself: a card redrawn in mid-drag never reports its dragend to the document
function dragDone() { const why = DRAG ? DRAG_WHY : ''; DRAG = null; DRAG_WHY = ''; dropMark(); if (UI.dragDests) { UI.dragDests = null; setTimeout(decorate, 0); } if (why) toast(why); }
document.addEventListener('dragstart', e => { const el = e.target.closest?.('[data-i]'); if (!el || !GAME) return; hideHMenu(); { const zm = $('#zoom'); if (zm) zm.hidden = true; } DRAG = el.dataset.i; DRAG_WHY = ''; el.addEventListener('dragend', dragDone, { once: true }); UI.dragDests = dragDests(DRAG); if (UI.dragDests) setTimeout(decorate, 0); e.dataTransfer.setData('text/plain', DRAG); e.dataTransfer.effectAllowed = 'move'; });
''' + s[b:]
rep("  if (x.z === 'up') return allCards().filter(o => ['ground', 'space'].includes(o.x.z) && o.iid !== x.at",
    "  if (x.z === 'hand') { if (dragBlock(iid)) return []; const d = def(x), sid = iid.split('-')[0]; if (d.t === 'Upgrade') return allCards().filter(o => ['ground', 'space', 'base'].includes(o.x.z) && !dragOnWhy(iid, o.iid)).map(o => o.iid);\n    if (d.t === 'Unit') return [...(!UI.mode && homeArena(x) && !dragUnitWhy(iid) ? [`zone:${homeArena(x)}:${sid}`] : []), ...(pilotInfo(d) ? pilotTargets(sid, d).filter(t => !dragPilotWhy(iid, t)) : [])]; return []; }\n  if (x.z === 'up') return allCards().filter(o => ['ground', 'space'].includes(o.x.z) && o.iid !== x.at")
a = s.index("document.addEventListener('dragover', e => {"); b = s.index("document.addEventListener('drop', e => {")
s = s[:a] + r'''document.addEventListener('dragover', e => { if (!DRAG || !GAME) return; DRAG_WHY = '';
  const q = dropInfo(DRAG, e.target); if (q) { if (q.why) { DRAG_WHY = q.why; return dropMark(q.hot, 'nodrop'); } e.preventDefault(); return dropMark(q.hot, 'drop'); }
  const z = e.target.closest?.('[data-drop],.cd[data-i]'); if (z && z.dataset.drop) { const why = arenaBlock(DRAG, z.dataset.drop); if (why) { DRAG_WHY = why; return dropMark(); } } if (z) { e.preventDefault(); dropMark(z, 'drop'); } else dropMark(); });
document.addEventListener('dragend', dragDone);
''' + s[b:]
rep("const iid = DRAG; DRAG = null; document.querySelectorAll('.drop').forEach(x => x.classList.remove('drop'));\n", "const iid = DRAG; DRAG = null; DRAG_WHY = ''; dropMark();\n")
rep("  const onCard = e.target.closest('.cd[data-i]');\n  UI.dragDests = null;\n", "  const onCard = e.target.closest('.cd[data-i]');\n  UI.dragDests = null; setTimeout(decorate, 0);\n  { const q = dropInfo(iid, e.target); if (q) { if (q.why) { toast(q.why); return schedule(); } return q.go(); } }\n")
rep("if (x.z === 'hand') return dragPlay(iid, tid); return act(() => attach(iid, tid)); }", "return act(() => attach(iid, tid)); }")
rep("  if (from === 'hand' && (zone === 'ground' || zone === 'space')) return dragPlay(iid);\n", "")
rep("Drag cards between zones on a computer.", "On a computer you can play a card by dragging it from your hand: a unit into its arena, an upgrade onto a unit. The places it can go light up.")
open(p, 'w', encoding='utf8').write(s)

p = d + '/style.css'; c = open(p, encoding='utf8').read()
if 'glow-zone' not in c:
    c += '''
/* dragging a card from the hand: where it can go, and where it can't */
.zone.glow-zone{border:2px solid #3ddc84!important;box-shadow:0 0 0 2px #3ddc84,inset 0 0 26px rgba(61,220,132,.45)}
.zone.glow-zone.drop{border-style:dashed!important;background-color:rgba(61,220,132,.28)}
.cd.drop{outline:3px dashed #3ddc84;outline-offset:2px}
.cd.nodrop{outline:3px solid #ff3b30;outline-offset:2px;filter:grayscale(.6)}
'''
    open(p, 'w', encoding='utf8').write(c)

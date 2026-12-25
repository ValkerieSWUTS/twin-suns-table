p='/root/build/app.js'; s=open(p).read()
def R(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:90]); s=s.replace(a,b)
lib = r'''
// ---------- lasting effects: one place that says whether an effect is still on (Force Table review step 3, 2026-12-25) ----------
// Every lasting effect carries a stamp of when it ends, and is checked here, never cleared by hand:
//   phase  = phaseKey() when made (e.g. pkw "1-action|Sentinel", marks, noab {until:'phase'}); bp/bh phase buffs are reset by clearBuffs at each phase change
//   round  = meta.round when made (noab {until:'round'}, nrr "can't ready this round", nord "doesn't ready this regroup")
//   attack = the attack's patk record (mod, adv), gone when the attack ends
//   source = the source's instance key (bond cb, nrw "while X is in play", gained text gsrc, captured cards, ctlret)
//   used   = removed when spent (next-card discounts nxc/nextrdy, evnoab)
function lastOn(q) { if (!q || !GAME?.meta) return false; const m = GAME.meta;
  switch (q.until) { case 'phase': return q.k === phaseKey(); case 'round': return q.r === m.round; case 'attack': return !!m.patk && (!q.a || m.patk.a === q.a);
    case 'source': { const u = inst(q.src); return !!u && ['ground', 'space', 'up', 'base', 'leader'].includes(u.z) && (q.sk == null || u.k === q.sk); } case 'permanent': return true; default: return false; } }
// can this unit ready right now? (regroup ready step and card abilities both use it)
function cantReady(x, regroup) { if (!x || !['ground', 'space'].includes(x.z)) return false; const r = GAME.meta.round;
  if (x.nrr != null && x.nrr === r) return 'nrr'; if (regroup && x.nord === r) return 'nord';
  if (x.nrw && lastOn({ until: 'source', src: x.nrw.src, sk: x.nrw.k }) && ['ground', 'space'].includes(inst(x.nrw.src).z)) return 'nrw'; return false; }
'''
R("function noabOn(x) {", lib + "function noabOn(x) {")
# regroup: every "can't ready" mark is honoured (before this, "can't ready this round" units readied in the regroup phase: No Good to Me Dead)
R("  const cards = {}; for (const [i, x] of Object.entries(GAME.seats[sid].cards)) if (x.ex && !(x.nord === GAME.meta.round && ['ground', 'space'].includes(x.z) && !x.ctrl)) cards[i] = { ex: false };\n  for (const o of allCards()) if (o.x.ctrl === sid && o.x.ex && o.x.nord !== GAME.meta.round) setCard(o.iid, { ex: false });\n  for (const o of ctlUnits(sid)) if (o.x.nord === GAME.meta.round && o.x.ex) log(`${cname(o.iid)} doesn't ready this regroup phase`);",
  "  const cards = {}; for (const [i, x] of Object.entries(GAME.seats[sid].cards)) if (x.ex && !((!x.ctrl || x.ctrl === sid) && cantReady(x, true))) cards[i] = { ex: false };\n  for (const o of allCards()) if (o.x.ctrl === sid && o.x.ex && !cantReady(o.x, true)) setCard(o.iid, { ex: false });\n  for (const o of ctlUnits(sid)) { const w = o.x.ex && cantReady(o.x, true); if (w) log(`${cname(o.iid)} ${w === 'nord' ? \"doesn't ready this regroup phase\" : \"can't ready\"}`); }")
k="if (['localhost', '127.0.0.1'].includes(location.hostname)) window.__ts = {"; s=s.replace(k,k+" lastOn, cantReady, noabOn, hasKw,",1)
open(p,'w').write(s); print('ok')

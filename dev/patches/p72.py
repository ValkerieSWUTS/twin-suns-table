p='/root/build/app.js'; s=open(p).read()
def R(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:90]); s=s.replace(a,b)
mod=open('/root/patches/p72_ev.js').read()
R("function watch(test, sid, ctx) {", mod+"function watch(test, sid, ctx) {")
# labels with "(including this one)" / "(before drawing cards)" were never read
R("const re = /(^|\\n|“|\")\\s*((?:[A-Z][A-Za-z0-9 '’{}\\-]+?)(?:\\/[A-Z][A-Za-z0-9 '’{}\\-]+?)*):\\s*([^\\n”\"]+)/g; let m;\n  while ((m = re.exec(t))) { const labs = m[2].split('/').map(s => s.trim());",
  "const re = /(^|\\n|“|\")\\s*((?:[A-Z][A-Za-z0-9 '’{}\\-]+?)(?:\\s*\\((?:including|before)[^)]*\\))?(?:\\/[A-Z][A-Za-z0-9 '’{}\\-]+?)*):\\s*([^\\n”\"]+)/g; let m;\n  while ((m = re.exec(t))) { const labs = m[2].replace(/\\s*\\((?:including|before)[^)]*\\)/g, '').split('/').map(s => s.trim());")
# play
R("function playWatch0(sid, kind, iid) { watch(", "function playWatch0(sid, kind, iid) { if (iid && inst(iid)) evSoon({ t: 'play', who: sid, u: iid, kind, n: cname(iid) }); watch(")
# enter play, attach, resource, discard from hand/deck (moveTo)
R("  if (!['ground', 'space'].includes(from) && ['ground', 'space'].includes(z)) later(() => { try { bolsterCheck(iid); } catch { } });",
  "  if (!['ground', 'space'].includes(from) && ['ground', 'space'].includes(z)) { later(() => { try { bolsterCheck(iid); } catch { } }); evSoon({ t: 'enter', u: iid, n: d.n }); }\n  if (z === 'up' && opts.at && (from !== 'up' || x.at !== opts.at)) { const h2 = opts.at; evSoon({ t: 'attach', up: iid, host: h2, n: d.n }); }\n  if (z === 'resource' && from !== 'resource') evSoon({ t: 'res', who: sid, u: iid, n: d.n });")
R("  if (['hand', 'deck'].includes(from) && z === 'discard') { try { phAdd('dc', sid, { iid, from }); } catch { }",
  "  if (['hand', 'deck'].includes(from) && z === 'discard') { try { phAdd('dc', sid, { iid, from }); } catch { } evSoon({ t: 'disc', who: sid, from, u: iid, n: d.n }); if (d.t === 'Event' && /When this event is discarded from your hand or deck:/i.test(d.tx || '')) later(() => { const ab = abilitiesOf(d.tx).filter(a => a.labs.some(l => /^When this event is discarded from your hand or deck$/i.test(l))); if (ab.length && inst(iid)?.z === 'discard') fire(ab.map(a => ({ src: iid, n: d.n, lab: 'When this event is discarded', body: a.body })), sid); });")
# tokens enter play
R("  sp(sid, { cards, tok: t }); try { phAdd('tok', sid, { kind });", "  sp(sid, { cards, tok: t }); for (const i of Object.keys(cards)) evSoon({ t: 'enter', u: i }); try { phAdd('tok', sid, { kind });")
# damage
R("const nd = Math.max(0, (x.d || 0) + n); setCard(iid, { d: nd }); checkElim(iid.split('-')[0], nd); return n; }",
  "const nd = Math.max(0, (x.d || 0) + n); setCard(iid, { d: nd }); checkElim(iid.split('-')[0], nd); if (n > 0) evSoon(evDmg(iid, n, ctx)); return n; }")
R("setCard(iid, { d: Math.max(0, (x.d || 0) + n), ...(n > 0 ? { dmgk: phaseKey() } : {}) }); if (n > 0 && GAME?.meta?.phase) later(() => { try { dmgWatch(iid, n, ctx); } catch { } }); return n;",
  "setCard(iid, { d: Math.max(0, (x.d || 0) + n), ...(n > 0 ? { dmgk: phaseKey() } : {}) }); if (n > 0 && GAME?.meta?.phase) { const ev = evDmg(iid, n, ctx); later(() => { try { dmgWatch(iid, n, ctx); } catch { } try { evWatch(ev); } catch { } }); } return n;")
R("function baseOf(sid) { return zoneList(sid, 'base')[0]; }",
  "function baseOf(sid) { return zoneList(sid, 'base')[0]; }\nfunction evDmg(iid, n, ctx) { const pa = GAME.meta.patk; let dealer = ctx?.srcIid || null; if (ctx?.combat && pa) dealer = iid === pa.t ? pa.a : pa.t; const by = ctx?.by || (dealer && inst(dealer) ? zCtl(dealer) : null) || GAME.meta.active || null; return { t: 'dmg', u: iid, n, combat: !!ctx?.combat, by, dealer, who: by }; }")
# ready (outside the regroup ready step)
R("if (patch && patch.ex === false && !RGR_IN) { const x0 = GAME.seats[sid]?.cards?.[iid];",
  "if (patch && patch.ex === false && !RGR_IN) { const x9 = GAME?.seats?.[sid]?.cards?.[iid]; if (x9 && x9.ex && ['ground', 'space'].includes(x9.z)) evSoon({ t: 'ready', u: iid }); } if (patch && patch.ex === false && !RGR_IN) { const x0 = GAME.seats[sid]?.cards?.[iid];")
R("function regroupReady(sid) { const wasEx = ctlUnits(sid).filter(u => u.x.ex).map(u => u.iid); RGR_IN++; try { regroupReady0(sid, wasEx); } finally { RGR_IN--; } }",
  "function regroupReady(sid) { const wasEx = ctlUnits(sid).filter(u => u.x.ex).map(u => u.iid); RGR_IN++; try { regroupReady0(sid, wasEx); } finally { RGR_IN--; } try { for (const u of wasEx) if (inst(u) && !inst(u).ex) evSoon({ t: 'ready', u }); evSoon({ t: 'rgready', who: sid }); } catch { } }")
# draw
R("  const cards = {}; for (const i of got) cards[i] = { z: 'hand', k: nk() }; sp(sid, { cards, deck });",
  "  const cards = {}; for (const i of got) cards[i] = { z: 'hand', k: nk() }; sp(sid, { cards, deck }); evSoon({ t: 'draw', who: sid, n: got.length, n0: seatName(sid) });")
# initiative
R("const patch = { cnt: { [k]: sid } }; if (k === 'initiative') patch.init = sid; mp(patch);",
  "const patch = { cnt: { [k]: sid } }; if (k === 'initiative') patch.init = sid; mp(patch); if (k === 'initiative') evSoon({ t: 'init', who: sid });")
# attacks
R("  watch(l => /^when a friendly .*unit attacks$/.test(l) && hasTrait(def(ax), l), me);\n  if (!pendingTrigs().length) continueAttack();",
  "  watch(l => /^when a friendly .*unit attacks$/.test(l) && hasTrait(def(ax), l), me);\n  try { evWatch({ t: 'atk', a, tg: t, who: me, n: cname(a) }); } catch { }\n  if (!pendingTrigs().length) continueAttack();")
R("try { watch(l => /^when a friendly unit['’]s attack ends$/.test(l), me, { n: cname(a), who: me, cref: a });",
  "try { evWatch({ t: 'atkend', a, tg: t, who: me, n: cname(a), dfd: !!tx && tx.z !== 'base' && !inPlayU(t) }); } catch { } try { watch(l => /^when a friendly unit['’]s attack ends$/.test(l), me, { n: cname(a), who: me, cref: a });")
# deploy
R("log(`${seatName(sid)} deploys ${c.n}`); fireFor(iid, 'When Deployed', sid);", "log(`${seatName(sid)} deploys ${c.n}`); evSoon({ t: 'deploy', who: sid, u: iid, n: c.n }); fireFor(iid, 'When Deployed', sid);")
R("  log(`${seatName(sid)} deploys ${c.n} as a pilot on ${cname(veh)} (+${lp.up[0]}/+${lp.up[1]}). It is now a leader unit.`);",
  "  log(`${seatName(sid)} deploys ${c.n} as a pilot on ${cname(veh)} (+${lp.up[0]}/+${lp.up[1]}). It is now a leader unit.`); evSoon({ t: 'deploy', who: sid, u: iid, n: c.n }); evSoon({ t: 'attach', up: iid, host: veh, n: c.n });")
s=s.replace("function evQual(q, iid, s, o, info) {\n","let EV_PARSE = false;\nfunction evQual(q, iid, s, o, info) { if (EV_PARSE) return true;\n",1)
s=s.replace("window.__ts = {","window.__ts = { setEvParse: v => { EV_PARSE = v; }, evWatch, evMatch, evNorm, evQual,",1)
open(p,'w').write(s); print('ok')

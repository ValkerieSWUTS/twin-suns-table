p='/root/build/app.js'; s=open(p).read()
def R(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:90]); s=s.replace(a,b)
# conditions: reminder parentheses ("(including enemy units)", "(as a leader or unit)") and "If you control that unit"
R("function evalCond(sid, c, src) { c = String(c).trim()", "function evalCond(sid, c, src) { c = String(c).replace(/\\s*\\((?:including[^)]*|as a leader or (?:a )?unit)\\)/gi, '').trim()")
R("function evalControl(sid, cond, src) { if (/^you control (?:that unit|fewer units than that unit['’]s controller)$/i.test(String(cond).trim())) return evalCond2(sid, String(cond).trim(), src);",
  "function evalControl(sid, cond, src) { cond = String(cond).replace(/\\s*\\((?:including[^)]*|as a leader or (?:a )?unit)\\)/gi, '').trim(); if (/^that unit$/i.test(cond)) cond = 'you control that unit'; if (/^you control (?:that unit|fewer units than that unit['’]s controller)$/i.test(String(cond).trim())) return evalCond2(sid, String(cond).trim(), src);")
# new one-off kinds
R("const OK1 = ['defbuff',", "const OK1 = ['dblpow2', 'crefdraw', 'credcost', 'defafter', 'defbuff',")
R("  if (R(/^\\s*give the defending unit ([+\\-–]\\d+)\\/([+\\-–]\\d+) for this phase\\.?\\s*/i)) return E({ k: 'defbuff',",
  "  if (R(/^\\s*(?:you may )?double (?:his|her|its) power for this attack\\.?\\s*/i)) return E({ k: 'dblpow2' }, m);\n  if (R(/^\\s*that unit's controller draws (a|an|one|two|\\d+) cards?\\.?\\s*/i)) return E({ k: 'crefdraw', n: PNUM(m[1]), u: CREF || null }, m);\n  if (R(/^\\s*create credit tokens equal to (?:this|that|attached) unit's cost\\.?\\s*/i)) return E({ k: 'credcost' }, m);\n  if (R(/^\\s*defeat (?:this unit|it|that unit) after completing this attack\\.?\\s*/i)) return E({ k: 'defafter' }, m);\n  if (R(/^\\s*give the defending unit ([+\\-–]\\d+)\\/([+\\-–]\\d+) for this phase\\.?\\s*/i)) return E({ k: 'defbuff',")
R("    case 'defbuff': {", """    case 'dblpow2': { const pa = GAME.meta.patk; if (!pa || !inPlayU(pa.a)) { log(`${sn}: no attack in progress`); return 'chain'; } const n = stats(pa.a).p; applyFx2(A, { k: 'atkmod', ap: n, srcCtl: A }, null, sn, src); log(`${sn}: ${cname(pa.a)}'s power is doubled for this attack (+${n})`); return 'chain'; }
    case 'crefdraw': { const u = e.u || CREF; if (!u) { log(`${sn}: no unit to check`); return 'chain'; } const who = inPlayU(u) ? zCtl(u) : (GAME.meta.ldx?.iid === u && GAME.meta.dph?.l?.slice().reverse().find(q => q.iid === u)?.s) || u.split('-')[0]; const got = draw(who, e.n); log(`${sn}: ${seatName(who)} draws ${got.length}`); return 'chain'; }
    case 'credcost': { const x = src && inst(src); const c = x ? (def(x).c || 0) : 0; if (!c) { log(`${sn}: cost 0, so no Credit tokens`); return 'chain'; } sp(A, { credits: (GAME.seats[A].credits || 0) + c }); log(`${sn}: ${seatName(A)} creates ${c} Credit token${c > 1 ? 's' : ''}`); return 'chain'; }
    case 'defafter': { const pa = GAME.meta.patk; const u = pa && inPlayU(pa.a) ? pa.a : null; if (!u) { log(`${sn}: no attack in progress`); return 'chain'; } mp({ patk: { ...pa, after: ((pa.after || '') + ' Defeat it.').trim() } }); GAME.meta.patk = { ...pa, after: ((pa.after || '') + ' Defeat it.').trim() }; log(`${sn}: ${cname(u)} will be defeated after completing this attack`); return 'chain'; }
    case 'defbuff': {""")
# Mind Trick: the condition reader removes "If you control a Force unit," before the reader sees it
R("if (R(/^\\s*exhaust any number of units with a combined power of (\\d+) or less\\.?\\s*(if you control a Force unit, those units lose all abilities for this phase\\.?)?/i)) return E({ k: 'mtrick', c: +m[1], force: !!m[2] }, m);",
  "if (R(/^\\s*exhaust any number of units with a combined power of (\\d+) or less\\.?\\s*((?:if you control a Force unit, )?those units lose all abilities for this phase\\.?)?/i)) return E({ k: 'mtrick', c: +m[1], force: !!m[2] }, m);")
# chained follow-ups that name "the chosen unit"
R("  body = body.replace(/^If you do and /i, 'If ');\n  if (/^If /i.test(body)) {",
  "  body = body.replace(/^If you do and /i, 'If '); if (t && !Array.isArray(t) && inst(t)) body = body.replace(/\\bthe chosen unit\\b/gi, 'it').replace(/^also,?\\s+/i, '').replace(/^./, c => c.toUpperCase());\n  if (/^If /i.test(body)) {")
open(p,'w').write(s); print('ok')

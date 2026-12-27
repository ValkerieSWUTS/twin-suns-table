// ---------- always-on (passive) abilities ----------
// Text with no timing word ("This unit can't attack.", "While attacking, …", "Each friendly X unit gets …", "Coordinate — …").
// PVI() lists every such line in force right now: units, undeployed leaders, bases, upgrades (host = the unit or base they are on)
// and the static text upgrades grant ("Attached unit gains: “…”"). Everything below reads those lines.
const PV_NC = new Map();
function pvNorm(t) { t = String(t || ''); if (PV_NC.has(t)) return PV_NC.get(t); const r = t.replace(/\u00a0/g, ' ').replace(/[\u2010\u2011–]/g, '-').replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\([^)]*\)/g, '').replace(/(\w)\{/g, '$1 {').replace(/\}(?=\w)/g, '} ').replace(/[ \t]+/g, ' ').replace(/ ([.,])/g, '$1'); PV_NC.set(t, r); return r; }
const PV_LC = new Map();
const PV_LABEL = /^(?:Epic Action|Action\b|When(?:ever)? |On [A-Z]|Bounty\b|Smuggle\b|Piloting\b|Plot\b|Exploit\b|•|Attach to )/;
function pvParse(tx) { tx = String(tx || ''); if (PV_LC.has(tx)) return PV_LC.get(tx); const own = [], grants = [];
  for (const raw of pvNorm(tx).split('\n')) { const l = raw.trim().replace(/\.$/, ''); if (!l || (PV_LABEL.test(l) && !/^Attach to /.test(l))) continue;
    const q = /^(?:Attached (?:unit|base)|If attached unit is|While attached unit is)/.test(l) ? [...l.matchAll(/"([^"]+)"/g)].map(m => m[1].trim().replace(/\.$/, '')) : [];
    for (const g of q) if (!/^(?:Action|Epic|Bounty|When |On )/.test(g)) grants.push({ t: g, cond: /^If attached unit is/.test(l) });
    const bare = l.replace(/,? and:? "[^"]*"|\b(gains?):? ?"[^"]*"/g, '$1').trim(); if (!bare || /gains?,?$/.test(bare)) continue; for (const sen of bare.split(/(?<=[a-z\d"}%])\.\s+(?=[A-Z])/)) { const u = sen.trim().replace(/\.$/, ''); if (u && !PV_LABEL.test(u)) own.push(u); } }
  const r = { own, grants }; PV_LC.set(tx, r); return r; }
const PV_ST = new WeakMap();
let PVC = null, PVT = 0, PV_IN = 0;
function pvReset() { PVC = null; }
// a card's own text without the parts that depend on other cards (safe to call while working those out)
function pvTx(iid, x) { if (BY[x.c]?.t === 'Leader' && x.z !== 'up' && PVC?.brain) return ''; const d = def00(Object.assign(Object.create(null), x, { __ck: 1 })); return pvCoord(d.tx || '', iid, x); }
function pvBrain() { for (const s in GAME.seats) for (const x of Object.values(GAME.seats[s].cards || {})) if ((x.z === 'ground' || x.z === 'space') && x.c && /non-upgrade leader loses all abilities/i.test(BY[x.c]?.tx || '') && !noabOn(x)) return true; return false; }
// "Coordinate — X" is X while you control 3 or more units, and nothing otherwise
function pvCoord(tx, iid, x) { if (!tx || !/Coordinate\s*[—–-]/.test(tx)) return tx; let on = false;
  if (iid && ['ground', 'space', 'leader', 'base', 'up'].includes(x.z)) { const h = x.z === 'up' && x.at && inst(x.at) ? { sid: x.at.split('-')[0], x: inst(x.at) } : { sid: iid.split('-')[0], x }; const c = ctrlOf(h); on = ctlUnits(c).length >= 3; }
  if (!on) return tx.split('\n').filter(l => !/^\s*Coordinate\s*[—–-]/.test(l)).join('\n').replace(/[^\n]*gains:?\s*[“"]Coordinate\s*[—–-][^”"\n]*[”"]\.?/g, '');
  return tx.replace(/(^|\n)\s*Coordinate\s*[—–-]\s*/g, '$1').replace(/gains:?\s*[“"]Coordinate\s*[—–-]\s*([A-Z][a-z]+(?: \d+)?)\.?[”"]\.?/g, 'gains $1.'); }
function PVI() { const now = Date.now(); if (PVC && now - PVT < 40) return PVC; const L = [], id = new Map(); PVC = { L, id, brain: false, tr: false, lose: false }; PVT = now; if (!GAME?.seats) return PVC; PVC.brain = pvBrain();
  const add = (iid, x, ctl, lines, extra) => { for (const t of lines) L.push({ iid, x, ctl, t, ...extra }); };
  for (const o of allCards()) { id.set(o.x, o.iid); const z = o.x.z; if (z !== 'ground' && z !== 'space' && z !== 'leader' && z !== 'base' && z !== 'up') continue; if (z === 'leader' && o.x.side === 'U') continue;
    const tx = pvTx(o.iid, o.x); if (!tx) continue; const p = pvParse(tx);
    if (z === 'up') { const h = o.x.at && inst(o.x.at); if (!h) continue; add(o.iid, o.x, ctrlOf(o), p.own, { up: true, host: o.x.at });
      if (!(['ground', 'space'].includes(h.z) && noabOn(h))) for (const g of p.grants) { if (g.cond && !attachCondOk(tx, pvRaw(h))) continue; L.push({ iid: o.x.at, x: h, ctl: ctrlOf({ sid: o.x.at.split('-')[0], x: h }), t: g.t, via: o.iid }); } }
    else add(o.iid, o.x, ctrlOf(o), p.own, {}); }
  const c = PVC || { L, id }; c.tr = L.some(e => /\btraits?\b/.test(e.t)); c.lose = L.some(e => /\bloses? [A-Z]/.test(e.t)); c.marchion = L.filter(e => /^Each friendly unit's Raid is doubled$/.test(e.t)); return c; }
// text changes on the card itself: "Coordinate — X", and Brain Invaders on leaders. The printed text stays in txd.
function pvAdj(d, x) { if (!d.tx) return d; if (/Coordinate\s*[—–-]/.test(d.tx)) { const iid = PVI().id.get(x) || iidOf(x); const tx = pvCoord(d.tx, iid, x); if (tx !== d.tx) d = { ...d, tx, txd: d.txd || d.tx, kw: (d.kw || []).filter(k => !CKW.includes(k)) }; }
  if (x.z !== 'up' && x.c && BY[x.c]?.t === 'Leader' && PVI().brain) d = { ...d, tx: d.tx.split('\n').filter(l => /^\s*Epic Action/.test(l)).join('\n'), txd: d.txd || d.tx, kw: [], gkw: [] };
  return d; }
function def0(x) { const d = def00(x); return x && !x.__ck && !x.__nb && GAME?.meta && x.z && ['leader', 'base', 'up'].includes(x.z) ? pvAdj(d, x) : d; }
// board conditions that whileOk and evalControl don't read
function pvWhile(c, sid, iid) { let m; const x = (iid && inst(iid)) || {}, us = ctlUnits(sid), oth = us.filter(u => u.iid !== iid); c = c.replace(/’/g, "'").replace(/\s*\((?:including|unless|as a leader)[^)]*\)/g, '').trim();
  if (/^this unit is in the (space|ground) arena$/i.test(c)) return x.z === c.match(/space|ground/i)[0].toLowerCase();
  if (/^you've attacked with a token unit this phase$/i.test(c)) return (phT().at?.[sid] || []).some(q => q && q.tok);
  if ((m = c.match(/^there are (\d+) or more different costs among cards in your discard pile$/i))) return new Set(zoneList(sid, 'discard').map(i => pvRaw(inst(i)).c || 0)).size >= +m[1];
  if ((m = c.match(/^there are at least (\d+) aspects among other friendly units$/i))) return new Set(oth.flatMap(u => pvRaw(u.x).as || [])).size >= +m[1];
  if ((m = c.match(/^there are (\d+) or more \{(\w+)\} ?aspect icons among friendly units and upgrades$/i))) { const a = ASPI[m[2]]; return allCards().filter(o => ['ground', 'space', 'up'].includes(o.x.z) && ctrlOf(o) === sid).reduce((n, o) => n + (pvRaw(o.x).as || []).filter(q => q === a).length, 0) >= +m[1]; }
  if ((m = c.match(/^your base has (\d+) or more damage on it$/i))) return (inst(baseOf(sid))?.d || 0) >= +m[1];
  if ((m = c.match(/^you control (a|an|another) (ground|space|damaged|undamaged|exhausted|ready|upgraded|token|leader) unit$/i))) return (/another/i.test(m[1]) ? oth : us).some(u => unitHas(u, m[2].toLowerCase()));
  if ((m = c.match(/^an opponent controls an? (ground|space|damaged|undamaged|exhausted|ready|upgraded|token|leader) unit$/i))) return opps(sid).some(o => ctlUnits(o).some(u => unitHas(u, m[1].toLowerCase())));
  if (/^an enemy unit has been defeated this phase$/i.test(c)) return defeatedThisPhase().some(e => e.s !== sid);
  if (/^this unit has a Pilot on it$/i.test(c)) return attachedTo(iid).some(isPilotOn);
  if (/^it's the first round of the game$/i.test(c)) return (GAME.meta.round || 1) === 1;
  if ((m = c.match(/^you control (?:an? )?([A-Z]\w+) unit or an? \1 upgrade$/))) return us.some(u => hasTraitW(def(u.x), m[1])) || allCards().some(o => o.x.z === 'up' && ctrlOf(o) === sid && hasTraitW(def(o.x), m[1]));
  if ((m = c.match(/^you control an? ([A-Z][\w ]*?) leader$/))) return allCards().some(o => ctrlOf(o) === sid && BY[o.x.c]?.t === 'Leader' && ['ground', 'space', 'leader', 'up'].includes(o.x.z) && hasTraitW(def(o.x), m[1]));
  if ((m = c.match(/^you control an? ([A-Z][\w ]*?) upgrade$/))) return allCards().some(o => o.x.z === 'up' && ctrlOf(o) === sid && hasTraitW(def(o.x), m[1]));
  if (/^you control an upgraded base$/i.test(c)) return attachedTo(baseOf(sid)).length > 0;
  if ((m = c.match(/^you control (a|another) (?:\w+ )?unit that costs (\d+) or (more|less)$/i))) return (m[1] === 'a' ? us : oth).some(u => m[3] === 'more' ? (def(u.x).c || 0) >= +m[2] : (def(u.x).c || 0) <= +m[2]);
  if ((m = c.match(/^you control (a|another) (non-unique|unique) unit$/i))) return (m[1] === 'a' ? us : oth).some(u => !!(def(u.x).u && !u.x.tok) === (m[2] === 'unique'));
  if ((m = c.match(/^an opponent controls an? (non-unique|unique) unit$/i))) return opps(sid).some(o => ctlUnits(o).some(u => !!(def(u.x).u && !u.x.tok) === (m[1] === 'unique')));
  if ((m = c.match(/^you control (\d+) or more (exhausted|damaged|ready|upgraded|token|ground|space) units$/i))) return us.filter(u => m[2] === 'ready' ? !u.x.ex : m[2] === 'exhausted' ? !!u.x.ex : unitHas(u, m[2].toLowerCase())).length >= +m[1];
  if ((m = c.match(/^you control another (?:([A-Z]\w+) or )?([A-Z]\w+) card$/))) return allCards().some(o => o.iid !== iid && ctrlOf(o) === sid && ['ground', 'space', 'up', 'leader', 'base'].includes(o.x.z) && [m[1], m[2]].filter(Boolean).some(t => hasTraitW(def(o.x), t)));
  if ((m = c.match(/^you control (an?|another) ([A-Z]\w+) or ([A-Z]\w+) unit$/))) return (m[1] === 'another' ? oth : us).some(u => hasTraitW(def(u.x), m[2]) || hasTraitW(def(u.x), m[3]));
  if (/^another friendly unit has (Ambush|Grit|Hidden|Overwhelm|Raid|Restore|Saboteur|Sentinel|Shielded)$/.test(c)) { const k = c.split(' ').pop(); return oth.some(u => hasKw(def(u.x), k)); }
  return null; }
function pvPer(c, sid, iid) { let m; const x = (iid && inst(iid)) || {}, us = ctlUnits(sid), oth = us.filter(u => u.iid !== iid), foes = allCards().filter(o => pvUnit(o) && ctrlOf(o) !== sid); c = c.replace(/’/g, "'").replace(/\s*\((?:including|friendly and|as a)[^)]*\)/g, '').trim();
  if (/^other friendly unit$/i.test(c)) return oth.length; if (/^(?:friendly unit|unit you control)$/i.test(c)) return us.length; if (/^other exhausted friendly unit$/i.test(c)) return oth.filter(u => u.x.ex).length; if (/^enemy unit$/i.test(c)) return foes.length;
  if (/^damaged unit$/i.test(c)) return us.concat(foes).filter(u => u.x.d > 0).length; if (/^damaged enemy unit$/i.test(c)) return foes.filter(u => u.x.d > 0).length; if (/^damaged ground unit$/i.test(c)) return us.concat(foes).filter(u => u.x.d > 0 && u.x.z === 'ground').length;
  if (/^resources you control$/i.test(c)) return resCount(sid).all; if (/^exhausted resource you control$/i.test(c)) return zoneList(sid, 'resource').filter(i => inst(i).ex).length;
  if (/^upgrade on other friendly units$/i.test(c)) return oth.reduce((n, u) => n + pvUpN(u), 0); if (/^upgrade on (?:him|her|it|this unit)$/i.test(c) && pvUnitX(x)) return pvUpN({ iid, x }); if (/^upgrade on your base$/i.test(c)) return attachedTo(baseOf(sid)).length; if (/^friendly upgrade$/i.test(c)) return allCards().filter(o => o.x.z === 'up' && ctrlOf(o) === sid).length;
  if (/^other unit with 0 power$/i.test(c)) return us.concat(foes).filter(u => u.iid !== iid && stats(u.iid).p === 0).length; if (/^captured card it's guarding$/i.test(c)) return capturedBy(iid).length;
  if ((m = c.match(/^card named (.+?) in your discard pile$/i))) return zoneList(sid, 'discard').filter(i => pvRaw(inst(i)).n === m[1]).length; if ((m = c.match(/^([A-Z][\w ]*?) card in your discard pile$/))) return zoneList(sid, 'discard').filter(i => hasTraitW(def(inst(i)), m[1])).length;
  if (/^damage on (?:it|him|her|this unit)$/i.test(c)) return x.d || 0; if (/^Weakness token on this unit$/i.test(c)) return x.wk || 0;
  if (/^different aspect among (?:units you control|friendly units)$/i.test(c)) return new Set(us.flatMap(u => def(u.x).as || [])).size;
  if ((m = c.match(/^([A-Z][\w ]*?) unit you control$/))) return us.filter(u => hasTraitW(def(u.x), m[1])).length; if ((m = c.match(/^other friendly ([A-Z][\w ' -]*?)$/)) && !/\bunits?\b/.test(m[1])) return oth.filter(u => def(u.x).n === m[1]).length;
  return null; }
// upgrades on a unit, counting the tokens on it (Shield, Experience, Advantage and Weakness tokens are upgrades)
const pvUpN = o => attachedTo(o.iid).length + (o.x.sh || 0) + (o.x.xp || 0) + (o.x.adv || 0) + (o.x.wk || 0);
function pvRaw(x) { return def00(Object.assign(Object.create(null), x, { __ck: 1 })); }
const pvUnit = o => o.x.z === 'ground' || o.x.z === 'space';
const pvLinesOf = iid => PVI().L.filter(e => e.iid === iid && !e.up);
const pvUps = host => PVI().L.filter(e => e.up && e.host === host);
const pvHas = (sid, re) => PVI().L.some(e => !e.up && e.ctl === sid && e.x.z !== 'leader' && re.test(e.t));
const pvAny = re => PVI().L.some(e => !e.up && re.test(e.t));
const pvCtl = iid => { const x = inst(iid); return x ? ctrlOf({ sid: iid.split('-')[0], x }) : null; };
// ---- traits, lost keywords, leader status ----
let PV_TB = 0;
function pvTraits(iid, x, tr) { if (PV_TB || !GAME?.seats) return tr; PV_TB++; let out = null; const put = t => { if (!(out || tr).some(q => q.toLowerCase() === t.toLowerCase())) (out ||= [...tr]).push(t); };
  try { const unit = x.z === 'ground' || x.z === 'space', own = iid.split('-')[0], ctl = ctrlOf({ sid: own, x }); const L = PVI().L; let m; const noab = unit && noabOn(x);
    if (x.c && /gains each friendly leader's traits except Force/i.test(pvNorm(BY[x.c]?.tx)) && !noab) for (const o of allCards()) if (BY[o.x.c]?.t === 'Leader' && ctrlOf(o) === ctl) for (const t of pvRaw(o.x).tr || []) if (t !== 'Force') put(t);
    const lose = [];
    for (const e of L) { if (!/trait/i.test(e.t)) continue;
      if (e.up) { if (e.host !== iid || !unit) continue; if ((m = e.t.match(/^While attached unit has (\d+) or more upgrades on it, it gains the ([A-Z][\w ]*?) trait/))) { if (attachedTo(iid).length + (x.sh || 0) + (x.xp || 0) + (x.adv || 0) + (x.wk || 0) >= +m[1]) put(m[2]); continue; } if ((m = e.t.match(/gains the ([A-Z][\w ]*?) trait/))) put(m[1]); if ((m = e.t.match(/^Attached unit loses the ([A-Z][\w ]*?) trait/))) lose.push(m[1]); continue; }
      if (e.ctl !== ctl && !/unit you own/.test(e.t)) continue;
      if ((m = e.t.match(/^Friendly leaders gain the ([A-Z][\w ]*?) trait/)) && (BY[x.c]?.t === 'Leader' || (unit && isLdrU(iid, x))) && e.ctl === ctl) put(m[1]);
      if ((m = e.t.match(/^Each friendly ([A-Z]\w+) unit and each \1 unit you own that isn't in play gains the ([A-Z][\w ]*?) trait/)) && tr.includes(m[1]) && (unit ? e.ctl === ctl : (x.z !== 'up' && e.ctl === own && BY[x.c]?.t === 'Unit'))) put(m[2]); }
    if (lose.length) out = (out || tr).filter(t => !lose.includes(t));
  } catch (e) { if (window.__ts) console.warn('pvTraits', e); } finally { PV_TB--; } return out || tr; }
let PV_LB = 0;
function pvLost(iid, x) { if (PV_LB || !(x.z === 'ground' || x.z === 'space')) return []; PV_LB++; const out = []; let m;
  try { const ctl = pvCtl(iid); for (const e of PVI().L) { if (!/\bloses? /i.test(e.t)) continue;
    if ((m = e.t.match(/^(All|Enemy|Friendly|Each enemy|Each friendly) units? loses? ((?:[A-Z]\w+)(?:(?:, | and )[A-Z]\w+)*)$/)) && !e.up) { if (/enemy/i.test(m[1]) && e.ctl === ctl) continue; if (/friendly/i.test(m[1]) && e.ctl !== ctl) continue; out.push(...KWLIST(m[2]).map(k => k[0])); }
    else if (e.iid === iid && !e.up && (m = e.t.match(/^While (.+?), (?:this unit|it|he|she) loses ([A-Z]\w+) and gains/)) && whileOk(m[1], ctl, iid)) out.push(m[2]); }
  } catch (e) { if (window.__ts) console.warn('pvLost', e); } finally { PV_LB--; } return out; }
// ---- keywords ----
function pvKw(iid, x, d, sid, give) { let m; const me = { iid, sid: iid.split('-')[0], x };
  for (const e of PVI().L) { if (!/\bgains? /.test(e.t)) continue; const key = q => e.iid + '|' + pvKey(q || e.t);
    if (e.up) { if (e.host !== iid) continue;
      if ((m = e.t.match(/^While (.+?), attached unit gains (.+)$/))) { if (whileOk(m[1], e.ctl, iid)) for (const [k, n] of KWLIST(m[2])) give(k, n, key()); }
      else if ((m = e.t.match(/^While attached unit is (exhausted|ready|damaged|undamaged|upgraded), (?:it|he|she) gains (.+)$/))) { if (unitHas(me, m[1])) for (const [k, n] of KWLIST(m[2])) give(k, n, key()); }
      else if ((m = e.t.match(/^If attached unit is (?:an? )?(.+?), (?:it|he|she) gains (.+)$/))) { if (attachCondOk(`If attached unit is ${m[1]}, it gains`, d)) for (const [k, n] of KWLIST(m[2])) give(k, n, key()); }
      else if ((m = e.t.match(/^Attached unit (?:gets [+-]\d+\/[+-]\d+ and )?(?:loses the [A-Z]\w+ trait and )?gains (.+)$/)) && inst(iid) && ['ground', 'space'].includes(x.z)) for (const [k, n] of KWLIST(m[1])) give(k, n, key());
      continue; }
    if (e.iid === iid) {
      if ((m = e.t.match(/^While (.+?), (?:this unit|it|he|she) (?:gets [+-]\d+\/[+-]\d+ and )?(?:loses [A-Z]\w+ and )?gains (.+)$/)) && !/^(?:this unit is )?(?:attacking|defending)/.test(m[1])) { const ks = KWLIST(m[2]); if (ks.length && whileOk(m[1], sid, iid)) for (const [k, n] of ks) give(k, n, key()); continue; }
      if ((m = e.t.match(/^This unit gains (Raid|Restore) (\d+) for each (.+)$/))) { const n = perCount(m[3], sid, iid) * +m[2]; if (n) give(m[1], n, key()); continue; }
      if ((m = e.t.match(/^For each (.+?), this unit gets \S+ and gains (Raid|Restore) (\d+)$/))) { const n = perCount(m[1], sid, iid) * +m[3]; if (n) give(m[2], n, key()); continue; }
      if (/^(?:This|While (?:this|you)[^,]*, (?:this|it|he|she)\b)/.test(e.t) || e.via) continue; }
    if (!['ground', 'space'].includes(x.z)) continue; const g = pvGroup(e.t, 'gain'); if (!g || !g.kws.length) continue; if (!pvIn(g, e, me, d)) continue; for (const [k, n] of g.kws) give(k, n, key()); } }
const pvKey = t => String(t).toLowerCase().replace(/[^a-z0-9]/g, '');
// "[While C, ][Each other|Other|Each|Enemy…] [w] unit(s) [qualifier] gets +P/+H [and gains K]" / "… gains K"
const PV_GC = new Map();
function pvGroup(t, kind) { const ck = kind + t; if (PV_GC.has(ck)) return PV_GC.get(ck); let r = null; let s = t, cond = null; const w0 = s.match(/^While (.+?), (.+)$/); if (w0) { cond = w0[1]; s = w0[2]; }
  const m = !/^(?:This|Attached|If|For|The|You|Ignore|Advantage|Damage|Base)\b/.test(s) && !/ while (?:attacking|defending)|for this (?:phase|attack)|is (?:attacking|defending)/i.test(t) && s.match(/^(?:(Each other|Other|Each|All) )?(friendly |enemy )?(.*?)\s?units?( you control)?(?: (that costs? (\d+) or (less|more)|with Sentinel|with (\d+) or more different keywords|that has 1 or more keywords|with no abilities|named ([\w' -]+?)|that was healed this phase|with the most power among friendly units))? (?:gets? ([+-]\d+)\/([+-]\d+)( for each damage on it)?(?: and gains? (.+))?|gains? (.+))$/i);
  if (m && !/\bthis\b/i.test(m[3] || '')) { const q = m[5] || ''; r = { cond, other: /other/i.test(m[1] || ''), side: (m[2] || '').trim().toLowerCase() || (m[4] ? 'friendly' : ''), w: (m[3] || '').trim().toLowerCase(), costN: m[6] ? +m[6] : null, costD: (m[7] || '').toLowerCase(), sent: /with Sentinel/.test(q), kwn: m[8] ? +m[8] : /1 or more keywords/.test(q) ? 1 : 0, noab: /no abilities/.test(q), named: m[9] || null, healed: /healed/.test(q), most: /most power/.test(q), p: m[10] ? +m[10] : 0, h: m[11] ? +m[11] : 0, perDmg: !!m[12], stat: !!m[10], kws: KWLIST(m[13] || m[14] || '') }; if (!r.stat && !r.kws.length) r = null; }
  PV_GC.set(ck, r); return r; }
function pvIn(g, e, me, d) { const ctl = ctrlOf(me); if (g.other && e.iid === me.iid) return false; if (g.side === 'friendly' && e.ctl !== ctl) return false; if (g.side === 'enemy' && e.ctl === ctl) return false;
  if (g.w && !unitHas(me, g.w)) return false; if (g.costN != null && (g.costD === 'more' ? (d.c || 0) < g.costN : (d.c || 0) > g.costN)) return false; if (g.named && d.n !== g.named) return false;
  if (g.sent && !hasKw(CKW_BUSY ? def00(Object.assign(Object.create(null), me.x, { __ck: 1 })) : d, 'Sentinel')) return false; if (g.kwn && kwOf(d).length < g.kwn) return false;
  if (g.noab && (/[a-z]/i.test(pvNorm(d.tx).trim()) || (d.gkw || []).length || attachedTo(me.iid).some(u => /gains?/i.test(pvNorm(def00(u.x).tx || ''))))) return false; if (g.healed && me.x.hlk !== phaseKey()) return false;
  if (g.most) { const best = Math.max(...ctlUnits(ctl).map(u => stats(u.iid).p)); if (stats(me.iid).p < best) return false; }
  return !g.cond || whileOk(g.cond, e.ctl, e.iid); }
// ---- power and HP ----
function pvAura(iid, x, d) { const r = { p: 0, h: 0, src: [] }, me = { iid, sid: iid.split('-')[0], x }, ctl = ctrlOf(me); let m; const f = n => (n >= 0 ? '+' : '') + n; const put = (p, h, n) => { if (!p && !h) return; r.p += p; r.h += h; r.src.push(`${n} ${f(p)}/${f(h)}`); };
  for (const e of PVI().L) { if (!/ gets? [+-]\d/.test(e.t)) continue; if (e.up) { if (e.host === iid && x.c !== undefined && (m = e.t.match(/^Attached unit gets ([+-]\d+)\/([+-]\d+) and gains/)) && !inst(e.iid)?.mp && !inst(e.iid)?.mh) put(+m[1], +m[2], pvRaw(e.x).n); continue; }
    if (e.iid === iid) { const lab = e.via && inst(e.via) ? pvRaw(inst(e.via)).n : 'own ability';
      if ((m = e.t.match(/^This unit gets ([+-]\d+)\/([+-]\d+)$/))) { put(+m[1], +m[2], lab); continue; }
      if ((m = e.t.match(/^While (.+?), (?:this unit|he|she|it) gets ([+-]\d+)\/([+-]\d+)(?: and gains .*)?$/))) { if (!/attacking|defending/.test(m[1]) && whileOk(m[1], ctl, iid)) put(+m[2], +m[3], lab); continue; }
      if ((m = e.t.match(/^This unit gets ([+-]\d+)\/([+-]\d+) for (?:each|every (\d+)) (.+)$/))) { const n = Math.floor(perCount(m[4], ctl, iid) / (+m[3] || 1)); put(+m[1] * n, +m[2] * n, lab); continue; }
      if ((m = e.t.match(/^For each (.+?), this unit gets ([+-]\d+)\/([+-]\d+)/))) { const n = perCount(m[1], ctl, iid); put(+m[2] * n, +m[3] * n, lab); continue; }
      if ((m = e.t.match(/^This unit gets ([+-]\d+)\/([+-]\d+) if (.+?) and ([+-]\d+)\/([+-]\d+) if (.+)$/))) { if (whileOk(m[3], ctl, iid)) put(+m[1], +m[2], lab); if (whileOk(m[6], ctl, iid)) put(+m[4], +m[5], lab); continue; }
      if (/^This /.test(e.t)) continue; }
    const g = pvGroup(e.t, 'stat'); if (!g || !g.stat || !pvIn(g, e, me, d)) continue; const k = g.perDmg ? x.d || 0 : 1; put(g.p * k, g.h * k, pvRaw(e.x).n); }
  return r; }
// "printed power is considered to be N and its printed HP is considered to be N"
function pvPrinted(iid) { let m; const ctl = pvCtl(iid); for (const e of PVI().L) { if (!/considered to be/.test(e.t)) continue; if (e.up && e.host === iid && (m = e.t.match(/^Attached unit's printed power is considered to be (\d+) and its printed HP is considered to be (\d+)/))) return [+m[1], +m[2]];
    if (!e.up && e.ctl === ctl && (m = e.t.match(/^While (.+?), their printed power is considered to be (\d+) and printed HP is considered to be (\d+)/)) && whileOk(m[1], ctl, e.iid)) return [+m[2], +m[3]]; } return null; }
// ---- who can attack, and what can be attacked ----
function pvAtkWhy(a, t) { const ax = inst(a); if (!ax || !pvUnitX(ax)) return null; const ctl = pvCtl(a), n = def(ax).n; const isB = t && inst(t)?.z === 'base'; let m;
  for (const e of [...pvLinesOf(a), ...pvUps(a)]) { if (!/can't attack/.test(e.t)) continue;
    if (/^(?:This|Attached) unit can't attack$/.test(e.t)) return `${n} can’t attack`;
    if (/^This unit can't attack unless it's damaged$/.test(e.t) && !(ax.d > 0)) return `${n} can’t attack unless it’s damaged`;
    if (isB && /^(?:This|Attached) unit can't attack bases$/.test(e.t)) return `${n} can’t attack bases`;
    if (isB && (m = e.t.match(/^While (.+?), this unit can't attack bases$/)) && whileOk(m[1], ctl, a)) return `${n} can’t attack bases right now`; }
  if (t && !isB && pvNoAtk(inst(t), t)) return `${def(inst(t)).n} can’t be attacked right now`;
  return null; }
const pvUnitX = x => !!x && (x.z === 'ground' || x.z === 'space');
function pvNoAtk(x, iid) { if (!pvUnitX(x)) return false; const I = PVI(); iid = iid || I.id.get(x) || iidOf(x); if (!iid) return false; const ctl = ctrlOf({ sid: iid.split('-')[0], x }); let m;
  for (const e of I.L) { if (!/can't be attacked/.test(e.t)) continue;
    if (e.iid === iid && !e.up) { if (/^This unit can't be attacked$/.test(e.t)) return !hasKw(def(x), 'Sentinel'); if ((m = e.t.match(/^This unit can't be attacked while (.+)$/) || e.t.match(/^While (.+?), (?:this unit|it|he|she) can't be attacked$/)) && whileOk(m[1], ctl, iid)) return !hasKw(def(x), 'Sentinel'); }
    if (e.ctl === ctl && /^Friendly units that have damaged an opponent's base this phase can't be attacked$/.test(e.t) && x.dob === phaseKey()) return !hasKw(def(x), 'Sentinel'); }
  return false; }
// other arenas this unit can attack into
function pvArenas(a, z) { const out = [z]; for (const e of pvLinesOf(a)) { if (/may attack units in either arena/i.test(e.t)) return ['ground', 'space']; const m = e.t.match(/^This unit can attack (?:units in the (ground|space) arena|(ground|space) units)$/); if (m) out.push(m[1] || m[2]); } return out; }
const pvAmb = a => GAME.meta.amba?.a === a && GAME.meta.amba.k === phaseKey();
function pvAmbBase(sid) { return pvHas(sid, /^Friendly units can attack bases while using Ambush$/); }
// ---- combat: "while attacking" / "while defending" ----
function pvAtkCond(c, a, t) { c = c.trim(); let m; const tx = inst(t), base = tx?.z === 'base', td = base ? null : def(tx); if (/^(?:this unit is )?attacking$/.test(c)) return true; c = c.replace(/^this unit is /, '');
  if (/^attacking a base$/.test(c)) return base; if (/^attacking using Ambush$/.test(c)) return pvAmb(a); if (/^attacking, if no other units have attacked this phase$/.test(c)) return !Object.values(phT().at || {}).flat().some(q => q && q.iid !== a);
  if (base || !/^attacking /.test(c)) return false;
  if (/^attacking an? (?:enemy )?unit$/.test(c)) return true; if ((m = c.match(/^attacking an? unit that costs (\d+) or less$/))) return (td.c || 0) <= +m[1]; if (/^attacking a unit with a Bounty$/.test(c)) return bountyOf(t).length > 0;
  if (/^attacking an exhausted unit that didn't enter play this phase$/.test(c)) return !!tx.ex && tx.ent !== phaseKey(); if ((m = c.match(/^attacking an? (.+?) unit$/))) return unitHas({ iid: t, sid: t.split('-')[0], x: tx }, m[1].toLowerCase()); return false; }
function pvCombat(a, t) { const r = { ap: 0, dp: 0, dh: 0, ow: false, noow: false, af: false, df: false, dfMay: false, notes: [] }; const ax = inst(a), tx = inst(t); if (!ax || !tx) return r; const A = pvCtl(a), base = tx.z === 'base', D = base ? t.split('-')[0] : pvCtl(t); let m;
  const nm = e => pvRaw(e.via && inst(e.via) ? inst(e.via) : e.x).n, sg = n => (n >= 0 ? '+' : '') + n; const atk = (p, e) => { r.ap += p; r.notes.push(`${nm(e)}: attacker ${sg(p)}/+0`); }, dfd = (p, h, e) => { r.dp += p; r.dh += h; r.notes.push(`${nm(e)}: defender ${sg(p)}/${h ? sg(h) : p < 0 ? '-0' : '+0'}`); }; const own = { iid: a, sid: a.split('-')[0], x: ax };
  for (const e of PVI().L) { const s = e.t; if (!/attack|defend/.test(s)) continue;
    if (e.up) { if (e.host === a) { if ((m = s.match(/^Attached unit gets ([+-]\d+)\/[+-]\d+ while attacking a base$/)) && base) atk(+m[1], e); }
      else if (e.host === t && !base) { if ((m = s.match(/^While attached unit is defending, the attacker gets ([+-]\d+)\/[+-]\d+$/))) atk(+m[1], e); if (/^While attached unit is defending, the attacker loses Overwhelm$/.test(s)) { r.noow = true; r.notes.push(`${nm(e)}: the attacker loses Overwhelm`); } } continue; }
    if (e.iid === a) {
      if ((m = s.match(/^While ((?:this unit is )?attacking.*?), (?:this unit|it|he|she) gets ([+-]\d+)\/[+-]\d+(?: and gains (\w+))?$/)) && pvAtkCond(m[1], a, t)) { atk(+m[2], e); if (m[3] === 'Overwhelm') r.ow = true; continue; }
      if ((m = s.match(/^This unit gets ([+-]\d+)\/[+-]\d+ while (attacking.*)$/)) && pvAtkCond(m[2], a, t)) { atk(+m[1], e); continue; }
      if (!base && (m = s.match(/^While (this unit is attacking.*?), the defending unit gets ([+-]\d+)\/([+-]\d+)$/)) && pvAtkCond(m[1], a, t)) { dfd(+m[2], +m[3], e); continue; }
      if (!base && (m = s.match(/^While (attacking.*?), this unit deals combat damage before the defend(?:er|ing unit)$/)) && pvAtkCond(m[1], a, t)) { r.af = true; continue; }
      if (!base && /^While attacking, you may have the defending unit deal combat damage before this unit$/.test(s)) { r.dfMay = true; continue; }
      if (!base && /^While attacking or defending, this unit deals combat damage after the other/.test(s)) { r.df = true; continue; } }
    if (e.iid === t && !base) {
      if ((m = s.match(/^This unit gets ([+-]\d+)\/([+-]\d+) while defending$/) || s.match(/^While (?:this unit is )?defending, (?:this unit|it|he|she) gets ([+-]\d+)\/([+-]\d+)$/))) { dfd(+m[1], +m[2], e); continue; }
      if ((m = s.match(/^While this unit is defending, the attacker gets ([+-]\d+)\/[+-]\d+$/))) { atk(+m[1], e); continue; }
      if (/^While attacking or defending, this unit deals combat damage after the other/.test(s)) { r.af = true; continue; } }
    if (e.ctl === A) {
      if (!base && (m = s.match(/^While (a|another) friendly unit is attacking( using Ambush)?, the defending unit gets ([+-]\d+)\/([+-]\d+)$/)) && !(m[1] === 'another' && e.iid === a) && (!m[2] || pvAmb(a))) dfd(+m[3], +m[4], e);
      if (!base && /^While a friendly unit is attacking a damaged unit, the attacker gains Overwhelm$/.test(s) && (tx.d || 0) > 0) { r.ow = true; r.notes.push(`${nm(e)}: the attacker gains Overwhelm`); }
      if (!base && (m = s.match(/^Each friendly unit that costs (\d+) or less gets ([+-]\d+)\/[+-]\d+ and gains (\w+) while attacking an enemy unit$/)) && (def(ax).c || 0) <= +m[1]) { atk(+m[2], e); if (m[3] === 'Overwhelm') r.ow = true; }
    } else if ((m = s.match(/^Enemy (.*?)\s?units get ([+-]\d+)\/[+-]\d+ while attacking$/)) && (!m[1] || unitHas(own, m[1].toLowerCase()))) atk(+m[2], e);
    else if (!base && e.ctl !== D && (m = s.match(/^Each (.*?)\s?enemy unit gets ([+-]\d+)\/([+-]\d+) while defending$/)) && (!m[1] || unitHas({ iid: t, sid: t.split('-')[0], x: tx }, m[1].toLowerCase()))) dfd(+m[2], +m[3], e);
    if (e.ctl === A && !base && e.ctl !== D && (m = s.match(/^Each (.*?)\s?enemy unit gets ([+-]\d+)\/([+-]\d+) while defending$/)) && (!m[1] || unitHas({ iid: t, sid: t.split('-')[0], x: tx }, m[1].toLowerCase()))) dfd(+m[2], +m[3], e);
    if (e.ctl === D && !base) { if ((m = s.match(/^While (a|another) friendly (.*?)\s?unit is defending, it gets ([+-]\d+)\/([+-]\d+)( for each Raid it has)?$/)) && !(m[1] === 'another' && e.iid === t) && (!m[2] || unitHas({ iid: t, sid: t.split('-')[0], x: tx }, m[2].toLowerCase()))) { const k = m[5] ? kwNum(def(tx), 'Raid', t) : 1; if (k) dfd(+m[3] * k, +m[4] * k, e); } } }
  return r; }
// ---- costs ----
const pvPlays = sid => (phT().pl?.[sid] || []).filter(Boolean);
const pvCard = p => (p.iid && inst(p.iid) && BY[inst(p.iid).c]) || {};
function pvMiss(sid, c) { const pool = new Set(seatAspects(sid)); return (c.as || []).filter(a => !pool.has(a)); }
// aspect penalties to ignore (in resources) for this card; t = the unit an upgrade goes on
function pvIgnore(sid, c, t) { const miss = pvMiss(sid, c); if (!miss.length || !GAME?.meta?.phase) return 0; const all = miss.length * 2; const T = c.tr || [], U = c.t === 'Unit', has = w => { for (const q of w.replace(/\}/g, '} ').split(/\s+/).filter(Boolean)) { const neg = /^non-/.test(q), b = neg ? q.slice(4) : q; const ok = /^\{/.test(b) ? (c.as || []).includes(ASPI[b.slice(1, -1)]) : T.some(z => z.toLowerCase() === b.toLowerCase()); if (neg ? ok : !ok) return false; } return true; };
  let m; const self = pvNorm(c.tx); if ((m = self.match(/While playing this unit, ignore (?:her|his|its) \{(\w+)\} aspect penalty if you control ([^.\n]+)/)) && U && miss.includes(ASPI[m[1]]) && whileOk('you control ' + m[2].trim(), sid, null)) return 2;
  if (t && c.t === 'Upgrade' && (m = self.match(/While playing this upgrade on an? (\w+) unit, ignore its aspect penalty/)) && inst(t) && hasTraitW(def(inst(t)), m[1])) return all;
  for (const e of PVI().L) { if (e.up || e.ctl !== sid || !/ignore the aspect penalt/i.test(e.t)) continue; let s = e.t; if ((m = s.match(/^While (.+?), (ignore .+)$/))) { if (!whileOk(m[1], sid, e.iid)) continue; s = m[2]; }
    if ((m = s.match(/^ignore the aspect penalt(?:y|ies) on (?!the first|each)(.*?)\s?(units|cards) you play$/i)) && (m[2] === 'cards' || U) && has(m[1])) return all;
    if ((m = s.match(/^ignore the aspect penalties on the first (\w+) unit you play each round$/i)) && U && has(m[1]) && !pvPlays(sid).some(p => p.t === 'Unit' && (p.tr || []).includes(m[1]))) return all;
    if (/^ignore the aspect penalties of the first non-unit card you play each phase$/i.test(s) && !U && !pvPlays(sid).some(p => p.t !== 'Unit')) return all;
    if (t && e.iid === t && (m = s.match(/^ignore the aspect penalties on each (\w+) upgrade you play on this unit$/i)) && c.t === 'Upgrade' && T.includes(m[1])) return all; }
  for (const i of zoneList(sid, 'discard')) if ((m = pvNorm(BY[inst(i).c]?.tx).match(/While this unit is in your discard pile, ignore the aspect penalties on cards you play named ([^.\n]+)/)) && c.n === m[1].trim()) return all;
  return 0; }
// discounts from cards in play that don't depend on where the card goes
function pvDisc(sid, c, why) { let n = 0, m; const U = c.t === 'Unit', T = c.tr || []; const add = (k, e) => { n += k; why?.push(`−${k}: ${pvRaw(e.via && inst(e.via) ? inst(e.via) : e.x).n}`); };
  for (const e of PVI().L) { if (e.up || e.ctl !== sid || !/ you play/.test(e.t) || !/cost/.test(e.t)) continue; const s = e.t;
    if ((m = s.match(/^Each (.+?) (unit|event|upgrade|card) you play costs \{cost_(\d+)\} less$/i))) { if ((m[2] === 'card' || c.t.toLowerCase() === m[2]) && T.some(t => t.toLowerCase() === m[1].toLowerCase())) add(+m[3], e); continue; }
    if ((m = s.match(/^The first (?:([A-Z][\w ]*?) )?(unit|upgrade|event|card) you play each (?:round|phase)( that has a "When Defeated" ability)? costs \{cost_(\d+)\} less$/))) { const ok = (t, tr, tx) => (m[2] === 'card' || t.toLowerCase() === m[2]) && (!m[1] || (tr || []).includes(m[1])) && (!m[3] || /When Defeated/.test(tx || '')); if (ok(c.t || '', T, c.tx) && !pvPlays(sid).some(p => ok(p.t || '', p.tr, pvCard(p).tx))) add(+m[4], e); continue; }
    if ((m = s.match(/^While (.+?), the first, second, and third units you play each round cost \{cost_(\d+)\} less, \{cost_(\d+)\} less, and \{cost_(\d+)\} less, respectively$/)) && U && whileOk(m[1], sid, e.iid)) { const k = pvPlays(sid).filter(p => p.t === 'Unit').length; if (k < 3) add(+m[2 + k], e); } }
  return n; }
function pvTax(sid, c) { let n = 0, m; for (const e of PVI().L) { if (e.up || e.ctl === sid || !/more$/.test(e.t)) continue; if (c.t === 'Event' && (m = e.t.match(/^Each event an opponent plays costs \{cost_(\d+)\} more$/))) n += +m[1]; if ((m = e.t.match(/^While (.+?), cards your opponents play cost \{cost_(\d+)\} more$/)) && whileOk(m[1], e.ctl, e.iid)) n += +m[2]; } return n; }
const pvHalf = (sid, n) => n > 0 && pvHas(sid, /^While paying costs, you pay half as many resources, rounded up$/) ? Math.ceil(n / 2) : n;
// upgrades that cost less on some units ("This upgrade costs 1 less to play on an Imperial unit", Guardian of the Whills, Pit Droid Team …)
function pvOnDisc(sid, c, t) { if (c.t !== 'Upgrade' || !t || !inst(t) || inst(t).z === 'base') return 0; let n = pvIgnore(sid, c, t) - pvIgnore(sid, c), m; const o = { iid: t, sid: t.split('-')[0], x: inst(t) }, s = pvNorm(c.tx);
  if ((m = s.match(/This upgrade costs \{cost_(\d+)\} less to play on an? (.+?) unit/)) && unitHas(o, m[2].toLowerCase())) n += +m[1]; if ((m = s.match(/While playing this upgrade on ([^,\n]+), it costs \{cost_(\d+)\} less to play/)) && def(o.x).n === m[1]) n += +m[2];
  const ul = GAME.meta.upl && GAME.meta.upl.r === GAME.meta.round ? GAME.meta.upl.l || [] : [];
  for (const e of PVI().L) { if (e.up || e.ctl !== sid) continue; if (e.iid === t && (m = e.t.match(/^The first upgrade you play on this unit each round costs \{cost_(\d+)\} less$/)) && !ul.some(q => q.s === sid && q.h === t)) n += +m[1];
    if (e.iid !== t && (m = e.t.match(/^The first upgrade you play on another friendly unit each phase costs \{cost_(\d+)\} less$/)) && pvCtl(t) === sid && !ul.some(q => q.s === sid && q.h !== e.iid && q.c === sid)) n += +m[1]; }
  return n; }
function pvBestOn(sid, c, iid) { if (c.t !== 'Upgrade' || isFortify(c)) return 0; let b = 0; for (const o of allCards()) if (pvUnit(o) && !pvAttachWhy(c, o.iid, sid)) b = Math.max(b, pvOnDisc(sid, c, o.iid)); return b; }
function pvUpPlayed(sid, up, host) { const r = GAME.meta.round, cur = GAME.meta.upl?.r === r ? GAME.meta.upl.l || [] : []; mp({ upl: { r, l: [...cur, { s: sid, h: host, c: inst(host) ? pvCtl(host) : null }] } }); }
// what is still to pay when the upgrade goes on t (the cost shown was for the cheapest legal unit)
function pvOnExtra(sid, iid, t) { const c = def(inst(iid)); return Math.max(0, costOf0(sid, c, iid, t) - costOf(sid, c, iid)); }
// "Attach to a [friendly] [non-Vehicle] [Force] unit [that costs 4 or less | with 3 or less power]"
function pvAttachWhy(ud, t, sid) { const m = pvNorm(ud.tx).match(/(?:^|\n)\s*Attach to an? ([^.\n]+)/); if (!m || !inst(t) || inst(t).z === 'base') return ''; let s = m[1].trim(); const o = { iid: t, sid: t.split('-')[0], x: inst(t) }; const bad = `${ud.n} can only attach to a ${s.replace(/\{unique\}/g, 'unique')}`; let q;
  if ((q = s.match(/^(.*?)unit that costs (\d+) or less$/))) { if ((def(o.x).c || 0) > +q[2]) return bad; s = q[1] + 'unit'; } if ((q = s.match(/^(.*?)unit with (\d+) or less power$/))) { if (stats(t).p > +q[2]) return bad; s = q[1] + 'unit'; }
  if (/\bfriendly\b/.test(s)) { if (pvCtl(t) !== sid) return bad; s = s.replace(/\bfriendly\s*/, ''); } s = s.replace(/\s*unit$/, '').trim(); if (!s) return ''; return s.split(' or ').some(w => unitHas(o, w.toLowerCase())) ? '' : bad; }
// ---- damage ----
const PV_NM = new Map();
function pvSrc(n) { if (!n) return null; n = String(n).replace(/ \(.*$/, ''); if (PV_NM.has(n)) return PV_NM.get(n); const c = CARDS.find(c => c.n + (c.s ? ', ' + c.s : '') === n) || CARDS.find(c => c.n === n) || Object.values(TOKENS).find(c => c.n === n) || null; PV_NM.set(n, c); return c; }
function pvUnprev(by, src) { if (!by || !pvHas(by, /^Damage dealt by friendly Underworld cards is unpreventable$/)) return false; const c = pvSrc(src); return !!c && ((c.tr || []).includes('Underworld') || (c.b?.tr || []).includes('Underworld')); }
function pvDamage(iid, n, src, ctx) { const x = inst(iid), isB = x.z === 'base', ctl = isB ? iid.split('-')[0] : pvCtl(iid), by = ctx?.by, nm = def(x).n;
  if (ctx?.ability && !ctx.ind && by && by !== ctl) { const k = PVI().L.filter(e => !e.up && e.ctl === by && /^If a friendly ability would deal damage, you may have that ability deal that much damage plus 1 instead$/.test(e.t)).length; if (k) { n += k; log(`Ty Yorrick: that ability deals ${n} damage instead`); } }
  if (!isB && by === ctl && !ctx?.unprev && pvHas(ctl, /^If a friendly Creature unit would deal damage to a friendly unit, prevent that damage$/)) { const c = pvSrc(src); if (c && /Unit/.test(c.t) && (c.tr || []).includes('Creature')) { log(`Malakili: ${n} damage to ${nm} prevented`); return 0; } }
  if (!isB) { if (pvLinesOf(iid).some(e => /^If damage would be dealt to this unit by another card, deal that much damage plus 1 instead$/.test(e.t))) { n += 1; log(`${nm}: takes ${n} damage instead`); } const k = pvUps(iid).filter(e => /^If attached unit would take damage, it takes twice as much damage instead$/.test(e.t)).length; if (k) { n *= 2 ** k; log(`Deadly Vulnerability: ${nm} takes ${n} damage instead`); } }
  if (isB && !ctx?.unprev) { const g = pvUps(iid).find(e => { const m = e.t.match(/^If attached base would be dealt (\d+) or more damage, prevent that damage/); return m && n >= +m[1]; }); if (g) { log(`${pvRaw(g.x).n}: ${n} damage to ${seatName(ctl)}’s base prevented`); setCard(g.iid, { rmp: 1 }); defeat(g.iid); draw(ctl, 1); log(`${seatName(ctl)} draws a card`); return 0; } }
  return n; }
// a unit with no remaining HP that isn't defeated (yet)
function hpSafe(iid) { const x = inst(iid); if (!pvUnitX(x)) return false; if (x.pvh === phaseKey()) return true; if (x.clw) return true; const L = pvLinesOf(iid);
  return L.some(e => (/^During the action phase, this unit isn't defeated by having no remaining HP/.test(e.t) && GAME.meta.phase === 'action') || (/^While you have the initiative, this unit isn't defeated by having no remaining HP/.test(e.t) && GAME.meta.init === e.ctl)); }
const hpDead = iid => pvUnitX(inst(iid)) && stats(iid).rem <= 0 && !hpSafe(iid);
// after damage: "you may defeat a Shield token on this unit / another friendly unit … prevent that damage" (asked, then undone if used)
function pvAfterDmg(iid, n, ctx) { const x = inst(iid); if (!pvUnitX(x) || ctx?.unprev || n <= 0) return; const ctl = pvCtl(iid);
  const man = PVI().L.find(e => !e.up && e.ctl === ctl && e.iid !== iid && /^If damage would be dealt to another friendly unit, you may defeat a Shield token on this unit/.test(e.t) && (inst(e.iid)?.sh || 0) > 0); if (man) return pvAsk0(ctl, { t: 'mando', u: iid, n, by: man.iid }, man.iid, `${n} damage was dealt to ${cname(iid)}. Defeat a Shield token on ${cname(man.iid)} to prevent it?`, 'Prevent it', iid);
  if (pvLinesOf(iid).some(e => /^If damage would be dealt to this unit, you may defeat another friendly unit that shares a trait with this unit/.test(e.t))) { const ids = pvShare(iid); if (ids.length) return pvAsk0(ctl, { t: 'amid', u: iid, n }, iid, `${n} damage was dealt to ${cname(iid)}. Defeat another friendly unit that shares a trait to prevent it?`, 'Choose a unit to defeat', iid); } }
function pvShare(iid) { const tr = def(inst(iid)).tr || []; return ctlUnits(pvCtl(iid)).filter(u => u.iid !== iid && (def(u.x).tr || []).some(t => tr.includes(t))).map(u => u.iid); }
function pvAsk0(sid, pv, src, body, yl, hold) { if (hold) setCard(hold, { pvh: phaseKey() }); fire([{ src, n: cname(src), lab: 'You may', body, fx: { k: 'ask2', type: 'pv', A: sid, pv, yl, nl: 'No' } }], sid); }
function pvPick(A, op, ids, o) { openPick({ kind: 'zpick', op: 'pv', s: A, own: A, ids, elig: ids, min: o.min ?? 0, max: o.max ?? 1, may: !!o.may, e: { rest: '', srcCtl: A, pv: { ...o.pv, t: op } }, srcName: o.sn, src: o.src, title: o.title, note: '', z: null }); }
function pvAiAsk(e) { const q = e.pv, A = e.A; const x = q.u && inst(q.u);
  if (q.t === 'mando') return !!x && (stats(q.u).rem <= 0 || q.n >= 3);
  if (q.t === 'amid') return !!x && stats(q.u).rem <= 0 && pvShare(q.u).some(i => unitVal(i) < unitVal(q.u));
  if (q.t === 'l337' || q.t === 'clone' || q.t === 'fives' || q.t === 'vern') return true;
  if (q.t === 'rampart') return !!inst(q.up) && (def(inst(q.up)).c || 0) >= 4; if (q.t === 'jerj') return q.n * ((TOKENS[q.kind]?.p || 0) + (TOKENS[q.kind]?.h || 0)) >= 5;
  if (q.t === 'asajj') { const P = GAME.meta.patk; return !!P && 5 - (P.ap || 0) >= 2 && !!inst(q.card); }
  return false; }
function pvAsk(e, yes, sn, src) { const q = e.pv, A = e.A, x = q.u && inst(q.u); const free = () => { if (q.u && inst(q.u)) setCard(q.u, { pvh: null }); sweepSoon(); };
  if (q.t === 'mando' || q.t === 'amid') { if (!x || !pvUnitX(x)) return; if (yes && q.t === 'mando' && (inst(q.by)?.sh || 0) > 0) { setCard(q.by, { sh: inst(q.by).sh - 1 }); setCard(q.u, { d: Math.max(0, (x.d || 0) - q.n), pvh: null }); log(`${cname(q.by)}: a Shield token is defeated and ${q.n} damage to ${cname(q.u)} is prevented`); return sweepSoon(); }
    if (yes && q.t === 'amid') { const ids = pvShare(q.u); if (ids.length) return pvPick(A, 'amid2', ids, { min: 1, max: 1, sn, src, pv: { u: q.u, n: q.n }, title: `${sn}: defeat a friendly unit to prevent ${q.n} damage` }); } return free(); }
  if (q.t === 'l337') { if (!x || !pvUnitX(x)) return; const vs = pilotTargets(pvCtl(q.u)).filter(i => i !== q.u); if (yes && vs.length) return pvPick(A, 'l337b', vs, { min: 1, max: 1, sn, src, pv: { u: q.u }, title: `${sn}: attach to a friendly Vehicle without a Pilot` }); setCard(q.u, { rmp: 1, pvh: null }); defeat(q.u); return; }
  if (q.t === 'rampart') { if (!inst(q.up)) return; if (yes && x && pvUnitX(x)) { log(`${cname(q.u)} is defeated instead of ${cname(q.up)}`); defeat(q.u); } else { setCard(q.up, { rmp: 1 }); defeat(q.up); } return; }
  if (q.t === 'jerj') { if (yes && x && pvUnitX(x)) { defeat(q.u); PV_NOJ = 1; try { createToken(A, q.kind, q.n, q.ex, q.cu); } finally { PV_NOJ = 0; } log(`${sn}: twice as many tokens`); } return; }
  if (q.t === 'fives') { if (!yes) return; const ids = allCards().filter(o => pvUnit(o) && o.iid !== q.u && timedAbilities(o.iid, 'When Played').length).map(o => o.iid); if (ids.length) pvPick(A, 'fives2', ids, { min: 0, max: 1, sn, src, pv: { u: q.u }, title: `${sn}: gain the “When Played” abilities of a unit in play` }); return; }
  if (q.t === 'asajj') { const P = GAME.meta.patk; if (!P) return; if (!yes || inst(q.card)?.z !== 'hand') { mp({ patk: { ...P, asj: 1 } }); return later(() => continueAttack()); }
    const n = 5 + pvMiss(A, { as: ['Cunning', 'Villainy'] }).length * 2; payRes(A, pvHalf(A, n)); const a0 = P.a, tok = inst(a0)?.tok; mp({ patk: null }); log(`${seatName(A)} reveals ${cname(q.card)}: ${cname(a0)} returns to hand and she becomes the attacker`); moveTo(a0, tok ? 'gone' : 'hand'); moveTo(q.card, 'ground', { ex: true }); setCard(q.card, { ex: true, pr: GAME.meta.round }); mp({ patk: { ...P, asj: 1, a: q.card, ap: stats(q.card).p, ap0: null, ow: false, rs: 0, mod: {} } }); return later(() => continueAttack()); } }
let PV_NOJ = 0;
function pvAiPick(pk) { const el = pk.elig || pk.ids, q = pk.e.pv, A = pk.s, V = i => unitVal(i); const top = (l, n = 1) => l.slice(0, n).filter(Boolean);
  if (q.t === 'amid2') return top([...el].sort((a, b) => V(a) - V(b))); if (q.t === 'l337b') return top([...el].sort((a, b) => V(b) - V(a))); if (q.t === 'dooku') return top([...el].sort((a, b) => V(b) - V(a)));
  if (q.t === 'clone2') return top([...el].sort((a, b) => cardVal(pvRaw(inst(b))) - cardVal(pvRaw(inst(a))))); if (q.t === 'fives2') return top([...el].sort((a, b) => (def(inst(b)).c || 0) - (def(inst(a)).c || 0)));
  if (q.t === 'vern2') return [...el].sort((a, b) => (def(inst(b)).c || 0) - (def(inst(a)).c || 0)).slice(0, pk.max); if (q.t === 'sarl' || q.t === 'marau') return el.slice(0, pk.min); return []; }
function pvPicked(pk, sel) { const q = pk.e.pv, A = pk.s, sn = pk.srcName, u = q.u, s0 = sel[0];
  if (q.t === 'amid2') { if (s0 && inst(u)) { log(`${sn}: ${cname(s0)} is defeated to prevent ${q.n} damage`); setCard(u, { d: Math.max(0, (inst(u).d || 0) - q.n), pvh: null }); defeat(s0); } else if (inst(u)) setCard(u, { pvh: null }); return sweepSoon(); }
  if (q.t === 'l337b') { if (!s0 || !inst(u)) return; const up = pvRaw(inst(u)).up || BY[inst(u).c]?.up || [0, 0]; detachAll(u); moveTo(u, 'up', { at: s0 }); setCard(u, { pil: true, mp: up[0], mh: up[1], d: 0, sh: 0, xp: 0, adv: 0, wk: 0, ex: false, pvh: null }); log(`${cname(u)} attaches to ${cname(s0)} instead of being defeated`); return; }
  if (q.t === 'dooku') { if (s0) { setCard(s0, { ex: false }); log(`${cname(s0)} readies (Count Dooku: only 1 ${q.z} unit)`); } return; }
  if (q.t === 'clone2') return pvCloneAs(u, s0, A); if (q.t === 'fives2') { if (s0) { log(`${sn}: gains the “When Played” abilities of ${cname(s0)}`); fire(timedAbilities(s0, 'When Played').map(a => ({ ...a, src: u, n: `${cname(u)} (from ${def(inst(s0)).n})` })), A); } return; }
  if (q.t === 'vern2') { const ab = []; for (const i of sel) { for (const a of abilitiesOf(BY[inst(i).c]?.tx || '')) if (labIs(a.labs, 'When Played') || labIs(a.labs, 'When played as a unit')) ab.push({ src: u, n: `${cname(u)} (from ${cname(i)})`, lab: 'When Played', body: a.body }); moveTo(i, 'deck', { bottom: true }); } if (sel.length) log(`${sn}: ${sel.length} unit${sel.length > 1 ? 's' : ''} put on the bottom of the deck`); if (ab.length) fire(ab, A); return; }
  if (q.t === 'sarl' || q.t === 'marau') { const c = q.card; if (inst(c)?.z !== 'hand') return; const base = costOf(A, def(inst(c)), c); let cost; if (q.t === 'sarl') { cost = Math.max(0, base - 3 * sel.length); for (const r of sel) moveTo(r, 'discard'); if (sel.length) log(`${sn}: ${seatName(A)} defeats ${sel.length} resources (costs ${3 * sel.length} less)`); } else { cost = Math.max(0, base - sel.length); }
    if (readyPay(A).length < cost) { toast(`Needs ${cost} ready resources`); return; } if (q.t === 'marau') { for (const i of sel) damage(i, 1, cname(c), { by: A, ability: true }); if (sel.length) log(`${sn}: 1 damage to ${sel.length} friendly unit${sel.length > 1 ? 's' : ''} (costs ${sel.length} less)`); sweepSoon(); }
    PV_ALT = 1; try { withSeat(A, () => playCard(c, cost, cost)); } finally { PV_ALT = 0; } return; } }
let PV_ALT = 0;
// "While playing this unit, you may defeat ready resources / damage friendly units" to pay less: how many are needed at least, and which cards
function pvAlt(sid, iid) { const x = inst(iid); if (!x || x.z !== 'hand' || !x.c) return null; const s = pvNorm(BY[x.c]?.tx); const C = costOf(sid, def(x), iid), R = readyPay(sid).length;
  if (/While playing this unit, you may defeat any number of ready resources you control/.test(s)) { const ids = readyRes(sid); for (let k = 0; k <= ids.length; k++) if (Math.max(0, C - 3 * k) <= R - k) return { t: 'sarl', min: k, ids, max: Math.min(ids.length, Math.ceil(C / 3)) }; return null; }
  if (/While playing this unit, you may choose any number of friendly units\. Deal 1 damage to each/.test(s)) { const ids = ctlUnits(sid).map(u => u.iid); const k = Math.max(0, C - R); return k <= ids.length ? { t: 'marau', min: k, ids: ids.sort((a, b) => stats(b).rem - stats(a).rem), max: Math.min(ids.length, C) } : null; } return null; }
function pvAltPlay(sid, iid) { const q = pvAlt(sid, iid); if (!q || PV_ALT) return false; const n = def(inst(iid)).n; pvPick(sid, q.t, q.ids, { min: q.min, max: q.max, sn: n, src: iid, pv: { card: iid }, title: q.t === 'sarl' ? `${n}: defeat ready resources (each makes it cost 3 less)` : `${n}: deal 1 damage to friendly units (each makes it cost 1 less)` }); return true; }
// ---- entering play ----
function pvEntersReady(sid, iid) { return PVI().L.some(e => { const m = !e.up && e.ctl === sid && e.iid !== iid && e.t.match(/^While (.+?), friendly units enter play ready$/); return m && whileOk(m[1], sid, e.iid); }); }
function pvTokReady(sid) { return pvEntersReady(sid) || pvHas(sid, /^Each token unit you create enters play ready$/); }
// after a unit is played: Clone, Fives, Vernestra Rwoh. Returns true when the play waits for a choice (Clone).
function pvPlayed(iid, sid) { const s = pvNorm(BY[inst(iid)?.c]?.tx); const n = cname(iid);
  if (/You may have this unit enter play as a copy of a non-leader, non-Vehicle unit in play/.test(s)) { const ids = allCards().filter(o => pvUnit(o) && o.iid !== iid && !isLdrU(o.iid, o.x) && !hasTraitW(def(o.x), 'Vehicle')).map(o => o.iid); if (!ids.length) { log(`${n}: no unit to copy`); return false; } setCard(iid, { clw: 1 }); pvPick(sid, 'clone2', ids, { min: 0, max: 1, sn: n, src: iid, pv: { u: iid }, title: `${n}: enter play as a copy of a non-leader, non-Vehicle unit` }); return true; }
  if (/enter play with the "When Played" abilities of another unit in play/.test(s) && allCards().some(o => pvUnit(o) && o.iid !== iid && timedAbilities(o.iid, 'When Played').length)) pvAsk0(sid, { t: 'fives', u: iid }, iid, 'You may have this unit enter play with the “When Played” abilities of another unit in play.', 'Choose a unit');
  if (/put up to 2 units that each cost 5 or less from your discard pile on the bottom of your deck/.test(s)) { const ids = zoneList(sid, 'discard').filter(i => def(inst(i)).t === 'Unit' && (def(inst(i)).c || 0) <= 5); if (ids.length) pvPick(sid, 'vern2', ids, { min: 0, max: 2, sn: n, src: iid, pv: { u: iid }, title: `${n}: put up to 2 units on the bottom of your deck and gain their “When Played” abilities` }); }
  return false; }
function pvCloneAs(u, t, A) { if (!inst(u)) return; if (!t || !inst(t)) { setCard(u, { clw: null }); log(`${cname(u)} doesn't copy a unit`); return sweepSoon(); } const y = inst(t); setCard(u, { clw: null, cl: y.cl || (y.tok ? 'tok:' + y.tok : y.c) }); const d = def(inst(u)); log(`Clone enters play as a copy of ${d.n}`);
  const ar = (d.ar || ['Ground'])[0].toLowerCase(); if (inst(u).z !== ar) setCard(u, { z: ar }); if (hasKw(def(inst(u)), 'Shielded')) setCard(u, { sh: 1 }); fireFor(u, 'When Played', A); if (hasKw(def(inst(u)), 'Ambush')) fire([{ src: u, n: d.n, lab: 'Ambush', body: 'You may ready this unit and attack an enemy unit with it.' }], A); sweepSoon(); }
const PV_CL = new Map();
function pvCloneDef(id) { if (!PV_CL.has(id)) { const c = id.startsWith('tok:') ? TOKENS[id.slice(4)] : BY[id]; PV_CL.set(id, { ...c, u: false, tr: [...new Set([...(c?.tr || []), 'Clone'])] }); } return PV_CL.get(id); }
// ---- other always-on rules ----
const pvNoHeal = () => pvAny(/^Bases can't be healed$/);
function pvNoReady(iid) { return pvUps(iid).some(e => /^Attached unit can't ready$/.test(e.t)); }
function pvNoRegReady(iid) { return pvLinesOf(iid).some(e => { const m = e.t.match(/^This unit doesn't ready during the regroup phase unless its power is (\d+) or more$/); return m && stats(iid).p < +m[1]; }); }
function pvImmune(iid, what, ctl) { for (const e of PVI().L) { let m; if (e.ctl !== ctl || e.up || !/by enemy card abilities$/.test(e.t)) continue; if (e.iid === iid && (m = e.t.match(/^This unit can't be (.+) by enemy card abilities$/)) && m[1].includes(what)) return true; if ((m = e.t.match(/^Friendly (.*?)\s?units can't be (.+) by enemy card abilities$/)) && m[2].includes(what) && unitHas({ iid, sid: iid.split('-')[0], x: inst(iid) }, m[1].toLowerCase())) return true; } return false; }
function pvUpImmune(up, sid) { const o = inst(up); if (!o || o.z !== 'up') return false; const c = ctrlOf({ sid: up.split('-')[0], x: o }); if (c === sid || !sid) return false; if (PVI().L.some(e => e.up && e.iid === up && /^This upgrade can't be defeated by enemy card abilities$/.test(e.t))) return true;
  const h = o.at; return !!h && inst(h) && pvLinesOf(h).some(e => /^While this unit has exactly 1 friendly upgrade on it, that upgrade can't be defeated/.test(e.t)) && pvCtl(h) === c && attachedTo(h).filter(u => ctrlOf(u) === c).length === 1; }
const pvNoSteal = (iid, sid) => pvCtl(iid) !== sid && pvLinesOf(iid).some(e => /^Opponents can't take control of this unit$/.test(e.t));
function pvHand(sid) { let n = 6; for (const id of [...(GAME.seats[sid]?.leaders || []), GAME.seats[sid]?.base]) { const m = pvNorm(BY[id]?.tx).match(/Draw (\d+) (more|less) cards? in your starting hand/); if (m) n += (m[2] === 'more' ? 1 : -1) * +m[1]; } return n; }
const pvNoMull = sid => /You can't take a mulligan/.test(pvNorm(BY[GAME.seats[sid]?.base]?.tx));
const pvRegDraw = sid => 2 + PVI().L.filter(e => !e.up && e.ctl === sid && /^Draw 1 more card during the regroup phase$/.test(e.t)).length;
function pvEventCost(sid, n) { for (const e of PVI().L) if (!e.up && opps(sid).includes(e.ctl) && /^As an additional cost for each opponent to play an event, they must deal 2 damage to their base$/.test(e.t)) { damage(baseOf(sid), 2, pvRaw(e.x).n); log(`${pvRaw(e.x).n}: ${seatName(sid)} deals 2 damage to their own base to play ${n}`); } }
function pvRelentless(sid, i) { if (pvPlays(sid).some(p => p.t === 'Event')) return false; const e = PVI().L.find(e => !e.up && opps(sid).includes(e.ctl) && /^The first event played by each opponent each round loses all abilities$/.test(e.t)); if (e) log(`${cname(i)} loses all abilities (${pvRaw(e.x).n})`); return !!e; }
const pvNoCredits = sid => opps(sid).some(o => pvHas(o, /^Enemy Credit tokens lose all abilities$/));
// ready resources plus, with Vuutun Palaa, ready friendly Droid units (used last, least valuable first)
function readyPay(sid) { const r = readyRes(sid); if (!pvHas(sid, /^Each friendly Droid unit may be exhausted to pay costs as if it were a resource$/)) return r; return [...r, ...ctlUnits(sid).filter(u => !u.x.ex && hasTraitW(def(u.x), 'Droid')).sort((a, b) => unitVal(a.iid) - unitVal(b.iid)).map(u => u.iid)]; }
// what the passive layer changes in a card's definition: traits, lost keywords
function pvDef(x, d) { if (x.__ck || PV_IN || !x.z || !GAME.seats || !d.n) return null; const I = PVI(); const unit = pvUnitX(x), self = /gains each friendly leader's traits/i.test(d.tx || ''); if (!I.tr && !(I.lose && unit) && !self) return null; const iid = I.id.get(x) || iidOf(x); if (!iid) return null; let o = null;
  if (I.tr || self) { const t = pvTraits(iid, x, d.tr || []); if (t !== d.tr && t.join() !== (d.tr || []).join()) o = { tr: t }; }
  if (I.lose && unit) { const l = pvLost(iid, x); if (l.length) (o ||= {}).lkw = l; }
  return o; }
const pvRaid2 = iid => { const M = PVI().marchion; if (!M?.length || !pvUnitX(inst(iid))) return 0; const c = pvCtl(iid); return M.filter(e => e.ctl === c && !e.up).length; };
// Exiled from the Force: the unit keeps (and gains) Grit
function pvGritLeft(x) { const u = x.noab?.via && inst(x.noab.via); return !!u && /except for Grit/i.test(BY[u.c]?.tx || ''); }
// ---- attack helpers ----
// Condemn: while the unit attacks it has only Condemn's own "On Attack" ability
function pvCondemned(a) { const x = inst(a); if (!pvUnitX(x)) return false; const own = a.split('-')[0]; for (const s in GAME.seats) for (const y of Object.values(GAME.seats[s].cards || {})) if (y.z === 'up' && y.at === a && y.c && /While attached unit is attacking, it gains[\s\S]*loses all other abilities/.test(BY[y.c]?.tx || '')) return !!own; return false; }
function pvCondOn(x) { const a = GAME?.meta?.patk?.a; return !!a && x && (x === inst(a) || (x.__src && x.__src === a)) && pvCondemned(a); }
// Darth Maul, Revenge At Last: the other units he may attack at the same time
function pvT2(a, t) { if (!inst(t) || inst(t).z === 'base' || !pvLinesOf(a).some(e => /^This unit can attack 2 units instead of 1$/.test(e.t))) return []; return targets(a).filter(i => i !== t && inst(i)?.z !== 'base'); }
function pvAiT2(a, t, sim) { const l = pvT2(a, t); if (!l.length) return {}; const rem = stats(a).rem, sh = inst(a).sh > 0; const best = l.map(i => ({ i, s: simAttack(a, i) })).filter(q => q.s.v > 0 && (sh || sim.dp + q.s.dp < rem || sim.dp >= rem)).sort((p, q) => q.s.v - p.s.v)[0]; return best ? { t2: best.i } : {}; }
// Asajj Ventress, Death From Above: asked just before combat damage to a base
function pvAsajj(pa) { if (pa.asj || inst(pa.t)?.z !== 'base') return false; const x = inst(pa.a); if (!x || x.z !== 'ground' || isLdrU(pa.a, x)) return false; const me = pvCtl(pa.a); const c = zoneList(me, 'hand').find(i => /^If a friendly non-leader ground unit would deal combat damage while attacking a base, you may reveal this unit from your hand/.test(pvNorm(BY[inst(i).c]?.tx))); if (!c) return false;
  if (readyPay(me).length < pvHalf(me, 5 + pvMiss(me, { as: ['Cunning', 'Villainy'] }).length * 2)) return false; pvAsk0(me, { t: 'asajj', card: c }, c, `${cname(pa.a)} is about to deal combat damage to a base. Pay and reveal ${cname(c)} to return it to hand and make her the attacker?`, 'Pay and reveal'); return true; }
// "If this unit would be defeated, you may instead …" / "If an upgrade on your base would be defeated, you may defeat this unit instead": asked first
function pvInstead(iid, x) { if (x.rmp) return false; const wait = t => pendingTrigs().some(q => q.fx?.pv?.t === t && (q.fx.pv.up || q.fx.pv.u) === iid);
  if (pvUnitX(x)) { if (!pvLinesOf(iid).some(e => /^If this unit would be defeated, you may instead attach her as an upgrade to a friendly Vehicle unit without a Pilot on it/.test(e.t))) return false; if (wait('l337')) return true; const c = pvCtl(iid); if (!pilotTargets(c).some(i => i !== iid)) return false; pvAsk0(c, { t: 'l337', u: iid }, iid, `${cname(iid)} would be defeated. Attach her to a friendly Vehicle without a Pilot instead?`, 'Attach her', iid); return true; }
  if (x.z === 'up' && x.at && inst(x.at)?.z === 'base') { if (wait('rampart')) return true; const c = x.at.split('-')[0]; const r = PVI().L.find(e => !e.up && e.ctl === c && pvUnitX(e.x) && /^If an upgrade on your base would be defeated, you may defeat this unit instead$/.test(e.t)); if (!r) return false; pvAsk0(c, { t: 'rampart', up: iid, u: r.iid }, r.iid, `${cname(iid)} would be defeated. Defeat ${cname(r.iid)} instead?`, 'Defeat him instead'); return true; }
  return false; }
// Max Rebo: a second regroup phase each round
function pvExtraRegroup() { const r = GAME.meta.round; if (GAME.meta.rg2 === r || GAME.meta.elimPending || !pvAny(/^There is an additional regroup phase after the first regroup phase each round$/)) return false;
  for (const s of order()) sp(s, { regroup: false, rgDraw: null, rgRes: null }); mp({ rg2: r }); log(`— Additional regroup phase, round ${r} (Max Rebo) —`); clearBuffs(); watch(l => l === 'when the regroup phase starts'); return true; }
// The Darksaber, Icon of Leadership: "While you are paying costs, this unit provides its aspect icons."
function pvAspects(sid) { try { return GAME?.meta?.phase ? PVI().L.filter(e => !e.up && e.ctl === sid && /^While you are paying costs, this unit provides its aspect icons$/.test(e.t)).flatMap(e => pvRaw(e.x).as || []) : []; } catch { return []; } }

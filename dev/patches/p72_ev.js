// ---------- event watchers (Force Table review, 2026-12-25) ----------
// The older watch() calls listen for a fixed list of trigger wordings. evWatch(ev) handles the wordings they never listened for
// ("When you play an Underworld card", "When this unit is dealt damage and survives", "When an enemy unit attacks your base" …):
// every card in play (units, leaders, bases, upgrades and the abilities upgrades give their unit) is checked with evMatch.
const EV_OLD = new Set(['when you play a unit', 'when you play an event', 'when you play an upgrade', 'when you play a card', 'when you play another unit', 'when you play or create a unit', 'when you play or create an upgrade', 'when you play or create a event', 'when you play a card using smuggle', 'when you play a card from your resources', "when a friendly unit's attack ends", 'when another friendly unit is dealt damage and survives', "when attached unit's attack ends", 'when attached unit readies', 'when you collect a bounty', 'when this upgrade detaches from a unit', 'when this upgrade attaches to a non-leader unit that costs 3 or less', 'when indirect damage is dealt to a unit', 'when an opponent plays a card', 'when an opponent plays an event', 'when an opponent plays their second card each phase', 'when 1 or more damage is healed from this unit', 'when you heal damage from your base', 'when this unit is discarded from your hand', 'when you draw this card during the action phase', 'when this unit deals combat damage to a unit while attacking', 'when a player discards a card from a hand', 'when you deploy a leader', 'when you use the force', 'when the regroup phase starts', 'when the action phase starts', 'when the first action phase starts', 'when an enemy unit leaves play', 'when a friendly upgrade is defeated']);
const evOld = L => EV_OLD.has(L) || /^when a friendly [a-z' -]*unit attacks$/.test(L) || /is defeated$/.test(L) || /^when a friendly wookiee unit/.test(L) || /^(when|on) /.test(L) === false;
const evNorm = l => String(l || '').toLowerCase().replace(/[’‘]/g, "'").replace(/\{/g, ' {').replace(/\}/g, '} ').replace(/\s+/g, ' ').trim();
const EV_SUBJ = "(a|an|another|each|each other) ((?:[a-z{}'-]+ )*?)(unit|card|event|upgrade|leader)s?((?: that costs \\d+ or (?:less|more)| with \\d+ or (?:less|more) power| with [a-z]+(?: token on it)?| that has 1 or more keywords)*)";
const EVQ = (art, words, noun, suf) => ({ art, words: String(words || '').trim(), noun, suf: String(suf || '') });
// does card iid fit "another friendly Republic unit that costs 3 or less" (from the point of view of seat s and watcher o)?
function evQual(q, iid, s, o, info) {
  const x = inst(iid) || info?.x; if (!x) return false; const d = info?.d || def(x); const c = info?.ctl || zCtl(iid) || iid.split('-')[0];
  if ((q.art === 'another' || q.art === 'each other') && o && iid === o.iid) return false;
  const isU = d.t === 'Unit' || (d.t === 'Leader' && x.side === 'U') || !!x.tok || ['ground', 'space'].includes(x.z);
  if (q.noun === 'unit' && !isU) return false; if (q.noun === 'event' && d.t !== 'Event') return false; if (q.noun === 'upgrade' && d.t !== 'Upgrade' && !(x.z === 'up')) return false; if (q.noun === 'leader' && BY[x.c]?.t !== 'Leader') return false;
  let ws = q.words; for (const t of evTraits2()) if (ws.includes(t)) ws = ws.split(t).join(t.replace(/ /g, '~'));
  for (const w of ws.split(/\s+/).filter(Boolean)) { const neg = w.startsWith('non-'), b = (neg ? w.slice(4) : w).replace(/~/g, ' '); let ok;
    if (b === 'friendly') ok = c === s; else if (b === 'enemy') ok = c !== s; else if (b === 'ground' || b === 'space') ok = x.z === b; else if (b === 'unique') ok = !!d.u && !x.tok; else if (b === 'token') ok = !!x.tok;
    else if (b === 'leader') ok = isLdrU(iid, x); else if (b === 'unit') ok = isU; else if (b === 'upgraded') ok = attachedTo(iid).length > 0; else if (b === 'damaged') ok = !!x.d; else if (b === 'exhausted') ok = !!x.ex;
    else if (/^\{\w+\}$/.test(b)) ok = (d.as || []).includes(ASPI[b.slice(1, -1)]); else ok = hasTraitW(d, b);
    if (neg ? ok : !ok) return false; }
  let m; const st = isU && inPlayU(iid) ? stats(iid) : { p: d.p || 0 };
  if ((m = q.suf.match(/that costs (\d+) or (less|more)/))) { const v = d.c || 0; if (m[2] === 'less' ? v > +m[1] : v < +m[1]) return false; }
  if ((m = q.suf.match(/with (\d+) or (less|more) power/))) { if (m[2] === 'less' ? st.p > +m[1] : st.p < +m[1]) return false; }
  if ((m = q.suf.match(/with ([a-z]+)$|with ([a-z]+) (?=that|with)/)) && !/power|token/.test(m[0])) { const k = (m[1] || m[2]); if (!hasKw(d, k.charAt(0).toUpperCase() + k.slice(1))) return false; }
  if (/with a bounty/.test(q.suf)) { if (!/Bounty/.test(d.tx || '')) return false; }
  if (/that has 1 or more keywords/.test(q.suf) && !kwOf(d).length) return false;
  return true; }
let EV_TR2 = null; const evTraits2 = () => EV_TR2 || (EV_TR2 = [...new Set(CARDS.flatMap(c => c.tr || []).filter(t => / /.test(t)).map(t => t.toLowerCase()))]);
const evSub = (L, re) => L.match(new RegExp('^' + re.replace(/SUBJ/g, EV_SUBJ) + '$'));
// returns { cref, amt, who } when label L (normalized) on watcher o (controlled by s) is triggered by ev, else null
function evMatch(L, ev, s, o) {
  if (evOld(L)) return null; let m;
  const me = o.iid, host = inst(me)?.z === 'up' ? inst(me).at : null;
  if (ev.t === 'play') {
    if ((m = evSub(L, 'when you play SUBJ(?: on (this unit|a unit))?'))) { if (ev.who !== s) return null; const q = EVQ(m[1], m[2], m[3], m[4]); if (q.noun === 'card' && /\bnon-unit\b/.test(q.words) && ev.kind === 'unit') return null;
      const q2 = { ...q, words: q.words.replace(/\bnon-unit\b/, '').trim() }; if (!evQual(q2, ev.u, s, o)) return null;
      if (m[5]) { const h = inst(ev.u)?.at; if (!h || !inPlayU(h)) return null; if (m[5] === 'this unit' && h !== me && h !== host) return null; return { cref: h }; }
      return { cref: ev.u }; }
    return null; }
  if (ev.t === 'enter') { if ((m = evSub(L, 'when SUBJ enters play'))) { const q = EVQ(m[1], m[2], m[3], m[4]); return evQual(q, ev.u, s, o) ? { cref: ev.u } : null; } return null; }
  if (ev.t === 'atk') {
    if ((m = evSub(L, "when SUBJ attacks( your base| a unit that costs more than it)?"))) { const q = EVQ(m[1], m[2], m[3], m[4]); if (!evQual(q, ev.a, s, o)) return null;
      if (m[5] === ' your base' && ev.tg !== baseOf(s)) return null; if (m[5] && /costs more/.test(m[5]) && !(inPlayU(ev.tg) && (def(inst(ev.tg)).c || 0) > (def(inst(ev.a)).c || 0))) return null; return { cref: ev.a }; }
    if (L === 'when this unit attacks' && (ev.a === me || ev.a === host)) return { cref: ev.tg };
    return null; }
  if (ev.t === 'atkend') {
    if ((m = evSub(L, "when SUBJ's attack ends"))) { const q = EVQ(m[1], m[2], m[3], m[4]); return evQual(q, ev.a, s, o) ? { cref: ev.a } : null; }
    if (L === 'when this unit attacks and defeats a unit' && (ev.a === me) && ev.dfd) return { cref: ev.tg };
    return null; }
  if (ev.t === 'dmg') {
    const tgt = ev.u, tx = inst(tgt), tb = tx?.z === 'base', tctl = tb ? tgt.split('-')[0] : zCtl(tgt); const alive = () => tb || (inPlayU(tgt) && stats(tgt).rem > 0);
    const kindOk = k => !k || (k === 'combat ' ? ev.combat : !ev.combat);
    if ((m = L.match(/^when (this unit|attached unit|your base|.+?) is dealt (combat |non-combat )?damage( and survives| and isn't defeated)?$/))) { if (!kindOk(m[2])) return null; if (m[3] && !alive()) return null;
      if (m[1] === 'this unit' && tgt !== me) return null; if (m[1] === 'attached unit' && tgt !== host) return null; if (m[1] === 'your base' && tgt !== baseOf(s)) return null;
      if (!['this unit', 'attached unit', 'your base'].includes(m[1])) { const mm = m[1].match(new RegExp('^' + EV_SUBJ + '$')); if (!mm || tb || !evQual(EVQ(mm[1], mm[2], mm[3], mm[4]), tgt, s, o)) return null; }
      return { cref: tgt, amt: ev.n }; }
    if ((m = L.match(/^when (combat |non-combat )?damage is dealt to (this unit|your base|.+?)( or base)?$/))) { if (!kindOk(m[1])) return null;
      if (m[2] === 'this unit') { if (tgt !== me) return null; } else if (m[2] === 'your base') { if (tgt !== baseOf(s)) return null; }
      else { const mm = m[2].match(new RegExp('^' + EV_SUBJ + '$')); if (!mm) return null; const q = EVQ(mm[1], mm[2], mm[3], mm[4]); if (tb) { if (!m[3] || (/friendly/.test(q.words) && tctl !== s) || (/enemy/.test(q.words) && tctl === s)) return null; } else if (!evQual(q, tgt, s, o)) return null; }
      return { cref: tgt, amt: ev.n }; }
    if ((m = L.match(/^when you deal (?:(\d+) or more )?(combat |non-combat )?damage(?: to (a unit or base|an enemy base|an enemy unit|a base|a unit))?$/))) { if (ev.by !== s || !kindOk(m[2])) return null; if (m[1] && ev.n < +m[1]) return null;
      if (m[3] === 'an enemy base' && !(tb && tctl !== s)) return null; if (m[3] === 'a base' && !tb) return null; if (m[3] === 'a unit' && tb) return null; if (m[3] === 'an enemy unit' && (tb || tctl === s)) return null; return { cref: tb ? null : tgt, amt: ev.n, who: tctl }; }
    if ((m = L.match(new RegExp('^when ' + EV_SUBJ + ' deals (?:(\\d+) or more )?(combat )?damage to (an enemy base|an enemy unit|a base|a unit|an enemy unit or base)$')))) { const dl = ev.dealer; if (!dl || !inst(dl)) return null; if (!evQual(EVQ(m[1], m[2], m[3], m[4]), dl, s, o)) return null; if (m[5] && ev.n < +m[5]) return null; if (m[6] && !ev.combat) return null;
      const w = m[7]; if (/base$/.test(w) && w !== 'an enemy unit or base' && !tb) return null; if (/unit$/.test(w) && tb) return null; if (/enemy/.test(w) && tctl === s) return null; return { cref: tb ? dl : tgt, amt: ev.n, who: tctl }; }
    return null; }
  if (ev.t === 'ready') {
    if (L === 'when this unit readies') return ev.u === me ? { cref: me } : null;
    if ((m = evSub(L, 'when SUBJ readies( during the action phase)?'))) { if (m[5] && GAME.meta.phase !== 'action') return null; const q = EVQ(m[1], m[2], m[3], m[4]); return evQual(q, ev.u, s, o) ? { cref: ev.u } : null; }
    return null; }
  if (ev.t === 'rgready') return L === 'when you ready cards during the regroup phase' && ev.who === s ? {} : null;
  if (ev.t === 'draw') { if ((m = L.match(/^when (you|an opponent|a player) draws? (?:1 or more cards|a card)( during the action phase)?$/))) { if (m[2] && GAME.meta.phase !== 'action') return null; if (m[1] === 'you' && ev.who !== s) return null; if (m[1] === 'an opponent' && ev.who === s) return null; return { who: ev.who, amt: ev.n }; } return null; }
  if (ev.t === 'disc') { if ((m = L.match(/^when you (?:reveal or )?discard (?:a card|1 or more cards) from your (hand|deck)$/))) return ev.who === s && ev.from === m[1] ? { cref: ev.u } : null; return null; }
  if (ev.t === 'init') return L === 'when you take the initiative' && ev.who === s ? {} : null;
  if (ev.t === 'attach') {
    if ((m = L.match(/^when (a pilot|a pilot upgrade|1 or more upgrades|an upgrade) attach(?:es)? to this unit$/))) { if (ev.host !== me) return null; if (/pilot/.test(m[1]) && !(ev.up && (inst(ev.up)?.pil || hasTraitW(def(inst(ev.up)), 'Pilot')))) return null; if (!/upgrades/.test(m[1]) && !ev.up) return null; return { cref: ev.up || me }; }
    if ((m = evSub(L, 'when this upgrade attaches to SUBJ'))) { if (ev.up !== me) return null; return evQual(EVQ(m[1], m[2], m[3], m[4]), ev.host, s, o) ? { cref: ev.host } : null; }
    return null; }
  if (ev.t === 'deploy') { if ((m = L.match(/^when (an enemy|a friendly|a) leader deploys$/))) { const c = ev.who; if (m[1] === 'an enemy' && c === s) return null; if (m[1] === 'a friendly' && c !== s) return null; return { cref: ev.u, who: c }; } return null; }
  if (ev.t === 'res') return L === 'when you resource a card' && ev.who === s ? { cref: ev.u } : null;
  return null; }
let EV_DEPTH = 0;
function evWatch(ev) { if (!GAME?.meta || EV_DEPTH > 3) return; EV_DEPTH++; try {
  for (const s of live()) { const r = GAME.meta.round || 0;
    const cards = allCards().filter(o => ctrlOf(o) === s && (['ground', 'space', 'leader', 'base'].includes(o.x.z) || (o.x.z === 'up' && (inPlayU(o.x.at) || inst(o.x.at)?.z === 'base'))));
    for (const o of cards) { const d = def(o.x); if (d.noab || o.x.noab) continue;
      const abs = abilitiesOf(d.tx).filter(a => !a.gained || o.x.z === 'base' || inst(o.x.at)?.z === 'base').map(a => ({ a, src: o.iid, n: d.n }));
      if (inPlayU(o.iid)) for (const u of attachedTo(o.iid)) { const ud = def(u.x); if (!attachCondOk(ud.tx, d)) continue; for (const a of abilitiesOf(ud.tx)) if (a.gained) abs.push({ a, src: o.iid, n: `${d.n} (from ${ud.n})` }); }
      const list = [];
      for (const { a, src, n } of abs) { if (/only once each round/i.test(a.body) && o.x.once === r) continue; let hit = null, lab = null;
        for (const l of a.labs) { const L = evNorm(l); let h = null; try { h = evMatch(L, ev, s, { iid: src, x: inst(src) }); } catch { } if (h) { hit = h; lab = l; break; } } if (!hit) continue;
        const it = { src, n, lab, body: a.body }; if (hit.cref && inst(hit.cref)) it.cref = hit.cref; if (hit.amt != null) it.body = subAmt(it.body, hit.amt);
        const who = hit.who || ev.who; if (who && GAME.seats[who]) { it.note = `Triggered by: ${ev.n || (hit.cref && inst(hit.cref) ? cname(hit.cref) : seatName(who))}`; const mm = a.body.match(/Deal (\d+) damage to (?:its controller|that player|their)['’]?s? base/i); if (mm && who !== s) it.fx = { k: 'dmgbase', n: +mm[1], who: 'seat', seat: who, txt: mm[0] }; }
        list.push(it); }
      if (list.some(a => /only once each round/i.test(a.body))) setCard(o.iid, { once: r });
      if (list.length) fire(list, s); } }
} finally { EV_DEPTH--; } }
const evSoon = ev => later(() => { try { evWatch(ev); } catch (e) { console.warn('evWatch', e); } });

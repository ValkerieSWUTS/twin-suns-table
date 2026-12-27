/* Twin Suns Table — a sandbox game table for Star Wars: Unlimited, Twin Suns format.
   Plain script. Sections: utils, data, platform, decks, store, game engine, views. */
{
'use strict';

// ---------- utils ----------
const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rid = (n = 8) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
const clone = o => o == null ? o : JSON.parse(JSON.stringify(o));
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
function merge(t, p) { for (const k in p) { if (isObj(p[k]) && isObj(t[k])) merge(t[k], p[k]); else t[k] = clone(p[k]); } return t; }
function mergeInto(a, b) { const o = a || {}; return merge(o, b); }
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);[a[i], a[j]] = [a[j], a[i]]; } return a; }
const norm = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'").toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
let toastT;
function toast(msg, ms = 3500) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, ms); }
const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } } };

// ---------- card data ----------
const ASP = { Vigilance: '#2f6fd6', Command: '#2f9e44', Aggression: '#d63b2f', Cunning: '#d9a400', Heroism: '#d8d2c2', Villainy: '#2b2b2b' };
const ASPI = { vigilance: 'Vigilance', command: 'Command', aggression: 'Aggression', cunning: 'Cunning', heroism: 'Heroism', villainy: 'Villainy' };
let CARDS = [], BY = {}, BONUS = {}, SAMPLES = [], PRINT = null, IDX = {};
const TOKENS = {
  droid: { id: 'tok-droid', n: 'Battle Droid', t: 'Token Unit', c: 0, p: 1, h: 1, ar: ['Ground'], as: ['Villainy'], tr: ['Separatist', 'Droid', 'Trooper'], tx: '', kw: [], set: 'TWI', num: 'Token' },
  clone: { id: 'tok-clone', n: 'Clone Trooper', t: 'Token Unit', c: 0, p: 2, h: 2, ar: ['Ground'], as: ['Heroism'], tr: ['Republic', 'Clone', 'Trooper'], tx: '', kw: [], set: 'TWI', num: 'Token' },
  spy: { id: 'tok-spy', n: 'Spy', t: 'Token Unit', c: 0, p: 0, h: 2, ar: ['Ground'], as: [], tr: ['Official'], tx: 'Raid 2 (This unit gets +2/+0 while attacking.)', kw: ['Raid'], set: 'SEC', num: 'Token' },
  xwing: { id: 'tok-xwing', n: 'X-Wing', t: 'Token Unit', c: 0, p: 2, h: 2, ar: ['Space'], as: ['Heroism'], tr: ['Vehicle', 'Fighter'], tx: '', kw: [], set: 'JTL', num: 'Token' },
  tie: { id: 'tok-tie', n: 'TIE Fighter', t: 'Token Unit', c: 0, p: 1, h: 1, ar: ['Space'], as: ['Villainy'], tr: ['Vehicle', 'Fighter'], tx: '', kw: [], set: 'JTL', num: 'Token' },
  beast: { id: 'tok-beast', n: 'Beast', t: 'Token Unit', c: 0, p: 3, h: 3, ar: ['Ground'], as: [], tr: ['Creature'], tx: '', kw: [], set: 'HMW', num: 'Token' },
  mando: { id: 'tok-mando', n: 'Mandalorian', t: 'Token Unit', c: 0, p: 2, h: 2, ar: ['Ground'], as: ['Vigilance'], tr: ['Mandalorian'], tx: 'Shielded (When you play this unit, give a Shield token to it.)', kw: ['Shielded'], set: 'ASH', num: 'Token' },
};
// Token upgrades and other tokens: shown in card details (they are tracked as counters on units).
const TOKEN_OTHER = {
  shield: { id: 'tok-shield', n: 'Shield', t: 'Token Upgrade', c: 0, p: 0, h: 0, as: [], tr: ['Armor'], tx: 'If damage would be dealt to attached unit, prevent that damage. If you do, defeat a Shield token on it.' },
  exp: { id: 'tok-exp', n: 'Experience', t: 'Token Upgrade', c: 0, p: 1, h: 1, as: [], tr: ['Learned'], tx: 'Attached unit gets +1/+1.' },
  weak: { id: 'tok-weak', n: 'Weakness', t: 'Token Upgrade', c: 0, p: -1, h: -1, as: [], tr: ['Condition'], tx: 'Attached unit gets -1/-1.' },
  adv: { id: 'tok-adv', n: 'Advantage', t: 'Token Upgrade', c: 0, p: 1, h: 0, as: [], tr: ['Innate'], tx: "When attached unit's attack or defense ends: Defeat this upgrade." },
  credit: { id: 'tok-credit', n: 'Credit', t: 'Token', c: 0, as: [], tr: ['Supply'], tx: 'While paying resources, you may defeat this token. If you do, pay 1 resource less.' },
  force: { id: 'tok-force', n: 'The Force', t: 'Token', c: 0, as: [], tr: [], tx: '(The Force is with you. When you use the Force, remove this token from play.)' },
};
const TOKEN_KIND = { 'tie fighter': 'tie', 'x-wing': 'xwing', 'battle droid': 'droid', 'clone trooper': 'clone', spy: 'spy', beast: 'beast', mandalorian: 'mando' };
const DATA_V = (document.currentScript?.src || '').match(/[?&]v=(\d+)/)?.[1] || '';
async function loadJSON(url, onProg) {
  const r = await fetch(WEB && DATA_V && /\.json$/.test(url) ? `${url}?v=${DATA_V}` : url); if (!r.ok) throw new Error(url + ' ' + r.status);
  if (!onProg || !r.body) return r.json();
  const rd = r.body.getReader(); let got = 0; const parts = [];
  for (; ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; onProg(got); }
  return JSON.parse(new TextDecoder().decode(await new Blob(parts).arrayBuffer()));
}
async function loadData() {
  const [cards, samp, art] = await Promise.all([
    loadJSON('cards.json', n => { const l = $('.loading'); if (l) l.textContent = `Loading the card database… ${Math.round(n / 1024)} KB`; }),
    loadJSON('samples.json'), loadJSON('art.json').catch(() => null)]);
  ARTMAP = art; CARDS = cards; setTimeout(() => { try { applyCardFixes(); } catch (e) { console.warn(e); } }, 0); for (const c of cards) { for (const o of [c, c.b]) if (o && /\{unique\}/.test(o.tx || '')) { o.txd = o.tx; o.tx = uniqWords(o.tx); } BY[c.id] = c; (IDX[norm(c.n) + '|' + norm(c.s)] ||= []).push(c); (IDX[norm(c.n)] ||= []).push(c); }
  BONUS = samp.bonus || {}; for (const c of cards) if (c.up && c.t === 'Upgrade' && !BONUS[c.id]) BONUS[c.id] = c.up; SAMPLES = samp.decks.map(d => ({ ...d, id: 'sample-' + norm(d.name).replace(/ /g, '-'), sample: true }));
}
async function loadPrintings() { if (!PRINT) { try { PRINT = await loadJSON('printings.json'); } catch { PRINT = {}; } } return PRINT; }
const setKey = (s, n) => `${String(s).toUpperCase()}_${String(parseInt(n, 10)).padStart(3, '0')}`;
function bySetNum(s, n) { const k = setKey(s, n); const p = PRINT && PRINT[k]; if (p && BY[p]) return BY[p]; return CARDS.find(c => setKey(c.set, c.num) === k); }

// ⟡ is the unique symbol. The official data's lexical text mislabels it as {cunning}, so cards.json was corrected from the printed icons.
function uniqWords(t) { return String(t).replace(/non-\{unique\}(?:\s*\(non-unique\))?\s*/g, 'non-unique ').replace(/\s*\{unique\}(?:\s*\(unique\))?(?=[,.”"])/g, ' unique').replace(/\s*\{unique\}(?:\s*\(unique\))?\s*/g, ' unique '); }
function icons(t) {
  return esc(t).replace(/\{cost_(\d+)\}/g, '<span class="ic">$1</span>').replace(/\{exhaust\}/g, '<span class="ic">⟳</span>').replace(/\{unique\}/g, '<span class="uq" title="">⟡</span>')
    .replace(/\{(vigilance|command|aggression|cunning|heroism|villainy)\}/g, (m, a) => `<span class="asp" style="background:${ASP[ASPI[a]]};color:${a === 'heroism' ? '#2a1d12' : '#fff'}">${ASPI[a]}</span>`);
}
const plain = t => String(t || '').replace(/\{cost_(\d+)\}/g, '[$1]').replace(/\{exhaust\}/g, '[exhaust]').replace(/\{(\w+)\}/g, '[$1]');
const ART = () => UI.art !== false;
let ARTMAP = null; const SEEN = new Set();
// Card art is packed into sprite sheets (sp/*.webp). artSrc returns a key; imgTag draws that cell.
function artSrc(c, back) { if (!c || !c.id || !ART() || !ARTMAP) return null; const k = c.id + (back ? 'b' : ''); return ARTMAP.m[k] ? k : null; }
function imgTag(k) {
  const [si, cell] = ARTMAP.m[k]; const [f, cols, rows, o] = ARTMAP.s[si];
  const x = cols > 1 ? (cell % cols) * 100 / (cols - 1) : 0, y = rows > 1 ? Math.floor(cell / cols) * 100 / (rows - 1) : 0;
  const u = 'sp/' + f, bg = SEEN.has(u) ? `background-image:url(&quot;${esc(u)}&quot;);` : '';
  return `<i class="spr ${o}" data-k="${esc(k)}" ${bg ? '' : `data-bg="${esc(u)}"`} style="${bg}background-size:${cols * 100}% ${rows * 100}%;background-position:${x}% ${y}%"></i>`;
}
// Card art as a background layer, cropped to cover its box (page wallpaper, player boards)
function artLayer(k, cls = '') { if (!k || !ARTMAP?.m[k]) return ''; return `<div class="wallimg ${cls}" aria-hidden="true">${imgTag(k).replace('class="spr ', 'class="spr crop ')}</div>`; }
// Leader unit sides (portrait) show the art in their top half; artLayer crops to it.
const leaderArt = id => ARTMAP?.m[id + 'b'] ? id + 'b' : id;
function randomWallKey() { if (!ARTMAP) return null; const ks = Object.keys(ARTMAP.m).filter(k => k.endsWith('b')); return ks[Math.floor(Math.random() * ks.length)] || null; }
function setWall() { const w = $('#wall'); if (!w) return; if (!ART()) { w.innerHTML = ''; UI.wallView = null; return; } if (UI.wallView === VIEW && w.firstChild) return; UI.wallView = VIEW; w.innerHTML = artLayer(randomWallKey()); }
function zoomAt(e) {
  const z = $('#zoom'); if (!z) return; const cd = e.target.closest?.('.cd.art'); const sp = cd?.querySelector(':scope > .spr');
  if (!sp || matchMedia('(hover: none)').matches) { z.hidden = true; z.dataset.k = ''; return; }
  const k = sp.dataset.k; if (z.dataset.k !== k) { z.dataset.k = k; z.innerHTML = imgTag(k); z.className = ARTMAP.s[ARTMAP.m[k][0]][3] === 'l' ? 'l' : 'p'; }
  z.hidden = false; const w = z.offsetWidth, h = z.offsetHeight, pad = 18;
  let x = e.clientX + pad, y = e.clientY - h / 2; if (x + w > innerWidth - 8) x = e.clientX - pad - w; y = Math.max(8, Math.min(innerHeight - h - 8, y));
  z.style.left = Math.max(8, x) + 'px'; z.style.top = y + 'px';
}
document.addEventListener('mousemove', zoomAt, { passive: true });
// Hand hover menu: on your action-phase turn, hovering a hand card offers Play (and Play as pilot), greyed out when you can't afford it.
let HM_T = null;
function hideHMenu() { const h = $('#hmenu'); if (h) { h.hidden = true; h.dataset.i = ''; } }
function hmenuFor(iid) {
  const m = GAME?.meta; const x = iid && inst(iid); if (!x || x.z !== 'hand' || UI.mode || !m || m.phase !== 'action') return '';
  const sid = iid.split('-')[0]; if (sid !== m.active || sid !== GAME.view || !mine(sid) || isBot(sid) || pendingTrigs().length || m.patk) return '';
  const d = def(x), cost = costOf(sid, d, iid), ready = readyPay(sid).length, pen = penalty(sid, d), di = discInfo(sid, d, iid);
  const alt = pvAlt(sid, iid); const can = (ready >= cost || alt) && (d.t !== 'Upgrade' || ['ground', 'space'].some(z => order().some(o => zoneList(o, z).length)));
  const kind = d.t === 'Unit' ? `as a ${((d.ar || ['Ground'])[0]).toLowerCase()} unit` : d.t === 'Event' ? 'event' : d.t === 'Upgrade' ? 'upgrade' : '';
  let h = `<button class="pri" data-act="hplay" data-i="${esc(iid)}" ${can ? '' : 'disabled aria-disabled="true"'} title="${can ? '' : esc(ready < cost ? `Needs ${cost} ready resources (you have ${ready})` : 'No unit to attach it to')}">▶ Play ${kind} <b>${cost}</b>${pen ? ` <small>(+${pen} aspect)</small>` : ''}${di.n ? ` <small>(−${di.n})</small>` : ''}</button>`;
  if (alt) h += `<span class="hmwhy ok">${alt.t === 'sarl' ? 'You may defeat ready resources: each makes it cost 3 less' : 'You may deal 1 damage to friendly units: each makes it cost 1 less'}${alt.min ? ` (at least ${alt.min})` : ''}</span>`;
  if (di.n) h += `<span class="hmwhy ok">${esc(di.why.join(' · '))}</span>`;
  if (pilotInfo(d)) { const pc = pilotCost(sid, d), ok = ready >= pc && pilotTargets(sid, BY[x.c]).length; h += `<button data-act="pilot" data-i="${esc(iid)}" ${ok ? '' : 'disabled aria-disabled="true"'}>✈ Play as pilot <b>${pc}</b></button>`; }
  if (!can) h += `<span class="hmwhy">${ready < cost ? `Needs ${cost} ready, you have ${ready}` : 'No unit to attach it to'}</span>`;
  return h;
}
// Card click menu: hand cards get Play (greyed out when you can't) and Card ⓘ; cards in play get Attack, Action and Card ⓘ
function myTurnFor(sid) { const m = GAME.meta; return m.phase === 'action' && m.active === sid && (sid === GAME.view || (GAME.local && !isBot(sid))) && mine(sid); }
function cmenuFor(iid) {
  const x = inst(iid); if (!x || !GAME?.meta) return ''; const m = GAME.meta, sid = iid.split('-')[0], d = def(x); const busy = pendingTrigs().length ? `Resolve ⚡ ${pendingTrigs()[0].n} first` : m.patk ? 'Finish the current attack first' : m.cpick ? 'Finish the current pick first' : '';
  const info = `<button data-act="cinfo" data-i="${esc(iid)}">Card ⓘ</button>`;
  const dis = (lab, why) => `<button disabled aria-disabled="true" title="${esc(why)}">${lab}</button><span class="hmwhy">${esc(why)}</span>`;
  if (x.z === 'hand') { if (!seen(sid)) return '';
    const h = hmenuFor(iid); if (h) return h + info;
    const why = busy || (m.phase !== 'action' ? 'Cards are played in the action phase' : m.active !== sid ? 'It isn’t your turn' : !mine(sid) ? 'Not your card' : 'You can’t play it right now');
    return dis('▶ Play', why) + info; }
  if (['ground', 'space', 'leader', 'base', 'up'].includes(x.z)) { let h = '';
    const holder = x.z === 'up' && !x.pil ? x.at : iid, hx = inst(holder) || x, actor = ctrlOf({ sid: holder.split('-')[0], x: hx }), turn = myTurnFor(actor);
    if (['ground', 'space'].includes(x.z)) { const tg = targets(iid); const why = busy || (!turn ? (actor !== GAME.view && !GAME.local ? 'Not your unit' : m.phase !== 'action' ? 'Only in the action phase' : 'It isn’t your turn') : x.ex ? 'It is exhausted' : pvAtkWhy(iid) ? pvAtkWhy(iid) : !tg.length ? 'Nothing it can attack' : '');
      h += why ? dis('⚔ Attack', why) : `<button class="pri" data-act="attack" data-i="${esc(iid)}">⚔ Attack</button>`; }
    if (x.z === 'leader' && turn && !busy && !x.epic && BY[x.c]?.b) { const need = BY[x.c].b.c || 0, ok = resCount(actor).all >= need; h += `<button data-act="deploy" data-i="${esc(iid)}" ${ok ? '' : 'disabled'} title="${ok ? '' : esc(`Needs ${need} resources`)}">⬆ Deploy (${need} resources)</button>`; }
    const acts = x.z === 'up' && !x.pil ? actionsOf(holder).filter(q => q.src === iid) : actionsOf(iid);
    if (!acts.length) h += dis('⚡ Action', 'This card has no action ability');
    for (const q of acts) { const me = q.any ? (GAME.local ? m.active : GAME.view) : actor, myT = q.any ? myTurnFor(me) : turn; const why = busy || (!myT ? (me !== GAME.view && !GAME.local ? 'Not your card' : 'It isn’t your turn') : q.any && me === actor ? 'You already control it' : actionBlock(me, q));
      h += why ? dis(`⚡ Action [${esc(q.label)}]`, why) : `<button class="pri" data-act="useact" data-h="${esc(holder)}" data-n="${q.idx}"${q.any ? ` data-s="${esc(me)}"` : ''} title="${esc(q.body)}">⚡ Action [${esc(q.label)}]</button>`; }
    if (['ground', 'space'].includes(x.z) && mine(actor) && seen(actor) && !isBot(actor) && pvLinesOf(iid).some(e => /^You may look at the top card of your deck at any time$/.test(e.t))) h += `<button data-act="pvtop" data-s="${esc(actor)}">Look at the top card of your deck</button>`;
    return h + info; }
  return ''; }
function openCMenu(iid, el) { const hm = $('#hmenu'); if (!hm || !el) return false; const html = cmenuFor(iid); if (!html) return false;
  hm.innerHTML = html; hm.dataset.i = iid; hm.hidden = false; const r = el.getBoundingClientRect(), w = hm.offsetWidth, hh = hm.offsetHeight;
  hm.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; hm.style.top = (r.top - hh - 8 > 8 ? r.top - hh - 8 : Math.min(innerHeight - hh - 8, r.bottom + 8)) + 'px'; return true; }
document.addEventListener('keydown', e => { if (e.key === 'Escape') hideHMenu(); });
document.addEventListener('scroll', hideHMenu, { passive: true, capture: true });
document.addEventListener('mouseleave', () => { const z = $('#zoom'); if (z) z.hidden = true; });
document.addEventListener('pointerdown', () => { const z = $('#zoom'); if (z) z.hidden = true; }, true);
const artIO = 'IntersectionObserver' in window ? new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { showBg(e.target); artIO.unobserve(e.target); } }, { rootMargin: '300px' }) : null;
function showBg(el) { const u = el.dataset.bg; if (u) { el.style.backgroundImage = `url("${u}")`; delete el.dataset.bg; SEEN.add(u); } }
new MutationObserver(() => { for (const el of document.querySelectorAll('.spr[data-bg]')) { if (el.dataset.w) continue; el.dataset.w = 1; artIO ? artIO.observe(el) : showBg(el); } }).observe(document.documentElement, { childList: true, subtree: true });
function band(as) { const cols = (as || []).map(a => ASP[a] || '#888'); if (!cols.length) return '#8a7a6a'; return cols.length === 1 ? cols[0] : `linear-gradient(${cols.map((c, i) => `${c} ${i * 100 / cols.length}% ${(i + 1) * 100 / cols.length}%`).join(',')})`; }

// ---------- platform ----------
let DB = null, USER = null, ME = { id: null, name: 'You' }, NAMES = {};
async function initPlatform() {
  if (WEB) { ME.id = ls.get('ts-uid', null) || 'u' + rid(12); ls.set('ts-uid', ME.id); ME.name = ls.get('ts-name', ''); setStatus(); return; }
  const use = window.claude?.use; if (!use) return;
  try { USER = await use('user'); } catch { }
  try { DB = await use('db'); } catch { }
  if (USER) { try { ME.id = await USER.id(); } catch { } try { const me = await USER.me(); if (me?.name) ME.name = me.name; } catch { } }
  setStatus();
}
async function names(ids) {
  const need = ids.filter(i => i && !(i in NAMES)); if (need.length && USER?.profiles) { try { const ps = await USER.profiles(need); for (const i of need) NAMES[i] = ps?.[i]?.name || ''; } catch { } }
}
function setStatus() { if (WEB) { $('#status').textContent = ME.name ? `Playing as ${ME.name}` : ''; return; } $('#status').textContent = DB ? (ME.name ? `Signed in as ${ME.name}` : 'Online') : 'Offline mode: decks save in this browser, multiplayer needs the shared page'; }

// ---------- decks ----------
const Decks = {
  list: [], unsub: null,
  col() { return DB && ME.id ? DB.collection('data/users/' + ME.id) : null; },
  async init() {
    const col = this.col();
    if (!col) { this.list = ls.get('ts-decks', []); return; }
    await new Promise(res => {
      const t = setTimeout(res, 10000);
      this.unsub = col.onSnapshot(s => { this.list = s.docs.map(d => ({ ...d.data(), id: d.id })).filter(d => d.kind === 'deck'); clearTimeout(t); res(); if (VIEW === 'decks' || VIEW === 'play' || VIEW === 'solo') render(); }, () => { this.list = ls.get('ts-decks', []); res(); });
    });
  },
  all() { return [...this.list.sort((a, b) => (b.upd || 0) - (a.upd || 0)), ...SAMPLES]; },
  get(id) { return this.all().find(d => d.id === id); },
  async save(d) {
    d.upd = Date.now(); d.kind = 'deck'; const body = { kind: 'deck', name: d.name, leaders: d.leaders, base: d.base, cards: d.cards, upd: d.upd };
    const col = this.col();
    if (col) { try { await col.doc(d.id).set(body); return; } catch (e) { toast('Could not save to your account, saved in this browser instead'); } }
    const l = ls.get('ts-decks', []); const i = l.findIndex(x => x.id === d.id); if (i >= 0) l[i] = { ...body, id: d.id }; else l.push({ ...body, id: d.id }); ls.set('ts-decks', l); this.list = l;
  },
  async del(id) { const col = this.col(); if (col) { try { await col.doc(id).delete(); return; } catch { } } const l = ls.get('ts-decks', []).filter(x => x.id !== id); ls.set('ts-decks', l); this.list = l; },
};
function findCard(name, kind) {
  name = String(name).trim(); if (!name) return null;
  let m = name.match(/^([A-Za-z]{2,4}\d{0,2})[ _-]?#?(\d{1,3})$/); if (m) return bySetNum(m[1], m[2]);
  const pick = r => { if (!r || !r.length) return null; let rr = r; if (kind) { const f = r.filter(c => kind === 'Leader' ? c.t === 'Leader' : kind === 'Base' ? c.t === 'Base' : c.t !== 'Leader' && c.t !== 'Base'); if (f.length) rr = f; } return rr[0]; };
  for (const sep of [' | ', ' - ', ' – ', ', ', ' — ']) { const i = name.indexOf(sep); if (i > 0) { const r = IDX[norm(name.slice(0, i)) + '|' + norm(name.slice(i + sep.length))]; if (r) return pick(r); } }
  return pick(IDX[norm(name) + '|']) || pick(IDX[norm(name)]);
}
async function parseDeck(text) {
  text = String(text || '').trim(); const out = { name: 'Imported deck', leaders: [], base: null, cards: [], missing: [] };
  await loadPrintings();
  if (text.startsWith('{')) {
    let j; try { j = JSON.parse(text); } catch { out.missing.push('Not valid JSON'); return out; }
    out.name = j.metadata?.name || j.name || out.name;
    const id = x => { const s = typeof x === 'string' ? x : x?.id; if (!s) return null; const m = s.match(/^([A-Za-z0-9]+)_(\d+)/); return m ? bySetNum(m[1], m[2]) : findCard(s); };
    for (const k of ['leader', 'secondleader', 'secondLeader']) if (j[k]) { const c = id(j[k]); if (c) out.leaders.push(c.id); else out.missing.push(j[k].id || k); }
    if (Array.isArray(j.leaders)) for (const l of j.leaders) { const c = id(l); if (c) out.leaders.push(c.id); }
    if (j.base) { const c = id(j.base); if (c) out.base = c.id; else out.missing.push(j.base.id || 'base'); }
    for (const e of j.deck || []) { const c = id(e); if (!c) { out.missing.push(e.id); continue; } for (let i = 0; i < (e.count || 1); i++) out.cards.push(c.id); }
    return out;
  }
  let sec = null;
  for (let raw of text.split(/\r?\n/)) {
    let line = raw.trim(); if (!line || line.startsWith('//') || line.startsWith('#')) continue;
    const h = line.toLowerCase().replace(/[:\s]*(\(\d+\))?$/, '');
    if (/^(leaders?|base|bases|deck|main ?deck|units?|events?|upgrades?|sideboard|maybeboard)$/.test(h)) { sec = h.startsWith('leader') ? 'L' : h.startsWith('base') ? 'B' : /side|maybe/.test(h) ? 'S' : 'M'; continue; }
    if (sec === 'S') continue;
    let n = 1; const m = line.match(/^(\d+)\s*x?\s*[|\s]\s*(.+)$/i); if (m) { n = +m[1]; line = m[2].trim(); }
    line = line.replace(/\s*\|\s*/g, ' | ').replace(/^\|\s*/, '');
    const c = findCard(line, sec === 'L' ? 'Leader' : sec === 'B' ? 'Base' : null);
    if (!c) { out.missing.push(raw.trim()); continue; }
    if (c.t === 'Leader') out.leaders.push(c.id); else if (c.t === 'Base') out.base = c.id; else for (let i = 0; i < n; i++) out.cards.push(c.id);
  }
  return out;
}
function deckAspects(d) { const a = []; for (const id of [...(d.leaders || []), d.base]) for (const x of (BY[id]?.as || [])) a.push(x); return a; }
function validate(d) {
  const e = [], w = [], L = (d.leaders || []).map(i => BY[i]).filter(Boolean), B = BY[d.base];
  if (L.length !== 2) e.push(`Needs exactly 2 leaders (has ${L.length}).`);
  else { if (L[0].id === L[1].id) e.push('The two leaders can’t be copies of each other.'); const a = L.map(l => l.as || []); if ((a[0].includes('Heroism') && a[1].includes('Villainy')) || (a[0].includes('Villainy') && a[1].includes('Heroism'))) e.push('Leaders can’t mix Heroism and Villainy.'); }
  if (!B) e.push('Needs exactly 1 base.');
  let min = 80; const m = (B?.tx || '').match(/minimum deck size is (increased|decreased) by (\d+)/i); if (m) min += (m[1].toLowerCase() === 'increased' ? 1 : -1) * +m[2];
  const n = (d.cards || []).length; if (n < min) e.push(`Needs at least ${min} cards in the deck (has ${n}).`);
  const seen = {}, dup = []; for (const id of d.cards || []) { const cap = +((BY[id]?.tx || '').match(/A deck can have up to (\d+) copies of this card/) || [])[1] || 1; seen[id] = (seen[id] || 0) + 1; if (seen[id] > cap) dup.push(BY[id]?.n); }
  if (dup.length) e.push('Singleton: more than one copy of ' + [...new Set(dup)].join(', ') + '.');
  const bad = (d.cards || []).filter(id => BY[id] && (BY[id].t === 'Leader' || BY[id].t === 'Base')); if (bad.length) e.push('Leaders and bases can’t be in the main deck.');
  const pool = deckAspects(d); const off = (d.cards || []).filter(id => missFrom(pool, BY[id]?.as).length).length;
  if (off) w.push(`${off} cards have an aspect your leaders and base don’t cover, so they cost 2 more per missing icon.`);
  return { e, w, min, n };
}
function deckText(d) {
  const L = (d.leaders || []).map(i => BY[i]), B = BY[d.base]; const nm = c => c.n + (c.s ? ' | ' + c.s : '');
  const by = {}; for (const id of d.cards || []) { by[id] = (by[id] || 0) + 1; }
  return ['Leaders', ...L.filter(Boolean).map(c => '1 | ' + nm(c)), '', 'Base', B ? '1 | ' + nm(B) : '', '', 'Deck', ...Object.entries(by).map(([id, n]) => `${n} | ${nm(BY[id])}`)].join('\n');
}

// ---------- store (local or shared db) ----------
class LocalStore {
  constructor() { this.docs = {}; this.subs = {}; this.hist = []; }
  watch(p, cb) { (this.subs[p] ||= []).push(cb); if (this.docs[p]) cb(this.docs[p]); return () => { this.subs[p] = this.subs[p].filter(f => f !== cb); }; }
  emit(p) { for (const f of this.subs[p] || []) f(this.docs[p]); }
  async put(p, o) { this.docs[p] = clone(o); this.emit(p); }
  patch(p, o) { this.docs[p] = merge(this.docs[p] || {}, o); this.emit(p); }
  snap() { this.hist.push(JSON.stringify(this.docs)); if (this.hist.length > 60) this.hist.shift(); }
  undo() { const s = this.hist.pop(); if (!s) return false; this.docs = JSON.parse(s); for (const p in this.docs) this.emit(p); return true; }
}
class DbStore {
  constructor() { this.docs = {}; this.q = {}; this.subs = {}; }
  watch(p, cb) {
    this.subs[p] = cb;
    const un = DB.doc(p).onSnapshot(s => {
      if (!s.exists) return; const d = clone(s.data()); const q = this.q[p];
      if (q) { if (q.fly) merge(d, q.fly); if (q.pend) merge(d, q.pend); }
      this.docs[p] = d; cb(d);
    }, e => toast('Lost connection to the table (' + (e?.code || 'error') + '). Reopen the page to reconnect.', 8000));
    return un;
  }
  async put(p, o) { this.docs[p] = clone(o); await DB.doc(p).set(o); }
  patch(p, o) {
    this.docs[p] = merge(this.docs[p] || {}, o); this.subs[p]?.(this.docs[p]);
    const q = this.q[p] ||= {}; q.pend = mergeInto(q.pend, o); if (!q.busy) this.flush(p);
  }
  async flush(p) {
    const q = this.q[p]; q.busy = true;
    while (q.pend) { q.fly = q.pend; q.pend = null; try { await DB.doc(p).update(q.fly); } catch (e) { if (e?.code === 'unavailable') { await new Promise(r => setTimeout(r, 600 + Math.random() * 600)); q.pend = mergeInto(q.fly, q.pend || {}); } else toast('A change didn’t save: ' + (e?.message || e?.code || 'error')); } q.fly = null; }
    q.busy = false;
  }
  snap() { } undo() { return false; }
}

// ---------- standalone website: peer-to-peer tables + voice ----------
// Used only when the page runs outside claude.ai (no window.claude). The host's browser keeps the
// table; guests connect to it directly over WebRTC (PeerJS for the handshake). Voice is a mesh of
// WebRTC audio calls between the players at a table.
const WEB = !window.claude?.use;
const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:global.stun.twilio.com:3478' }, ...(window.TS_TURN || [])] };
const PEER_OPTS = (() => { const q = new URLSearchParams(location.search); const h = q.get('peerhost'); return h ? { host: h, port: +(q.get('peerport') || 9000), path: '/', secure: false, config: ICE } : { config: ICE, debug: 1 }; })();
let PEERJS = null;
function loadPeer() {
  if (window.Peer) return Promise.resolve(); if (PEERJS) return PEERJS;
  return PEERJS = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'peerjs.min.js'; s.onload = res; s.onerror = () => { PEERJS = null; rej(new Error('Could not load the connection library')); }; document.head.appendChild(s); });
}
const tableCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join('');
const peerIdFor = code => 'twinsuns-table-' + code.toLowerCase();
const joinLink = code => location.href.split('#')[0] + '#join-' + code;

class NetStore {
  constructor() { this.docs = {}; this.subs = {}; }
  watch(p, cb) { (this.subs[p] ||= []).push(cb); if (this.docs[p]) cb(this.docs[p]); return () => { this.subs[p] = (this.subs[p] || []).filter(f => f !== cb); }; }
  emit(p) { for (const f of this.subs[p] || []) f(this.docs[p]); }
  apply(m) { if (m.t === 'put') this.docs[m.p] = clone(m.o); else this.docs[m.p] = merge(this.docs[m.p] || {}, m.o); this.emit(m.p); }
  async put(p, o) { const m = { t: 'put', p, o }; this.apply(m); NET.send(m); }
  patch(p, o) { const m = { t: 'patch', p, o }; this.apply(m); NET.send(m); }
  snap() { } undo() { return false; }
}
const NET = {
  peer: null, host: false, code: null, conns: new Map(), hostConn: null, store: null,
  send(m) { if (this.host) this.broadcast(m); else if (this.hostConn?.open) this.hostConn.send(m); },
  broadcast(m, except) { for (const c of this.conns.values()) if (c.open && c !== except) c.send(m); },
  async newPeer(id) {
    await loadPeer();
    return new Promise((res, rej) => {
      const p = id ? new Peer(id, PEER_OPTS) : new Peer(PEER_OPTS); let done = false;
      p.on('open', () => { done = true; res(p); });
      p.on('error', e => { if (!done) { done = true; rej(e); } else netError(e); });
      p.on('call', c => VOICE.incoming(c));
      p.on('disconnected', () => { if (!p.destroyed) setTimeout(() => { try { p.reconnect(); } catch { } }, 1500); });
      setTimeout(() => { if (!done) { done = true; rej(new Error('timeout')); } }, 15000);
    });
  },
  close() { VOICE.leave(true); try { this.peer?.destroy(); } catch { } this.peer = null; this.conns.clear(); this.hostConn = null; this.host = false; this.code = null; this.store = null; },
};
function netError(e) { const t = e?.type || ''; toast(t === 'peer-unavailable' ? 'That table isn’t open. Check the code, or ask the host to keep their tab open.' : t === 'unavailable-id' ? 'That table code is taken. Try again.' : t === 'network' || t === 'server-error' || e?.message === 'timeout' ? 'Couldn’t reach the connection server. Check your internet and try again.' : 'Connection problem: ' + (e?.message || t), 7000); }

async function netCreate(name, max, deckId) {
  const d = Decks.get(deckId); if (!d) return toast('Pick a deck first');
  if (!ME.name) return toast('Enter your name first');
  NET.close(); const code = tableCode();
  try { NET.peer = await NET.newPeer(peerIdFor(code)); } catch (e) { return netError(e); }
  NET.host = true; NET.code = code; const st = NET.store = new NetStore();
  NET.peer.on('connection', conn => {
    conn.on('open', () => NET.conns.set(conn.peer, conn));
    conn.on('data', m => hostReceive(conn, m));
    conn.on('close', () => { NET.conns.delete(conn.peer); const s = SEATS.find(x => GAME?.meta?.seats?.[x]?.pid === conn.peer); if (s && GAME) { log(`${seatName(s)} lost connection. They can rejoin with the same link.`); } VOICE.drop(conn.peer); });
  });
  const gid = code; const meta = { name: name || 'Twin Suns table', host: ME.id, max, status: 'lobby', created: Date.now(), seats: { s0: { uid: ME.id, name: ME.name, pid: NET.peer.id } }, phase: 'lobby', round: 0, cnt: { initiative: null, blast: null, plan: null } };
  st.docs[P.seat(gid, 's0')] = seatDocFromDeck('s0', d); st.docs[P.log(gid)] = { e: {} }; st.docs[P.meta(gid)] = meta; st.docs[P.voice(gid)] = { m: {} };
  GAME_RETURN = 'play'; await openGame(gid, st, true);
  try { history.replaceState(null, '', '#join-' + code); } catch { }
  modal(`<h3>Your table is open</h3><p>Send this link to your friends. They open it, pick a deck (or import one from SWUDB) and join.</p><p><code style="font-size:15px">${esc(joinLink(code))}</code></p><p class="muted">Table code: <b>${esc(code)}</b>. Keep this tab open: your browser hosts the game.</p><div class="row"><button class="pri" data-act="copylink">Copy link</button></div>`);
}
function hostReceive(conn, m) {
  if (!m || typeof m !== 'object' || !GAME) return;
  const st = NET.store, gid = GAME.id;
  if (m.t === 'hello') {
    const uid = String(m.uid || '').slice(0, 40), name = String(m.name || 'Player').slice(0, 30); conn.uid = uid;
    conn.send({ t: 'full', docs: st.docs, gid });
    const meta = st.docs[P.meta(gid)]; const at = SEATS.find(s => meta.seats?.[s]?.uid === uid);
    if (at) { st.patch(P.meta(gid), { seats: { [at]: { pid: conn.peer, name } } }); log(`${name} reconnected`); return; }
    const free = SEATS.slice(0, meta.max).find(s => !meta.seats?.[s]);
    if (!free || meta.status !== 'lobby' || !m.deck) { conn.send({ t: 'note', msg: meta.status !== 'lobby' ? 'The game has started, so you’re watching.' : 'The table is full, so you’re watching.' }); return; }
    const deck = sanitizeDeck(m.deck); if (!deck) { conn.send({ t: 'note', msg: 'Your deck could not be read.' }); return; }
    st.put(P.seat(gid, free), seatDocFromDeck(free, deck));
    st.patch(P.meta(gid), { seats: { [free]: { uid, name, pid: conn.peer } } }); log(`${name} joins with ${deck.name}`);
    return;
  }
  if ((m.t === 'patch' || m.t === 'put') && typeof m.p === 'string' && m.p.startsWith('games/' + gid) && m.o && typeof m.o === 'object') { st.apply(m); NET.broadcast(m); }
}
function sanitizeDeck(d) {
  if (!d || !Array.isArray(d.leaders) || !Array.isArray(d.cards)) return null;
  const ok = id => typeof id === 'string' && BY[id];
  const out = { name: String(d.name || 'Deck').slice(0, 60), leaders: d.leaders.filter(ok).slice(0, 2), base: ok(d.base) ? d.base : null, cards: d.cards.filter(ok).slice(0, 200) };
  return out.leaders.length && out.base ? out : null;
}
async function netJoin(code, deckId) {
  code = String(code || '').trim().toUpperCase().replace(/^.*#JOIN-/, '').replace(/[^A-Z0-9]/g, ''); if (!code) return toast('Enter the table code or link');
  if (!ME.name) return toast('Enter your name first');
  const d = deckId ? Decks.get(deckId) : null;
  NET.close(); toast('Connecting to the table…', 15000);
  try { NET.peer = await NET.newPeer(); } catch (e) { return netError(e); }
  const conn = NET.peer.connect(peerIdFor(code), { reliable: true }); NET.hostConn = conn; NET.code = code; NET.store = new NetStore();
  const fail = setTimeout(() => { if (!GAME) { toast('No answer from that table. Check the code, and that the host still has it open.', 8000); NET.close(); } }, 15000);
  conn.on('open', () => conn.send({ t: 'hello', uid: ME.id, name: ME.name, deck: d ? { name: d.name, leaders: d.leaders, base: d.base, cards: d.cards } : null }));
  conn.on('data', async m => {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'full') { clearTimeout(fail); NET.store.docs = clone(m.docs); GAME_RETURN = 'play'; $('#toast').hidden = true; await openGame(String(m.gid), NET.store, true); try { history.replaceState(null, '', '#join-' + code); } catch { } return; }
    if (m.t === 'note') return toast(m.msg, 6000);
    if ((m.t === 'patch' || m.t === 'put') && typeof m.p === 'string') NET.store.apply(m);
  });
  conn.on('close', () => { if (NET.hostConn === conn) { toast('The host closed the table or lost connection.', 10000); VOICE.leave(true); } });
  conn.on('error', netError);
}

// ---------- voice ----------
const VOICE = {
  on: false, stream: null, muted: false, calls: new Map(), audio: new Map(), levels: {}, ctx: null, timer: 0, listenOnly: false,
  doc() { return GAME?.voice?.m || {}; },
  async join() {
    if (!NET.peer || !GAME) return toast('Voice works at an online table');
    if (this.on) return;
    try { this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); this.listenOnly = false; }
    catch (e) { this.stream = this.silent(); this.listenOnly = true; toast('No microphone access, so you’re listening only. Allow the mic in your browser to talk.', 7000); }
    this.on = true; this.muted = false;
    GAME.store.patch(P.voice(GAME.id), { m: { [NET.peer.id]: { name: ME.name, mute: this.listenOnly, t: Date.now() } } });
    for (const pid of Object.keys(this.doc())) if (pid !== NET.peer.id && this.doc()[pid]) this.call(pid);
    this.meter(); schedule();
  },
  silent() { const c = this.ac(); const d = c.createMediaStreamDestination(); return d.stream; },
  ac() { return this.ctx ||= new (window.AudioContext || window.webkitAudioContext)(); },
  call(pid) { if (this.calls.has(pid) || !this.stream) return; const c = NET.peer.call(pid, this.stream); if (c) this.wire(c); },
  incoming(c) { if (!this.on || !this.stream) { try { c.close(); } catch { } return; } const old = this.calls.get(c.peer); if (old) try { old.close(); } catch { } c.answer(this.stream); this.wire(c); },
  wire(c) {
    this.calls.set(c.peer, c);
    c.on('stream', s => { let a = this.audio.get(c.peer); if (!a) { a = new Audio(); a.autoplay = true; this.audio.set(c.peer, a); } a.srcObject = s; a.play().catch(() => toast('Click anywhere to hear voice chat')); this.analyse(c.peer, s); });
    c.on('close', () => this.drop(c.peer)); c.on('error', () => this.drop(c.peer));
  },
  drop(pid) { const c = this.calls.get(pid); this.calls.delete(pid); try { c?.close(); } catch { } const a = this.audio.get(pid); if (a) { a.srcObject = null; this.audio.delete(pid); } delete this.levels[pid]; if (NET.host && GAME && this.doc()[pid] && !NET.conns.has(pid) && pid !== NET.peer?.id) GAME.store.patch(P.voice(GAME.id), { m: { [pid]: null } }); },
  toggleMute() { if (!this.on || this.listenOnly) return; this.muted = !this.muted; for (const t of this.stream.getAudioTracks()) t.enabled = !this.muted; GAME.store.patch(P.voice(GAME.id), { m: { [NET.peer.id]: { mute: this.muted } } }); schedule(); },
  leave(quiet) {
    if (!this.on) return; this.on = false;
    for (const pid of [...this.calls.keys()]) this.drop(pid);
    for (const t of this.stream?.getTracks() || []) t.stop(); this.stream = null;
    if (!quiet && GAME && NET.peer) GAME.store.patch(P.voice(GAME.id), { m: { [NET.peer.id]: null } });
    clearInterval(this.timer); this.timer = 0; schedule();
  },
  analysers: {},
  analyse(pid, s) { try { const c = this.ac(); const src = c.createMediaStreamSource(s); const an = c.createAnalyser(); an.fftSize = 256; src.connect(an); this.analysers[pid] = an; } catch { } },
  meter() {
    if (this.timer) return; const buf = new Uint8Array(128);
    let mine = null; try { if (!this.listenOnly) { const an = this.ac().createAnalyser(); an.fftSize = 256; this.ac().createMediaStreamSource(this.stream).connect(an); mine = an; } } catch { }
    this.timer = setInterval(() => {
      const lv = (an) => { an.getByteTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128)); return m; };
      for (const [pid, an] of Object.entries(this.analysers)) document.querySelectorAll(`[data-vp="${CSS.escape(pid)}"]`).forEach(e => e.classList.toggle('talk', lv(an) > 12));
      if (mine && NET.peer) document.querySelectorAll(`[data-vp="${CSS.escape(NET.peer.id)}"]`).forEach(e => e.classList.toggle('talk', !this.muted && lv(mine) > 12));
    }, 150);
  },
  // keep calls in step with who is in voice (people who join later call us; we call nobody twice)
  sync() { if (!this.on || !NET.peer) return; const m = this.doc(); for (const pid of [...this.calls.keys()]) if (!m[pid]) this.drop(pid); },
};
function voiceHTML() {
  if (!WEB || !NET.peer || !GAME) return '';
  const m = VOICE.doc(); const ids = Object.keys(m).filter(k => m[k]);
  return `<div class="voice"><div class="row" style="align-items:center"><b>Voice chat</b><span class="muted">${ids.length ? ids.length + ' in voice' : 'nobody in voice yet'}</span><span style="flex:1"></span>
  ${VOICE.on ? `${VOICE.listenOnly ? '<span class="pill">Listening only</span>' : `<button data-act="vmute">${VOICE.muted ? '🔇 Unmute' : '🎙 Mute'}</button>`}<button data-act="vleave">Leave voice</button>` : '<button class="pri" data-act="vjoin">🎙 Join voice</button>'}</div>
  ${ids.length ? `<div class="vlist">${ids.map(pid => `<span class="vp" data-vp="${esc(pid)}">${esc(m[pid].name || 'Player')}${m[pid].mute ? ' 🔇' : ''}${pid === NET.peer.id ? ' (you)' : ''}</span>`).join('')}</div>` : ''}</div>`;
}

// ---------- game engine ----------
const SEATS = ['s0', 's1', 's2', 's3'];
const SEATCOL = { s0: '#ff6b3d', s1: '#3a7bd5', s2: '#3aa15a', s3: '#c79a1a' };
let GAME = null; // {id, store, local, meta, seats:{}, log, view(seat I act as), unsubs}
const P = { meta: g => `games/${g}`, seat: (g, s) => `games/${g}/seats/${s}`, log: g => `games/${g}/x/log`, voice: g => `games/${g}/x/voice` };

function seatName(sid) {
  const m = GAME?.meta?.seats?.[sid]; if (!m) return sid;
  if (m.label) return m.label; if (m.uid === ME.id) return ME.name || 'You'; if (m.name) return m.name;
  return NAMES[m.uid] || 'Player ' + (SEATS.indexOf(sid) + 1);
}
const SUPPORT_BODY = 'Attack with another unit. It gains this unit’s other abilities for this attack.';
const supportOther = sd => String(sd.tx || '').split('\n').filter(l => !/^Support\b/.test(l.trim())).join('\n');
let CKW_BUSY = 0; let CKW_C = new Map(); let CKW_T = 0;
const KWLIST = l => String(l).replace(/\([^)]*\)/g, '').split(/,\s*(?:and\s+)?|\s+and\s+/).map(x => x.trim().replace(/\.$/, '').match(/^(Ambush|Grit|Hidden|Overwhelm|Raid|Restore|Saboteur|Sentinel|Shielded|Support)(?: (\d+))?$/)).filter(Boolean).map(m => [m[1], m[2] ? +m[2] : 0]);
function iidOf(x) { if (!GAME) return null; for (const sid in GAME.seats) { const cs = GAME.seats[sid].cards || {}; for (const k in cs) if (cs[k] === x) return k; } return null; }
function condKw(x, d) {
  if (!GAME?.meta || CKW_BUSY || !['ground', 'space', 'hand'].includes(x.z)) return null;
  const now = Date.now(); if (now - CKW_T > 40) { CKW_T = now; CKW_C = new Map(); } if (CKW_C.has(x)) return CKW_C.get(x);
  const iid = iidOf(x); if (!iid) return null; CKW_BUSY++;
  const add = {}, gk = {}, give = (k, n, key) => { if (!key) { add[k] = Math.max(add[k] || 0, n || 0); return; } const id = k + '|' + key; if (gk[id]) return; gk[id] = 1; add[k] = (add[k] || 0) + (n || 0); };
  try {
    const sid = ctrlOf({ sid: iid.split('-')[0], x }), others = ctlUnits(sid).filter(u => u.iid !== iid), tx = String(d.tx || '');
    for (const raw of tx.split('\n')) { const l = raw.replace(/\([^)]*\)/g, '').trim(); let m;
      if (x.z !== 'hand' && /^(?:While .+? (?:this unit|it|he|she) gains|This unit gains (?:Raid|Restore) \d+ for each)/i.test(l)) continue; // read by pvKw
      if ((m = l.match(/^While (.+?),? (?:this unit|it|he|she) gains (.+?)\.?$/i))) { if (whileOk(m[1], sid, iid)) for (const [k, n] of KWLIST(m[2])) give(k, n); continue; }
      if ((m = l.match(/^This unit gains (.+?) while (.+?)\.?$/i)) && !/another friendly unit has/i.test(m[2])) { if (whileOk(m[2], sid, iid)) for (const [k, n] of KWLIST(m[1])) give(k, n); continue; }
      if ((m = l.match(/gains each of the following keywords if it is on an? ([A-Za-z]+) unit in your discard pile: (.+?)\.?$/i))) { const pool = zoneList(sid, 'discard').map(i => def(inst(i))).filter(dd => dd.t === 'Unit' && (dd.tr || []).includes(m[1])); const have = new Set(pool.flatMap(dd => baseCombatKw(dd.tx).kw)); for (const [k] of KWLIST(m[2])) if (have.has(k)) give(k, 0); continue; }
      if ((m = l.match(/^This unit gains (Ambush|Grit|Hidden|Overwhelm|Saboteur|Sentinel|Shielded) while another friendly unit has \1\. The same is true for (.+?)\.?$/i))) { for (const [k] of [[m[1]], ...KWLIST(m[2])]) if (others.some(u => hasKw(def(u.x), k))) give(k, 0); continue; }
      if ((m = l.match(/^This unit gains (Raid|Restore) (\d+) while another friendly unit has \1\. The same is true for (.+?)\.?$/i))) { for (const k of [m[1], ...KWLIST(m[3]).map(z => z[0])]) if (others.some(u => hasKw(def(u.x), k))) give(k, +m[2]); continue; }
      if ((m = l.match(/^This unit gains (Raid|Restore) (\d+) for each exhausted resource you control/i))) { const n = zoneList(sid, 'resource').filter(i => inst(i).ex).length * +m[2]; if (n) give(m[1], n); continue; }
    }
    // keywords given for this phase ("Give a friendly unit Sentinel for this phase")
    if (x.akw) for (const [k, n] of KWLIST(String(x.akw).replace(/@\w+,? ?/g, ''))) give(k, n, 'akw');
    if (x.pkw && String(x.pkw).split('|')[0] === phaseKey()) for (const [k, n] of KWLIST(String(x.pkw).split('|')[1] || '')) give(k, n, 'pkw');
    if (x.z !== 'hand') pvKw(iid, x, d, sid, give);
    if (['ground', 'space'].includes(x.z)) for (const u of ctlUnits(sid)) if (u.x.yul && hasTraitW(d, u.x.yul.tr)) for (const [k, n] of KWLIST(u.x.yul.kw)) give(k, n);
    if (['ground', 'space'].includes(x.z)) for (const u of attachedTo(iid)) if (u.x.ykw) for (const [k, n] of KWLIST(u.x.ykw)) give(k, n, u.iid);
    // The Ghost: each other friendly Spectre unit gains this unit's keywords
    if (['ground', 'space'].includes(x.z) && (d.tr || []).includes('Spectre')) for (const u of others) if (/Each other friendly Spectre unit gains this unit's keywords/i.test(def(u.x).tx || '')) for (const k of baseCombatKw(def(u.x).tx).kw) give(k, baseCombatKw(def(u.x).tx).num[k] || 0);
  } catch (e) { if (window.__ts) console.warn("condKw", e); } finally { CKW_BUSY--; }
  const r = Object.keys(add).length ? add : null; CKW_C.set(x, r); return r;
}
// "This unit enters play ready." and conditional forms (Corellian Hounds, Luke, Salacious Crumb, Rose Tico, Elzar Mann)
function entersReady(sid, d) { const m = String(d.tx || '').match(/(?:^|\n)\s*(?:(?:If|While) ([^,]+), )?this unit enters play ready\.?/i); if (!m) return false; if (!m[1]) return true; const c = m[1].trim();
  if (/^it['’]s the first round of the game$/i.test(c)) return (GAME.meta.round || 1) === 1;
  if (/^an opponent controls no ground units$/i.test(c)) return opps(sid).some(o => !unitsOf(o).some(u => u.x.z === 'ground'));
  let r = null; try { r = evalControl(sid, c, null); } catch { } if (r === true || r === false) return r; try { r = whileOk(c, sid, null); } catch { } return r === true; }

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
  if (x.nrw && lastOn({ until: 'source', src: x.nrw.src, sk: x.nrw.k }) && ['ground', 'space'].includes(inst(x.nrw.src).z)) return 'nrw'; { const i = PVI().id.get(x) || iidOf(x); if (i && pvNoReady(i)) return 'nrp'; if (i && regroup && pvNoRegReady(i)) return 'nord'; } return false; }
function noabOn(x) { if (pvCondOn(x)) return true; const q = x && x.noab; if (!q || !GAME?.meta) return false; if (!['ground', 'space'].includes(x.z)) return false;
  if (q.via) { const u = inst(q.via); return !!u && u.z === 'up' && u.k === q.vk; }
  if (q.gsrc) { const g = inst(q.gsrc); return !!g && ['ground', 'space'].includes(g.z) && g.k === q.gk; }
  if (q.until === 'round') return q.r === GAME.meta.round; if (q.until === 'phase') return q.k === phaseKey(); return false; }
const PTX = new Map();
function def(x) { const d = def0(x); if (!x || !GAME?.meta || x.__nb) return d; const pk = phaseKey(); let lk = x.lkw && String(x.lkw).split('|')[0] === pk ? String(x.lkw).split('|')[1] : ''; let lt = x.ltr && String(x.ltr).split('|')[0] === pk ? String(x.ltr).split('|')[1] : '';
  const LT = GAME.meta.ltr; if (LT && LT.k === pk && LT.tr && (d.tr || []).includes(LT.tr)) { const iid = iidOf(x); if (iid) { const own = ['ground', 'space'].includes(x.z) ? ctrlOf({ sid: iid.split('-')[0], x }) : iid.split('-')[0]; if (own !== LT.by) lt = lt ? lt + ',' + LT.tr : LT.tr; } }
  const pt = pvDef(x, d); if (!lk && !lt && !pt) return d; const o = pt ? { ...d, ...pt } : { ...d }; if (lk) o.lkw = lk.split(',').includes('*') ? '*' : [...lk.split(','), ...(pt?.lkw || [])]; if (lt) o.tr = (o.tr || []).filter(t => !lt.split(',').includes(t)); return o; }
function def00(inst) {
  if (!inst) return {}; if (inst.tku) return TOKEN_OTHER[TKU[inst.tku]];
  if ((inst.noab || GAME?.meta?.patk) && !inst.__nb && noabOn(inst)) { const base = def(Object.assign(Object.create(null), inst, { __nb: 1, __ck: 1, atx: null })); const grit = pvGritLeft(inst); return { ...base, tx: '', txd: base.txd || base.tx, kw: [], gkw: grit ? ['Grit'] : [], kwn: {}, noab: true }; }
  if (!inst.__ck && GAME?.meta && ['ground', 'space', 'hand'].includes(inst.z)) { const base = pvAdj(def(Object.assign(Object.create(null), inst, { __ck: 1, __nb: inst.__nb })), inst); const g = condKw(inst, base); if (!g) return base; const kwn = {}; for (const k in g) if (g[k]) kwn[k] = g[k]; return { ...base, gkw: [...new Set([...(base.gkw || []), ...Object.keys(g)])], kwn }; }
  if (inst.atx && inst.atx.c) { const base = def({ ...inst, atx: null, __ck: 1 }), sd = BY[inst.atx.c] || (inst.atx.tok ? TOKENS[inst.atx.tok] : null); if (sd) return { ...base, kw: [...new Set([...(base.kw || []), ...(sd.kw || []).filter(k => k !== 'Support')])], tx: [base.tx || '', supportOther(sd)].filter(Boolean).join('\n'), sup: sd.n }; }
  if (inst.tok) return { ...TOKENS[inst.tok] || {}, ...(inst.cu || {}) };
  const c = BY[inst.c] || { n: 'Unknown card', t: '' };
  if (c.t === 'Leader' && inst.z === 'up' && c.b) { if (!LPTX.has(c.id)) LPTX.set(c.id, { ...c, ...c.b, s: c.b.s || c.s, t: 'Leader Unit', as: c.as, front: c, tx: leaderPilotText(c.b.tx), utx: c.b.tx, kw: [], asPilot: true, ldrPilot: true }); return LPTX.get(c.id); }
  if (inst.flp && c.t === 'Leader' && c.b?.as) return { ...c, ...c.b, s: c.b.s || c.s, t: 'Leader', c: c.c, front: c };
  if (c.t === 'Leader' && inst.side === 'U' && c.b) return { ...c, ...c.b, s: c.b.s || c.s, t: 'Leader Unit', as: c.as, front: c };
  if (inst.cl && (inst.z === 'ground' || inst.z === 'space')) return pvCloneDef(inst.cl);
  if (inst.z === 'up' && c.t === 'Unit' && c.ax && /Piloting \[/.test(c.ax)) { if (!PTX.has(c.id)) PTX.set(c.id, { ...c, tx: c.ax.replace(/^[^\n]*Piloting \[[^\]]*\][^\n]*\n?/, '').trim(), utx: c.tx, kw: (c.kw || []).filter(k => k === 'Piloting'), asPilot: true }); return PTX.get(c.id); }
  return c;
}
// the arena a card belongs in: its printed arena, or the one a card ability moved it to (x.arn). null for non-units
function homeArena(x) { if (!x) return null; const d = def(x); if (x.arn) return x.arn; const ar = (d.ar || [])[0]; if (!ar) return null; if (!/Unit/.test(d.t || '') && !x.tok && !(BY[x.c]?.t === 'Unit')) return null; return ar.toLowerCase(); }
function dragPlay(iid, tid) { const sid = iid.split('-')[0], x = inst(iid), d = def(x), m = GAME.meta; if (pendingTrigs().length || m.patk) { const tr = pendingTrigs()[0]; toast(tr ? `Resolve ⚡ ${tr.n} (${tr.lab}) first` : 'Finish the current attack first'); return schedule(); } if (m.phase !== 'action') { toast('You can only play cards in the action phase'); return schedule(); } if (m.active !== sid && !openWins(sid).length) { toast('You can only play cards on your turn'); return schedule(); }
  if (!tid && pvAlt(sid, iid)) return act(() => pvAltPlay(sid, iid)); const cost = costOf(sid, d, iid), all = tid ? costOf0(sid, d, iid, tid) : cost, pen = penalty(sid, d); if (readyPay(sid).length < all) { toast(`You need ${all} ready resources${pen ? ` (${pen} of it is aspect penalty)` : ''}`); return schedule(); }
  UI.sel = null; const r = act(() => playCard(iid, cost)); if (tid && UI.mode?.kind === 'attach' && UI.mode.iid === iid) clickCard(tid); return r; }
function arenaBlock(iid, z) { const x = inst(iid); if (!x || !['ground', 'space'].includes(z)) return ''; if (x.z === 'leader') return ''; const h = homeArena(x); const n = def(x).n;
  if (!h) return `${n} isn’t a unit, so it can’t go into an arena`; if (h !== z) return `${n} is a ${h} unit, so it can only be in the ${h} arena (unless a card ability moves it)`; return ''; }
function allCards() { const out = []; for (const sid in GAME.seats) for (const [iid, x] of Object.entries(GAME.seats[sid].cards || {})) out.push({ iid, sid, x }); return out; }
function inst(iid) { if (iid && iid.includes('~')) return tokUp(iid); const sid = iid.split('-')[0]; return GAME.seats[sid]?.cards?.[iid]; }
// Token upgrades are counters on a unit. Where a card can choose an upgrade, each one gets its own handle: "<unit>~sh~0".
const TKU = { sh: 'shield', xp: 'exp', adv: 'adv', wk: 'weak' };
function tokUp(id) { const [h, k, n] = id.split('~'); const x = inst(h); return x && ['ground', 'space'].includes(x.z) && TKU[k] && +n < (x[k] || 0) ? { z: 'up', at: h, tku: k, k: x.k, ctrl: ctrlOf({ sid: h.split('-')[0], x }) } : undefined; }
function tokUps(h) { const x = inst(h), out = []; if (!x || !['ground', 'space'].includes(x.z)) return out; for (const k in TKU) for (let i = 0; i < (x[k] || 0); i++) { const iid = `${h}~${k}~${i}`; out.push({ iid, sid: h.split('-')[0], x: tokUp(iid) }); } return out; }
const upsOn = h => [...attachedTo(h), ...tokUps(h)];
const allUps = () => [...allCards().filter(o => o.x.z === 'up'), ...allCards().filter(o => o.x.z === 'ground' || o.x.z === 'space').flatMap(o => tokUps(o.iid))];
function dropTok(id, to) { const [h, k] = id.split('~'); const x = inst(h); if (!x || !(x[k] > 0)) return; const n = TOKEN_OTHER[TKU[k]].n; setCard(h, { [k]: x[k] - 1 }); if (to && inst(to)) { setCard(to, { [k]: (inst(to)[k] || 0) + 1 }); log(`${n} token moves from ${cname(h)} to ${cname(to)}`); } else log(`${n} token on ${cname(h)} is defeated`); sweepSoon(); }
// a leader deployed as a pilot upgrade: keep only its upgrade text and word it the way the upgrade readers expect
// ("It gains Grit and: “…”" → "Attached unit gains Grit." + "Attached unit gains: “…”"; "If it's a Fighter, it gains" → "If attached unit is a Fighter, it gains")
const LPTX = new Map();
function leaderPilotText(tx) {
  const lines = String(tx || '').replace(/\u00a0/g, ' ').replace(/[’]/g, "'").split('\n').map(l => l.trim()).filter(Boolean); const i = lines.findIndex(l => /^Attached unit is a leader unit/i.test(l));
  if (i < 0) return tx; const keep = [...lines.slice(0, i).filter(l => /^This upgrade\b/i.test(l)), ...lines.slice(i)]; const out = [];
  for (let l of keep) {
    l = l.replace(/^Attached unit is a leader unit\.\s*/i, () => { out.push('Attached unit is a leader unit.'); return ''; }); if (!l) continue;
    let m;
    if ((m = l.match(/^It gains ([A-Z][\w ,]*?) and:\s*(“[\s\S]*”|"[\s\S]*")\.?$/))) { out.push(`Attached unit gains ${m[1]}.`); out.push(`Attached unit gains: ${m[2]}`); continue; }
    if ((m = l.match(/^It gains:\s*([\s\S]*)$/))) { out.push(`Attached unit gains: ${m[1]}`); continue; }
    if ((m = l.match(/^If it's an? ([A-Za-z ]+?), it gains:\s*([\s\S]*)$/i))) { out.push(`If attached unit is a ${m[1]}, it gains: ${m[2]}`); continue; }
    l = l.replace(/^It gains ([A-Z][\w ]*?)\.\s*/, (_, k) => { out.push(`Attached unit gains ${k}.`); return ''; }); if (!l) continue;
    l = l.replace(/^If it's an? ([A-Za-z ]+?), it (?:also )?gets ([+\-–]\d+\/[+\-–]\d+)\.?/i, (_, t, g) => { out.push(`If attached unit is a ${t}, it gets ${g}.`); return ''; }); if (!l.trim()) continue;
    out.push(l);
  }
  return out.join('\n');
}
function attachedTo(iid) { return allCards().filter(o => o.x.z === 'up' && o.x.at === iid); }
// a leader unit: a leader card, or a unit with a leader deployed on it as a pilot upgrade ("Attached unit is a leader unit"), while that pilot stays attached
function ldrPilotOn(iid) { if (!iid || !GAME?.seats) return null; for (const s of Object.values(GAME.seats)) for (const [i, y] of Object.entries(s?.cards || {})) if (y.z === 'up' && y.at === iid && BY[y.c]?.t === 'Leader') return i; return null; }
function isLdrU(iid, x) { x = x || (iid ? inst(iid) : null); if (!x) return false; if (BY[x.c]?.t === 'Leader') return true; return ['ground', 'space'].includes(x.z) && (!!ldrPilotOn(iid) || attachedTo(iid).some(u => BY[u.x.c]?.t === 'Upgrade' && /Attached unit is a leader unit/i.test(BY[u.x.c].tx || ''))); }
function capturedBy(iid) { return allCards().filter(o => o.x.z === 'captured' && o.x.at === iid); }
function stats(iid) {
  const x = inst(iid), d = def(x); const pp = ['ground', 'space'].includes(x.z) ? pvPrinted(iid) : null; let p = (pp ? pp[0] : d.p || 0) + (x.xp || 0) + (x.mp || 0) + (x.bp || 0) + (x.adv || 0), h = (pp ? pp[1] : d.h || 0) + (x.xp || 0) + (x.mh || 0) + (x.bh || 0);
  const am = auraMods(iid); p += am.p; h += am.h;
  if (x.cb && x.cb.src && inst(x.cb.src)?.k === x.cb.sk && ['ground', 'space'].includes(inst(x.cb.src).z)) { p += x.cb.p || 0; h += x.cb.h || 0; am.src.push(`${cname(x.cb.src)} ${x.cb.p >= 0 ? '+' : ''}${x.cb.p}/${x.cb.h >= 0 ? '+' : ''}${x.cb.h}`); }
  for (const u of attachedTo(iid)) { p += u.x.mp || 0; h += u.x.mh || 0; const ud = def(u.x), ut = ud.tx || ''; if (!ut || ud.noab || d.noab) continue; let m;
    if ((m = ut.match(/Attached unit gets ([+\-–]\d+)\/([+\-–]\d+) for each ([^.]+?)\./i))) { const n = perCount(m[3], ctrlOf({ sid: iid.split('-')[0], x }), iid, u.iid); if (n) { p += sgn(m[1]) * n; h += sgn(m[2]) * n; am.src.push(`${ud.n} ${sgn(m[1]) * n >= 0 ? '+' : ''}${sgn(m[1]) * n}/${sgn(m[2]) * n >= 0 ? '+' : ''}${sgn(m[2]) * n}`); } }
    for (const mm of ut.matchAll(/If attached unit is an? ([A-Za-z ]+?), it gets ([+\-–]\d+)\/([+\-–]\d+)/gi)) if ((d.tr || []).some(t => t.toLowerCase() === mm[1].trim().toLowerCase())) { p += sgn(mm[2]); h += sgn(mm[3]); am.src.push(`${ud.n} ${mm[2]}/${mm[3]}`); } }
  if (['ground', 'space'].includes(x.z) && (x.d || 0) > 0 && hasKw(d, 'Grit')) { p += x.d; am.src.push(`Grit +${x.d}/+0`); }
  return { p: Math.max(0, p), h, rem: h - (x.d || 0), aura: am.src };
}
function ctrlOf(o) { return o.x.ctrl || o.sid; }
function ldrFlipped(sid, id) { return !!BY[id]?.b?.as && Object.values(GAME.seats[sid].cards || {}).some(x => x.c === id && x.flp); }
function seatAspects(sid) { const s = GAME.seats[sid]; return [...(s.leaders || []), s.base].flatMap(id => (ldrFlipped(sid, id) ? BY[id].b.as : BY[id]?.as) || []).concat(pvAspects(sid)); }
// comp rules 8.1.2: each aspect icon on a leader or base provides only 1 icon, so a card with 2 of the same icon needs 2 of them
function missFrom(pool0, as) { const pool = {}; for (const a of pool0) pool[a] = (pool[a] || 0) + 1; return (as || []).filter(a => pool[a] > 0 ? (pool[a]--, false) : true); }
function penalty(sid, c) { const p = penalty0(sid, c); return p && c && c.n && GAME?.meta?.phase ? Math.max(0, p - pvIgnore(sid, c)) : p; }
function penalty0(sid, c) { try { if (c && c.t === 'Unit' && /Ignore the aspect penalties on units you play that share a name with a friendly leader/i.test(BY[GAME.seats[sid]?.base]?.tx || '') && (GAME.seats[sid]?.leaders || []).some(id => BY[id]?.n === c.n)) return 0; } catch { } if (isFortify(c) && (GAME.seats[sid]?.leaders || []).some(id => /aspect penalties on upgrades with Fortify/i.test(BY[id]?.tx || ''))) return 0; return missFrom(seatAspects(sid), c.as).length * 2; }
function resList(sid) { const own = Object.entries(GAME.seats[sid].cards).filter(([, x]) => x.z === 'resource' && (!x.ctrl || x.ctrl === sid)); const lent = []; for (const s2 of Object.keys(GAME.seats)) if (s2 !== sid) for (const [i, x] of Object.entries(GAME.seats[s2].cards || {})) if (x.z === 'resource' && x.ctrl === sid) lent.push([i, x]); return [...own, ...lent].sort((a, b) => (a[1].k || 0) - (b[1].k || 0)).map(([i]) => i); }
function readyRes(sid) { return resList(sid).filter(i => !inst(i).ex); }
function resCount(sid) { const r = Object.values(GAME.seats[sid].cards).filter(x => x.z === 'resource'); return { all: r.length, ready: r.filter(x => !x.ex).length }; }
function zoneList(sid, z) { if (z === 'resource') return resList(sid); return Object.entries(GAME.seats[sid].cards).filter(([, x]) => x.z === z).sort((a, b) => (a[1].k || 0) - (b[1].k || 0)).map(([i]) => i); }

function sp(sid, patch) { CKW_C = new Map(); pvReset(); try { sp0(sid, patch); } finally { CKW_C = new Map(); pvReset(); } }
function sp0(sid, patch) { if (patch && patch.cards && Object.keys(patch.cards).some(k => k.split('-')[0] !== sid && GAME.seats[k.split('-')[0]])) { const mine = {}, other = {}; for (const [k, v] of Object.entries(patch.cards)) { const o = k.split('-')[0]; if (o !== sid && GAME.seats[o]) (other[o] ||= {})[k] = v; else mine[k] = v; } for (const [o, c] of Object.entries(other)) GAME.store.patch(P.seat(GAME.id, o), { cards: c }); patch = { ...patch, cards: mine }; } GAME.store.patch(P.seat(GAME.id, sid), patch); }
function mp(patch) { CKW_C = new Map(); pvReset(); GAME.store.patch(P.meta(GAME.id), patch); CKW_C = new Map(); pvReset(); }
function log(msg, chat) { const k = Date.now().toString(36) + rid(3); GAME.store.patch(P.log(GAME.id), { e: { [k]: [Date.now(), GAME.view, String(msg).slice(0, 400), chat ? 1 : 0] } }); }
function act(fn) { GAME.store.snap(); fn(); }
let K = 0; const nk = () => Date.now() * 10 + (K++ % 10);

function cname(iid) { const x = inst(iid); if (!x) return '?'; const d = def(x); return d.n + (d.s ? ', ' + d.s : ''); }
function setCard(iid, patch) { const sid = iid.split('-')[0]; if (patch && GAME?.meta) { const x0 = GAME.seats[sid]?.cards?.[iid]; if (x0) {
    if (patch.ex === false && x0.ex && ['ground', 'space'].includes(x0.z)) { const nw = x0.nrw && inst(x0.nrw.src) && ['ground', 'space'].includes(inst(x0.nrw.src).z) && inst(x0.nrw.src).k === x0.nrw.k; if (nw || (x0.nrr != null && x0.nrr === GAME.meta.round) || pvNoReady(iid)) { patch = { ...patch }; delete patch.ex; log(`${cname(iid)} can't ready`); } }
    if (['ground', 'space'].includes(x0.z) && ((patch.xp != null && patch.xp > (x0.xp || 0)) || (patch.sh != null && patch.sh > (x0.sh || 0)))) { try { phAdd('tu', GAME.meta.active || sid, { iid }); } catch { } }
    if (x0.z === 'base' && patch.d != null && patch.d < (x0.d || 0) && patch.z == null && pvNoHeal()) { patch = { ...patch }; delete patch.d; log(`${cname(iid)} can’t be healed`); if (!Object.keys(patch).length) return; }
    if (['ground', 'space'].includes(x0.z) && patch.d != null && patch.z == null && patch.d < (x0.d || 0) && patch.pvh === undefined) patch = { ...patch, hlk: phaseKey() };
    if (['ground', 'space'].includes(x0.z) && patch.ctrl !== undefined && patch.z == null && (patch.ctrl || sid) !== (x0.ctrl || sid) && pvNoSteal(iid, patch.ctrl || sid)) { patch = { ...patch }; delete patch.ctrl; log(`Opponents can’t take control of ${cname(iid)}`); if (!Object.keys(patch).length) return; }
    if (x0.z === 'base' && patch.d != null && patch.d < (x0.d || 0)) { try { phAdd('bh', sid, { n: (x0.d || 0) - patch.d }); } catch { } } } } if (patch && patch.ex === false && !RGR_IN) { const x9 = GAME?.seats?.[sid]?.cards?.[iid]; if (x9 && x9.ex && ['ground', 'space'].includes(x9.z)) evSoon({ t: 'ready', u: iid }); } if (patch && patch.ex === false && !RGR_IN) { const x0 = GAME.seats[sid]?.cards?.[iid]; if (x0 && x0.ex && ['ground', 'space'].includes(x0.z) && attachedTo(iid).some(u => /When attached unit readies:/i.test(def(u.x).tx || ''))) setTimeout(() => crimsonCheck(iid), 0); } if (patch && patch.d != null && GAME.meta.nobheal && GAME.meta.nobheal === phaseKey()) { const x = GAME.seats[sid]?.cards?.[iid]; if (x && x.z === 'base' && patch.d < (x.d || 0)) { patch = { ...patch, d: x.d }; if (!Object.keys(patch).some(k => k !== 'd')) { log(`${cname(iid)} can’t be healed this phase`); return; } } } let hw = 0; { const x1 = GAME?.seats?.[sid]?.cards?.[iid]; if (x1 && patch && patch.d != null && patch.z == null && ['ground', 'space', 'base'].includes(x1.z) && patch.d < (x1.d || 0)) hw = (x1.d || 0) - patch.d; } sp(sid, { cards: { [iid]: patch } }); if (hw && GAME?.meta?.phase) later(() => { try { if (allCards().some(o => /heal damage from your base|damage is healed from this unit/i.test(def(o.x).tx || ''))) healWatch(iid, hw); } catch { } }); }
function reset() { return { cb: null, adv: 0, d: 0, sh: 0, xp: 0, ex: false, ctrl: null, at: null, pil: false, bp: 0, bh: 0, wk: 0, gtx: null, arn: null, atx: null, akw: null, pkw: null, cl: null, clw: null, pvh: null, rmp: null, dob: null, hlk: null }; }
function clearBuffs() { for (const o of allCards()) if (o.x.bp || o.x.bh) setCard(o.iid, { bp: 0, bh: 0 }); sweepSoon(); }
function patchLog(m) { later(() => log(m)); }
function moveTo(iid, z, opts = {}) {
  if (iid.includes('~')) return dropTok(iid, z === 'up' ? opts.at : null);
  const sid = iid.split('-')[0], s = GAME.seats[sid], x = s.cards[iid]; if (!x) return;
  const from = x.z, d = def(x); if (['ground', 'space'].includes(from) && !['ground', 'space'].includes(z)) { try { mp({ lkp: { [iid]: stats(iid).p } }); } catch { } }
  if (from === 'up' && x.at && z !== 'up') { try { later(() => { const y = inst(iid); if (y && y.z !== 'up') setCard(iid, { lat: x.at }); }); } catch { } }
  if (from === 'up' && z === 'discard' && !opts.nosave && /If this upgrade would be defeated, you may instead move (?:him|her|it) to the ground arena as a unit and exhaust (?:him|her|it)/i.test(d.tx || '') && !d.noab) {
    const nm = cname(iid); patchLog(`${nm}: instead of being defeated, he moves to the ground arena as a unit and is exhausted`);
    sp(sid, { cards: { [iid]: { z: 'ground', at: null, pil: false, mp: 0, mh: 0, ex: true, d: 0, sh: 0, xp: 0, ent: phaseKey(), k: nk() } } });
    later(() => { if (!GAME || inst(iid)?.z !== 'ground') return; if (isBot(sid) && aiLevel()) return; fire([{ src: iid, n: nm, lab: 'instead of being defeated', body: 'You may instead move him to the ground arena as a unit and exhaust him. Keep him there?', fx: { k: 'lukeno', u: iid } }], sid); });
    sweepSoon(); return; }
  if (x.tok && !['ground', 'space'].includes(z)) { setCard(iid, { z: 'gone' }); detachAll(iid); log(`${d.n} token removed`); return; }
  if (['ground', 'space'].includes(z) && !opts.anyArena) { const h = homeArena(x); if (!h) { toast(`${d.n} isn’t a unit, so it can’t go into an arena`); return; } if (h !== z) z = h; }
  const leaving = ['ground', 'space', 'up'].includes(from) && !['ground', 'space', 'up'].includes(z);
  if (!['ground', 'space'].includes(from) && ['ground', 'space'].includes(z)) { later(() => { try { bolsterCheck(iid); } catch { } }); evSoon({ t: 'enter', u: iid, n: d.n }); }
  if (z === 'up' && opts.at && (from !== 'up' || x.at !== opts.at)) { const h2 = opts.at; evSoon({ t: 'attach', up: iid, host: h2, n: d.n }); }
  if (z === 'resource' && from !== 'resource') evSoon({ t: 'res', who: sid, u: iid, n: d.n });
  let patch = { z, k: nk() };
  if (['hand', 'discard', 'deck', 'resource', 'leader'].includes(z)) Object.assign(patch, reset(), { mp: x.c && BONUS[x.c] && BY[x.c]?.t === 'Upgrade' ? BONUS[x.c][0] : 0, mh: x.c && BONUS[x.c] && BY[x.c]?.t === 'Upgrade' ? BONUS[x.c][1] : 0 });
  if (z === 'resource') patch.ex = !!opts.ex;
  if (x.pil && z !== 'up') Object.assign(patch, { pil: false, mp: 0, mh: 0 });
  if (['ground', 'space'].includes(z) && !['ground', 'space'].includes(from)) patch.ent = phaseKey();
  if (['ground', 'space'].includes(z)) { patch.at = null; if (opts.ctrl !== undefined) patch.ctrl = opts.ctrl === sid ? null : opts.ctrl; if (opts.ex !== undefined) patch.ex = opts.ex; if (!['ground', 'space'].includes(from) && patch.ex && (entersReady(opts.ctrl || sid, d) || pvEntersReady(opts.ctrl || sid, iid))) { patch.ex = false; later(() => log(`${d.n} enters play ready`)); } patch.noab = null; }
  if (from === 'up' && x.at && (z !== 'up' || opts.at !== x.at)) { const h0 = x.at; later(() => traitorDetach(iid, h0)); }
  if (z === 'up' && opts.at) { const h1 = opts.at; later(() => { if (inst(iid)?.z === 'up' && inst(iid).at === h1) traitorAttach(iid, h1); }); }
  if (z === 'up' && opts.at && /^(?:Attach to a non-leader unit\.\s*Attached unit loses all abilities\.?$|Attached unit loses the Force trait and all abilities except for Grit)/i.test((d.tx || '').trim())) later(() => { const u = inst(iid); if (u && u.z === 'up' && inst(opts.at)) { setCard(opts.at, { noab: { via: iid, vk: u.k } }); log(`${cname(opts.at)} loses all abilities while ${d.n} is attached`); } });
  if (z === 'up') { patch.at = opts.at; if (x.rdp) { const q = x.rdp; patch.rdp = null; if (q.ph === phaseKey()) later(() => applyRiders(iid, q.r, q.sn, q.sid)); } }
  if (z === 'captured') { Object.assign(patch, reset(), { at: opts.at }); }
  if (opts.anyArena && ['ground', 'space'].includes(z)) patch.arn = z; else if (!['ground', 'space'].includes(z) && x.arn) patch.arn = null;
  let deck = s.deck || [];
  if (from === 'deck' || deck.includes(iid)) deck = deck.filter(i => i !== iid);
  if (z === 'deck') { if (opts.bottom) deck = [...deck, iid]; else deck = [iid, ...deck]; }
  sp(sid, { cards: { [iid]: patch }, deck });
  if (leaving || (from === 'ground' || from === 'space') && z === 'leader') detachAll(iid);
  if (['ground', 'space'].includes(from) && !['ground', 'space', 'up'].includes(z)) { try { for (const [id, q] of Object.entries(GAME.meta.delay || {})) if (q && q.act === 'ctlret' && q.lv === iid) { mp({ delay: { [id]: null } }); const y = inst(q.iid); if (y && y.k === q.k && ['ground', 'space', 'resource'].includes(y.z)) { setCard(q.iid, { ctrl: null }); later(() => log(`${q.n} left play, so ${cname(q.iid)}’s owner takes control of it again`)); } } } catch { } }
  if (['ground', 'space'].includes(from) && !['ground', 'space', 'up'].includes(z)) { try { phAdd('left', ctrlOf({ sid, x }), { iid, tok: x.tok ? 1 : 0, ldr: isLdrU(iid, x) ? 1 : 0, atk: GAME.meta.patk?.a === iid ? 1 : 0 }); } catch { } }
  if (['hand', 'deck'].includes(from) && z === 'discard') { try { phAdd('dc', sid, { iid, from }); mp({ lastdc: iid }); } catch { } evSoon({ t: 'disc', who: sid, from, u: iid, n: d.n }); if (d.t === 'Event' && /When this event is discarded from your hand or deck:/i.test(d.tx || '')) later(() => { const ab = abilitiesOf(d.tx).filter(a => a.labs.some(l => /^When this event is discarded from your hand or deck$/i.test(l))); if (ab.length && inst(iid)?.z === 'discard') fire(ab.map(a => ({ src: iid, n: d.n, lab: 'When this event is discarded', body: a.body })), sid); }); try { const tx0 = String(d.tx || ''); if (/If this (?:unit|upgrade) was discarded from your hand or deck this phase, play it from your discard pile/i.test(tx0)) later(() => { if (inst(iid)?.z === 'discard') { mp({ lplay: { ['l' + rid(5)]: { type: 'dp', A: sid, card: iid, free: false, disc: 0, k: phaseKey(), sn: d.n, src: iid } } }); log(`${d.n}: you may play it from your discard pile this phase (click it there)`); } }); if (from === 'hand' && /When this unit is discarded from your hand:/i.test(tx0)) later(() => fireFor(iid, 'When this unit is discarded from your hand', sid)); } catch { } }
  if (['ground', 'space'].includes(from) && !['ground', 'space', 'up'].includes(z)) { const who = ctrlOf({ sid, x }), info = { iid, who, n: d.n }; later(() => { for (const o of live()) if (o !== who) watch(l => l === 'when an enemy unit leaves play', o, info); }); }
  if (from === 'up' && z === 'discard' && !x.pil) { const who = ctrlOf({ sid, x }), info = { iid, who, n: d.n }; later(() => watch(l => l === 'when a friendly upgrade is defeated', who, info)); }
  if (['ground', 'space', 'up'].includes(z) && !['ground', 'space', 'up'].includes(from) && d.u && !x.tok) later(() => uniqueRule(iid));
  sweepSoon();
}
// Unique rule: a player can control only one copy of a ⟡ (unique) card with the same name and subtitle. The older copy is defeated.
function uniqueRule(iid) { const x = inst(iid); if (!x || !['ground', 'space', 'up'].includes(x.z)) return; const c = BY[x.c]; if (!c?.u) return; const who = ctrlOf({ sid: iid.split('-')[0], x });
  const dup = allCards().filter(o => o.iid !== iid && ['ground', 'space', 'up'].includes(o.x.z) && !o.x.tok && BY[o.x.c] && BY[o.x.c].n === c.n && (BY[o.x.c].s || '') === (c.s || '') && ctrlOf(o) === who);
  for (const o of dup) { log(`Unique rule: ${seatName(who)} can control only one ⟡ ${c.n}${c.s ? ', ' + c.s : ''}, so the older copy is defeated`); defeat(o.iid); } }
function detachAll(iid) {
  for (const u of attachedTo(iid)) { if (isLdrU(u.iid, u.x)) { setCard(u.iid, { z: 'leader', side: 'L', at: null, ex: true, pil: false, d: 0, sh: 0, xp: 0, mp: 0, mh: 0, ctrl: null, k: nk() }); log(`${BY[u.x.c].n} (leader pilot) is defeated and returns to the leader zone`); } else moveTo(u.iid, 'discard'); }
  for (const c of capturedBy(iid)) rescue(c.iid, 'its guard left play');
}
function defeat(iid) {
  const x = inst(iid), d = def(x); if (!x) return; if (x.tku) return dropTok(iid); if (pvInstead(iid, x)) return;
  if (['ground', 'space'].includes(x.z)) { try { GAME.meta.ldx = { iid, ex: !!x.ex, xp: x.xp || 0 }; } catch { } }
  const wasUnit = ['ground', 'space'].includes(x.z), who = ctrlOf({ sid: iid.split('-')[0], x }), wd = wasUnit ? timedAbilities(iid, 'When Defeated') : [], bo = wasUnit ? bountyOf(iid) : [];
  const info = wasUnit ? defeatInfo(iid, who) : null; if (wasUnit) { try { const ups = attachedTo(iid).map(o => o.iid); if (ups.length) mp({ lastUps: { [iid]: ups } }); } catch { } } if (wasUnit) { try { mp({ lkp: { [iid]: stats(iid).p } }); } catch { } }
  if (wasUnit) { try { const pk = phaseKey(), cur = GAME.meta.dph?.k === pk ? (GAME.meta.dph.l || []) : []; mp({ dph: { k: pk, l: [...cur, { iid, s: who, o: iid.split('-')[0], tr: d.tr || [], as: d.as || [], ldr: isLdrU(iid, x), tok: !!x.tok, by: GAME.meta.active || null }] } }); } catch { } }
  if (wasUnit) later(() => { if (!GAME) return; if (wd.length) fire(wd, who); if (bo.length) fireBounty(bo, bountyTaker(who)); watchDefeat(info); });
  if (BY[x.c]?.t === 'Leader') { detachAll(iid); setCard(iid, { z: 'leader', side: 'L', ex: true, d: 0, sh: 0, xp: 0, mp: 0, mh: 0, ctrl: null, k: nk() }); log(`${d.n} (leader) is defeated and flips back`); return; }
  log(`${d.n} is defeated`); moveTo(iid, 'discard');
}
// what a defeated unit looked like just before it left play, for "When an enemy unit is defeated" style watchers
function defeatInfo(iid, who) { const x = inst(iid), d = def(x); return { iid, who, n: d.n, tok: !!x.tok, up: pvUpN({ iid, x }) > 0, cost: d.c || 0, as: d.as || [], tr: (d.tr || []).map(t => t.toLowerCase()), wk: x.wk || 0, ldr: BY[x.c]?.t === 'Leader',
  costs: allCards().filter(o => ['ground', 'space'].includes(o.x.z)).map(o => ({ who: ctrlOf(o), c: def(o.x).c || 0 })) }; }
function defeatLabelOk(l, info, s) {
  if (l === 'when a unit with the highest cost among enemy units is defeated') return info.who !== s && info.cost >= Math.max(0, ...info.costs.filter(c => c.who !== s).map(c => c.c));
  const m = l.match(/^when (a|an|another) (.*?)\s*units?( with a weakness token on it)? is defeated$/); if (!m) return false;
  if (m[3] && !info.wk) return false;
  for (const w of m[2].replace(/\}/g, '} ').split(/\s+/).filter(Boolean)) { const neg = w.startsWith('non-'), b = neg ? w.slice(4) : w; let ok;
    if (b === 'enemy') ok = info.who !== s; else if (b === 'friendly') ok = info.who === s; else if (b === 'upgraded') ok = info.up; else if (b === 'token') ok = info.tok; else if (b === 'leader') ok = info.ldr;
    else if (/^\{\w+\}$/.test(b)) ok = info.as.includes(ASPI[b.slice(1, -1)]); else ok = info.tr.includes(b);
    if (neg ? ok : !ok) return false; }
  return true; }
function watchDefeat(info) { for (const s of live()) watch(l => defeatLabelOk(l, info, s), s, { ...info, cref: info.iid }); }
function damage(iid, n, src, ctx) {
  const x = inst(iid); if (!x) return 0; const d = def(x);
  if (n > 0 && ctx?.ability && x.z !== 'base' && immune(iid, 'dmg', ctx.by)) { log(`${d.n} can’t be damaged by enemy card abilities`); return 0; }
  if (n > 0 && ctx?.by && !ctx.unprev && pvUnprev(ctx.by, src)) ctx = { ...ctx, unprev: true };
  if (n > 0) { n = pvDamage(iid, n, src, ctx); if (!n) return 0; }
  if (n > 0 && !ctx?.unprev && x.prevn && String(x.prevn).split('|')[0] === phaseKey()) { const k = +String(x.prevn).split('|')[1] || 0; setCard(iid, { prevn: null }); const p = Math.min(k, n); n -= p; log(`${d.n}: ${p} damage prevented`); if (!n) return 0; }
  if (n > 0 && !ctx?.unprev && x.prev1 === phaseKey()) { n -= 1; log(`${d.n}: 1 damage prevented`); if (!n) return 0; }
  if (n > 0 && !ctx?.unprev) { const pv = preventDamage(iid, n, ctx); if (pv.n < n) { log(`${pv.notes.join(', ')}: ${n - pv.n} damage to ${d.n} prevented`); n = pv.n; } if (!n) return 0; }
  if (x.z === 'base' && n > 0 && GAME.meta.sgate?.[iid] === phaseKey()) { mp({ sgate: { ...GAME.meta.sgate, [iid]: null } }); log(`Close the Shield Gate: ${n} damage to ${seatName(iid.split('-')[0])}’s base prevented`); return 0; }
  if (x.z === 'base' && n > 0 && ctx?.by) { try { mp({ bhit: { [iid.split('-')[0] + '_' + ctx.by]: phaseKey() } }); } catch { } }
  if (x.z === 'base') { try { const pa = GAME.meta.patk || GAME.meta.lastpa; const dl = ctx?.combat ? pa?.a : ctx?.srcIid; if (n > 0 && dl && inst(dl)) setCard(dl, { bdk: phaseKey() }); } catch { } try { const by = ctx?.by || GAME.meta.active; if (by && by !== iid.split('-')[0]) phAdd('bd', by, { n, o: iid.split('-')[0] }); } catch { } const nd = Math.max(0, (x.d || 0) + n); setCard(iid, { d: nd }); checkElim(iid.split('-')[0], nd); if (n > 0) evSoon(evDmg(iid, n, ctx)); return n; }
  if (n > 0 && x.sh > 0 && !ctx?.unprev) { setCard(iid, { sh: x.sh - 1 }); log(`${d.n}’s Shield absorbs ${n}${src ? ' from ' + src : ''}`); return 0; }
  setCard(iid, { d: Math.max(0, (x.d || 0) + n), ...(n > 0 ? { dmgk: phaseKey() } : {}) }); if (n > 0) pvAfterDmg(iid, n, ctx); if (n > 0 && GAME?.meta?.phase) { const ev = evDmg(iid, n, ctx); later(() => { try { dmgWatch(iid, n, ctx); } catch { } try { evWatch(ev); } catch { } }); } return n;
}
function baseOf(sid) { return zoneList(sid, 'base')[0]; }
function evDmg(iid, n, ctx) { const pa = GAME.meta.patk || (ctx?.combat ? GAME.meta.lastpa : null); let dealer = ctx?.srcIid || null; if (ctx?.combat && pa) dealer = iid === pa.t ? pa.a : pa.t; const by = ctx?.by || (dealer && inst(dealer) ? zCtl(dealer) : null) || GAME.meta.active || null; return { t: 'dmg', u: iid, n, combat: !!ctx?.combat, by, dealer, who: by }; }
function checkElim(sid, dmg) {
  const s = GAME.seats[sid], b = BY[s.base]; if (!b || s.elim) return;
  if (dmg >= b.h) { for (const o of allCards()) if (ctrlOf(o) === sid && ['ground', 'space'].includes(o.x.z)) for (const c of capturedBy(o.iid)) if (c.iid.split('-')[0] !== sid) rescue(c.iid, 'its guard’s player was eliminated');
    sp(sid, { elim: true }); mp({ elimPending: true, elimBy: { ...(GAME.meta.elimBy || {}), [sid]: GAME.meta.active || null } }); if (GAME.meta.active === sid && GAME.meta.phase === 'action') { const nx = nextActive(sid); if (nx) mp({ active: nx }); else setTimeout(endPhase, 0); } log(`💥 ${seatName(sid)} is eliminated! The game ends at the end of this phase.`); toast(`${seatName(sid)} is eliminated. The game ends at the end of this phase. Whoever eliminated them heals 5.`, 7000); }
}
function draw(sid, n = 1) {
  const s = GAME.seats[sid]; const deck = [...(s.deck || [])]; const got = deck.splice(0, n); if (!got.length) { toast('Deck is empty'); return []; }
  const cards = {}; for (const i of got) cards[i] = { z: 'hand', k: nk() }; sp(sid, { cards, deck }); evSoon({ t: 'draw', who: sid, n: got.length, n0: seatName(sid) });
  if (GAME.meta.phase === 'action') { const r = GAME.meta.round; sp(sid, { drp: r, drn: (s.drp === r ? s.drn || 0 : 0) + got.length }); const dl = []; for (const i of got) { const x = inst(i); const tx = x ? String(def(x).tx || '') : ''; const mm = tx.match(/When you draw this card during the action phase:\s*([^\n]+)/i); if (mm) dl.push({ src: i, n: cname(i), lab: 'When you draw this card', body: mm[1].trim() }); } if (dl.length) later(() => fire(dl.filter(t => inst(t.src)?.z === 'hand'), sid)); } return got;
}
function seatDocFromDeck(sid, d) {
  const cards = {}; let n = 0; const mk = (c, z, extra = {}) => { const iid = `${sid}-${(n++).toString(36)}`; cards[iid] = { c, z, k: n, ...extra }; return iid; };
  for (const l of d.leaders) mk(l, 'leader', { side: 'L' });
  mk(d.base, 'base', { d: 0 });
  const deck = d.cards.map(c => mk(c, 'deck', BONUS[c] ? { mp: BONUS[c][0], mh: BONUS[c][1] } : {}));
  return { deckName: d.name, leaders: d.leaders, base: d.base, cards, deck, setup: 0, passed: false, elim: false, regroup: false, force: false, credits: 0, mull: false, tok: 0 };
}
function dealOpening(sid) {
  const s = GAME.seats[sid]; const deck = shuffle([...(s.deck || [])]); const hand = deck.splice(0, pvHand(sid));
  const cards = {}; for (const i of hand) cards[i] = { z: 'hand', k: nk() };
  sp(sid, { deck, cards, setup: 1 });
}
function mulligan(sid) {
  if (pvNoMull(sid)) { if (!isBot(sid)) toast('Your base says you can’t take a mulligan'); return; }
  if (GAME.seats[sid]?.mull) { toast('You can only mulligan once'); return; }
  if (GAME.meta.phase === 'setup' && resCount(sid).all > 0) { toast('You can’t mulligan after resourcing. Mulligan first, then resource from the new hand.'); return; }
  const s = GAME.seats[sid]; const hand = zoneList(sid, 'hand'); const deck = shuffle([...(s.deck || []), ...hand]); const nh = deck.splice(0, pvHand(sid));
  const cards = {}; for (const i of hand) cards[i] = { z: 'deck' }; for (const i of nh) cards[i] = { z: 'hand', k: nk() };
  sp(sid, { deck, cards, mull: true }); log(`${seatName(sid)} mulligans`);
}
// the normal resource step: 2 cards once at setup (after any mulligan), then 1 card in each regroup phase after drawing 2.
// Manual moves into resources from the table tools follow the same rule; a card ability being resolved (pending trigger, pick or click mode) is not limited.
function resBlock(sid, from) {
  const m = GAME.meta, st = GAME.seats[sid]; if (!m || m.status !== 'playing' || !st) return null;
  if (UI.mode || m.cpick || pendingTrigs().length) return null;
  if (m.phase === 'setup') return st.setup === 1 && resCount(sid).all < 2 && from === 'hand' ? 'Use the Setup panel: click up to 2 cards in your hand, then press Resource.' : 'At setup you resource 2 cards once (after any mulligan), and no more until the regroup phase.';
  if (from !== 'hand') return null;
  if (m.phase === 'regroup') return st.rgDraw !== m.round ? 'Draw 2 first, then you may resource 1 card.' : st.rgRes === m.round ? 'You already resourced a card this regroup phase.' : null;
  if (m.phase === 'action') return 'You can only resource cards from your hand at setup (2) and once in each regroup phase (1). Card abilities that resource cards still work.';
  return null;
}
function drawBlock(sid) { const m = GAME.meta, st = GAME.seats[sid]; if (m?.status !== 'playing' || UI.mode || pendingTrigs().length) return null; if (m.phase === 'setup') return 'No drawing at setup: you draw 6, may mulligan once, then resource 2. You draw 2 in the regroup phase.'; if (m.phase === 'regroup' && st && st.rgDraw !== m.round) return 'Use Draw 2 on the Regroup panel.'; return null; }
function resNote(sid, from) { const m = GAME.meta, st = GAME.seats[sid]; if (from === 'hand' && m?.phase === 'regroup' && st && !UI.mode && !pendingTrigs().length) sp(sid, { rgRes: m.round }); }
function order() { return GAME.meta.order || []; }
function live() { return order().filter(s => !GAME.seats[s]?.elim); }
function nextActive(from) { const o = order(), i = o.indexOf(from); for (let k = 1; k <= o.length; k++) { const s = o[(i + k) % o.length]; const st = GAME.seats[s]; if (st && !st.elim && !st.passed) return s; } return null; }
function countersLeft() { const c = GAME.meta.cnt || {}; return ['initiative', 'blast', 'plan'].filter(k => !c[k]); }
function endTurn(sid) {
  if (GAME.meta.phase === 'action' && GAME.meta.active && GAME.meta.active !== sid) return;
  try { mp({ actn: (GAME.meta.actn || 0) + 1 }); if (GAME.meta.phase === 'action') { const pk = phaseKey(), a0 = GAME.meta.acts?.k === pk ? GAME.meta.acts.s || {} : {}; mp({ acts: { k: pk, s: { ...a0, [sid]: (a0[sid] || 0) + 1 } } }); } } catch { }
  try { clearAllSupport(); } catch { } if (GAME.meta.amba) mp({ amba: null });
  try { const dz = {}; for (const [id, w] of Object.entries(GAME.meta.disc || {})) if (w && (w.until === 'turn' || w.k !== phaseKey())) dz[id] = null; if (Object.keys(dz).length) mp({ disc: dz }); } catch { }
  if (GAME.meta.xact === sid && GAME.meta.phase === 'action') { mp({ xact: null, acted: null }); log(`${seatName(sid)} takes an extra action`); return; }
  const nx = nextActive(sid); if (GAME.meta.acted) mp({ acted: null }); if (!nx) return endPhase();
  mp({ active: nx, plotw: null, fromres: null, acted: null }); log(`${seatName(sid)} ends their action. ${seatName(nx)} is up.`);
  try { forcedStart(nx); } catch { }
}
function forcedEnd(me, n) { setTimeout(() => { if (!GAME || GAME.meta.active !== me) return; if (pendingTrigs().length || GAME.meta.cpick || GAME.meta.patk) { if (n < 60) forcedEnd(me, n + 1); return; } log('The forced attack was this player’s action'); endTurn(me); }, 400); }
function forcedStart(nx) { const f = GAME.meta.forced; if (!f || f.sid !== nx) return; mp({ forced: null }); if (f.k !== phaseKey() || !inPlayU(f.u) || inst(f.u).ex || zCtl(f.u) !== nx) return; CREF = f.u; const fx = readFx(`Attack with that unit.`) || { k: 'attackwith', ref: true }; const noBase = allCards().some(o => inPlayU(o.iid) && zCtl(o.iid) !== nx && o.x.z === inst(f.u).z); if (!attackWithTargets({ ...fx, ref: true, refT: f.u }, nx, f.u).length) { log(`${f.n}: ${cname(f.u)} can't attack, so ${seatName(nx)} acts normally`); return; }
  mp({ nextAtk: { a: f.u, mod: {}, forceEnd: true, an: f.n } }); fire([{ src: f.u, n: f.n, lab: 'Forced attack', body: `${cname(f.u)} must attack${noBase ? ' a unit' : ''} now. This is your action.`, cref: f.u, fx: { ...fx, ref: true, refT: f.u, may: false, noBase, txt: `Attack with ${cname(f.u)}` } }], nx); }
function takeCounter(sid, k) {
  const c = GAME.meta.cnt || {}; if (c[k]) return;
  const patch = { cnt: { [k]: sid } }; if (k === 'initiative') patch.init = sid; mp(patch); if (k === 'initiative') evSoon({ t: 'init', who: sid }); if (k === 'initiative') { const pm = GAME.meta.premon; later(sweepSoon); if (pm && pm.s === sid && pm.k === phaseKey()) { mp({ premon: null }); for (const o of allCards()) if (['ground', 'space'].includes(o.x.z) && !o.x.ex) setCard(o.iid, { ex: true }); announce(`${pm.sn}: ${seatName(sid)} takes the initiative, so all units are exhausted`); } } sp(sid, { passed: true }); GAME.seats[sid].passed = true;
  if (k === 'blast') { for (const o of live()) if (o !== sid) { const b = baseOf(o); if (b) damage(b, 1); } log(`${seatName(sid)} takes Blast: 1 damage to each opponent’s base`); }
  else if (k === 'plan') { const got = draw(sid, 1); log(`${seatName(sid)} takes Plan: draws 1, then puts 1 on the bottom`); planModal(sid, got[0]); }
  else log(`${seatName(sid)} takes the Initiative`);
  const nx = nextActive(sid); mp({ acted: null }); if (!nx) endPhase(); else mp({ active: nx });
}
function passFinal(sid) { sp(sid, { passed: true }); GAME.seats[sid].passed = true; log(`${seatName(sid)} passes`); const nx = nextActive(sid); if (!nx) endPhase(); else mp({ active: nx }); }
function endPhase() {
  if (GAME.meta.elimPending) return gameOver();
  runEop(); mp({ phase: 'regroup', cnt: { initiative: null, blast: null, plan: null }, active: null }); for (const s of order()) sp(s, { regroup: false });
  log(`— Regroup phase, round ${GAME.meta.round} —`); clearBuffs(); runDelays(); watch(l => l === 'when the regroup phase starts');
}
function startRound() {
  if (GAME.meta.elimPending) return gameOver();
  const r = (GAME.meta.round || 0) + 1; let a = GAME.meta.init; if (!a || GAME.seats[a]?.elim) a = live()[0];
  runEop(); mp({ phase: 'action', round: r, active: a, acted: null, cnt: { initiative: null, blast: null, plan: null } });
  for (const s of order()) sp(s, { passed: false, regroup: false }); log(`— Round ${r}, action phase. ${seatName(a)} has the initiative —`); clearBuffs(); runActDelays(); runEyeAld(r); watch(l => l === 'when the action phase starts'); if (r === 1) watch(l => l === 'when the first action phase starts');
}
function gameOver() {
  const res = order().map(s => { const b = inst(baseOf(s)); const hp = (BY[GAME.seats[s].base]?.h || 0) - (b?.d || 0); return { s, hp, elim: !!GAME.seats[s].elim }; }).sort((a, b) => b.hp - a.hp);
  const best = Math.max(...res.filter(r => !r.elim).map(r => r.hp)); mp({ status: 'over', phase: 'over', result: { rows: res, best } });
  log(`🏁 Game over. Winner: ${res.filter(r => !r.elim && r.hp === best).map(r => seatName(r.s)).join(' and ')} with ${best} base HP.`);
}
function regroupDraw(sid) { const n = pvRegDraw(sid); draw(sid, n); sp(sid, { rgDraw: GAME.meta.round }); log(`${seatName(sid)} draws ${n}`); }
let RGR_IN = 0;
function crimsonAsk(up, uid, n) { const sid = ctrlOf({ sid: uid.split('-')[0], x: inst(uid) }); fire([{ src: up, n: cname(up), lab: `${seatName(sid)} decides`, body: `${cname(uid)} readied. Pay ${n} or it is exhausted again.`, fx: { k: 'ask2', type: 'unless', A: up.split('-')[0], o: sid, u: uid, act: 'exh', alt: 'pay', pay: n, yl: `Pay ${n}`, nl: 'Let it be exhausted' } }], sid); }
function crimsonCheck(uid) { const u = inst(uid); if (!u || !['ground', 'space'].includes(u.z) || u.ex) return; const sid = ctrlOf({ sid: uid.split('-')[0], x: u });
  for (const up of attachedTo(uid)) { const m = String(def(up.x).tx || '').match(/When attached unit readies: Exhaust it unless its controller pays\s*\{cost_(\d+)\}/i); if (m) fire([{ src: up.iid, n: cname(up.iid), lab: `${seatName(sid)} decides`, body: `${cname(uid)} readied. Pay ${m[1]} or it is exhausted again.`, fx: { k: 'ask2', type: 'unless', A: up.iid.split('-')[0], o: sid, u: uid, act: 'exh', alt: 'pay', pay: +m[1], yl: `Pay ${m[1]}`, nl: 'Let it be exhausted' } }], sid); } }
function regroupReady(sid) { const wasEx = ctlUnits(sid).filter(u => u.x.ex).map(u => u.iid); RGR_IN++; try { regroupReady0(sid, wasEx); } finally { RGR_IN--; } try { for (const u of wasEx) if (inst(u) && !inst(u).ex) evSoon({ t: 'ready', u }); evSoon({ t: 'rgready', who: sid }); } catch { } }
function regroupReady0(sid, wasEx) {
  const hold = new Set(), lim = []; if (opps(sid).some(o => pvHas(o, /^Each opponent can't ready more than 1 ground unit and 1 space unit during the regroup phase$/))) for (const z of ['ground', 'space']) { const l = ctlUnits(sid).filter(u => u.x.z === z && u.x.ex && !cantReady(u.x, true)).map(u => u.iid); if (l.length > 1) { l.forEach(i => hold.add(i)); lim.push([z, l]); } }
  const cards = {}; for (const [i, x] of Object.entries(GAME.seats[sid].cards)) if (x.ex && !hold.has(i) && !((!x.ctrl || x.ctrl === sid) && cantReady(x, true))) cards[i] = { ex: false };
  for (const o of allCards()) if (o.x.ctrl === sid && o.x.ex && !hold.has(o.iid) && !cantReady(o.x, true)) setCard(o.iid, { ex: false });
  for (const o of ctlUnits(sid)) { const w = o.x.ex && cantReady(o.x, true); if (w) log(`${cname(o.iid)} ${w === 'nord' ? "doesn't ready this regroup phase" : "can't ready"}`); }
  sp(sid, { cards, regroup: true }); log(`${seatName(sid)} readies everything`);
  for (const uid of wasEx) if (!hold.has(uid)) crimsonCheck(uid);
  for (const [z, l] of lim) pvPick(sid, 'dooku', l, { min: 0, max: 1, sn: 'Count Dooku', src: null, pv: { z }, title: `Count Dooku: you can ready only 1 ${z} unit this regroup phase` });
  if (0) for (const u of ctlUnits(sid)) for (const up of attachedTo(u.iid)) { const m = String(def(up.x).tx || '').match(/When attached unit readies: Exhaust it unless its controller pays\s*\{cost_(\d+)\}/i); if (m && !inst(u.iid).ex) fire([{ src: up.iid, n: cname(up.iid), lab: `${seatName(sid)} decides`, body: `${cname(u.iid)} readied. Pay ${m[1]} or it is exhausted.`, fx: { k: 'ask2', type: 'unless', A: up.iid.split('-')[0], o: sid, u: u.iid, act: 'exh', alt: 'pay', pay: +m[1], yl: `Pay ${m[1]}`, nl: 'Let it be exhausted' } }], sid); }
  for (const u of ctlUnits(sid)) { const m = String(def(u.x).tx || '').match(/When you ready cards during the regroup phase: Either pay\s*\{cost_(\d+)\}\s*or return this unit to (?:her|his|its) owner['’]s hand\.?/i); if (m) fire([{ src: u.iid, n: cname(u.iid), lab: 'regroup', body: m[0].replace(/\{cost_(\d+)\}/, ' $1 '), fx: { k: 'payorret', n: +m[1], u: u.iid, srcCtl: sid } }], sid); }
}
function playCard(iid, pay, shown) {
  try { const d0 = def(inst(iid)); if (d0) useExploitGrant(iid.split('-')[0], d0); } catch { }
  const sid = iid.split('-')[0], x = inst(iid), d = def(x), x0z = x?.z; { const nb = namedBlock(sid, d, iid); if (nb && x0z === 'hand' || nb && !/from your hand/.test(nb)) { toast(nb); log(nb); return; } }
  const xt0 = d.t === 'Upgrade' ? onExtras(sid, iid) : null;
  try { if (x0z === 'hand') useDiscWins(sid, iid, d); const pk = phaseKey(), pl = GAME.meta.plays?.k === pk ? GAME.meta.plays.s || {} : {}; mp({ plays: { k: pk, s: { ...pl, [sid]: (pl[sid] || 0) + 1 } } }); } catch { } const rr = readyPay(sid).slice(0, pay); PAY_LAST = { iid, n: shown ?? pay };
  if (pay > 0) { const cards = {}; for (const r of rr) cards[r] = { ex: true }; sp(sid, { cards }); }
  const paid = (shown ?? pay) ? ` paying ${shown ?? pay}` : '';
  if (d.t === 'Unit') { const ar = (d.ar || ['Ground'])[0].toLowerCase(); const pfh = x0z === 'hand' && !x.pfd; moveTo(iid, ar, { ex: true }); setCard(iid, { pfh, pfd: null, pr: GAME.meta.round }); const d2 = def(inst(iid)); if (hasKw(d2, 'Shielded')) setCard(iid, { sh: 1 }); log(`${seatName(sid)} plays ${cname(iid)}${paid}`); const wait = pvPlayed(iid, sid); if (!wait) fireFor(iid, 'When Played', sid); if (wait) { /* Clone: the copied abilities follow once a unit is chosen */ } else if (hasKw(d, 'Ambush') || hasKw(d2, 'Ambush') || (x0z === 'hand' && /If you play this unit from your hand, it gains Ambush/i.test(d.tx || ''))) fire([{ src: iid, n: d.n, lab: 'Ambush', body: 'You may ready this unit and attack an enemy unit with it.' }], sid); if (hasKw(d, 'Support')) fire([{ src: iid, n: d.n, lab: 'Support', body: SUPPORT_BODY }], sid); playWatch(sid, 'unit', iid); }
  else if (d.t === 'Event') { moveTo(iid, 'discard'); log(`${seatName(sid)} plays event ${cname(iid)}${paid}`); if (!evNoAb(sid, iid)) fire([{ src: iid, n: d.n, lab: 'Event', body: evBody(d.tx) }], sid); playWatch(sid, 'event', iid); }
  else if (d.t === 'Upgrade') { const only = UI.attachOnly ? attachOnlyList(UI.attachOnly, sid) : null; UI.attachOnly = null; UI.mode = { kind: 'attach', iid, paid, xt: xt0, ...(isFortify(d) ? { only: [baseOf(sid)], fort: true } : only ? { only } : {}) }; toast(only ? 'Pick a glowing unit to attach it to' : 'Pick a unit (or a base for Fortify) to attach it to'); }
  if (rr.length < pay) toast(`Only ${rr.length} ready resources, so ${pay - rr.length} weren’t paid`);
}
// ---- playing cards from your resources: Smuggle, Plot, and abilities like The Armorer, Osha, Lando, When Has Become Now ----
function smuggleInfo(d) { const m = (d.tx || '').match(/Smuggle \[(?:\{cost_(\d+)\})?((?:\{\w+\})*)(?:,\s*([^\]]+))?\]/); if (!m) return null; return { c: +(m[1] || 0), as: [...(m[2] || '').matchAll(/\{(\w+)\}/g)].map(x => ASPI[x[1]]).filter(Boolean), extra: (m[3] || '').trim() }; }
const hasPlot = d => /(^|\n)Plot\b/.test(d.tx || '');
// ways this resource card can be played right now, each with its cost
function resPlays(iid) {
  const x = inst(iid); if (!x || x.z !== 'resource') return []; const sid = iid.split('-')[0]; if (ctrlOf({ sid, x }) !== sid) return []; const d = def(x); const out = [];
  const myTurn = GAME.meta.phase === 'action' && GAME.meta.active === sid && !pendingTrigs().length;
  const sm = smuggleInfo(d) || (pvHas(sid, /^Each friendly resource gains Smuggle$/) ? { c: (d.c || 0) + 2, as: d.as || [], extra: '' } : null), smc = q => pvHalf(sid, Math.max(0, sm.c + penalty(sid, { ...d, as: sm.as, pas: d.as }) + pvTax(sid, d) - pvDisc(sid, d) - q)); if (sm && myTurn) out.push({ mode: 'smuggle', label: 'Smuggle', cost: smc(0), extra: sm.extra });
  const pw = GAME.meta.plotw; if (hasPlot(d) && pw && pw.sid === sid && pw.round === GAME.meta.round && (pw.ids || []).includes(iid)) { PLOT_PLAY = true; let pc; try { pc = costOf(sid, d); } finally { PLOT_PLAY = false; } out.push({ mode: 'plot', label: 'Plot', cost: pc }); }
  const fw = GAME.meta.fromres; if (fw && fw.sid === sid && fw.round === GAME.meta.round && fw.phase === GAME.meta.phase) { const ok = fw.kind === 'upgrade' ? d.t === 'Upgrade' : fw.kind === 'unit' ? d.t === 'Unit' : fw.kind === 'plot' ? hasPlot(d) : fw.kind === 'smuggle' ? !!sm : true;
    const aOk = !fw.aspect || (d.as || []).includes(fw.aspect);
    if (ok && aOk) { const dp = { ...d, pas: d.as, as: (d.as || []).filter(a => a !== fw.ignore) }, base = (d.c || 0) + penalty(sid, dp) + pvTax(sid, d) - pvDisc(sid, d) - pvBestOn(sid, dp); out.push({ mode: fw.kind === 'smuggle' ? 'smuggle' : 'ability', label: fw.n, cost: fw.kind === 'smuggle' ? smc(fw.disc || 0) : pvHalf(sid, Math.max(0, base - (fw.disc || 0))), extra: fw.kind === 'smuggle' ? sm.extra : '', on: fw.on }); } }
  return out;
}
function playFromRes(iid, mode) { if (mode === 'plot') { PLOT_PLAY = true; setTimeout(() => { PLOT_PLAY = false; }, 0); try { return playFromRes0(iid, mode); } finally { setTimeout(() => { PLOT_PLAY = false; }, 0); } } return playFromRes0(iid, mode); }
function playFromRes0(iid, mode) {
  const sid = iid.split('-')[0], x = inst(iid), d = def(x); const opt = resPlays(iid).find(o => o.mode === mode) || resPlays(iid)[0]; if (!opt) { toast('This card can’t be played from your resources right now'); return; }
  const selfReady = !x.ex; const pay = Math.max(0, opt.cost - (selfReady && opt.cost > 0 ? 1 : 0));
  if (readyPay(sid).filter(r => r !== iid).length < pay) { toast(`You need ${opt.cost} ready resources (including this card)`); return; }
  // replace it with the top card of the deck, which enters play exhausted (comp rules 7.5.14G / 7.5.19C)
  const top = (GAME.seats[sid].deck || [])[0];
  moveTo(iid, 'hand');
  if (top) { moveTo(top, 'resource', { ex: true }); log(`${seatName(sid)} resources the top card of their deck to replace it`); }
  if (opt.mode === 'ability') { const fw = GAME.meta.fromres; mp({ fromres: null }); if (fw?.on) UI.attachOnly = fw.on; if (fw?.resTop) later(() => { const tp = (GAME.seats[fw.sid].deck || [])[0]; if (tp) { moveTo(tp, 'resource', { ex: true }); log(`${fw.n}: ${seatName(fw.sid)} resources the top card of their deck`); } }); }
  if (opt.mode === 'plot') { const pw = GAME.meta.plotw; mp({ plotw: { ...pw, ids: (pw.ids || []).filter(i => i !== iid) } }); }
  log(`${seatName(sid)} plays ${cname(iid)} from their resources (${opt.label}${opt.extra ? `, also: ${opt.extra}` : ''})`);
  if (opt.extra) fire([{ src: iid, n: cname(iid), lab: 'Smuggle cost', body: opt.extra.charAt(0).toUpperCase() + opt.extra.slice(1).replace(/\.?$/, '.') }], sid);
  playCard(iid, pay, opt.cost);
  if (opt.mode === 'smuggle') { fireFor(iid, 'When played using Smuggle', sid); watch(l => l === 'when you play a card using smuggle', sid); }
  watch(l => l === 'when you play a card from your resources', sid);
}
function openPlot(sid) { const ids = zoneList(sid, 'resource').filter(i => hasPlot(def(inst(i)))); mp({ plotw: { sid, round: GAME.meta.round, ids } }); if (ids.length && !isBot(sid)) announce(`Plot: ${seatName(sid)} may play ${ids.map(i => cname(i)).join(', ')} from their resources. Open your resources and use “▶ Play with Plot”.`, ids); }
function attachOnlyList(on, sid) { const us = unitsOf(sid); if (on === 'entered') return us.filter(o => o.x.pr === GAME.meta.round || o.x.ent === phaseKey()).map(o => o.iid); return us.map(o => o.iid); }
function playWatch(sid, kind, iid) { try { const nr = GAME.meta.nextrdy?.[sid]; if (iid && inst(iid)) { const q = GAME.meta.nxc?.[sid]; if (q && q.nm === def(inst(iid)).n) mp({ nxc: { [sid]: null } }); } if (kind === 'unit' && iid && nr && nr.k === phaseKey() && stats(iid).p <= nr.maxp && (!nr.tr || hasTraitW(def(inst(iid)), nr.tr))) { mp({ nextrdy: { [sid]: null } }); later(() => { if (inst(iid)) setCard(iid, { ex: false }); }); log(`${cname(iid)} enters play ready (${nr.sn})`); } } catch { } try { const nk2 = GAME.meta.nextkw?.[sid]; if (kind === 'unit' && iid && nk2 && nk2.k === phaseKey()) { setCard(iid, { pkw: `${phaseKey()}|${nk2.kws}` }); mp({ nextkw: { [sid]: null } }); log(`${cname(iid)} gains ${nk2.kws} for this phase (${nk2.n})`); } } catch { } try { const d = iid && inst(iid) ? def(inst(iid)) : {}; phAdd('pl', sid, { iid: iid || null, t: d.t || kind, tr: d.tr || [], as: d.as || [], u: d.u ? 1 : 0 }); } catch { } playWatch0(sid, kind, iid); }
function playWatch0(sid, kind, iid) { if (iid && inst(iid)) evSoon({ t: 'play', who: sid, u: iid, kind, n: cname(iid) }); watch((l, s) => l === `when you play a${kind === 'event' || kind === 'upgrade' ? 'n' : ''} ${kind}` || l === 'when you play a card' || (kind === 'unit' && l === 'when you play another unit') || l === `when you play or create a ${kind}`, sid, iid && inst(iid) ? { n: cname(iid), who: sid, cref: iid } : undefined); if (iid && inst(iid)) { const pd = PAY_LAST && PAY_LAST.iid === iid ? PAY_LAST.n : null, cs = def(inst(iid)).c || 0; let np = 0; try { const pl = GAME.meta.plays; np = pl?.k === phaseKey() ? (pl.s || {})[sid] || 0 : 0; } catch { } for (const o of live()) if (o !== sid) watch(l => l === 'when an opponent plays a card' || (kind === 'event' && l === 'when an opponent plays an event') || (np === 2 && l === 'when an opponent plays their second card each phase'), o, { n: cname(iid), who: sid, cref: iid, paid: pd, cost: cs }); } }
function deployLeader(iid) {
  const x = inst(iid), c = BY[x.c], sid = iid.split('-')[0]; const ar = String((c.b?.ar?.length ? c.b.ar : c.ar?.length ? c.ar : ['Ground'])[0]).toLowerCase();
  setCard(iid, { side: 'U', z: ar, ex: false, epic: true, k: nk(), ent: phaseKey() }); log(`${seatName(sid)} deploys ${c.n}`); evSoon({ t: 'deploy', who: sid, u: iid, n: c.n }); fireFor(iid, 'When Deployed', sid); watch(l => l === 'when you deploy a leader', sid); openPlot(sid);
}
const iidSeat = i => String(i).split('-')[0];
const isFortify = d => /(^|\n)Fortify\b/.test(d?.tx || '');
function attachErr(up, target) { const ud = def(inst(up)), tx = inst(target); if (!tx) return 'No target'; const us = up.split('-')[0];
  if (isFortify(ud)) return tx.z === 'base' && target === baseOf(us) ? '' : 'Fortify upgrades attach to your own base, not a unit';
  if (tx.z === 'base') return 'Only Fortify upgrades can attach to a base'; return ud.t === 'Upgrade' ? pvAttachWhy(ud, target, us) : ''; }
// "When this upgrade attaches to a non-leader unit that costs N or less: Take control of that unit." / "When this upgrade detaches from a unit: That unit's owner takes control of it." (Traitorous)
function traitorAttach(up, host) { const d = def(inst(up) || {}); if (d.noab) return; const m = String(d.tx || '').replace(/\u00a0/g, ' ').match(/When this upgrade attaches to a non-leader unit that costs (\d+) or less: Take control of that unit/i); const h = inst(host); if (!m || !h || !['ground', 'space'].includes(h.z) || isLdrU(host, h) || (def(h).c || 0) > +m[1]) return;
  const A = ctrlOf({ sid: up.split('-')[0], x: inst(up) }); if (ctrlOf({ sid: host.split('-')[0], x: h }) === A) return; setCard(host, { ctrl: A === host.split('-')[0] ? null : A, trt: up }); announce(`${d.n}: ${seatName(A)} takes control of ${cname(host)}`, [host]); }
function traitorDetach(up, host) { const d = def(inst(up) || {}); if (!/When this upgrade detaches from a unit: That unit['’]s owner takes control of it/i.test(String(d.tx || ''))) return; const h = inst(host); if (!h || !['ground', 'space'].includes(h.z) || !h.ctrl) return; setCard(host, { ctrl: null, trt: null }); announce(`${d.n}: ${seatName(host.split('-')[0])} takes back control of ${cname(host)}`, [host]); }
function attach(up, target) {
  const tx = inst(target); if (!tx) return; const tsid = target.split('-')[0];
  if (tx.z === 'base') { moveTo(up, 'up', { at: target }); log(`${cname(up)} is attached to ${seatName(tsid)}’s base`); return; }
  moveTo(up, 'up', { at: target }); log(`${cname(up)} is attached to ${cname(target)}`);
}
// ---- Piloting: play a pilot unit as an upgrade on a friendly vehicle that has no pilot ----
function pilotInfo(c) {
  if (!c || !hasKw(c, 'Piloting')) return null;
  const m = ((c.ax || '') + '\n' + (c.tx || '')).match(/Piloting \[(?:\{cost_(\d+)\})?((?:\{\w+\})*)\]/); if (!m) return null;
  const as = [...m[2].matchAll(/\{(\w+)\}/g)].map(x => ASPI[x[1]]).filter(Boolean);
  return { c: +(m[1] || 0), as, up: c.up || [0, 0] };
}
function pilotCost(sid, c) { const pi = pilotInfo(c); return pi ? pvHalf(sid, pi.c + penalty(sid, { ...c, t: 'Upgrade', as: pi.as, pas: c.as })) : null; }
function isPilotOn(o) { if (o.x.pil) return true; const d = def(o.x); return d.t === 'Upgrade' && (d.tr || []).includes('Pilot'); }
// 1 Pilot, plus 1 for each "You may play or deploy 1 additional Pilot on this unit" it has (Millennium Falcon Get Out And Push, R2-D2 Artooooooooo!)
function pilotSlots(iid) { return 1 + pvLinesOf(iid).filter(e => /^You may play or deploy 1 additional Pilot on this unit$/.test(e.t)).length; }
function canPilot(iid, c) {
  if (c && pvUnitX(inst(iid)) && /can be played on a friendly Vehicle unit with a Pilot on it/.test((c.ax || '') + (c.tx || ''))) return hasTraitW(def(inst(iid)), 'Vehicle');
  const x = inst(iid); if (!x || !['ground', 'space'].includes(x.z)) return false;
  const d = def(x); if (!(d.tr || []).includes('Vehicle') || x.tok && !(d.tr || []).includes('Vehicle')) return false;
  return attachedTo(iid).filter(isPilotOn).length < pilotSlots(iid);
}
function pilotTargets(sid, c) { return allCards().filter(o => ['ground', 'space'].includes(o.x.z) && ctrlOf(o) === sid && canPilot(o.iid, c)).map(o => o.iid); }
function attachPilot(iid, veh) {
  const c = def(inst(iid)), pi = pilotInfo(c) || { up: [0, 0] };
  moveTo(iid, 'up', { at: veh }); setCard(iid, { pil: true, mp: pi.up[0], mh: pi.up[1] });
  log(`${cname(iid)} pilots ${cname(veh)} (+${pi.up[0]}/+${pi.up[1]})`);
  const sid = iid.split('-')[0]; later(() => { if (!GAME || inst(iid)?.z !== 'up') return; fire(timedAbilities(iid, 'When played as an upgrade'), sid); playWatch(sid, 'upgrade', iid); });
}
function payRes(sid, n) { const rr = readyPay(sid).slice(0, n); if (rr.length) { const cards = {}; for (const r of rr) cards[r] = { ex: true }; sp(sid, { cards }); } return rr.length; }
// Leaders that can deploy as a pilot upgrade on a vehicle ("Deploy this leader as an upgrade…", or Poe Dameron's Action)
function leaderPilot(c) {
  if (!c || c.t !== 'Leader') return null;
  if (/Deploy this leader as an upgrade/.test(c.ax || '')) return { kind: 'epic', need: c.b?.c || +((c.ax || '').match(/control (\d+)/) || [])[1] || 0, up: c.up || [0, 0] };
  if (/Flip this leader and attach him as an upgrade/.test(c.tx || '')) return { kind: 'action', cost: +((c.tx || '').match(/\{cost_(\d+)\}/) || [])[1] || 0, up: c.up || [0, 0] };
  return null;
}
function whenUpgrade(c) { const m = (c.b?.tx || '').match(/When deployed as an upgrade:([^\n]*)/); return m ? m[1].trim() : null; }
function deployLeaderPilot(iid, veh, auto) {
  const x = inst(iid), c = BY[x.c], sid = iid.split('-')[0], lp = leaderPilot(c);
  setCard(iid, { side: 'U', z: 'up', at: veh, ex: false, pil: true, mp: lp.up[0], mh: lp.up[1], ...(lp.kind === 'epic' ? { epic: true } : {}), k: nk() });
  log(`${seatName(sid)} deploys ${c.n} as a pilot on ${cname(veh)} (+${lp.up[0]}/+${lp.up[1]}). It is now a leader unit.`); evSoon({ t: 'deploy', who: sid, u: iid, n: c.n }); evSoon({ t: 'attach', up: iid, host: veh, n: c.n });
  const w = whenUpgrade(c); if (!w) return;
  if (/Create 2 TIE Fighter tokens/.test(w)) { createToken(sid, 'tie', 2); return; }
  if (/ready a resource/.test(w)) { // Han Solo: for each friendly unit or upgrade with an odd cost
    const n = allCards().filter(o => ctrlOf(o) === sid && ['ground', 'space', 'up'].includes(o.x.z) && !o.x.tok && !isLdrU(o.iid, o.x) && (BY[o.x.c]?.c || 0) % 2 === 1).length;
    const ex = zoneList(sid, 'resource').filter(r => inst(r).ex).slice(0, n); if (ex.length) { const cards = {}; for (const r of ex) cards[r] = { ex: false }; sp(sid, { cards }); }
    log(`When deployed as an upgrade: ${n} friendly odd-cost card${n === 1 ? '' : 's'}, so ${ex.length} resource${ex.length === 1 ? '' : 's'} readied`); return;
  }
  if (auto && /Shield token to a unit in a different arena/.test(w)) { const ar = inst(veh).z; const u = unitsOf(sid).filter(u => u.x.z !== ar).sort((a, b) => unitVal(b.iid) - unitVal(a.iid))[0]; if (u) { setCard(u.iid, { sh: (inst(u.iid).sh || 0) + 1 }); log(`When deployed as an upgrade: ${cname(u.iid)} gets a Shield`); } return; }
  if (auto && /Deal up to 4 damage divided/.test(w)) { const fx = { k: 'dmgunit', n: 4 }; const pl = planFx(sid, fx); if (pl) applyFx(sid, fx, pl, c.n); return; }
  fire([{ src: iid, n: c.n, lab: 'When deployed as an upgrade', body: w }], sid);
}
// ---- Capture (rules 8.33): the captured card goes face down under the captor, loses its damage, its upgrades are defeated,
// it is out of play until rescued, and it is rescued (exhausted, owner's control) as soon as the captor leaves play.
function bountyOf(iid) {
  const x = inst(iid), d = def(x); const out = [];
  const tx = String(d.tx || ''), bare = tx.replace(/[“"][^”"]*[”"]/g, ' ');
  for (const m of bare.matchAll(/Bounty\s*[—–-]\s*([^\n(]+)/g)) out.push({ src: iid, n: d.n, lab: 'Bounty', body: m[1].trim() });
  { const w = tx.match(/While this unit is exhausted, (?:she|he|it) gains,?:?\s*[“"]Bounty\s*[—–-]\s*([^”"]+)[”"]/i); if (w && x.ex) out.push({ src: iid, n: d.n, lab: 'Bounty', body: w[1].trim() }); }
  if (x.gbty && x.gbty.k === phaseKey()) out.push({ src: iid, n: `${d.n} (from ${x.gbty.n})`, lab: 'Bounty', body: x.gbty.body });
  for (const u of attachedTo(iid)) for (const m of String(def(u.x).tx || '').matchAll(/gains:?\s*[“"]Bounty\s*[—–-]\s*([^”"]+)/g)) out.push({ src: iid, n: `${d.n} (from ${def(u.x).n})`, lab: 'Bounty', body: m[1].trim() });
  const uq = !!(d.u && !x.tok);
  for (const o of out) { let b = o.body.replace(/[”"]\s*$/, '').replace(/\s*\(under your control\)/i, ' under your control').trim(); let m;
    if ((m = b.match(/^(.*?)(\d+)( damage[^.]*)\.\s*If this unit is unique, (?:heal|deal) (\d+) damage instead\.?$/i))) b = `${m[1]}${uq ? m[4] : m[2]}${m[3]}.`;
    b = b.replace(/top (\d+) cards of your deck, or (\d+) cards instead if this unit is unique,/i, (q, a1, a2) => `top ${uq ? a2 : a1} cards of your deck`);
    b = b.replace(/\s*Then, if this unit isn['’]t unique, discard a card from your hand\.?/i, uq ? '' : ' Then, discard a card from your hand.');
    o.body = b.trim(); }
  return out;
}
function fireBounty(bo, taker) { fire(bo, taker); try { const bk = allCards().find(o => ctrlOf(o) === taker && ['ground', 'space'].includes(o.x.z) && isLdrU(o.iid, o.x) && /When you collect a bounty: You may collect that bounty again/i.test((BY[o.x.c]?.tx || '') + ' ' + (BY[o.x.c]?.b?.tx || ''))); if (bk && bk.x.bka !== GAME.meta.round && bo.length) { setCard(bk.iid, { bka: GAME.meta.round }); log(`${def(bk.x).n}: ${seatName(taker)} collects that bounty again`); fire(bo.map(b => ({ ...b, n: `${b.n} (again, ${def(bk.x).n})` })), taker); } } catch { } }
function bountyTaker(owner) { const a = GAME.meta.active; return a && a !== owner && !GAME.seats[a]?.elim ? a : rivalOf(owner); }
function captureUnit(t, captor) {
  const tx = inst(t), cx = inst(captor); if (!tx || !['ground', 'space'].includes(tx.z)) return;
  if (!cx || !['ground', 'space'].includes(cx.z)) { log(`The capturing unit has left play, so nothing is captured`); return; }
  if (pvLinesOf(t).some(e => /^If this unit would be captured, defeat him and deal 3 damage to each enemy ground unit instead$/.test(e.t))) { const o0 = pvCtl(t), nm = cname(t); log(`${nm} can’t be captured: it is defeated and deals 3 damage to each enemy ground unit instead`); const foes = allCards().filter(o => o.x.z === 'ground' && ctrlOf(o) !== o0).map(o => o.iid); defeat(t); for (const f of foes) damage(f, 3, nm, { by: o0, ability: true }); sweepSoon(); return; }
  const owner = ctrlOf({ sid: t.split('-')[0], x: tx }), taker = ctrlOf({ sid: captor.split('-')[0], x: cx }), n = cname(t);
  const wc = timedAbilities(t, 'When Captured'), bo = bountyOf(t);
  if (tx.tok) { moveTo(t, 'gone'); log(`${n} (token) is captured by ${cname(captor)} and set aside`); }
  else { moveTo(t, 'captured', { at: captor }); log(`⛓ ${n} is captured: placed face down under ${cname(captor)}`); }
  later(() => { if (wc.length) fire(wc, owner); if (bo.length) fireBounty(bo, taker === owner ? bountyTaker(owner) : taker); });
}
function rescue(iid, why) {
  const x = inst(iid); if (!x || x.z !== 'captured') return; const d = def(x);
  moveTo(iid, (d.ar || ['Ground'])[0].toLowerCase(), { ex: true }); const rdy = pvHas(iid.split('-')[0], /^Friendly units that are rescued enter play ready$/); setCard(iid, { ctrl: null, pr: GAME.meta.round, ...(rdy ? { ex: false } : {}) });
  log(`${d.n} is rescued${why ? ' (' + why + ')' : ''}: flipped face up and back in play, ${rdy ? 'ready' : 'exhausted'}, for ${seatName(iid.split('-')[0])}`);
}
function createToken(sid, kind, n = 1, ex = true, cu) {
  if (ex && pvTokReady(sid)) ex = false;
  const s = GAME.seats[sid]; let t = s.tok || 0; const cards = {};
  for (let i = 0; i < n; i++) { const iid = `${sid}-t${(t++).toString(36)}`; const ar = (cu?.ar || TOKENS[kind]?.ar || ['Ground'])[0].toLowerCase(); cards[iid] = { tok: kind, z: ar, ex, k: nk(), d: 0, ent: phaseKey(), ...(cu ? { cu } : {}), ...((TOKENS[kind]?.kw || []).includes('Shielded') ? { sh: 1 } : {}) }; }
  sp(sid, { cards, tok: t }); for (const i of Object.keys(cards)) evSoon({ t: 'enter', u: i }); try { phAdd('tok', sid, { kind }); mp({ lgrp: { k: phaseKey(), ids: Object.keys(cards) } }); } catch { } log(`${seatName(sid)} creates ${n} ${cu?.n || TOKENS[kind].n} token${n > 1 ? 's' : ''}`);
  if (!PV_NOJ && n > 0) { const je = PVI().L.find(e => !e.up && e.ctl === sid && pvUnitX(e.x) && /^If you would create a number of tokens, you may defeat this unit/.test(e.t)); if (je) pvAsk0(sid, { t: 'jerj', u: je.iid, kind, n, ex, cu: cu || null }, je.iid, `You created ${n} ${cu?.n || TOKENS[kind].n} token${n > 1 ? 's' : ''}. Defeat this unit to create twice as many?`, 'Defeat it: twice as many'); }
}
let REDIR = null;
function resolveAttack(a, t, ap, dp, ow, first0, q = {}) {
  try { mp({ lastpa: { a, t, k: phaseKey() } }); } catch { }
  const ax = inst(a), tx = inst(t); const asid = ctrlOf({ sid: a.split('-')[0], x: ax });
  if (tx.z === 'base') { try { mp({ hitb: { [t.split('-')[0]]: phaseKey() } }); } catch { } const gb = damage(t, ap, null, { by: asid, combat: 1 }); if (gb > 0) setCard(a, { dob: phaseKey() }); try { mp({ lastpa: { a, t, k: phaseKey(), cdb: gb, bo: t.split('-')[0] } }); } catch { } log(`${cname(a)} attacks ${seatName(t.split('-')[0])}’s base for ${ap}`); return; }
  const first = !!first0, dh = q.dh || 0;
  // "the defending unit gets -N/-N": its power is already in dp; its HP is lowered while the combat damage is dealt
  if (dh) { setCard(t, { mh: (tx.mh || 0) + dh }); later(() => { const y = inst(t); if (pvUnitX(y)) setCard(t, { mh: (y.mh || 0) - dh }); }, 120); }
  // the defender deals its combat damage first (Greedo attacking, The Stranger)
  const T2 = q.t2 && pvUnitX(inst(q.t2)) ? q.t2 : null; let back0 = null; if (q.df && !first && dp > 0 && !REDIR) { back0 = damage(a, dp, cname(t), { combat: 1, by: pvCtl(t) }); if (hpDead(a)) { log(`${cname(t)} deals its combat damage first, so ${cname(a)} deals none`); ap = 0; } else if (back0 && hasKw(def(inst(a)), 'Grit')) ap += back0; }
  const before = stats(t).rem, shielded = tx.sh > 0;
  const dealt = damage(t, ap, cname(a), { combat: 1, by: asid }); try { if (dealt > 0) { const ab = timedAbilities(a, 'When this unit deals combat damage to a unit while attacking'); if (ab.length) later(() => fire(ab.map(x => ({ ...x, cref: t })), ctrlOf({ sid: a.split('-')[0], x: inst(a) || {} }))); } } catch { } const killed = first && !shielded && ap >= before; if (killed) log(`${cname(a)} deals its combat damage first, so ${cname(t)} deals none back`); if (REDIR && dp > 0 && !killed) log(`${cname(REDIR)} takes the ${dp} combat damage instead of ${cname(a)}`); let back = back0 != null ? back0 : dp > 0 && !killed ? damage(REDIR || a, dp, cname(t), { combat: 1, by: pvCtl(t) }) : 0;
  log(`${cname(a)} attacks ${cname(t)}: deals ${ap}, takes ${dp}`);
  let owb = 0; if (ow && !shielded && ap > before) { const ex = ap - before; const b = baseOf(t.split('-')[0]); if (b) { owb = damage(b, ex, null, { by: asid, combat: 1 }); if (owb > 0) setCard(a, { dob: phaseKey() }); log(`Overwhelm: ${ex} excess damage to ${seatName(t.split('-')[0])}’s base`); } }
  if (!ow && !shielded && ap > before && pvUnitX(inst(a)) && pvLinesOf(a).some(e => /^While attacking, this unit may deal its excess damage to an enemy ground unit$/.test(e.t))) { const ex = ap - before; later(() => fire([{ src: a, n: cname(a), lab: 'Excess damage', body: `You may deal ${ex} damage to an enemy ground unit.` }], asid)); }
  if (T2) { const b2 = stats(T2).rem, sh2 = inst(T2).sh > 0; damage(T2, ap, cname(a), { combat: 1, by: asid }); if (q.dp2 > 0 && !(first && !sh2 && ap >= b2)) back += damage(REDIR || a, q.dp2, cname(T2), { combat: 1, by: pvCtl(T2) }); log(`${cname(a)} also attacks ${cname(T2)}: deals ${ap}, takes ${q.dp2}`); if (ow && !sh2 && ap > b2) { const o2 = pvCtl(T2); damage(baseOf(o2), ap - b2, null, { by: asid, combat: 1 }); log(`Overwhelm: ${ap - b2} excess damage to ${seatName(o2)}’s base`); } }
  try { mp({ lastpa: { a, t, k: phaseKey(), cdu: dealt || 0, cda: back || 0, cdb: owb || 0, bo: t.split('-')[0], tnl: !isLdrU(t, tx) } }); } catch { }
  setTimeout(() => { if (inst(t) && ['ground', 'space'].includes(inst(t).z) && hpDead(t)) defeat(t); if (T2 && hpDead(T2)) defeat(T2); if (hpDead(a)) defeat(a); }, 50);
}

// ---------- game session ----------
async function openGame(gid, local, net) {
  closeGame(!!net);
  const store = local || new DbStore();
  GAME = { id: gid, store, local: !!local && !net, net: !!net, meta: null, seats: {}, log: { e: {} }, view: null, unsubs: [] };
  UI.sel = null; UI.mode = null;
  const onMeta = m => {
    GAME.meta = m; const seated = SEATS.filter(s => m.seats?.[s]);
    for (const s of seated) if (!GAME.unsubs['s' + s]) { GAME.unsubs['s' + s] = store.watch(P.seat(gid, s), d => { GAME.seats[s] = d; tick(); }); }
    if (!GAME.view) GAME.view = GAME.local ? seated[0] : seated.find(s => m.seats[s].uid === ME.id) || null;
    names(seated.map(s => m.seats[s].uid)).then(() => schedule());
    tick();
  };
  GAME.unsubs.push(store.watch(P.meta(gid), onMeta));
  GAME.unsubs.push(store.watch(P.log(gid), l => { GAME.log = l; schedule(); }));
  if (net) GAME.unsubs.push(store.watch(P.voice(gid), v => { GAME.voice = v; VOICE.sync(); schedule(); }));
  VIEW = 'table'; if (!local && !net) { try { history.replaceState(null, '', '#table-' + gid); } catch { } }
  render();
}
function closeGame(keepNet) { if (!keepNet && NET.peer) NET.close(); if (!GAME) return; for (const u of GAME.unsubs) try { u(); } catch { } for (const k in GAME.unsubs) if (k.startsWith('s')) try { GAME.unsubs[k](); } catch { } GAME = null; }
let schedT = 0; function schedule() { if (schedT) return; schedT = requestAnimationFrame(() => { schedT = 0; if (VIEW === 'table') renderTable(); decorate(); }); }
function isHost() { return GAME.local || GAME.meta?.host === ME.id; }
function seen(sid) { if (!sid) return false; if (GAME.local) return true; const m = GAME.meta.seats[sid]; return !!m && m.uid === ME.id; }
function mine(sid) { if (!sid) return false; if (GAME.local) return true; const m = GAME.meta.seats[sid]; return m && (m.uid === ME.id || (m.bot && isHost())); }
function tick() {
  const m = GAME.meta; if (!m) return; const seated = SEATS.filter(s => m.seats?.[s]);
  if (seated.some(s => !GAME.seats[s])) return schedule();
  if (m.status === 'playing') {
    for (const s of seated) if (mine(s) && GAME.seats[s].setup === 0 && !GAME.dealt?.[s]) { (GAME.dealt ||= {})[s] = 1; dealOpening(s); }
    if (isHost() && m.phase === 'setup' && seated.every(s => GAME.seats[s].setup === 2)) startRound();
    if (isHost() && m.phase === 'regroup' && live().every(s => GAME.seats[s].regroup) && !pvExtraRegroup()) startRound();
    if (isHost()) for (const s of seated) { const st = GAME.seats[s]; if (m.seats[s].bot && m.phase === 'setup' && st.setup === 1) (m.ai ? aiSetup : autoBotSetup)(s); }
  }
  schedule(); if (typeof aiTick === 'function') aiTick();
}
function autoBotSetup(s) { if (GAME.seats[s].setup !== 1 || resCount(s).all > 0) return; const h = zoneList(s, 'hand'); const cards = {}; h.slice(0, 2).forEach(i => cards[i] = { z: 'resource', ex: false, k: nk() }); sp(s, { cards, setup: 2 }); }

// lobby / multiplayer
async function createTable(name, max, deckId) {
  if (!DB || !ME.id) return toast('Multiplayer needs the shared page and a signed-in account');
  const d = Decks.get(deckId); if (!d) return toast('Pick a deck first');
  const gid = rid(10); const meta = { name: name || 'Twin Suns table', host: ME.id, max, status: 'lobby', created: Date.now(), seats: { s0: { uid: ME.id } }, phase: 'lobby', round: 0, cnt: { initiative: null, blast: null, plan: null } };
  await DB.doc(P.seat(gid, 's0')).set(seatDocFromDeck('s0', d));
  await DB.doc(P.log(gid)).set({ e: {} });
  await DB.doc(P.meta(gid)).set(meta);
  openGame(gid);
}
async function joinTable(gid, deckId) {
  const d = Decks.get(deckId); if (!d) return toast('Pick a deck first');
  const ref = DB.doc(P.meta(gid)); const lease = await ref.acquire({ holder: ME.id, ttlMs: 4000 }); if (!lease.acquired) return toast('Someone else is joining, try again in a moment');
  const m = (await ref.get()).data(); if (!m) return toast('That table is gone');
  if (Object.values(m.seats || {}).some(x => x?.uid === ME.id)) return openGame(gid);
  const free = SEATS.slice(0, m.max).find(s => !m.seats?.[s]); if (!free || m.status !== 'lobby') return toast('That table is full or already started');
  await DB.doc(P.seat(gid, free)).set(seatDocFromDeck(free, d));
  await ref.update({ seats: { [free]: { uid: ME.id } } });
  openGame(gid);
}
async function changeDeck(deckId) { const d = Decks.get(deckId); const s = GAME.view; if (!d || !s) return; await GAME.store.put(P.seat(GAME.id, s), seatDocFromDeck(s, d)); log(`${seatName(s)} switches to ${d.name}`); }
function startGame() {
  const seated = SEATS.filter(s => GAME.meta.seats[s]); if (seated.length < 1) return;
  const init = seated[Math.floor(Math.random() * seated.length)];
  mp({ status: 'playing', phase: 'setup', order: seated, init, active: init, round: 0, cnt: { initiative: null, blast: null, plan: null }, elimPending: false });
  log(`Game starts. ${seatName(init)} has the initiative. Everyone draws 6, may mulligan once, then resources 2.`);
}
async function leaveTable() {
  const m = GAME.meta, s = GAME.view;
  if (GAME.net) { if (!NET.host && m.status === 'lobby' && s) GAME.store.patch(P.meta(GAME.id), { seats: { [s]: null } }); await new Promise(r => setTimeout(r, 150)); closeGame(); VIEW = 'play'; try { history.replaceState(null, '', '#play'); } catch { } render(); return; } if (!GAME.local && m.status === 'lobby' && s && m.seats[s]?.uid === ME.id) { if (m.host === ME.id) await DB.doc(P.meta(GAME.id)).update({ status: 'closed' }); else await DB.doc(P.meta(GAME.id)).update({ seats: { [s]: null } }); }
  closeGame(); VIEW = GAME_RETURN || 'play'; try { history.replaceState(null, '', '#' + VIEW); } catch { } render();
}
let GAME_RETURN = 'play';
async function startSolo(deckId, dummies, ai) {
  const d = Decks.get(deckId); if (!d) return toast('Pick a deck');
  const st = new LocalStore(); const gid = 'solo'; const seats = { s0: { uid: ME.id || 'me', label: ME.id && ME.name && ME.name !== 'You' ? ME.name : 'Player 1' } };
  await st.put(P.seat(gid, 's0'), seatDocFromDeck('s0', d));
  dummies.forEach((dd, i) => { const s = SEATS[i + 1]; const dk = Decks.get(dd); seats[s] = { bot: true, label: `Dummy ${i + 1}` }; st.docs[P.seat(gid, s)] = seatDocFromDeck(s, dk); });
  st.docs[P.log(gid)] = { e: {} };
  st.docs[P.meta(gid)] = { name: 'Playtest', host: 'me', max: 1 + dummies.length, status: 'lobby', seats, phase: 'lobby', round: 0, cnt: {}, ai: dummies.length && ai !== 'off' ? ai : null };
  AI.paused = false;
  GAME_RETURN = 'solo'; await openGame(gid, st); startGame(); st.hist = [];
}

// Twin Suns Table: AI pilot for dummy seats in the Playtester.
// Like Force Table's bot it is a heuristic, one-move-ahead player: on each action it lists every legal
// move (play a card, attack, deploy its leader, claim a counter, pass), scores the board result, and
// takes the best. It doesn't plan ahead. Card text is only partly automated: keywords and common
// "deal / draw / heal / defeat" effects are applied, and other text is left in the log for you.
const AI = { timer: 0, busy: false, paused: false };
const AI_LEVELS = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
const aiLevel = () => GAME?.meta?.ai || null;
const isBot = s => !!GAME?.meta?.seats?.[s]?.bot;
const inPlay = x => x && (x.z === 'ground' || x.z === 'space');
const CKW = ['Ambush', 'Grit', 'Hidden', 'Overwhelm', 'Raid', 'Restore', 'Saboteur', 'Sentinel', 'Shielded', 'Support'];
const BASEKW = new Map();
// combat keywords a card always has: the ones on its own keyword lines ("Sentinel (…)", "Raid 2 (…)", "Ambush, Overwhelm")
function baseCombatKw(tx) { tx = String(tx || ''); if (BASEKW.has(tx)) return BASEKW.get(tx); const out = new Set(), num = {};
  for (const raw of tx.split('\n')) { const l = raw.replace(/\([^)]*\)/g, '').trim(); if (!l) continue; const parts = l.split(/,\s*/);
    if (!parts.every(x => /^[A-Z][a-z]+(?: \d+| \[[^\]]*\]| —.*)?\.?$/.test(x.trim()))) continue;
    for (const x of parts) { const m = x.trim().match(/^([A-Z][a-z]+)(?: (\d+))?/); if (m && CKW.includes(m[1])) { out.add(m[1]); if (m[2]) num[m[1]] = (num[m[1]] || 0) + +m[2]; } } }
  const r = { kw: [...out], num }; BASEKW.set(tx, r); return r; }
const kwOf = d => { if (d && d.lkw) { const r = kwOf0(d); return d.lkw === '*' ? [] : r.filter(k => !d.lkw.includes(k)); } return kwOf0(d); };
const kwOf0 = d => { if (!d.tx) return [...new Set([...(d.kw || []), ...(d.gkw || [])])]; const b = baseCombatKw(d.tx); return [...new Set([...(d.kw || []).filter(k => !CKW.includes(k)), ...b.kw, ...(d.gkw || [])])]; };
const hasKw = (d, k) => kwOf(d).includes(k);
const kwNum = (d, k, iid) => { if (d && d.lkw && (d.lkw === '*' || d.lkw.includes(k))) return 0; const bn = baseCombatKw(d.tx).num[k], gn = d.kwn?.[k]; const m = bn || gn ? [0, (bn || 0) + (gn || 0)] : null; let n = m ? +m[1] : hasKw(d, k) ? 1 : 0; if (k === 'Raid' && n && iid) { const r2 = pvRaid2(iid); if (r2) n *= 2 ** r2; } return n; };
const unitsOf = sid => allCards().filter(o => inPlay(o.x) && ctrlOf(o) === sid);
const opps = sid => live().filter(o => o !== sid);
const baseRem = sid => { const b = inst(baseOf(sid)); return (BY[GAME.seats[sid].base]?.h || 30) - (b?.d || 0); };
const baseMax = sid => BY[GAME.seats[sid].base]?.h || 30;
const hiddenNow = x => pvNoAtk(x) || (hasKw(def(x), 'Hidden') && x.pr === GAME.meta.round) || x.noatk === phaseKey();

function unitVal(iid) {
  const x = inst(iid), d = def(x), s = stats(iid);
  let v = s.p + Math.max(0, s.rem) * 0.7 + (x.sh || 0) * 1.5;
  if (hasKw(d, 'Sentinel')) v += 1; if (hasKw(d, 'Overwhelm')) v += 0.5; if (hasKw(d, 'Saboteur')) v += 0.5;
  v += kwNum(d, 'Raid') * 0.5 + kwNum(d, 'Restore') * 0.5;
  if (BY[x.c]?.t === 'Leader') v += 2;
  return v;
}
function cardVal(c) { // value of a card in hand as a unit
  let v = (c.p || 0) + (c.h || 0) * 0.7; if (hasKw(c, 'Sentinel')) v += 1; if (hasKw(c, 'Shielded')) v += 1.5; if (hasKw(c, 'Overwhelm')) v += 0.5;
  return v + kwNum(c, 'Raid') * 0.5 + kwNum(c, 'Restore') * 0.5;
}
// Twin Suns ends when the first base falls; the highest base left wins. So damage counts most against the
// strongest rival, and the bot only pushes for an elimination when it would win at that moment.
function rivalOf(me) { const os = opps(me); const tb = s => (SEATS.indexOf(s) * 7 + SEATS.indexOf(me) * 3) % 5 * 0.01; return os.sort((a, b) => (baseRem(b) + tb(b)) - (baseRem(a) + tb(a)))[0]; }
function leadingWithout(me, o) { const mine = baseRem(me) + 5; return opps(me).filter(x => x !== o).every(x => baseRem(x) < mine); }
function baseW(o, me) { let w = 1 + (o === rivalOf(me) ? 0.6 : 0); if (GAME.meta.elimPending) { const top = live().filter(x => !GAME.seats[x].elim).sort((a, b) => baseRem(b) - baseRem(a))[0]; if (top === o && top !== me) w += 2; else if (top !== me) w -= 0.5; } if (leadingWithout(me, o)) w += 1.2 * (1 - baseRem(o) / baseMax(o)); return w; }
function lethalBonus(o, me, n) { return baseRem(o) <= n ? (leadingWithout(me, o) ? 30 : -25) : 0; }
function costRaw(sid, c, iid) { const di = discInfo(sid, c, iid); return (c.c || 0) + penalty(sid, c) + namedTax(sid, c) + pvTax(sid, c) - di.n; }
// an upgrade is priced for the cheapest unit it can go on; pvOnExtra adds the rest when it goes on another one
function costOf(sid, c, iid) { return pvHalf(sid, Math.max(0, costRaw(sid, c, iid) - pvBestOn(sid, c, iid))); }
function costOf0(sid, c, iid, t) { return pvHalf(sid, Math.max(0, costRaw(sid, c, iid) - pvOnDisc(sid, c, t, iid))); }
// the cost when an ability says to ignore the card's aspect penalties ('*', or one aspect); every other change to the cost still counts
function costIgn(sid, c, iid, only) { return costOf(sid, { ...c, pas: c.as, as: only ? (c.as || []).filter(a => a !== only) : [] }, iid); }
// "This unit costs 2 less to play if/while/for each …" on the card itself, plus discount windows opened by other abilities
function discInfo(sid, c, iid) { const out = { n: 0, why: [], ign: 0 }; if (!GAME?.meta || !c) return out;
  try { for (const raw of String(c.tx || '').split('\n')) { const l = raw.replace(/\([^)]*\)/g, '').trim(); let m;
      if ((m = l.match(/^(?:If|While) (.+?), this (?:unit|event|upgrade|card) costs\s*\{cost_(\d+)\}\s*less to play\.?$/i))) { if (costCond(sid, m[1])) { out.n += +m[2]; out.why.push(`−${m[2]}: ${m[1]}`); } }
      else if ((m = l.match(/^This (?:unit|event|upgrade|card) costs\s*\{cost_(\d+)\}\s*less to play for (each|every (\d+)) (.+?)\.?$/i))) { const k = Math.floor(costPer(sid, m[4].trim()) / (+m[3] || 1)) * +m[1]; if (k) { out.n += k; out.why.push(`−${k}: ${m[1]} for ${m[2]} ${m[4]}`); } } }
    out.n += pvDisc(sid, c, out.why);
    { const q = GAME.meta.nxc?.[sid]; if (q && q.k === phaseKey() && q.nm === c.n) { out.n += q.n; out.why.push(`−${q.n}: ${q.sn}`); } }
    for (const w of openWins(sid)) if (winMatch(w, c, iid)) { let n = w.n; const left = penalty(sid, c) - out.ign; let ig = 0; if (w.riders?.ignAll) ig = left; if (w.riders?.free) n += 99; if (w.f?.ign1 && pvMiss(sid, c).some(a => w.f.ign1.includes(a))) ig = Math.max(ig, Math.min(2, left)); out.ign += ig; n += ig; out.n += n; if (n) out.why.push(`−${n}: ${w.src}${w.f?.ign1 ? ' (ignores 1 aspect penalty)' : ''}`); }
  } catch (e) { }
  return out; }
function costCond(sid, cond) { const c = cond.trim(); let m; const dp = defeatedThisPhase();
  if ((m = c.match(/^you control an? ([A-Z][\w'-]+) base$/))) { const b = BY[GAME.seats[sid]?.base]; return !!b && ((b.tr || []).includes(m[1]) || b.n === m[1]); }
  if (/^a friendly unit (?:was defeated|left play) this phase$/i.test(c)) return dp.some(e => e.s === sid);
  if ((m = c.match(/^a friendly ([A-Za-z]+) unit was defeated this phase$/i))) return dp.some(e => e.s === sid && e.tr.includes(m[1]));
  if (/^you['’]ve defeated an enemy unit this phase$/i.test(c)) return dp.some(e => e.s !== sid && e.by === sid);
  if (/^you dealt indirect damage this phase$/i.test(c)) return GAME.meta.indph?.[sid] === phaseKey();
  if ((m = c.match(/^you control an?\s*\{(\w+)\}\s*([A-Za-z]+) card$/i))) { const as = ASPI[m[1]], tr = m[2]; return allCards().some(o => ctrlOf(o) === sid && ['ground', 'space', 'leader', 'up', 'base'].includes(o.x.z) && (def(o.x).as || []).includes(as) && (def(o.x).tr || []).includes(tr)); }
  if ((m = c.match(/^you control (.+)$/i)) && evalControl(sid, m[1].replace(/\s*\(as a leader or unit\)/i, ''), null) === true) return true;
  return whileOk(c, sid, null) === true; }
function costPer(sid, w) { let m; const us = ctlUnits(sid);
  if (/^friendly leader unit$/i.test(w)) return us.filter(u => isLdrU(u.iid, u.x)).length;
  if (/^friendly unit$/i.test(w)) return us.length;
  if (/^friendly damaged unit$/i.test(w)) return us.filter(u => (u.x.d || 0) > 0).length;
  if (/^damaged ground unit$/i.test(w)) return allCards().filter(o => o.x.z === 'ground' && (o.x.d || 0) > 0).length;
  if (/^unit controlled by the opponent who controls the most units$/i.test(w)) return Math.max(0, ...opps(sid).map(o => unitsOf(o).length));
  if (/^damage on your base$/i.test(w)) return inst(baseOf(sid))?.d || 0;
  if (/^other card you played this phase$/i.test(w)) { const pl = GAME.meta.plays; return pl?.k === phaseKey() ? (pl.s?.[sid] || 0) : 0; }
  if ((m = w.match(/^friendly ([A-Za-z]+) unit and (upgrade|leader)$/i))) { const t = m[1]; return us.filter(u => (def(u.x).tr || []).includes(t)).length + allCards().filter(o => ctrlOf(o) === sid && (m[2] === 'upgrade' ? o.x.z === 'up' : o.x.z === 'leader') && (def(o.x).tr || []).includes(t)).length; }
  if ((m = w.match(/^friendly ([A-Za-z]+) unit$/i))) return us.filter(u => (def(u.x).tr || []).some(t => t.toLowerCase() === m[1].toLowerCase())).length;
  return 0; }
// discount windows: meta.disc = { id: { s, n, f, left, until: 'turn'|'phase', k, src, rid } }
function openWins(sid) { const pk = phaseKey(); return Object.entries(GAME.meta.disc || {}).filter(([, w]) => w && w.s === sid && w.k === pk && w.left > 0).map(([id, w]) => ({ id, ...w })); }
let PLOT_PLAY = false;
function winMatch(w, c, iid) { const f = w.f || {}; if (iid && inst(iid)?.z !== 'hand') return false; if (f.iid && iid && f.iid !== iid) return false; if (f.iid && !iid && c.id !== def(inst(f.iid) || {}).id) return false;
  if (f.plot && !(PLOT_PLAY && hasPlot(c))) return false; if (f.name && c.n !== f.name) return false; if (f.maxp != null && (c.p ?? 99) > f.maxp) return false;
  if (f.t && !(f.t === 'Unit' ? c.t === 'Unit' : c.t === f.t)) return false; if (f.nonUnit && c.t === 'Unit') return false; if (f.notAs && (c.as || []).includes(f.notAs)) return false;
  if (f.tr?.length && !f.tr.some(t => (c.tr || []).includes(t))) return false;
  if (f.as && !(c.as || []).includes(f.as)) return false;
  if (f.min && (c.c || 0) < f.min) return false; if (f.max != null && (c.c || 0) > f.max) return false; if (f.pilot && !pilotInfo(c)) return false;
  if (f.neutral && (c.as || []).some(a => a === 'Heroism' || a === 'Villainy')) return false; if (f.nonVeh && (c.tr || []).includes('Vehicle')) return false;
  if (f.share && w.s) { const mine = ctlUnits(w.s).map(u => def(u.x)); if (f.share === 'trait' ? !mine.some(d => (d.tr || []).some(t => (c.tr || []).includes(t))) : !mine.some(d => kwOf(d).some(k => kwOf(c).includes(k)))) return false; }
  return true; }
// "It costs N less and enters play ready. At the start of the regroup phase, defeat it." style riders on a played card
const RIDER_RE = [
  [/^\s*(?:and |It )?enters play ready\.?/i, r => { r.ready = true; }],
  [/^\s*Deal (\d+) damage to it\.?/i, (r, m) => { r.dmg = +m[1]; }],
  [/^\s*(?:and )?give (?:a|an|(\d+)) (Shield|Experience|Advantage) tokens? to it\.?/i, (r, m) => { const k = { s: 'sh', e: 'xp', a: 'adv' }[m[2][0].toLowerCase()]; r.tk = { ...(r.tk || {}), [k]: +(m[1] || 1) }; }],
  [/^\s*Give an Experience token and a Shield token to it\.?/i, r => { r.tk = { ...(r.tk || {}), xp: 1, sh: 1 }; }],
  [/^\s*The next time it would be dealt damage this phase, prevent (\d+) of that damage\.?/i, (r, m) => { r.prevn = +m[1]; }],
  [/^\s*Then, deal (\d+) damage to it\.?/i, (r, m) => { r.dmg = +m[1]; }],
  [/^\s*Give a Weakness token to it\.?/i, r => { r.weak = true; }],
  [/^\s*Then, defeat it\.?(?:\s*\([^)]*\))?/i, r => { r.defeat = true; }],
  [/^\s*At the start of the (?:next )?regroup phase, defeat it\.?/i, r => { r.rgdef = true; }],
  [/^\s*At the start of the (?:next )?regroup phase, put that unit on the bottom of your deck(?: \(if it is still in play\))?\.?/i, r => { r.rgbot = true; }],
  [/^\s*Return it to its owner['’]s hand at the end of the phase\.?/i, r => { r.eopret = true; }],
  [/^\s*\(Put the other cards[^)]*\)/i, () => {}],
  [/^\s*\((?:one at a time, )?paying (?:its|their) costs?\)\.?/i, () => {}],
  [/^\s*for free\.?/i, r => { r.free = true; }],
  [/^\s*,?\s*ignoring its aspect penalties\.?/i, r => { r.ignAll = true; }],
  [/^\s*Deal damage to your base equal to its cost\.?/i, r => { r.basecost = true; }],
  [/^\s*It costs\s*\{cost_(\d+)\}\s*less\.?/i, (r, m) => { r.disc = +m[1]; }],
];
// "First Order", "Bounty Hunter", "Capital Ship": traits of two words
function trJoin(l, w) { const p = l.length ? l[l.length - 1] + ' ' + w : ''; if (/^(?:First Order|Bounty Hunter|Capital Ship|New Republic|Twin Sun|Old Republic)$/i.test(p)) l[l.length - 1] = p; else l.push(w); return l; }
function readRiders(tail) { const r = {}; let t = String(tail || ''), used = 0, hit = true, m;
  while (hit) { hit = false; for (const [re, f] of RIDER_RE) if ((m = t.match(re))) { f(r, m); used += m[0].length; t = t.slice(m[0].length); hit = true; break; } }
  return { r, used }; }
function applyRiders(iid, rd, sn, sid) { if (!rd) return; const x = inst(iid); if (!x || !['ground', 'space', 'up'].includes(x.z)) return; if (x.z === 'up') rd = { rgdef: rd.rgdef, eopret: rd.eopret }; const who = sid || ctrlOf({ sid: iid.split('-')[0], x });
  if (rd.basecost) { const b = baseOf(who); if (b) { damage(b, def(x).c || 0, sn, { by: who }); log(`${sn ? sn + ': ' : ''}${seatName(who)}’s base takes ${def(x).c || 0} damage`); } }
  if (rd.tk) for (const k in rd.tk) { setCard(iid, { [k]: (inst(iid)[k] || 0) + rd.tk[k] }); log(`${sn ? sn + ': ' : ''}${cname(iid)} gets ${rd.tk[k]} ${{ sh: 'Shield', xp: 'Experience', adv: 'Advantage' }[k]}`); }
  if (rd.prevn) { setCard(iid, { prevn: `${phaseKey()}|${rd.prevn}` }); log(`${sn ? sn + ': ' : ''}the next time ${cname(iid)} would be dealt damage this phase, prevent ${rd.prevn}`); }
  if (rd.ready) setCard(iid, { ex: false }); if (rd.weak) setCard(iid, { wk: (x.wk || 0) + 1 }); if (rd.dmg) damage(iid, rd.dmg);
  if (rd.rgdef || rd.rgbot) { mp({ delay: { ['d' + rid(5)]: { sid: who, iid, k: x.k, act: rd.rgbot ? 'bottom' : 'defeat', n: sn || cname(iid), body: '' } } }); log(`${sn ? sn + ': ' : ''}${cname(iid)} ${rd.rgbot ? 'goes to the bottom of its owner’s deck' : 'will be defeated'} at the start of the regroup phase`); }
  if (rd.eopret) { mp({ eop: { ['e' + rid(5)]: { iid, k: x.k, ph: phaseKey(), n: sn || cname(iid) } } }); log(`${sn ? sn + ': ' : ''}${cname(iid)} returns to its owner’s hand at the end of the phase`); }
  if (rd.defeat) later(() => { if (inst(iid) && ['ground', 'space'].includes(inst(iid).z)) defeat(iid); }); }
function runEop() { const d = GAME.meta.eop || {}; for (const [id, x] of Object.entries(d)) { if (!x) continue; mp({ eop: { [id]: null } }); const y = inst(x.iid); if (y && y.k === x.k && ['ground', 'space'].includes(y.z)) { log(`${x.n}: ${cname(x.iid)} returns to its owner’s hand (end of the phase)`); moveTo(x.iid, 'hand'); } } }
function readDiscWin(body) { const cre = /\s*If you defeated a Credit while paying its cost, that unit gains Ambush for this phase\.?/i; const ca = cre.test(String(body || '')); if (ca) body = String(body).replace(cre, ''); const mx = String(body || '').match(/\s*\[maxp(\d+)\]/); const r = readDiscWin0(mx ? String(body).replace(mx[0], '') : body); if (r && mx) r.f = { ...(r.f || {}), maxp: +mx[1] }; if (r && ca) r.riders = { ...(r.riders || {}), credamb: true }; return r; }
function readDiscWin0(body) { let m;
  { const b2 = String(body || '').replace(/(\w)\{/g, '$1 {').replace(/\}(?=\w)/g, '} ');
    if ((m = b2.match(/(?:^|\.\s+|^\s*you may )play (2|two) units from your hand(?:\s*\((?:one at a time, )?paying their costs\))?\.?/i))) return { k: 'discwin', txt: m[0], f: { t: 'Unit' }, n: 0, left: 2, until: 'turn', riders: {}, pre: b2.slice(0, m.index), rest: b2.slice(m.index + m[0].length) };
    if ((m = b2.match(/(?:^|\.\s+|^\s*you may )play an? (\{\w+\}) non-unit card from your hand, ignoring its aspect penalties\.?/i))) return { k: 'discwin', txt: m[0], f: { as: ASPI[m[1].slice(1, -1)], nonUnit: true }, n: 0, left: 1, until: 'turn', riders: { ignAll: true }, pre: b2.slice(0, m.index), rest: b2.slice(m.index + m[0].length) };
    if ((m = b2.match(/(?:^|\.\s+|^\s*you may )play a non-(\{\w+\}) unit from your hand for free\.?((?:\s*Deal damage to your base equal to its cost\.?)?)/i))) return { k: 'discwin', txt: m[0], f: { t: 'Unit', notAs: ASPI[m[1].slice(1, -1)] }, n: 99, left: 1, until: 'turn', riders: { basecost: !!m[2].trim() }, pre: b2.slice(0, m.index), rest: b2.slice(m.index + m[0].length) }; }
  if ((m = body.match(/play a card from your hand, ignoring 1 of its\s*\{vigilance\},\s*\{command\},\s*\{aggression\},? or\s*\{cunning\}\s*aspect penalties\.?/i))) return { k: 'discwin', txt: m[0], f: { ign1: ['Vigilance', 'Command', 'Aggression', 'Cunning'] }, n: 0, left: 1, until: 'turn', riders: {}, pre: body.slice(0, m.index), rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/play a unit that costs (\d+) resources or less from your hand\.\s*Give it (\w+) for this phase\.?/i))) return { k: 'discwin', txt: m[0], f: { t: 'Unit', max: +m[1] }, n: 0, left: 1, until: 'turn', riders: { kw: m[2].charAt(0) + m[2].slice(1).toLowerCase() }, pre: body.slice(0, m.index), rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/play an? ((?:\{\w+\}\s*)?[A-Za-z ]*?(?:unit|event|upgrade|card))( that costs (\d+) or more)? from your hand(?: using (Piloting))?(?: on [^.]+?)?\.\s*It costs\s*\{cost_(\d+)\}\s*less(?: for each friendly leader unit)?\.?((?:\s*(?:Deal \d+ damage to it|Give a Weakness token to it|Then, defeat it|It enters play ready)[^.]*\.)*)/i))) {
    const w = m[1].trim(), f = {}; const as = w.match(/\{(\w+)\}/); if (as) f.as = ASPI[as[1]];
    f.t = /unit/i.test(w) ? 'Unit' : /event/i.test(w) ? 'Event' : /upgrade/i.test(w) ? 'Upgrade' : null; const trs = w.replace(/\{\w+\}/g, '').replace(/\b(unit|event|upgrade|card|or|an?)\b/gi, ' ').trim().split(/\s+/).filter(Boolean).reduce(trJoin, []);
    if (trs.length) f.tr = /^(Capital Ship)$/i.test(trs.join(' ')) ? ['Capital Ship'] : trs; if (m[3]) f.min = +m[3]; if (m[4]) f.pilot = true;
    const rd = m[6] || ''; const xr = readRiders(body.slice(m.index + m[0].length)); m[0] += body.slice(m.index + m[0].length, m.index + m[0].length + xr.used); return { k: 'discwin', txt: m[0], f, n: +m[5], left: 1, until: 'turn', perLeader: /for each friendly leader unit/i.test(m[0]), riders: { dmg: +(rd.match(/Deal (\d+) damage to it/i)?.[1] || 0), weak: /Weakness/i.test(rd), defeat: /defeat it/i.test(rd), ready: /enters play ready/i.test(rd), ...xr.r }, pre: body.slice(0, m.index), rest: body.slice(m.index + m[0].length) }; }
  if ((m = body.match(/(?:^|\.\s+|^\s*you may )play an? ((?:\{\w+\}\s*)?[A-Za-z ]*?(?:unit|event|upgrade|card))( that costs (\d+) or less)? from your hand\.?/i)) && !/It costs|costs? \{cost/i.test(body.slice(m.index + m[0].length, m.index + m[0].length + 40))) {
    const w = m[1].trim(), f = {}; const as = w.match(/\{(\w+)\}/); if (as) f.as = ASPI[as[1]]; f.t = /unit/i.test(w) ? 'Unit' : /event/i.test(w) ? 'Event' : /upgrade/i.test(w) ? 'Upgrade' : null; if (m[3]) f.max = +m[3];
    const trs = w.replace(/\{\w+\}/g, '').replace(/\b(unit|event|upgrade|card|or|an?)\b/gi, ' ').trim().split(/\s+/).filter(Boolean).reduce(trJoin, []); if (trs.length) f.tr = trs;
    let tail = body.slice(m.index + m[0].length), txt = m[0], kw = null; { const pc = tail.match(/^\s*\(paying its cost\)\.?/i); if (pc) { txt += pc[0]; tail = tail.slice(pc[0].length); } } const km = tail.match(/^\s*(?:It gains|Give it) (Ambush|Sentinel|Hidden|Overwhelm|Grit|Saboteur|Shielded|Raid \d+|Restore \d+|Exploit \d+) for this phase\.?/i); if (km) { kw = km[1]; txt += km[0]; tail = tail.slice(km[0].length); }
    const xr = readRiders(tail); txt += tail.slice(0, xr.used); const rd = tail.slice(0, xr.used);
    return { k: 'discwin', txt: txt.replace(/^\.\s+/, ''), f, n: 0, left: 1, until: 'turn', riders: { ...(kw ? { kw } : {}), ready: /enters play ready/i.test(rd), ...xr.r }, pre: body.slice(0, m.index), rest: tail.slice(xr.used) }; }
  if ((m = body.match(/The next non-\{heroism\}, ?non-\{villainy\}\s*card you play this phase costs?\s*\{cost_(\d+)\}\s*less\.?/i))) return { k: 'discwin', txt: m[0], f: { neutral: true }, n: +m[1], left: 1, until: 'phase', riders: {}, pre: body.slice(0, m.index), rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/(?:you may )?play an?\s*((?:\{\w+\}\s*)?(?:non-Vehicle )?unit) from your hand(?: that shares an? (keyword|Trait) with [^.]+?)?\.\s*It costs\s*\{cost_(\d+)\}\s*less(?: for each arena in which you control the most units)?\.?/i))) { const f = { t: 'Unit' }; const as = m[1].match(/\{(\w+)\}/); if (as) f.as = ASPI[as[1]]; if (/non-Vehicle/i.test(m[1])) f.nonVeh = true; if (m[2]) f.share = m[2].toLowerCase();
    return { k: 'discwin', txt: m[0], f, n: +m[3], perArena: /each arena/i.test(m[0]), left: 1, until: 'turn', riders: {}, pre: body.slice(0, m.index), rest: body.slice(m.index + m[0].length) }; }
  if ((m = body.match(/(?:the next|each of the next (\d+)) (?:([A-Za-z]+) )?(unit|event|card)s? you play this phase costs?\s*\{cost_(\d+)\}\s*less(?: if it shares an? (keyword|trait) with a friendly unit)?\.?/i))) { const f = {}; if (m[3] !== 'card') f.t = m[3] === 'unit' ? 'Unit' : 'Event'; if (m[2]) f.tr = [m[2]]; if (m[5]) f.share = /trait/i.test(m[5]) ? 'trait' : 'kw';
    return { k: 'discwin', txt: m[0], f, n: +m[4], left: +(m[1] || 1), until: 'phase', riders: {}, pre: body.slice(0, m.index), rest: body.slice(m.index + m[0].length) }; }
  return null; }
function openDiscWin(sid, e, srcName) {
  const pre = String(e.pre || ''); let m;
  if ((m = pre.match(/If a friendly ((?:[A-Za-z]+ )?)unit was defeated this phase/i))) { const t = m[1].trim(); if (!defeatedThisPhase().some(x => x.s === sid && (!t || x.tr.includes(t)))) { announce(`${srcName}: no friendly ${t ? t + ' ' : ''}unit was defeated this phase, so nothing happens`); return; } }
  if (/If you control exactly one unit/i.test(pre) && ctlUnits(sid).length !== 1) { announce(`${srcName}: you don't control exactly one unit, so nothing happens`); return; }
  const arenasWon = ['ground', 'space'].filter(a => { const mine = ctlUnits(sid).filter(u => u.x.z === a).length; return mine > 0 && opps(sid).every(o => unitsOf(o).filter(u => u.x.z === a).length < mine); }).length;
  const n = e.perArena ? e.n * arenasWon : e.n * (e.perLeader ? leaderUnits(sid) : 1);
  const id = 'w' + nk(); mp({ disc: { [id]: { s: sid, n, f: e.f, left: e.left, until: e.until, k: phaseKey(), src: srcName, riders: e.riders || {} } } });
  const what = `${e.f.tr ? e.f.tr.join('/') + ' ' : ''}${e.f.t ? e.f.t.toLowerCase() : 'card'}${e.f.max != null ? ` that costs ${e.f.max} or less` : ''}`;
  const how = [n ? `It costs ${n} less` : '', e.f.ign1 ? 'It ignores 1 of its Vigilance, Command, Aggression or Cunning aspect penalties' : '', e.riders?.kw ? `It gains ${e.riders.kw} for this phase` : ''].filter(Boolean).join('. ') || 'Pay its normal cost';
  if (e.until === 'turn') {
    if (isBot(sid)) { later(() => aiDiscPlay(sid, id)); return; }
    const any = zoneList(sid, 'hand').some(i => winMatch({ f: e.f }, def(inst(i)), i));
    announce(any ? `${srcName}: play a ${what} from your hand now. ${how}${n || e.f.ign1 ? ' (already in the Play button)' : ''}.` : `${srcName}: you have no ${what} in your hand to play`);
    if (!any) mp({ disc: { [id]: null } });
  }
}
function aiDiscPlay(sid, id) { const w = GAME.meta.disc?.[id]; if (!w) return; const ready = readyPay(sid).length;
  const opts = zoneList(sid, 'hand').filter(i => winMatch(w, def(inst(i)), i)).map(i => ({ i, c: costOf(sid, def(inst(i)), i) })).filter(o => o.c <= ready && def(inst(o.i)).t === 'Unit').sort((a, b) => (def(inst(b.i)).c || 0) - (def(inst(a.i)).c || 0));
  if (!opts.length) { mp({ disc: { [id]: null } }); return; } withSeat(sid, () => playCard(opts[0].i, opts[0].c)); }
// after a card is played from hand: use up matching windows and apply their riders ("Deal 2 damage to it", "Give a Weakness token to it", "enters play ready", "Then, defeat it")
function useDiscWins(sid, iid, c) { const ws = openWins(sid).filter(w => winMatch(w, c)); if (!ws.length) return;
  const patch = {}; let rd = {}; for (const w of ws) { patch[w.id] = w.left > 1 ? { left: w.left - 1 } : null; rd = { ...rd, ...(w.riders || {}) }; } mp({ disc: patch });
  if (rd.kw) { const x0 = inst(iid); if (x0) setCard(iid, { pkw: `${phaseKey()}|${rd.kw}` }); }
  if (rd.credamb && (GAME.seats[sid].credits || 0) > 0) later(() => { if (inst(iid)) fire([{ src: iid, n: ws[0].src, lab: 'Use a Credit?', body: `Defeat a Credit token to pay 1 of ${cname(iid)}’s cost? If you do, it gains Ambush for this phase.`, fx: { k: 'ask2', type: 'credamb', A: sid, card: iid, yl: 'Defeat a Credit (+Ambush)', nl: 'No' } }], sid); });
  later(() => { const x = inst(iid); if (!x || !['ground', 'space'].includes(x.z)) return; if (rd.kw === 'Ambush' && !hasKw(BY[x.c] || {}, 'Ambush')) fire([{ src: iid, n: cname(iid), lab: 'Ambush', body: 'You may ready this unit and attack an enemy unit with it.' }], ctrlOf({ sid: iid.split('-')[0], x })); applyRiders(iid, rd, ws[0].src, sid); });
}

// ---- text effects we can resolve automatically ----
const FX = [
  { k: 'dmgunit', re: /Deal (\d+) damage to an? (?:enemy |ground |space |non-leader )*unit/ },
  { k: 'dmgbase', re: /Deal (\d+) damage to (a|each enemy|an enemy) base/ },
  { k: 'defeatn', re: /Defeat an? (?:enemy )?(?:non-leader )?unit with (\d+) or less/ },
  { k: 'defeat', re: /^Defeat an? (?:enemy )?non-leader unit\.?$/m },
  { k: 'draw', re: /^Draw (\d+|a) cards?/m },
  { k: 'heal', re: /Heal (\d+) damage from (?:a|your) base/ },
];
function effectOf(text) { for (const f of FX) { const m = (text || '').match(f.re); if (m) return { k: f.k, n: m[1] === 'a' ? 1 : +m[1], each: m[2] === 'each enemy' }; } return null; }
function whenPlayed(c) { const m = (c.tx || '').match(/When Played:([^\n]*)/); return m ? effectOf(m[1].replace(/^\s*(?:You may )?/, '')) : null; }
function enemyUnits(sid) { return opps(sid).flatMap(o => unitsOf(o)); }
// Best target and value for an effect. Returns {v, t} (t = target iid or seat), or null.
function planFx(sid, fx) {
  if (!fx) return null;
  if (fx.k === 'dmgunit') {
    let best = null; for (const u of enemyUnits(sid)) { if (hiddenNow(u.x)) continue; const s = stats(u.iid); const v = u.x.sh ? 1.5 : fx.n >= s.rem ? unitVal(u.iid) + 2 : fx.n * 0.4; if (!best || v > best.v) best = { v, t: u.iid }; } return best;
  }
  if (fx.k === 'dmgbase') { if (fx.each) return { v: opps(sid).reduce((a, o) => a + fx.n * baseW(o, sid), 0), t: 'each' }; let best = null; for (const o of opps(sid)) { const v = fx.n * baseW(o, sid) + lethalBonus(o, sid, fx.n); if (!best || v > best.v) best = { v, t: o }; } return best; }
  if (fx.k === 'defeatn' || fx.k === 'defeat') {
    let best = null; for (const u of enemyUnits(sid)) { if (isLdrU(u.iid, u.x) || u.x.tok && false) continue; if (fx.k === 'defeatn' && stats(u.iid).rem > fx.n) continue; const v = unitVal(u.iid) + 2; if (!best || v > best.v) best = { v, t: u.iid }; } return best;
  }
  if (fx.k === 'draw') return { v: fx.n * 1.8, t: sid };
  if (fx.k === 'heal') { const d = inst(baseOf(sid))?.d || 0; return d ? { v: Math.min(fx.n, d) * (0.6 + (1 - baseRem(sid) / baseMax(sid))), t: sid } : null; }
  return null;
}
function applyFx(sid, fx, plan, src) {
  if (!fx || !plan) return;
  if (fx.k === 'dmgunit') { damage(plan.t, fx.n, src); log(`${src} deals ${fx.n} damage to ${cname(plan.t)}`); later(() => { const x = inst(plan.t); if (inPlay(x) && hpDead(plan.t)) defeat(plan.t); }); }
  else if (fx.k === 'dmgbase') { for (const o of plan.t === 'each' ? opps(sid) : [plan.t]) { const b = baseOf(o); if (b) damage(b, fx.n); log(`${src} deals ${fx.n} damage to ${seatName(o)}’s base`); } }
  else if (fx.k === 'defeatn' || fx.k === 'defeat') { log(`${src} defeats ${cname(plan.t)}`); defeat(plan.t); }
  else if (fx.k === 'draw') { draw(sid, fx.n); log(`${seatName(sid)} draws ${fx.n}`); }
  else if (fx.k === 'heal') { const b = baseOf(sid); setCard(b, { d: Math.max(0, (inst(b).d || 0) - fx.n) }); log(`${seatName(sid)} heals ${fx.n} from their base`); }
}
const later = f => setTimeout(() => { if (GAME) f(); }, 60);

// ===================== card triggers =====================
// Reads each card's timing abilities ("When Played:", "On Attack:", "When Defeated:", "When Attack Ends:", "When Deployed:", "On Defense:" …)
// and fires them at the right moment. A human player gets a prompt that must be resolved before play continues; bots resolve their own.
const TIMINGS = ['When Captured', 'When Played', 'On Attack', 'When Defeated', 'When Attack Ends', 'When Deployed', 'On Defense', 'When deployed as an upgrade', 'When played as a unit', 'When played as an upgrade'];
function withBullets(t, m) { let b = m[3].trim(); if (/:\s*$/.test(b)) { const after = t.slice(m.index + m[0].length).split('\n').slice(1); const bl = []; for (const l of after) { if (/^\s*•/.test(l)) bl.push(l.trim()); else if (bl.length) break; } if (bl.length) b += '\n' + bl.join('\n'); } return b; }
function abilitiesOf(text) {
  const out = []; const t = String(text || '').replace(/\u00a0/g, ' ');
  const re = /(^|\n|“|")\s*((?:[A-Z][A-Za-z0-9 '’{}\-]+?)(?:\s*\((?:including|before)[^)]*\))?(?:\/[A-Z][A-Za-z0-9 '’{}\-]+?)*):\s*([^\n”"]+)/g; let m;
  while ((m = re.exec(t))) { const labs = m[2].replace(/\s*\((?:including|before)[^)]*\)/g, '').split('/').map(s => s.trim()); if (labs.every(l => TIMINGS.some(T => T.toLowerCase() === l.toLowerCase()) || /^When |^On /.test(l))) { let body = withBullets(t, m); const end = m.index + m[0].length; if (/“[^”:]*$/.test(body) && t[end] === '”') { const line = t.slice(m.index + m[0].length - m[3].length).split('\n')[0]; body = line; } else if (m[1] !== '“' && m[1] !== '"' && t[end] === '"' && /^"(?:When|On) [A-Za-z ]+" abilit/.test(t.slice(end))) { body = t.slice(m.index + m[0].length - m[3].length).split('\n')[0]; } out.push({ labs, body, gained: m[1] === '“' || m[1] === '"' }); } else re.lastIndex = m.index + m[0].indexOf(':') + 1; }
  return out;
}
const labIs = (labs, t) => labs.some(l => l.toLowerCase() === t.toLowerCase() || (/^when attack or defense ends$/i.test(l) && /^when (attack|defense) ends$/i.test(t)));
// abilities with this timing on a card in play: its own text, plus abilities its upgrades give it ("Attached unit gains: “On Attack: …”")
function timedAbilities(iid, timing) {
  const x = inst(iid); if (!x) return []; const d = def(x); const out = [];
  if (/^When Defeated$/i.test(timing) && pvUnitX(x) && pvAny(/^Each unit loses all "When Defeated" abilities$/)) return [];
  for (const a of abilitiesOf(d.tx)) if (!a.gained && (labIs(a.labs, timing) || (timing === 'When Played' && ['ground', 'space'].includes(x.z) && labIs(a.labs, 'When played as a unit')))) out.push({ src: iid, n: d.n, lab: timing, body: a.body });
  if (d.noab && pvCondOn(x)) for (const u of attachedTo(iid)) if (/loses all other abilities/.test(def(u.x).tx || '')) for (const a of abilitiesOf(def(u.x).tx)) if (labIs(a.labs, timing)) out.push({ src: iid, via: u.iid, n: `${d.n} (from ${def(u.x).n})`, lab: timing, body: a.body });
  if (x.gta && GAME.meta.patk?.a === iid && !d.noab) for (const a of abilitiesOf(x.gta)) if (labIs(a.labs, timing)) out.push({ src: iid, n: `${d.n} (from ${x.gtn || 'an event'})`, lab: timing, body: a.body });
  if (x.gtx && x.gtk === phaseKey() && !d.noab) for (const a of abilitiesOf(x.gtx)) if (labIs(a.labs, timing)) out.push({ src: iid, n: `${d.n} (gained this phase)`, lab: timing, body: a.body });
  if (['ground', 'space'].includes(x.z) && !d.noab) for (const u of attachedTo(iid)) { const ud = def(u.x); if (!attachCondOk(ud.tx, d)) continue; for (const a of abilitiesOf(ud.tx)) if (a.gained && labIs(a.labs, timing)) out.push({ src: iid, via: u.iid, n: `${d.n} (from ${ud.n})`, lab: timing, body: a.body }); }
  if (pvUnitX(x) && !d.noab) for (const g of auraAbilities(iid)) for (const a of abilitiesOf(g.tx)) if (labIs(a.labs, timing)) out.push({ src: iid, via: g.src, n: `${d.n} (from ${g.n})`, lab: timing, body: a.body });
  return out;
}
// abilities another unit in play gives this one ("Each other friendly unit gains: “When Defeated: …”")
function auraAbilities(iid) {
  const out = []; for (const o of allCards()) { if (!pvUnit(o)) continue; const tx = def(o.x).tx || ''; if (!/^Each [^\n:]*units? [^\n:]*gains:/m.test(tx) || noabOn(o.x)) continue;
    for (const m of tx.matchAll(/^Each ((?:[\w{}-]+ )*?)units? (?:gets \S+ and )?gains:\s*[“"]([^”"\n]+)[”"]/gm)) if (fxTargets({ k: 'buff', w: m[1].trim().toLowerCase() }, ctrlOf(o), o.iid).includes(iid)) out.push({ src: o.iid, n: def(o.x).n, tx: m[2] }); }
  return out;
}
function attachCondOk(tx, d) { const m = String(tx || '').match(/If attached unit is (?:an? )?([^,]+?), it gains/i); if (!m) return true;
  return m[1].replace(/\bunit\b/ig, '').split(/\s+or\s+/).some(w => { w = w.trim().replace(/^an?\s+/i, ''); const neg = /^non-\s*/i.test(w); w = w.replace(/^non-\s*/i, ''); const a = w.match(/^\{(\w+)\}$/); const has = a ? (d.as || []).includes(ASPI[a[1]]) : (d.tr || []).some(t => t.toLowerCase() === w.toLowerCase()) || (d.n || '').toLowerCase() === w.toLowerCase(); return neg ? !has : has; }); }
// ---- effects we can read, and who they can target ----
const TRAITW = "Vehicle|Trooper|Fighter|Creature|Force|Droid|Jedi|Clone|Sith|Mandalorian|Imperial|Rebel|Republic|Separatist|Underworld|Official|Spectre|Transport|Resistance|Pilot|Inquisitor|Bounty Hunter|Capital Ship|First Order|Wookiee|Ewok|Tusken|Jawa|Hutt|Speeder|Walker|Night|Gungan|Naboo|Twi'lek|Learner|Fringe|New Republic|Kaminoan|Innate";
const WORDS = `((?:enemy |friendly |other |another |different |ground |space |entered |non-leader |non-unique |unique |non-token |token |undamaged |damaged |unupgraded |upgraded |exhausted |ready |leader |(?:non-)?\\{\\w+\\}\\s*|(?:non-)?(?:${TRAITW}) )*)`;
const FX2 = [
  { k: 'dmg', re: new RegExp(`Deal (\\d+) damage to each of up to (\\d+) ${WORDS}units?( in this arena)?`, 'i'), harm: true, upto: true },
  { k: 'dmg', re: new RegExp(`Deal (\\d+) damage to (an?|another|each|each other) ${WORDS}units?( or (?:to )?(?:a )?base)?((?: with (\\d+) or (more|less) (remaining HP|power|HP)| that costs (\\d+) or less| in the same arena| in this arena| in the defending unit's arena| with a Bounty| the defending player controls| that player controls)?)`, 'i'), harm: true },
  { k: 'dmgref', re: /Deal (\d+) damage to (?:it|that unit|the same unit)\b/i, harm: true },
  { k: 'shieldref', re: /Give (an?|\d+) Shield tokens? to (?:it|that unit)\b/i },
  { k: 'expref', re: /Give (an?|\d+|two) Experience tokens? to (?:it|that unit)\b/i },
  { k: 'exhaustref', re: /Exhaust (?:it|that unit)\b/i, harm: true },
  { k: 'readyref', re: /Ready (?:it|that unit)\b/i },
  { k: 'buffref', re: /Give (?:it|that unit) ([+\-–]\d+)\/([+\-–]\d+) for this phase/i },
  { k: 'buffself', re: /(?:Give this unit|This unit gets) ([+\-–]\d+)\/([+\-–]\d+) for this phase/i },
  { k: 'dmgself', re: /Deal (\d+) damage to this unit/i, harm: true },
  { k: 'gainkw', re: new RegExp(`Give (an?|another|each|each other) ${WORDS}unit ((?:(?:Ambush|Grit|Hidden|Overwhelm|Saboteur|Sentinel|Shielded|Raid \\d+|Restore \\d+)(?:,? (?:and )?|\\s+)?)+)for this phase`, 'i') },
  { k: 'gainkw', re: new RegExp(`(An?|Another|Each other|Each) ${WORDS}units? gains? ((?:(?:Ambush|Grit|Hidden|Overwhelm|Saboteur|Sentinel|Shielded|Raid \\d+|Restore \\d+)(?:,? (?:and )?|\\s+)?)+)for this phase`, 'i') },
  { k: 'powdmg', re: new RegExp(`(?:This unit|he|she|it) deals damage equal to (?:his|her|its) power to (an?|another) ${WORDS}unit`, 'i'), harm: true },
  { k: 'powdmg', re: new RegExp(`Deal damage equal to this unit's power to (an?|another) ${WORDS}unit`, 'i'), harm: true },
  { k: 'exhself', re: /Exhaust this (?:unit|leader)\b/i },
  { k: 'resself', re: /Resource this (?:event|card)\b/i },
  { k: 'recur', re: /Return an? ((?:\{\w+\}\s*)?(?:[A-Za-z]+ )?)unit(?: that costs (\d+) or less)? from your discard pile to your hand/i },
  { k: 'exhaust', re: new RegExp(`Exhaust up to (\\d+) ${WORDS}units`, 'i'), harm: true, upto: true },
  { k: 'dmgbase', re: /Deal (\d+) damage to (a|each enemy|an enemy|each|your|this|the defending player['’]s|that player['’]s|their) base/i },
  { k: 'defeatn', re: new RegExp(`Defeat an? ${WORDS}unit with (\\d+) or less (remaining HP|power|HP|cost)`, 'i'), harm: true },
  { k: 'defeat', re: new RegExp(`Defeat (?:an? |(?=another ))${WORDS}unit(?! with)`, 'i'), harm: true },
  { k: 'draw', re: /Draw (\d+|a|two|three) cards?/i },
  { k: 'heal', re: /Heal (\d+) damage from (?:a|your|this) base/i },
  { k: 'readyself', re: /Ready this (?:unit|leader)\b/i },
  { k: 'arenaself', re: /move this unit to the (ground|space) arena/i },
  { k: 'arenamove', re: /Move an? ((?:enemy |friendly )?)(ground|space) unit to the (ground|space) arena/i },
  { k: 'healunit', re: new RegExp(`Heal up to (\\d+) damage from (an?|another) ${WORDS}unit`, 'i') },
  { k: 'healunit', re: new RegExp(`Heal (\\d+) damage from (an?|another|each) ${WORDS}unit`, 'i') },
  { k: 'healself', re: /Heal (\d+) damage from this unit/i },
  { k: 'shield', re: new RegExp(`Give (an?|\\d+) Shield tokens? to each of up to (\\d+) ${WORDS}units`, 'i'), upto: true },
  { k: 'exp', re: new RegExp(`Give (an?|\\d+) Experience tokens? to each of up to (\\d+) ${WORDS}units`, 'i'), upto: true },
  { k: 'shield', re: new RegExp(`Give (an?|\\d+) Shield tokens? to (an?|another|each) ${WORDS}unit`, 'i') },
  { k: 'shieldself', re: /Give (an?|\d+) Shield tokens? to (?:this unit|him|her)\b/i },
  { k: 'exp', re: new RegExp(`Give (an?|\\d+|two) Experience tokens? to (an?|another|each) ${WORDS}unit`, 'i') },
  { k: 'expself', re: /Give (an?|\d+|two) Experience tokens? to (?:this unit|him|her)\b/i },
  { k: 'exhaust', re: new RegExp(`Exhaust (an?|another|each|all) ${WORDS}units?`, 'i'), harm: true },
  { k: 'defeat', re: new RegExp(`Defeat (all|each) ${WORDS}units?`, 'i'), harm: true, all: true },
  { k: 'weak', re: new RegExp(`Give a Weakness token to (an?|another|each) ${WORDS}units?`, 'i'), harm: true },
  { k: 'ready', re: new RegExp(`Ready (an?|another) ${WORDS}unit`, 'i') },
  { k: 'readyres', re: /Ready (a|\d+|up to \d+) resources?/i },
  { k: 'buff', re: new RegExp(`Give (an?|another|each) ${WORDS}unit ([+\\-–]\\d+)\\/([+\\-–]\\d+) for this phase`, 'i') },
  { k: 'bounce', re: new RegExp(`Return (?:an?|another) ${WORDS}unit(?: (?:with|that costs) (\\d+) or less( power| cost| HP)?)? to its owner's hand`, 'i'), harm: true },
  { k: 'token', re: /Create (an?|\d+|two|three) (TIE Fighter|X-Wing|Battle Droid|Clone Trooper|Spy|Beast|Mandalorian)s? tokens?/i },
];
const NUMW = { a: 1, an: 1, two: 2, three: 3 };
const num = s => NUMW[String(s).toLowerCase()] ?? (+String(s).replace(/\D/g, '') || 1);
function readFx(body) {
  if (/^\s*Then, /i.test(body || '')) { let q = null; try { q = readFx1b(body); } catch { } if (q) return q; const r = String(body).replace(/^\s*Then,\s*/i, ''); return readFx1b(r.charAt(0).toUpperCase() + r.slice(1)); }
  return readFx1b(body); }
function readFx1b(body) {
  const e = readFxS(body); if (!e || !e.txt || !e.pre) return e; const b = String(body || ''); const i = b.indexOf(e.txt); const pre = i > 0 ? b.slice(0, i) : '';
  if (!/[a-z]{3}[^.]*(?:\.\s|\n)/i.test(pre.replace(/\([^)]*\)/g, ' ')) || /^\s*(?:if|when|while|for|choose|exploit)\b/i.test(pre)) return e;
  let best = null; for (const m of pre.matchAll(/\.\s+|\n+/g)) { const c = m.index + m[0].length, head = b.slice(0, c).trim(); let h = null; try { h = readFxS(head) || (/^you may /i.test(head) ? readFxS(head.replace(/^you may /i, '')) : null); } catch { } if (h && !/[a-z]{3}/i.test(String(h.pre || '').replace(/you may/i, '')) && !/[a-z]{3}/i.test(String(h.rest || ''))) best = { h, c }; }
  if (!best) return e; const tl = b.slice(best.c).trim(); return { ...best.h, rest: ' ' + tl.charAt(0).toUpperCase() + tl.slice(1) }; }
function readFxS(body) { body = String(body || '').replace(/(return (?:an?|another) [^.]*?unit) (that costs the same as the (?:discarded|revealed|played) (?:card|unit)) (to its owner['’]s hand)/i, '$1 $3 $2').replace(/^\s*also,?\s+/i, '').replace(/^\s*give (the defending unit|the attacking unit|this unit) ([+\-–]\d+\/[+\-–]\d+) for this attack/i, (w, u, v) => `${u.charAt(0).toUpperCase() + u.slice(1)} gets ${v} for this attack`).replace(/^\s*Play only as your first action in the action phase\.\s*\n?/i, '').replace(/^\s*(?:If|While) [^\n]*?, this (?:unit|event|upgrade|card) costs\s*\{cost_\d+\}\s*less to play\.?\s*\n/i, '').replace(/^(\s*(?:you may )?give) this unit (an?|\d+) (\w+) tokens?/i, (w, g, n, k) => `${g} ${n} ${k} token${/^\d+$/.test(n) && n !== '1' ? 's' : ''} to this unit`).replace(/\s*\(reveal (?:a card|cards) from your hand[^)]*\)/gi, '').replace(/\s*\n?\s*Smuggle \[[^\]]*\](?:\s*\([^)]*\))?\s*$/, '').replace(/\s*\n\s*When this event is discarded from your hand or deck:[\s\S]*$/i, '').replace(/\u00a0/g, ' ').replace(/non[–—]leader/gi, 'non-leader').replace(/\s*\bPlot\b(?:\s*\([^)]*\))?\s*$/, '').replace(/\s*Use this ability only once each (?:phase|round)\.?\s*$/i, '').replace(/\s*(?:Use this ability no more than \d+ times each game|Only opponents may use this ability)\.?\s*$/i, ''); { let D = null; try { D = readDiv(body); } catch (x) { } if (D) return D; } { let Z = null; try { Z = readZone(body); } catch (x) { } if (Z) return multHook(Z); } { let O = null; try { O = readOne(body); } catch (x) { } if (O) return multHook(O); } { const L0 = /^\s*give an enemy unit [+\-–]\d+\/[+\-–]\d+ for this phase\.\s*if [^,]+, give that enemy unit [+\-–]\d+\/[+\-–]\d+ for this phase instead|^\s*(?:you may )?attack with (?:him|her)\.\s*for this attack, (?:he|she) gains/i.test(body) ? readLast(body) : null; if (L0) return L0; } const e = readFx1(body); const nop = s => !/\S/.test(String(s || '').replace(/^\s*you may\s*/i, ''));
  try { sufApply(e); } catch { }
  if (e && nop(e.pre) && /^\s*for (each|every) /i.test(e.rest || '')) { const mm = readFxMult(String(body || '').replace(/[’]/g, "'").replace(/\s*\([^)]*\)/g, '').replace(/\s+\./g, '.').replace(/^\s*you may\s+/i, '')); if (mm) return mm; }
  multHook(e);
  if (false) { const fm = String(e.rest || '').replace(/[’]/g, "'").match(/^\s*for (each|every)\s*([^.]+?)\.(\s[\s\S]*)?$/i); if (fm && !/^(?:of its|opponent|card with)/i.test(fm[2])) { e.mult = (/every/i.test(fm[1]) ? 'every ' : '') + fm[2].replace(/(\w)\{/g, '$1 {').replace(/\}(?=\w)/g, '} '); e.txt = (e.txt || '') + ' for each ' + fm[2]; e.rest = fm[3] || ''; } }
  if (e && nop(e.pre)) return e;
  if (e && e.pre) { const pre2 = ['disclose', 'useforce', 'revh', 'dtok'].includes(e.k) ? String(e.pre).replace(/\s*you may\s*$/i, '') : String(e.pre); if (/\.\s*$/.test(pre2) && !/^\s*(?:if|when|while|for this)\b/i.test(pre2)) { try { const p = readFx(pre2); if (p && nop(p.pre) && !/[a-z]/i.test(p.rest || '')) { p.rest = ' ' + String(body).slice(pre2.length); return p; } } catch { } } }
  { let l = null; try { l = readLast(body); } catch (x) { } if (l) return l; } let a = null; try { a = readFxAlt(String(body || '')); } catch { } if (a && nop(a.pre)) return a; if (!e && !a) { try { const mm = String(body).match(/^([\s\S]*?\bunits?)\b(\s+(?:with|that|without|in)\b[\s\S]*)$/i); if (mm) { const h = readFx1(mm[1] + '.'); if (h && nop(h.pre) && !/[a-z]/i.test(h.rest || '')) { h.rest = mm[2]; sufApply(h); if (!/^\s*(with|that|without|in)\b/i.test(h.rest || '')) return h; } } } catch { } } return e || a; }
const FLT_RE = /\b(units?)( that costs (\d+) or (less|more)| with (\d+) or (less|more) (power|remaining HP|HP)| with less power than (?:this unit|it|him|her)| with less remaining HP than this unit's power| with more power than (?:this unit|it)| with a Weakness token on it| with 0 power| with less power than a friendly unit| that attacked (?:your base )?this phase| that costs the same as or less than [^.]+?| you played this phase)(?=[\s.,;]|$)/i;
function multHook(e) { if (e && !e.mult && MULTK.includes(e.k) && !(/^\s*\.?\s*For (?:each|every) [^.]*, /.test(String(e.rest || '')))) { const fm = String(e.rest || '').replace(/[’]/g, "'").match(/^\s*for (each|every)\s*([^.]+?)\.(\s[\s\S]*)?$/i); if (fm && !/^(?:of its|opponent|card with)/i.test(fm[2])) { e.mult = (/every/i.test(fm[1]) ? 'every ' : '') + fm[2].replace(/(\w)\{/g, '$1 {').replace(/\}(?=\w)/g, '} '); e.txt = (e.txt || '') + ' for each ' + fm[2]; e.rest = fm[3] || ''; } } return e; }
const MULTK = ['discwin', 'exp', 'expself', 'expref', 'adv', 'advref', 'dmg', 'dmgself', 'dmgbase', 'dmgdef', 'heal', 'healunit', 'healself', 'draw', 'token', 'credit', 'buffself', 'buff', 'shield', 'shieldself', 'mill'];
function readFxMult(body) { const m = String(body || '').match(/^([^.]*?) for (each|every) ([^.]+?)\.(\s[\s\S]*)?$/i); if (!m || (/this way/i.test(m[3]) && !GAME?.meta?.tw)) return null; const q = (/every/i.test(m[2]) ? 'every ' : '') + m[3]; if (!cntOk(q)) return null;
  const e = readFx1(m[1] + '.'); if (!e || !['exp', 'expself', 'adv', 'dmg', 'dmgself', 'dmgbase', 'heal', 'healunit', 'healself', 'draw', 'token', 'credit', 'buffself', 'buff', 'shield', 'shieldself'].includes(e.k)) return null; e.mult = q; e.txt = m[0].replace(/\.$/, ''); e.rest = m[4] || ''; return e; }
function readFxAlt(body) { const r0 = readFxAlt0(body); try { return sufApply(r0); } catch { return r0; } }
function readFxAlt0(body) { { const mm = readFxMult(String(body || '').replace(/[’]/g, "'").replace(/\s*\([^)]*\)/g, '').replace(/\s+\./g, '.')); if (mm) return mm; } let b = body.replace(/\s*\((?!under your control)[^)]*\)/g, '').replace(/\s+\./g, '.').replace(/[’]/g, "'").replace(/(\w)\{/g, '$1 {').replace(/\}(?=\w)/g, '} ');
  let e = b !== body ? readFx1(b) : null; if (e) return e;
  const flt = {}; let m;
  if ((m = b.match(/^\s*(?:you may )?choose (an?|another) ([^.]*?unit)\.\s*([^.]*?)\b(it|that unit|the chosen unit)\b([^.]*\.?)([\s\S]*)$/i)) && !/\b(while|for each|unless)\b/i.test(m[3] + m[5])) { const e2 = readFx1(`${m[3]}${m[1]} ${m[2]}${m[5]}${m[6]}`.replace(/^\s*\w/, c => c.toUpperCase())); if (e2) return e2; }
  if ((m = b.match(/\b(an?|another|each|each other) ((?:friendly |enemy |other |non-leader |ground |space )*)([A-Z][a-z]+) or ([A-Z][a-z]+) unit/))) { flt.tor = [m[3], m[4]]; b = b.replace(m[0], `${m[1]} ${m[2]}unit`); }
  if ((m = b.match(FLT_RE))) { const f = m[2].trim(); b = b.replace(m[0], m[1]);
    let q; if ((q = f.match(/^that costs (\d+) or (less|more)$/i))) flt.cost = [+q[1], q[2]]; else if ((q = f.match(/^with (\d+) or (less|more) (power|remaining HP|HP)$/i))) flt[/power/i.test(q[3]) ? 'pow' : 'hp'] = [+q[1], q[2]];
    else if (/less power than a friendly unit/i.test(f)) flt.lpf = 1; else if (/less power than/i.test(f)) flt.lpow = 1; else if (/less remaining HP than this unit's power/i.test(f)) flt.lhp = 1; else if (/more power than/i.test(f)) flt.mpow = 1; else if (/Weakness/i.test(f)) flt.weak = 1; else if (/0 power/i.test(f)) flt.pow = [0, 'less']; else if (/attacked/i.test(f)) flt.atk = /your base/i.test(f) ? 'base' : 1; else if (/you played this phase/i.test(f)) flt.played = 1; else return null; }
  let refAt = false; if (/\battached unit\b/i.test(b) && !/\bIf attached unit\b/i.test(b)) { b = b.replace(/\b(?:to |from )?attached unit\b/i, x => /^to /i.test(x) ? 'to it' : /^from /i.test(x) ? 'from it' : 'it'); refAt = true; }
  if (!Object.keys(flt).length && !refAt) return b !== body ? readFx1(b) : null;
  e = readFx1(b); if (!e) return null;
  if (Object.keys(flt).length) { if (!needsTarget(e) && !e.each) return null; e.flt = flt; }
  if (refAt) { if (!e.ref) return null; e.refAt = true; e.txt = String(e.txt || '').replace(/\b(to |from )?it\b/i, (x, p) => (p || '') + 'attached unit'); }
  return e; }
// target filters written after "a unit" that the main reader leaves in e.rest ("that costs 3 or less", "with Sentinel", "or base" …)
const SUF_KW = 'Sentinel|Hidden|Shielded|Raid|Overwhelm|Ambush|Saboteur|Grit|Restore|Bounty|Smuggle|Coordinate|Exploit|Piloting';
function srcArena(src) { const sx = src && inst(src); if (!sx) return null; if (['ground', 'space'].includes(sx.z)) return sx.z; if (sx.z === 'up' && inst(sx.at) && ['ground', 'space'].includes(inst(sx.at).z)) return inst(sx.at).z; return null; }
function sufFlt(rest) { const r = String(rest || '').replace(/[’]/g, "'"); const f = {}; let m, used = 0, orBase = false;
  const T = [
    [/^\s*that (?:each )?costs? (\d+) or (less|more)/i, m => { f.cost = [+m[1], m[2].toLowerCase()]; }],
    [/^\s*with (\d+) or (less|more) (power|remaining HP|HP)/i, m => { f[/power/i.test(m[3]) ? 'pow' : 'hp'] = [+m[1], m[2].toLowerCase()]; }],
    [/^\s*without an? (Shield|Experience|Weakness|Advantage) tokens? on (?:it|them)/i, m => { f.noTok = m[1].toLowerCase(); }],
    [/^\s*with an? (Shield|Experience|Weakness|Advantage) token on it/i, m => { f.hasTok = m[1].toLowerCase(); }],
    [/^\s*with a token upgrade on it/i, () => { f.anyTok = 1; }],
    [/^\s*that attacked this phase/i, () => { f.atk = 1; }],
    [/^\s*that dealt damage to a base this phase/i, () => { f.bdk = 1; }],
    [/^\s*that was damaged this phase/i, () => { f.dmgk = 1; }],
    [/^\s*that didn't attack or enter play this phase/i, () => { f.natk = 1; }],
    [/^\s*you played this phase/i, () => { f.played = 1; }],
    [/^\s*that (?:opponent|player) controls/i, () => { f.thatOpp = 1; }],
    [/^\s*in a different arena/i, () => { f.difAr = 1; }],
    [/^\s*in (?:this|this unit's|attached unit's|its) arena/i, () => { f.sameAr = 'src'; }],
    [/^\s*in the same arena(?! as the attacker)/i, () => { f.sameAr = CREF && inst(CREF) && ['ground', 'space'].includes(inst(CREF).z) ? 'c:' + CREF : CREF && GAME.meta.lastAr?.iid === CREF ? 'z:' + GAME.meta.lastAr.z : CREF && inst(CREF) ? 'c:' + CREF : 'src'; }],
    [/^\s*in the same arena as the attacker/i, () => { f.sameAr = 'atk'; }],
    [new RegExp(`^\\s*with (${SUF_KW})\\b`, 'i'), m => { f.kw = m[1][0].toUpperCase() + m[1].slice(1).toLowerCase(); }],
    [/^\s*with one or more keywords/i, () => { f.anyKw = 1; }],
    [/^\s*that costs the same as or less than (?:the played unit|the card you played|the discarded card|that unit|it)/i, () => { const c = CREF && inst(CREF) ? def(inst(CREF)).c || 0 : (GAME.meta.tw?.ids?.[0] && inst(GAME.meta.tw.ids[0]) ? def(inst(GAME.meta.tw.ids[0])).c || 0 : null); if (c == null) throw 0; f.cost = [c, 'less']; }],
    [/^\s*that costs the same as or less than (?:the played unit|the card you played|that unit|it)/i, () => { const c = CREF && inst(CREF) ? def(inst(CREF)).c || 0 : null; if (c == null) throw 0; f.cost = [c, 'less']; }],
    [/^\s*that costs the same as (?:the played unit|that unit|it)/i, () => { const c = CREF && inst(CREF) ? def(inst(CREF)).c || 0 : null; if (c == null) throw 0; f.ceq = c; }],
    [/^\s*that costs the same as the discarded card/i, () => { const i = GAME.meta.tw?.ids?.[0]; if (!i || !inst(i)) throw 0; f.ceq = def(inst(i)).c || 0; }],
    [/^\s*that costs more than the discarded card/i, () => { const i = GAME.meta.tw?.ids?.[0]; if (!i || !inst(i)) throw 0; f.cost = [(def(inst(i)).c || 0) + 1, 'more']; }],
    [/^\s*that costs less than the amount of combat damage dealt to a base this attack/i, () => { const n = GAME.meta.lastpa?.cdb || 0; f.cost = [n - 1, 'less']; if (n < 1) f.none = 1; }],
    [/^\s*with power equal to or less than (?:the chosen unit|that enemy unit|that unit|it)/i, () => { if (!CREF || !inst(CREF)) throw 0; f.pow = [stats(CREF).p, 'less']; }],
    [/^\s*with power equal to or less than the number of upgrades on enemy units/i, () => { f.powUpE = 1; }],
    [/^\s*other than the attached unit/i, () => { f.notHost = 1; }],
    [/^\s*that shares a Trait with a friendly leader/i, () => { f.trLdr = 1; }],
    [/^\s*that isn't upgraded/i, () => { f.noUp = 1; }],
    [/^\s*or base\b/i, () => { orBase = true; }],
    [/^\s*if it's the only unit you control in its arena/i, () => { f.onlyAr = 1; }],
    [/^\s*with the same cost as the revealed unit/i, () => { const i = GAME.meta.rev; if (!i || !inst(i)) throw 0; f.ceq = def(inst(i)).c || 0; }],
    [/^\s*that attacked your base this phase/i, () => { f.atkMe = 1; }],
    [/^\s*damaged this way/i, () => { f.dtw = 1; }],
    [/^\s*that was played this phase/i, () => { f.played = 1; }],
    [/^\s*in its arena/i, () => { f.sameAr = CREF && inst(CREF) ? 'c:' + CREF : 'src'; }],
    [/^\s*with less power than (?:it|that unit)/i, () => { if (!CREF || !inst(CREF)) throw 0; f.pow = [stats(CREF).p - 1, 'less']; }],
    [/^\s*in play with the same name as the discarded card/i, () => { const i = GAME.meta.tw?.ids?.[0]; if (!i || !inst(i)) throw 0; f.name = def(inst(i)).n; }],
    [/^\s*that doesn't share an aspect with the disclosed card/i, () => { const ids = GAME.meta.disc0 || []; f.noAsp = [...new Set(ids.filter(i => inst(i)).flatMap(i => def(inst(i)).as || []))]; }],
    [/^\s*with cost equal to or less than the number of\s*\{villainy\}\s*aspect icons among friendly units/i, () => { f.villc = 1; }],
  ];
  let go = true; try { while (go) { go = false; const rr = r.slice(used); for (const [re, fn] of T) { if ((m = rr.match(re))) { fn(m); used += m[0].length; go = true; break; } } } } catch { return null; }
  if (!used) return null; return { f, used, orBase }; }
function sufApply(e) { if (e && e.rest && /^\s*(?:\([^)]*\))?\s*[.,;]?\s*$/.test(e.rest)) e.rest = ''; if (!e || !e.rest || !/^\s*(that|with|without|you played|in |or base|other than|if it's the only unit|damaged this way)/i.test(e.rest)) return e; if (!needsTarget(e) && !e.each && !['healunit', 'dmg', 'shield', 'exp', 'adv', 'weak', 'rnddmg'].includes(e.k)) return e;
  const q = sufFlt(e.rest); if (!q) return e; const rest = e.rest.slice(q.used); if (/^\s*[a-z]/.test(rest) && !/^\s*(and|then)\b/i.test(rest)) return e;
  e.flt = { ...(e.flt || {}), ...q.f }; if (q.orBase) e.orBase = true; e.txt = String(e.txt || '') + e.rest.slice(0, q.used); e.rest = rest.replace(/^\s*\.\s*/, ' '); if (!/\S/.test(e.rest)) e.rest = ''; return e; }
function fltOk(f, o, src) { const d = def(o.x), st = stats(o.iid), sx = src && inst(src) && ['ground', 'space'].includes(inst(src).z) ? stats(src) : null;
  if (f.tor && !f.tor.some(t => hasTraitW(d, t))) return false;
  if (f.cost && (f.cost[1] === 'less' ? (d.c || 0) > f.cost[0] : (d.c || 0) < f.cost[0])) return false;
  if (f.pow && (f.pow[1] === 'less' ? st.p > f.pow[0] : st.p < f.pow[0])) return false;
  if (f.hp && (f.hp[1] === 'less' ? st.rem > f.hp[0] : st.rem < f.hp[0])) return false;
  if (f.lpow && (!sx || st.p >= sx.p)) return false; if (f.mpow && (!sx || st.p <= sx.p)) return false; if (f.lhp && (!sx || st.rem >= sx.p)) return false;
  if (f.none) return false; if (f.ceq != null && (d.c || 0) !== f.ceq) return false;
  if (f.noTok && ((f.noTok === 'shield' ? o.x.sh : f.noTok === 'experience' ? o.x.xp : f.noTok === 'weakness' ? o.x.wk : o.x.adv) || 0) > 0) return false;
  if (f.hasTok && !(((f.hasTok === 'shield' ? o.x.sh : f.hasTok === 'experience' ? o.x.xp : f.hasTok === 'weakness' ? o.x.wk : o.x.adv) || 0) > 0)) return false;
  if (f.anyTok && !((o.x.sh || 0) + (o.x.xp || 0) + (o.x.wk || 0) + (o.x.adv || 0) > 0)) return false;
  if (f.bdk && o.x.bdk !== phaseKey()) return false; if (f.dmgk && o.x.dmgk !== phaseKey()) return false; if (f.natk && (o.x.atk === phaseKey() || o.x.ent === phaseKey() || (o.x.pr === GAME.meta.round && o.x.ent == null))) return false;
  if (f.thatOpp) { const lp = GAME.meta.lastpa; let ds = null; try { ds = defSeatOf(); } catch { } if (!ds && lp) ds = lp.bo || (lp.t ? (inst(lp.t)?.z === 'base' ? lp.t.split('-')[0] : ctrlOf({ sid: lp.t.split('-')[0], x: inst(lp.t) })) : null); if (!ds || ctrlOf(o) !== ds) return false; }
  if (f.difAr || f.sameAr) { const ar = String(f.sameAr || '').startsWith('z:') ? f.sameAr.slice(2) : f.sameAr === 'atk' ? inst(GAME.meta.patk?.a)?.z : String(f.sameAr || '').startsWith('c:') ? inst(f.sameAr.slice(2))?.z : srcArena(src); if (ar && (f.difAr ? o.x.z === ar : o.x.z !== ar)) return false; }
  if (f.kw && !hasKw(d, f.kw)) return false; if (f.anyKw && !kwOf(d).length) return false;
  if (f.powUpE) { const A = src ? ctrlOf({ sid: src.split('-')[0], x: inst(src) || {} }) : o.sid; const n = allCards().filter(u => u.x.z === 'up' && inst(u.x.at) && ctrlOf({ sid: u.x.at.split('-')[0], x: inst(u.x.at) }) !== A).length; if (st.p > n) return false; }
  if (f.notHost && src && inst(src)?.z === 'up' && inst(src).at === o.iid) return false;
  if (f.trLdr) { const A = src ? ctrlOf({ sid: src.split('-')[0], x: inst(src) || {} }) : o.sid; const lt = allCards().filter(u => ctrlOf(u) === A && (u.x.z === 'leader' || def(u.x).t === 'Leader')).flatMap(u => def(u.x).tr || []); if (!(d.tr || []).some(t => lt.includes(t))) return false; }
  if (f.dtw) { const tw = GAME.meta.tw; if (!tw || !(tw.ids || []).includes(o.iid)) return false; }
  if (f.atkMe) { const me = src ? zCtl(src) || src.split('-')[0] : GAME.meta.active; if (!Object.values(phT().at || {}).some(l => (l || []).some(a => a.iid === o.iid && a.bo === me))) return false; }
  if (f.onlyAr && ctlUnits(ctrlOf(o)).some(u => u.iid !== o.iid && u.x.z === o.x.z)) return false;
  if (f.noUp && attachedTo(o.iid).length) return false; if (f.name && d.n !== f.name) return false; if (f.noAsp && (d.as || []).some(a => f.noAsp.includes(a))) return false;
  if (f.villc) { const A = src ? ctrlOf({ sid: src.split('-')[0], x: inst(src) || {} }) : o.sid; const n = ctlUnits(A).reduce((q, u) => q + (def(u.x).as || []).filter(a => a === 'Villainy').length, 0); if ((d.c || 0) > n) return false; }
  if (f.weak && !(o.x.wk > 0)) return false; if (f.lpf && !ctlUnits(src ? ctrlOf({ sid: src.split('-')[0], x: inst(src) || {} }) : o.sid).some(u => u.iid !== o.iid && stats(u.iid).p > st.p)) return false; if (f.atk && !(o.x.atk === phaseKey())) return false; if (f.played && !(o.x.pr === GAME.meta.round && o.x.ent === phaseKey())) return false;
  return true; }
function readFx1(body) { const e = readFx0(body); const nop = s => !/\S/.test(String(s || '').replace(/^\s*you may\s*/i, ''));
  if (e && !nop(e.pre)) { const m = String(body).match(/^\s*(?:you may\s+)?(.+?\.)\s+((?:If you do|Then)\b[\s\S]*)$/i); if (m) { const e1 = readFx0(m[1]); if (e1 && nop(e1.pre) && !/[a-z]/i.test(e1.rest || '')) { e1.rest = ' ' + m[2]; return e1; } } }
  return e; }
function readFx0(body) {
  body = String(body || '').replace(/\u2011/g, '-').replace(/\b((?:friendly |enemy |other |another )*)unit that entered play this phase/gi, '$1entered unit');
  body = body.replace(/\u00a0/g, ' ').replace(/^(\s*)attack with 1 of them, even if it's exhausted\./i, "$1Attack with a friendly unit that entered play this phase, even if it's exhausted.").replace(/(damage to an? (?:[\w-]+ )*unit) and heal (\d+) damage from an? base/i, '$1. Heal $2 damage from a base')
    .replace(/(play an? [^.]*?from your discard pile)\s*(?:\(paying its cost\))?\s*(?:\.(?!\s*It costs)|and\s+(?=give|deal))/i, '$1. It costs {cost_0} less. ').replace(/(play an? [^.]*?) from your discard pile for free\.\s*(?!If)/i, '$1 from your discard pile. It costs {cost_99} less. ').replace(/(play an upgrade from your discard pile) on an? [^.]+?\.(\s*It costs)/i, '$1.$2')
    .replace(/(play a unit) with (\d+) or less power (from your hand)\s*(?:\(paying its cost\))?\s*and give it (\w+) for this phase/i, '$1 that costs 99 or less $3 [maxp$2]. Give it $4 for this phase').replace(/(play a unit from your hand)\.\s*Give it (\w+) for this phase/i, '$1. It gains $2 for this phase');
  body = body.replace(/\bExhaust any number of /i, 'Exhaust up to 99 ').replace(/\b(non-[\w]+), (non-[\w]+)\b/g, '$1 $2').replace(/owner’s/g, "owner's");
  body = body.replace(/^(\s*)Choose (an? (?:[\w{}-]+ )*?unit)\.\s*It gets ([+\-–]\d+\/[+\-–]\d+) for this phase\./i, '$1Give $2 $3 for this phase.');
  { const x = readExtra(body); if (x) return x; }
  body = body.replace(/^\s*Give an Experience or Shield token to a unit, or create a Credit token\.?/i, 'Choose one:\n• Give an Experience token to a unit.\n• Give a Shield token to a unit.\n• Create a Credit token.').replace(/^\s*Search your deck for (a card named [^,.]+), reveal it, and draw it\.?/i, 'Search the top 999 cards of your deck for $1, reveal it, and draw it.');
  if (/^\s*Attack with an? [^.]*unit\.\s*For this attack, it gets/i.test(body)) { const aw0 = readAttackWith(body); if (aw0) return aw0; }
  { const m = body.match(/^\s*(?:You may )?attack with (?:the )?attached unit\.?(\s*If it['’]s (?:the )?([^,]+), it deals its combat damage before the defending unit\.?)?/i); if (m) return { k: 'attackwith', att: true, firstIf: m[2] || '', txt: m[0].trim(), self: false, other: false, w: '', aspects: [], traits: [], costLe: null, exOk: false, entered: false, noBase: false, then: '', after: '', gta: '', fap: 0, bonus: { p: 0, ow: false, sab: false, rs: 0 }, pre: '', rest: body.slice(m.index + m[0].length) }; }
  { const ch = readChoose(body); if (ch) return ch; }
  { const pl = readPlayers(body); if (pl) return pl; }
  const pr = body.match(/play an?\s*(upgrade|unit|card with Plot|card using Smuggle|\{(\w+)\}\s*unit|card) from your resources(?: on (a unit that entered play this phase|an? entered unit|a friendly unit))?(?: \(paying its cost\))?(?:,? ignoring its\s*\{(\w+)\}\s*aspect penalties)?\.?(?:\s*It costs\s*\{cost_(\d+)\}\s*less\.?)?(?:\s*If you do, (?:you may )?resource (?:the top card of your deck|a card from your hand)\.?)?/i)
    || body.match(/play a (card using Smuggle)()()()\.\s*It costs\s*\{cost_(\d+)\}\s*less\./i);
  if (pr) { const kw = pr[1].toLowerCase(); return { k: 'playres', txt: pr[0], kind: /upgrade/.test(kw) ? 'upgrade' : /plot/.test(kw) ? 'plot' : /smuggle/.test(kw) ? 'smuggle' : /unit/.test(kw) ? 'unit' : 'any', aspect: pr[2] ? ASPI[pr[2]] : null, on: /entered/.test(pr[3] || '') ? 'entered' : pr[3] ? 'friendly' : null, resTop: /resource the top card/i.test(pr[0]), ignore: pr[4] ? ASPI[pr[4]] : null, disc: pr[5] ? +pr[5] : 0, pre: body.slice(0, pr.index), rest: body.slice(pr.index + pr[0].length) }; }
  if (!readFx.noDisc) { const dw = readDiscWin(body); if (dw) { readFx.noDisc = true; let other = null; try { other = dw.pre.trim() ? readFx(dw.pre) : null; } finally { readFx.noDisc = false; } if (!other) return dw; } }
  const ar = body.match(/choose an arena(?: \((?:ground or space)\))?\.\s*([\s\S]+)$/i); if (ar) return { k: 'arena', harm: true, txt: ar[0], then: ar[1].trim(), pre: body.slice(0, ar.index), rest: '' };
  const dc = readDecide(body); if (dc) return dc;
  const sr = readSearch(body); if (sr) return sr; const dz = readDisclose(body); if (dz) return dz; const dsc = readDiscard(body); if (dsc) return dsc;
  const aw = readAttackFirst(body); if (aw) return aw;
  const dd = body.match(/Deal damage to an? ((?:enemy |friendly |ground |space )*)unit equal to the number of cards you['’]ve drawn this phase/i); if (dd) return { k: 'dmg', n: 0, nfn: 'drawn', w: dd[1] || '', harm: true, txt: dd[0] };
  { const dq = body.match(/^\s*Deal damage to an? ((?:enemy |friendly |ground |space |non-leader )*)unit equal to the number of ([^.]+?)(?=\.|$)/i) || body.match(/^\s*Deal damage equal to the number of ([^.]+?) to an? ((?:enemy |friendly |ground |space |non-leader )*)unit(?=\.|$)/i);
    if (dq) { const swap = /^\s*Deal damage equal/i.test(dq[0]), q = swap ? dq[1] : dq[2], w = (swap ? dq[2] : dq[1]) || ''; if (cntOk(q)) return { k: 'dmg', n: 0, nfn: 'cnt', nq: q, w, harm: true, txt: dq[0].trim(), pre: '', rest: body.slice(dq.index + dq[0].length) }; } }
  const dl = body.match(/deal damage to an? ((?:enemy |friendly |ground |space )*)unit equal to the difference in those cards['’] costs/i); if (dl) { const c = GAME?.meta?.lastd?.c || []; return { k: 'dmg', n: c.length >= 2 ? Math.abs(c[0] - c[1]) : 0, nfn: 'lastd', w: dl[1] || '', harm: true, txt: dl[0], pre: body.slice(0, dl.index), rest: body.slice(dl.index + dl[0].length) }; }
  const mv = readMove(body); if (mv) return mv;
  const cap = readCapture(body); if (cap) return cap;
  const res = readRescue(body); if (res) return res;
  const hits = FX2.map((f, i) => { const m = body.match(f.re); return m ? { f, m, i, at: m.index } : null; }).filter(Boolean).sort((a, b) => a.at - b.at || a.i - b.i);
  for (const { f, m } of hits.slice(0, 1)) {
    const g = m.slice(1); const e = { k: f.k, harm: !!f.harm, txt: m[0] };
    switch (f.k) {
      case 'dmg': if (f.upto) { Object.assign(e, { n: +g[0], upto: +g[1], w: (g[2] || '') + (g[3] ? ' thisarena' : ''), left: +g[1], excl: [] }); break; }
        Object.assign(e, { n: +g[0], each: /each/i.test(g[1]), other: /another|each other/i.test(g[1]), w: (g[2] || '') + (/same arena|this arena|defending unit's arena/i.test(g[4] || '') ? ' samearena' : '') + (/defending player controls|that player controls/i.test(g[4] || '') ? ' defctl' : ''), orBase: !!g[3] });
        if (g[5]) e.q = { n: +g[5], dir: g[6].toLowerCase(), by: g[7].toLowerCase() }; if (g[8]) e.q = { n: +g[8], dir: 'less', by: 'cost' }; if (/Bounty/i.test(g[4] || '')) e.bounty = true; break;
      case 'dmgref': Object.assign(e, { n: +g[0], ref: true }); break;
      case 'shieldref': case 'expref': Object.assign(e, { n: num(g[0]), ref: true }); break;
      case 'exhaustref': case 'readyref': e.ref = true; break;
      case 'buffref': Object.assign(e, { ref: true, bp: +g[0].replace('–', '-'), bh: +g[1].replace('–', '-') }); break;
      case 'buffself': Object.assign(e, { self: true, bp: +g[0].replace('–', '-'), bh: +g[1].replace('–', '-') }); break;
      case 'dmgself': case 'healself': Object.assign(e, { n: +g[0], self: true }); break;
      case 'dmgbase': Object.assign(e, { n: +g[0], who: g[1].toLowerCase().replace('’', "'") }); break;
      case 'gainkw': Object.assign(e, { each: /each/i.test(g[0]), other: /another|other/i.test(g[0]), w: g[1] || '', kws: g[2].trim() }); break;
      case 'powdmg': Object.assign(e, { other: /another/i.test(g[0]), w: g[1] || '' }); break;
      case 'exhself': case 'resself': e.self = true; break;
      case 'recur': Object.assign(e, { w: (g[0] || '').trim(), lim: g[1] ? +g[1] : null }); break;
      case 'defeatn': Object.assign(e, { w: g[0] || '', lim: +g[1], by: g[2].toLowerCase() }); break;
      case 'defeat': if (f.all) { Object.assign(e, { each: true, w: g[1] || '', all: true }); break; } Object.assign(e, { w: g[0] || '' }); break;
      case 'draw': case 'heal': case 'readyres': e.n = num(g[0]); break;
      case 'healunit': Object.assign(e, { n: +g[0], each: /each/i.test(g[1]), other: /another/i.test(g[1]), w: g[2] || '' }); break;
      case 'shield': case 'exp': if (f.upto) { Object.assign(e, { n: num(g[0]), upto: +g[1], left: +g[1], w: g[2] || '', excl: [] }); break; } Object.assign(e, { n: num(g[0]), each: /each/i.test(g[1]), other: /another/i.test(g[1]), w: g[2] || '' }); break;
      case 'shieldself': case 'expself': Object.assign(e, { n: num(g[0]), self: true }); break;
      case 'arenaself': Object.assign(e, { to: g[0].toLowerCase(), self: true }); break;
      case 'arenamove': Object.assign(e, { w: (g[0] || '') + g[1].toLowerCase() + ' ', to: g[2].toLowerCase() }); break;
      case 'weak': Object.assign(e, { each: /each/i.test(g[0]), other: /another/i.test(g[0]), w: g[1] || '' }); break;
      case 'exhaust': if (f.upto) { Object.assign(e, { n: 1, upto: +g[0], left: +g[0], w: g[1] || '', excl: [] }); break; }
      case 'ready': Object.assign(e, { each: /each|all/i.test(g[0]), other: /another/i.test(g[0]), w: g[1] || '' }); break;
      case 'buff': Object.assign(e, { each: /each/i.test(g[0]), other: /another/i.test(g[0]), w: g[1] || '', bp: +g[2].replace('–', '-'), bh: +g[3].replace('–', '-') }); break;
      case 'bounce': Object.assign(e, { other: /^\W*(?:you may )?return another/i.test(m[0]), w: g[0] || '', lim: g[1] ? +g[1] : null, by: (g[2] || (/that costs/i.test(m[0]) ? 'cost' : '')).trim().toLowerCase() }); break;
      case 'token': Object.assign(e, { n: num(g[0]), kind: TOKEN_KIND[g[1].toLowerCase()] }); break;
    }
    const at = body.indexOf(m[0]); e.rest = body.slice(at + m[0].length); e.pre = body.slice(0, at);
    return e;
  }
  return null;
}
const needsTarget = e => e && ZT.includes(e.k) || e && ['rdyex', 'divpick', 'lsa', 'lsa2', 'sic', 'maxfp', 'maxfp2', 'maxfp3', 'cocky', 'exhtr', 'hfq', 'dakapick', 'oim', 'oppadvpick', 'jump'].includes(e.k) || e && e.k === 'pgain' && e.pick || e && e.k === 'pfx' && !e.each && !e.self && !e.grp && !e.ref || e && e.k === 'unless' || e && e.k === 'tokmix' && !e.ref || e && ['steal', 'pick2', 'topbot', 'mark', 'bond', 'sentexp', 'focus', 'clearname'].includes(e.k) || e && e.k === 'adv' && e.perOther || e && (e.k === 'adv' ? !e.self && !e.each : false) || e && ['gbounty', 'selfpilot', 'noab', 'upg', 'upgall', 'kwxp', 'gainkw', 'powdmg', 'arenamove', 'arenapow', 'weak', 'attackwith', 'decidetgt', 'capture', 'rescue', 'dmg', 'defeatn', 'defeat', 'healunit', 'shield', 'exp', 'exhaust', 'ready', 'buff', 'bounce'].includes(e.k) && !e.each || !!(e && e.ref && e.refT && ['ground', 'space'].includes(inst(e.refT)?.z));
function fxTargets(e, sid, src, ctx) {
  if (!e) return [];
  { const zt = ZT.includes(e.k) || e.idl ? zTargets(e, sid, src) : null; if (zt) return zt; }
  if (e.ctlSeat) return fxTargets({ ...e, ctlSeat: null }, sid, src, ctx).filter(i => inst(i) && ctrlOf({ sid: i.split('-')[0], x: inst(i) }) === e.ctlSeat);
  if (e.k === 'upg') return allUps().filter(o => upgOk(o, e, sid)).map(o => o.iid);
  if (e.k === 'dakapick') return (e.ids || []).filter(i => inst(i) && ['ground', 'space'].includes(inst(i).z));
  if (e.k === 'exhtr') return allCards().filter(o => ['ground', 'space'].includes(o.x.z) && (def(o.x).tr || []).some(t => (e.trs || []).includes(t))).map(o => o.iid);
  if (e.k === 'upgall') return allCards().filter(o => ['ground', 'space'].includes(o.x.z) && upsOn(o.iid).some(u => upgOk(u, e, sid))).map(o => o.iid);
  if (e.k === 'gbounty') return allCards().filter(o => ['ground', 'space'].includes(o.x.z)).map(o => o.iid);
  if (e.k === 'selfpilot') return allCards().filter(o => o.iid !== src && ['ground', 'space'].includes(o.x.z) && (e.who !== 'friendly' || ctrlOf(o) === sid) && (e.who !== 'enemy' || ctrlOf(o) !== sid) && (e.named ? def(o.x).n === e.named : (def(o.x).tr || []).includes('Vehicle')) && (!e.trs.length || e.trs.some(t => (def(o.x).tr || []).includes(t))) && (!e.noPilot || canPilot(o.iid))).map(o => o.iid);
  if (e.k === 'noab') return allCards().filter(o => ['ground', 'space'].includes(o.x.z) && !(e.excl || []).includes(o.iid) && (!/friendly/.test(e.w || '') || ctrlOf(o) === sid) && (!/enemy/.test(e.w || '') || ctrlOf(o) !== sid)).map(o => o.iid);
  if (e.k === 'kwxp') return allCards().filter(o => ['ground', 'space'].includes(o.x.z) && kwCount(o.iid) > (o.x.xp || 0)).map(o => o.iid);
  if (/\bdefub\b/.test(e.w || '')) { const P = GAME.meta.patk; const tx = P && inst(P.t); const out = tx && ['ground', 'space'].includes(tx.z) ? [P.t] : []; return [...out, ...live().map(o => baseOf(o)).filter(Boolean)]; }
  if (e.k === 'capture') return captureTargets(e, sid, src, ctx || {}).filter(i => !immune(i, 'capture', sid));
  if (e.k === 'attackwith') return attackWithTargets(e, sid, src);
  if (e.k === 'rescue') return rescueTargets(e, sid, src, ctx || {});
  if (e.k === 'dmgbase' && e.who === 'a') return opps(sid).map(o => baseOf(o)).concat([baseOf(sid)]).filter(Boolean);
  if (e.k === 'dmgbase' && e.who === 'an enemy') return opps(sid).map(o => baseOf(o)).filter(Boolean);
  if (e.refAt && src && inst(src)?.z === 'up') e = { ...e, refT: inst(src).at };
  if (e.ref) return e.refT && inst(e.refT) && ['ground', 'space'].includes(inst(e.refT).z) && !immune(e.refT, e.k, sid) ? [e.refT] : [];
  if (!needsTarget(e) && !e.each) return [];
  const w = (e.w || '').toLowerCase(), sx = src && inst(src);
  const toks = w.replace(/\}/g, '} ').split(/\s+/).filter(Boolean), traitT = toks.filter(t => !/^(enemy|friendly|other|another|different|ground|space|non-leader|non-unique|unique|non-token|token|undamaged|damaged|unupgraded|upgraded|exhausted|ready|leader|samearena|thisarena|defctl|entered|non-vehicle|vehicle|trooper|fighter)$/.test(t));
  const srcZ = sx && ['ground', 'space'].includes(sx.z) ? sx.z : sx && sx.z === 'up' && inst(sx.at) && ['ground', 'space'].includes(inst(sx.at).z) ? inst(sx.at).z : (GAME.meta.patk && inst(GAME.meta.patk.a)?.z);
  const bases = e.orBase ? live().filter(o => !(w.includes('enemy') && o === sid) && !(w.includes('friendly') && o !== sid)).map(baseOf).filter(Boolean) : [];
  return bases.concat(allCards().filter(o => ['ground', 'space'].includes(o.x.z)).filter(o => {
    if ((e.excl || []).includes(o.iid)) return false; if (e.flt && !fltOk(e.flt, o, src)) return false;
    if (e.arena && o.x.z !== e.arena) return false;
    if (e.trUp && !hasTraitW(def(o.x), e.trUp) && !attachedTo(o.iid).some(u => hasTraitW(def(u.x), e.trUp))) return false;
    if (e.share && (e.excl || []).length) { const base = (e.excl || []).map(i => new Set(def(inst(i) || {}).tr || [])); const tr = def(o.x).tr || []; if (!tr.some(t => base.every(b => b.has(t)))) return false; }
    if (e.k === 'oim') { const n = readyRes(sid).length, st = stats(o.iid); if (st.p !== n || st.rem !== n) return false; }
    if (e.lessPowOf && inst(e.lessPowOf) && stats(o.iid).p >= stats(e.lessPowOf).p) return false;
    if (e.k === 'arenapow') { if (ctrlOf(o) !== sid) return false; if (e.pw && o.x.z !== e.pw) return false; return true; }
    if (e.harm && immune(o.iid, e.k, sid)) return false; if (e.k === 'steal' && pvNoSteal(o.iid, sid)) return false;
    if (/\bundamaged\b/.test(w) && o.x.d) return false; if (/\bunupgraded\b/.test(w) && pvUpN(o)) return false; if (/(^|\s)upgraded\b/.test(w) && !pvUpN(o)) return false;
    if (/\btoken\b/.test(w.replace('non-token', '')) && !o.x.tok) return false; if (w.includes('non-token') && o.x.tok) return false;
    if (/\b(samearena|thisarena)\b/.test(w) && srcZ && o.x.z !== srcZ) return false;
    if (/\bentered\b/.test(w) && !(o.x.ent === phaseKey() || o.x.pr === GAME.meta.round)) return false;
    if (/\bdefctl\b/.test(w)) { const ds = defSeatOf(); if (!ds || ctrlOf(o) !== ds) return false; }
    if (e.bounty && !/Bounty/.test(def(o.x).tx || '') && !attachedTo(o.iid).some(u => /Bounty/.test(def(u.x).tx || ''))) return false;
    if (e.q) { const st = stats(o.iid), v = e.q.by === 'power' ? st.p : e.q.by === 'cost' ? (def(o.x).c || 0) : st.rem; if (e.q.dir === 'more' ? v < e.q.n : v > e.q.n) return false; }
    for (const t of traitT) { const neg = t.startsWith('non-'), b = neg ? t.slice(4) : t; let has;
      if (/^\{\w+\}$/.test(b)) has = (def(o.x).as || []).includes(ASPI[b.slice(1, -1)]); else has = (def(o.x).tr || []).some(x => x.toLowerCase() === b);
      if (neg ? has : !has) return false; }
    const c = ctrlOf(o), d = def(o.x), st = stats(o.iid);
    if (w.includes('enemy') && c === sid) return false; if (w.includes('friendly') && c !== sid) return false;
    if ((w.includes('other') || e.other) && o.iid === src) return false;
    if (w.includes('ground') && o.x.z !== 'ground') return false; if (w.includes('space') && o.x.z !== 'space') return false;
    if (/\bnon-unique\b/.test(w) && d.u && !o.x.tok) return false; if (/(^|\s)unique\b/.test(w) && !(d.u && !o.x.tok)) return false;
    if (w.includes('non-leader') && isLdrU(o.iid, o.x)) return false; if (/\bleader\b/.test(w.replace('non-leader', '')) && !isLdrU(o.iid, o.x)) return false;
    if (/(^|\s)damaged\b/.test(w) && !o.x.d) return false; if (/(^|\s)exhausted\b/.test(w) && !o.x.ex) return false; if (/\bready\b/.test(w) && o.x.ex) return false;
    for (const tr of ['Vehicle', 'Trooper', 'Fighter']) { const tl = tr.toLowerCase(); if (new RegExp('(^|\\s)' + tl + '\\b').test(w) && !(d.tr || []).includes(tr)) return false; if (w.includes('non-' + tl) && (d.tr || []).includes(tr)) return false; }
    if (e.k === 'defeatn') { const v = e.by === 'power' ? st.p : e.by === 'cost' ? (d.c || 0) : st.rem; if (v > e.lim) return false; }
    if (e.k === 'bounce') { if (isLdrU(o.iid, o.x)) return false; if (e.lim != null) { const v = e.by === 'power' ? st.p : e.by === 'cost' ? (d.c || 0) : st.rem; if (v > e.lim) return false; } }
    if (e.k === 'defeat' && !e.all && isLdrU(o.iid, o.x) && !w.includes('leader')) return false;
    if (w.includes('non-vehicle') && (d.tr || []).includes('Vehicle')) return false;
    if (hiddenNow(o.x) && c !== sid && e.harm) return true;
    return true;
  }).map(o => o.iid));
}
function fxLabel(e) {
  if (e.k === 'trench') return `Discard ${e.n} from the defending player’s deck`; if (e.k === 'restop1') return 'Resource the top card of your deck'; if (e.k === 'gbounty') return `Give it “Bounty — ${e.body}” this phase`; if (e.k === 'breplay') return 'If you own it, play it free with an Experience token'; if (e.k === 'bsteal') return 'Play it free under your control';
  if (e.k === 'selfpilot') return `Attach to ${e.named || (e.who === 'enemy' ? 'an enemy ' : e.who === 'friendly' ? 'a friendly ' : 'a ') + (e.trs.length ? e.trs.join(' or ') : 'Vehicle') + ' unit'}`;
  if (e.k === 'noab') return `${e.n > 1 ? 'Up to ' + e.n + ' units lose' : 'Loses'} all abilities for this ${e.until}`; if (e.k === 'xact') return 'Take an extra action'; if (e.k === 'payorret') return `Pay ${e.n} or return it to hand`;
  if (e.k === 'oppmay') return `Each opponent may heal ${e.heal} from their base`; if (e.k === 'omayask') return 'Heal your base?';
  if (e.k === 'indirect') return `Deal ${e.pow ? "indirect damage equal to this unit's power" : e.nq ? `indirect damage equal to the number of ${e.nq}` : e.n + ' indirect damage'} to ${e.to}${e.ifc ? ` (${e.ifn} if ${e.ifc})` : ''}${e.drawb ? '; if a base is damaged this way, draw a card' : ''}`;
  if (e.k === 'pick2') return e.step === 1 ? `Choose ${e.w ? e.w.trim() + ' ' : ''}unit, then ${e.w2 ? e.w2.trim() + ' ' : ''}unit` : `Choose the second unit`; if (e.k === 'topbot') return 'Choose a unit for its owner to put on top or bottom of their deck'; if (e.k === 'topbot2') return 'Top or bottom of the deck?';
  if (e.k === 'mark' || e.k === 'bond' || e.k === 'sentexp' || e.k === 'focus' || e.k === 'clearname' || e.k === 'aspbuff' || e.k === 'oppact') return e.txt.replace(/^\s*you may\s*/i, '').replace(/^\w/, c => c.toUpperCase());
  if (e.k === 'scry') return `Look at the top ${e.n > 1 ? e.n + ' cards' : 'card'} of ${e.who === 'own' ? 'your' : 'a'} deck; put any on the bottom`; if (e.k === 'scrydisc') return `Look at the top ${e.n > 1 ? e.n + ' cards' : 'card'} of ${e.who === 'own' ? 'your' : 'a'} deck; you may discard ${e.n > 1 ? '1' : 'it'}`; if (e.k === 'unless') return `${e.act === 'dmg' ? `Deal ${e.n} damage to` : e.act === 'exh' ? 'Exhaust' : 'Return'} a ${e.w ? e.w + ' ' : ''}unit unless its controller ${e.alt === 'disc' ? 'discards a card' : e.alt === 'pay' ? 'pays ' + e.pay : 'says so'}`; if (e.k === 'ask2') return e.type === 'unless' ? 'Decide' : 'Choose'; if (e.k === 'oppch') return `An opponent chooses one of their units to take ${e.n} damage`; if (e.k === 'perpldmg') return `Deal ${e.n} damage to a unit of each player`; if (e.k === 'eachdisc') return e.keep != null ? `Each player discards down to ${e.keep}` : `Each player with ${e.min}+ cards discards ${e.n}`; if (e.k === 'ihnc') return 'Choose up to 2 non-leader units'; if (e.k === 'impro') return 'Each player takes a unit from the player to their right'; if (e.k === 'oppchoose') return 'An opponent chooses one'; if (e.k === 'takeself') return 'Take control of this unit'; if (e.k === 'shufdisc') return 'An opponent puts their discard pile on the bottom of their deck'; if (e.k === 'nobheal') return "Bases can't be healed for this phase"; if (e.k === 'nextkw') return `The next unit you play this phase gains ${e.kws}`; if (e.k === 'peekhand') return "Look at an opponent's hand"; if (e.k === 'handtuck') return `Put a card from your hand on the ${e.where} of your deck`; if (e.k === 'restock') return `Put up to ${e.n} ${e.t} from a discard pile on the bottom of the deck`; if (e.k === 'eachch') return 'Each player chooses a unit they control'; if (e.k === 'tokmix' || e.k === 'tokmixs') return `Give ${[e.xp ? e.xp + ' Experience' : '', e.sh ? e.sh + ' Shield' : ''].filter(Boolean).join(' and ')} to ${e.self ? 'this unit' : e.ref ? 'it' : 'a ' + (e.w ? e.w + ' ' : '') + 'unit'}`; if (e.k === 'healall') return `Heal all damage from each ${e.w ? e.w + ' ' : ''}unit`; if (e.k === 'rnddmg') return `Deal ${e.n} damage to a random ${e.w ? e.w + ' ' : ''}unit`; if (e.k === 'mostexp') return 'Give an Experience token to the unit with the most power'; if (e.k === 'anyn') return `${e.act.charAt(0).toUpperCase() + e.act.slice(1)} any number of ${e.w ? e.w + ' ' : ''}${e.what}s`; if (e.k === 'dtuck') return `Put a ${e.t} from ${e.any ? 'a' : 'your'} discard pile on ${e.top ? 'top' : 'the bottom'} of its owner's deck`; if (e.k === 'bounceall') return `Return each ${e.w ? e.w + ' ' : ''}unit to its owner's hand`; if (e.k === 'recur' && e.t) return `Return ${e.max > 1 ? 'up to ' + e.max : 'a'} ${e.w ? e.w + ' ' : ''}${e.t} from ${e.any ? 'a' : 'your'} discard pile to hand`; if (e.k === 'peek') return "Look at the top card of each player's deck"; if (e.k === 'revdraw') return `Reveal the top ${e.n}, draw a ${e.t}, discard the rest`; if (e.k === 'revtop') return 'Reveal the top card of your deck';
  if (e.k === 'kwref') return `It gains ${e.kws} for this phase`; if (e.k === 'weakref') return `Give ${e.n} Weakness token${e.n > 1 ? 's' : ''} to it`; if (e.k === 'credpay') return `Defeat ${e.n} Credit token${e.n > 1 ? 's' : ''}`; if (e.k === 'defresnow') return 'Defeat a resource you control';
  if (e.k === 'steal') return `Take control of ${e.other ? 'another' : 'a'} ${e.w || ''}unit${e.then ? ' ' + e.then : ''}${e.back === 'regroup' ? ' (its owner takes it back at the start of the regroup phase)' : e.back === 'leave' ? ' (until this unit leaves play)' : ''}`;
  if (e.k === 'credit') return `Create ${e.n} Credit token${e.n > 1 ? 's' : ''}`; if (e.k === 'useforce') return `Use the Force`; if (e.k === 'adv') return `Give ${e.n} Advantage token${e.n > 1 ? 's' : ''}${e.self ? ' to this unit' : e.each ? ' to each friendly unit' : ''}`;
  if (e.k === 'indasg') return `Assign ${e.n} indirect damage`; if (e.k === 'lukeno') return 'Keep him in the ground arena?';
  if (e.k === 'hammer') return `+${e.ap}/+0 for this attack, then defeat this unit`;
  if (e.k === 'dplay') return `Play ${e.dtp ? 'a unit defeated this phase' : 'a ' + (e.w ? e.w + ' ' : '') + e.t} from your discard pile for ${e.n} less`;
  if (e.k === 'resready') return 'Resource a card from your hand, ready'; if (e.k === 'defres1') return `Defeat ${e.n > 1 ? e.n + ' friendly resources' : 'a friendly resource'}`;
  if (e.k === 'forceon') return 'The Force is with you'; if (e.k === 'resret') return 'Return a friendly resource to your hand';
  if (e.k === 'upg' || e.k === 'upgall') return `${e.how === 'return' ? 'Return' : 'Defeat'} ${e.k === 'upgall' ? 'all matching upgrades on a unit' : `${/non-unique/.test(e.w) ? 'a non-unique ' : /unique/.test(e.w) ? 'a unique ' : 'an '}upgrade`}${e.lim != null ? ` (cost ${e.lim} or less)` : ''}${e.how === 'return' ? ' to its owner’s hand' : ''}`;
  if (e.k === 'kwxp') return `Experience + ${e.n} damage (unit with more keywords than Experience)`;
  if (e.k === 'dmgdef') return `${e.n} damage to the defending unit`; if (e.k === 'exhdef') return `Exhaust the defending unit${e.n ? ` and deal ${e.n} damage to it` : ''}`; if (e.k === 'defups') return 'Defeat the defender’s upgrades'; if (e.k === 'atkmod') return 'Change this attack’s combat numbers';
  if (e.k === 'oppdo') return e.ctl ? 'An opponent takes control of it' : `An opponent: ${e.sub}`; if (e.k === 'paycost') return `Pay ${e.n}`; if (e.k === 'kwself') return `Gain ${e.kws} this phase`; if (e.k === 'xpshself') return 'Experience + Shield on this unit'; if (e.k === 'peropp') return `Exhaust a ${e.what} of each opponent`; if (e.k === 'topplay') return 'Look at your top card';
  if (e.k === 'players') return `Choose ${e.n === 'any' ? 'any number of' : e.n} player${e.n === 1 ? '' : 's'}: ${plLabel(e.cl)}`; if (e.k === 'eachpl') return `${e.who === 'opps' ? 'Each opponent' : 'Each player'}: ${plLabel(e.cl)}`; if (e.k === 'pickbase') return 'Choose a base';
  if (e?.k === 'search') return `Search the top ${e.n} cards of your deck`; if (e?.k === 'disclose') return `Disclose ${e.as.join(e.mode === 'all' ? ' + ' : ' or ')}`; if (e?.k === 'discard') return `Discard ${e.n > 50 ? 'cards' : e.n > 1 ? e.n + ' cards' : 'a card'} from your hand`; if (e?.k === 'oppdisc') return `${e.who[0].toUpperCase() + e.who.slice(1)} discards ${e.n > 1 ? e.n + ' cards' : 'a card'}`; if (e?.k === 'lookdisc') return `Look at an opponent's hand and discard a ${e.what}`; if (e?.k === 'mill') return `Discard ${e.n} from the top of a deck`;
  if (e.k === 'discwin') return e.until === 'turn' ? `play a ${(e.f.t || 'card').toLowerCase()} from your hand${e.f.ign1 ? ', ignoring 1 aspect penalty' : e.riders?.kw ? `; it gains ${e.riders.kw}` : e.perLeader ? ` for ${e.n} less per leader unit` : e.n ? ` for ${e.n} less` : ''}` : `the next ${e.left > 1 ? e.left + ' ' : ''}${e.f.tr ? e.f.tr.join('/') + ' ' : ''}${(e.f.t || 'card').toLowerCase()}${e.left > 1 ? 's' : ''} you play this phase cost ${e.n} less`;
  if (!e) return '';
  const L = { resself: 'Resource this event', recur: 'Return a unit from your discard pile', choose: 'Choose', gainkw: `Give ${e.kws} for this phase`, powdmg: 'Deal damage equal to its power', exhself: 'Exhaust it (this card)', dmg: `Deal ${e.n} damage`, dmgself: `Deal ${e.n} damage to this unit`, dmgbase: `Deal ${e.n} damage to ${e.who === 'each enemy' || e.who === 'each' ? 'each enemy base' : 'a base'}`, defeatn: 'Defeat it', defeat: 'Defeat it', decidetgt: 'Choose an enemy unit (its controller decides)', decide: 'Ask an opponent to decide', attackwith: `Choose the attacker${e.bonus?.p ? ` (+${e.bonus.p}/+0)` : ''}`, choicedmg: `Choose an enemy unit (its controller decides)`, capture: e.multi ? `Capture up to ${e.multi.max === 99 ? 'any number' : e.multi.max}${e.multi.total ? ` (total ${e.multi.total} or less HP)` : ''}` : 'Capture it', moveup: 'Move an upgrade (drag it onto a glowing unit)', rescue: `Rescue a captured card${e.drawAfter ? ` (then draw ${e.drawAfter})` : ''}`, draw: `Draw ${e.n}`, heal: `Heal ${e.n} from your base`,
    healunit: `Heal ${e.n}`, healself: `Heal ${e.n} from this unit`, shield: 'Give a Shield', shieldself: 'Shield this unit', exp: `Give ${e.n} Experience`, expself: `Give this unit ${e.n} Experience`, exhaust: 'Exhaust it', ready: 'Ready it', readyres: `Ready ${e.n} resource${e.n > 1 ? 's' : ''}`,
    buff: `Give ${e.bp >= 0 ? '+' : ''}${e.bp}/${e.bh >= 0 ? '+' : ''}${e.bh} this phase`, bounce: 'Return it to hand', token: `Create ${e.n} ${TOKENS[e.kind]?.n || 'token'}${e.n > 1 ? 's' : ''}` };
  Object.assign(L, { dmgref: `Deal ${e.n} damage to it`, shieldref: 'Give it a Shield', expref: `Give it ${e.n} Experience`, exhaustref: 'Exhaust it', readyref: 'Ready it', buffref: `Give it ${e.bp >= 0 ? '+' : ''}${e.bp}/${e.bh >= 0 ? '+' : ''}${e.bh} this phase`, buffself: `This unit gets ${e.bp >= 0 ? '+' : ''}${e.bp}/${e.bh >= 0 ? '+' : ''}${e.bh} this phase` });
  if (e.k === 'readyself') return 'Ready this unit';
  if (e.k === 'arenaself') return `Move this unit to the ${e.to} arena`; if (e.k === 'arenamove') return `Move it to the ${e.to} arena`;
  if (e.k === 'playres') return `Play ${e.kind === 'upgrade' ? 'an upgrade' : e.kind === 'unit' ? 'a unit' : e.kind === 'plot' ? 'a Plot card' : e.kind === 'smuggle' ? 'a card with Smuggle' : 'a card'} from your resources`;
  if (e.k === 'arena') return 'Choose an arena'; if (e.k === 'arenapow') return `Choose the friendly unit that deals damage (${e.z} arena)`; if (e.k === 'weak') return 'Give a Weakness token';
  if (e.upto) return `${e.k === 'dmg' ? `Deal ${e.n} damage` : e.k === 'shield' ? 'Give a Shield' : e.k === 'exhaust' ? 'Exhaust a unit' : `Give ${e.n} Experience`} (${e.upto >= 99 ? `pick ${e.upto - e.left + 1}, any number` : `${e.upto - e.left + 1} of up to ${e.upto}`})`;
  return L[e.k] || e.k;
}
// apply an effect; t = chosen target (unit iid or base iid) when the effect needs one
// upgrade filters: non-unique / unique (⟡), non-{aspect}, friendly / enemy, cost limit. Leader pilots are leaders, not upgrade cards.
function upgOk(o, e, sid) { const d = def(o.x), w = e.w || ''; if (!o.x || o.x.z !== 'up') return false; if (isLdrU(o.iid, o.x)) return false;
  const host = inst(o.x.at); const hostCtl = host ? (host.z === 'base' ? o.x.at.split('-')[0] : ctrlOf({ sid: o.x.at.split('-')[0], x: host })) : o.iid.split('-')[0];
  if (/\bnon-unique\b/.test(w) && d.u) return false; if (/(^|\s)unique\b/.test(w) && !d.u) return false;
  for (const a of w.matchAll(/(non-)?\{(\w+)\}/g)) { const has = (d.as || []).includes(ASPI[a[2]]); if (a[1] ? has : !has) return false; }
  if (/\bfriendly\b/.test(w) && hostCtl !== sid) return false; if (/\benemy\b/.test(w) && hostCtl === sid) return false;
  if (pvUpImmune(o.iid, sid)) return false;
  if (e.lim != null && (d.c || 0) > e.lim) return false; return true; }
function kwCount(iid) { const x = inst(iid); return x ? kwOf(def(x)).length : 0; }
function applyFx2(sid, e, t, srcName, src) {
  if (e && e.cr) CREF = e.cr;
  if (e && e.thatMuch) { log(`${srcName}: the amount isn't known here, so nothing happens`); return; }
  if (e.mult && !e.multDone && e.each && e.k === 'exp' && /\bon it$/i.test(e.mult)) { const A = e.srcCtl || sid; let tot = 0; for (const o of fxTargets({ ...e, mult: null }, A, src)) { const k = countOf(e.mult, A, src, o) || 0; if (k) { setCard(o, { xp: (inst(o).xp || 0) + k * (e.n || 1) }); log(`${srcName}: ${cname(o)} gets ${k * (e.n || 1)} Experience`); tot += k; } } if (!tot) log(`${srcName}: no unit has any`); chainNext(sid, e, null, srcName, src); return; }
  if (e.mult && !e.multDone) { const n = countOf(e.mult, e.srcCtl || sid, src, t) ?? 0; const sc = v => (v || 0) * n; e = { ...e, multDone: 1, n: sc(e.n || 1), ...(e.p != null ? { p: sc(e.p), h: sc(e.h) } : {}), ...(e.bp != null ? { bp: sc(e.bp), bh: sc(e.bh) } : {}) }; log(`${srcName}: ${e.mult} → ${n}`); if (!n && e.k !== 'discwin') return; }
  const kill = iid => later(() => { const x = inst(iid); if (x && ['ground', 'space'].includes(x.z) && hpDead(iid)) defeat(iid); });
  const each = e.each ? fxTargets(e, sid, src) : [t];
  if (e.refAt && !t && src && inst(src)?.z === 'up') t = inst(src).at;
  if (e.ref && !t) t = e.refT;
  const tz = t && !Array.isArray(t) && inst(t) ? inst(t).z : null; const D0 = ['dmg', 'dmgbase', 'eachpl'].includes(e.k) && /this way/i.test(e.rest || '') ? totDmg() : null; const DM0 = D0 != null ? Object.fromEntries(allCards().filter(o => inPlayU(o.iid)).map(o => [o.iid, { d: o.x.d || 0, c: zCtl(o.iid) }])) : null;
  if (OK1.includes(e.k)) { if (oneApply(sid, e, t, srcName, src) === 'chain') { sweepSoon(); chainNext(sid, e, Array.isArray(t) ? null : t, srcName, src, tz); } return; }
  if (ZK.includes(e.k)) { if (zApply(sid, e, t, srcName, src) === 'chain') { sweepSoon(); chainNext(sid, e, Array.isArray(t) ? null : t, srcName, src, tz); } return; }
  switch (e.k) {
    case 'trench': { const P = GAME.meta.patk; const ds = P ? defSeatOf() : null; if (!ds) { log(`${srcName}: no defending player`); break; }
      const top = (GAME.seats[ds].deck || []).slice(0, e.n); if (!top.length) { log(`${srcName}: ${seatName(ds)}’s deck is empty`); break; }
      const cs = top.map(i => def(inst(i)).c || 0); for (const i of top) moveTo(i, 'discard'); const diff = cs.length === 2 ? Math.abs(cs[0] - cs[1]) : 0;
      announce(`${srcName}: discards ${cardList(top)} from ${seatName(ds)}’s deck (costs ${cs.join(' and ')}). ${diff ? `${diff} unpreventable damage to ${cname(src)}` : 'Same cost, so no damage'}.`, top);
      if (diff) { damage(src, diff, srcName, { unprev: true }); later(() => { if (inst(src) && ['ground', 'space'].includes(inst(src).z) && hpDead(src)) defeat(src); }); } break; }
    case 'restop1': { const A = e.srcCtl || sid, top = (GAME.seats[A].deck || [])[0]; if (top) { moveTo(top, 'resource', { ex: !e.ready }); log(`${srcName}: ${seatName(A)} resources the top card of their deck`); } else log(`${srcName}: deck is empty`); break; }
    case 'gbounty': { if (!t) break; setCard(t, { gbty: { k: phaseKey(), body: e.body, n: srcName } }); log(`${srcName}: ${cname(t)} gains “Bounty — ${e.body}” for this phase`); break; }
    case 'breplay': { const A = e.srcCtl || sid, own = src.split('-')[0]; if (own !== A) { log(`${srcName}: ${seatName(A)} doesn't own it, so nothing happens`); break; } const x = inst(src); if (!x || x.z !== 'discard') { log(`${srcName}: it's no longer in the discard pile`); break; }
      moveTo(src, 'hand'); setCard(src, { pfd: true }); withSeat(A, () => playCard(src, 0, 0)); later(() => { const y = inst(src); if (y && ['ground', 'space'].includes(y.z)) setCard(src, { xp: (y.xp || 0) + 1, ctrl: null }); log(`${srcName}: ${seatName(A)} plays it for free and gives it an Experience token`); }); break; }
    case 'bsteal': { const A = e.srcCtl || sid, x = inst(src); if (!x || !['discard', 'cap'].includes(x.z) && x.z !== 'captured') { log(`${srcName}: the unit isn't in a discard pile or captured`); break; }
      const d = def(x), ar = (d.ar || ['Ground'])[0].toLowerCase(); const own = src.split('-')[0]; moveTo(src, ar, { ex: false, ctrl: A === own ? undefined : A }); setCard(src, { ex: false });
      log(`${srcName}: ${seatName(A)} plays ${cname(src)} for free under their control, ready`); later(() => applyRiders(src, { rgdef: true }, srcName, A)); break; }
    case 'selfpilot': { if (!t) break; const A = e.srcCtl || sid, x = inst(src); if (!x) break;
      if (e.lead && x.z === 'leader') deployLeaderPilot(src, t, isBot(A)); else if (!moveUpgrade(src, t)) { log(`${srcName}: couldn't attach to ${cname(t)}`); break; }
      if (e.named) { const g = String(def(inst(src)).tx || '').match(/Attached unit gets \+(\d+)\/\+(\d+)/); setCard(src, { pil: false, ...(g ? { mp: +g[1], mh: +g[2] } : {}) }); }
      if (e.take) { const owner = t.split('-')[0]; setCard(t, { ctrl: owner === A ? null : A }); log(`${srcName}: ${seatName(A)} takes control of ${cname(t)}`); }
      announce(`${srcName}: attached to ${cname(t)}`, [t]); break; }
    case 'noab': { if (!t) break; const x = inst(t); if (!x) break; setCard(t, { noab: { until: e.until, r: GAME.meta.round, k: phaseKey() } }); log(`${srcName}: ${cname(t)} loses all abilities for this ${e.until}`);
      if (e.defLe != null) { if ((def(inst(t)).c || 0) <= e.defLe) { log(`${srcName}: it costs ${e.defLe} or less, so it's defeated`); defeat(t); } }
      if (e.n > 1) { fire([{ src, n: srcName, lab: `${e.n - 1} more`, body: `You may choose ${e.w}unit. It loses all abilities for this ${e.until}.`, fx: { ...e, n: e.n - 1, excl: [...(e.excl || []), t] } }], sid); } break; }
    case 'xact': { const A = e.srcCtl || sid; mp({ xact: A }); log(`${srcName}: ${seatName(A)} takes an extra action after this one`); break; }
    case 'payorret': { const A = e.srcCtl || sid, u = e.u || src, x = inst(u); if (!x || !['ground', 'space'].includes(x.z)) break; const rr = readyPay(A); let yes = t === 'yes'; if (t !== 'yes' && t !== 'no') yes = rr.length >= e.n;
      if (yes && rr.length >= e.n) { const cards = {}; for (const r0 of rr.slice(0, e.n)) cards[r0] = { ex: true }; sp(A, { cards }); log(`${srcName}: ${seatName(A)} pays ${e.n} to keep ${cname(u)}`); }
      else { log(`${srcName}: ${seatName(A)} ${yes ? 'can’t pay, so' : 'doesn’t pay, so'} ${cname(u)} returns to its owner’s hand`); moveTo(u, 'hand'); } break; }
    case 'oppmay': { const A = e.srcCtl || sid, o = live(), ai = o.indexOf(A); const ask = [...o.slice(ai + 1), ...o.slice(0, ai)].filter(x => x !== A);
      if (!ask.length) { log(`${srcName}: no opponents`); break; } const id = 'om' + rid(5); mp({ omay: { [id]: { A, ask, i: 0, yes: [], heal: e.heal, xp: e.xp, src, n: srcName } } });
      announce(`${srcName}: in player order, each opponent may heal ${e.heal} from their base. ${seatName(A)} gives ${e.xp} Experience tokens to a unit for each one that does.`); omayNext(id); break; }
    case 'omayask': { const q = GAME.meta.omay?.[e.id]; if (!q) break; let yes = t === 'yes'; if (t !== 'yes' && t !== 'no') { const b = baseOf(e.opp), d = b ? inst(b).d || 0 : 0; yes = d >= q.heal || (b && def(inst(b)).h - d <= 8); }
      log(`${srcName}: ${seatName(e.opp)} ${yes ? `chooses to heal ${q.heal} from their base` : 'declines'}`); const nq = { ...q, i: q.i + 1, yes: yes ? [...q.yes, e.opp] : q.yes }; mp({ omay: { [e.id]: nq } }); GAME.meta.omay = { ...(GAME.meta.omay || {}), [e.id]: nq }; omayNext(e.id); break; }
    case 'divdmg': { const A = e.srcCtl || sid; divStart(A, e, srcName, src); return; }
    case 'divpick': { const A = e.srcCtl || sid; if (!t || !inst(t)) break; divStart(A, { ...e, k: 'divdmg', amt: 'pow', dealer: t, w: '' }, srcName, src); return; }
    case 'divasg': resolveDivide(e, e.al || {}, srcName, src); return;
    case 'rdyex': { const A = e.srcCtl || sid; if (!t || !inst(t)) break; if (isBot(A) && aiLevel()) { const mine = ctrlOf({ sid: t.split('-')[0], x: inst(t) }) === A; setCard(t, { ex: !mine }); log(`${srcName}: ${mine ? 'readies' : 'exhausts'} ${cname(t)}`); break; } fire([{ src, n: srcName, lab: 'Ready or exhaust?', body: `Ready or exhaust ${cname(t)}?`, fx: { k: 'ask2', type: 'rdyex', A, card: t, yl: 'Ready it', nl: 'Exhaust it' } }], A); return; }
    case 'kelna': { const A = e.srcCtl || sid; const max = readyPay(A).length; const en = allCards().filter(o => ['ground', 'space'].includes(o.x.z) && ctrlOf(o) !== A).length;
      if (isBot(A) && aiLevel()) { const k = Math.min(Math.floor(max / e.per), en); return applyFx2(A, { ...e, k: 'kelna2', A }, String(k * e.per), srcName, src); }
      if (!max) { log(`${srcName}: no ready resources to pay`); return; } const opts = []; for (let i = 0; i <= max; i++) opts.push(i);
      fire([{ src, n: srcName, lab: 'Choose', body: `Pay any number of resources. For every ${e.per} paid, ${cname(src)} deals damage equal to its power to an enemy unit.`, fx: { k: 'asknum', type: 'kelna', A, per: e.per, opts } }], A); return; }
    case 'kelna2': { const A = e.srcCtl || e.A || sid; const n = Math.min(+t || 0, readyPay(A).length); if (n) payRes(A, n); const k = Math.floor(n / e.per); log(`${srcName}: pays ${n} resource${n === 1 ? '' : 's'}${k ? `, so it deals damage ${k} time${k === 1 ? '' : 's'}` : ''}`); if (k) fire(Array.from({ length: k }, (_, j) => ({ src, n: srcName, lab: `Damage ${j + 1} of ${k}`, body: "Deal damage equal to this unit's power to an enemy unit." })), A); return; }
    case 'latts': { const A = e.srcCtl || sid; if (!src || !inst(src)) break; fire([{ src, n: srcName, lab: 'Choose a token', body: 'Give a Shield token or an Experience token to this unit.', fx: { k: 'ask2', type: 'latts', A, card: src, rest: e.rest || '', yl: 'Shield token', nl: 'Experience token' } }], A); return; }
    case 'lsa': { const A = e.srcCtl || sid; if (!t || !inst(t)) break; const p = stats(t).p; log(`${srcName}: defeats ${cname(t)} (power ${p})`); defeat(t); const fx = { k: 'lsa2', n: p, w: 'enemy space', harm: true, srcCtl: A }; if (!p) return; if (!fxTargets(fx, A, src).length) { log(`${srcName}: no enemy space unit`); return; } fire([{ src, n: srcName, lab: 'Choose an enemy space unit', body: `Deal ${p} damage to an enemy space unit. Then its controller takes indirect damage equal to its power.`, fx }], A); return; }
    case 'lsa2': { const A = e.srcCtl || sid; if (!t || !inst(t)) break; const ep = stats(t).p, o = ctrlOf({ sid: t.split('-')[0], x: inst(t) }); const got = damage(t, e.n, srcName, { by: A, ability: true }); log(`${srcName}: ${e.n} damage to ${cname(t)}`); kill(t); if (ep > 0 && o !== A) startIndirect(A, o, { n: ep }, srcName, src); return; }
    case 'sic': { const A = e.srcCtl || sid; if (!t || !inst(t)) break; if (inst(t).ex) { log(`${srcName}: ${cname(t)} is already exhausted, so nothing happens`); return; } const o = ctrlOf({ sid: t.split('-')[0], x: inst(t) }); setCard(t, { ex: true }); const p = stats(t).p; log(`${srcName}: exhausts ${cname(t)}`); if (p > 0 && o !== A) startIndirect(A, o, { n: p }, srcName, src); return; }
    case 'maxfp': { const A = e.srcCtl || sid; if (!t || !inst(t)) break; const fx = { k: 'maxfp2', d1: t, tr: e.tr, w: '', harm: true, n: stats(t).p, srcCtl: A }; fire([{ src, n: srcName, lab: 'Choose a unit', body: `${cname(t)} deals ${stats(t).p} damage to a unit. Then another friendly ${e.tr} unit deals damage equal to its power to the same unit.`, fx }], A); return; }
    case 'maxfp2': { const A = e.srcCtl || sid; if (!t || !inst(t) || !inst(e.d1)) break; const n = stats(e.d1).p; damage(t, n, cname(e.d1), { by: A, ability: true }); log(`${srcName}: ${cname(e.d1)} deals ${n} damage to ${cname(t)}`); kill(t); const fx = { k: 'maxfp3', tgt: t, w: 'friendly ' + e.tr, excl: [e.d1], srcCtl: A }; if (['ground', 'space'].includes(inst(t)?.z) && stats(t).rem > 0 && fxTargets(fx, A, src).length) fire([{ src, n: srcName, lab: 'Choose another unit', body: `Choose another friendly ${e.tr} unit. It deals damage equal to its power to ${cname(t)}.`, fx }], A); return; }
    case 'maxfp3': { const A = e.srcCtl || sid; if (!t || !inst(t) || !inst(e.tgt) || !['ground', 'space'].includes(inst(e.tgt).z)) break; const n = stats(t).p; damage(e.tgt, n, cname(t), { by: A, ability: true }); log(`${srcName}: ${cname(t)} deals ${n} damage to ${cname(e.tgt)}`); kill(e.tgt); return; }
    case 'indirect': { const A = e.srcCtl || sid; let tos; { const mb = String(e.rest || '').match(/^[\s.]*If a base is damaged this way,\s*(.+?)\.?\s*$/is); if (mb) e = { ...e, ifb: mb[1].charAt(0).toUpperCase() + mb[1].slice(1), rest: '' }; else if (/this way/i.test(e.rest || '')) e = { ...e, twr: String(e.rest).replace(/^[\s.]+/, ''), rest: '' }; }
      if (e.to === 'each opponent') tos = opps(A); else if (e.to === 'the defending player') { const ds = defSeatOf(); tos = ds && ds !== A ? [ds] : []; if (!tos.length) { log(`${srcName}: there is no defending player`); break; } }
      else if (e.seat) tos = [e.seat]; else { const os = opps(A); if (os.length === 1 || (isBot(A) && aiLevel())) tos = [os.length === 1 ? os[0] : rivalOf(A)]; else { fire([{ src, n: srcName, lab: 'Choose a player', body: `Choose who takes ${fxLabel(e).replace(/^Deal /, '')}`, fx: { k: 'pickseat', e: { ...e, srcCtl: A }, seats: os, actor: A } }], A); break; } }
      for (const o of tos) startIndirect(A, o, e, srcName, src); break; }
    case 'scry': case 'scrydisc': { const A = e.srcCtl || sid; let o = e.who === 'own' ? A : e.seat; if (!o) { const ls = live(); if (ls.length === 1 || (isBot(A) && aiLevel())) o = isBot(A) ? rivalOf(A) || A : ls[0]; else { fire([{ src, n: srcName, lab: 'Choose a deck', body: `Choose whose deck: ${e.txt}`, fx: { k: 'pickseat', e: { ...e, srcCtl: A }, seats: ls, actor: A } }], A); return; } }
      const ids = (GAME.seats[o].deck || []).slice(0, e.n); if (!ids.length) { log(`${srcName}: that deck is empty`); break; }
      openPick({ kind: e.k, s: A, own: o, ids, elig: ids, min: 0, max: e.k === 'scrydisc' ? 1 : ids.length, may: true, e: { rest: e.rest, srcCtl: A }, srcName, src, title: `${srcName}: ${e.k === 'scry' ? `choose cards to put on the bottom of ${o === A ? 'your' : seatName(o) + '’s'} deck (the rest stay on top)` : `you may discard ${e.n > 1 ? '1 of them' : 'it'}`}` }); return; }
    case 'peek': { const A = e.srcCtl || sid; const ids = live().map(o => (GAME.seats[o].deck || [])[0]).filter(Boolean); if (!ids.length) break; log(`${srcName}: ${seatName(A)} looks at the top card of each player's deck`); if (!(isBot(A) && aiLevel())) openPick({ kind: 'view', s: A, own: A, ids, elig: [], min: 0, max: 0, may: true, e: { rest: e.rest }, srcName, src, title: `${srcName}: the top card of each player's deck` }); break; }
    case 'revdraw': { const A = e.srcCtl || sid; const ids = (GAME.seats[A].deck || []).slice(0, e.n); if (!ids.length) break; announce(`${srcName}: ${seatName(A)} reveals ${cardList(ids)}`, []); const elig = ids.filter(i => e.t === 'card' || (def(inst(i)).t || '').toLowerCase().includes(e.t)); if (!elig.length) { for (const i of ids) moveTo(i, 'discard'); log(`${srcName}: no ${e.t} revealed, so all are discarded`); break; }
      openPick({ kind: 'revdraw', s: A, own: A, ids, elig, min: 1, max: 1, may: false, e: { rest: e.rest, srcCtl: A }, srcName, src, title: `${srcName}: draw a ${e.t}; the others are discarded` }); return; }
    case 'revtop': { const A = e.srcCtl || sid; const top = (GAME.seats[A].deck || [])[0]; if (!top) { log(`${srcName}: the deck is empty`); return; } announce(`${srcName}: ${seatName(A)} reveals ${cname(top)}`, []);
      const mm = String(e.rest || '').match(/^\s*If ([^,]+), ([^.]+)\.(?:\s*Otherwise, ([^.]+)\.)?/i); if (!mm) break; CREF = top; const r = evalCond(A, mm[1].replace(/[’]/g, "'"), src); const remain = String(e.rest).slice(mm.index + mm[0].length);
      if (r !== true && r !== false) { fire([{ src, n: srcName, lab: 'then', body: String(e.rest).trim(), cref: top }], A); return; }
      const br = (r ? mm[2] : mm[3] || '').trim(); log(`${srcName}: ${r ? 'condition met' : 'condition not met'}: ${mm[1].trim()}`);
      if (/^draw it$/i.test(br)) { moveTo(top, 'hand'); log(`${srcName}: ${seatName(A)} draws ${cname(top)}`); } else if (/^discard it$/i.test(br)) { moveTo(top, 'discard'); log(`${srcName}: ${cname(top)} is discarded`); } else if (br) fire([{ src, n: srcName, lab: 'then', body: br.charAt(0).toUpperCase() + br.slice(1) + '.', cref: top }], A);
      e = { ...e, rest: remain }; break; }
    case 'pick2': { const A = e.srcCtl || sid; if (!t || !inst(t)) break;
      if (e.step === 1) { const e2 = { ...e, step: 2, first: t, w: e.w2, other: e.other2, excl: [t], ...(e.same ? { arena: inst(t).z } : {}), harm: e.act !== 'capture' || true }; if (e.act === 'udmg') e2.n = udmgN(t, e.stat); if (!fxTargets(e2, A, src).length) { log(`${srcName}: no second unit to choose`); return; } fire([{ src, n: srcName, lab: 'second choice', body: `Now choose the ${e.w2 ? e.w2.trim() + ' ' : ''}unit: ${e.txt}`, fx: e2 }], A); return; }
      const u1 = e.first, u2 = t; if (!inst(u1)) break;
      if (e.act === 'dmg') { for (const u of [u1, u2]) { damage(u, e.n, srcName, { by: A, ability: true }); } log(`${srcName}: ${e.n} damage to ${cname(u1)} and ${cname(u2)}`); }
      else if (e.act === 'defeat') { log(`${srcName}: defeats ${cname(u1)} and ${cname(u2)}`); defeat(u1); defeat(u2); }
      else if (e.act === 'swap') { const c1 = ctrlOf({ sid: u1.split('-')[0], x: inst(u1) }), c2 = ctrlOf({ sid: u2.split('-')[0], x: inst(u2) }); setCard(u1, { ctrl: u1.split('-')[0] === c2 ? null : c2 }); setCard(u2, { ctrl: u2.split('-')[0] === c1 ? null : c1 }); log(`${srcName}: ${cname(u1)} and ${cname(u2)} swap controllers`); }
      else if (e.act === 'capture') { const en = /enemy/i.test(e.w) ? u1 : u2, fr = en === u1 ? u2 : u1; captureUnit(fr, en); }
      else if (e.act === 'capby2') captureUnit(u2, u1);
      else if (e.act === 'landocap') zApply(A, { k: 'landocap', pair: [u1, u2], srcCtl: A }, null, srcName, src);
      else if (e.act === 'udmg') { const n = udmgN(u1, e.stat); damage(u2, n, cname(u1), { by: A, ability: true }); log(`${srcName}: ${cname(u1)} deals ${n} damage to ${cname(u2)}`); }
      else if (e.act === 'cross') { const p1 = stats(u1).p, p2 = stats(u2).p; damage(u2, p1, cname(u1), { by: A, ability: true }); damage(u1, p2, cname(u2), { by: A, ability: true }); log(`${srcName}: ${cname(u1)} deals ${p1} to ${cname(u2)}, which deals ${p2} back`); }
      sweepSoon(); break; }
    case 'topbot': { if (!t || !inst(t)) break; const own = t.split('-')[0]; if (isBot(own) && aiLevel()) { applyFx2(own, { k: 'topbot2', u: t }, ctrlOf({ sid: own, x: inst(t) }) === own ? 'yes' : 'no', srcName, src); break; } fire([{ src, n: srcName, lab: `${seatName(own)} decides`, body: `Put ${cname(t)} on the top or the bottom of your deck?`, fx: { k: 'topbot2', u: t } }], own); return; }
    case 'topbot2': { const u = e.u; if (!inst(u) || !['ground', 'space'].includes(inst(u).z)) break; const top = t === 'yes'; log(`${srcName}: ${cname(u)} goes on the ${top ? 'top' : 'bottom'} of its owner's deck`); moveTo(u, 'deck', { bottom: !top }); break; }
    case 'mark': { if (!t || !inst(t)) break; const pk = phaseKey(); const P2 = { nocd: { nocd: pk }, nocdt: { nocd: pk, nocdt: pk }, defm: { defm: `${pk}|${e.v}` }, noatk: { noatk: pk }, prev1: { prev1: pk }, nord: { nord: GAME.meta.round } }[e.mk]; setCard(t, P2);
      log(`${srcName}: ${cname(t)} ${{ nocd: "can't deal combat damage this phase", nocdt: 'deals and takes no combat damage this phase', defm: `— while it defends this phase, the attacker gets ${e.v > 0 ? '+' : ''}${e.v}/+0`, noatk: "can't be attacked this phase", prev1: 'prevents 1 of any damage dealt to it this phase', nord: "doesn't ready during the next regroup phase" }[e.mk]}`); break; }
    case 'bond': { if (!t || !inst(t) || !src || !inst(src)) break; setCard(t, { cb: { src, sk: inst(src).k, p: e.p, h: e.h } }); log(`${srcName}: ${cname(t)} gets ${e.p >= 0 ? '+' : ''}${e.p}/${e.h >= 0 ? '+' : ''}${e.h} while ${cname(src)} is in play`); break; }
    case 'aspbuff': { const A = e.srcCtl || sid; const asp = ASPI[String(t || '').toLowerCase()] || t; if (!asp || !Object.values(ASPI).includes(asp)) { log(`${srcName}: no aspect chosen`); break; } const us = allCards().filter(o => ['ground', 'space'].includes(o.x.z) && (e.side === 'enemy' ? ctrlOf(o) !== A : e.side === 'friendly' ? ctrlOf(o) === A : true) && (def(o.x).as || []).includes(asp));
      for (const o of us) setCard(o.iid, { bp: (o.x.bp || 0) + e.p, bh: (o.x.bh || 0) + e.h }); log(`${srcName}: ${asp} chosen; ${us.length} unit${us.length === 1 ? '' : 's'} get ${e.p}/${e.h} for this phase`); sweepSoon(); break; }
    case 'sentexp': { if (!t || !inst(t)) break; if (hasKw(def(inst(t)), 'Sentinel')) { setCard(t, { xp: (inst(t).xp || 0) + 1 }); log(`${srcName}: ${cname(t)} has Sentinel, so it gets an Experience token`); } else { setCard(t, { pkw: `${phaseKey()}|Sentinel` }); log(`${srcName}: ${cname(t)} gains Sentinel for this phase`); } break; }
    case 'focus': { const A = e.srcCtl || sid; if (!t || !inst(t)) break; const z = inst(t).z; let tot = 0; for (const u of ctlUnits(A).filter(u => u.x.z === z && hasTraitW(def(u.x), e.tr))) { const p = stats(u.iid).p; tot += p; damage(t, p, cname(u.iid), { by: A, ability: true }); } log(`${srcName}: friendly ${e.tr} units deal ${tot} damage to ${cname(t)}`); sweepSoon(); break; }
    case 'clearname': { const A = e.srcCtl || sid; if (!t || !inst(t)) break; const nm = def(inst(t)).n; const more = allCards().filter(o => o.iid !== t && ['ground', 'space'].includes(o.x.z) && ctrlOf(o) !== A && !isLdrU(o.iid, o.x) && def(o.x).n === nm).map(o => o.iid); for (const u of [t, ...more]) moveTo(u, 'hand'); log(`${srcName}: returns ${nm} (${1 + more.length} cop${more.length ? 'ies' : 'y'}) to their owners' hands`); break; }
    case 'oppact': { const A = e.srcCtl || sid; let o = e.seat; const os = opps(A); if (!o) { if (os.length === 1 || (isBot(A) && aiLevel())) o = os.length === 1 ? os[0] : rivalOf(A); else { fire([{ src, n: srcName, lab: 'Choose an opponent', body: e.txt, fx: { k: 'pickseat', e: { ...e, srcCtl: A }, seats: os, actor: A } }], A); return; } }
      if (e.act === 'wipe') { const us = ctlUnits(o).map(u => u.iid); log(`${srcName}: defeats each unit ${seatName(o)} controls (${us.length})`); for (const u of us) defeat(u); } break; }
    case 'kwref': if (t && inst(t)) { setCard(t, { pkw: `${phaseKey()}|${e.kws}` }); log(`${srcName}: ${cname(t)} gains ${e.kws} for this phase`); } break;
    case 'weakref': if (t && inst(t)) { setCard(t, { wk: (inst(t).wk || 0) + e.n }); log(`${srcName}: ${cname(t)} gets ${e.n} Weakness token${e.n > 1 ? 's' : ''}`); } break;
    case 'credpay': { const A = e.srcCtl || sid, c = GAME.seats[A].credits || 0; if (c < e.n) { log(`${srcName}: ${seatName(A)} has no Credit token to defeat, so nothing happens`); return; } sp(A, { credits: c - e.n }); GAME.seats[A].credits = c - e.n; log(`${srcName}: ${seatName(A)} defeats ${e.n} Credit token${e.n > 1 ? 's' : ''}`); break; }
    case 'defresnow': { const A = e.srcCtl || sid, rs = zoneList(A, 'resource').filter(i => i.split('-')[0] === A); const r = rs.find(i => inst(i).ex) || rs[0]; if (r) { moveTo(r, 'discard'); log(`${srcName}: ${seatName(A)} defeats a resource`); } break; }
    case 'steal': { const A = e.srcCtl || sid; if (!t || !inst(t) || !['ground', 'space'].includes(inst(t).z)) break; const own = t.split('-')[0]; setCard(t, { ctrl: own === A ? null : A }); log(`${srcName}: ${seatName(A)} takes control of ${cname(t)}`);
      if (e.then === 'and ready it') setCard(t, { ex: false }); if (e.then === 'then defeat it') { defeat(t); break; }
      if (e.back === 'regroup') mp({ delay: { ['d' + rid(5)]: { sid: A, iid: t, k: inst(t).k, act: 'ctlret', n: srcName, body: '' } } });
      if (e.back === 'leave' && src) mp({ delay: { ['l' + rid(5)]: { sid: A, iid: t, k: inst(t).k, act: 'ctlret', lv: src, lk: inst(src)?.k, n: srcName, body: '' } } });
      break; }
    case 'credit': { const A = e.srcCtl || sid; sp(A, { credits: (GAME.seats[A].credits || 0) + e.n }); GAME.seats[A].credits = (GAME.seats[A].credits || 0); log(`${srcName}: ${seatName(A)} creates ${e.n} Credit token${e.n > 1 ? 's' : ''}`); break; }
    case 'useforce': { const A = e.srcCtl || sid; const has = !!GAME.seats[A]?.force && t !== 'no'; if (has) { sp(A, { force: false }); GAME.seats[A].force = false; log(`${srcName}: ${seatName(A)} uses the Force`); watch(l => l === 'when you use the force', A); } if (has === !!e.dont) { if (!has && ifNot(String(e.rest || '').replace(/^[\s.]*(?:If you do,)?[^.]*\.\s*/i, ''), A, srcName, src)) return; log(`${srcName}: ${e.dont ? 'the Force was used' : seatName(A) + ' doesn’t have the Force'}, so nothing more happens`); return; } break; }
    case 'adv': { const ids = e.self ? (src && inPlayUnit(src) ? [src] : []) : e.each ? ctlUnits(e.srcCtl || sid).filter(u => !(e.other && u.iid === src)).map(u => u.iid) : (Array.isArray(t) ? t : [t]).filter(Boolean);
      if (e.perOther) e = { ...e, n: Math.max(0, ctlUnits(e.srcCtl || sid).length - 1) };
      for (const i of ids) { if (!inst(i) || !e.n) continue; setCard(i, { adv: (inst(i).adv || 0) + e.n }); log(`${srcName}: ${cname(i)} gets ${e.n} Advantage token${e.n > 1 ? 's' : ''} (+${e.n}/+0 until its next attack or defense ends)`); } break; }
    case 'indasg': { resolveIndirect(e, e.al || aiIndirect(e, e.o), srcName); break; }
    case 'lukeno': { const x = inst(e.u); if (!x || x.z !== 'ground') break; if (t === 'no') { moveTo(e.u, 'discard', { nosave: 1 }); log(`${srcName}: ${seatName(sid)} puts him in the discard pile instead`); } else log(`${srcName}: he stays in the ground arena`); break; }
    case 'hammer': { const P = GAME.meta.patk; if (!P || P.a !== src) { log(`${srcName}: no attack in progress`); break; } if (inst(P.t)?.z === 'base') { log(`${srcName}: it's attacking a base, so nothing happens`); break; }
      let yes = t === 'yes'; if (t !== 'yes' && t !== 'no') { const tr = stats(P.t), me = stats(src); yes = me.p < tr.rem && me.p + e.ap >= tr.rem; }
      if (!yes) { log(`${srcName}: declines the +${e.ap}/+0`); break; }
      const md = { ...(P.mod || {}), ap: ((P.mod || {}).ap || 0) + e.ap }; const np = { ...P, mod: md, after: 'defeat it.', an: srcName, asrc: src }; mp({ patk: np }); GAME.meta.patk = np;
      log(`${srcName}: gets +${e.ap}/+0 for this attack and will be defeated after completing it`); break; }
    case 'dplay': { const A = e.srcCtl || sid; const dtp = new Set(defeatedThisPhase().map(x => x.iid).filter(Boolean)); const ids = zoneList(A, 'discard').filter(i => { const d = def(inst(i)); if (e.t === 'unit' && d.t !== 'Unit') return false; if (e.t === 'upgrade' && d.t !== 'Upgrade') return false; if (e.dtp && !dtp.has(i)) return false; if (e.maxc != null && (d.c || 0) > e.maxc) return false; if (e.nveh && hasTraitW(d, 'Vehicle')) return false;
        if (e.w) { const a = e.w.match(/\{(\w+)\}/); if (a && !(d.as || []).includes(ASPI[a[1]])) return false; const tw = e.w.replace(/\{\w+\}/g, '').trim(); if (tw && !(d.tr || []).some(t => t.toLowerCase() === tw.toLowerCase())) return false; }
        return costOf(A, d, i) - (e.alt && (d.tr || []).includes(e.alt.tr) ? e.alt.n : e.n) <= readyPay(A).length; });
      if (!ids.length) { announce(`${srcName}: no ${e.dtp ? 'unit defeated this phase' : (e.w ? e.w + ' ' : '') + e.t} in ${seatName(A)}’s discard pile that you can afford`); break; }
      return openPick({ kind: 'dplay', s: A, own: A, ids, elig: ids, min: e.may ? 0 : 0, max: 1, e: { rest: e.rest, n: e.n, alt: e.alt, riders: e.riders }, srcName, src, title: `${srcName}: play a card from your discard pile (${e.n} less)` }); }
    case 'resready': { const A = e.srcCtl || sid; const ids = zoneList(A, 'hand'); if (!ids.length) { log(`${srcName}: no card in hand to resource`); break; } return openPick({ kind: 'resready', s: A, own: A, ids, min: 0, max: 1, may: true, e: { rest: e.rest }, srcName, src }); }
    case 'defres1': { const A = e.srcCtl || sid; const rs = zoneList(A, 'resource').sort((a, b) => (inst(b).ex ? 1 : 0) - (inst(a).ex ? 1 : 0)); for (const i of rs.slice(0, e.n)) { log(`${srcName}: ${seatName(A)} defeats a resource (${cname(i)})`); moveTo(i, 'discard'); } break; }
    case 'forceon': { const A = e.srcCtl || sid; sp(A, { force: true }); GAME.seats[A].force = true; log(`${srcName}: the Force is with ${seatName(A)} (Force token created)`); break; }
    case 'resret': { const A = e.srcCtl || sid; const ids = zoneList(A, 'resource'); if (!ids.length) { log(`${srcName}: no resource to return`); e.rest = ''; break; } return openPick({ kind: 'resret', s: A, own: A, ids, min: 1, max: 1, e: { rest: e.rest }, srcName, src }); }
    case 'upg': case 'upgall': { if (!t || !inst(t)) break; const list = e.k === 'upg' ? [t] : upsOn(t).filter(u => upgOk(u, e, sid)).map(u => u.iid).reverse();
      for (const u of list) { const n = cname(u); if (e.how === 'return') { moveTo(u, 'hand'); log(`${srcName}: returns ${n} to its owner’s hand`); } else { defeat(u); log(`${srcName}: defeats ${n}`); } }
      if (!list.length) log(`${srcName}: no matching upgrade`); break; }
    case 'kwxp': { if (!t || !inst(t)) break; const k = kwCount(t), xp = inst(t).xp || 0; if (k <= xp) { log(`${srcName}: ${cname(t)} has ${k} keyword${k === 1 ? '' : 's'} and ${xp} Experience, so nothing happens`); break; }
      setCard(t, { xp: xp + 1 }); log(`${srcName}: ${cname(t)} (${k} keyword${k === 1 ? '' : 's'}: ${kwOf(def(inst(t))).join(', ')}) gets an Experience token`); damage(t, e.n, srcName, { by: sid, ability: true }); log(`${srcName}: then ${e.n} damage to ${cname(t)}`); kill(t); break; }
    case 'dmgdef': case 'exhdef': case 'defups': { const P = GAME.meta.patk; const d = P && inst(P.t); if (d && e.k === 'exhdef' && immune(P.t, 'exhaust', e.srcCtl || sid)) { log(`${cname(P.t)} can’t be exhausted by enemy card abilities`); break; } if (!d || !['ground', 'space'].includes(d.z)) { log(`${srcName}: the defender isn’t a unit, so nothing happens`); break; }
      if (e.k === 'exhdef') { setCard(P.t, { ex: true }); log(`${srcName}: exhausts ${cname(P.t)}`); if (!e.n) break; }
      if (e.k === 'defups') { const ups = upsOn(P.t).reverse(); for (const u of ups) defeat(u.iid); log(`${srcName}: defeats ${ups.length} upgrade${ups.length === 1 ? '' : 's'} on ${cname(P.t)}`); break; }
      let n = e.n; if (e.ifup && src && upsOn(src).length) n = e.n2; if (e.nfn === 'disccost') n = new Set(zoneList(sid, 'discard').map(i => def(inst(i)).c || 0)).size;
      if (n > 0) { const sh0 = d.sh || 0; damage(P.t, n, srcName, { by: sid, ability: true }); if (!(sh0 && (inst(P.t)?.sh || 0) < sh0)) log(`${srcName}: ${n} damage to ${cname(P.t)}`); kill(P.t); } break; }
    case 'atkmod': { const P = GAME.meta.patk; if (!P) { log(`${srcName}: no attack in progress`); break; } const md = { ...(P.mod || {}) };
      let ap = e.ap || 0; if (e.perdmg) { const tx = inst(P.t); const ds = tx ? (tx.z === 'base' ? P.t.split('-')[0] : ctrlOf({ sid: P.t.split('-')[0], x: tx })) : null; ap *= ds ? unitsOf(ds).filter(u => u.x.d > 0).length : 0; }
      md.ap = (md.ap || 0) + ap; md.dp = (md.dp || 0) + (e.dp || 0); if (e.ow) md.ow = true; if (e.first) md.first = true; if (e.nodmg) md.nodmg = true; mp({ patk: { ...P, mod: md } }); GAME.meta.patk = { ...P, mod: md };
      log(`${srcName}: ${[ap ? `${cname(P.a)} gets ${ap > 0 ? '+' : ''}${ap}/${ap < 0 ? '-' : '+'}0` : '', e.dp ? `the defender gets ${e.dp}/−0` : '', e.ow ? 'Overwhelm' : '', e.first ? 'deals combat damage first' : '', e.nodmg ? `no combat damage to ${cname(P.a)}` : ''].filter(Boolean).join(', ')} for this attack`); break; }
    case 'dmg': if (e.nfn === 'cnt') { e = { ...e, n: (e.per || 1) * (countOf(e.nq, e.srcCtl || sid, src, each[0]) ?? 0) }; log(`${srcName}: the number of ${e.nq} is ${e.n}`); } for (const i of each) { if (!i || !inst(i)) continue; if (inst(i).z === 'base') { damage(i, e.n, srcName, { by: sid, ability: true }); log(`${srcName}: ${e.n} damage to ${seatName(i.split('-')[0])}’s base`); continue; } const got = damage(i, e.n, srcName, { by: sid, ability: true }); log(`${srcName}: ${got} damage to ${cname(i)}${got < e.n ? ` (${e.n - got} prevented)` : ''}`); kill(i); } break;
    case 'dmgref': { if (!t || !inst(t) || !['ground', 'space'].includes(inst(t).z)) break; const got = damage(t, e.n, srcName, { by: sid, ability: true }); log(`${srcName}: ${got} damage to ${cname(t)}`); kill(t); break; }
    case 'shieldref': if (t && inst(t)) { setCard(t, { sh: (inst(t).sh || 0) + e.n }); log(`${srcName}: ${cname(t)} gets a Shield`); } break;
    case 'expref': if (t && inst(t)) { setCard(t, { xp: (inst(t).xp || 0) + e.n }); log(`${srcName}: ${cname(t)} gets ${e.n} Experience`); } break;
    case 'exhaustref': if (t && inst(t)) { setCard(t, { ex: true }); log(`${srcName}: exhausts ${cname(t)}`); } break;
    case 'readyref': if (t && inst(t)) { setCard(t, { ex: false }); log(`${srcName}: readies ${cname(t)}`); } break;
    case 'buffref': if (t && inst(t)) { const x = inst(t); setCard(t, { bp: (x.bp || 0) + e.bp, bh: (x.bh || 0) + e.bh }); log(`${srcName}: ${cname(t)} gets ${e.bp >= 0 ? '+' : ''}${e.bp}/${e.bh >= 0 ? '+' : ''}${e.bh} for this phase`); kill(t); } break;
    case 'buffself': if (src && inst(src)) { const x = inst(src); setCard(src, { bp: (x.bp || 0) + e.bp, bh: (x.bh || 0) + e.bh }); log(`${srcName}: gets ${e.bp >= 0 ? '+' : ''}${e.bp}/${e.bh >= 0 ? '+' : ''}${e.bh} for this phase`); kill(src); } break;
    case 'dmgself': damage(src, e.n, srcName, { by: sid, ability: true }); log(`${srcName}: ${e.n} damage to itself`); kill(src); break;
    case 'gainkw': for (const i of each) { const x = inst(i); if (!x) continue; const pk = phaseKey(); const old = x.pkw && String(x.pkw).split('|')[0] === pk ? String(x.pkw).split('|')[1] : ''; setCard(i, { pkw: `${pk}|${[old, e.kws].filter(Boolean).join(', ')}` }); log(`${srcName}: ${cname(i)} gains ${e.kws} for this phase`); } break;
    case 'powdmg': { if (!t || !inst(t)) break; const n = src && inst(src) && ['ground', 'space'].includes(inst(src).z) ? stats(src).p : (GAME.meta.lkp?.[src] ?? 0); const got = damage(t, n, srcName, { by: sid, ability: true }); log(`${srcName}: ${got} damage (its power) to ${cname(t)}`); kill(t); break; }
    case 'resself': if (src && inst(src)) { moveTo(src, 'resource', { ex: false }); log(`${srcName}: resourced`); } break;

    case 'pfx': { const A = e.srcCtl || sid, pk = phaseKey(); let ts = [];
      if (e.each) ts = fxTargets(e, A, src).filter(i => !e.kwf || hasKw(def(inst(i)), e.kwf));
      else if (e.self || e.selfPlus) { const me = src && inst(src)?.z === 'up' ? inst(src).at : src; ts = [me]; if (e.selfPlus && t && !Array.isArray(t)) ts.push(t); }
      else if (e.refPlus) { ts = [e.refT || CREF, t].filter(Boolean); }
      else if (e.grp) ts = (GAME.meta.lgrp?.k === pk ? GAME.meta.lgrp.ids : (Array.isArray(t) ? t : [t])) || [];
      else if (e.ref) ts = [Array.isArray(t) ? null : (t || e.refT)];
      else ts = [t];
      ts = [...new Set(ts.filter(i => i && inst(i) && ['ground', 'space'].includes(inst(i).z)))];
      if (!ts.length) { log(`${srcName}: no unit to affect`); break; }
      for (const i of ts) { const x = inst(i), patch = {}, bits = []; let bp = e.bp || 0, bh = e.bh || 0;
        if (e.only) { const z = x.z, mine = ctlUnits(ctrlOf({ sid: i.split('-')[0], x })).filter(u => u.x.z === z && !isLdrU(u.iid, u.x)); if (mine.length !== 1) { log(`${srcName}: ${cname(i)} isn't the only non-leader unit in its arena, so nothing happens`); continue; } }
        if (e.alt && evalCond(A, e.alt.c, src)) { bp = e.alt.bp; bh = e.alt.bh; }
        if (e.perAsp) { const n = new Set(def(x).as || []).size; bp += n; bh += n; }
        if (e.dbl) bp += stats(i).p;
        if (bp || bh) { patch.bp = (x.bp || 0) + bp; patch.bh = (x.bh || 0) + bh; bits.push(`${bp >= 0 ? '+' : ''}${bp}/${bh >= 0 ? '+' : ''}${bh}`); }
        if ((e.kws || []).length) { const old = x.pkw && String(x.pkw).split('|')[0] === pk ? String(x.pkw).split('|')[1] : ''; patch.pkw = `${pk}|${[old, ...e.kws].filter(Boolean).join(', ')}`; bits.push(`gains ${e.kws.join(', ')}`); } if ((e.kws || []).length && x.lkw && String(x.lkw).split('|')[0] === pk && !(e.lkw || []).length) { const left = String(x.lkw).split('|')[1].split(',').filter(k => k && !e.kws.includes(k)); patch.lkw = left.length ? `${pk}|${left.join(',')}` : null; }
        if ((e.lkw || []).length) { const old = x.lkw && String(x.lkw).split('|')[0] === pk ? String(x.lkw).split('|')[1] : ''; patch.lkw = `${pk}|${[old, ...e.lkw].filter(Boolean).join(',')}`; bits.push(e.lkw.includes('*') ? 'loses its keywords' : `loses ${e.lkw.join(', ')}`); }
        if (e.ltr) { patch.ltr = `${pk}|${e.ltr}`; bits.push(`loses the ${e.ltr} trait`); }
        if (e.nob) { patch.nob = pk; bits.push("can't attack bases"); } if (e.nat) { patch.nat = pk; bits.push("can't attack"); } if (e.noatk) { patch.noatk = pk; bits.push("can't be attacked"); }
        if (e.nvs) { patch.nvs = { k: pk, s: A }; bits.push(`can't attack ${seatName(A)}’s base or units`); }
        if (e.nord) { patch.nord = GAME.meta.round; bits.push("doesn't ready this regroup phase"); } if (e.nrr) { patch.nrr = GAME.meta.round; bits.push("can't ready this round"); }
        if (e.nrw && src && inst(src)) { patch.nrw = { src, k: inst(src).k }; bits.push(`can't ready while ${cname(src)} is in play`); }
        setCard(i, patch); log(`${srcName}: ${cname(i)} ${bits.join(', ')}${e.nrw || e.nord || e.nrr ? '' : ' for this phase'}`); if (bh < 0 || bp < 0) kill(i); }
      mp({ lgrp: { k: pk, ids: ts } }); break; }
    case 'paydisc': { const A = e.srcCtl || sid; const hand = zoneList(A, 'hand'); if (readyPay(A).length < e.n || !hand.length) { log(`${srcName}: can't pay ${e.n} and discard, so nothing happens`); break; } return openPick({ kind: 'paydisc', s: A, own: A, ids: hand, elig: hand, min: 0, max: 1, may: true, n: e.n, e: { rest: e.rest, srcCtl: A }, srcName, src, title: `${srcName}: pay ${e.n} and discard a card from your hand (or skip)` }); }
    case 'qgjset': mp({ qgj: { [e.srcCtl || sid]: { k: phaseKey(), src, sn: srcName } } }); log(`${srcName}: the next time you use a “When Played” ability this phase, you may use it again`); break;
    case 'jump': { const A = e.srcCtl || sid; if (!t || !inst(t)) break; const ups = attachedTo(t).filter(u => !isLdrU(u.iid, u.x) && !u.x.tok).map(u => u.iid); if (ups.length && !(isBot(A) && aiLevel())) return openPick({ kind: 'jumpup', s: A, own: A, ids: ups, elig: ups, min: 0, max: ups.length, may: true, unit: t, e: { rest: '', srcCtl: A }, srcName, src, title: `${srcName}: choose upgrades on ${cname(t)} to return to their owners' hands` }); jumpFinish(A, t, isBot(A) ? ups.filter(u => u.split('-')[0] === A || ctrlOf({ sid: u.split('-')[0], x: inst(u) }) !== A) : [], srcName); break; }
    case 'unity': { const A = e.srcCtl || sid; const us = ctlUnits(A); const n = new Set(us.map(u => def(u.x).n)).size; for (const u of us) setCard(u.iid, { bp: (u.x.bp || 0) + n, bh: (u.x.bh || 0) + n }); log(`${srcName}: ${n} different names, so each friendly unit gets +${n}/+${n} for this phase`); break; }
    case 'pgain': { const A = e.srcCtl || sid, pk = phaseKey(); const ts = e.ref || e.pick ? [t || e.refT].filter(Boolean) : fxTargets({ k: 'buff', each: true, w: e.w }, A, src); for (const i of ts) { const x = inst(i); if (!x) continue; const old = x.gtx && x.gtk === pk ? x.gtx + '\n' : ''; const patch = { gtx: old + e.gt, gtk: pk }; if (e.kws) { const o2 = x.pkw && String(x.pkw).split('|')[0] === pk ? String(x.pkw).split('|')[1] : ''; patch.pkw = `${pk}|${[o2, e.kws].filter(Boolean).join(', ')}`; } setCard(i, patch); } log(`${srcName}: ${ts.length} unit${ts.length === 1 ? '' : 's'} gain${ts.length === 1 ? 's' : ''} ${e.kws ? e.kws + ' and ' : ''}“${e.gt}” for this phase`); break; }
    case 'slym': mp({ slym: { by: e.srcCtl || sid, k: phaseKey(), n: e.n } }); log(`${srcName}: this phase, units attacking a base get -${e.n}/-0 when an opponent of ${seatName(e.srcCtl || sid)} attacks`); break;
    case 'kalani': { const A = e.srcCtl || sid; const n = GAME.meta.init === A ? e.n2 : e.n1; const e2 = { k: 'buff', bp: e.bp, bh: e.bh, w: '', other: true, upto: true, left: n, excl: src ? [src] : [] }; if (!fxTargets(e2, A, src).length) break; fire([{ src, n: srcName, lab: 'choose', body: `Give up to ${n} other unit${n > 1 ? 's' : ''} +${e.bp}/+${e.bh} for this phase (one at a time).`, fx: e2 }], A); return; }
    case 'grpbuff': { const A = e.srcCtl || sid; const e2 = { k: 'buff', bp: e.bp, bh: e.bh, w: '', upto: true, left: e.n, share: true }; if (!fxTargets(e2, A, src).length) break; fire([{ src, n: srcName, lab: 'choose', body: `Choose up to ${e.n} units that share a Trait: each gets +${e.bp}/+${e.bh} for this phase.`, fx: e2 }], A); return; }
    case 'heroes': { const A = e.srcCtl || sid; for (const tr of [e.tr1, e.tr2]) { const e2 = readFx(`Give a ${tr} unit ${e.mods} for this phase.`); if (e2 && fxTargets(e2, A, src).length) fire([{ src, n: srcName, lab: tr, body: `You may give a ${tr} unit ${e.mods} for this phase.`, fx: e2 }], A); } break; }
    case 'grpready': { const A = e.srcCtl || sid; const ids = allCards().filter(o => ['ground', 'space'].includes(o.x.z) && o.x.ex && (e.budget == null || (def(o.x).c || 0) <= e.budget)).map(o => o.iid); if (!ids.length) { log(`${srcName}: no exhausted unit to ready`); break; }
      return openPick({ kind: 'grpready', s: A, own: A, ids, elig: ids, min: 0, max: Math.min(e.n, ids.length), may: true, budget: e.budget, mods: e.mods, e: { rest: e.rest, srcCtl: A }, srcName, src, title: `${srcName}: ready up to ${e.n} units${e.budget != null ? ` with combined cost ${e.budget} or less` : ''}` }); }
    case 'lumi': { const A = e.srcCtl || sid; const ids = zoneList(A, 'discard').filter(i => def(inst(i)).t === 'Unit' && hasTraitW(def(inst(i)), e.tr)); if (!ids.length) { log(`${srcName}: no ${e.tr} unit in your discard pile`); break; } return openPick({ kind: 'lumi', s: A, own: A, ids, elig: ids, min: 0, max: Math.min(e.n, ids.length), may: true, bp: e.bp, bh: e.bh, e: { rest: e.rest, srcCtl: A }, srcName, src, title: `${srcName}: put up to ${e.n} ${e.tr} units on the bottom of your deck` }); }
    case 'traitname': { const A = e.srcCtl || sid; if (isBot(A) && aiLevel() || (typeof t === 'string' && t.length > 1 && !inst(t))) { const tr = typeof t === 'string' && t.length > 1 && !inst(t) ? t : aiTraitName(A); mp({ ltr: { by: A, tr, k: phaseKey() } }); announce(`${srcName}: ${seatName(A)} names the ${tr} trait; enemy cards lose it for this phase`); break; } fire([{ src, n: srcName, lab: 'Name a trait', body: 'Name a trait: enemy cards lose it for this phase', fx: { ...e, k: 'namepick', mode: 'trait', srcCtl: A } }], A); return; }
    case 'noev': { const A = e.srcCtl || sid; const os = opps(A); const o = e.seat || (os.length === 1 ? os[0] : (isBot(A) && aiLevel()) ? [...os].sort((a, b) => unitsOf(a).length - unitsOf(b).length)[0] : null); if (!o) { fire([{ src, n: srcName, lab: 'Choose an opponent', body: e.txt, fx: { k: 'pickseat', e: { ...e, srcCtl: A }, seats: os, actor: A } }], A); return; }
      if (ctlUnits(A).length > unitsOf(o).length) { mp({ noev: { [o]: { k: phaseKey(), sn: srcName } } }); announce(`${srcName}: ${seatName(o)} can't play events this phase`); } else log(`${srcName}: you don't control more units than ${seatName(o)}, so nothing happens`); break; }
    case 'timely': { const A = e.srcCtl || sid; const os = opps(A); const o = e.seat || (os.length === 1 ? os[0] : (isBot(A) && aiLevel()) ? [...os].sort((a, b) => resCount(b).all - resCount(a).all)[0] : null); if (!o) { fire([{ src, n: srcName, lab: 'Choose an opponent', body: e.txt, fx: { k: 'pickseat', e: { ...e, srcCtl: A }, seats: os, actor: A } }], A); return; }
      const n = Math.floor(resCount(o).all / e.per); const kind = TOKEN_KIND[e.tok.toLowerCase()] || TOKEN_KIND[(e.tok + ' token').toLowerCase()] || 'xwing'; const before = new Set(Object.keys(GAME.seats[A].cards)); if (n) createToken(A, kind, n); const nw = Object.keys(GAME.seats[A].cards).filter(i => !before.has(i)); for (const i of nw) setCard(i, { pkw: `${phaseKey()}|${e.kw}` }); log(`${srcName}: ${n} token${n === 1 ? '' : 's'} with ${e.kw} for this phase`); break; }
    case 'nop': break;
    case 'oim': { if (!t || !inst(t)) break; defeat(t); break; }
    case 'oppadv': { const A = e.srcCtl || sid; const os = opps(A).filter(o => unitsOf(o).length); if (!os.length) { log(`${srcName}: no opponent controls a unit, so nothing more happens`); return; } const o = os.length === 1 || isBot(A) ? (os.find(q => isBot(q)) || os[0]) : os[0];
      fire([{ src, n: srcName, lab: 'Advantage', body: `${seatName(o)}: give ${e.n} Advantage tokens to a unit you control.`, fx: { k: 'oppadvpick', n: e.n, A, o, rest: e.rest, w: 'friendly' } }], o); return; }
    case 'oppadvpick': { if (!t || !inst(t)) return; setCard(t, { adv: (inst(t).adv || 0) + e.n }); log(`${srcName}: ${cname(t)} gets ${e.n} Advantage tokens`); chainNext(e.A, { rest: e.rest, srcCtl: e.A }, null, srcName, src); return; }
    case 'nextrdy': mp({ nextrdy: { [e.srcCtl || sid]: { k: phaseKey(), maxp: e.maxp, sn: srcName } } }); log(`${srcName}: the next unit you play this phase with ${e.maxp} or less power enters play ready`); break;
    case 'plotdisc': mp({ disc: { ['w' + nk()]: { s: e.srcCtl || sid, n: e.n, f: { plot: true }, left: 1, until: 'phase', k: phaseKey(), src: srcName, riders: {} } } }); log(`${srcName}: the next card you play using Plot this phase costs ${e.n} less`); break;
    case 'prevn': { const i = t || e.refT; if (i && inst(i)) { setCard(i, { prevn: `${phaseKey()}|${e.n}` }); log(`${srcName}: the next time ${cname(i)} would be dealt damage this phase, prevent ${e.n}`); } break; }
    case 'premon': mp({ premon: { s: e.srcCtl || sid, k: phaseKey(), sn: srcName } }); log(`${srcName}: the next time you take the initiative this phase, all units are exhausted`); break;
    case 'enoch': { const A = e.srcCtl || sid; const rem = baseRem(A); if (isBot(A) && aiLevel()) { let n = rem > 14 ? e.max : rem > 9 ? 2 * e.per : 0; n = Math.min(n, e.max); return applyFx2(A, { ...e, k: 'enoch2' }, String(n), srcName, src); } const opts = []; for (let i = 0; i <= e.max; i += 1) opts.push(i); fire([{ src, n: srcName, lab: 'Choose', body: `Deal up to ${e.max} damage to your base. The next unit you play this phase costs ${e.n} less for every ${e.per} dealt.`, fx: { k: 'asknum', type: 'enoch', A, opts, max: e.max, per: e.per, n: e.n } }], A); return; }
    case 'enoch2': { const A = e.srcCtl || e.A || sid; const n = Math.min(+t || 0, e.max); if (n) { damage(baseOf(A), n, src); } const d = Math.floor(n / e.per) * e.n; if (d) mp({ disc: { ['w' + nk()]: { s: A, n: d, f: { t: 'Unit' }, left: 1, until: 'phase', k: phaseKey(), src: srcName, riders: {} } } }); log(`${srcName}: ${seatName(A)} deals ${n} damage to their base; the next unit costs ${d} less`); break; }
    case 'dplater': { const A0 = e.srcCtl || sid; let ids = [];
      if (e.what === 'self' || (e.what === 'it' && e.owner)) { const me = src && inst(src)?.z === 'up' ? inst(src).at : src; ids = [me]; }
      else if (e.what === 'it') ids = [t || e.refT || (src && inst(src)?.z === 'discard' ? src : CREF) || src]; else ids = e.mill ? (GAME.meta.lastmill || []) : (GAME.meta.tw?.ids || []).length ? GAME.meta.tw.ids : (GAME.meta.lastmill || []);
      ids = ids.filter(i => i && inst(i)?.z === 'discard'); if (!ids.length) { log(`${srcName}: no card in a discard pile to play later`); break; }
      let A = e.owner ? ids[0].split('-')[0] : A0;
      if (e.toOpp) { const os = opps(A0); A = e.seat || (os.length === 1 ? os[0] : (isBot(A0) && aiLevel()) ? [...os].sort((a, b) => baseRem(b) - baseRem(a))[0] : null); if (!A) { fire([{ src, n: srcName, lab: 'Choose an opponent', body: e.txt, fx: { k: 'pickseat', e: { ...e, srcCtl: A0 }, seats: os, actor: A0 } }], A0); return; } }
      for (const c of ids) mp({ lplay: { ['l' + rid(5)]: { type: 'dp', A, card: c, free: e.free, ign: e.ign, disc: e.disc || 0, k: phaseKey(), sn: srcName, src } } });
      announce(`${srcName}: this phase, ${seatName(A)} may play ${cardList(ids)} from the discard pile${e.free ? ' for free' : e.disc ? ` for ${e.disc} less` : ''} (click it in the discard pile)`, ids); break; }
    case 'dpnow': { const A = e.srcCtl || sid; let c = t || e.refT || CREF; if (e.again) { const pl = (phT().pl?.[A] || []).slice().reverse().find(p => p.iid && inst(p.iid)?.z === 'discard'); c = c && inst(c)?.z === 'discard' ? c : pl?.iid; if (src && inst(src)) { if (inst(src).l3 === phaseKey()) { log(`${srcName}: already used this phase`); break; } setCard(src, { l3: phaseKey() }); } }
      if (e.pay && !c) c = src; later(() => { if (c && inst(c)?.z === 'discard') { if (e.pay) { const cost = costOf(A, def(inst(c)), c); if (readyPay(A).length < cost) { log(`${srcName}: not enough resources`); return; } payRes(A, cost); playForeign(A, c, srcName, cost); return; } playForeign(A, c, srcName); } else log(`${srcName}: that card isn't in the discard pile`); }); break; }
    case 'ownplay': { const c = t || e.refT; if (!c || !inst(c)) break; const o = c.split('-')[0]; fire([{ src, n: srcName, lab: 'Play it?', body: `${seatName(o)} may play ${cname(c)} for free.${e.shd ? ' It gains Shielded for this phase.' : ''}`, fx: { k: 'ask2', type: 'ownplay', shd: e.shd, A: o, card: c, yl: `Play ${cname(c)} for free`, nl: 'No' } }], o); return; }
    case 'resref': { const c = t || e.refT; later(() => { if (c && inst(c)?.z === 'discard') { moveTo(c, 'resource', { ex: true }); log(`${srcName}: ${cname(c)} is resourced`); } }); break; }
    case 'resselfd': if (src && inst(src)?.z === 'discard') { moveTo(src, 'resource', { ex: true }); log(`${srcName}: resourced from the discard pile`); } break;
    case 'topself': if (src && inst(src)?.z === 'discard') { moveTo(src, 'deck'); log(`${srcName}: put on top of the deck`); } else { log(`${srcName}: not in the discard pile`); return; } break;
    case 'retself': if (src && inst(src)?.z === 'discard') { moveTo(src, 'hand'); log(`${srcName}: returned to hand`); } break;
    case 'spark': { const A = e.srcCtl || sid; const dtp = new Set(defeatedThisPhase().map(x => x.iid)); const ids = zoneList(A, 'discard').filter(i => def(inst(i)).t === 'Unit'); if (!ids.length) break; return openPick({ kind: 'spark', s: A, own: A, ids, elig: ids, min: 1, max: 1, dtp: [...dtp], e: { rest: e.rest, srcCtl: A }, srcName, src, title: `${srcName}: choose a unit in your discard pile (resourced if it was defeated this phase)` }); }
    case 'dtpret': { const A = e.srcCtl || sid; const dtp = new Set(defeatedThisPhase().map(x => x.iid)); const ids = zoneList(A, 'discard').filter(i => def(inst(i)).t === 'Unit' && dtp.has(i)); if (!ids.length) { log(`${srcName}: no unit defeated this phase in your discard pile`); break; } return openPick({ kind: 'dtpret', s: A, own: A, ids, elig: ids, min: 0, max: Math.min(e.n, ids.length), may: true, e: { rest: e.rest, srcCtl: A }, srcName, src, title: `${srcName}: return up to ${e.n} units to your hand` }); }
    case 'capdisc': { const c = t || CREF || e.refT; if (!src || !inst(src) || !c || inst(c)?.z !== 'discard') { log(`${srcName}: nothing to capture`); break; } if (inst(src).au === GAME.meta.round) { log(`${srcName}: already used this round`); break; } setCard(src, { au: GAME.meta.round }); moveTo(c, 'captured', { at: src }); setCard(c, { at: src }); log(`${srcName}: captures ${cname(c)} from the discard pile`); break; }
    case 'tz2': { const A = e.srcCtl || sid; const ids = zoneList(A, 'discard').filter(i => { const d = def(inst(i)); return d.t === 'Unit' && (d.as || []).includes('Villainy') && (d.c || 0) <= e.max; }); if (!ids.length) { log(`${srcName}: no Villainy unit costing ${e.max} or less in your discard pile`); break; } return openPick({ kind: 'tz2', s: A, own: A, ids, elig: ids, min: 0, max: 1, may: true, tr1: e.tr1, tr2: e.tr2, e: { rest: e.rest, srcCtl: A }, srcName, src, title: `${srcName}: you may play a Villainy unit from your discard pile for free` }); }
    case 'kyloup': { const A = e.srcCtl || sid; if (!src || !['ground', 'space'].includes(inst(src)?.z)) break; const ids = zoneList(A, 'discard').filter(i => def(inst(i)).t === 'Upgrade' && costOf0(A, def(inst(i)), i, src) <= readyPay(A).length); if (!ids.length) { log(`${srcName}: no upgrade in your discard pile you can afford`); break; } return openPick({ kind: 'kyloup', s: A, own: A, ids, elig: ids, min: 0, max: 1, may: true, host: src, e: { rest: '', srcCtl: A }, srcName, src, title: `${srcName}: play an upgrade from your discard pile on ${cname(src)} (paying its cost), or stop` }); }
    case 'readygrp': { const g = GAME.meta.lgrp?.k === phaseKey() ? GAME.meta.lgrp.ids : []; for (const i of g) if (inst(i)) setCard(i, { ex: false }); log(`${srcName}: readies them`); break; }
    case 'readyres1': { const A = e.srcCtl || sid; const r = zoneList(A, 'resource').find(i => inst(i).ex); if (r) { setCard(r, { ex: false }); log(`${srcName}: readies a resource`); } break; }
    case 'sanhill': { const A = e.srcCtl || sid; const n = defeatedThisPhase().filter(x => x.s === A).length; let k = 0; for (const r of zoneList(A, 'resource')) { if (k >= n) break; if (inst(r).ex) { setCard(r, { ex: false }); k++; } } log(`${srcName}: ${n} friendly unit${n === 1 ? '' : 's'} defeated this phase, readies ${k} resource${k === 1 ? '' : 's'}`); break; }
    case 'yul': { const A = e.srcCtl || sid; if (isBot(A) && aiLevel() || e.pick) { const kw = e.pick || (ctlUnits(A).filter(u => hasTraitW(def(u.x), e.tr)).some(u => stats(u.iid).rem <= 3) ? 'Shielded' : 'Sentinel'); if (src && inst(src)) setCard(src, { yul: { kw: e.opts.includes(kw) ? kw : e.opts[0], tr: e.tr } }); log(`${srcName}: friendly ${e.tr} units gain ${kw} while it is in play`); break; } fire([{ src, n: srcName, lab: 'Choose a keyword', body: `Each friendly ${e.tr} unit gains the chosen keyword while this unit is in play.`, fx: { k: 'asknum', type: 'yul', A, opts: e.opts, e } }], A); return; }
    case 'maulsaber': { const A = e.srcCtl || sid; const h = src && inst(src)?.at; if (!h || !inst(h) || !(def(inst(h)).n || '').startsWith(e.nm.replace(/\s.*$/, '')) || !String(def(inst(h)).n).includes(e.nm.split(' ').pop())) { log(`${srcName}: attached unit isn't ${e.nm}`); break; } if (inst(h).ex) { log(`${srcName}: ${cname(h)} is exhausted`); break; } const e2 = readFx('Attack with attached unit.'); if (!e2) break; e2.refAt = true; e2.bonus = { ...(e2.bonus || {}), ow: true }; e2.noBase = true; mp({ nextAtk: { a: h, mod: { ow: true }, noBase: true } }); fire([{ src, n: srcName, lab: 'Attack', body: `You may attack with ${cname(h)}. For this attack, it gains Overwhelm and can't attack bases.`, fx: { k: 'attackwith', ref: true, refT: h, refAt: true, txt: '', self: false, other: false, w: '', aspects: [], traits: [], costLe: null, exOk: false, entered: false, noBase: true, bonus: { p: 0, ow: true, sab: false, rs: 0 } } }], A); return; }
    case 'namecard': { const A = e.srcCtl || sid; if (e.mode === 'tax' && e.look && !e.looked) { const os = opps(A); const o = e.seat || (os.length === 1 ? os[0] : (isBot(A) && aiLevel()) ? rivalOf(A) : null); if (!o) { fire([{ src, n: srcName, lab: 'Choose an opponent', body: 'Choose whose hand to look at', fx: { k: 'pickseat', e: { ...e, srcCtl: A }, seats: os, actor: A } }], A); return; } log(`${srcName}: ${seatName(A)} looks at ${seatName(o)}’s hand`); e = { ...e, looked: o }; if (!isBot(A)) openPick({ kind: 'view', s: A, own: o, ids: zoneList(o, 'hand'), elig: [], min: 0, max: 0, may: true, e: { rest: '' }, srcName, src, title: `${srcName}: ${seatName(o)}’s hand` }); }
      if (isBot(A) && aiLevel()) { const nm = aiNameCard(A, e); return applyNamed(A, e, nm, srcName, src); }
      fire([{ src, n: srcName, lab: 'Name a card', body: `Name a card: ${e.txt}`, fx: { ...e, k: 'namepick', srcCtl: A } }], A); return; }
    case 'namepick': { if (e.mode === 'trait') { const A = e.srcCtl || sid; const tr = typeof t === 'string' && t.length > 1 && !inst(t) ? t : aiTraitName(A); mp({ ltr: { by: A, tr, k: phaseKey() } }); announce(`${srcName}: ${seatName(A)} names the ${tr} trait; enemy cards lose it for this phase`); break; } } { }
    case 'namepick_card': { const A = e.srcCtl || sid; const nm = typeof t === 'string' && t.length > 1 && !inst(t) ? t : aiNameCard(A, e); return applyNamed(A, e, nm, srcName, src); }
    case 'handlook': { const A = e.srcCtl || sid; if (e.def && !e.seat) { const ds = defSeatOf() || GAME.meta.lastpa?.bo || (GAME.meta.lastpa?.t ? (inst(GAME.meta.lastpa.t)?.z === 'base' ? GAME.meta.lastpa.t.split('-')[0] : ctrlOf({ sid: GAME.meta.lastpa.t.split('-')[0], x: inst(GAME.meta.lastpa.t) || {} })) : null); if (!ds || ds === A || !zoneList(ds, 'hand').length) { log(`${srcName}: the defending player has no cards in hand`); return; } e = { ...e, seat: ds }; } const os = opps(A).filter(o => zoneList(o, 'hand').length); let o = e.seat || (os.length === 1 ? os[0] : (isBot(A) && aiLevel()) ? os.sort((a, b) => zoneList(b, 'hand').length - zoneList(a, 'hand').length)[0] : null); if (!os.length) { log(`${srcName}: no opponent has cards in hand`); break; } if (!o) { fire([{ src, n: srcName, lab: 'Choose an opponent', body: 'Choose whose hand to look at', fx: { k: 'pickseat', e: { ...e, srcCtl: A }, seats: os, actor: A } }], A); return; }
      const hand = zoneList(o, 'hand'); log(`${srcName}: ${seatName(A)} looks at ${seatName(o)}’s hand`); openPick({ kind: 'hlook', s: A, own: o, actor: A, ids: hand, elig: hand, min: e.may ? 0 : 1, max: 1, may: !!e.may, redraw: e.redraw, talzin: e.talzin, e: { rest: e.rest, srcCtl: A }, srcName, src, title: `${srcName}: ${seatName(o)}’s hand${e.may ? '. You may discard a card.' : '. Discard a card.'}` }); return; }
    case 'hfq': { const A = e.srcCtl || sid; if (!t || !inst(t)) break; setCard(t, { ex: true }); const o = ctrlOf({ sid: t.split('-')[0], x: inst(t) }); const as = def(inst(t)).as || []; const hand = zoneList(o, 'hand'); const elig = hand.filter(i => (def(inst(i)).as || []).some(a => as.includes(a))); log(`${srcName}: exhausts ${cname(t)} and looks at ${seatName(o)}’s hand`); if (!hand.length) break;
      openPick({ kind: 'hlook', s: A, own: o, actor: A, ids: hand, elig, min: elig.length ? 1 : 0, max: elig.length ? 1 : 0, e: { rest: e.rest, srcCtl: A }, srcName, src, title: `${srcName}: discard a card that shares an aspect with ${cname(t)} (${as.join('/') || 'none'})` }); return; }
    case 'beguile': { const A = e.srcCtl || sid; const os = opps(A); let o = e.seat || (os.length === 1 ? os[0] : (isBot(A) && aiLevel()) ? rivalOf(A) : null); if (!o) { fire([{ src, n: srcName, lab: 'Choose an opponent', body: e.txt, fx: { k: 'pickseat', e: { ...e, srcCtl: A }, seats: os, actor: A } }], A); return; }
      log(`${srcName}: ${seatName(A)} looks at ${seatName(o)}’s hand`); if (!isBot(A)) openPick({ kind: 'view', s: A, own: o, ids: zoneList(o, 'hand'), elig: [], min: 0, max: 0, may: true, e: { rest: '' }, srcName, src, title: `${srcName}: ${seatName(o)}’s hand` });
      const e2 = readFx(`Return a non-leader unit that costs ${e.lim} or less to its owner's hand.`); if (e2) { e2.ctlSeat = o; e2.srcCtl = A; if (fxTargets(e2, A, src).length) fire([{ src, n: srcName, lab: 'return a unit', body: `Return a non-leader unit ${seatName(o)} controls that costs ${e.lim} or less to its owner’s hand.`, fx: e2 }], A); else log(`${srcName}: ${seatName(o)} controls no such unit`); } break; }
    case 'revint': { const A = e.srcCtl || sid; const L = live(); const ord = (() => { const i = L.indexOf(A); return i < 0 ? L : [...L.slice(i), ...L.slice(0, i)]; })(); announce(`${srcName}: each player reveals their hand`); const id = rid(5); mp({ rvi: { [id]: { left: ord.length, seats: ord, sn: srcName } } });
      for (const c of ord) { const iL = L.indexOf(c), right = L[(iL - 1 + L.length) % L.length]; const hand = zoneList(right, 'hand'); openPick({ kind: 'rvi', s: c, own: right, actor: c, ids: hand, elig: hand, min: hand.length ? 1 : 0, max: hand.length ? 1 : 0, rvi: id, e: { rest: '' }, srcName, src, title: `${srcName}: discard a card from ${seatName(right)}’s hand` }); } return; }
    case 'keeper': { const A = e.srcCtl || sid; const ks = zoneList(A, 'hand').filter(i => (def(inst(i)).n || '').toLowerCase() === e.nm.toLowerCase()); if (ks.length < 2) { log(`${srcName}: fewer than 2 cards named ${e.nm} in hand`); break; } if (!GAME.meta.patk) break; fire([{ src, n: srcName, lab: 'Keeper of Skara Nal', body: `Discard 2 cards named ${e.nm} to give this unit +${e.n}/+0 and Overwhelm for this attack?`, fx: { k: 'ask2', type: 'keeper', A, ids: ks.slice(0, 2), n: e.n, yl: `Discard 2 and get +${e.n}/+0`, nl: 'No' } }], A); return; }
    case 'daka': { const A = e.srcCtl || sid; const us = ctlUnits(A).filter(u => hasTraitW(def(u.x), e.tr) && (def(u.x).n || '') !== e.nm); if (!us.length) { log(`${srcName}: no friendly ${e.tr} unit to defeat`); break; } fire([{ src, n: srcName, lab: 'defeat', body: `You may defeat a friendly ${e.tr} unit not named ${e.nm}, then play it from your discard pile for free.`, fx: { k: 'dakapick', srcCtl: A, ids: us.map(u => u.iid), harm: false } }], A); return; }
    case 'dakapick': { const A = e.srcCtl || sid; if (!t || !inst(t)) break; defeat(t); later(() => { if (inst(t)?.z === 'discard') playForeign(A, t, srcName); }); break; }
    case 'boga': { const A = e.srcCtl || sid; const ids = zoneList(A, 'discard').filter(i => def(inst(i)).t === 'Unit' && !hasTraitW(def(inst(i)), 'Vehicle') && def(inst(i)).n !== e.nm); if (!ids.length) { log(`${srcName}: no unit in your discard pile qualifies`); break; } openPick({ kind: 'bogapk', s: A, own: A, ids, elig: ids, min: 1, max: 1, disc: e.disc, e: { rest: e.rest, srcCtl: A }, srcName, src, title: `${srcName}: choose a unit you may play from your discard pile this phase (${e.disc} less)` }); return; }
    case 'unfett': { const h = src && inst(src)?.at; if (!h || !inst(h)) break; const n = attachedTo(h).filter(u => (def(u.x).n || '') !== 'Advantage').length; setCard(h, { adv: (inst(h).adv || 0) + n }); log(`${srcName}: ${cname(h)} gets ${n} Advantage token${n === 1 ? '' : 's'}`); break; }
    case 'huntres': { const A = e.srcCtl || sid; const ids = zoneList(A, 'resource'); if (!ids.length) break; openPick({ kind: 'huntres', s: A, own: A, ids, elig: ids, min: 0, max: 1, may: true, e: { rest: e.rest, srcCtl: A }, srcName, src, title: `${srcName}: reveal a resource (if it shares a name with a friendly unique unit, it returns to hand)` }); return; }
    case 'trench4': { const A = e.srcCtl || sid; const ids = (GAME.seats[A].deck || []).slice(0, 4); if (!ids.length) break; announce(`${srcName}: ${seatName(A)} reveals ${cardList(ids)}`, ids); const os = opps(A); const o = e.seat || (os.length === 1 ? os[0] : (isBot(A) && aiLevel()) ? rivalOf(A) : null); if (!o) { fire([{ src, n: srcName, lab: 'Choose an opponent', body: 'Choose which opponent discards 2 of the revealed cards', fx: { k: 'pickseat', e: { ...e, srcCtl: A }, seats: os, actor: A } }], A); return; }
      const nd = Math.min(2, ids.length); openPick({ kind: 'tr4a', s: o, own: A, ids, elig: ids, min: nd, max: nd, by: A, e: { rest: e.rest, srcCtl: A }, srcName, src, title: `${srcName}: choose 2 of ${seatName(A)}’s revealed cards to discard` }); return; }
    case 'thrawnrev': { const A = e.srcCtl || sid; const ls = live().filter(o => (GAME.seats[o].deck || []).length); let o = e.seat || (ls.length === 1 ? ls[0] : (isBot(A) && aiLevel()) ? ls[Math.floor(Math.random() * ls.length)] : null); if (!ls.length) break; if (!o) { fire([{ src, n: srcName, lab: 'Choose a deck', body: 'Choose whose top card to reveal', fx: { k: 'pickseat', e: { ...e, srcCtl: A }, seats: ls, actor: A } }], A); return; }
      const tp = GAME.seats[o].deck[0]; const c = def(inst(tp)).c || 0; announce(`${srcName}: reveals ${cname(tp)} (cost ${c}) from ${seatName(o)}’s deck`, [tp]); const e2 = readFx(`Exhaust a unit that costs ${c} or less.`); if (e2) { e2.srcCtl = A; if (!fxTargets(e2, A, src).length) { log(`${srcName}: no unit costs ${c} or less`); break; } fire([{ src, n: srcName, lab: 'exhaust', body: `Exhaust a unit that costs ${c} or less.`, fx: e2 }], A); } break; }
    case 'hanres': { const A = e.srcCtl || sid; if (e.from === 'top') { const tp = (GAME.seats[A].deck || [])[0]; if (!tp) break; moveTo(tp, 'resource', { ex: false }); log(`${srcName}: ${seatName(A)} puts the top card of their deck into play as a ready resource`); mp({ adelay: { ['a' + rid(5)]: { sid: A, n: srcName } } }); break; }
      const ids = zoneList(A, 'hand'); if (!ids.length) { log(`${srcName}: no cards in hand`); break; } openPick({ kind: 'hanhand', s: A, own: A, ids, elig: ids, min: 1, max: 1, e: { rest: e.rest, srcCtl: A }, srcName, src, title: `${srcName}: choose a card to put into play as a ready resource` }); return; }
    case 'hanrev': { const A = e.srcCtl || sid; const tp = (GAME.seats[A].deck || [])[0]; const c = tp ? def(inst(tp)).c || 0 : null; if (tp) announce(`${srcName}: reveals ${cname(tp)} (cost ${c})`, [tp]); const e2 = readFx('Attack with a unit.'); if (!e2) break; e2.srcCtl = A; e2.hodd = c; fire([{ src, n: srcName, lab: 'attack', body: `Attack with a unit${c != null && c % 2 ? ` (a unit with a different odd cost gets +1/+0; revealed cost ${c})` : ''}.`, fx: e2 }], A); return; }
    case 'tearres': { const A = e.srcCtl || sid; const os = opps(A).filter(o => zoneList(o, 'resource').length); let o = e.seat || (os.length === 1 ? os[0] : (isBot(A) && aiLevel()) ? os.sort((a, b) => zoneList(b, 'resource').length - zoneList(a, 'resource').length)[0] : null); if (!os.length) break; if (!o) { fire([{ src, n: srcName, lab: 'Choose an opponent', body: e.txt, fx: { k: 'pickseat', e: { ...e, srcCtl: A }, seats: os, actor: A } }], A); return; }
      const ids = zoneList(o, 'resource'); const elig = ids.filter(i => ['Unit', 'Event'].includes(def(inst(i)).t)); openPick({ kind: 'tearpk', s: A, own: o, ids, elig, min: 0, max: 1, may: true, e: { rest: e.rest, srcCtl: A }, srcName, src, title: `${srcName}: ${seatName(o)}’s resources. You may play 1 of them for free.`, note: 'Units and events can be played here. Upgrades need to be played by hand.' }); return; }
    case 'rwalk': { const A = e.srcCtl || sid; const tp = (GAME.seats[A].deck || [])[0]; if (!tp) break; fire([{ src, n: srcName, lab: 'Top card of your deck', body: `Your top card is ${cname(tp)}. Draw it, or discard it and heal ${e.n} damage from your base?`, fx: { k: 'ask2', type: 'rwalk', A, card: tp, n: e.n, yl: `Draw ${cname(tp)}`, nl: `Discard it and heal ${e.n}` } }], A); return; }
    case 'stockpile': { const A = e.srcCtl || sid; if (src && inst(src)) moveTo(src, 'resource', { ex: true }); const tp = (GAME.seats[A].deck || [])[0]; if (tp) moveTo(tp, 'resource', { ex: true }); log(`${srcName}: ${seatName(A)} resources this event and the top card of their deck`); break; }
    case 'cause': { const A = e.srcCtl || sid; const ids = (GAME.seats[A].deck || []).slice(0, e.n); if (!ids.length) break; const k = ids.filter(i => (def(inst(i)).as || []).includes(ASPI[e.asp])).length; announce(`${srcName}: ${seatName(A)} reveals ${cardList(ids)} (${k} ${ASPI[e.asp] || e.asp})`, ids);
      if (k) fire(Array.from({ length: k }, (_, j) => ({ src, n: srcName, lab: `damage (${j + 1} of ${k})`, body: `Deal ${e.d} damage to an enemy base.` })), A);
      openPick({ kind: 'scry', s: A, own: A, ids, elig: ids, min: 0, max: ids.length, may: true, disc: true, e: { rest: e.rest, srcCtl: A }, srcName, src, title: `${srcName}: choose any revealed cards to discard (the rest go back on top)` }); return; }
    case 'c3po': { const A = e.srcCtl || sid; if (!(GAME.seats[A].deck || []).length) break; fire([{ src, n: srcName, lab: 'Choose a number', body: 'Choose a number. If the top card of your deck costs that much, you may reveal and draw it.', fx: { k: 'asknum', A, opts: [0, 1, 2, 3, 4, 5, 6, 7, 8] } }], A); return; }
    case 'asknum': { if (e.type === 'zask') return zAsk(e, t, srcName, src); if (e.type === 'kelna') return applyFx2(e.A, { k: 'kelna2', A: e.A, srcCtl: e.A, per: e.per }, /^\d+$/.test(String(t)) ? String(t) : '0', srcName, src); if (e.type === 'enoch') return applyFx2(e.A, { k: 'enoch2', A: e.A, srcCtl: e.A, max: e.max, per: e.per, n: e.n }, /^\d+$/.test(String(t)) ? String(t) : '0', srcName, src); if (e.type === 'yul') return applyFx2(e.A, { ...e.e, srcCtl: e.A, pick: typeof t === 'string' && e.opts.includes(t) ? t : null }, null, srcName, src); } { }
    case 'asknum_c3po': { const A = e.A; let n = /^\d+$/.test(String(t)) ? +t : null; if (n == null) { const cnt = {}; for (const i of GAME.seats[A].deck || []) { const c = def(inst(i)).c || 0; cnt[c] = (cnt[c] || 0) + 1; } n = +Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]?.[0] || 2; }
      const tp = (GAME.seats[A].deck || [])[0]; if (!tp) break; const c = def(inst(tp)).c || 0; if (c === n) { moveTo(tp, 'hand'); announce(`${srcName}: ${seatName(A)} chose ${n}, reveals ${cname(tp)} and draws it`, [tp]); } else log(`${srcName}: ${seatName(A)} chose ${n}; the top card doesn’t match, so it stays on top`); break; }
    case 'foresee': { const A = e.srcCtl || sid; const tp = (GAME.seats[A].deck || [])[0]; if (!tp) break; if (!GAME.seats[A].force) { log(`${srcName}: ${seatName(A)} doesn’t have the Force, so the top card stays`); if (!isBot(A)) openPick({ kind: 'view', s: A, own: A, ids: [tp], elig: [], min: 0, max: 0, may: true, e: { rest: '' }, srcName, src, title: `${srcName}: your top card` }); break; }
      fire([{ src, n: srcName, lab: 'Top card of your deck', body: `Your top card is ${cname(tp)}. Use the Force to play it for ${e.disc} less?`, fx: { k: 'ask2', type: 'foresee', A, card: tp, disc: e.disc, yl: `Use the Force and play ${cname(tp)}`, nl: 'No' } }], A); return; }
    case 'verm': { const A = e.srcCtl || sid; if (e.surv && !(src && inst(src) && ['ground', 'space'].includes(inst(src).z))) { log(`${srcName}: this unit didn’t survive`); break; } const ls = live().filter(o => (GAME.seats[o].deck || []).length); if (!ls.length) break;
      if (!e.deck) { const o = (isBot(A) && aiLevel()) ? A : ls.length === 1 ? ls[0] : null; if (!o) { fire([{ src, n: srcName, lab: 'Choose a deck', body: 'Choose whose top card to reveal', fx: { k: 'pickseat', e: { ...e, srcCtl: A, stage: 'deck' }, seats: ls, actor: A } }], A); return; } e = { ...e, deck: o }; }
      const tp = GAME.seats[e.deck].deck[0]; if (!e.pl) { announce(`${srcName}: reveals ${cname(tp)} (cost ${def(inst(tp)).c || 0}) from ${seatName(e.deck)}’s deck`, [tp]); const pl = (isBot(A) && aiLevel()) ? A : live().length === 1 ? A : null; if (!pl) { fire([{ src, n: srcName, lab: 'Choose a player', body: `Choose who may play ${cname(tp)} for free`, fx: { k: 'pickseat', e: { ...e, srcCtl: A, stage: 'pl' }, seats: live(), actor: A } }], A); return; } e = { ...e, pl }; }
      fire([{ src, n: srcName, lab: `${seatName(e.pl)} decides`, body: `You may play ${cname(tp)} for free. If you do, a different player creates ${def(inst(tp)).c || 0} Credit tokens.`, fx: { k: 'ask2', type: 'verm', A, o: e.pl, card: tp, yl: `Play ${cname(tp)} for free`, nl: 'No' } }], e.pl); return; }
    case 'slicer': { const A = e.srcCtl || sid; const ls = live().filter(o => (GAME.seats[o].deck || []).length); let o = e.seat || (ls.length === 1 ? ls[0] : (isBot(A) && aiLevel()) ? rivalOf(A) || A : null); if (!ls.length) break; if (!o) { fire([{ src, n: srcName, lab: 'Choose a deck', body: 'Choose whose top 2 cards to reveal', fx: { k: 'pickseat', e: { ...e, srcCtl: A }, seats: ls, actor: A } }], A); return; }
      const ids = GAME.seats[o].deck.slice(0, e.n); const trs = [...new Set(ids.flatMap(i => def(inst(i)).tr || []))]; announce(`${srcName}: reveals ${cardList(ids)} from ${seatName(o)}’s deck`, ids); const rest = (GAME.seats[o].deck || []).filter(i => !ids.includes(i)); sp(o, { deck: [...rest, ...(e.rnd ? shuffle([...ids]) : ids)] });
      const e2 = { k: 'exhtr', trs, srcCtl: A, harm: true, txt: 'Exhaust a unit that shares a Trait with one of those cards' }; if (fxTargets(e2, A, src).length) fire([{ src, n: srcName, lab: 'exhaust', body: `You may exhaust a unit with one of these Traits: ${trs.join(', ') || 'none'}.`, fx: e2 }], A); else log(`${srcName}: no unit shares a Trait with those cards`); break; }
    case 'exhtr': if (t && inst(t)) { setCard(t, { ex: true }); log(`${srcName}: exhausts ${cname(t)}`); } break;
    case 'therm': { const A = e.srcCtl || sid; const os = opps(A).filter(o => (GAME.seats[o].deck || []).length); const o = e.seat || (os.length === 1 ? os[0] : (isBot(A) && aiLevel()) ? rivalOf(A) : null); if (os.length && !o) { fire([{ src, n: srcName, lab: 'Choose an opponent', body: 'Choose whose top card to reveal', fx: { k: 'pickseat', e: { ...e, srcCtl: A }, seats: os, actor: A } }], A); return; }
      const ids = [(GAME.seats[A].deck || [])[0], o ? GAME.seats[o].deck[0] : null].filter(Boolean); const k = ids.filter(i => (def(inst(i)).c || 0) >= e.c).length; announce(`${srcName}: reveals ${cardList(ids)}`, ids); if (k && src && inst(src)) { setCard(src, { bp: (inst(src).bp || 0) - e.p * k, bh: (inst(src).bh || 0) - e.h * k }); log(`${srcName}: gets -${e.p * k}/-${e.h * k} for this phase`); sweepSoon(); } break; }
    case 'cocky': { const A = e.srcCtl || sid; if (!t || !inst(t)) break; cockyStep(A, t, 0, srcName, src, e); return; }
    case 'elia': { const A = e.srcCtl || sid; const os = opps(A).filter(o => zoneList(o, 'resource').length); let o = e.seat || (os.length === 1 ? os[0] : (isBot(A) && aiLevel()) ? rivalOf(A) : null); if (!os.length) break; if (o && !os.includes(o)) o = os[0]; if (!o) { fire([{ src, n: srcName, lab: 'Choose an opponent', body: e.txt, fx: { k: 'pickseat', e: { ...e, srcCtl: A }, seats: os, actor: A } }], A); return; }
      const ids = shuffleA(zoneList(o, 'resource')).slice(0, e.n); openPick({ kind: 'eliapk', s: A, own: o, ids, elig: ids, min: 0, max: 1, may: true, e: { rest: e.rest, srcCtl: A }, srcName, src, title: `${srcName}: ${e.n} of ${seatName(o)}’s resources. You may defeat 1.` }); return; }
    case 'unless': { const A = e.srcCtl || sid; if (!t || !inst(t)) break; const o = ctrlOf({ sid: t.split('-')[0], x: inst(t) }); const what = e.act === 'dmg' ? `take ${e.n} damage` : e.act === 'exh' ? 'be exhausted' : 'return to its owner’s hand';
      const yl = e.alt === 'disc' ? 'Discard a card instead' : e.alt === 'pay' ? `Pay ${e.pay} instead` : e.alt === 'no' ? `Say “no” (${seatName(A)} draws ${e.drw})` : 'Say “It could be worse.”';
      fire([{ src, n: srcName, lab: `${seatName(o)} decides`, body: `${cname(t)} will ${what} unless you ${e.alt === 'disc' ? 'discard a card from your hand' : e.alt === 'pay' ? `pay ${e.pay}` : e.alt === 'no' ? 'say “no” (then ' + seatName(A) + ' draws ' + e.drw + ')' : 'say “It could be worse.” (then ' + seatName(A) + ' may play It’s Worse for free)'}.`, fx: { k: 'ask2', type: 'unless', A, o, u: t, act: e.act, n: e.n, alt: e.alt, pay: e.pay, drw: e.drw, yl, nl: `Let it ${what}` } }], o); return; }
    case 'ask2': { const yes = t === 'yes' ? true : t === 'no' ? false : aiAsk2(e); resolveAsk2(e, yes, srcName, src); return; }
    case 'oppch': { const A = e.srcCtl || sid; const os = opps(A).filter(o => ctlUnits(o).length); let o = e.seat || (os.length === 1 ? os[0] : null); if (!os.length) { log(`${srcName}: no opponent controls a unit`); break; } if (!o) { if (isBot(A) && aiLevel()) o = rivalOf(A); if (!o || !os.includes(o)) o = isBot(A) ? os[0] : null; if (!o) { fire([{ src, n: srcName, lab: 'Choose an opponent', body: e.txt, fx: { k: 'pickseat', e: { ...e, srcCtl: A }, seats: os, actor: A } }], A); return; } }
      const ids = ctlUnits(o).map(u => u.iid); openPick({ kind: 'ochpick', s: o, own: o, ids, elig: ids, min: 1, max: 1, n: e.n, by: A, e: { rest: e.rest, srcCtl: A }, srcName, src, title: `${srcName}: choose a unit you control to take ${e.n} damage` }); return; }
    case 'perpldmg': { const A = e.srcCtl || sid; let any = 0; for (const o of live()) { const ids = ctlUnits(o).map(u => u.iid); if (!ids.length) continue; any = 1; openPick({ kind: 'ppdmg', s: A, own: o, ids, elig: ids, min: 1, max: 1, n: e.n, e: { rest: '' }, srcName, src, title: `${srcName}: deal ${e.n} damage to a unit ${o === A ? 'you control' : seatName(o) + ' controls'}` }); } if (!any) log(`${srcName}: no units in play`); break; }
    case 'eachdisc': { const A = e.srcCtl || sid; let any = 0; for (const o of live()) { const hand = zoneList(o, 'hand'); const n = e.keep != null ? Math.max(0, hand.length - e.keep) : hand.length >= e.min ? Math.min(e.n, hand.length) : 0; if (!n) continue; any = 1; openPick({ kind: 'discard', s: o, own: o, ids: hand, elig: hand, min: n, max: n, e: { rest: '' }, srcName, src, title: `${srcName}: discard ${n} card${n > 1 ? 's' : ''} from your hand` }); } if (!any) log(`${srcName}: no player has to discard`); break; }
    case 'ihnc': { const A = e.srcCtl || sid; const ids = allCards().filter(o => ['ground', 'space'].includes(o.x.z) && !isLdrU(o.iid, o.x)).map(o => o.iid); if (!ids.length) { log(`${srcName}: no non-leader units`); break; } openPick({ kind: 'ihnc1', s: A, own: A, ids, elig: ids, min: 1, max: 2, e: { rest: e.rest, srcCtl: A }, srcName, src, title: `${srcName}: choose up to 2 non-leader units` }); return; }
    case 'impro': { const A = e.srcCtl || sid; const id = rid(5); const seats = live().filter(o => ctlUnits(o).some(u => !u.x.ex && !isLdrU(u.iid, u.x))); if (seats.length < 2) { log(`${srcName}: fewer than 2 players control a ready non-leader unit, so nothing happens`); break; } mp({ imp: { [id]: { A, seats, ch: {}, sn: srcName, src } } }); for (const o of seats) { const ids = ctlUnits(o).filter(u => !u.x.ex && !isLdrU(u.iid, u.x)).map(u => u.iid); openPick({ kind: 'impick', s: A, own: o, ids, elig: ids, min: 1, max: 1, impId: id, e: { rest: '' }, srcName, src, title: `${srcName}: choose a ready non-leader unit ${o === A ? 'you control' : seatName(o) + ' controls'}` }); } return; }
    case 'oppchoose': { const A = e.srcCtl || sid; const os = opps(A); let o = e.seat || (os.length === 1 ? os[0] : null); if (!o) { if (isBot(A) && aiLevel()) o = rivalOf(A); else { fire([{ src, n: srcName, lab: 'Choose an opponent', body: 'Choose which opponent picks the option', fx: { k: 'pickseat', e: { ...e, srcCtl: A }, seats: os, actor: A } }], A); return; } }
      fire([{ src, n: srcName, lab: `${seatName(o)} chooses for ${seatName(A)}`, body: `Choose one for ${seatName(A)}: (1) ${e.o1} (2) ${e.o2}`, fx: { k: 'ask2', type: 'oppchoose', A, o, o1: e.o1, o2: e.o2, yl: '1: ' + e.o1, nl: '2: ' + e.o2 } }], o); return; }
    case 'takeself': { const A = e.srcCtl || sid; if (!src || !inst(src)) break; const own = src.split('-')[0]; setCard(src, { ctrl: own === A ? null : A }); announce(`${srcName}: ${seatName(A)} takes control of ${cname(src)}`); break; }
    case 'shufdisc': { const A = e.srcCtl || sid; const os = opps(A); let o = e.seat || (os.length === 1 ? os[0] : null); if (!o) { if (isBot(A) && aiLevel()) o = [...os].sort((a, b) => zoneList(b, 'discard').length - zoneList(a, 'discard').length)[0]; else { fire([{ src, n: srcName, lab: 'Choose an opponent', body: e.txt, fx: { k: 'pickseat', e: { ...e, srcCtl: A }, seats: os, actor: A } }], A); return; } } const ids = shuffleA(zoneList(o, 'discard')); for (const i of ids) moveTo(i, 'deck', { bottom: true }); announce(`${srcName}: ${seatName(o)} shuffles ${ids.length} card${ids.length === 1 ? '' : 's'} from their discard pile onto the bottom of their deck`); break; }
    case 'nobheal': { mp({ nobheal: phaseKey() }); announce(`${srcName}: bases can’t be healed for this phase`); break; }
    case 'nextkw': { const A = e.srcCtl || sid; mp({ nextkw: { [A]: { k: phaseKey(), kws: e.kws, n: srcName } } }); log(`${srcName}: the next unit ${seatName(A)} plays this phase gains ${e.kws}`); break; }
    case 'peekhand': { const A = e.srcCtl || sid; const os = opps(A); let o = e.seat || (os.length === 1 ? os[0] : null); if (!o) { if (isBot(A) && aiLevel()) o = rivalOf(A); else { fire([{ src, n: srcName, lab: 'Choose an opponent', body: e.txt, fx: { k: 'pickseat', e: { ...e, srcCtl: A }, seats: os, actor: A } }], A); return; } } log(`${srcName}: ${seatName(A)} looks at ${seatName(o)}’s hand`); if (!(isBot(A) && aiLevel())) { const ids = zoneList(o, 'hand'); openPick({ kind: 'view', s: A, own: o, ids, elig: [], min: 0, max: 0, may: true, e: { rest: e.rest }, srcName, src, title: `${srcName}: ${seatName(o)}’s hand` }); return; } break; }
    case 'handtuck': { const A = e.srcCtl || sid; const ids = zoneList(A, 'hand'); if (!ids.length) { log(`${srcName}: no cards in hand`); break; } openPick({ kind: 'handtuck', s: A, own: A, ids, elig: ids, min: 1, max: 1, where: e.where, e: { rest: e.rest, srcCtl: A }, srcName, src, title: `${srcName}: put a card from your hand on ${e.where === 'top or bottom' ? 'the top or bottom' : 'the ' + e.where} of your deck` }); return; }
    case 'restock': { const A = e.srcCtl || sid; const pool = (e.any ? live().flatMap(o => zoneList(o, 'discard')) : zoneList(A, 'discard')).filter(i => e.t === 'cards' || def(inst(i)).t === 'Unit'); if (!pool.length) { log(`${srcName}: nothing in the discard pile`); break; } openPick({ kind: 'restock', s: A, own: A, ids: pool, elig: pool, min: 0, max: e.n, tok: e.tok, e: { rest: e.rest, srcCtl: A }, srcName, src, title: `${srcName}: choose up to ${e.n} ${e.t} to put on the bottom of their owner’s deck` }); return; }
    case 'eachch': { const A = e.srcCtl || sid; const id = rid(5); mp({ ech: { [id]: { A, act: e.act, n: e.n, nl: e.nl, seats: (() => { const L = live(), i = L.indexOf(A); return i < 0 ? L : [...L.slice(i), ...L.slice(0, i)]; })(), i: 0, ch: [], src, sn: srcName } } }); echNext(id); return; }
    case 'tokmix': case 'tokmixs': { const A = e.srcCtl || sid; const u = e.self ? src : t; if (!u || !inst(u)) break; TOKMIX_LAST = u; if (e.xp) giveExp(u, e.xp); if (e.sh) setCard(u, { sh: (inst(u).sh || 0) + e.sh }); log(`${srcName}: gives ${[e.xp ? e.xp + ' Experience' : '', e.sh ? e.sh + ' Shield' : ''].filter(Boolean).join(' and ')} to ${cname(u)}`); break; }
    case 'healall': { const A = e.srcCtl || sid; const us = allCards().filter(o => ['ground', 'space'].includes(o.x.z) && (o.x.d || 0) > 0 && (!/friendly/i.test(e.w) || ctrlOf(o) === A) && (!/enemy/i.test(e.w) || ctrlOf(o) !== A)); for (const o of us) setCard(o.iid, { d: 0 }); log(`${srcName}: heals all damage from ${us.length} unit${us.length === 1 ? '' : 's'}`); break; }
    case 'rnddmg': { const A = e.srcCtl || sid; const us = (e.orBase ? live().map(baseOf).filter(Boolean).map(b => ({ iid: b, x: inst(b) })) : []).concat(allCards().filter(o => ['ground', 'space'].includes(o.x.z))).filter(o => (o.x.z === 'base') ||  (!/friendly/i.test(e.w) || ctrlOf(o) === A) && (!/enemy/i.test(e.w) || ctrlOf(o) !== A) && (!/ground|space/i.test(e.w) || e.w.includes(o.x.z)) && (!/non-leader/i.test(e.w) || !isLdrU(o.iid, o.x))); if (!us.length) { log(`${srcName}: no unit to hit`); break; } const o = us[Math.floor(Math.random() * us.length)]; damage(o.iid, e.n, srcName, { by: A, ability: true }); log(`${srcName}: ${e.n} damage to ${cname(o.iid)} (chosen at random)`); sweepSoon(); break; }
    case 'mostexp': { const A = e.srcCtl || sid; const w = e.w.replace(/\b(friendly|enemy)\b/gi, '').trim(); const us = allCards().filter(o => ['ground', 'space'].includes(o.x.z) && (!/enemy/i.test(e.w) ? ctrlOf(o) === A : ctrlOf(o) !== A) && (!w || unitHas(o, w))); if (!us.length) { log(`${srcName}: no unit qualifies`); break; } const top = Math.max(...us.map(o => stats(o.iid).p)); const best = us.filter(o => stats(o.iid).p === top); const pick = best.find(o => o.iid === t) || best[0]; giveExp(pick.iid, 1); log(`${srcName}: Experience to ${cname(pick.iid)} (most power, ${top})`); break; }
    case 'anyn': { const A = e.srcCtl || sid; let ids;
      if (e.what === 'resource') ids = zoneList(A, 'resource').filter(i => e.act !== 'exhaust' || !inst(i).ex);
      else ids = allCards().filter(o => ['ground', 'space'].includes(o.x.z) && (e.what !== 'token' || o.x.tok) && (e.owned ? o.sid === A && ctrlOf(o) !== A : true) && (!/\bfriendly\b/i.test(e.w) || ctrlOf(o) === A) && (!/\benemy\b/i.test(e.w) || ctrlOf(o) !== A) && (!/\bother\b/i.test(e.w) || o.iid !== src) && (e.act !== 'exhaust' || !o.x.ex) && (!/\bnon-leader\b/i.test(e.w) || !isLdrU(o.iid, o.x)) && (() => { const w = e.w.replace(/\b(friendly|enemy|other|non-leader)\b/gi, '').trim(); return !w || unitHas(o, w); })()).map(o => o.iid);
      if (!ids.length) { log(`${srcName}: nothing to ${e.act}`); mp({ tw: { n: 0, ids: [] } }); later(() => chainNext(A, e, null, srcName, src)); return; }
      openPick({ kind: 'anyn', s: A, own: A, ids, elig: ids, min: 0, max: ids.length, may: true, act: e.act, hp: e.hp, harm: !/friendly|own but/i.test(e.w + (e.owned ? ' own but' : '')), e: { rest: e.rest, srcCtl: A }, srcName, src, title: `${srcName}: ${e.act} any number of ${e.w ? e.w + ' ' : ''}${e.what}s${e.hp ? ` (total remaining HP ${e.hp} or less)` : ''}` }); return; }
    case 'dtuck': { const A = e.srcCtl || sid; const pool = e.any ? live().flatMap(o => zoneList(o, 'discard')) : zoneList(A, 'discard'); const ids = pool.filter(i => i !== src && (e.t === 'card' || (def(inst(i)).t || '').toLowerCase() === e.t) && (!e.w || unitHas({ x: inst(i), iid: i }, e.w)));
      if (!ids.length) { log(`${srcName}: no matching card in ${e.any ? 'a' : 'your'} discard pile`); return; }
      openPick({ kind: 'dtuck', s: A, own: A, ids, elig: ids, min: e.may ? 0 : 1, max: 1, may: e.may, top: e.top, needDo: true, e: { rest: e.rest, srcCtl: A }, srcName, src, title: `${srcName}: put a card from ${e.any ? 'a' : 'your'} discard pile on ${e.top ? 'top' : 'the bottom'} of its owner's deck` }); return; }
    case 'bounceall': { const us = allCards().filter(o => ['ground', 'space'].includes(o.x.z) && !isLdrU(o.iid, o.x) && (!/friendly/i.test(e.w) || ctrlOf(o) === (e.srcCtl || sid)) && (!/enemy/i.test(e.w) || ctrlOf(o) !== (e.srcCtl || sid)) && (!/\b(ground|space)\b/i.test(e.w) || o.x.z === e.w.match(/\b(ground|space)\b/i)[1].toLowerCase())); for (const o of us) moveTo(o.iid, 'hand'); announce(`${srcName}: returns ${us.length} unit${us.length === 1 ? '' : 's'} to their owners’ hands`); break; }
    case 'recur': { const A = e.srcCtl || sid; if (e.t) { const pool = e.any ? live().flatMap(o => zoneList(o, 'discard')) : zoneList(A, 'discard'); const ids = pool.filter(i => i !== src && (e.t === 'card' || (def(inst(i)).t || '').toLowerCase() === e.t) && (e.lim == null || (def(inst(i)).c || 0) <= e.lim) && (!e.w || unitHas({ x: inst(i), iid: i }, e.w)));
        if (!ids.length) { announce(`${srcName}: no matching card in ${e.any ? 'a' : seatName(A) + '’s'} discard pile`); break; } openPick({ kind: 'recur', s: A, own: A, ids, elig: ids, min: 0, max: e.max || 1, e: { rest: e.rest }, srcName, src, title: `${srcName}: return ${e.max > 1 ? 'up to ' + e.max + ' cards' : 'a card'} from ${e.any ? 'a' : 'your'} discard pile to ${e.any ? 'its owner’s' : 'your'} hand` }); return; }
      const ids = zoneList(A, 'discard').filter(i => { const d = def(inst(i)); if (d.t !== 'Unit') return false; if (e.lim != null && (d.c || 0) > e.lim) return false; if (e.w) { const a = e.w.match(/\{(\w+)\}/); if (a && !(d.as || []).includes(ASPI[a[1]])) return false; const tw = e.w.replace(/\{\w+\}/g, '').trim(); if (tw && !(d.tr || []).some(t => t.toLowerCase() === tw.toLowerCase())) return false; } return true; });
      if (!ids.length) { announce(`${srcName}: no matching unit in ${seatName(A)}’s discard pile`); break; } openPick({ kind: 'recur', s: A, own: A, ids, elig: ids, min: 0, max: 1, e: { rest: e.rest }, srcName, src, title: `${srcName}: return a unit from your discard pile to your hand` }); return; }
    case 'exhself': if (src && inst(src)) { setCard(src, { ex: true }); log(`${srcName}: exhausted`); } break;
    case 'dmgbase': { if (e.nfn === 'cnt') { e = { ...e, n: countOf(e.nq, e.srcCtl || sid, src, t) ?? 0 }; log(`${srcName}: ${e.nq} is ${e.n}`); } const pa = GAME.meta.patk, dt = pa && inst(pa.t); const dsid = dt ? (dt.z === 'base' ? pa.t.split('-')[0] : ctrlOf({ sid: pa.t.split('-')[0], x: dt })) : null;
      const bs = e.who === 'seat' ? [baseOf(e.seat)] : (e.who === 'a' || e.who === 'an enemy') ? [t || (opps(sid).length === 1 ? baseOf(opps(sid)[0]) : null)] : (e.who === 'your' || e.who === 'this') ? [baseOf(sid)] : /defending|that player|their/.test(e.who) ? [dsid ? baseOf(dsid) : null] : opps(sid).map(baseOf); for (const b of bs.filter(Boolean)) { damage(b, e.n); log(`${srcName}: ${e.n} damage to ${seatName(b.split('-')[0])}’s base`); } break; }
    case 'defeatn': case 'defeat': { const dl = [], ctl = {}; for (const i of each) { if (!i || !inst(i)) continue; ctl[i] = zCtl(i); log(`${srcName} defeats ${cname(i)}`); defeat(i); dl.push(i); } if (/this way/i.test(e.rest || '')) mp({ tw: { n: dl.length, ids: dl, A: e.srcCtl || sid, ctl } }); } break;
    case 'weak': for (const i of each) { if (!i || !inst(i)) continue; const x = inst(i); setCard(i, { mp: (x.mp || 0) - 1, mh: (x.mh || 0) - 1, wk: (x.wk || 0) + 1 }); log(`${srcName}: ${cname(i)} gets a Weakness token (-1/-1)`); kill(i); } break;
    case 'arenapow': { const n = stats(t).p; const vs = allCards().filter(o => o.x.z === e.z && ctrlOf(o) !== sid && !immune(o.iid, 'dmg', sid)).map(o => o.iid); log(`${srcName}: ${cname(t)} deals ${n} damage to each enemy unit in the ${e.z} arena`); for (const i of vs) { damage(i, n, srcName, { by: sid, ability: true }); kill(i); } announce(`${srcName}: ${cname(t)} deals ${n} damage to each enemy unit in the ${e.z} arena`, vs); break; }
    case 'draw': draw(sid, e.n); log(`${srcName}: ${seatName(sid)} draws ${e.n}`); break;
    case 'heal': { const b = baseOf(sid); setCard(b, { d: Math.max(0, (inst(b).d || 0) - e.n) }); log(`${srcName}: ${seatName(sid)} heals ${e.n} from their base`); break; }
    case 'healunit': { let tot = 0; for (const i of each) { if (!i || !inst(i)) continue; const was = inst(i).d || 0, h = Math.min(was, e.n); setCard(i, { d: was - h }); tot += h; log(`${srcName}: heals ${h} from ${cname(i)}`); } e = { ...e, _amt: tot }; break; }
    case 'healself': setCard(src, { d: Math.max(0, (inst(src).d || 0) - e.n) }); log(`${srcName}: heals ${e.n} from itself`); break;
    case 'shield': for (const i of each) { setCard(i, { sh: (inst(i).sh || 0) + e.n }); log(`${srcName}: ${cname(i)} gets a Shield`); } break;
    case 'shieldself': setCard(src, { sh: (inst(src).sh || 0) + e.n }); log(`${srcName}: gets a Shield`); break;
    case 'exp': for (const i of each) { setCard(i, { xp: (inst(i).xp || 0) + e.n }); log(`${srcName}: ${cname(i)} gets ${e.n} Experience`); } break;
    case 'expself': setCard(src, { xp: (inst(src).xp || 0) + e.n }); log(`${srcName}: gets ${e.n} Experience`); break;
    case 'exhaust': for (const i of each) { setCard(i, { ex: true }); log(`${srcName}: exhausts ${cname(i)}`); } break;
    case 'ready': setCard(t, { ex: false }); log(`${srcName}: readies ${cname(t)}`); break;
    case 'discwin': openDiscWin(sid, e, srcName); break;
    case 'search': case 'disclose': case 'discard': case 'oppdisc': case 'lookdisc': case 'mill': applyPickFx(sid, e, srcName, src); return;
    case 'playres': { mp({ fromres: { sid, kind: e.kind, resTop: !!e.resTop, aspect: e.aspect, on: e.on, ignore: e.ignore, disc: e.disc, n: srcName, round: GAME.meta.round, phase: GAME.meta.phase } }); const ok = zoneList(sid, 'resource').filter(i => resPlays(i).some(o => o.label === srcName)); if (!isBot(sid)) announce(ok.length ? `${srcName}: ${seatName(sid)} may play ${ok.map(cname).join(', ')} from their resources. Open your resources and use “▶ Play with ${srcName}”.` : `${srcName}: no card in ${seatName(sid)}’s resources can be played this way.`, ok); if (!ok.length) mp({ fromres: null }); break; }
    case 'arenaself': if (src && inst(src) && ['ground', 'space'].includes(inst(src).z)) { moveTo(src, e.to, { anyArena: true }); log(`${srcName}: moves to the ${e.to} arena (it’s now a ${e.to} unit)`); } break;
    case 'arenamove': if (t && inst(t)) { moveTo(t, e.to, { anyArena: true }); log(`${srcName}: ${cname(t)} moves to the ${e.to} arena (it’s now a ${e.to} unit)`); } break;
    case 'readyself': if (src && inst(src)) { setCard(src, { ex: false }); log(`${srcName}: readies itself`); } break;
    case 'readyres': { const ex = zoneList(sid, 'resource').filter(r => inst(r).ex).slice(0, e.n); const cards = {}; for (const r of ex) cards[r] = { ex: false }; if (ex.length) sp(sid, { cards }); log(`${srcName}: readies ${ex.length} resource${ex.length === 1 ? '' : 's'}`); break; }
    case 'buff': for (const i of each.filter(i => !(e.harm && immune(i, 'buff', sid)))) { const x = inst(i); setCard(i, { bp: (x.bp || 0) + e.bp, bh: (x.bh || 0) + e.bh }); log(`${srcName}: ${cname(i)} gets ${e.bp >= 0 ? '+' : ''}${e.bp}/${e.bh >= 0 ? '+' : ''}${e.bh} for this phase`); kill(i); } break;
    case 'bounce': { const n = cname(t); try { mp({ tw: { n: 1, ids: [t] }, ...(inst(t) && ['ground', 'space'].includes(inst(t).z) ? { lastAr: { iid: t, z: inst(t).z } } : {}) }); } catch { } moveTo(t, inst(t)?.tok ? 'gone' : 'hand'); log(`${srcName}: returns ${n} to its owner’s hand`); break; }
    case 'token': createToken(sid, e.kind, e.n); break;
    case 'oppdo': { const A = e.srcCtl || sid; const os = opps(A); const o = e.seat || (os.length === 1 ? os[0] : autoPick(A) ? oppHelpPick(A) : null); if (!o) { fire([{ src, n: srcName, lab: 'Choose an opponent', body: e.txt, fx: { k: 'pickseat', e: { ...e }, seats: os, actor: A } }], A); return; } applyOppDo(A, e, o, srcName, src); break; }
    case 'paycost': { const A = e.srcCtl || sid; const rr = readyPay(A); if (rr.length < e.n) { announce(`${srcName}: ${seatName(A)} can’t pay ${e.n}, so nothing happens`); return; } const cards = {}; for (const r of rr.slice(0, e.n)) cards[r] = { ex: true }; sp(A, { cards }); log(`${srcName}: ${seatName(A)} pays ${e.n}`); break; }
    case 'kwself': if (src && inst(src)) { const x = inst(src), pk = phaseKey(); const old = x.pkw && String(x.pkw).split('|')[0] === pk ? String(x.pkw).split('|')[1] : ''; setCard(src, { pkw: `${pk}|${[old, e.kws].filter(Boolean).join(', ')}` }); log(`${srcName}: gains ${e.kws} for this phase`); } break;
    case 'xpshself': if (src && inst(src)) { const x = inst(src); setCard(src, { xp: (x.xp || 0) + 1, sh: (x.sh || 0) + 1 }); log(`${srcName}: gets an Experience token and a Shield token`); } break;
    case 'peropp': { const A = e.srcCtl || sid; for (const o of opps(A)) { if (e.what === 'unit') { const u = unitsOf(o).filter(u => !u.x.ex).sort((a, b) => unitVal(b.iid) - unitVal(a.iid))[0]; if (u) { setCard(u.iid, { ex: true }); log(`${srcName}: exhausts ${cname(u.iid)}`); } } else { const r = readyRes(o)[0]; if (r) { setCard(r, { ex: true }); log(`${srcName}: exhausts a resource of ${seatName(o)}`); } } } break; }
    case 'topplay': { const A = e.srcCtl || sid; if (e.freeHP != null) { const b = baseOf(A); if (b && (BY[inst(b).c]?.h || 30) - (inst(b).d || 0) <= e.freeHP) e = { ...e, disc: 99 }; } if (e.maxc != null) { const tp = (GAME.seats[A].deck || [])[0]; if (!tp) return; if ((def(inst(tp)).c || 0) > e.maxc) { log(`${srcName}: the top card costs more than ${e.maxc}, so it stays on top`); return; } } if (autoPick(A)) { aiTopPlay(A, e, srcName, src); return; } const top = (GAME.seats[A].deck || [])[0]; if (!top) return; fire([{ src, n: srcName, lab: 'Top card of your deck', body: `Your top card is ${cname(top)}. Play it${e.disc ? ` (it costs ${e.disc} less)` : ''}, discard it, or leave it on top?`, fx: { k: 'topplay2', disc: e.disc, nodisc: e.nodisc, top } }], A); return; }
    case 'players': { const A = e.srcCtl || sid; const seats = e.seats || (e.n !== 'any' && live().length <= e.n ? live() : autoPick(A) ? aiPlayers(A, e) : null); if (!seats) { fire([{ src, n: srcName, lab: 'Choose players', body: e.txt, fx: e }], A); return; } applyPlayers(A, e, seats, srcName, src); return; }
    case 'eachpl': { const A = e.srcCtl || sid; let ss = e.who === 'opps' ? opps(A) : live(); if (e.cond === 'moreres') ss = ss.filter(o => resCount(o).all > resCount(A).all); if (e.cond === 'hitbase') ss = ss.filter(o => GAME.meta.bhit?.[o + '_' + A] === phaseKey()); if (e.cond && !ss.length) { announce(`${srcName}: no opponent qualifies`); later(() => chainNext(A, e, null, srcName, src)); return; } applyPlayers(A, e, ss, srcName, src); return; }
    case 'pickbase': { const A = e.srcCtl || sid; const b = e.base || (autoPick(A) ? aiBase(A, e) : null); if (!b) { fire([{ src, n: srcName, lab: 'Choose a base', body: e.txt, fx: e }], A); return; } applyPickBase(A, e, b, srcName, src); return; }
    case 'decide': sendDecision(sid, e, src, srcName); break;
    case 'decidetgt': { const ctl = ctrlOf({ sid: t.split('-')[0], x: inst(t) }); announce(`${srcName}: ${seatName(sid)} targets ${cname(t)}. ${seatName(ctl)} must decide.`, [t]); fire([{ src, n: srcName, lab: `${seatName(ctl)} decides`, body: `Deal ${e.n} damage to ${cname(t)}, or decline and ${seatName(sid)} draws ${e.m}.`, fx: { k: 'decide2', actor: sid, opp: ctl, src, srcName, tgt: t, opts: [{ label: `Deal ${e.n} damage to ${cname(t)}`, t: 'pickfixed', then: { t: 'dmg', n: e.n } }, { label: `Decline (${seatName(sid)} draws ${e.m})`, t: 'drawactor', n: e.m }] } }], ctl); break; }
    case 'choicedmg': { const ctl = ctrlOf({ sid: t.split('-')[0], x: inst(t) }); fire([{ src, n: srcName, lab: 'Your choice', body: `Deal ${e.n} damage to ${cname(t)}, or decline and ${seatName(sid)} draws ${e.m}.`, fx: { k: 'choicedmg2', t, n: e.n, m: e.m, actor: sid } }], ctl); break; }
    case 'choicedmg2': if (t === 'yes') { damage(e.t, e.n, srcName); log(`${seatName(sid)} chooses to deal ${e.n} damage to ${cname(e.t)}`); kill(e.t); } else { draw(e.actor, e.m); log(`${seatName(sid)} declines, so ${seatName(e.actor)} draws ${e.m}`); } break;
    case 'attackwith': { let follow = null; if (e.multi && e.left > 1) follow = { src, n: srcName, lab: 'next attack', body: `${e.may ? 'You may attack' : 'Attack'} with another unit (${e.left === 99 ? 'any number' : e.left - 1 + ' more'}): ${e.txt}`, fx: { ...e, left: e.left === 99 ? 99 : e.left - 1, excl: [...(e.excl || []), t] } };
      const th = String(e.then || e.rest || '').match(/(?:Then|If you do),?\s*(you may )?(attack with (?:another|an?)\b[\s\S]*)$/i); if (!e.multi && th) { const fb = (th[1] ? 'You may ' : '') + (th[1] ? th[2] : th[2].charAt(0).toUpperCase() + th[2].slice(1)); const fx2 = readFx(fb.replace(/^You may /i, '')); if (fx2?.k === 'attackwith') { fx2.excl = [t]; follow = { src, n: srcName, lab: 'then attack', body: fb, fx: fx2 }; } if (!e.then) e.rest = ''; }
      const fst = !!e.firstIf && (e.firstIf === '*' || (def(inst(t)).n || '').toLowerCase() === e.firstIf.trim().toLowerCase()); if (fst) log(`${srcName}: ${cname(t)} deals its combat damage before the defending unit`);
      const hob = e.hodd != null && e.hodd % 2 === 1 && (def(inst(t)).c || 0) % 2 === 1 && (def(inst(t)).c || 0) !== e.hodd; if (hob) log(`${srcName}: different odd costs, so ${cname(t)} gets +1/+0 for this attack`);
      const early = e.mods?.length ? atkEarly(e, t, sid, src, srcName) : null; if (early) e.bonus = { p: early.p, ow: false, sab: false, rs: 0 };
      if (e.multi || follow || e.nodmg || e.after || e.gta || fst || hob || e.hpd || early?.late.length) mp({ nextAtk: { a: t, mod: { ...(e.nodmg ? { nodmg: true } : {}), ...(e.hpd ? { hpd: true } : {}), ...(fst ? { first: true } : {}), ...(hob ? { ap: 1 } : {}) }, btr: e.btr || null, late: early?.late?.length ? early.late : null, lsrc: src || null, follow, after: e.after || '', gta: e.gta || '', an: srcName, asrc: src } }); }
      if (e.sup) giveSupport(t, src); if (isBot(sid) && aiLevel()) { const opts = targets(t).filter(x => !e.noBase || inst(x)?.z !== 'base').map(x => { const sim = simAttack(t, x); sim.ap += e.bonus.p; return { x, sim }; }).sort((a, b) => b.sim.v - a.sim.v); if (opts[0]) { const o = opts[0]; startAttack(t, o.x, { ap: o.sim.ap, dp: o.sim.dp, ow: o.sim.ow || e.bonus.ow, sab: o.sim.sab || e.bonus.sab, rs: kwNum(def(inst(t)), 'Restore') + e.bonus.rs }); } } else { UI.atkBonus = { a: t, ...e.bonus }; UI.mode = { kind: 'attack', iid: t, ...(e.noBase ? { noBase: true } : {}) }; toast(`Attack with ${cname(t)}: click what it attacks${e.noBase ? ' (not a base)' : ''}`); } break;
    case 'capture': for (const v of (Array.isArray(t) ? t : [t])) captureUnit(v, e.captorIid || capCaptor(e, src)); break;
    case 'rescue': rescue(t); if (e.drawAfter) { const who = e.srcCtl || sid; draw(who, e.drawAfter); log(`${srcName}: ${seatName(who)} draws ${e.drawAfter}`); } break;
  }
  sweepSoon();
  if (D0 != null) { const hit = Object.keys(DM0).filter(i => !inPlayU(i) || (inst(i).d || 0) > DM0[i].d); mp({ tw: { n: Math.max(0, totDmg() - D0), ids: hit, A: e.srcCtl || sid, ctl: Object.fromEntries(hit.map(i => [i, DM0[i].c])), dmg: 1 } }); }
  chainNext(sid, e, Array.isArray(t) ? null : t, srcName, src, tz);
}
// the rest of an ability after the part just resolved: "… and 1 damage to a different unit", "Then, give a Shield token to it", "each of up to 3 units"
function chainNext(sid, e, t, srcName, src, tz) {
  if (e.upto && e.left > 1 && t) { const e2 = { ...e, left: e.left - 1, excl: [...(e.excl || []), t] }; if (fxTargets(e2, sid, src).length) { fire([{ src, n: srcName, lab: 'next target', body: `${fxLabel(e2)} to another unit, or skip.`, fx: e2 }], sid); return; } }
  if (e.upto && t && !Array.isArray(t)) { try { mp({ lgrp: { k: phaseKey(), ids: [...(e.excl || []), t] } }); } catch { } }
  let r = String(e.rest || '').replace(/\([^)]*\)/g, ' ').replace(/^[\s.,;]+/, '');
  if (!r.trim()) return;
  if (/twice that many/i.test(r) && e._amt != null) r = r.replace(/twice that many/i, String(2 * e._amt));
  { let mp0 = r.match(/^For each card discarded this way, choose a different option:\s*(?:\n([\s\S]+))?$/i); if (mp0 && !mp0[1] && src && inst(src)) { const mt = String(def(inst(src)).tx || '').match(/choose a different option:\s*\n((?:[^\n]+\n?){1,6})/i); if (mt) mp0 = [mp0[0], mt[1].split('\n').filter(l => l.trim() && !/^[A-Z][\w ]*:|^(?:When|On Attack|Action)/.test(l)).join('\n')]; } if (mp0 && mp0[1]) { const opts = mp0[1].split('\n').map(x => x.replace(/^\s*•\s*/, '').trim()).filter(Boolean); const n = Math.min(opts.length, GAME.meta.tw?.n || 0); if (!n) { log(`${srcName}: no cards discarded, so no options`); return; } fire([{ src, n: srcName, lab: `choose ${n}`, body: `Choose ${n} different option${n > 1 ? 's' : ''}:`, fx: { k: 'choose', opts, n, rep: false, txt: `Choose ${n}` } }], sid); return; } }
  if (/that much damage/i.test(r) && e._amt != null) { if (!e._amt) { log(`${srcName}: nothing was healed, so no damage`); return; } r = subAmt(r, e._amt); }
  r = r.replace(/^(?:and|then)\b[,\s]*/i, '').replace(/^Then,?\s*/i, '');
  if (/^If you (?:don't|don’t|do not),/i.test(r)) return;
  if (!t && e.k === 'token' && /\b(?:it|that token)\b/i.test(r.split(/\.\s/)[0])) t = (GAME.meta.lgrp?.ids || [])[0] || t;
  if (!t && e.k === 'mill' && (GAME.meta.lastmill || []).length === 1) t = GAME.meta.lastmill[0];
  if (/^(\d+) damage to/i.test(r)) r = 'Deal ' + r;
  const sentence = r.split(/(?<=\.)\s+/)[0];
  if (/^Use this ability|^\s*$/i.test(sentence)) return;
  if (/^\s*(?:Smuggle|Plot|Bounty|Coordinate|Exploit|Piloting|Shielded|Ambush|Sentinel|Saboteur|Overwhelm|Raid|Restore|Grit|Hidden)\b(?:\s*\d+)?\s*(?:\[|—|\(|$)/.test(r)) return;
  if (/for each|this way|instead/i.test(sentence)) { fire([{ src, n: srcName, lab: 'then', body: r.trim().replace(/^If you do and /i, 'If ').replace(/^If (?:you|they) do,\s*/i, ''), ...(t && !Array.isArray(t) ? { cref: t } : {}) }], sid); return; }
  let body = r.replace(/^If (?:you|they) do,\s*/i, '');
  { const mi = body.match(/^If it['’]s\s*(not )?(?:an? )?(?:\{(\w+)\}|(unit|event|upgrade))\s*,\s*/i); const lm = (GAME.meta.lastmill || [])[0]; if (mi && lm && inst(lm)) { const d = def(inst(lm)); let ok = mi[2] ? (d.as || []).includes(ASPI[mi[2]]) : d.t.toLowerCase() === mi[3].toLowerCase(); if (mi[1]) ok = !ok; if (!ok) { log(`${srcName}: ${cname(lm)} doesn’t qualify, so nothing more happens`); return; } body = body.slice(mi[0].length); body = body.charAt(0).toUpperCase() + body.slice(1); } }
  { const mb = body.match(/^that base['’]s controller draws (a|an|\d+) cards?\.?/i); if (mb && t && inst(t)?.z === 'base') { const o = t.split('-')[0]; draw(o, PNUM(mb[1])); log(`${srcName}: ${seatName(o)} draws ${PNUM(mb[1])}`); return; } }
  const ms = body.match(/^If (?:it|that unit|he|she) survives,\s*/i); if (ms) { if (!t || !inst(t) || !['ground', 'space'].includes(inst(t).z)) return; body = body.slice(ms[0].length); }
  { const mc = body.match(/^that unit['’]s controller may\s+/i); if (mc && t && !Array.isArray(t)) { const x = inst(t); const o = x && ['ground', 'space'].includes(x.z) ? zCtl(t) : t.split('-')[0]; const b2 = 'You may ' + body.slice(mc[0].length).replace(/\bIf they do,/g, 'If you do,'); announce(`${srcName}: ${seatName(o)} controls ${cname(t)}, so they choose next`); fire([{ src, n: srcName, lab: `${seatName(o)} decides`, body: b2, srcCtl: o }], o); return; } }
  body = body.replace(/^If you do and /i, 'If '); if (t && !Array.isArray(t) && inst(t)) body = body.replace(/\bthe chosen unit\b/gi, 'it').replace(/^also,?\s+/i, '').replace(/^./, c => c.toUpperCase());
  if (/^If /i.test(body)) { const b1 = body.trim(); fire([{ src, n: srcName, lab: 'then', body: b1.charAt(0).toUpperCase() + b1.slice(1), ...(t && !Array.isArray(t) ? { cref: t } : {}) }], sid); return; }
  const may = /^you may /i.test(body); let e2; { const oc = CREF; if (t && !Array.isArray(t) && inst(t)) CREF = t; try { e2 = readFx(body.replace(/^you may /i, '')); } finally { CREF = oc; } }
  if (e2 && e2.k === 'dxcred') e2.pair = [e.first, t];
  if (e2 && e2.k === 'samedmg') { e2.tgt = t; e2.excl = [t, e.first].filter(Boolean); }
  if (!e2) { if (/[a-z]{3}/i.test(body)) fire([{ src, n: srcName, lab: 'then', body: body.trim() }], sid); return; }
  if (e2.pre && /\S/.test(e2.pre.replace(/^you may /i, ''))) { fire([{ src, n: srcName, lab: 'then', body: body.trim() }], sid); return; }
  if (e2.k === 'ownplay') e2.shd = /gains Shielded/i.test(e2.rest || '');
  if (e2.ref) e2.refT = t; if (t && (e2.other || /\bdifferent\b/.test(e2.w || ''))) e2.excl = [t];
  if (/in (?:the same|its|that unit's) arena/i.test(body) && (tz || (t && inst(t)?.z))) e2.arena = tz || inst(t).z;
  if (/with less power than it\b/i.test(body) && t) e2.lessPowOf = t;
  e2.srcCtl = e.srcCtl; if (t && !Array.isArray(t) && e2.nq) e2.cr = t;
  if (!may && (e2.ref || AUTO_KINDS.includes(e2.k) || e2.each || (e2.k === 'dmgbase' && !['a', 'an enemy'].includes(e2.who)) || (e2.k === 'dmgbase' && e2.who === 'an enemy' && opps(sid).length === 1))) { if (e2.ref && !fxTargets(e2, sid, src).length && !['shieldref', 'expref', 'readyref', 'buffref', 'ownplay', 'resref', 'dpnow', 'prevn'].includes(e2.k)) return; applyFx2(sid, e2, e2.refT || null, srcName, src); return; }
  fire([{ src, n: srcName, lab: 'then', body: body.trim(), fx: e2 }], sid);
}


// ---------- more effect shapes (found in bot test games) ----------
function omayNext(id) { const q = GAME.meta.omay?.[id]; if (!q) return;
  if (q.i < q.ask.length) { const o = q.ask[q.i]; fire([{ src: q.src, n: q.n, lab: `${seatName(o)} decides`, body: `You may heal ${q.heal} damage from your base. If you do, ${seatName(q.A)} gives ${q.xp} Experience tokens to a unit.`, fx: { k: 'omayask', id, opp: o } }], o); return; }
  mp({ omay: { [id]: null } });
  for (const o of q.yes) { const b = baseOf(o); if (!b) continue; const was = inst(b).d || 0; setCard(b, { d: Math.max(0, was - q.heal) }); log(`${q.n}: ${seatName(o)} heals ${Math.min(was, q.heal)} from their base`); }
  if (!q.yes.length) { announce(`${q.n}: no opponent healed, so no Experience tokens`); return; }
  announce(`${q.n}: ${q.yes.length} opponent${q.yes.length > 1 ? 's' : ''} healed (${q.yes.map(seatName).join(', ')}). ${seatName(q.A)} gives ${q.xp} Experience tokens to a unit ${q.yes.length > 1 ? q.yes.length + ' times' : ''}.`);
  fire(q.yes.map((o, j) => ({ src: q.src, n: q.n, lab: q.yes.length > 1 ? `Experience (${j + 1} of ${q.yes.length})` : 'Experience', body: `Give ${q.xp} Experience tokens to a unit.` })), q.A); }

const KWN = '(?:Ambush|Grit|Hidden|Overwhelm|Saboteur|Sentinel|Shielded|Raid \\d+|Restore \\d+|Exploit \\d+)';
function parseMods(str) { let s = String(str || '').trim().replace(/[.]$/, '').trim(); const o = { bp: 0, bh: 0, kws: [], lkw: [], harm: false }; if (!s) return null; let any = false;
  const parts = s.split(/,\s*(?:and\s+)?|\s+and\s+/i).map(x => x.trim()).filter(Boolean); let verb = '';
  for (let p of parts) { let m; p = p.replace(/^(?:each\s+)?/i, '');
    if ((m = p.match(/^(gets?|gains?|loses?|can't|cannot)\s+(.*)$/i))) { verb = m[1].toLowerCase().replace(/s$/, ''); if (verb === 'cannot') verb = "can't"; p = m[2]; if (verb === "can't") p = "can't " + p; }
    if ((m = p.match(/^([+\-–]\d+)\/([+\-–]\d+)$/))) { o.bp += +m[1].replace('–', '-'); o.bh += +m[2].replace('–', '-'); any = true; continue; }
    if (/^can't attack bases$/i.test(p)) { o.nob = 1; o.harm = true; any = true; continue; }
    if (/^can't attack your base or units you control$/i.test(p)) { o.nvs = 1; any = true; continue; }
    if (/^can't attack$/i.test(p)) { o.nat = 1; o.harm = true; any = true; continue; }
    if (/^can't be attacked$/i.test(p)) { o.noatk = 1; any = true; continue; }
    if (/^can't ready during this regroup phase$/i.test(p)) { o.nord = 1; o.harm = true; any = true; continue; }
    if (/^can't ready this round$/i.test(p)) { o.nrr = 1; o.harm = true; any = true; continue; }
    if (/^can't ready while this unit is in play$/i.test(p)) { o.nrw = 1; o.harm = true; any = true; continue; }
    if (verb === 'lose' && /^its keywords$/i.test(p)) { o.lkw.push('*'); o.harm = true; any = true; continue; }
    if (verb === 'lose' && (m = p.match(/^the (\w+) trait$/i))) { o.ltr = m[1]; o.harm = true; any = true; continue; }
    if ((m = p.match(new RegExp('^(' + KWN + ')$', 'i')))) { const k = m[1].charAt(0).toUpperCase() + m[1].slice(1); if (verb === 'lose') { o.lkw.push(k); o.harm = true; } else o.kws.push(k); any = true; continue; }
    return null; }
  if (!any) return null; if (o.bp < 0 || o.bh < 0) o.harm = true; return o; }
function subAmt(s, n) { return String(s || '').replace(/that much damage/gi, `${n} damage`); }
function readDiv(body) { let b = String(body || '').replace(/\u00a0/g, ' ').replace(/[’]/g, "'").replace(/\s*\([^)]*\)/g, '').replace(/\s+\./g, '.').replace(/[ \t]{2,}/g, ' ').replace(/\s*\n\s*/g, ' '); let m;
  const E = (o, m) => ({ ...o, txt: m[0].trim(), pre: '', rest: b.slice(m.index + m[0].length) });
  { const b2 = b.replace(/\b(you may )?have (?:that unit|it) deal (\d+) damage to/i, (q, y, n) => `${y || ''}deal ${n} damage to`).replace(/^(\s*)that unit deals (\d+) damage to/i, '$1Deal $2 damage to'); if (b2 !== b) return readFx(b2); }
  if ((m = b.match(/^\s*(you may )?deal (up to )?(\d+) damage divided as you choose among (?:any number of )?((?:enemy |friendly )?(?:ground |space )?)units\.?/i))) return E({ k: 'divdmg', n: +m[3], upTo: !!m[2], may: !!m[1], w: m[4].trim() }, m);
  if ((m = b.match(/^\s*(you may )?(?:then, )?(it|that unit|this unit) deals damage equal to its power divided as you choose among any number of (other )?units( in its arena)?\.?/i))) return E({ k: 'divdmg', amt: 'pow', dealer: /this/i.test(m[2]) ? 'self' : CREF, other: !!m[3], inArena: !!m[4], may: !!m[1] }, m);
  if ((m = b.match(/^\s*choose a friendly unit\. that unit deals damage equal to its power divided as you choose among any number of units in its arena\.?/i))) return E({ k: 'divpick', w: 'friendly', inArena: true }, m);
  if ((m = b.match(/^\s*(you may )?deal damage equal to its cost divided as you choose among any number of units\.?/i))) return E({ k: 'divdmg', amt: 'twcost', may: !!m[1] }, m);
  if ((m = b.match(/^\s*heal up to (\d+) total damage from any number of units and\/or bases\.?/i))) return E({ k: 'divdmg', heal: true, n: +m[1], upTo: true }, m);
  if ((m = b.match(/^\s*deal (\d+) damage to a unit, (\d+) damage to a second unit, (\d+) damage to a third unit,? and (\d+) damage to a fourth unit\.?/i))) return E({ k: 'divdmg', slots: [+m[1], +m[2], +m[3], +m[4]] }, m);
  if ((m = b.match(/^\s*(?:you may )?pay any number of resources\. for every (\d+) resources paid this way, deal damage equal to this unit's power to an enemy unit\.?/i))) return E({ k: 'kelna', per: +m[1] }, m);
  if ((m = b.match(/^\s*give a shield token or an experience token to this unit\.?/i))) return E({ k: 'latts' }, m);
  if ((m = b.match(/^\s*defeat a friendly space unit and deal damage equal to its power to an enemy space unit\. if you do, deal indirect damage equal to the enemy unit's power to its controller\.?/i))) return E({ k: 'lsa', w: 'friendly space' }, m);
  if ((m = b.match(/^\s*(you may )?exhaust a non-leader unit the defending player controls\. if you do, deal indirect damage equal to its power to that player\.?/i))) { let ds = null; try { ds = defSeatOf(); } catch { } return E({ k: 'sic', w: 'non-leader', harm: true, may: !!m[1], ...(ds ? { ctlSeat: ds } : {}) }, m); }
  if ((m = b.match(/^\s*an? friendly (\w+) unit deals damage equal to its power to a unit\.\s*then, another friendly \1 unit deals damage equal to its power to the same unit\.?/i))) { const tr = m[1].charAt(0) + m[1].slice(1).toLowerCase(); return E({ k: 'maxfp', w: 'friendly ' + tr, tr }, m); }
  if (/^\s*(?:you may )?(?:deal|have that unit deal|that unit deals) that much damage/i.test(b)) { const e = readFx(subAmt(b, 1)); if (e) e.thatMuch = true; return e; }
  if ((m = b.match(/^\s*ready or exhaust a unit\.?/i))) return E({ k: 'rdyex', w: '' }, m);
  const amtOf = f => { try { return f() || 0; } catch { return 0; } };
  if ((m = b.match(/^\s*(you may )?deal damage equal to that unit's power to (an? (?:enemy |friendly )?(?:ground |space )?unit)\.?/i))) { const n = amtOf(() => { const i = (GAME.meta.tw?.ids || [])[0]; return i && inst(i) ? (['ground', 'space'].includes(inst(i).z) ? stats(i).p : def(inst(i)).p) : 0; }); const e = readFx(`${m[1] || ''}Deal ${n} damage to ${m[2]}.`); return e ? { ...e, txt: m[0].trim(), rest: b.slice(m.index + m[0].length) } : null; }
  if ((m = b.match(/^\s*(you may )?(?:have it deal|that unit deals) damage equal to its power to (an? (?:enemy )?unit) in the same arena\.?/i))) { const d = CREF; const n = amtOf(() => d && inst(d) ? stats(d).p : 0); const e = readFx(`${m[1] || ''}Deal ${n} damage to ${m[2]}.`); if (!e) return null; const z = d && inst(d) ? inst(d).z : null; return { ...e, ...(z ? { arena: z } : {}), txt: m[0].trim(), rest: b.slice(m.index + m[0].length) }; }
  if ((m = b.match(/^\s*(you may )?deal damage equal to that card's cost to their base or a ground unit they control\.?/i))) { const c = CREF; const n = amtOf(() => c && inst(c) ? def(inst(c)).c : 0); const o = c ? c.split('-')[0] : null; return E({ k: 'dmg', n, w: 'ground', orBase: true, harm: true, ...(o ? { ctlSeat: o } : {}), may: !!m[1] }, m); }
  return null; }
function divAmt(e, A, src) { if (e.amt === 'pow') { const d = e.dealer === 'self' ? src : e.dealer; return d && inst(d) && ['ground', 'space'].includes(inst(d).z) ? stats(d).p : (GAME.meta.lkp?.[d] ?? 0); } if (e.amt === 'twcost') { const i = (GAME.meta.tw?.ids || [])[0]; return i && inst(i) ? (def(inst(i)).c || 0) : 0; } return e.n || 0; }
function divTargets(e, A, src) { if (e.tok) return allCards().filter(o => ['ground', 'space'].includes(o.x.z) && (!/friendly/i.test(e.w || '') || ctrlOf(o) === A) && (!/enemy/i.test(e.w || '') || ctrlOf(o) !== A)).map(o => o.iid); const dl = e.dealer === 'self' ? src : e.dealer; const ar = e.inArena && dl && inst(dl) ? inst(dl).z : null; const w = e.w || '';
  const us = allCards().filter(o => ['ground', 'space'].includes(o.x.z) && (!ar || o.x.z === ar) && !(e.other && o.iid === dl) && (!/enemy/i.test(w) || ctrlOf(o) !== A) && (!/friendly/i.test(w) || ctrlOf(o) === A) && (!/ground/i.test(w) || o.x.z === 'ground') && (!/space/i.test(w) || o.x.z === 'space') && (e.heal ? (o.x.d || 0) > 0 : !immune(o.iid, 'dmg', A))).map(o => o.iid);
  if (e.heal) return [...(e.noBase ? [] : live().map(baseOf).filter(b => b && (inst(b).d || 0) > 0)), ...us];
  return us; }
function divOk(e, cur) { const sum = Object.values(cur || {}).reduce((x, y) => x + y, 0); if (e.slots) return Object.values(cur || {}).filter(Boolean).length === Math.min(e.slots.length, (e.ts || []).filter(i => inst(i)).length); if (e.heal || e.upTo) return sum <= e.n; if (e.may) return sum === e.n || sum === 0; return sum === e.n; }
function divStart(A, e, sn, src) { const n = e.slots ? e.slots.reduce((a, b) => a + b, 0) : divAmt(e, A, src); const ts = divTargets(e, A, src);
  if (!n || !ts.length) { log(`${sn}: ${!n ? 'the amount is 0' : e.heal ? 'nothing is damaged' : 'no units to choose'}, so nothing happens`); if (e.heal && String(e.rest || '').trim()) chainNext(A, { rest: e.rest, srcCtl: A, _amt: 0 }, null, sn, src); return; }
  const fx = { k: 'divasg', by: A, n, ts, tok: e.tok || null, heal: !!e.heal, upTo: !!e.upTo, may: !!e.may, slots: e.slots || null, nm: sn, rest: e.rest || '', srcCtl: A, selfCap: !!e.heal && /this unit/i.test(e.rest || '') };
  if (isBot(A) && aiLevel()) return resolveDivide(fx, aiDivide(fx, A, src), sn, src);
  if (!e.slots && !e.heal && !e.upTo && !e.may && ts.length === 1) return resolveDivide(fx, { [ts[0]]: n }, sn, src);
  const what = e.tok ? `Distribute up to ${n} ${e.tok === 'wk' ? 'Weakness' : 'Advantage'} tokens among units` : e.slots ? `Deal ${e.slots.join(', ')} damage to different units, largest first` : e.heal ? `Heal up to ${n} total damage, divided as you choose` : `Deal ${e.upTo ? 'up to ' : ''}${n} damage divided as you choose`;
  fire([{ src, n: sn, lab: e.tok ? 'Distribute tokens' : e.heal ? 'Divide healing' : 'Divide damage', body: `${what}. Click a unit to add ${e.slots ? 'the next amount' : '1'} to it, then Confirm.`, fx }], A); }
function aiDivide(fx, who, src) { const a = {}; const mine = i => inst(i)?.z === 'base' ? i.split('-')[0] === who : ctrlOf({ sid: i.split('-')[0], x: inst(i) }) === who; const val = i => unitVal(i); const ts = (fx.ts || []).filter(i => inst(i));
  if (fx.tok) { const good = fx.tok === 'adv'; const pool = ts.filter(i => good ? mine(i) : !mine(i)).sort((x, y) => good ? ((inst(x).ex ? 1 : 0) - (inst(y).ex ? 1 : 0) || stats(y).p - stats(x).p) : (stats(y).p - stats(x).p)); let left = fx.n; let k = 0; while (left > 0 && pool.length) { const i = pool[good ? 0 : k % Math.min(pool.length, fx.tok === 'wk' ? Math.max(1, Math.min(3, pool.length)) : 1)]; if (!i) break; a[i] = (a[i] || 0) + 1; left--; k++; if (!good && stats(i).p - (a[i] || 0) <= 0) pool.splice(pool.indexOf(i), 1); } return a; }
  if (fx.heal) { let left = fx.n; if (fx.selfCap && src && inst(src) && ['ground', 'space'].includes(inst(src).z)) left = Math.min(left, Math.max(0, stats(src).rem - 1));
    const own = ts.filter(mine).sort((x, y) => (inst(x).z === 'base') - (inst(y).z === 'base') || val(y) - val(x));
    for (const i of own) { if (left <= 0) break; const k = Math.min(left, inst(i).d || 0); if (k) { a[i] = k; left -= k; } } return a; }
  if (fx.slots) { const used = new Set(); for (const s of fx.slots) { const en = ts.filter(i => !used.has(i) && !mine(i)); let pick = en.filter(i => !inst(i).sh && stats(i).rem <= s).sort((x, y) => val(y) - val(x))[0] || en.sort((x, y) => (inst(x).sh ? 1 : 0) - (inst(y).sh ? 1 : 0) || val(y) - val(x))[0];
      if (!pick) pick = ts.filter(i => !used.has(i) && mine(i)).sort((x, y) => ((stats(y).rem > s) - (stats(x).rem > s)) || val(x) - val(y))[0]; if (!pick) break; used.add(pick); a[pick] = s; } return a; }
  let left = fx.n; const en = ts.filter(i => !mine(i)); const need = i => inst(i).sh ? null : Math.max(1, stats(i).rem);
  for (const i of en.filter(i => need(i) != null).sort((x, y) => val(y) / need(y) - val(x) / need(x) || val(y) - val(x))) { const k = need(i); if (k <= left) { a[i] = k; left -= k; } }
  for (const i of en.filter(i => inst(i).sh)) { if (!left) break; a[i] = 1; left -= 1; }
  if (left && en.length) { const r = [...en].sort((x, y) => val(y) - val(x)); const tg = r.find(i => !a[i] && !inst(i).sh) || r.find(i => !inst(i).sh) || r[0]; a[tg] = (a[tg] || 0) + left; left = 0; }
  if (left && !fx.upTo && !fx.may) { const own = ts.filter(mine).sort((x, y) => stats(y).rem - stats(x).rem); if (own[0]) a[own[0]] = (a[own[0]] || 0) + left; }
  return a; }
function resolveDivide(fx, al, sn, src) { const A = fx.by; const parts = []; let tot = 0;
  if (fx.tok) { for (const [i, k] of Object.entries(al || {})) { const x = inst(i); if (!x || !k) continue; setCard(i, { [fx.tok]: (x[fx.tok] || 0) + k }); tot += k; parts.push(`${k} to ${cname(i)}`); } log(`${sn}: gives ${fx.tok === 'wk' ? 'Weakness' : 'Advantage'} tokens: ${parts.join(', ') || 'none'}`); if (String(fx.rest || '').trim()) chainNext(A, { rest: fx.rest, srcCtl: A, _amt: tot }, null, sn, src); return; }
  if (fx.heal) { for (const [i, k] of Object.entries(al || {})) { const x = inst(i); if (!x || !k) continue; const h = Math.min(k, x.d || 0); if (!h) continue; setCard(i, { d: (x.d || 0) - h }); tot += h; parts.push(`${h} from ${x.z === 'base' ? seatName(i.split('-')[0]) + '’s base' : cname(i)}`); }
    log(`${sn}: heals ${parts.join(', ') || 'nothing'}`); if (String(fx.rest || '').trim()) chainNext(A, { rest: fx.rest, srcCtl: A, _amt: tot }, null, sn, src); return; }
  const hit = [];
  for (const [i, k] of Object.entries(al || {})) { if (!k || !inst(i)) continue; const got = damage(i, k, sn, { by: A, ability: true }); tot += got; hit.push(i); parts.push(`${k} to ${cname(i)}`); }
  log(`${sn}: deals ${parts.join(', ') || 'no damage'}`); try { mp({ tw: { n: tot, ids: hit } }); } catch { }
  later(() => { for (const i of hit) { const x = inst(i); if (x && ['ground', 'space'].includes(x.z) && hpDead(i)) defeat(i); } });
  sweepSoon(); if (String(fx.rest || '').trim()) chainNext(A, { rest: fx.rest, srcCtl: A }, null, sn, src); }
const udmgN = (u, st) => st === 'hp' ? Math.max(0, stats(u).h - (inst(u).d || 0)) : st === 'raid' ? kwNum(def(inst(u)), 'Raid', u) : stats(u).p;
function healWatch(iid, n) { const x = inst(iid); if (!x || !GAME) return;
  if (x.z === 'base') { const o = iid.split('-')[0]; watch(l => l === 'when you heal damage from your base', o, { n: seatName(o) + '’s base', who: o, amt: n }); return; }
  if (!['ground', 'space'].includes(x.z)) return; const ab = timedAbilities(iid, 'When 1 or more damage is healed from this unit'); if (ab.length) fire(ab.map(a => ({ ...a, body: subAmt(a.body, n) })), ctrlOf({ sid: iid.split('-')[0], x })); }
function dmgWatch(iid, n, ctx) { const x = inst(iid); if (!x || !['ground', 'space'].includes(x.z) || stats(iid).rem <= 0) return; if (!allCards().some(o => /is dealt (?:combat )?damage and/i.test(def(o.x).tx || ''))) return; const who = ctrlOf({ sid: iid.split('-')[0], x }); const nm = cname(iid);
  watch(l => l === 'when another friendly unit is dealt damage and survives', who, { iid, n: nm, who, cref: iid, amt: n });
  if (ctx?.combat && hasTraitW(def(x), 'Wookiee')) watch(l => /^when a friendly wookiee unit is dealt combat damage and isn['’]t defeated$/.test(l), who, { n: nm, who, cref: iid, amt: n }); }

// ---------- capture, take control, zone moves (Scotty, 2026-12-24) ----------
const ZK = ['give', 'giveself', 'gorn', 'stealres', 'arq', 'ctlback', 'dsp', 'dsp2', 'evc', 'evc2', 'prev', 'capby', 'capeach', 'finalizer', 'rwr', 'ephcap', 'ephcap2', 'djcap', 'dryden', 'altdeal', 'dbr', 'dxcred', 'qgplay', 'retplay', 'upret', 'htret', 'bounceself', 'resthis', 'issue', 'retit', 'legion', 'marauder', 'endless', 'scanoff', 'aphra3', 'twpick', 'twodd', 'twtrait', 'trask', 'hanodd', 'readyper', 'tokper', 'clonewars', 'payxp', 'emerg', 'flight', 'credtw', 'resret', 'reshand', 'sweep', 'retups', 'retselfups', 'razor', 'tuckdraw', 'rnddisc', 'exhres', 'exur', 'handbot', 'wartime', 'sundari', 'weequay', 'commandeer', 'landocap'];
const ZT = ['give', 'dsp2', 'evc', 'evc2', 'prev', 'capby', 'rwr', 'ephcap', 'ephcap2', 'djcap', 'dbr', 'razor', 'tuckdraw', 'emerg', 'commandeer'];
const inPlayU = i => !!inst(i) && ['ground', 'space'].includes(inst(i).z);
const zCtl = i => inst(i)?.z === 'base' ? i.split('-')[0] : ctrlOf({ sid: i.split('-')[0], x: inst(i) });
const zLdr = i => isLdrU(i, inst(i));
const zName = i => def(inst(i)).n;
function zTargets(e, sid, src) { const A = e.srcCtl || sid;
  if (e.idl) return e.idl.filter(i => inPlayU(i) && (!e.arena || inst(i).z === e.arena));
  if (e.k === 'evc') return allUps().filter(o => (def(o.x).c || 0) <= 3).map(o => o.iid);
  if (e.k === 'prev') return allCards().filter(o => o.x.z === 'up' && o.x.at && o.x.at !== src && inPlayU(o.x.at) && !hasTraitW(def(inst(o.x.at)), 'Vehicle') && (def(o.x).c || 0) <= readyPay(A).length).map(o => o.iid);
  if (e.k === 'razor') return allCards().filter(o => inPlayU(o.iid) && !zLdr(o.iid) && ((def(o.x).c || 0) <= 2 || (o.x.ex && (def(o.x).c || 0) <= 4))).map(o => o.iid);
  if (e.k === 'commandeer') return allCards().filter(o => inPlayU(o.iid) && !zLdr(o.iid) && hasTraitW(def(o.x), 'Vehicle') && (def(o.x).c || 0) <= 6 && zCtl(o.iid) !== A && !attachedTo(o.iid).some(u => isPilotOn(u))).map(o => o.iid);
  return null; }
// "You may discard a {aspect} card from your hand instead of paying this event's cost" (Bamboozle)
// Exploit N: when you play the card, defeat up to N units you control; it costs 2 less for each
function exploitN(sid, d, iid) { let n = 0; try { n += kwNum(d, 'Exploit', iid) || 0; } catch { } const m0 = String(d?.tx || '').match(/(?:^|\n)\s*Exploit (\d+)/); if (!n && m0) n = +m0[1];
  try { for (const w of openWins(sid)) if (winMatch(w, d, iid) && /Exploit (\d+)/i.test(w.riders?.kw || '')) n += +String(w.riders.kw).match(/Exploit (\d+)/i)[1]; } catch { }
  const g = GAME.meta.expl?.[sid]; if (g && g.k === phaseKey() && (!g.tr || hasTraitW(d, g.tr))) n += g.n; return n; }
function useExploitGrant(sid, d) { const g = GAME.meta.expl?.[sid]; if (g && g.k === phaseKey() && (!g.tr || hasTraitW(d, g.tr))) mp({ expl: { [sid]: null } }); }
function exploitPlan(sid, iid, cost, ready) { const d = def(inst(iid)); const n = exploitN(sid, d, iid); if (!n || cost <= 0) return null; const us = ctlUnits(sid).filter(u => !isLdrU(u.iid, u.x)).sort((a, b) => (a.x.tok ? -5 : 0) + unitVal(a.iid) - ((b.x.tok ? -5 : 0) + unitVal(b.iid)));
  const toks = us.filter(u => u.x.tok); let k = cost > ready ? Math.ceil((cost - ready) / 2) : 0; k = Math.max(k, Math.min(n, toks.length, Math.ceil(cost / 2))); if (!k || k > n || k > us.length) return null;
  const ids = us.slice(0, k).map(u => u.iid); const lost = ids.reduce((a, i) => a + (inst(i).tok ? 0.5 : unitVal(i)), 0); if (lost > (cardVal(d) || d.c || 1) * 0.8 + 1) return null; return { cost: Math.max(0, cost - 2 * k), ids }; }
function altDiscAs(d) { const m = String(d?.tx || '').replace(/\u00a0/g, ' ').match(/You may discard an? ?((?:\{\w+\})+) ?card from your hand instead of paying this (?:event|unit|upgrade|card)'s cost/i); return m ? [...m[1].matchAll(/\{(\w+)\}/g)].map(x => ASPI[x[1]] || x[1]) : null; }
function altDiscIds(sid, iid) { const as = altDiscAs(def(inst(iid))); if (!as) return []; return zoneList(sid, 'hand').filter(i => i !== iid && as.every(a => (def(inst(i)).as || []).includes(a))); }
function altDiscPlay(iid, dis) { const sid = iid.split('-')[0]; if (!inst(dis) || inst(dis).z !== 'hand') return; moveTo(dis, 'discard'); log(`${seatName(sid)} discards ${cname(dis)} instead of paying ${cname(iid)}’s cost`); playCard(iid, 0, 0); }
// Purge: the card is removed from the game for good (Legacy of Skywalker)
function purgeCard(i, sn) { const x = inst(i); if (!x) return; moveTo(i, 'gone'); try { setCard(i, { pg: 1 }); } catch { } log(`${sn ? sn + ': ' : ''}${cname(i)} is purged (removed from the game)`); }
// bot: inherit when the follow-up is worth it; Rey-style "uses the abilities" picks the card with the best matching ability
function aiInherit(pk, el, A) { const x0 = pk.e?.x || {}, r = String(pk.e?.rest || ''), V = i => cardVal(def(inst(i))) || (def(inst(i)).c || 0);
  const cheap = [...el].sort((a, b) => V(a) - V(b)); const enemies = allCards().filter(o => inPlayU(o.iid) && zCtl(o.iid) !== A && !o.x.lead && def(o.x).t !== 'Leader');
  if (x0.use) { const sc = i => { const ab = abilitiesOf(BY[inst(i).c]?.tx || '').filter(a => !a.gained && labIs(a.labs, x0.use)); if (!ab.length) return -1; return ab.reduce((t, a) => t + (/defeat|damage|capture|return/i.test(a.body) && !enemies.length ? 0.5 : 3) + (/draw|Experience|Shield|ready/i.test(a.body) ? 1 : 0), 0) + V(i) * 0.1; }; const b = [...el].sort((a, b) => sc(b) - sc(a))[0]; return b && sc(b) > 0 ? [b] : []; }
  if (x0.each) { const exr = zoneList(A, 'resource').filter(i => inst(i)?.ex).length; return cheap.slice(0, Math.min(exr, el.length)); }
  if (/defeat a non-leader unit|return a non-leader unit|deal \d+ damage to a unit|exhaust an enemy/i.test(r) && !enemies.length) return [];
  return cheap.slice(0, 1); }
// Bolster X: when a friendly unit enters play, you may defeat a friendly unit with Bolster X to give X Experience tokens to the unit that entered
function bolsterCheck(iid) { if (!GAME || !inPlayU(iid) || GAME.meta.phase === 'setup') return; const A = zCtl(iid);
  for (const o of allCards()) { if (o.iid === iid || !inPlayU(o.iid) || zCtl(o.iid) !== A) continue; const d = def(o.x); if (d.noab) continue; const m = String(d.tx || '').match(/(?:^|\n)\s*Bolster (\d+)/); if (!m) continue; const n = +m[1];
    fire([{ src: o.iid, n: d.n, lab: 'Bolster ' + n, body: `${cname(iid)} entered play. You may defeat ${cname(o.iid)} to give ${n} Experience token${n > 1 ? 's' : ''} to ${cname(iid)}.`, fx: { k: 'ask2', type: 'bolster', A, card: o.iid, to: iid, n, yl: `Defeat ${cname(o.iid)}`, nl: 'Keep it' } }], A); } }
function aiBolster(e) { const b = e.card, u = e.to; if (!inPlayU(b) || !inPlayU(u)) return false; const tx = String(def(inst(b)).tx || ''); if (/When the regroup phase starts: Defeat this unit/i.test(tx)) return true; if (/When Defeated:/i.test(tx)) return true; const st = stats(b); if (st.rem <= 1) return true; return unitVal(u) + e.n * 1.5 > unitVal(b) * 1.6; }
// "deal combat damage equal to its remaining HP instead of its power" (Kylo Ren, Force Majeure and his lightsaber)
function hpdAtk(a, me) { return allCards().some(o => inPlayU(o.iid) && zCtl(o.iid) === me && /While a friendly unit is attacking, you may have it deal combat damage equal to its remaining HP instead of its power/i.test(def(o.x).tx || '')); }
function hpdDef(t) { if (!inPlayU(t)) return false; const rx = /While defending, you may have this unit deal combat damage equal to its remaining HP instead of its power/i; if (rx.test(def(inst(t)).tx || '')) return true; return attachedTo(t).some(u => rx.test(def(u.x).tx || '')); }
function evNoAb(sid, i) { pvEventCost(sid, cname(i)); const r = pvRelentless(sid, i); return evNoAb0(sid, i) || r; }
function evNoAb0(sid, i) { const m = GAME.meta.evnoab?.[sid]; if (!m || m.r !== GAME.meta.round) return false; mp({ evnoab: { [sid]: null } }); log(`${cname(i)} loses all abilities (${m.n})`); return true; }
function zPick(A, op, ids, o) { openPick({ kind: 'zpick', op, s: A, own: A, ids, elig: o.elig || ids, min: o.min ?? 0, max: o.max ?? ids.length, may: !!o.may, e: { rest: o.rest || '', srcCtl: A, n: o.n, lim: o.lim, force: o.force, x: o.x }, srcName: o.sn, src: o.src, title: o.title, note: o.note || '', z: o.z || null }); }
function zAskOpts(A, src, sn, body, op, opts, lab, extra) { fire([{ src, n: sn, lab: 'Choose', body, fx: { k: 'asknum', type: 'zask', op, A, opts, lab, ...(extra || {}) } }], A); }
function zSeat(A, op, x, sn, src, body) { const os = opps(A); if (!os.length) return; if (os.length === 1) return zAsk({ type: 'zask', op, A, ...x }, os[0], sn, src);
  if (isBot(A) && aiLevel()) return zAsk({ type: 'zask', op, A, ...x }, null, sn, src);
  const lab = {}; for (const o of os) lab[o] = seatName(o); zAskOpts(A, src, sn, body || 'Choose an opponent', op, os, lab, x); }
function zAiSeat(op, A, e) { const os = opps(A); if (op === 'armsd' || op === 'oppxp') { const r = rivalOf(A); return os.filter(o => o !== r).sort((a, b) => (inst(baseOf(b))?.d || 0) - (inst(baseOf(a))?.d || 0))[0] || os[0]; } if (op === 'dcred') { const w = os.filter(o => GAME.seats[o].credits > 0); return w.includes(rivalOf(A)) ? rivalOf(A) : w[0] || os[0]; } if (op === 'give' || op === 'thts') { const r = rivalOf(A); return os.filter(o => o !== r).sort((a, b) => unitsOf(a).length - unitsOf(b).length)[0] || os[0]; } if (op === 'gorn') return [...os].sort((a, b) => (GAME.seats[b].credits || 0) - (GAME.seats[a].credits || 0))[0]; if (op === 'stealres' || op === 'exhres') return [...os].sort((a, b) => readyRes(b).length - readyRes(a).length)[0]; return rivalOf(A) || os[0]; }
function zAsk(e, t, sn, src) { const A = e.A, op = e.op; const pickSeat = () => t && GAME.seats[t] ? t : zAiSeat(op, A, e); const num = (d) => /^\d+$/.test(String(t)) ? +t : d;
  if (op === 'kwor') { const opts = e.opts || []; let k = opts.includes(t) ? t : null; if (!k) { const us = ctlUnits(A).map(u => stats(u.iid).p); const hi = Math.max(0, ...us); k = opts.find(o => /Overwhelm/i.test(o) && hi >= 5) || opts.find(o => /Raid/i.test(o)) || opts[0]; } log(`${sn}: ${seatName(A)} chooses ${k}`); fire([{ src, n: sn, lab: k, body: `Give a friendly unit ${k} for this phase.` }], A); return; }
  if (op === 'give') { const o = pickSeat(), u = e.u; if (!inPlayU(u)) return; setCard(u, { ctrl: o === u.split('-')[0] ? null : o }); log(`${sn}: ${seatName(o)} takes control of ${cname(u)}`); if (String(e.rest || '').trim()) chainNext(A, { rest: e.rest, srcCtl: A }, u, sn, src, inst(u).z); return; }
  if (op === 'sabacc') { const as = Object.values(ASPI); let asp = as.includes(t) ? t : null; if (!asp) { const cnt = {}; for (const o of live()) for (const i of (GAME.seats[o].deck || [])) for (const a of (def(inst(i)).as || [])) cnt[a] = (cnt[a] || 0) + 1; asp = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]?.[0] || as[0]; } log(`${sn}: ${seatName(A)} chooses ${asp}`); const seats = live().filter(o => (GAME.seats[o].deck || []).length); if (!seats.length) { log(`${sn}: every deck is empty`); return; } const lab = {}; for (const o of seats) lab[o] = seatName(o); if (isBot(A) && aiLevel()) return zAsk({ type: 'zask', op: 'sabacc2', A, asp }, null, sn, src); zAskOpts(A, src, sn, 'Discard the top card of which deck?', 'sabacc2', seats, lab, { asp }); return; }
  if (op === 'sabacc2') { let o = t && GAME.seats[t] ? t : null; if (!o) { const fr = s2 => { const d = GAME.seats[s2].deck || []; return d.length ? d.filter(i => (def(inst(i)).as || []).includes(e.asp)).length / d.length : -1; }; o = live().sort((a, b) => fr(b) - fr(a))[0]; } const top = (GAME.seats[o]?.deck || [])[0]; if (!top) { log(`${sn}: ${seatName(o)}'s deck is empty`); return; } millN(o, 1, sn); const hit = (def(inst(top)).as || []).includes(e.asp); announce(`${sn}: ${cname(top)} ${hit ? 'has' : "doesn't have"} ${e.asp}`); if (hit) applyFx2(A, { k: 'credit', n: 1, srcCtl: A }, null, sn, src); return; }
  if (op === 'sense') { let n = /^\d+$/.test(String(t)) ? +t : null; const top = (GAME.seats[A]?.deck || []).slice(0, e.n); if (n == null) { const cnt = {}; for (const i of top) { const c = def(inst(i)).c || 0; cnt[c] = (cnt[c] || 0) + 1; } n = +(Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]?.[0] || 0); } log(`${sn}: ${seatName(A)} chooses ${n}`); if (!top.length) { log(`${sn}: your deck is empty`); return; } zPick(A, 'sense2', top, { sn, src, min: 1, max: 1, n, lim: e.adv, force: e.tr, title: `${sn}: choose a card from the top ${top.length} to reveal and draw (chosen number: ${n})` }); return; }
  if (op === 'ntmto') { const o = pickSeat(); const top = [...(GAME.seats[o]?.deck || []).slice(0, e.a), ...(GAME.seats[A]?.deck || []).slice(0, e.b)]; millN(o, e.a, sn); millN(A, e.b, sn); const odd = top.filter(i => inst(i) && (def(inst(i)).c || 0) % 2 === 1).length; announce(`${sn}: ${odd} odd-cost card${odd === 1 ? '' : 's'} discarded`); if (odd) fire([{ src, n: sn, lab: 'damage', body: `Deal ${odd} damage to a unit.` }], A); return; }
  if (op === 'choke2') { const u = e.u; if (!inPlayU(u)) return; const n = Math.max(0, Math.min(e.max, num(Math.min(e.max, Math.max(0, stats(u).rem - 1))))); if (!n) { log(`${sn}: no damage dealt`); return; } const d0 = inst(u).d || 0; damage(u, n, src); later(() => { const x = inst(u); const dealt = x && inPlayU(u) ? Math.max(0, (x.d || 0) - d0) : 0; if (!inPlayU(u)) { log(`${sn}: ${cname(u)} didn't survive, so no healing`); return; } const b = baseOf(A); if (b && dealt) { setCard(b, { d: Math.max(0, (inst(b).d || 0) - dealt) }); log(`${sn}: ${seatName(A)} heals ${dealt} from their base`); } }); return; }
  if (op === 'oppsrch') { const o = pickSeat(); const top = (GAME.seats[o]?.deck || []).slice(0, e.n); const ev = top.filter(i => inst(i) && def(inst(i)).t === 'Event'); if (!ev.length) { for (const i of shuffleA(top)) moveTo(i, 'deck', { bottom: true }); announce(`${sn}: ${seatName(o)} finds no event in the top ${top.length} cards`); return; } zPick(o, 'oppsrch2', ev, { sn, src, min: 1, max: 1, n: e.n, title: `${sn}: choose an event from the top ${top.length} cards to reveal and draw` }); return; }
  if (op === 'thts') { const o = pickSeat(); createToken(o, e.tok, e.n, false); announce(`${sn}: ${seatName(A)} chooses ${seatName(o)}, who creates ${e.n} ready ${TOKENS[e.tok]?.n || 'token'} token${e.n > 1 ? 's' : ''}`); later(() => oneApply(A, { k: 'playdisc', n: e.disc, tr: e.tr, srcCtl: A, rest: e.rest || '' }, null, sn, src)); return; }
  if (op === 'armsd') { const o = pickSeat(); draw(o, e.n); log(`${sn}: ${seatName(o)} draws ${e.n}`); return; }
  if (op === 'dcred') { const o = pickSeat(); if (!(GAME.seats[o].credits > 0)) { log(`${sn}: ${seatName(o)} has no Credit tokens`); return; } sp(o, { credits: GAME.seats[o].credits - 1 }); log(`${sn}: defeats a Credit token of ${seatName(o)}`); return; }
  if (op === 'oppxp') { const o = pickSeat(); const fx = readFx('Give an Experience token to a unit.'); if (fx && fxTargets({ ...fx, srcCtl: o }, o, src).length) fire([{ src, n: sn, lab: 'Experience', body: 'You may give an Experience token to a unit.', fx: { ...fx, srcCtl: o } }], o); return; }
  if (op === 'lukeh') { const u = e.u; const toUnit = t === 'unit' || (t == null && u && inPlayU(u) && (inst(u).d || 0) >= Math.min(e.n, inst(baseOf(A))?.d || 0) && (inst(u).d || 0) > 0); if (toUnit && inPlayU(u)) { const h = Math.min(e.n, inst(u).d || 0); setCard(u, { d: (inst(u).d || 0) - h }); log(`${sn}: heals ${h} from ${cname(u)}`); } else { const b = baseOf(A); const h = Math.min(e.n, inst(b)?.d || 0); if (h) setCard(b, { d: inst(b).d - h }); log(`${sn}: heals ${h} from ${seatName(A)}’s base`); } return; }
  if (op === 'gorn') { const o = pickSeat(); if (!(GAME.seats[o].credits > 0)) { log(`${sn}: ${seatName(o)} has no Credit tokens`); return; } sp(o, { credits: GAME.seats[o].credits - 1 }); sp(A, { credits: (GAME.seats[A].credits || 0) + 1 }); log(`${sn}: ${seatName(A)} takes control of a Credit token from ${seatName(o)}`); return; }
  if (op === 'stealres') { const o = pickSeat(); const rs = zoneList(o, 'resource'); const r = rs.find(i => !inst(i).ex) || rs[0]; if (!r) { log(`${sn}: ${seatName(o)} has no resources`); return; } setCard(r, { ctrl: A }); if (src) mp({ delay: { ['l' + rid(5)]: { sid: A, iid: r, k: inst(r).k, act: 'ctlret', lv: src, lk: inst(src)?.k, n: sn, body: '' } } }); log(`${sn}: ${seatName(A)} takes control of one of ${seatName(o)}’s resources`); return; }
  if (op === 'exhres') { const o = e.seat || pickSeat(); const rr = readyRes(o).slice(0, e.n || 1); for (const r of rr) setCard(r, { ex: true }); log(`${sn}: exhausts ${rr.length} of ${seatName(o)}’s resources`); return; }
  if (op === 'exur') { const A2 = A; const unit = t === 'unit' || (t == null && (() => { const us = allCards().filter(o => inPlayU(o.iid) && ctrlOf(o) !== A2 && !o.x.ex); return us.some(o => unitVal(o.iid) >= 4) || !opps(A2).some(o => readyRes(o).length); })());
    if (unit) { const fx = { k: 'exhaust', w: 'enemy', harm: true, srcCtl: A }; if (!fxTargets(fx, A, src).length) return; fire([{ src, n: sn, lab: 'Exhaust', body: 'Exhaust an enemy unit.', fx }], A); return; } return zSeat(A, 'exhres', { n: 1 }, sn, src, 'Exhaust a resource of which opponent?'); }
  if (op === 'clonewars') { const max = readyPay(A).length; const n = Math.min(max, num(opps(A).length === 1 ? max : Math.min(max, 2))); if (n) payRes(A, n); log(`${sn}: pays ${n}`); if (n) { createToken(A, 'clone', n); for (const o of opps(A)) createToken(o, 'droid', n); } return; }
  if (op === 'payxp') { const max = Math.min(e.max ?? 99, readyPay(A).length); const n = Math.min(max, num(max)); const u = e.u; if (n) payRes(A, n); if (n && inPlayU(u)) { setCard(u, { xp: (inst(u).xp || 0) + n }); } log(`${sn}: pays ${n}${n && inPlayU(u) ? `, ${cname(u)} gets ${n} Experience token${n === 1 ? '' : 's'}` : ''}`); return; }
  if (op === 'flight') { const u = e.u; const max = readyPay(A).length; const need = inPlayU(u) ? Math.ceil(Math.max(0, stats(u).rem) / 2) : 0; const n = Math.min(max, num(zCtl(u) === A ? 0 : need)); if (n) payRes(A, n); if (n && inPlayU(u)) { damage(u, 2 * n, sn, { by: A, ability: true }); later(() => { if (inPlayU(u) && hpDead(u)) defeat(u); }); } log(`${sn}: pays ${n}${n ? `, deals ${2 * n} damage to ${cname(u)}` : ''}`); return; }
}
function zAiPick(pk) { const el = pk.elig || pk.ids, D = i => def(inst(i)), V = i => cardVal(D(i)) || (D(i).c || 0), A = pk.s;
  const mine = i => inst(i)?.z === 'base' ? i.split('-')[0] === A : zCtl(i) === A, N = pk.e?.n || 0, lim = pk.e?.lim;
  const killV = i => { const r = stats(i).rem, sh = inst(i).sh || 0; return (sh ? 0 : r <= N ? 3 + unitVal(i) : unitVal(i) * 0.3 * Math.min(1, N / Math.max(1, r))); };
  switch (pk.op) {
    case 'pv': return pvAiPick(pk);
    case 'samenm': case 'pshot': return [[...el].filter(i => !mine(i)).sort((a, b) => (pk.op === 'samenm' ? allCards().filter(o => inPlayU(o.iid) && !mine(o.iid) && zName(o.iid) === zName(b)).length - allCards().filter(o => inPlayU(o.iid) && !mine(o.iid) && zName(o.iid) === zName(a)).length : 0) || ((inst(b).sh || 0) - (inst(a).sh || 0)) * (pk.op === 'pshot' ? 1 : 0) || killV(b) - killV(a))[0] || el[0]].filter(Boolean);
    case 'advupto': return [...el].filter(mine).sort((a, b) => (inst(a).ex ? 1 : 0) - (inst(b).ex ? 1 : 0) || V(b) - V(a)).slice(0, pk.max);
    case 'tarkdef': return el.filter(b => !mine(b)).slice(0, 1);
    case 'inherit': return aiInherit(pk, el, A);
    case 'bash1': { const sc = u => { const n = stats(u).rem, ar = inst(u).z; return Math.max(0, ...allCards().filter(o => inPlayU(o.iid) && zCtl(o.iid) !== A && o.x.z === ar).map(o => (o.x.sh ? 0 : stats(o.iid).rem <= n ? 5 + unitVal(o.iid) : n * 0.3))); }; return [[...el].sort((a, b) => sc(b) - sc(a))[0]].filter(Boolean); }
    case 'bash2': { const n = pk.e?.x?.u && inst(pk.e.x.u) ? stats(pk.e.x.u).rem : 0; const en = el.filter(i => !mine(i)); const pool = en.length ? en : el; return [[...pool].sort((a, b) => ((stats(b).rem <= n && !inst(b).sh ? 5 + unitVal(b) : 0) - (stats(a).rem <= n && !inst(a).sh ? 5 + unitVal(a) : 0)) || unitVal(b) - unitVal(a))[0]].filter(Boolean); }
    case 'helmet': return [[...el].sort((a, b) => (mine(b) ? 1 : 0) - (mine(a) ? 1 : 0))[0]].filter(Boolean);
    case 'purge': { const opp = el.filter(i => i.split('-')[0] !== A).sort((a, b) => V(b) - V(a)); return opp.length ? [opp[0]] : [[...el].sort((a, b) => V(a) - V(b))[0]].filter(Boolean); }
    case 'rancor': return el.filter(b => !mine(b));
    case 'wdpick': return [...el].sort((a, b) => V(b) - V(a)).slice(0, 1);
    case 'wpspec': return [...el];
    case 'srchany': return [[...el].sort((a, b) => (cardVal(D(b)) || D(b).c || 0) - (cardVal(D(a)) || D(a).c || 0) - ((D(b).c || 0) > readyRes(A).length + 2 ? 3 : 0) + ((D(a).c || 0) > readyRes(A).length + 2 ? 3 : 0))[0]].filter(Boolean);
    case 'srchbty': case 'eyesion': return [[...el].sort((a, b) => (D(b).c || 0) - (D(a).c || 0))[0]].filter(Boolean);
    case 'ggiant': case 'mando2': return [[...el].filter(mine).sort((a, b) => (inst(b).d || 0) - (inst(a).d || 0) || V(b) - V(a))[0]].filter(Boolean);
    case 'rogerr': return el.slice(0, 1);
    case 'defupto': return [...el].filter(i => !mine(i)).sort((a, b) => V(b) - V(a)).slice(0, pk.max);
    case 'nute': return [...el].sort((a, b) => killV(b) - killV(a)).slice(0, pk.max);
    case 'collat': { const bs = el.filter(i => inst(i).z === 'base' && !mine(i)); const us = el.filter(i => inst(i).z !== 'base' && !mine(i)).sort((a, b) => killV(b) - killV(a)); if (us[0] && stats(us[0]).rem <= N && !inst(us[0]).sh) return [us[0]]; const r = rivalOf(A); return [bs.find(b => b.split('-')[0] === r) || bs[0] || us[0]].filter(Boolean); }
    case 'leiaex': case 'mtrick': { const key = pk.op === 'leiaex' ? (i => D(i).c || 0) : (i => stats(i).p); const en = el.filter(i => !mine(i) && !inst(i).ex).sort((a, b) => V(b) - V(a)); let best = []; for (const ar of ['ground', 'space']) { let left = lim, out = []; for (const i of en.filter(i => pk.op === 'mtrick' || inst(i).z === ar)) { if (out.length >= pk.max) break; if (key(i) <= left) { out.push(i); left -= key(i); } } if (out.reduce((a, i) => a + V(i), 0) > best.reduce((a, i) => a + V(i), 0)) best = out; if (pk.op === 'mtrick') break; } return best; }
    case 'traya': return el.filter(mine).slice(0, 1);
    case 'garsax': return el.filter(i => i.split('-')[0] === A).slice(0, 1).concat(el.filter(i => i.split('-')[0] !== A)).slice(0, 1);
    case 'sabe': return [...el].sort((a, b) => (cardVal(D(b)) || D(b).c || 0) - (cardVal(D(a)) || D(a).c || 0)).slice(0, pk.max);
    case 'defn': return [...el].sort((a, b) => unitVal(b) - unitVal(a)).slice(0, pk.e?.n || 1);
    case 'revn': return [...el].slice(0, pk.max);
    case 'morgan': { const kws = i => kwOf(def(inst(i))); const hand = zoneList(A, 'hand').filter(h => def(inst(h)).t === 'Unit'); return [[...el].sort((a, b) => hand.filter(h => kwOf(def(inst(h))).some(k => kws(b).includes(k))).length - hand.filter(h => kwOf(def(inst(h))).some(k => kws(a).includes(k))).length)[0]]; }
    case 'playd': case 'morgan2': return el.length ? [[...el].sort((a, b) => (cardVal(def(inst(b))) || 0) - (cardVal(def(inst(a))) || 0))[0]] : [];
    case 'loseab': return pk.min ? [[...el].sort((a, b) => unitVal(a) - unitVal(b))[0]] : el.filter(i => /can't attack|deal \d+ damage to your base|loses|Weakness/i.test(def(inst(i)).tx || '') && !/On Attack|When Played/i.test(def(inst(i)).tx || ''));
    case 'always2': return [...el].sort((a, b) => unitVal(b) - unitVal(a)).slice(0, pk.e?.n || 2);
    case 'lyonie': { const mine = el.filter(i => zCtl(i) === A); return mine.length ? [[...mine].sort((a, b) => unitVal(b) - unitVal(a))[0]] : []; }
    case 'consol': { const hand = zoneList(A, 'hand').filter(h => def(inst(h)).t === 'Unit').sort((a, b) => (def(inst(b)).c || 0) - (def(inst(a)).c || 0)); const pool = [...el].sort((a, b) => unitVal(a) - unitVal(b)); for (const h of hand) { const need = def(inst(h)).c || 0; let p = 0, sel = [], v = 0; for (const u of pool) { if (p >= need) break; sel.push(u); p += stats(u).p; v += unitVal(u); } if (p >= need && v < (cardVal(def(inst(h))) || need) * 0.8 && sel.length) return sel; } return []; }
    case 'consol2': return el.length ? [[...el].sort((a, b) => (def(inst(b)).c || 0) - (def(inst(a)).c || 0))[0]] : [];
    case 'redir': { const pa = GAME.meta.patk; const dp = pa ? stats(pa.t)?.p || 0 : 0; if (!dp) return []; const ok = el.filter(i => stats(i).rem > dp); return ok.length ? [[...ok].sort((a, b) => unitVal(a) - unitVal(b))[0]] : []; }
    case 'psych': { const deck = GAME.seats[A].deck || []; const sc = i => { const tr = def(inst(i)).tr || []; return deck.filter(j => (def(inst(j)).tr || []).some(x => tr.includes(x))).length; }; return [[...el].sort((a, b) => sc(b) - sc(a))[0]]; }
    case 'psych2': case 'sense2': { if (pk.op === 'sense2') { const hit = el.filter(i => (def(inst(i)).c || 0) === pk.e?.n); if (hit.length) return [[...hit].sort((a, b) => (cardVal(def(inst(b))) || 0) - (cardVal(def(inst(a))) || 0))[0]]; } return [[...el].sort((a, b) => (cardVal(def(inst(b))) || 0) - (cardVal(def(inst(a))) || 0))[0]]; }
    case 'hotshot': { const sc = i => timedAbilities(i, 'On Attack').length * 3 + (inst(i).ex ? -10 : 0) + stats(i).p / 10; return [[...el].sort((a, b) => sc(b) - sc(a))[0]]; }
    case 'choke': return [[...el].sort((a, b) => Math.min(pk.e?.n || 5, stats(b).rem - 1) - Math.min(pk.e?.n || 5, stats(a).rem - 1) || unitVal(a) - unitVal(b))[0]];
    case 'oppsrch2': return [[...el].sort((a, b) => (def(inst(b)).c || 0) - (def(inst(a)).c || 0))[0]];
    case 'exrres': { const mine = el.filter(i => zoneList(A, 'resource').includes(i)); const a = mine.find(i => inst(i).ex) || el.find(i => !mine.includes(i) && !inst(i).ex) || el[0]; return [a]; }
    case 'dtok': { if (pk.e?.n === 'xp' && ctlUnits(A).length < 2) return []; const s2 = [...el].sort((a, b) => unitVal(a) - unitVal(b)); return pk.e?.n === 'xp' ? [] : [s2[0]]; }
    case 'revh': { const r = String(pk.e?.rest || ''); const dm = r.match(/deal (\d+) damage to a unit with the same cost as the revealed unit/i); if (dm) { const n = +dm[1]; const en = allCards().filter(o => inPlayU(o.iid) && zCtl(o.iid) !== A); const sc = i => { const c = D(i).c || 0; const ts = en.filter(o => (def(o.x).c || 0) === c); return ts.length ? Math.max(...ts.map(o => (stats(o.iid).rem <= n && !(o.x.sh > 0) ? unitVal(o.iid) + 2 : 1))) : -1; }; const b = [...el].sort((a, b) => sc(b) - sc(a))[0]; return sc(b) > 0 ? [b] : []; } return [el[0]]; }
    case 'leasthp': { const en = el.filter(i => zCtl(i) !== A); return [(en.length ? en : el).sort((a, b) => unitVal(b) - unitVal(a))[0]]; }
    case 'reforge': return [[...el].sort((a, b) => (D(b).c || 0) - (D(a).c || 0))[0]];
    case 'defupat': { const r = String(pk.e?.rest || ''); const own = i => zCtl(inst(i).at) === A; if (/Shield token to that unit|search the top/i.test(r)) { const m2 = el.filter(own).sort((a, b) => V(a) - V(b)); return m2.length ? [m2[0]] : []; } const en = el.filter(i => !own(i)).sort((a, b) => V(b) - V(a)); return en.length ? [en[0]] : []; }
    case 'freeup': return [[...el].sort((a, b) => (D(b).c || 0) - (D(a).c || 0))[0]];
    case 'dblpow': { const pa = GAME.meta.patk; if (!pa) return []; const tx = inst(pa.t); const p = stats(pa.a).p; if (!tx) return []; if (tx.z === 'base') return [el[0]]; const st = stats(pa.t); return (!(tx.sh > 0) && st.rem > p && st.rem <= 2 * p) ? [el[0]] : []; }
    case 'exhfor': { const pa = GAME.meta.patk; if (!pa) return []; const tx = inst(pa.t); const p = stats(pa.a).p, add = pk.e?.n || 2; const helps = tx && (tx.z === 'base' || (!(tx.sh > 0) && stats(pa.t).rem > p && stats(pa.t).rem <= p + add)); if (!helps) return []; const lz = el.filter(i => inst(i).z === 'leader'); const us = el.filter(i => inst(i).z !== 'leader').sort((a, b) => unitVal(a) - unitVal(b)); return [lz[0] || us[0]].filter(Boolean); }
    case 'mdis1': return [[...el].sort((a, b) => unitVal(a) - unitVal(b))[0]];
    case 'mdis2': return el.filter(i => zCtl(i) !== A).slice(0, 1);
    case 'jab1': { const th = pk.e?.n || 3; return [[...el].sort((a, b) => ((inst(b).d || 0) >= th) - ((inst(a).d || 0) >= th) || unitVal(a) - unitVal(b))[0]]; }
    case 'jab2': { const n = pk.e?.lim || 1; const sc = t => { const st = stats(t); return !(inst(t).sh > 0) && st.rem <= n ? unitVal(t) + 2 : (inst(t).sh > 0 ? 0.5 : 0.3 * n); }; return [[...el].sort((a, b) => sc(b) - sc(a))[0]]; }
    case 'sabeh': return [[...el].sort((a, b) => V(b) - V(a))[0]];
    case 'dip1': return [[...el].sort((a, b) => unitVal(a) - unitVal(b))[0]];
    case 'dip2': return [[...el].sort((a, b) => unitVal(b) - unitVal(a))[0]];
    case 'breach1': { const sc = i => { const p = stats(i).p, ow = hasKw(def(inst(i)), 'Overwhelm'); const en = el0(i); let best = 0; for (const t of en) { const st = stats(t); const kill = !(inst(t).sh > 0) && p >= st.rem; best = Math.max(best, (kill ? unitVal(t) + 2 : p * 0.5) + (ow && kill ? (p - st.rem) * 0.8 : 0)); } return best; }; const el0 = i => allCards().filter(o => inPlayU(o.iid) && zCtl(o.iid) !== A && o.x.z === inst(i).z).map(o => o.iid); return [[...el].sort((a, b) => sc(b) - sc(a))[0]]; }
    case 'breach2': { const p = stats(pk.e.n).p; const sc = t => { const st = stats(t); const kill = !(inst(t).sh > 0) && p >= st.rem; return kill ? unitVal(t) + 2 + (p - st.rem) * 0.3 : (inst(t).sh > 0 ? 1 : p * 0.4); }; return [[...el].sort((a, b) => sc(b) - sc(a))[0]]; }
    case 'eject': { const hostOf = i => inst(i).at; const en = el.filter(i => hostOf(i) && inst(hostOf(i)) && zCtl(hostOf(i)) !== A).sort((a, b) => unitVal(hostOf(b)) - unitVal(hostOf(a))); return [en[0] || el[0]].filter(Boolean); }
    case 'karab1': return [[...el].sort((a, b) => (inst(b).d || 0) - (inst(a).d || 0))[0]].filter(Boolean);
    case 'karab2': return [[...el].sort((a, b) => killV(b) - killV(a))[0]].filter(Boolean);
    case 'defsel': { const own = i => { const x = inst(i); const h = x.z === 'up' ? x.at : i; return inst(h)?.z === 'base' ? h.split('-')[0] === A : zCtl(h) === A; }; const good = i => inst(i).z === 'up' && /Condition|Bounty/i.test((def(inst(i)).tr || []).join(' ')); return [[...el].sort((a, b) => ((own(a) ? (good(a) ? 2 : -2) : 1) - (own(b) ? (good(b) ? 2 : -2) : 1)) * -1 || (def(inst(b)).c || 0) - (def(inst(a)).c || 0))[0]].filter(i => i && (!own(i) || good(i) || pk.min > 0)); }
    case 'exploit': return [...el].filter(i => inst(i).tok).slice(0, pk.max);
    case 'altdisc': return [[...el].sort((a, b) => V(a) - V(b))[0]].filter(Boolean);
    case 'aphra3': { const seen = new Set(), out = []; for (const i of [...el].sort((a, b) => V(b) - V(a))) { if (seen.has(zName(i))) continue; seen.add(zName(i)); out.push(i); if (out.length === 3) break; } return out.length === 3 ? out : []; }
    case 'tw2top': case 'tw2hand': case 'qgplay': case 'dryden': case 'altdeal': case 'trask': return [...el].sort((a, b) => V(b) - V(a)).slice(0, pk.max);
    case 'marauder': { const nm = new Set(ctlUnits(A).map(u => zName(u.iid))); const m = el.find(i => nm.has(zName(i))); return m ? [m] : el.slice(0, 1); }
    case 'endless': return el.filter(i => D(i).t === 'Unit');
    case 'scanoff': return shuffleA(el).slice(0, pk.max);
    case 'resret': return [...el].sort((a, b) => (inst(b).ex ? 1 : 0) - (inst(a).ex ? 1 : 0)).slice(0, pk.min || (zoneList(A, 'resource').length > 6 ? pk.max : 0));
    case 'reshand': case 'handbot': case 'sundari': return [...el].sort((a, b) => keepVal(A, a) - keepVal(A, b)).slice(0, pk.op === 'handbot' ? pk.min : pk.op === 'sundari' ? Math.min(pk.max, 1) : pk.max);
    case 'wartime': return [...el].sort((a, b) => keepVal(A, b) - keepVal(A, a)).slice(0, 1);
    case 'finalizer': return el.filter(u => allCards().some(o => inPlayU(o.iid) && o.x.z === inst(u).z && ctrlOf(o) !== A && !zLdr(o.iid)));
    case 'sweep': { let best = [], bv = 0; const en = el.filter(i => zCtl(i) !== A); for (const a of en) for (const b of [null, ...en]) { if (b === a) continue; const set = b ? [a, b] : [a]; if (b && inst(a).z !== inst(b).z) continue; if (set.reduce((q, i) => q + (D(i).c || 0), 0) > 3) continue; const v = set.reduce((q, i) => q + unitVal(i), 0); if (v > bv) { bv = v; best = set; } } return best; }
  } return []; }
function zValid(pk, sel) { if (pk.op === 'leiaex') return sel.reduce((q, i) => q + (def(inst(i)).c || 0), 0) <= (pk.e?.lim ?? 99) && new Set(sel.map(i => inst(i).z)).size <= 1; if (pk.op === 'mtrick') return sel.reduce((q, i) => q + stats(i).p, 0) <= (pk.e?.lim ?? 99); if (pk.op === 'aphra3') return sel.length === 0 || (sel.length === 3 && new Set(sel.map(zName)).size === 3); if (pk.op === 'sweep') return sel.length <= 2 && sel.reduce((q, i) => q + (def(inst(i)).c || 0), 0) <= 3 && new Set(sel.map(i => inst(i).z)).size <= 1; return true; }
function zDone(pk, sel, next, chain) { const A = pk.s, sn = pk.srcName, src = pk.src; next();
  const tok = i => !!inst(i)?.tok, toHand = i => { if (tok(i)) moveTo(i, 'gone'); else moveTo(i, 'hand'); };
  const N = pk.e?.n;
  switch (pk.op) {
    case 'pv': pvPicked(pk, sel); break;
    case 'samenm': { const t = sel[0]; if (!t || !inst(t)) break; const nm = zName(t); const hit = allCards().filter(o => inPlayU(o.iid) && zCtl(o.iid) !== A && (o.iid === t || zName(o.iid) === nm)).map(o => o.iid); for (const i of hit) damage(i, N, sn, { by: A, ability: true }); log(`${sn}: deals ${N} damage to ${cardList(hit)}`); CREF = t; break; }
    case 'advupto': for (const i of sel) setCard(i, { adv: (inst(i).adv || 0) + 1 }); log(`${sn}: gives an Advantage token to ${sel.length ? cardList(sel) : 'nothing'}`); break;
    case 'tarkdef': { const b = sel[0]; if (!b) { log(`${sn}: no base defeated`); break; } const o = b.split('-')[0]; const h = BY[GAME.seats[o].base]?.h || 30; setCard(b, { d: h }); log(`${sn}: defeats ${seatName(o)}’s base`); checkElim(o, h); break; }
    case 'rancor': for (const b of sel) damage(b, N, sn, { by: A, ability: true }); log(`${sn}: deals ${N} damage to ${sel.length} base${sel.length === 1 ? '' : 's'}`); break;
    case 'wdpick': { const u = sel[0]; if (u) fire(timedAbilities(u, 'When Defeated'), A); break; }
    case 'wpspec': for (const u of sel) fire(timedAbilities(u, 'When Played'), A); break;
    case 'srchany': case 'srchbty': { const i = sel[0]; const s0 = GAME.seats[A]; if (i) { moveTo(i, 'hand'); announce(`${sn}: ${seatName(A)} searches their deck and draws ${pk.op === 'srchbty' ? cname(i) : 'a card'}`, pk.op === 'srchbty' ? [i] : []); } else log(`${sn}: nothing drawn`); sp(A, { deck: shuffle([...(GAME.seats[A].deck || [])]) }); if (i && pk.op === 'srchbty') { try { openDiscWin(A, { k: 'discwin', f: { iid: i }, n: 0, left: 1, until: 'turn', riders: {} }, sn); } catch { } } break; }
    case 'eyesion': { const i = sel[0]; const top = pk.ids.filter(x => x !== i); for (const x of top) if (inst(x)?.z === 'deck') moveTo(x, 'deck', { bottom: true }); if (i) { moveTo(i, 'hand'); withSeat(A, () => playCard(i, 0, 0)); later(() => { if (inPlayU(i)) setCard(i, { ex: false }); }); } else log(`${sn}: nothing played`); break; }
    case 'ggiant': { const u = sel[0]; if (!u) break; const h = Math.min(N, inst(u).d || 0); setCard(u, { d: (inst(u).d || 0) - h }); log(`${sn}: heals ${h} from ${cname(u)}`); break; }
    case 'rogerr': { const u = sel[0]; if (!u || !src || !inst(src)) break; moveTo(src, 'up', { at: u }); log(`${sn}: ${cname(src)} is attached to ${cname(u)}`); break; }
    case 'defupto': case 'nute': case 'pshot': case 'mando2': case 'collat': case 'leiaex': case 'mtrick': case 'traya': case 'garsax': {
      if (pk.op === 'defupto') { for (const i of sel) defeat(i); log(`${sn}: defeats ${sel.length ? cardList(sel) : 'nothing'}`); }
      if (pk.op === 'nute') for (const i of sel) damage(i, N, sn, { by: A, ability: true });
      if (pk.op === 'pshot') { const u = sel[0]; if (u) { setCard(u, { sh: 0 }); log(`${sn}: defeats all Shield tokens on ${cname(u)}`); damage(u, N, sn, { by: A, ability: true }); CREF = u; } }
      if (pk.op === 'mando2') { const u = sel[0]; if (u) { setCard(u, { d: 0, sh: (inst(u).sh || 0) + N }); log(`${sn}: heals all damage from ${cname(u)} and gives it ${N} Shield tokens`); } }
      if (pk.op === 'collat') { const u = sel[0]; if (u) damage(u, N, sn, { by: A, ability: true }); }
      if (pk.op === 'leiaex' || pk.op === 'mtrick') { if (!zValid(pk, sel)) { log(`${sn}: those units don't fit the limits`); break; } for (const i of sel) setCard(i, { ex: true }); log(`${sn}: exhausts ${sel.length ? cardList(sel) : 'nothing'}`); if (pk.op === 'mtrick' && pk.e?.force && sel.length && ctlUnits(A).some(u => hasTraitW(def(u.x), 'Force'))) for (const i of sel) setCard(i, { noab: { until: 'phase', r: GAME.meta.round, k: phaseKey() } }); }
      if (pk.op === 'traya') { const u = sel[0]; if (u) { setCard(u, { ex: false }); log(`${sn}: readies ${cname(u)}`); } }
      if (pk.op === 'garsax') { const u = sel[0]; if (u) { moveTo(u, 'hand'); log(`${sn}: returns ${cname(u)} to its owner’s hand`); } }
      break; }
    case 'sabe': { for (const i of sel) if (inst(i)?.z === 'deck') moveTo(i, 'discard'); log(`${sn}: discards ${sel.length ? cardList(sel) : 'nothing'} from the top of the deck`); break; }
    case 'defn': for (const i of sel) defeat(i); break;
    case 'morgan': { const u = sel[0]; if (!u || !inst(u)) break; const kws = kwOf(def(inst(u))); const n = pk.e?.n || 1; const ids = zoneList(A, 'hand').filter(i => def(inst(i)).t === 'Unit' && kwOf(def(inst(i))).some(k => kws.includes(k)) && readyPay(A).length >= Math.max(0, costOf(A, def(inst(i)), i) - n)); if (!ids.length) { log(`${sn}: no affordable unit in hand shares a keyword with ${cname(u)}`); break; } zPick(A, 'morgan2', ids, { sn, src, min: 0, max: 1, may: true, n, title: `${sn}: play a unit that shares a keyword with ${cname(u)} for ${n} less` }); break; }
    case 'playd': case 'morgan2': { const c = sel[0]; if (!c || inst(c)?.z !== 'hand') break; const cost = Math.max(0, costOf(A, def(inst(c)), c) - (pk.e?.n || 0)); if (readyPay(A).length < cost) { log(`${sn}: not enough resources`); break; } if (cost) payRes(A, cost); playForeign(A, c, sn, cost); if (pk.op === 'playd' && pk.e?.x?.chain) { const r = String(pk.e.rest || '').replace(/^[\s.]*If you do,?\s*/i, ''); if (r.trim()) later(() => chainNext(A, { ...pk.e, rest: r }, c, sn, src)); } break; }
    case 'bash1': { const u = sel[0]; if (!u || !inPlayU(u)) break; const ar = inst(u).z; const ids = allCards().filter(o => inPlayU(o.iid) && o.iid !== u && o.x.z === ar && !immune(o.iid, 'dmg', A)).map(o => o.iid); if (!ids.length) { log(`${sn}: no other unit in that arena`); break; } openPick({ kind: 'zpick', op: 'bash2', s: A, own: A, ids, elig: ids, min: 1, max: 1, e: { rest: pk.e?.rest || '', srcCtl: A, x: { u } }, srcName: sn, src, title: `${sn}: ${cname(u)} deals ${stats(u).rem} damage to another unit in its arena` }); break; }
    case 'bash2': { const u = pk.e?.x?.u, t = sel[0]; if (!u || !t || !inPlayU(u) || !inPlayU(t)) break; const n = stats(u).rem; damage(t, n, sn, { by: A, ability: true }); log(`${sn}: ${cname(u)} deals ${n} damage (its remaining HP) to ${cname(t)}`); sweepSoon(); CREF = t; break; }
    case 'helmet': { const t = sel[0]; if (!t || !inPlayU(t) || !src || inst(src)?.z !== 'discard') break; const cost = costOf0(A, def(inst(src)), src, t); if (readyPay(A).length < cost) { log(`${sn}: not enough resources`); break; } if (cost) payRes(A, cost); moveTo(src, 'up', { at: t }); announce(`${sn}: ${seatName(A)} plays ${cname(src)} from their discard pile on ${cname(t)}${cost ? ` (paying ${cost})` : ''}`, [src]); later(() => { fire(timedAbilities(src, 'When Played'), A); playWatch(A, 'upgrade', src); }); break; }
    case 'loseab': { const r = GAME.meta.round; for (const i of sel) { setCard(i, { noab: { until: 'round', r } }); } log(`${sn}: ${sel.length ? cardList(sel) + ' lose all abilities this round' : 'no unit chosen'}`); break; }
    case 'always2': { const sh = Math.floor((pk.e?.lim || 202) / 100), xp = (pk.e?.lim || 202) % 100; for (const i of sel) setCard(i, { sh: (inst(i).sh || 0) + sh, xp: (inst(i).xp || 0) + xp }); log(`${sn}: ${cardList(sel)} each get ${sh} Shields and ${xp} Experience`); const others = allCards().filter(o => inPlayU(o.iid) && zCtl(o.iid) === A && !sel.includes(o.iid)).map(o => o.iid); for (const i of others) defeat(i); if (others.length) log(`${sn}: defeats ${cardList(others)}`); break; }
    case 'lyonie': { const u = sel[0]; if (!u || !inst(u)) break; const x = inst(u); if ((x.sh || 0) > 0 && (x.xp || 0) > 0) { fire([{ src, n: sn, lab: `${seatName(A)} decides`, body: `Give ${cname(u)} another Experience or Shield token?`, fx: { k: 'ask2', type: 'lyon', A, card: u, yl: 'Experience', nl: 'Shield' } }], A); break; } const isX = (x.xp || 0) > 0; setCard(u, isX ? { xp: x.xp + 1 } : { sh: x.sh + 1 }); log(`${sn}: ${cname(u)} gets another ${isX ? 'Experience' : 'Shield'} token`); break; }
    case 'consol': { mp({ consol: [...sel] }); const p = sel.reduce((q, i) => q + (inPlayU(i) ? stats(i).p : 0), 0); const ids = zoneList(A, 'hand').filter(i => def(inst(i)).t === 'Unit' && (def(inst(i)).c || 0) <= p); log(`${sn}: chosen units' combined power is ${p}`); if (ids.length) { zPick(A, 'consol2', ids, { sn, src, min: 0, max: 1, may: true, title: `${sn}: you may play a unit costing ${p} or less for free` }); return; } const ch = GAME.meta.consol || []; for (const i of ch) if (inPlayU(i)) defeat(i); if (ch.length) log(`${sn}: defeats ${cardList(ch)}`); mp({ consol: null }); break; }
    case 'consol2': { const c = sel[0]; if (c && inst(c)?.z === 'hand') playForeign(A, c, sn, 0); const ch = GAME.meta.consol || []; later(() => { for (const i of ch) if (inPlayU(i)) defeat(i); if (ch.length) log(`${sn}: defeats ${cardList(ch)}`); }); mp({ consol: null }); break; }
    case 'redir': { const u = sel[0]; if (u && GAME.meta.patk) { mp({ patk: { mod: { redir: u } } }); log(`${sn}: ${cname(u)} will take this unit's combat damage this attack`); } break; }
    case 'psych': { const c = sel[0]; if (!c || !inst(c)) break; const tr = def(inst(c)).tr || []; const top = (GAME.seats[A].deck || []).slice(0, pk.e?.n || 5); const hit = top.filter(i => (def(inst(i)).tr || []).some(x => tr.includes(x))); if (!hit.length) { for (const i of shuffleA(top)) moveTo(i, 'deck', { bottom: true }); announce(`${sn}: no card in the top ${top.length} shares a trait with ${cname(c)}`); break; } zPick(A, 'psych2', hit, { sn, src, min: 1, max: 1, n: pk.e?.n || 5, title: `${sn}: choose a card that shares a trait with ${cname(c)} to reveal and draw` }); break; }
    case 'psych2': case 'sense2': { const c = sel[0]; const top = (GAME.seats[A].deck || []).slice(0, pk.op === 'sense2' ? (GAME.seats[A].deck || []).length : (pk.e?.n || 5)).filter(i => pk.ids.includes(i) || pk.op === 'psych2'); const all = pk.op === 'sense2' ? pk.ids : (GAME.seats[A].deck || []).slice(0, pk.e?.n || 5); if (c && inst(c)) { moveTo(c, 'hand'); announce(`${sn}: ${seatName(A)} reveals ${cname(c)} and draws it`); } for (const i of shuffleA(all.filter(i => i !== c && inst(i)?.z === 'deck'))) moveTo(i, 'deck', { bottom: true }); if (pk.op === 'sense2' && c && (def(inst(c)).c || 0) === pk.e?.n) fire([{ src, n: sn, lab: 'chosen number', body: `You may give ${pk.e?.lim || 3} Advantage tokens to a ${pk.e?.force || 'Force'} unit.` }], A); else if (pk.op === 'sense2') log(`${sn}: its cost isn't ${pk.e?.n}`); break; }
    case 'revn': { mp({ tw: { n: sel.length, ids: [...sel] } }); if (sel.length) announce(`${sn}: ${seatName(A)} reveals ${cardList(sel)}`); else log(`${sn}: reveals nothing`); break; }
    case 'hotshot': { const u = sel[0]; if (!u || !inst(u)) break; const k = timedAbilities(u, 'On Attack').length; mp({ hsu: u }); announce(`${sn}: ${cname(u)} has ${k} “On Attack” abilit${k === 1 ? 'y' : 'ies'}`); const en = allCards().filter(o => inPlayU(o.iid) && zCtl(o.iid) !== A).map(o => o.iid); if (k && en.length) { const e2 = { k: 'dmg', harm: true, n: pk.e?.n || 2, w: 'enemy ', upto: true, left: Math.min(k, en.length), excl: [], rest: ' Then, attack with the Hotshot unit.', srcCtl: A, txt: `Deal ${pk.e?.n || 2} damage to a different enemy unit` }; fire([{ src, n: sn, lab: `damage (${Math.min(k, en.length)} different enemy units)`, body: `Deal ${pk.e?.n || 2} damage to a different enemy unit.`, fx: e2 }], A); } else fire([{ src, n: sn, lab: 'attack', body: 'Attack with the Hotshot unit.' }], A); break; }
    case 'choke': { const u = sel[0]; if (!u || !inst(u)) break; const max = pk.e?.n || 5; const opts = Array.from({ length: max + 1 }, (_, i) => String(i)); const lab = {}; for (const o of opts) lab[o] = o; if (isBot(A) && aiLevel()) zAsk({ type: 'zask', op: 'choke2', A, u, max }, null, sn, src); else zAskOpts(A, src, sn, `How much damage to ${cname(u)}? If it survives, you heal that much from your base.`, 'choke2', opts, lab, { u, max }); break; }
    case 'oppsrch2': { const i = sel[0]; const o = pk.s; const top = (GAME.seats[o]?.deck || []).slice(0, pk.e?.n || 0); if (i && inst(i)) { moveTo(i, 'hand'); announce(`${sn}: ${seatName(o)} reveals ${cname(i)} and draws it`); } for (const j of shuffleA(top.filter(j => j !== i))) moveTo(j, 'deck', { bottom: true }); break; }
    case 'exrres': { const i = sel[0]; if (!i || !inst(i)) break; fire([{ src, n: sn, lab: `${seatName(A)} decides`, body: `Ready or exhaust ${cname(i)}?`, fx: { k: 'ask2', type: 'rdyexr', A, card: i, yl: 'Ready it', nl: 'Exhaust it' } }], A); break; }
    case 'dtok': { const i = sel[0]; if (!i || !inst(i)) return; const k = pk.e?.n || 'sh'; setCard(i, { [k]: Math.max(0, (inst(i)[k] || 0) - 1) }); log(`${sn}: defeats ${k === 'sh' ? 'a Shield' : 'an Experience'} token on ${cname(i)}`); later(() => chainNext(A, { ...pk.e }, i, sn, src)); return; }
    case 'revh': { const i = sel[0]; let r = String(pk.e?.rest || ''); const orm = r.match(/^[\s.]*If you do or if there['’]s an? ([A-Z][\w-]+) card in your discard pile,\s*/i); if (!i) { if (orm && zoneList(A, 'discard').some(j => hasTraitW(def(inst(j)), orm[1]))) { log(`${sn}: there's a ${orm[1]} card in your discard pile`); later(() => chainNext(A, { ...pk.e, rest: r.replace(orm[0], '') }, null, sn, src)); } else log(`${sn}: ${seatName(A)} doesn't reveal a card`); return; }
      if (orm) r = r.replace(orm[0], ''); mp({ rev: i }); GAME.meta.rev = i; announce(`${sn}: ${seatName(A)} reveals ${cname(i)} (cost ${def(inst(i)).c || 0}) from their hand`, [i]); later(() => chainNext(A, { ...pk.e, rest: r }, i, sn, src)); return; }
    case 'inherit': case 'purge': { const x0 = pk.e?.x || {}; let r = String(pk.e?.rest || '');
      if (!sel.length) { log(`${sn}: ${seatName(A)} doesn't ${pk.op === 'inherit' ? 'inherit' : 'purge a card'}`); return; }
      for (const i of sel) purgeCard(i, sn); if (pk.op === 'inherit') { mp({ inh: { k: phaseKey(), n: sel.length, ids: sel } }); log(`${sn}: ${seatName(A)} inherits ${x0.tr} (${cardList(sel)} purged)`); }
      r = r.replace(/^[\s.]*If you do,?\s*/i, '');
      if (x0.use) { const host = src && inPlayU(src) ? src : null; const list = []; for (const i of sel) for (const a of abilitiesOf(BY[inst(i).c]?.tx || '')) if (!a.gained && (labIs(a.labs, x0.use) || (x0.use === 'When Played' && labIs(a.labs, 'When played as a unit')))) list.push({ src: host || src, n: `${sn} (inherited from ${BY[inst(i).c].n})`, lab: x0.use, body: a.body });
        if (!host) log(`${sn}: not in play, so the inherited abilities don't resolve`); else if (!list.length) log(`${sn}: the inherited card has no “${x0.use}” ability`); else later(() => fire(list, A)); }
      if (x0.each) later(() => fire(sel.map((_, k) => ({ src, n: sn, lab: `inherited ${k + 1} of ${sel.length}`, body: x0.each.charAt(0).toUpperCase() + x0.each.slice(1) + '.' })), A));
      if (r.trim()) later(() => chainNext(A, { ...pk.e, rest: r }, null, sn, src)); return; }
    case 'leasthp': { const i = sel[0]; if (!i) return; lhDo(A, i, { ...pk.e, n: pk.e?.n || 1 }, sn, src); return; }
    case 'reforge': { const h = pk.e?.n, d = pk.e?.lim || 0; const top = pk.ids || []; const i = sel[0]; if (i && h && inPlayU(h)) { const c = Math.max(0, costOf0(A, def(inst(i)), i, h) - d); payRes(A, c); attach(i, h); announce(`${sn}: ${seatName(A)} reveals ${cname(i)} and plays it on ${cname(h)} paying ${c}`, [i]); try { fireFor(i, 'When Played', A); } catch { } } const left = top.filter(j => j !== i && (GAME.seats[A].deck || []).includes(j)); if (left.length) sp(A, { deck: [...GAME.seats[A].deck.filter(j => !left.includes(j)), ...shuffle([...left])] }); return; }
    case 'defupat': { const i = sel[0]; if (!i || inst(i)?.z !== 'up') return; const h = inst(i).at; moveTo(i, inst(i).tok ? 'gone' : 'discard'); log(`${sn}: defeats ${cname(i)}${h && inst(h) ? ' on ' + cname(h) : ''}`); later(() => chainNext(A, { ...pk.e }, h, sn, src)); return; }
    case 'freeup': { const i = sel[0]; if (!i || !inPlayU(src)) return; attach(i, src); log(`${sn}: ${seatName(A)} plays ${cname(i)} on ${cname(src)} for free`); try { fireFor(i, 'When Played', A); } catch { } setCard(src, { ex: false }); log(`${sn}: ${cname(src)} readies`); return; }
    case 'dblpow': { if (!sel[0]) { log(`${sn}: power not doubled`); return; } const pa = GAME.meta.patk; if (!pa) return; applyFx2(A, { k: 'atkmod', ap: stats(pa.a).p, srcCtl: A }, null, sn, src); setCard(pa.a, { nord: GAME.meta.round }); log(`${sn}: ${cname(pa.a)} won't ready in the next regroup phase`); return; }
    case 'exhfor': { const i = sel[0]; if (!i) return; setCard(i, { ex: true }); log(`${sn}: exhausts ${cname(i)}`); applyFx2(A, { k: 'atkmod', ap: pk.e?.n || 2, srcCtl: A }, null, sn, src); return; }
    case 'mdis1': { const u = sel[0]; const C2 = pk.e?.n; if (!u || !C2) return; log(`${sn}: ${seatName(A)} chooses ${cname(u)}`); zPick(C2, 'mdis2', [u], { sn, src, min: 0, max: 1, title: `${sn}: you may defeat ${cname(u)}; if you do, ${seatName(A)} creates a Beast token` }); return; }
    case 'mdis2': { const u = sel[0]; if (!u || !inPlayU(u)) { log(`${sn}: the unit isn't defeated`); return; } const o = zCtl(u); defeat(u); const e2 = readFx('Create a Beast token.'); if (e2) applyFx2(o, { ...e2, srcCtl: o }, null, sn, src); return; }
    case 'jab1': { const f = sel[0]; if (!f) return; const amt = (inst(f).d || 0) >= (pk.e?.n || 3) ? (pk.e?.lim || 2) : (pk.e?.force || 1); const en = allCards().filter(o => inPlayU(o.iid) && zCtl(o.iid) !== A).map(o => o.iid); if (!en.length) return; zPick(A, 'jab2', en, { sn, src, min: 1, max: 1, n: f, lim: amt, title: `${sn}: ${cname(f)} deals ${amt} damage to an enemy unit` }); return; }
    case 'jab2': { const t = sel[0], f = pk.e?.n, amt = pk.e?.lim || 1; if (!t) return; damage(t, amt, sn, { by: A, ability: true }); log(`${sn}: ${f && inst(f) ? cname(f) : 'a friendly unit'} deals ${amt} damage to ${cname(t)}`); sweepSoon(); return; }
    case 'sabeh': { const i = sel[0], o = pk.e?.n; if (!i) { log(`${sn}: no card discarded`); return; } moveTo(i, 'discard'); announce(`${sn}: ${seatName(A)} discards ${cname(i)} from ${seatName(o)}'s hand`, [i]); draw(o, 1); log(`${sn}: ${seatName(o)} draws a card`); return; }
    case 'dip1': { const f = sel[0]; if (!f) return; const en = allCards().filter(o => inPlayU(o.iid) && zCtl(o.iid) !== A && !o.x.ex).map(o => o.iid); if (!en.length) return; zPick(A, 'dip2', en, { sn, src, min: 1, max: 1, n: f, lim: pk.e?.n || 2, title: `${sn}: choose an enemy unit to exhaust` }); return; }
    case 'dip2': { const t = sel[0], f = pk.e?.n, n = pk.e?.lim || 2; if (!t || !f) return; setCard(f, { ex: true }); setCard(t, { ex: true }); setCard(f, { adv: (inst(f).adv || 0) + n }); log(`${sn}: exhausts ${cname(f)} and ${cname(t)}; ${cname(f)} gets ${n} Advantage tokens`); return; }
    case 'breach1': { const f = sel[0]; if (!f || !inPlayU(f)) break; const en = allCards().filter(o => inPlayU(o.iid) && zCtl(o.iid) !== A && o.x.z === inst(f).z).map(o => o.iid); if (!en.length) { log(`${sn}: no enemy unit in that arena`); break; } zPick(A, 'breach2', en, { sn, src, rest: pk.e?.rest || '', min: 1, max: 1, n: f, title: `${sn}: choose an enemy unit for ${cname(f)} to damage` }); return; }
    case 'breach2': { const f = pk.e?.n, t = sel[0]; if (!f || !inPlayU(f) || !t || !inPlayU(t)) break; const p = stats(f).p, before = stats(t).rem, shd = (inst(t).sh || 0) > 0; damage(t, p, sn, { by: A, ability: true }); log(`${sn}: ${cname(f)} deals ${p} damage to ${cname(t)}`); const ex = shd ? 0 : p - Math.max(0, before); if (hasKw(def(inst(f)), 'Overwhelm') && ex > 0) fire([{ src, n: sn, lab: 'excess damage', body: `Deal ${ex} damage to an enemy base.` }], A); else if (ex > 0) log(`${sn}: ${cname(f)} doesn’t have Overwhelm, so the excess is lost`); sweepSoon(); break; }
    case 'eject': { const i = sel[0]; if (!i || inst(i)?.z !== 'up') break; const host = inst(i).at; moveTo(i, 'ground', { ex: true }); setCard(i, { at: null, pil: null, ex: true }); log(`${sn}: ${cname(i)} is detached${host && inst(host) ? ' from ' + cname(host) : ''} and moves to the ground arena exhausted`); break; }
    case 'karab1': { const u = sel[0]; if (!u || !inPlayU(u)) break; const n = (inst(u).d || 0) + (N || 0); const ens = allCards().filter(o => inPlayU(o.iid) && zCtl(o.iid) !== A && !immune(o.iid, 'dmg', A)).map(o => o.iid); if (!ens.length) { log(`${sn}: no enemy unit`); break; } zPick(A, 'karab2', ens, { sn, src, rest: pk.e?.rest || '', min: 1, max: 1, n, title: `${sn}: ${cname(u)} deals ${n} damage to an enemy unit` }); return; }
    case 'karab2': { const t = sel[0]; if (t) { damage(t, N, sn, { by: A, ability: true }); log(`${sn}: deals ${N} damage to ${cname(t)}`); } break; }
    case 'defsel': for (const i of sel) { if (inst(i)?.z === 'up') { moveTo(i, inst(i).tok ? 'gone' : 'discard'); log(`${sn}: defeats ${cname(i)}`); } else defeat(i); } break;
    case 'exploit': { const c = pk.e.card; if (!inst(c) || inst(c).z !== 'hand') return; const d = def(inst(c)); mp({ lastExpl: { card: c, pows: sel.filter(i => inPlayU(i)).map(i => stats(i).p) } }); for (const i of sel) if (inPlayU(i)) defeat(i); const pay = Math.max(0, costOf(A, d, c) - 2 * sel.length); if (sel.length) log(`${seatName(A)} uses Exploit: defeats ${cardList(sel)} (−${2 * sel.length} cost)`); useExploitGrant(A, d); playCard(c, pay); return; }
    case 'altdisc': { if (!sel.length || !inst(pk.e.card) || inst(pk.e.card).z !== 'hand') return; altDiscPlay(pk.e.card, sel[0]); return; }
    case 'aphra3': { if (sel.length !== 3) { log(`${sn}: no 3 cards with different names chosen`); return; } const i = sel[Math.floor(Math.random() * 3)]; moveTo(i, 'hand'); announce(`${sn}: ${seatName(A)} chose ${cardList(sel)}; ${cname(i)} returns to their hand at random`, sel); break; }
    case 'tw2top': for (const i of sel) moveTo(i, 'deck'); log(`${sn}: ${sel.length ? cname(sel[0]) + ' goes on top of the deck' : 'nothing returned'}`); break;
    case 'tw2hand': for (const i of sel) moveTo(i, 'hand'); log(`${sn}: ${seatName(A)} ${sel.length ? 'returns ' + cardList(sel) + ' to their hand' : 'returns nothing'}`); break;
    case 'qgplay': case 'dryden': for (const i of sel) playForeign(A, i, sn, 0); if (!sel.length) log(`${sn}: nothing played`); break;
    case 'altdeal': for (const i of sel) moveTo(i, 'discard'); log(`${sn}: discards ${sel.length ? cardList(sel) : 'nothing'}`); break;
    case 'marauder': { const i = sel[0]; if (!i) break; const nm = new Set(ctlUnits(A).map(u => zName(u.iid))); if (nm.has(zName(i))) { moveTo(i, 'resource', { ex: true }); log(`${sn}: ${seatName(A)} resources ${cname(i)}`); } else log(`${sn}: ${cname(i)} shares no name with a unit ${seatName(A)} controls`); break; }
    case 'endless': { announce(`${sn}: ${seatName(A)} reveals ${sel.length ? cardList(sel) : 'no resources'}`, sel); const us = sel.filter(i => def(inst(i)).t === 'Unit'); us.forEach((i, k) => later(() => playForeign(A, i, sn, 0))); break; }
    case 'scanoff': { announce(`${sn}: reveals ${sel.length ? cardList(sel) : 'nothing'}`, sel); for (const i of sel) if (hasKw(def(inst(i)), 'Smuggle')) { const o = i.split('-')[0], ex = inst(i).ex; moveTo(i, 'discard'); log(`${sn}: defeats ${cname(i)} (Smuggle)`); const top = (GAME.seats[o].deck || [])[0]; if (top) { moveTo(top, 'resource', { ex }); log(`${sn}: ${seatName(o)} resources the top card of their deck`); } } break; }
    case 'resret': for (const i of sel) moveTo(i, 'hand'); log(`${sn}: ${seatName(A)} returns ${sel.length} resource${sel.length === 1 ? '' : 's'} to their hand`); if (pk.then === 'reshand') { const h = zoneList(A, 'hand'); if (h.length) { zPick(A, 'reshand', h, { min: 0, max: Math.min(3, h.length), may: true, sn, src, title: `${sn}: resource up to 3 cards from your hand`, rest: pk.e?.rest }); return; } } break;
    case 'reshand': for (const i of sel) moveTo(i, 'resource', { ex: true }); log(`${sn}: ${seatName(A)} resources ${sel.length} card${sel.length === 1 ? '' : 's'}`); break;
    case 'sundari': for (const i of sel) { moveTo(i, 'resource', { ex: false }); mp({ delay: { ['d' + rid(5)]: { sid: A, z: null, body: 'Defeat a friendly resource.', n: sn, src } } }); } log(`${sn}: ${seatName(A)} resources ${sel.length} card${sel.length === 1 ? '' : 's'} ready; that many resources are defeated at the start of the regroup phase`); break;
    case 'handbot': for (const i of sel) moveTo(i, 'deck', { bottom: true }); log(`${sn}: ${seatName(A)} puts ${sel.length} card${sel.length === 1 ? '' : 's'} on the bottom of their deck`); break;
    case 'wartime': { const rest = pk.ids.filter(i => !sel.includes(i)); for (const i of sel) moveTo(i, 'hand'); for (const i of shuffleA(rest)) moveTo(i, 'deck', { bottom: true }); log(`${sn}: ${seatName(A)} draws 1 and puts ${rest.length} on the bottom in a random order`); break; }
    case 'trask': { const i = sel[0]; if (!i) break; if (isBot(A) && aiLevel()) { const rem = baseRem(A); resolveAsk2({ type: 'trask', A, card: i }, rem <= 8, sn, src); } else fire([{ src, n: sn, lab: 'Choose', body: `${cname(i)}: put it on the bottom of your deck and heal 3 from your base, or return it to your hand?`, fx: { k: 'ask2', type: 'trask', A, card: i, yl: 'Bottom of deck, heal 3', nl: 'Return to hand' } }], A); break; }
    case 'finalizer': sel.forEach(u => { const fx = { k: 'capby', captor: u, w: 'enemy non-leader', arena: inst(u).z, harm: true, srcCtl: A }; if (fxTargets(fx, A, src).length) fire([{ src, n: sn, lab: 'Capture', body: `${cname(u)} captures an enemy non-leader unit in its arena.`, fx }], A); }); break;
    case 'sweep': { if (!zValid(pk, sel)) { log(`${sn}: those units don't fit the limits`); break; } for (const i of sel) toHand(i); log(`${sn}: returns ${sel.length ? cardList(sel) : 'nothing'}`); break; }
  }
  chain(); }
function oneApply(sid, e, t, sn, src) { const A = e.srcCtl || sid; const rest = e.rest || ''; const U = () => allCards().filter(o => inPlayU(o.iid)); const V = i => unitVal(i);
  const host = src && inst(src)?.z === 'up' ? inst(src).at : null; const P = (op, ids, o) => { if (!ids.length) { log(`${sn}: nothing to choose`); return; } zPick(A, op, ids, { sn, src, rest, ...o }); };
  switch (e.k) {
    case 'ctok': { const u = e.u || CREF || t; const who = u && inst(u) ? zCtl(u) : A; const e2 = readFx(`Create a ${e.tok} token.`); if (e2) applyFx2(who, { ...e2, srcCtl: who }, null, sn, src); return 'chain'; }
    case 'cdraw': { const u = e.u || CREF || t; const who = u ? u.split('-')[0] : null; if (who && GAME.seats[who]) { draw(who, e.n); log(`${sn}: ${seatName(who)} draws ${e.n}`); } return 'chain'; }
    case 'gravc': { const h = host || CREF; if (h && inPlayU(h)) damage(h, e.n, sn, { by: A, ability: true }); if (src && inst(src)?.z === 'up') { moveTo(src, 'discard'); log(`${sn}: ${cname(src)} is defeated`); } return 'chain'; }
    case 'samenm': return P('samenm', U().filter(o => zCtl(o.iid) !== A && !immune(o.iid, 'dmg', A)).map(o => o.iid), { min: 1, max: 1, title: `${sn}: choose an enemy unit (each other enemy unit with its name also takes ${e.n})`, n: e.n });
    case 'catch': { const e2 = readFx(`Create ${e.n} ${e.tok} tokens.`); if (e2) applyFx2(A, { ...e2, srcCtl: A }, null, sn, src); later(() => { const g = (GAME.meta.lgrp?.ids || []).filter(i => inst(i)); if (g[0]) { setCard(g[0], { ex: false }); log(`${sn}: readies ${cname(g[0])}`); } }); return 'chain'; }
    case 'cbounty': { const u = e.u || CREF || t; if (u && inst(u)) { const bo = bountyOf(u); if (bo.length) fireBounty(bo, A); else log(`${sn}: ${cname(u)} has no Bounty`); } return 'chain'; }
    case 'rgdel': { const id = 'd' + rid(5); if (e.what === 'tok') { const u = host || CREF || t; if (u && inst(u)) mp({ delay: { [id]: { sid: A, iid: u, k: inst(u).k, act: 'unsh', n: sn, body: '' } } }); } else mp({ delay: { [id]: { sid: A, src, n: sn, body: e.what === 'disc' ? 'Discard a card from your hand.' : 'You lose the game.' } } }); log(`${sn}: at the start of the regroup phase, ${e.what === 'disc' ? 'discard a card from your hand' : e.what === 'tok' ? 'that Shield token is defeated' : seatName(A) + ' loses the game'}`); return 'chain'; }
    case 'losegame': { const b = baseOf(A); if (b) { const h = BY[GAME.seats[A].base]?.h || 30; setCard(b, { d: h }); checkElim(A, h); } log(`${sn}: ${seatName(A)} loses the game`); return; }
    case 'armsd': { draw(A, e.n); log(`${sn}: ${seatName(A)} draws ${e.n}`); zSeat(A, 'armsd', { n: e.n, rest }, sn, src, `Which opponent draws ${e.n}?`); return; }
    case 'atkm': { const pa = GAME.meta.patk; if (!pa) { log(`${sn}: no attack in progress`); return 'chain'; } mp({ patk: { ...pa, mod: { ...(pa.mod || {}), ap: ((pa.mod || {}).ap || 0) + e.n } } }); log(`${sn}: ${cname(pa.a)} gets ${e.n}/-0 for this attack`); return 'chain'; }
    case 'tokasg': { const n = e.n === 'pow' ? (src && inst(src) ? (GAME.meta.lkp?.[src] ?? stats(src).p) : 0) : e.n; return divStart(A, { k: 'divdmg', n, tok: e.tok, upTo: true, may: e.may, w: e.w, rest }, sn, src); }
    case 'fateful': { const dl = (GAME.meta.dph?.k === phaseKey() ? GAME.meta.dph.l || [] : []).filter(x => x.s === A); const lf = (phT().left?.[A] || []).filter(Boolean); const ldr = dl.some(x => x.ldr) || lf.some(x => x.ldr); const any = dl.length || lf.length; const n = ldr ? e.b : any ? e.a : 0; if (!n) { log(`${sn}: no friendly unit left play this phase`); return 'chain'; } return divStart(A, { k: 'divdmg', n, tok: 'adv', w: 'friendly', rest }, sn, src); }
    case 'advupto': return P('advupto', U().filter(o => (!/exhausted/.test(e.w) || o.x.ex) && (!/friendly/.test(e.w) || zCtl(o.iid) === A) && (!/enemy/.test(e.w) || zCtl(o.iid) !== A)).map(o => o.iid), { min: 0, max: e.n, title: `${sn}: give an Advantage token to each of up to ${e.n} units` });
    case 'tarkdef': return P('tarkdef', live().map(baseOf).filter(b => b && (BY[GAME.seats[b.split('-')[0]].base]?.h || 30) - (inst(b).d || 0) <= e.n), { min: 0, max: 1, title: `${sn}: you may defeat a base with ${e.n} or less remaining HP` });
    case 'lukeh': { const u = CREF || t; if (!u || !inPlayU(u)) { const b = baseOf(A); const h = Math.min(e.n, inst(b)?.d || 0); if (h) setCard(b, { d: inst(b).d - h }); log(`${sn}: heals ${h} from ${seatName(A)}’s base`); return 'chain'; } zAskOpts(A, src, sn, `Heal ${e.n} damage from ${cname(u)} or from your base?`, 'lukeh', ['unit', 'base'], { unit: cname(u), base: 'Your base' }, { u, n: e.n, rest }); return; }
    case 'rancor': return P('rancor', live().map(baseOf).filter(Boolean), { min: 0, max: 99, title: `${sn}: deal ${e.n} damage to any number of bases`, n: e.n });
    case 'wdpick': return P('wdpick', U().filter(o => o.iid !== src && zCtl(o.iid) === A && timedAbilities(o.iid, 'When Defeated').length).map(o => o.iid), { min: 0, max: 1, title: `${sn}: use a “When Defeated” ability on another friendly unit` });
    case 'wdagain': { const u = e.u || CREF; if (!u || !inst(u)) return; const ab = timedAbilities(u, 'When Defeated'); if (!ab.length) { log(`${sn}: ${cname(u)} has no “When Defeated” ability`); return; } fire(ab, A); return 'chain'; }
    case 'wpspec': return P('wpspec', U().filter(o => zCtl(o.iid) === A && hasTraitW(def(o.x), e.tr) && timedAbilities(o.iid, 'When Played').length).map(o => o.iid), { min: 0, max: 99, title: `${sn}: use the “When Played” abilities of any number of friendly ${e.tr} units` });
    case 'srchany': return P('srchany', [...(GAME.seats[A].deck || [])], { min: 0, max: 1, title: `${sn}: search your deck for a card and draw it`, z: 'deck' });
    case 'srchbty': return P('srchbty', [...(GAME.seats[A].deck || [])].filter(i => def(inst(i)).t === 'Upgrade' && hasTraitW(def(inst(i)), 'Bounty')), { min: 0, max: 1, title: `${sn}: search your deck for a Bounty upgrade and draw it`, z: 'deck' });
    case 'eyesion': { const top = (GAME.seats[A].deck || []).slice(0, e.n); const pw = src && inPlayU(src) ? stats(src).p : 0; return P('eyesion', top, { elig: top.filter(i => def(inst(i)).t === 'Unit' && (def(inst(i)).c || 0) <= pw), min: 0, max: 1, title: `${sn}: play a unit that costs ${pw} or less from the top ${e.n} cards for free (it enters play ready)`, z: 'deck' }); }
    case 'ggiant': { const n = src && inst(src) ? inst(src).d || 0 : 0; if (!n) { log(`${sn}: this unit has no damage`); return 'chain'; } return P('ggiant', U().filter(o => o.iid !== src && (o.x.d || 0) > 0).map(o => o.iid), { min: 0, max: 1, title: `${sn}: heal ${n} damage from another unit`, n }); }
    case 'rogerr': return P('rogerr', U().filter(o => zCtl(o.iid) === A && o.x.tok && new RegExp(e.tok, 'i').test(def(o.x).n)).map(o => o.iid), { min: 1, max: 1, title: `${sn}: attach this upgrade to a friendly ${e.tok} token` });
    case 'defupto': return P('defupto', U().filter(o => (def(o.x).c || 0) <= e.c && !zLdr(o.iid) && (!/enemy/.test(e.w) || zCtl(o.iid) !== A) && (!/friendly/.test(e.w) || zCtl(o.iid) === A) && !immune(o.iid, 'defeat', A)).map(o => o.iid), { min: 0, max: e.n, title: `${sn}: defeat up to ${e.n} units that each cost ${e.c} or less` });
    case 'nute': { const k = U().filter(o => zCtl(o.iid) === A).length; return P('nute', U().filter(o => zCtl(o.iid) !== A && !immune(o.iid, 'dmg', A)).map(o => o.iid), { min: 0, max: k, title: `${sn}: each of your ${k} units deals ${e.n} damage to a different enemy unit`, n: e.n }); }
    case 'dcred': { if (!opps(A).some(o => GAME.seats[o].credits > 0)) { log(`${sn}: no opponent has a Credit token`); return 'chain'; } zSeat(A, 'dcred', { rest }, sn, src, 'Defeat a Credit token of which opponent?'); return; }
    case 'cbase': { const u = e.u || CREF || t; const who = u && inst(u) ? zCtl(u) : null; if (!who || !baseOf(who)) return; damage(baseOf(who), e.n, sn, { by: A, ability: true }); log(`${sn}: deals ${e.n} damage to ${seatName(who)}’s base`); return 'chain'; }
    case 'r5d4': { const pa = GAME.meta.patk; const d = pa?.t && inPlayU(pa.t) ? pa.t : null; if (!d) { log(`${sn}: no defending unit`); return 'chain'; } const ups = attachedTo(d); for (const u of ups) moveTo(u.iid, u.x.tok ? 'gone' : 'discard'); log(`${sn}: defeats ${ups.length} upgrade${ups.length === 1 ? '' : 's'} on ${cname(d)}`); return 'chain'; }
    case 'xpoff': { if (src && inst(src) && (inst(src).xp || 0) > 0) { setCard(src, { xp: inst(src).xp - 1 }); log(`${sn}: an Experience token on ${cname(src)} is defeated`); } return 'chain'; }
    case 'traya': return P('traya', allCards().filter(o => o.x.z === 'leader' && o.x.ex).map(o => o.iid), { min: 0, max: 1, title: `${sn}: ready a non-unit leader` });
    case 'ottt': { const h = host || CREF; if (h && inPlayU(h)) { setCard(h, { noatk: phaseKey() }); log(`${sn}: ${cname(h)} can't be attacked this phase (unless it has Sentinel)`); } return 'chain'; }
    case 'nordself': { if (src && inPlayU(src)) { setCard(src, { nord: (GAME.meta.round || 0) }); log(`${sn}: ${cname(src)} doesn't ready during the next regroup phase`); } return 'chain'; }
    case 'defself': { if (src && inPlayU(src)) defeat(src); return 'chain'; }
    case 'leiaex': return P('leiaex', U().map(o => o.iid), { min: 0, max: e.n, title: `${sn}: exhaust up to ${e.n} units in the same arena with combined cost ${e.c} or less`, lim: e.c });
    case 'mtrick': return P('mtrick', U().map(o => o.iid), { min: 0, max: 99, title: `${sn}: exhaust any number of units with combined power ${e.c} or less${e.force ? ' (they lose all abilities this phase if you control a Force unit)' : ''}`, lim: e.c, force: e.force });
    case 'pshot': return P('pshot', U().filter(o => !immune(o.iid, 'dmg', A)).map(o => o.iid), { min: 1, max: 1, title: `${sn}: defeat all Shield tokens on a unit, then deal ${e.n} damage to it`, n: e.n });
    case 'mando2': return P('mando2', U().filter(o => (def(o.x).c || 0) <= e.c).map(o => o.iid), { min: e.may ? 0 : 1, max: 1, title: `${sn}: heal all damage from a unit that costs ${e.c} or less and give it ${e.n} Shield tokens`, n: e.n });
    case 'halfeach': { for (const o of U()) { const r = stats(o.iid).rem; const n = Math.floor(r / 2); if (n > 0) damage(o.iid, n, sn, { by: A, ability: true }); } log(`${sn}: each unit takes damage equal to half its remaining HP`); return 'chain'; }
    case 'collat': { const u = e.u || CREF || t; const ar = u && inst(u) ? inst(u).z : null; return P('collat', [...live().map(baseOf).filter(Boolean), ...U().filter(o => o.iid !== u && (!ar || o.x.z === ar) && !immune(o.iid, 'dmg', A)).map(o => o.iid)], { min: 1, max: 1, title: `${sn}: deal ${e.n} damage to a base or another unit in the same arena`, n: e.n }); }
    case 'garsax': { const ups = (GAME.meta.lastUps?.[src] || []).filter(i => inst(i) && inst(i).z === 'discard'); return P('garsax', ups, { min: 0, max: 1, title: `${sn}: return an upgrade that was attached to this unit to its owner's hand`, z: 'discard' }); }
    case 'dtok': { const ids = U().filter(o => (e.tok === 'sh' ? (o.x.sh || 0) : (o.x.xp || 0)) > 0 && (!e.side || (e.side === 'friendly') === (zCtl(o.iid) === A)) && (!e.tr || hasTraitW(def(o.x), e.tr))).map(o => o.iid); if (!ids.length) { log(`${sn}: no ${e.side ? e.side + ' ' : ''}${e.tr ? e.tr + ' ' : ''}unit with ${e.tok === 'sh' ? 'a Shield' : 'an Experience'} token, so nothing happens`); return; } P('dtok', ids, { min: 0, max: 1, n: e.tok, title: `${sn}: you may defeat ${e.tok === 'sh' ? 'a Shield' : 'an Experience'} token on one of these units` }); return; }
    case 'healor': { const u = e.u && inPlayU(e.u) ? e.u : null; const b = baseOf(A); const ud = u ? inst(u).d || 0 : 0, bd = b ? inst(b).d || 0 : 0; const hu = () => { setCard(u, { d: Math.max(0, ud - e.n) }); log(`${sn}: heals ${Math.min(e.n, ud)} from ${cname(u)}`); }, hb = () => { setCard(b, { d: Math.max(0, bd - e.n) }); log(`${sn}: ${seatName(A)} heals ${Math.min(e.n, bd)} from their base`); };
      if (!ud && !bd) { log(`${sn}: nothing to heal`); return; } if (!ud) { hb(); return; } if (!bd) { hu(); return; } fire([{ src, n: sn, lab: `${seatName(A)} decides`, body: `Heal ${e.n} from ${cname(u)} or from your base?`, fx: { k: 'ask2', type: 'healor', A, card: u, n: e.n, yl: `Heal ${cname(u)}`, nl: 'Heal your base' } }], A); return; }
    case 'morgan': { const pk = phaseKey(); const ids = U().filter(o => zCtl(o.iid) === A && o.x.atk === pk).map(o => o.iid); if (!ids.length) { log(`${sn}: no friendly unit attacked this phase`); return; } P('morgan', ids, { min: 1, max: 1, n: e.n, title: `${sn}: choose a friendly unit that attacked this phase` }); return; }
    case 'trthook': return 'chain';
    case 'cfix': { const f = CFIX[e.fx]; if (!f) { log(`${sn}: card fix “${e.fx}” is missing`); return 'chain'; } f(A, src, sn, e); return 'chain'; }
    case 'dblpow2': { const pa = GAME.meta.patk; if (!pa || !inPlayU(pa.a)) { log(`${sn}: no attack in progress`); return 'chain'; } const n = stats(pa.a).p; applyFx2(A, { k: 'atkmod', ap: n, srcCtl: A }, null, sn, src); log(`${sn}: ${cname(pa.a)}'s power is doubled for this attack (+${n})`); return 'chain'; }
    case 'crefdraw': { const u = e.u || CREF; if (!u) { log(`${sn}: no unit to check`); return 'chain'; } const who = inPlayU(u) ? zCtl(u) : (GAME.meta.ldx?.iid === u && GAME.meta.dph?.l?.slice().reverse().find(q => q.iid === u)?.s) || u.split('-')[0]; const got = draw(who, e.n); log(`${sn}: ${seatName(who)} draws ${got.length}`); return 'chain'; }
    case 'credcost': { const x = src && inst(src); const c = x ? (def(x).c || 0) : 0; if (!c) { log(`${sn}: cost 0, so no Credit tokens`); return 'chain'; } sp(A, { credits: (GAME.seats[A].credits || 0) + c }); log(`${sn}: ${seatName(A)} creates ${c} Credit token${c > 1 ? 's' : ''}`); return 'chain'; }
    case 'defafter': { const pa = GAME.meta.patk; const u = pa && inPlayU(pa.a) ? pa.a : null; if (!u) { log(`${sn}: no attack in progress`); return 'chain'; } mp({ patk: { ...pa, after: ((pa.after || '') + ' Defeat it.').trim() } }); GAME.meta.patk = { ...pa, after: ((pa.after || '') + ' Defeat it.').trim() }; log(`${sn}: ${cname(u)} will be defeated after completing this attack`); return 'chain'; }
    case 'defbuff': { const pa = GAME.meta.patk, d = pa?.t && inPlayU(pa.t) ? pa.t : null; if (!d) { log(`${sn}: no defending unit`); return 'chain'; } const x = inst(d); setCard(d, { bp: (x.bp || 0) + e.bp, bh: (x.bh || 0) + e.bh }); log(`${sn}: ${cname(d)} gets ${e.bp >= 0 ? '+' : ''}${e.bp}/${e.bh >= 0 ? '+' : ''}${e.bh} for this phase`); sweepSoon(); return 'chain'; }
    case 'thts': zSeat(A, 'thts', { n: e.n, tok: e.tok, tr: e.tr, disc: e.disc, rest }, sn, src, `Which opponent creates ${e.n} ${TOKENS[e.tok]?.n || 'token'} token${e.n > 1 ? 's' : ''} (ready)?`); return;
    case 'playdisc': { const ids = zoneList(A, 'hand').filter(i => def(inst(i)).t === 'Unit' && (!e.tr || hasTraitW(def(inst(i)), e.tr)) && readyPay(A).length >= Math.max(0, costOf(A, def(inst(i)), i) - e.n)); if (!ids.length) { log(`${sn}: no ${e.tr ? e.tr + ' ' : ''}unit in hand you can afford`); return; } P('playd', ids, { min: 0, max: 1, may: true, n: e.n, x: { chain: !!e.chain }, title: `${sn}: play a${e.tr ? ' ' + e.tr : ''} unit from your hand for ${e.n} less` }); return; }
    case 'sabacc': { const as = Object.values(ASPI); const lab = {}; for (const a of as) lab[a] = a; if (isBot(A) && aiLevel()) return zAsk({ type: 'zask', op: 'sabacc', A }, null, sn, src); zAskOpts(A, src, sn, 'Choose an aspect', 'sabacc', as, lab, {}); return; }
    case 'loseab': { const ids = U().filter(o => zCtl(o.iid) === A).map(o => o.iid); if (!ids.length) { log(`${sn}: no friendly unit`); return 'chain'; } P('loseab', ids, { min: e.many ? 0 : 1, max: e.many ? ids.length : 1, title: e.many ? `${sn}: choose any number of friendly units to lose all abilities this round` : `${sn}: choose a friendly unit to lose all abilities this round` }); return; }
    case 'always2': { const ids = U().filter(o => zCtl(o.iid) === A && def(o.x).u && hasTraitW(def(o.x), e.tr)).map(o => o.iid); if (ids.length < e.n) { log(`${sn}: fewer than ${e.n} friendly unique ${e.tr} units, so none are chosen`); const all = U().filter(o => zCtl(o.iid) === A).map(o => o.iid); for (const i of all) defeat(i); if (all.length) log(`${sn}: defeats all other friendly units`); return; } P('always2', ids, { min: e.n, max: e.n, n: e.n, lim: e.sh * 100 + e.xp, title: `${sn}: choose ${e.n} friendly unique ${e.tr} units` }); return; }
    case 'lyonie': { const ids = U().filter(o => o.iid !== (host || src) && ((o.x.sh || 0) > 0 || (o.x.xp || 0) > 0)).map(o => o.iid); if (!ids.length) { log(`${sn}: no other unit has a token upgrade`); return; } P('lyonie', ids, { min: 0, max: 1, may: true, title: `${sn}: you may choose a unit with a token upgrade to give it another` }); return; }
    case 'consol': { const ids = U().filter(o => zCtl(o.iid) === A && !isLdrU(o.iid, o.x)).map(o => o.iid); if (!ids.length) { log(`${sn}: no friendly units`); return; } P('consol', ids, { min: 0, max: ids.length, title: `${sn}: choose any number of friendly units (their combined power is the most a free unit may cost; they're defeated after)` }); return; }
    case 'redir': { const u = host || src; const ids = U().filter(o => o.iid !== u && zCtl(o.iid) === A && hasTraitW(def(o.x), e.tr)).map(o => o.iid); if (!ids.length || !GAME.meta.patk) { log(`${sn}: no other friendly ${e.tr} unit`); return; } P('redir', ids, { min: 0, max: 1, may: true, title: `${sn}: you may choose a friendly ${e.tr} unit to take this unit's combat damage` }); return; }
    case 'psych': { const ids = zoneList(A, 'discard').filter(i => i !== src); if (!ids.length) { log(`${sn}: no other card in your discard pile`); return; } P('psych', ids, { min: 1, max: 1, n: e.n, title: `${sn}: choose another card in your discard pile` }); return; }
    case 'sense': { const opts = Array.from({ length: 11 }, (_, i) => String(i)); const lab = {}; for (const o of opts) lab[o] = o; if (isBot(A) && aiLevel()) return zAsk({ type: 'zask', op: 'sense', A, n: e.n, adv: e.adv, tr: e.tr }, null, sn, src); zAskOpts(A, src, sn, 'Choose a number', 'sense', opts, lab, { n: e.n, adv: e.adv, tr: e.tr }); return; }
    case 'revn': { const ids = zoneList(A, 'hand').filter(i => (def(inst(i)).as || []).includes(e.asp)); if (!ids.length) { log(`${sn}: no ${e.asp} card to reveal`); mp({ tw: { n: 0, ids: [] } }); return 'chain'; } P('revn', ids, { min: 0, max: Math.min(e.n, ids.length), title: `${sn}: reveal up to ${e.n} ${e.asp} cards from your hand` }); return; }
    case 'weakself': { const u = host || src; if (!u || !inPlayU(u)) return; const r2 = rest.replace(/^[\s.]*If you do,\s*/i, ''); fire([{ src, n: sn, lab: `${seatName(A)} decides`, body: `Give ${cname(u)} a Weakness token?`, fx: { k: 'ask2', type: 'weakself', A, card: u, rest: r2, yl: 'Give a Weakness token', nl: 'No' } }], A); return; }
    case 'ctlbase': { const u = e.u; if (!u) { log(`${sn}: no unit`); return; } const o = GAME.meta.tw?.ctl?.[u] || u.split('-')[0]; const b = baseOf(o); if (!b) return; damage(b, e.n, sn, { by: A, ability: true }); log(`${sn}: ${e.n} damage to ${seatName(o)}’s base`); return 'chain'; }
    case 'k2so': { const os = opps(A); if (!os.length) return; fire(os.map(o => ({ src, n: sn, lab: `${seatName(o)}`, body: `Choose for ${seatName(o)}: deal ${e.n} damage to their base, or they discard a card from their hand.`, fx: { k: 'ask2', type: 'k2so', A, o, n: e.n, yl: `${e.n} damage to their base`, nl: 'They discard a card' } })), A); return; }
    case 'hotshot': { const ids = U().filter(o => zCtl(o.iid) === A).map(o => o.iid); if (!ids.length) { log(`${sn}: no friendly unit`); return; } P('hotshot', ids, { min: 1, max: 1, n: e.n, title: `${sn}: choose a friendly unit (2 damage per “On Attack” ability, then it attacks)` }); return; }
    case 'hsatk': { const u = GAME.meta.hsu; mp({ hsu: null }); if (!u || !inPlayU(u) || zCtl(u) !== A) { log(`${sn}: the chosen unit can't attack`); return; } if (inst(u).ex) { log(`${sn}: ${cname(u)} is exhausted and can't attack`); return; } const o0 = CREF; CREF = u; let fx; try { fx = readFx('Attack with that unit.') || { k: 'attackwith', ref: true }; } finally { CREF = o0; } fire([{ src: u, n: sn, lab: 'attack', body: `Attack with ${cname(u)}.`, cref: u, fx: { ...fx, ref: true, refT: u, txt: `Attack with ${cname(u)}` } }], A); return; }
    case 'ntmto': zSeat(A, 'ntmto', { a: e.a, b: e.b, rest }, sn, src, `Discard ${e.a} cards from which opponent's deck?`); return;
    case 'choke': { const ids = U().filter(o => zCtl(o.iid) === A && !hasTraitW(def(o.x), 'Vehicle')).map(o => o.iid); if (!ids.length) { log(`${sn}: no friendly non-Vehicle unit`); return; } P('choke', ids, { min: 1, max: 1, n: e.n, title: `${sn}: choose a friendly non-Vehicle unit to damage` }); return; }
    case 'dooku': { const xr = GAME.meta.lastExpl; const pw = xr && xr.card === src ? xr.pows || [] : []; if (!pw.length) { log(`${sn}: no unit was exploited`); return; } const l = pw.filter(p => p > 0).map((p, i) => ({ src, n: sn, lab: `exploited unit ${i + 1}`, body: `You may deal ${p} damage to an enemy unit.` })); if (!l.length) { log(`${sn}: the exploited units had no power`); return; } fire(l, A); return; }
    case 'annih': { const u = e.u; if (!u || !inst(u)) { log(`${sn}: no unit`); return; } const nm = def(inst(u)).n, o = u.split('-')[0]; if (!GAME.seats[o]) return; const ids = [...zoneList(o, 'hand'), ...(GAME.seats[o].deck || [])].filter(i => i !== u && inst(i) && def(inst(i)).n === nm); for (const i of ids) moveTo(i, 'discard'); sp(o, { deck: shuffleA((GAME.seats[o].deck || []).filter(i => !ids.includes(i))) }); announce(`${sn}: ${seatName(o)} discards ${ids.length} card${ids.length === 1 ? '' : 's'} named ${nm} from their hand and deck, then shuffles`); return 'chain'; }
    case 'elzar': return divStart(A, { k: 'divdmg', n: e.n, upTo: true, tok: 'adv', w: 'friendly', other: true, rest: ' Then, an opponent searches twice that many cards from the top of their deck for an event, reveals it, and draws it.' }, sn, src);
    case 'oppsrch': { if (!e.n) { log(`${sn}: no tokens given, so nothing to search`); return; } zSeat(A, 'oppsrch', { n: e.n, rest }, sn, src, `Which opponent searches the top ${e.n} cards of their deck?`); return; }
    case 'eyeald': { const l = [...(GAME.meta.eyed || []), { A, n: e.n, sn, r: (GAME.meta.round || 0) + 1 }]; mp({ eyed: l }); log(`${sn}: at the start of the next action phase, each enemy unit's controller pays ${e.n} or exhausts it`); return 'chain'; }
    case 'exrres': { const ids = live().flatMap(o => zoneList(o, 'resource')); if (!ids.length) { log(`${sn}: no resources`); return 'chain'; } P('exrres', ids, { min: 1, max: 1, title: `${sn}: choose a resource to ready or exhaust` }); return; }
    case 'revself': { if (!src || inst(src)?.z !== 'hand') { log(`${sn}: this card is no longer in hand`); return; } const r2 = rest.replace(/^[\s.]*If you do,\s*/i, ''); fire([{ src, n: sn, lab: `${seatName(A)} decides`, body: `Reveal ${cname(src)} from your hand?`, fx: { k: 'ask2', type: 'revself', A, card: src, rest: r2, yl: 'Reveal it', nl: 'Keep it hidden' } }], A); return; }
    case 'revh': { const orm = rest.match(/^[\s.]*If you do or if there['’]s an? ([A-Z][\w-]+) card in your discard pile,\s*/i); const okc = i => { const d = def(inst(i)); return (e.t === 'card' || (d.t || '').toLowerCase() === e.t) && (!e.tr || hasTraitW(d, e.tr)); }; const hand = zoneList(A, 'hand').filter(okc);
      if (!hand.length) { if (orm && zoneList(A, 'discard').some(i => hasTraitW(def(inst(i)), orm[1]))) { log(`${sn}: there's a ${orm[1]} card in your discard pile`); later(() => chainNext(A, { ...e, rest: rest.replace(orm[0], '') }, null, sn, src)); return; } log(`${sn}: ${seatName(A)} has no ${e.tr ? e.tr + ' ' : ''}${e.t} to reveal`); return; }
      P('revh', hand, { min: 0, max: 1, title: `${sn}: you may reveal ${e.tr ? 'a ' + e.tr : 'a'} ${e.t} from your hand` }); return; }
    case 'evnoab': { const pat = {}; for (const o of live()) if (o !== A) pat[o] = { r: GAME.meta.round, n: sn }; mp({ evnoab: pat }); log(`${sn}: the next event each opponent plays this round loses all abilities`); return 'chain'; }
    case 'bash': { const ids = U().filter(o => zCtl(o.iid) === A && stats(o.iid).rem > 0 && U().some(q => q.iid !== o.iid && q.x.z === o.x.z)).map(o => o.iid); P('bash1', ids, { min: 1, max: 1, title: `${sn}: choose a friendly unit to deal damage equal to its remaining HP` }); return; }
    case 'albrekh': { const c = t || CREF; if (!c || !inst(c)) { log(`${sn}: no card was drawn, so no discount`); return 'chain'; } mp({ nxc: { [A]: { k: phaseKey(), n: e.n, nm: def(inst(c)).n, sn } } }); log(`${sn}: the next ${def(inst(c)).n} ${seatName(A)} plays this phase costs ${e.n} less`); return 'chain'; }
    case 'nextjedi': { mp({ nextrdy: { [A]: { k: phaseKey(), maxp: 999, tr: e.tr, sn } } }); log(`${sn}: the next ${e.tr} unit ${seatName(A)} plays this phase enters play ready`); return 'chain'; }
    case 'helmet': { if (!src || inst(src)?.z !== 'discard') { log(`${sn}: this upgrade isn't in your discard pile`); return; } const ids = U().filter(o => zName(o.iid) === e.nm.toLowerCase() || (def(o.x).n || '').toLowerCase() === e.nm.toLowerCase()).map(o => o.iid); const cost = costOf(A, def(inst(src)), src); if (!ids.length) { log(`${sn}: no unit named ${e.nm} in play`); return; } if (readyPay(A).length < cost) { log(`${sn}: needs ${cost} ready resources`); return; } P('helmet', ids, { min: 1, max: 1, n: cost, title: `${sn}: choose a unit named ${e.nm} to attach it to (pays ${cost})` }); return; }
    case 'kwor': { const opt = [e.a, e.b]; const lab = { [e.a]: e.a, [e.b]: e.b }; if (isBot(A) && aiLevel()) return zAsk({ type: 'zask', op: 'kwor', A, opts: opt, src, sn }, null, sn, src); zAskOpts(A, src, sn, `Give a friendly unit ${e.a} or ${e.b} for this phase`, 'kwor', opt, lab, {}); return; }
    case 'inherit': { const ids = zoneList(A, 'discard').filter(i => hasTraitW(def(inst(i)), e.tr) && !(e.another && i === src));
      if (!ids.length) { log(`${sn}: ${seatName(A)} has no ${e.another ? 'other ' : ''}${e.tr} card in their discard pile to inherit`); return; }
      P('inherit', ids, { min: 0, max: e.any ? ids.length : 1, may: true, x: { tr: e.tr, use: e.use, each: e.each, any: e.any }, title: `${sn}: you may inherit ${e.tr}${e.any ? ' any number of times' : ''} (purge ${e.any ? 'any number of' : 'a'} ${e.tr} card${e.any ? 's' : ''} from your discard pile)` }); return; }
    case 'purge': { const seats = e.w === 'your' ? [A] : e.w === "an opponent's" ? live().filter(o => o !== A) : Object.keys(GAME.seats); const ids = seats.flatMap(o => zoneList(o, 'discard')).filter(i => !e.tr || hasTraitW(def(inst(i)), e.tr));
      if (!ids.length) { log(`${sn}: no card in ${e.w === 'your' ? 'your' : 'any'} discard pile to purge`); return; }
      P('purge', ids, { min: 0, max: 1, may: true, title: `${sn}: you may purge a card from ${e.w === 'your' ? 'your' : 'a'} discard pile (removed from the game)` }); return; }
    case 'defthis': { if (!src || inst(src)?.z !== 'up') { log(`${sn}: this upgrade isn't in play`); return; } const u = CREF || t || inst(src).at; moveTo(src, inst(src).tok ? 'gone' : 'discard'); log(`${sn}: ${seatName(A)} defeats ${cname(src)}`); later(() => chainNext(A, e, u, sn, src)); return; }
    case 'payor': { const u = e.u === 'this unit' ? (host || src) : (CREF || t); if (!u || !inst(u)) return; const payer = e.who === 'you' ? A : zCtl(u); fire([{ src, n: sn, lab: `${seatName(payer)} decides`, body: `Pay ${e.n} or ${cname(u)} is exhausted.`, fx: { k: 'ask2', type: 'unless', A, o: payer, u, act: 'exh', alt: 'pay', pay: e.n, yl: `Pay ${e.n}`, nl: `Exhaust ${cname(u)}` } }], payer); return; }
    case 'leasthp': { const us = U().filter(o => o.iid !== src); if (!us.length) { log(`${sn}: no other units`); return; } const mn = Math.min(...us.map(o => stats(o.iid).rem)); const tied = us.filter(o => stats(o.iid).rem === mn).map(o => o.iid); if (tied.length === 1) { lhDo(A, tied[0], e, sn, src); return; } P('leasthp', tied, { min: 1, max: 1, n: e.n, title: `${sn}: these units are tied for the least remaining HP; choose one to take ${e.n} damage` }); return; }
    case 'reforge': { const h = (t && inPlayU(t) ? t : null) || e.u || CREF; if (!h || !inPlayU(h)) { log(`${sn}: that unit is no longer in play`); return; } const top = (GAME.seats[A].deck || []).slice(0, e.n); if (!top.length) { log(`${sn}: your deck is empty`); return; } const rr = readyPay(A).length; const el = top.filter(i => /Upgrade/.test(def(inst(i)).t || '') && !attachErr(i, h) && Math.max(0, costOf0(A, def(inst(i)), i, h) - e.d) <= rr);
      if (!el.length) { sp(A, { deck: [...GAME.seats[A].deck.filter(i => !top.includes(i)), ...shuffle([...top])] }); log(`${sn}: no upgrade in the top ${e.n} can attach to ${cname(h)} and be paid for; they go to the bottom`); return; } zPick(A, 'reforge', top, { sn, src, rest, elig: el, min: 0, max: 1, n: h, lim: e.d, title: `${sn}: choose an upgrade to play on ${cname(h)} for ${e.d} less (the rest go to the bottom)` }); return; }
    case 'defupat': { const ids = allUps().filter(o => o.x.at && inPlayU(o.x.at) && (!/friendly/.test(e.ups) || (o.x.ctrl || o.iid.split('-')[0]) === A) && (!/enemy/.test(e.ups) || (o.x.ctrl || o.iid.split('-')[0]) !== A) && (!/non-leader/.test(e.ups) || !isLdrU(o.iid, o.x)) && (!e.hs || (e.hs === 'friendly') === (zCtl(o.x.at) === A))).map(o => o.iid); if (!ids.length) { log(`${sn}: no ${e.ups ? e.ups + ' ' : ''}upgrade to defeat`); return; } P('defupat', ids, { min: 0, max: 1, title: `${sn}: choose ${e.ups ? 'a ' + e.ups : 'an'} upgrade to defeat` }); return; }
    case 'atkneg': { applyFx2(A, { k: 'atkmod', ap: -e.n, srcCtl: A }, null, sn, src); return 'chain'; }
    case 'tokan': { const e2 = readFx(`Create a ${e.tok} token.`); if (e2) applyFx2(A, { ...e2, srcCtl: A }, null, sn, src); return 'chain'; }
    case 'freeup': { if (!src || !inPlayU(src)) return; const ids = zoneList(A, 'hand').filter(i => /Upgrade/.test(def(inst(i)).t || '') && hasTraitW(def(inst(i)), e.tr) && !attachErr(i, src)); if (!ids.length) { log(`${sn}: no ${e.tr} upgrade in hand that can go on ${cname(src)}`); return; } P('freeup', ids, { min: 0, max: 1, title: `${sn}: you may play a ${e.tr} upgrade on ${cname(src)} for free` }); return; }
    case 'dblpow': { const pa = GAME.meta.patk; if (!pa || pa.a !== src) { log(`${sn}: no attack in progress`); return; } P('dblpow', [src], { min: 0, max: 1, title: `${sn}: double ${cname(src)}'s power for this attack? It won't ready in the next regroup phase` }); return; }
    case 'exhfor': { const ldrs = [...zoneList(A, 'leader').filter(i => !inst(i).ex), ...ctlUnits(A).filter(u => isLdrU(u.iid, u.x) && !u.x.ex).map(u => u.iid)]; let c = []; if (e.mode === 'ldr') c = ldrs; else c = [...ctlUnits(A).filter(u => u.iid !== src && !u.x.ex && hasTraitW(def(u.x), e.tr)).map(u => u.iid), ...ldrs.filter(i => def(inst(i)).n === e.nm), ...ctlUnits(A).filter(u => u.iid !== src && !u.x.ex && def(u.x).n === e.nm && !hasTraitW(def(u.x), e.tr)).map(u => u.iid)]; c = [...new Set(c)];
      if (!c.length) { log(`${sn}: nothing ready to exhaust`); return; } if (!GAME.meta.patk || GAME.meta.patk.a !== src) { log(`${sn}: no attack in progress`); return; } P('exhfor', c, { min: 0, max: 1, n: e.p, title: `${sn}: you may exhaust one of these for +${e.p}/+0 on this attack` }); return; }
    case 'mdis': { const ls = live().filter(o => ctlUnits(o).some(u => !isLdrU(u.iid, u.x))); if (!ls.length) { log(`${sn}: no player controls a non-leader unit`); return; } let o = e.seat || (ls.length === 1 ? ls[0] : (isBot(A) && aiLevel()) ? (ls.filter(x => x !== A).sort((a, b) => Math.min(...ctlUnits(b).filter(u => !isLdrU(u.iid, u.x)).map(u => unitVal(u.iid))) - Math.min(...ctlUnits(a).filter(u => !isLdrU(u.iid, u.x)).map(u => unitVal(u.iid))))[0] || ls[0]) : null);
      if (!o) { fire([{ src, n: sn, lab: 'Choose a player', body: 'Choose a player. They choose a non-leader unit they control.', fx: { k: 'pickseat', e: { ...e, srcCtl: A }, seats: ls, actor: A } }], A); return; }
      const ids = ctlUnits(o).filter(u => !isLdrU(u.iid, u.x)).map(u => u.iid); zPick(o, 'mdis1', ids, { sn, src, rest, min: 1, max: 1, n: A, title: `${sn}: ${seatName(o)}, choose a non-leader unit you control` }); return; }
    case 'jabba': { const fr = ctlUnits(A).filter(u => (u.x.d || 0) > 0).map(u => u.iid); if (!fr.length) { log(`${sn}: no damaged friendly unit`); return; } if (!U().some(o => zCtl(o.iid) !== A)) { log(`${sn}: no enemy unit`); return; } P('jab1', fr, { min: 1, max: 1, n: e.th, lim: e.n2, force: e.n, title: `${sn}: choose a damaged friendly unit to deal damage (${e.n2} if it has ${e.th}+ damage, else ${e.n})` }); return; }
    case 'sabeh': { const pa = GAME.meta.lastpa || GAME.meta.patk; const o = pa && pa.t ? zCtl(pa.t) : null; if (!o || o === A) { log(`${sn}: no defending player`); return; } const hand = zoneList(o, 'hand'); if (!hand.length) { log(`${sn}: ${seatName(o)} has no cards in hand`); return; } P('sabeh', hand, { min: 0, max: 1, n: o, title: `${sn}: ${seatName(o)}'s hand. You may discard a card from it (they then draw a card)` }); return; }
    case 'dipl': { const fr = ctlUnits(A).filter(u => !u.x.ex).map(u => u.iid); const en = U().filter(o => zCtl(o.iid) !== A && !o.x.ex).map(o => o.iid); if (!fr.length || !en.length) { log(`${sn}: needs a ready friendly unit and a ready enemy unit`); return; } P('dip1', fr, { min: 1, max: 1, n: e.n, title: `${sn}: choose a friendly unit to exhaust (it gets ${e.n} Advantage tokens)` }); return; }
    case 'forceatk': { const u = e.u || CREF || t; if (!u || !inPlayU(u)) return; const o = zCtl(u); mp({ forced: { sid: o, u, k: phaseKey(), n: sn } }); log(`${sn}: ${seatName(o)}'s next action this phase must be an attack with ${cname(u)} (on a unit if able)`); return 'chain'; }
    case 'defn': { const ids = U().filter(o => zCtl(o.iid) !== A).map(o => o.iid); if (!ids.length) { log(`${sn}: no enemy units`); return 'chain'; } const k = Math.min(e.n, ids.length); P('defn', ids, { min: k, max: k, n: k, title: `${sn}: choose ${k} enemy unit${k === 1 ? '' : 's'} to defeat` }); return; }
    case 'dock': { if (!src || !inPlayU(src)) { log(`${sn}: this card isn’t a unit, so nothing happens`); return; } const g = ctlUnits(A).find(u => u.iid !== src && def(u.x).n === e.to); if (!g) { log(`${sn}: you don’t control ${e.to}`); return; } for (const up of attachedTo(src)) { if (up.x.tok) moveTo(up.iid, 'gone'); else defeat(up.iid); } moveTo(src, 'up'); setCard(src, { at: g.iid, d: 0, ex: false, sh: 0, xp: 0 }); log(`${sn}: ${cname(src)} docks with ${cname(g.iid)} and is now an upgrade on it`); sweepSoon(); return 'chain'; }
    case 'breach': { const fr = ctlUnits(A).filter(u => U().some(o => zCtl(o.iid) !== A && o.x.z === u.x.z)).map(u => u.iid); if (!fr.length) { log(`${sn}: no friendly unit shares an arena with an enemy unit`); return; } P('breach1', fr, { min: 1, max: 1, title: `${sn}: choose a friendly unit to deal damage equal to its power` }); return; }
    case 'grak': { const n = ctlUnits(A).filter(u => u.iid !== src && hasTraitW(def(u.x), e.tr)).length; let k = 0; for (let j = 0; j < n; j++) { const tp = (GAME.seats[A].deck || [])[0]; if (!tp) break; moveTo(tp, 'resource'); setCard(tp, { ex: false }); k++; } log(`${sn}: ${n} other friendly ${e.tr} unit${n === 1 ? '' : 's'}, so ${seatName(A)} resources ${k} card${k === 1 ? '' : 's'} from the top of their deck, ready`); return 'chain'; }
    case 'drawbd': { const n = Object.keys(GAME.seats).filter(o => { const b = baseOf(o); const bx = b && (b.x || inst(b.iid || b)); return bx && (bx.d || 0) >= e.n; }).length; if (n) { draw(A, n); log(`${sn}: ${n} player${n === 1 ? '' : 's'} with ${e.n}+ damage on their base, so ${seatName(A)} draws ${n}`); } else log(`${sn}: no player has ${e.n} or more damage on their base`); return 'chain'; }
    case 'crimson': { return; } // handled by crimsonCheck when the attached unit readies
    case 'defref1': { const u = e.u || CREF || t; if (u && inPlayU(u) && !immune(u, 'defeat', A)) defeat(u); return 'chain'; }
    case 'nextexp': mp({ expl: { [A]: { k: phaseKey(), n: e.n, tr: e.tr } } }); log(`${sn}: the next ${e.tr} card ${seatName(A)} plays this phase gains Exploit ${e.n}`); return 'chain';
    case 'sabe': { const lp = GAME.meta.lastpa; const o = lp?.bo || GAME.meta.patk?.t?.split('-')[0]; if (!o || !GAME.seats[o]) { log(`${sn}: no defending player`); return; } const top = (GAME.seats[o].deck || []).slice(0, e.n); if (!top.length) { log(`${sn}: ${seatName(o)}’s deck is empty`); return; } return P('sabe', top, { min: Math.min(e.d, top.length), max: e.d, title: `${sn}: the top ${top.length} of ${seatName(o)}’s deck — discard ${e.d}, the other stays on top`, z: 'deck' }); }
    case 'usewp': { if (!src || !inPlayU(src)) return; const ab = timedAbilities(src, 'When Played').filter(a => !/\(from /.test(a.n)); if (!ab.length) { log(`${sn}: no printed “When Played” ability`); return; } fire(ab, A); return 'chain'; }
    case 'defupon': { const u = e.u || CREF || t; if (!u || !inst(u)) return; return P('defsel', upsOn(u).filter(o => !def(o.x).u && !isLdrU(o.iid, o.x)).map(o => o.iid), { min: 0, max: 1, title: `${sn}: you may defeat a non-unique upgrade on ${cname(u)}` }); }
    case 'eject': return P('eject', allCards().filter(o => o.x.z === 'up' && BY[o.x.c]?.t === 'Unit').map(o => o.iid), { min: 1, max: 1, title: `${sn}: detach a Pilot upgrade; it moves to the ground arena as an exhausted unit` });
    case 'healref1': { const u = e.u || CREF || t; if (u && inPlayU(u)) { const h = Math.min(e.n, inst(u).d || 0); setCard(u, { d: (inst(u).d || 0) - h }); log(`${sn}: heals ${h} from ${cname(u)}`); } return 'chain'; }
    case 'readyall': { const us = U().filter(o => zCtl(o.iid) === A); for (const o of us) setCard(o.iid, { ex: false }); log(`${sn}: readies each unit ${seatName(A)} controls`); return 'chain'; }
    case 'karab': return P('karab1', U().filter(o => zCtl(o.iid) === A).map(o => o.iid), { min: 1, max: 1, title: `${sn}: choose a friendly unit to deal damage (its damage + ${e.plus})`, n: e.plus });
    case 'oppready': { for (const o of opps(A)) { const fx = readFx('Ready a friendly unit.'); if (fx && fxTargets({ ...fx, srcCtl: o }, o, src).some(i => inst(i)?.ex)) fire([{ src, n: sn, lab: 'Ready', body: 'You may ready a unit.', fx: { ...fx, srcCtl: o } }], o); } return 'chain'; }
    case 'defup': return P('defsel', allUps().filter(o => !BY[o.x.c]?.t?.includes('Leader') && (!e.tr || hasTraitW(def(o.x), e.tr)) && (!e.side || (ctrlOf(o) === A) === (e.side === 'f')) && (!e.where || (e.where === 'base' ? inst(o.x.at)?.z === 'base' : inst(o.x.at)?.z === e.where))).map(o => o.iid), { min: e.may ? 0 : 1, max: 1, title: `${sn}: defeat ${e.tr ? 'a ' + e.tr : 'an'} upgrade${e.where ? (e.where === 'base' ? ' on a base' : ' attached to a ' + e.where + ' unit') : ''}` });
    case 'defupd': return P('defsel', U().filter(o => upsOn(o.iid).length && !zLdr(o.iid) && (!/enemy/.test(e.w) || zCtl(o.iid) !== A) && !immune(o.iid, 'defeat', A)).map(o => o.iid), { min: 1, max: 1, title: `${sn}: defeat an upgraded non-leader unit` });
    case 'oppxp': { zSeat(A, 'oppxp', { rest }, sn, src, 'Which opponent may give an Experience token to a unit?'); return; }
  }
}
function zApply(sid, e, t, sn, src) { const A = e.srcCtl || sid; const tw = () => (GAME.meta.tw?.ids || []).filter(i => inst(i)); const rest = e.rest || '';
  switch (e.k) {
    case 'give': if (!inPlayU(t)) return; zSeat(A, 'give', { u: t, rest }, sn, src, `Which opponent takes control of ${cname(t)}?`); return;
    case 'giveself': if (!inPlayU(src)) return; zSeat(A, 'give', { u: src, rest }, sn, src, `Which opponent takes control of ${cname(src)}?`); return;
    case 'gorn': zSeat(A, 'gorn', {}, sn, src, 'Take a Credit token from which opponent?'); return;
    case 'stealres': zSeat(A, 'stealres', {}, sn, src, 'Take control of a resource of which opponent?'); return;
    case 'exhres': { if (e.who === 'friendly') { const r = readyRes(A)[0]; if (r) { setCard(r, { ex: true }); log(`${sn}: exhausts a friendly resource`); } return 'chain'; } if (e.who === 'that') { const o = e.seat || defSeatOf() || (GAME.meta.lastpa?.t || '').split('-')[0]; if (o && GAME.seats[o]) zAsk({ type: 'zask', op: 'exhres', A, n: e.n, seat: o }, o, sn, src); return 'chain'; }
      if (e.who === 'any') { const ls = live(); if (isBot(A) && aiLevel()) return zAsk({ type: 'zask', op: 'exhres', A, n: e.n, seat: zAiSeat('exhres', A) }, null, sn, src); const lab = {}; for (const o of ls) lab[o] = seatName(o); zAskOpts(A, src, sn, 'Exhaust a resource of which player?', 'exhres', ls, lab, { n: e.n }); return; }
      zSeat(A, 'exhres', { n: e.n }, sn, src, `Exhaust ${e.n} resource${e.n === 1 ? '' : 's'} of which opponent?`); return; }
    case 'exur': if (isBot(A) && aiLevel()) return zAsk({ type: 'zask', op: 'exur', A }, null, sn, src); zAskOpts(A, src, sn, 'Exhaust an enemy unit or an enemy resource?', 'exur', ['unit', 'resource'], { unit: 'An enemy unit', resource: 'An enemy resource' }); return;
    case 'arq': { const pa = GAME.meta.lastpa, d = pa?.t; if (!d || !inst(d) || inst(d).z !== 'discard' || def(inst(d)).t !== 'Unit') { log(`${sn}: the defending unit wasn't defeated`); return; } moveTo(d, 'resource', { ex: true }); if (d.split('-')[0] !== A) setCard(d, { ctrl: A }); log(`${sn}: ${seatName(A)} resources ${cname(d)} under their control`); return 'chain'; }
    case 'ctlback': { const h = e.it || CREF; if (h && inPlayU(h)) { setCard(h, { ctrl: null }); log(`${sn}: ${cname(h)}’s owner takes control of it`); } return 'chain'; }
    case 'dsp': { const pa = GAME.meta.patk; const B = pa ? zCtl(pa.a) : null; if (!B || !src || inst(src)?.z !== 'up') return; const fx = { k: 'dsp2', up: src, w: 'friendly', srcCtl: B }; if (!fxTargets(fx, B, src).length) return; fire([{ src, n: sn, lab: 'Take the plans', body: `Attach ${cname(src)} to a unit you control.`, fx }], B); return; }
    case 'dsp2': if (!inPlayU(t) || inst(e.up)?.z !== 'up') return; moveUpgrade(e.up, t, { takeCtl: A }); log(`${sn}: ${seatName(A)} takes control of ${cname(e.up)} and attaches it to ${cname(t)}`); return;
    case 'evc': { if (!t || inst(t)?.z !== 'up') return; const fx = { k: 'evc2', up: t, w: '', srcCtl: A }; fire([{ src, n: sn, lab: 'Attach it', body: `Attach ${cname(t)} to a unit of your choice.`, fx }], A); return; }
    case 'evc2': if (!inPlayU(t) || inst(e.up)?.z !== 'up') return; moveUpgrade(e.up, t, { takeCtl: A }); log(`${sn}: ${seatName(A)} takes control of ${cname(e.up)} and attaches it to ${cname(t)}`); return;
    case 'prev': { if (!t || inst(t)?.z !== 'up') return; const c = def(inst(t)).c || 0; if (readyPay(A).length < c) { log(`${sn}: can't pay ${c}`); return; } payRes(A, c); if (src && inPlayU(src) && (!isPilotOn({ x: inst(t) }) || canPilot(src))) { moveUpgrade(t, src, { takeCtl: A }); log(`${sn}: pays ${c}, takes control of ${cname(t)} and attaches it`); } else { log(`${sn}: pays ${c}; ${cname(t)} can't attach, so it is defeated`); defeat(t); } return; }
    case 'capby': if (!inPlayU(t) || !inPlayU(e.captor)) return; captureUnit(t, e.captor); return;
    case 'capeach': { const us = ctlUnits(A).map(u => u.iid); for (const u of us) { const fx = { k: 'capby', captor: u, w: 'enemy non-leader', arena: inst(u).z, harm: true, srcCtl: A }; if (fxTargets(fx, A, src).length) fire([{ src, n: sn, lab: 'Capture', body: `${cname(u)} captures an enemy non-leader unit in its arena.`, fx }], A); } return; }
    case 'finalizer': { const us = ctlUnits(A).map(u => u.iid); if (!us.length) return; zPick(A, 'finalizer', us, { min: 0, max: us.length, may: true, sn, src, title: `${sn}: choose any number of friendly units; each captures an enemy non-leader unit in its arena`, rest }); return; }
    case 'rwr': { if (!inPlayU(t)) return; const ids = zAtkMe(A); if (!ids.length) { log(`${sn}: no enemy unit attacked your base this phase`); return; } for (const i of ids) captureUnit(i, t); return; }
    case 'ephcap': { if (!inPlayU(t)) return; const fx = { k: 'ephcap2', victim: t, w: 'friendly', arena: inst(t).z, srcCtl: A }; if (!fxTargets(fx, A, src).length) { log(`${sn}: no friendly unit in that arena`); return; } fire([{ src, n: sn, lab: 'Captor', body: `Choose a friendly unit in the same arena to capture ${cname(t)}.`, fx }], A); return; }
    case 'ephcap2': if (!inPlayU(t) || !inPlayU(e.victim)) return; captureUnit(e.victim, t); return;
    case 'djcap': { if (!inPlayU(t)) return; const ids = zoneList(A, 'hand').filter(i => def(inst(i)).t === 'Unit' && Math.max(0, costOf(A, def(inst(i)), i) - 1) <= readyPay(A).length); if (!ids.length) { log(`${sn}: no unit in hand you can afford`); return; }
      const go = i => { const c = Math.max(0, costOf(A, def(inst(i)), i) - 1); payRes(A, c); const d = def(inst(i)); moveTo(i, (d.ar || ['Ground'])[0].toLowerCase(), { ex: true }); log(`${sn}: ${seatName(A)} plays ${cname(i)} paying ${c}; ${cname(t)} captures it`); captureUnit(i, t); later(() => { fire(timedAbilities(i, 'When Played').map(a => a), A); playWatch(A, 'unit', i); }); };
      if (isBot(A) && aiLevel()) { const i = [...ids].sort((a, b) => (def(inst(b)).c || 0) - (def(inst(a)).c || 0))[0]; return go(i); }
      openPick({ kind: 'zpick', op: 'djcap2', s: A, own: A, ids, elig: ids, min: 1, max: 1, captor: t, e: { rest: '', srcCtl: A }, srcName: sn, src, title: `${sn}: play a unit from your hand (it costs 1 less); ${cname(t)} captures it` }); return; }
    case 'dryden': { const ids = allCards().filter(o => o.x.z === 'captured' && o.x.at && inPlayU(o.x.at) && zCtl(o.x.at) === A).map(o => o.iid); if (!ids.length) { log(`${sn}: you guard no captured cards`); return; } zPick(A, 'dryden', ids, { min: 0, max: 1, may: true, sn, src, title: `${sn}: choose a captured card you guard; you may play it for free under your control`, rest }); return; }
    case 'altdeal': { const ids = allCards().filter(o => o.x.z === 'captured' && o.x.at && inPlayU(o.x.at) && zCtl(o.x.at) === A).map(o => o.iid); if (!ids.length) { log(`${sn}: you guard no captured cards`); return; } zPick(A, 'altdeal', ids, { min: 1, max: 1, sn, src, title: `${sn}: discard a captured card guarded by a friendly unit`, rest }); return; }
    case 'dbr': { if (!inPlayU(t)) return; const n = capturedBy(t).length ? 6 : 3; damage(t, n, sn, { by: A, ability: true }); log(`${sn}: ${n} damage to ${cname(t)}${n === 6 ? ' (it guards captured cards)' : ''}`); later(() => { if (inPlayU(t) && hpDead(t)) defeat(t); }); return 'chain'; }
    case 'dxcred': { const [u1, u2] = e.pair || []; if (!inst(u1) || !inst(u2)) return; const c1 = def(inst(u1)).c || 0, c2 = def(inst(u2)).c || 0; if (c1 === c2) { log(`${sn}: the costs are the same, so no Credits`); return; } const lo = c1 < c2 ? u1 : u2; const who = zCtl(lo); const n = Math.abs(c1 - c2); sp(who, { credits: (GAME.seats[who].credits || 0) + n }); log(`${sn}: ${seatName(who)} took the lower-cost unit and creates ${n} Credit token${n === 1 ? '' : 's'}`); return; }
    case 'qgplay': { const lim = e.lim ?? 0; const ids = zoneList(A, 'hand').filter(i => def(inst(i)).t === 'Unit' && !(def(inst(i)).as || []).includes('Villainy') && (def(inst(i)).c || 0) < lim); if (!ids.length) { log(`${sn}: no non-Villainy unit in hand that costs less than ${lim}`); return; } zPick(A, 'qgplay', ids, { min: 1, max: 1, sn, src, title: `${sn}: play a non-Villainy unit that costs less than ${lim} from your hand for free`, rest }); return; }
    case 'retplay': { const i = e.it; if (!i || inst(i)?.z !== 'hand' || i.split('-')[0] !== A) { log(`${sn}: it wasn't returned to your hand`); return; } if (isBot(A) && aiLevel()) { playForeign(A, i, sn, 0); return; } fire([{ src, n: sn, lab: 'Play it?', body: `Play ${cname(i)} for free?`, fx: { k: 'ask2', type: 'retplay', A, card: i, yl: 'Play it for free', nl: 'Keep it in hand' } }], A); return; }
    case 'upret': { if (!src || inst(src)?.z !== 'up') return; const h = inst(src).at; if (!inPlayU(h)) return; if (isBot(A) && aiLevel()) { if (stats(h).rem <= 2) { moveTo(src, 'hand'); log(`${sn}: returns ${cname(src)} to hand`); } return; } fire([{ src, n: sn, lab: 'Return it?', body: `Return ${cname(src)} to your hand?`, fx: { k: 'ask2', type: 'retcard', A, card: src, yl: 'Return to hand', nl: 'Keep it attached' } }], A); return; }
    case 'htret': { const u = e.it || t; if (!inPlayU(u) || zLdr(u) || stats(u).p !== 0) return; if (isBot(A) && aiLevel()) { if (zCtl(u) !== A) { moveTo(u, inst(u).tok ? 'gone' : 'hand'); log(`${sn}: returns ${cname(u)} to its owner’s hand`); } return; } fire([{ src, n: sn, lab: 'Return it?', body: `Return ${cname(u)} to its owner's hand?`, fx: { k: 'ask2', type: 'retcard', A, card: u, yl: 'Return it', nl: 'No' } }], A); return; }
    case 'bounceself': { if (!src || !inPlayU(src)) return; log(`${sn}: returns ${cname(src)} to its owner’s hand`); moveTo(src, 'hand'); return 'chain'; }
    case 'resthis': { const c = e.it || src; if (!c || !inst(c) || inst(c).z === 'resource') return; moveTo(c, 'resource', { ex: !e.ready }); if (c.split('-')[0] !== A) setCard(c, { ctrl: A }); log(`${sn}: ${seatName(A)} resources ${cname(c)}${e.ready ? ' ready' : ''}`); return 'chain'; }
    case 'issue': { const top = (GAME.seats[A].deck || [])[0]; if (top) { const d = def(inst(top)); announce(`${sn}: reveals ${cname(top)}`, [top]); if (d.t === 'Unit') { moveTo(top, 'hand'); log(`${sn}: it's a unit, so ${seatName(A)} draws it`); } } const fx = { k: 'exp', n: 1, w: 'friendly', srcCtl: A }; if (fxTargets(fx, A, src).length) fire([{ src, n: sn, lab: 'then', body: 'Give an Experience token to a friendly unit.' }], A); if (src && inst(src)?.z === 'discard') { moveTo(src, 'resource', { ex: true }); log(`${sn}: resourced`); } return; }
    case 'retit': { const i = e.it || (GAME.meta.lastmill || [])[0]; if (!i || !inst(i) || !['discard', 'deck'].includes(inst(i).z)) return; moveTo(i, 'hand'); log(`${sn}: ${seatName(A)} returns ${cname(i)} to their hand`); return 'chain'; }
    case 'legion': { const pk = phaseKey(), l = GAME.meta.dph?.k === pk ? GAME.meta.dph.l || [] : []; const ids = [...new Set(l.filter(x => x.o === A).map(x => x.iid))].filter(i => inst(i)?.z === 'discard'); for (const i of ids) moveTo(i, 'hand'); log(`${sn}: ${seatName(A)} returns ${ids.length ? cardList(ids) : 'nothing'} to their hand`); return 'chain'; }
    case 'marauder': { const ids = zoneList(A, 'discard').filter(i => i !== src); if (!ids.length) return; zPick(A, 'marauder', ids, { min: 1, max: 1, sn, src, title: `${sn}: choose a card in your discard pile; resource it if it shares a name with a unit you control`, rest }); return; }
    case 'endless': { const ids = zoneList(A, 'resource'); if (!ids.length) return; zPick(A, 'endless', ids, { min: 0, max: ids.length, may: true, sn, src, title: `${sn}: reveal any number of your resources; each unit revealed is played for free`, rest }); return; }
    case 'scanoff': { const ids = opps(A).flatMap(o => zoneList(o, 'resource')); if (!ids.length) return; const n = Math.min(3, ids.length); zPick(A, 'scanoff', ids, { min: n, max: n, sn, src, title: `${sn}: reveal ${n} enemy resources (they are face down)`, rest }); return; }
    case 'aphra3': { const ids = zoneList(A, 'discard'); if (new Set(ids.map(zName)).size < 3) { log(`${sn}: fewer than 3 different names in your discard pile`); return; } zPick(A, 'aphra3', ids, { min: 0, max: 3, may: true, sn, src, title: `${sn}: choose 3 cards with different names; 1 returns to your hand at random`, rest }); return; }
    case 'twpick': { let ids = tw().filter(i => inst(i).z === 'discard'); if (e.tr) ids = ids.filter(i => hasTraitW(def(inst(i)), e.tr)); if (e.asp) ids = ids.filter(i => (def(inst(i)).as || []).includes(e.asp)); if (!ids.length) { log(`${sn}: nothing discarded this way qualifies`); return 'chain'; } zPick(A, e.top ? 'tw2top' : 'tw2hand', ids, { min: 0, max: 1, may: true, sn, src, title: `${sn}: you may return ${e.tr ? 'an ' + e.tr + ' ' : e.asp ? 'a ' + e.asp + ' ' : 'a '}card discarded this way ${e.top ? 'to the top of your deck' : 'to your hand'}`, rest }); return; }
    case 'trask': { const ids = zoneList(A, 'discard').filter(i => def(inst(i)).t === 'Unit' && (def(inst(i)).c || 0) <= 7); if (!ids.length) { log(`${sn}: no unit costing 7 or less in your discard pile`); return; } zPick(A, 'trask', ids, { min: 1, max: 1, sn, src, title: `${sn}: choose a unit in your discard pile that costs 7 or less`, rest }); return; }
    case 'twodd': { const ids = tw().filter(i => inst(i).z === 'discard' && (def(inst(i)).c || 0) % 2 === 1); for (const i of ids) moveTo(i, 'hand'); log(`${sn}: ${seatName(A)} returns ${ids.length ? cardList(ids) : 'nothing'} to their hand`); return 'chain'; }
    case 'twtrait': { const n = tw().filter(i => hasTraitW(def(inst(i)), e.tr)).length; const ex = zoneList(A, 'resource').filter(r => inst(r).ex).slice(0, n); for (const r of ex) setCard(r, { ex: false }); log(`${sn}: ${n} ${e.tr} card${n === 1 ? '' : 's'}, readies ${ex.length} resource${ex.length === 1 ? '' : 's'}`); return 'chain'; }
    case 'hanodd': { const n = allCards().filter(o => ((inPlayU(o.iid) && zCtl(o.iid) === A) || (o.x.z === 'up' && hostCtl(o.iid) === A)) && (def(o.x).c || 0) % 2 === 1).length; const ex = zoneList(A, 'resource').filter(r => inst(r).ex).slice(0, n); for (const r of ex) setCard(r, { ex: false }); log(`${sn}: ${n} odd-cost card${n === 1 ? '' : 's'}, readies ${ex.length} resource${ex.length === 1 ? '' : 's'}`); return 'chain'; }
    case 'readyper': { const n = ctlUnits(A).length; const ex = zoneList(A, 'resource').filter(r => inst(r).ex).slice(0, n); for (const r of ex) setCard(r, { ex: false }); log(`${sn}: readies ${ex.length} resource${ex.length === 1 ? '' : 's'}`); return 'chain'; }
    case 'tokper': { const n = Math.floor(zoneList(A, 'resource').length / e.per); if (n) createToken(A, e.kind, n); else log(`${sn}: fewer than ${e.per} resources`); return 'chain'; }
    case 'clonewars': { const max = readyPay(A).length; if (isBot(A) && aiLevel()) return zAsk({ type: 'zask', op: 'clonewars', A }, null, sn, src); const o = []; for (let i = 0; i <= max; i++) o.push(i); zAskOpts(A, src, sn, 'Pay any number of resources. You create that many Clone Troopers; each opponent creates that many Battle Droids.', 'clonewars', o); return; }
    case 'payxp': { const u = e.self ? src : t; const max = Math.min(e.max ?? 99, readyPay(A).length); if (!inPlayU(u)) return; if (isBot(A) && aiLevel()) return zAsk({ type: 'zask', op: 'payxp', A, u, max }, null, sn, src); const o = []; for (let i = 0; i <= max; i++) o.push(i); zAskOpts(A, src, sn, `Pay up to ${max}. ${cname(u)} gets an Experience token for each resource paid.`, 'payxp', o, null, { u, max }); return; }
    case 'emerg': return zApply(sid, { ...e, k: 'payxp', self: false }, t, sn, src);
    case 'flight': { const u = e.it || t; if (!inPlayU(u)) return; const max = readyPay(A).length; if (isBot(A) && aiLevel()) return zAsk({ type: 'zask', op: 'flight', A, u }, null, sn, src); const o = []; for (let i = 0; i <= max; i++) o.push(i); zAskOpts(A, src, sn, `Pay any number of resources: 2 damage to ${cname(u)} for each.`, 'flight', o, null, { u }); return; }
    case 'credtw': { const n = GAME.meta.tw?.n || 0; if (n) { sp(A, { credits: (GAME.seats[A].credits || 0) + n }); log(`${sn}: ${seatName(A)} creates ${n} Credit token${n === 1 ? '' : 's'}`); } return 'chain'; }
    case 'resret': { const ids = zoneList(A, 'resource'); if (!ids.length) return 'chain'; const n = Math.min(e.n, ids.length); openPick({ kind: 'zpick', op: 'resret', s: A, own: A, ids, elig: ids, min: e.upTo ? 0 : n, max: n, may: !!e.upTo, then: e.then || null, e: { rest, srcCtl: A }, srcName: sn, src, title: `${sn}: return ${e.upTo ? 'up to ' : ''}${n} friendly resource${n === 1 ? '' : 's'} to your hand` }); return; }
    case 'sweep': { const ids = allCards().filter(o => inPlayU(o.iid) && !zLdr(o.iid) && (def(o.x).c || 0) <= 3).map(o => o.iid); if (!ids.length) return; zPick(A, 'sweep', ids, { min: 0, max: 2, may: true, sn, src, title: `${sn}: return up to 2 non-leader units in the same arena, combined cost 3 or less`, rest }); return; }
    case 'retups': { const u = e.it || t; if (!u || !inst(u)) return; const ups = attachedTo(u).filter(o => e.lim == null || (def(o.x).c || 0) <= e.lim); for (const o of ups) moveTo(o.iid, o.x.tok ? 'gone' : 'hand'); log(`${sn}: returns ${ups.length ? ups.map(o => cname(o.iid)).join(', ') : 'no upgrades'} to their owners’ hands`); return 'chain'; }
    case 'retselfups': { if (!src || !inPlayU(src)) return; for (const o of attachedTo(src)) moveTo(o.iid, o.x.tok ? 'gone' : 'hand'); log(`${sn}: returns ${cname(src)} and its upgrades to their owners’ hands`); moveTo(src, 'hand'); return; }
    case 'razor': case 'commandeer': case 'tuckdraw': break;
    case 'rnddisc': { const o = (tw()[0] || '').split('-')[0] || e.seat; if (!o || !GAME.seats[o]) return; const h = zoneList(o, 'hand'); if (!h.length) { log(`${sn}: ${seatName(o)} has no cards in hand`); return; } const i = h[Math.floor(Math.random() * h.length)]; moveTo(i, 'discard'); log(`${sn}: ${seatName(o)} discards ${cname(i)} at random`); return 'chain'; }
    case 'handbot': { const ids = zoneList(A, 'hand'); const n = Math.min(e.n, ids.length); if (!n) return 'chain'; zPick(A, 'handbot', ids, { min: n, max: n, sn, src, title: `${sn}: put ${n} card${n === 1 ? '' : 's'} from your hand on the bottom of your deck`, rest }); return; }
    case 'wartime': { const pk = phaseKey(), l = GAME.meta.dph?.k === pk ? GAME.meta.dph.l || [] : []; const n = new Set(l.map(x => x.iid)).size; const ids = (GAME.seats[A].deck || []).slice(0, n); if (!ids.length) { log(`${sn}: no units were defeated this phase`); return; } zPick(A, 'wartime', ids, { min: 1, max: 1, sn, src, title: `${sn}: draw 1 of the top ${ids.length}; the rest go on the bottom in a random order`, rest }); return; }
    case 'sundari': { const n = ctlUnits(A).filter(u => zLdr(u.iid)).length; const h = zoneList(A, 'hand'); if (!n || !h.length) { log(`${sn}: no friendly leader units or no cards in hand`); return; } zPick(A, 'sundari', h, { min: 0, max: Math.min(n, h.length), may: true, sn, src, title: `${sn}: resource up to ${n} card${n === 1 ? '' : 's'} from your hand ready (that many resources are defeated at the regroup phase)`, rest }); return; }
    case 'weequay': { const u = src; if (!inPlayU(u)) return; const ok = PAY_LAST && PAY_LAST.iid === u ? PAY_LAST.n === 0 : false; if (ok) { setCard(u, { xp: (inst(u).xp || 0) + 1 }); log(`${sn}: no resources were paid, so it gets an Experience token`); } return; }
    case 'landocap': { if (!e.pair) return; const [en, fr] = e.pair; if (!inPlayU(en) || !inPlayU(fr)) return; const b = baseOf(A); if (b) { const was = inst(b).d || 0; setCard(b, { d: Math.max(0, was - 6) }); log(`${sn}: heals ${Math.min(6, was)} from ${seatName(A)}’s base`); } captureUnit(fr, en); return; }
  }
  if (e.k === 'razor' || e.k === 'commandeer' || e.k === 'tuckdraw') { if (!inPlayU(t)) return; const own = t.split('-')[0];
    if (e.k === 'razor') { log(`${sn}: returns ${cname(t)} to its owner’s hand`); moveTo(t, inst(t).tok ? 'gone' : 'hand'); return 'chain'; }
    if (e.k === 'tuckdraw') { log(`${sn}: puts ${cname(t)} on the bottom of its owner’s deck; ${seatName(own)} draws 2`); moveTo(t, inst(t).tok ? 'gone' : 'deck', { bottom: true }); draw(own, 2); return 'chain'; }
    setCard(t, { ctrl: own === A ? null : A, ex: false }); log(`${sn}: ${seatName(A)} takes control of ${cname(t)} and readies it`); mp({ delay: { ['d' + rid(5)]: { sid: A, iid: t, k: inst(t).k, act: 'rethand', n: sn, body: '' } } }); return; }
}
function zAtkMe(A) { const P = phT(); const out = []; for (const [s2, l] of Object.entries(P.at || {})) if (s2 !== A) for (const x of l || []) if (x.bo === A && inPlayU(x.iid) && !zLdr(x.iid) && zCtl(x.iid) !== A) out.push(x.iid); return [...new Set(out)]; }
// ---- one-off wordings (Scotty's "Other one-off wordings" group, 24 Dec 2026) ----

// ---------- per-card fix list (Force Table review, 2026-12-25) ----------
let TOKMIX_LAST = null;
const CARD_FIX = [
  { id: '1705806419', n: 'Force Throw', from: 'you may deal damage to a unit equal to the cost of the discarded card.', to: 'card fix: forcethrow.' },
  { id: '7072861308', n: 'Profundity', from: 'Then, if they have more cards in their hand than you, they discard a card from their hand.', to: 'Then, card fix: profundity.' },
  { id: '8641698344', n: 'The Ghost, Home of the Spectres', from: 'If you control a{vigilance}or{aggression}unit, you may give an Experience token and a Shield token to each of up to 2 units instead.', to: 'If you control a{vigilance}or{aggression}unit, card fix: ghost2.' },
  { id: '8624812581', n: 'Dathomiri Magicks', from: 'Play up to 3 non-Vehicle units that each cost 2 or less from your discard pile for free.', to: 'Card fix: dathomiri.' },
  { id: '26166404', n: 'Chancellor Palpatine', from: 'heal 2 damage from your base, then flip this leader.', to: 'heal 2 damage from your base. card fix: flipldr.' },
  { id: '26166404', b: 1, n: 'Darth Sidious', from: 'deal 2 damage to each enemy base, then flip this leader.', to: 'deal 2 damage to each enemy base. card fix: flipldr.' },
  { id: '1558034495', n: 'Tireless Magnaguard', from: 'for this phase you may play this unit from your discard pile for free and give 2 Weakness tokens to it.', to: 'card fix: tireless.' },
];
function evBody(tx) { return String(tx || '').split('\n').filter(l => !/^(?:(?:If|While) [^,]+, )?this (?:unit|event|upgrade|card) costs\s*\{cost_\d+\}\s*less to play\b[^.]*\.?$/i.test(l.trim())).join('\n'); }
// the prompt shows the printed sentence, not our internal marker
function fixWords(b) { b = String(b || ''); if (!/card fix: /i.test(b)) return b; for (const f of CARD_FIX) if (b.includes(f.to)) b = b.replace(f.to, f.from); return b; }
function applyCardFixes() { for (const f of CARD_FIX) { const c = f.b ? BY[f.id]?.b : BY[f.id]; if (!c) continue; const t = String(c.tx || ''); if (!t.includes(f.from)) { console.warn('card fix no longer matches', f.n); continue; } if (c.txd == null) c.txd = t; c.tx = t.replace(f.from, f.to); } }
const CFIX = {
  // Chancellor Palpatine <-> Darth Sidious: the other side has its own name, traits, action and aspect icons
  flipldr: (A, src, sn) => { const x = src && inst(src); if (!x || x.z !== 'leader') return; setCard(src, { flp: x.flp ? null : true }); announce(`${sn}: ${seatName(A)} flips this leader. It is now ${def(inst(src)).n} (${def(inst(src)).as.join(' + ')})`, [src]); },
  // Force Throw: "you may deal damage to a unit equal to the cost of the discarded card"
  forcethrow: (A, src, sn) => { const i = GAME.meta.lastdc; const n = i && inst(i) ? def(inst(i)).c || 0 : 0; if (!n) { log(`${sn}: the discarded card costs 0, so no damage`); return; } fire([{ src, n: sn, lab: 'then', body: `You may deal ${n} damage to a unit.` }], A); },
  // Profundity: "if they have more cards in their hand than you, they discard a card from their hand"
  profundity: (A, src, sn) => { const p = (GAME.meta.lastpl || [])[0]; if (!p || !GAME.seats[p]) { log(`${sn}: no chosen player`); return; } const h = o => zoneList(o, 'hand').length; if (h(p) > h(A)) { log(`${sn}: ${seatName(p)} has more cards in hand than ${seatName(A)}, so they discard another`); applyPlClauses(A, p, [{ v: 'discard', n: 1 }], sn, src); } else log(`${sn}: ${seatName(p)} doesn't have more cards in hand, so nothing more happens`); },
  // The Ghost: "you may give an Experience token and a Shield token to each of up to 2 units instead" = the first unit plus another one
  ghost2: (A, src, sn) => { const b = 'You may give an Experience token and a Shield token to another unit.'; const fx = { ...readFx('You may give an Experience token and a Shield token to a unit.'), txt: b, excl: [TOKMIX_LAST, CREF].filter(i => i && inst(i)) }; fire([{ src, n: sn, lab: 'second unit', body: b, fx }], A); },
  // Dathomiri Magicks: up to 3 non-Vehicle units that each cost 2 or less, from the discard pile, for free (one at a time)
  dathomiri: (A, src, sn) => { const ok = i => { const d = def(inst(i)); return d.t === 'Unit' && !hasTraitW(d, 'Vehicle') && (d.c || 0) <= 2; }; const l = zoneList(A, 'discard').filter(ok); if (!l.length) { log(`${sn}: no non-Vehicle unit costing 2 or less in the discard pile`); return; } const n = Math.min(3, l.length); for (let k = 0; k < n; k++) fire([{ src, n: sn, lab: `unit ${k + 1} of up to ${n}`, body: 'You may play a non-Vehicle unit that costs 2 or less from your discard pile for free.', fx: { k: 'dplay', t: 'unit', n: 99, may: true, maxc: 2, nveh: true, rest: '' } }], A); },
  // Tireless Magnaguard: play it from the discard pile for free this phase, with 2 Weakness tokens
  tireless: (A, src, sn) => { if (!src || inst(src)?.z !== 'discard') { log(`${sn}: not in the discard pile`); return; } mp({ lplay: { ['l' + rid(5)]: { type: 'dp', A, card: src, free: true, disc: 0, k: phaseKey(), sn, src, wk: 2 } } }); log(`${sn}: for this phase ${seatName(A)} may play it from the discard pile for free (click it there); it gets 2 Weakness tokens`); },
};
const OK1 = ['cfix', 'dblpow2', 'crefdraw', 'credcost', 'defafter', 'defbuff', 'trthook', 'thts', 'inherit', 'purge', 'evnoab', 'bash', 'albrekh', 'nextjedi', 'rey', 'helmet', 'healamong', 'kwor', 'healor', 'morgan', 'playdisc', 'sabacc', 'loseab', 'always2', 'lyonie', 'consol', 'redir', 'psych', 'sense', 'revn', 'weakself', 'ctlbase', 'k2so', 'hotshot', 'hsatk', 'ntmto', 'choke', 'dooku', 'annih', 'elzar', 'oppsrch', 'eyeald', 'exrres', 'revself', 'dtok', 'revh', 'defthis', 'payor', 'leasthp', 'reforge', 'defupat', 'atkneg', 'tokan', 'freeup', 'dblpow', 'exhfor', 'mdis', 'jabba', 'sabeh', 'dipl', 'forceatk', 'defn', 'dock', 'breach', 'grak', 'drawbd', 'crimson', 'defref1', 'nextexp', 'sabe', 'usewp', 'defupon', 'eject', 'healref1', 'readyall', 'karab', 'oppready', 'defup', 'defupd', 'ctok', 'cdraw', 'gravc', 'samenm', 'catch', 'cbounty', 'rgdel', 'losegame', 'armsd', 'atkm', 'tokasg', 'advupto', 'tarkdef', 'lukeh', 'rancor', 'wdpick', 'wdagain', 'wpspec', 'srchany', 'srchbty', 'eyesion', 'ggiant', 'rogerr', 'defupto', 'nute', 'dcred', 'cbase', 'r5d4', 'xpoff', 'traya', 'ottt', 'leiaex', 'mtrick', 'pshot', 'mando2', 'halfeach', 'collat', 'garsax', 'oppxp', 'fateful', 'nordself', 'defself'];
function readOne(body) { let b = String(body || '').replace(/[“”]/g, '"').replace(/\u00a0/g, ' ').replace(/[’]/g, "'").replace(/\s*\((?:Shield and Weakness tokens are token upgrades|reveal[^)]*|including this one|unless it has Sentinel|one at a time, paying their costs|Then, shuffle your deck|Shuffle your deck|divided as you choose|belonging to any player)\.?\)/gi, '').replace(/\s+\./g, '.').replace(/(\w)\{/g, '$1 {').replace(/\}(?=\w)/g, '} ').replace(/[ \t]{2,}/g, ' ').replace(/\s*\n\s*/g, ' ').replace(/non[–—]leader/gi, 'non-leader').replace(/–/g, '-'); let m;
  const E = (o, m) => ({ ...o, txt: m[0].trim(), pre: '', rest: b.slice(m.index + m[0].length) }); const R = re => (m = b.match(re)); const RW = (re, f) => { if (!R(re)) return null; const t2 = f(m) + b.slice(m.index + m[0].length); const e = readFx(t2); return e; };
  const may = /^\s*you may /i.test(b);
  let e;
  if ((e = RW(/^\s*(?:you may )?heal (\d+) damage from an? friendly unit and (\d+) damage from another friendly unit\.?/i, m => `Heal ${m[1]} damage from a friendly unit. Heal ${m[2]} damage from another friendly unit.`))) return e;
  if ((e = RW(/^\s*give a Shield token to a friendly unit and to an enemy unit\.?/i, () => 'Give a Shield token to a friendly unit. Give a Shield token to an enemy unit.'))) return e;
  if ((e = RW(/^\s*heal (\d+) damage from a friendly base and (\d+) damage from a friendly unit\.?/i, m => `Heal ${m[1]} damage from your base. Heal ${m[2]} damage from a friendly unit.`))) return e;
  if ((e = RW(/^\s*deal (\d+) damage to each enemy unit and each enemy base\.?/i, m => `Deal ${m[1]} damage to each enemy unit. Deal ${m[1]} damage to each enemy base.`))) return e;
  if ((e = RW(/^\s*give an Experience token to this unit and another friendly unit\.?/i, () => 'Give an Experience token to this unit. Give an Experience token to another friendly unit.'))) return e;
  if ((e = RW(/^\s*(?:you may )?give another unit a Shield token\.?/i, () => `${may ? 'You may give' : 'Give'} a Shield token to another unit.`))) return e;
  if ((e = RW(/^\s*exhaust that enemy unit\.?/i, () => 'Exhaust that unit.'))) return e;
  if ((e = RW(/^\s*discard a card\.?$/i, () => 'Discard a card from your hand.'))) return e;
  if ((e = RW(/^\s*draw (\d+|a) cards?, then discard (a|\d+) cards? from your hand\.?/i, m => `Draw ${m[1]} card${m[1] === 'a' ? '' : 's'}. Then, discard ${m[2]} card${m[2] === 'a' ? '' : 's'} from your hand.`))) return e;
  if ((e = RW(/^\s*heal damage from a base equal to that unit's cost\.?/i, () => `Heal ${CREF && inst(CREF) ? def(inst(CREF)).c || 0 : 0} damage from a base.`))) return e;
  if ((e = RW(/^\s*ready (?:him|her)\.?/i, () => 'Ready this unit.'))) return e;
  if ((e = RW(/^\s*play an? ([A-Z][a-z]+ )?unit that costs up to (\d+) more than the defeated unit from your hand for free\.?/i, m => `Play a ${m[1] || ''}unit that costs ${(CREF && inst(CREF) ? def(inst(CREF)).c || 0 : 0) + +m[2]} or less from your hand for free.`))) return e;
  if ((e = RW(/^\s*(?:you may )?have attached unit deal (\d+) damage to an? ((?:ground |space |enemy )*)unit\.?/i, m => `${may ? 'You may deal' : 'Deal'} ${m[1]} damage to a ${m[2]}unit.`))) return e;
  if (R(/^\s*its controller creates an? ([\w-]+(?: [\w-]+)?) tokens?\.?/i)) return E({ k: 'ctok', tok: m[1], u: CREF }, m);
  if (R(/^\s*heal (\d+) damage from that unit or from your base\.?\s*/i)) return E({ k: 'healor', n: +m[1], u: CREF }, m);
  if (R(/^\s*heal (\d+) damage from (?:that unit|it)\.?/i)) return E({ k: 'healref1', n: +m[1], u: CREF }, m);
  if ((m = b.match(/^([^.]+\.)\s+(at the start of the regroup phase, (?:discard a card from your hand|defeat that token|you lose the game)\.?)$/i))) { const e1 = readFx(m[1]); if (e1 && !/\S/.test(String(e1.pre || '').replace(/^\s*you may\s*/i, '')) && !/[a-z]/i.test(e1.rest || '')) { e1.rest = ' ' + m[2]; return e1; } }
  if (R(/^\s*that base's controller draws (a|\d+) cards?\.?/i)) return E({ k: 'cdraw', n: m[1] === 'a' ? 1 : +m[1], u: CREF }, m);
  if (R(/^\s*deal (\d+) damage to it and defeat this upgrade\.?/i)) return E({ k: 'gravc', n: +m[1] }, m);
  if (R(/^\s*deal (\d+) damage to an enemy unit and each other enemy unit with the same name as that unit\.?/i)) return E({ k: 'samenm', n: +m[1] }, m);
  if (R(/^\s*create (\d+) ([\w-]+) tokens and ready 1 of them\.?/i)) return E({ k: 'catch', n: +m[1], tok: m[2] }, m);
  if (R(/^\s*collect that unit's bount(?:y|ies)\.?/i)) return E({ k: 'cbounty', u: CREF }, m);
  if (R(/^\s*at the start of the regroup phase, (discard a card from your hand|defeat that token|you lose the game)\.?/i)) return E({ k: 'rgdel', what: /discard/i.test(m[1]) ? 'disc' : /token/i.test(m[1]) ? 'tok' : 'lose' }, m);
  if (R(/^\s*you and an opponent each draw (\d+) cards?\.?/i)) return E({ k: 'armsd', n: +m[1] }, m);
  if (R(/^\s*the attacker gets -(\d+)\/-0 for this attack\.?/i)) return E({ k: 'atkm', n: -m[1] }, m);
  if (R(/^\s*(?:you may )?heal (up to )?(\d+) (?:total )?damage from (?:any number of units|among other units|among (friendly|enemy) units)\.?/i)) return E({ k: 'divdmg', heal: true, n: +m[2], upTo: true, noBase: true, other: /other units/i.test(m[0]), w: m[3] || '', dealer: 'self', may }, m);
  if (R(/^\s*(?:you may )?distribute (up to )?(\d+|a number of) (Weakness|Advantage) tokens (?:equal to this unit's power )?among (any number of units|friendly units)(?![.\s]*if a friendly leader)\.?/i)) return E({ k: 'tokasg', n: /number/i.test(m[2]) ? 'pow' : +m[2], tok: /Weak/i.test(m[3]) ? 'wk' : 'adv', w: /friendly/i.test(m[4]) ? 'friendly' : '', may: may || !!m[1] }, m);
  if (R(/^\s*(?:if a friendly unit left play this phase, )?distribute (\d+) Advantage tokens among friendly units\.?\s*if a friendly leader unit left play this phase, distribute (\d+) Advantage tokens instead\.?/i)) return E({ k: 'fateful', a: +m[1], b: +m[2] }, m);
  if (R(/^\s*each opponent may ready a unit\.?/i)) return E({ k: 'oppready' }, m);
  if (R(/^\s*defeat (\d+) enemy units\.?/i)) return E({ k: 'defn', n: +m[1] }, m);
  if (R(/^\s*(?:you may )?defeat an? (shield|experience) token on an? ((?:friendly|enemy) )?(?:([A-Z][\w-]+) )?unit\.?\s*/i)) return E({ k: 'dtok', tok: /shield/i.test(m[1]) ? 'sh' : 'xp', side: (m[2] || '').trim(), tr: m[3] || '' }, m);
  if (R(/^\s*(?:you may )?reveal this card from your hand\.?\s*/i)) return E({ k: 'revself' }, m);
  if (R(/^\s*choose a friendly unit\.\s*for each of its [“"]On Attack[”"] abilities, deal (\d+) damage to a different enemy unit\.\s*then, attack with the chosen unit\.?\s*/i)) return E({ k: 'hotshot', n: +m[1] }, m);
  if (R(/^\s*attack with the hotshot unit\.?\s*/i)) return E({ k: 'hsatk' }, m);
  if (R(/^\s*deal (\d+) damage to its controller's base\.?\s*/i)) return E({ k: 'ctlbase', n: +m[1], u: CREF }, m);
  if (R(/^\s*choose a friendly unit that attacked this phase\.\s*play a unit from your hand that shares a keyword with the chosen unit\.\s*it costs\s*\{cost_(\d+)\}\s*less\.?\s*/i)) return E({ k: 'morgan', n: +m[1] }, m);
  if (R(/^\s*choose an aspect, then discard a card from a deck\.\s*if it has the chosen aspect, create a Credit token\.?\s*/i)) return E({ k: 'sabacc' }, m);
  if (R(/^\s*choose any number of friendly units\.\s*they lose all abilities for this round\.?\s*/i)) return E({ k: 'loseab', many: true }, m);
  if (R(/^\s*a friendly unit loses all abilities for this round\.?\s*/i)) return E({ k: 'loseab', many: false }, m);
  if (R(/^\s*choose (\d+) friendly unique ([A-Z][\w-]+) units\.\s*if you do, give (\d+) Shield tokens and (\d+) Experience tokens to each chosen unit\.\s*defeat all other friendly units\.?\s*/i)) return E({ k: 'always2', n: +m[1], tr: m[2], sh: +m[3], xp: +m[4] }, m);
  if (R(/^\s*(?:you may )?choose a token upgrade attached to another unit\.\s*give another one of those tokens to that unit\.?\s*/i)) return E({ k: 'lyonie' }, m);
  if (R(/^\s*choose any number of friendly units\.\s*you may play a unit from your hand if its cost is less than or equal to the combined power of the chosen units for free\.\s*then, defeat the chosen units\.?\s*/i)) return E({ k: 'consol' }, m);
  if (R(/^\s*(?:you may )?choose another friendly ([A-Z][\w-]+) unit\.\s*if you do, all combat damage that would be dealt to this unit during this attack is dealt to the chosen unit instead\.?\s*/i)) return E({ k: 'redir', tr: m[1] }, m);
  if (R(/^\s*choose another card in your discard pile\.\s*search the top (\d+) cards of your deck for a card that shares a trait with the chosen card, reveal it, and draw it\.?\s*(?:\([^)]*\))?\s*/i)) return E({ k: 'psych', n: +m[1] }, m);
  if (R(/^\s*choose a number, then search the top (\d+) cards of your deck for a card, reveal it, and draw it\.\s*if its cost is the chosen number, you may give (\d+) Advantage tokens to a ([A-Z][\w-]+) unit\.?\s*/i)) return E({ k: 'sense', n: +m[1], adv: +m[2], tr: m[3] }, m);
  if (R(/^\s*reveal up to (\d+)\s*\{(\w+)\}\s*cards from your hand\.?\s*/i)) return E({ k: 'revn', n: +m[1], asp: ASPI[m[2]] || m[2] }, m);
  if (R(/^\s*(?:you may )?give a Weakness token to this unit\.\s*(?=if you do)/i)) return E({ k: 'weakself' }, m);
  if (R(/^\s*exhaust (\d+) enemy units\.?\s*/i)) return E({ k: 'exhaust', harm: true, w: 'enemy ', each: false, other: false, upto: true, left: +m[1], n: 1, excl: [] }, m);
  if (R(/^\s*for each opponent, choose one: either deal (\d+) damage to that player's base, or that player discards a card from their hand\.?\s*/i)) return E({ k: 'k2so', n: +m[1] }, m);
  if (R(/^\s*discard (\d+) cards from an opponent's deck and (\d+) cards from your deck\.\s*deal damage to a unit equal to the number of cards with an odd cost discarded this way\.?\s*/i)) return E({ k: 'ntmto', a: +m[1], b: +m[2] }, m);
  if (R(/^\s*deal up to (\d+) damage to a friendly non-Vehicle unit\.\s*if it survives, heal damage from your base equal to the damage dealt this way\.?\s*/i)) return E({ k: 'choke', n: +m[1] }, m);
  if (R(/^\s*for each unit you exploited while playing this card, you may deal damage to an enemy unit equal to the power of the exploited unit\.?\s*/i)) return E({ k: 'dooku' }, m);
  if (R(/^\s*search its controller's deck and hand for each card with that unit's name and discard them\.?\s*(?:\(They shuffle their deck\.\))?\s*/i)) return E({ k: 'annih', u: CREF }, m);
  if (R(/^\s*distribute up to (\d+) Advantage tokens among other friendly units\.\s*then, an opponent searches twice that many cards from the top of their deck for an event, reveals it, and draws it\.?\s*/i)) return E({ k: 'elzar', n: +m[1] }, m);
  if (R(/^\s*an opponent searches (\d+) cards from the top of their deck for an event, reveals it, and draws it\.?\s*/i)) return E({ k: 'oppsrch', n: +m[1] }, m);
  if (R(/^\s*at the start of the next action phase, for each enemy unit, its controller must pay\s*\{cost_(\d+)\}\s*or exhaust that unit\.?\s*/i)) return E({ k: 'eyeald', n: +m[1] }, m);
  if (R(/^\s*(?:exhaust or ready|ready or exhaust) a resource\.?\s*/i)) return E({ k: 'exrres' }, m);
 if (R(/^\s*the next event played by each opponent this round loses all abilities\.?\s*/i)) return E({ k: 'evnoab' }, m);
  if (R(/^\s*attack with a unit\.\s*For this attack, it deals combat damage equal to its remaining HP instead of its power\.?\s*/i)) { const e2 = readFx('Attack with a unit.' + b.slice(m.index + m[0].length)); if (e2 && e2.k === 'attackwith') { e2.hpd = true; e2.txt = m[0].trim(); return e2; } }
  if (R(/^\s*a friendly unit deals damage equal to its remaining HP to another unit in its arena\.?\s*/i)) return E({ k: 'bash' }, m);
  if (R(/^\s*the next copy of that card you play this phase costs\s*\{cost_(\d+)\}\s*less\.?\s*/i)) return E({ k: 'albrekh', n: +m[1] }, m);
  if (R(/^\s*the next ([A-Z][\w-]+) unit you play this phase enters play ready\.?\s*/i)) return E({ k: 'nextjedi', tr: m[1] }, m);
  if (R(/^\s*(?:choose )?an opponent(?:\. they)? creates? (\d+|a|an|one|two|three) ([A-Za-z -]+?) tokens? and read(?:y|ies) (?:it|them)\.\s*Then,? play an? ([A-Z][\w-]*) unit from your hand\.\s*It costs\s*\{cost_(\d+)\}\s*less\.?\s*/i)) { const w = { a: 1, an: 1, one: 1, two: 2, three: 3 }; const kind = TOKEN_KIND[m[2].toLowerCase()] || TOKEN_KIND[(m[2] + ' token').toLowerCase()] || (/tie/i.test(m[2]) ? 'tie' : null); if (kind) return E({ k: 'thts', n: w[m[1].toLowerCase()] || +m[1], tok: kind, tr: m[3], disc: +m[4] }, m); }
  if (R(/^\s*card fix: (\w+)\.?\s*/i)) return E({ k: 'cfix', fx: m[1] }, m);
  if (R(/^\s*(?:you may )?double (?:his|her|its) power for this attack\.?\s*/i)) return E({ k: 'dblpow2' }, m);
  if (R(/^\s*that unit's controller draws (a|an|one|two|\d+) cards?\.?\s*/i)) return E({ k: 'crefdraw', n: PNUM(m[1]), u: CREF || null }, m);
  if (R(/^\s*create credit tokens equal to (?:this|that|attached) unit's cost\.?\s*/i)) return E({ k: 'credcost' }, m);
  if (R(/^\s*defeat (?:this unit|it|that unit) after completing this attack\.?\s*/i)) return E({ k: 'defafter' }, m);
  if (R(/^\s*give the defending unit ([+\-–]\d+)\/([+\-–]\d+) for this phase\.?\s*/i)) return E({ k: 'defbuff', bp: +m[1].replace('–', '-'), bh: +m[2].replace('–', '-') }, m);
  if (R(/^\s*take control of that unit\.?\s*$/i)) return E({ k: 'trthook' }, m);
  if (R(/^\s*that unit's owner takes control of it\.?\s*$/i)) return E({ k: 'trthook' }, m);
  if (R(/^\s*play a unit(?: from your hand)? \(paying its cost\)\.?\s*(?=If you do)/i)) return E({ k: 'playdisc', n: 0, chain: true }, m);
  if (R(/^\s*play this upgrade from your discard pile \(paying its cost\) on a unit named ([^.]+)\.?\s*/i)) return E({ k: 'helmet', nm: m[1].trim() }, m);
  if (R(/^\s*give a friendly unit ([A-Z][a-z]+(?: \d+)?) or ([A-Z][a-z]+(?: \d+)?) for this phase\.?\s*/i)) return E({ k: 'kwor', a: m[1], b: m[2] }, m);
  if (R(/^\s*choose one:\s*either (.+?) or ((?:deal|give|draw|heal|exhaust|defeat|return)\b.+?)\.\s*/i)) { const e2 = readFx(`Choose one:\n• ${m[1].charAt(0).toUpperCase() + m[1].slice(1)}.\n• ${m[2].charAt(0).toUpperCase() + m[2].slice(1)}.`); if (e2) { e2.rest = (e2.rest || '') + b.slice(m.index + m[0].length); return e2; } }
  // Legacy of Skywalker: "inherit [Trait]" = purge a card with that Trait from your discard pile (removed from the game) as a cost
  if (R(/^\s*(?:you may )?inherit ([A-Z][\w'-]*(?: (?!any\b)[A-Z][\w'-]*)*)( any number of times)?\.?(?:\s*\((?:purge|purging) (another )?(?:an? )?[^)]*?card from your discard pile\)\.?)?\s*(?:This unit uses the "(When Played|On Attack)" abilit(?:y|ies) of the inherited cards?[^.]*\.\s*)?(?:For each card inherited this way, ([^.]+)\.\s*)?/i)) return E({ k: 'inherit', tr: m[1], any: !!m[2], another: !!m[3], use: m[4] || '', each: m[5] || '' }, m);
  if (R(/^\s*(?:you may )?purge an? (?:([A-Z][\w-]+) )?card from (a|your|an opponent's) discard pile\.?\s*(?:\(A purged card is removed from the game\.?\)\.?)?\s*/i)) return E({ k: 'purge', tr: m[1] || '', w: m[2].toLowerCase() }, m);
  if (R(/^\s*(?:you may )?reveal an? (?:([A-Z][\w-]+) )?(card|unit|event|upgrade) from your hand\.?\s*/i)) return E({ k: 'revh', tr: m[1] || '', t: m[2].toLowerCase() }, m);
  if (R(/^\s*(?:you may )?defeat this upgrade\.?\s*/i)) return E({ k: 'defthis' }, m);
  if (R(/^\s*(you|its controller) may pay\s*\{cost_(\d+)\}\.?\s*if (?:you|they) don['’]?t, exhaust (this unit|that leader|it)\.?/i)) return E({ k: 'payor', who: m[1].toLowerCase(), n: +m[2], u: m[3].toLowerCase() }, m);
  if (R(/^\s*deal (\d+) damage to the unit with the least remaining hp among other units\.?\s*(?:\([^)]*\)\.?)?\s*/i)) return E({ k: 'leasthp', n: +m[1] }, m);
  if (R(/^\s*search the top (\d+) cards of your deck for an upgrade that can attach to that unit, reveal it, and play it on that unit\.\s*it costs\s*\{cost_(\d+)\}\s*less\.?/i)) return E({ k: 'reforge', n: +m[1], d: +m[2], u: CREF }, m);
  if (R(/^\s*(?:you may )?defeat an? ((?:friendly |enemy |non-leader )*)upgrade (?:attached to|on) an? ((?:friendly |enemy )?)unit\.?\s*/i)) return E({ k: 'defupat', ups: m[1].trim().toLowerCase(), hs: m[2].trim().toLowerCase() }, m);
  if (R(/^\s*this unit gets [–-](\d+)\/[–-]0 for this attack\.?/i)) return E({ k: 'atkneg', n: +m[1] }, m);
  if (R(/^\s*create another ([A-Za-z]+) token\.?/i)) return E({ k: 'tokan', tok: m[1] }, m);
  if (R(/^\s*(?:you may )?play an? ([A-Z][\w-]+) upgrade from your hand for free on this unit\.\s*if you do, ready (?:him|her|it|this unit)\.?/i)) return E({ k: 'freeup', tr: m[1] }, m);
  if (R(/^\s*(?:you may )?double this unit['’]s power for this attack\.\s*if you do, this unit doesn['’]t ready during the next regroup phase\.?/i)) return E({ k: 'dblpow' }, m);
  if (R(/^\s*(?:you may )?exhaust a friendly \(non-upgrade\) leader\.\s*if you do, this unit gets \+(\d+)\/\+0 for this attack\.?/i)) return E({ k: 'exhfor', mode: 'ldr', p: +m[1] }, m);
  if (R(/^\s*(?:you may )?exhaust a friendly ([A-Z][\w-]+) unit or ([^(.]+?) \(leader or unit\)\.\s*if you do, this unit gets \+(\d+)\/\+0 for this attack\.?/i)) return E({ k: 'exhfor', mode: 'trn', tr: m[1], nm: m[2].trim(), p: +m[3] }, m);
  if (R(/^\s*a player chooses a non-leader unit they control\.\s*you may defeat that unit\.\s*if you do, that player creates an? ([A-Za-z]+) token\.?/i)) return E({ k: 'mdis', tok: m[1] }, m);
  if (R(/^\s*a friendly damaged unit deals (\d+) damage to an enemy unit\.\s*if the friendly unit has (\d+) or more damage on it, it deals (\d+) damage instead\.?/i)) return E({ k: 'jabba', n: +m[1], th: +m[2], n2: +m[3] }, m);
  if (R(/^\s*look at the defending player['’]s hand\.\s*you may discard a card from it\.\s*if you do, that player draws a card\.?/i)) return E({ k: 'sabeh' }, m);
  if (R(/^\s*exhaust a friendly unit and an enemy unit\.\s*if you do, give (\d+) advantage tokens? to that friendly unit\.?/i)) return E({ k: 'dipl', n: +m[1] }, m);
  if (R(/^\s*its controller['’]s next action this phase must be an attack action with that unit, if able\.\s*it must attack a unit, if able\.?/i)) return E({ k: 'forceatk', u: CREF }, m);
  if (R(/^\s*if this card is a unit, attach it as an upgrade to ([^.(]+?)\.\s*(?:\([^)]*\))?/i)) return E({ k: 'dock', to: m[1].trim() }, m);
  if (R(/^\s*a friendly unit deals damage equal to its power to an enemy unit in its arena\.\s*if the friendly unit has overwhelm, deal the excess damage to an enemy base\.?/i)) return E({ k: 'breach' }, m);
  if (R(/^\s*for each other friendly ([A-Z][a-z]+) unit, resource the top card of your deck\.?\s*ready each card resourced this way\.?/i)) return E({ k: 'grak', tr: m[1] }, m);
  if (R(/^\s*for each player with (\d+) or more damage on their base, draw a card\.?/i)) return E({ k: 'drawbd', n: +m[1] }, m);
  if (R(/^\s*exhaust it unless its controller pays \{cost_(\d+)\}\.?/i)) return E({ k: 'crimson', n: +m[1] }, m);
  if (R(/^\s*the next ([A-Z][a-z]+) card you play this phase gains Exploit (\d+)\.?/i)) return E({ k: 'nextexp', tr: m[1], n: +m[2] }, m);
  if (R(/^\s*(?:you may )?collect that bounty again\.?/i)) return E({ k: 'nop' }, m);
  if (R(/^\s*look at the top (\d+) cards of the defending player's deck\.?\s*discard (\d+) of those cards\.?(?:\s*\(put the other[^)]*\)\.?)?/i)) return E({ k: 'sabe', n: +m[1], d: +m[2] }, m);
  if (R(/^\s*(?:you may )?use its printed "?When Played"? abilit(?:y|ies)\.?/i)) return E({ k: 'usewp' }, m);
  if (R(/^\s*defeat (?:that unit|it)\.?$/i)) return E({ k: 'defref1', u: CREF }, m);
  if (R(/^\s*(?:you may )?defeat a non-unique upgrade on it\.?/i)) return E({ k: 'defupon', u: CREF }, m);
  if (R(/^\s*detach a Pilot upgrade, move it to the ground arena as a unit, and exhaust it\.?/i)) return E({ k: 'eject' }, m);
  if (R(/^\s*ready each unit you control\.?/i)) return E({ k: 'readyall' }, m);
  if (R(/^\s*a friendly unit deals damage to an enemy unit equal to the amount of damage on the friendly unit plus (\d+)\.?/i)) return E({ k: 'karab', plus: +m[1] }, m);
  if (R(/^\s*(?:you may )?defeat an upgrade (on a base|attached to a space unit|attached to a ground unit)\.?/i)) return E({ k: 'defup', where: /base/i.test(m[1]) ? 'base' : /space/i.test(m[1]) ? 'space' : 'ground', may }, m);
  if (R(/^\s*(?:you may )?defeat (a friendly|an enemy) upgrade\.?/i)) return E({ k: 'defup', side: /friendly/i.test(m[1]) ? 'f' : 'e', may }, m);
  if (R(/^\s*(?:you may )?defeat an? ([A-Z][a-z]+) upgrade\.?/i)) return E({ k: 'defup', tr: m[1], may }, m);
  if (R(/^\s*defeat an upgraded ((?:enemy |non-leader )*)unit\.?/i)) return E({ k: 'defupd', w: m[1].trim() }, m);
  if (R(/^\s*give an Advantage token to each of up to (\d+) ((?:exhausted |friendly |enemy )*)units\.?/i)) return E({ k: 'advupto', n: +m[1], w: m[2].trim() }, m);
  if (R(/^\s*(?:you may )?defeat a base with (\d+) or less remaining HP\.?/i)) return E({ k: 'tarkdef', n: +m[1], may }, m);
  if (R(/^\s*heal (\d+) damage from that unit or from your base\.?/i)) return E({ k: 'lukeh', n: +m[1] }, m);
  if (R(/^\s*deal (\d+) damage to any number of bases\.?/i)) return E({ k: 'rancor', n: +m[1] }, m);
  if (R(/^\s*(?:you may )?use a "?When Defeated"? ability on another friendly unit\.?/i)) return E({ k: 'wdpick' }, m);
  if (R(/^\s*(?:you may )?use all of its "?When Defeated"? abilities again\.?/i)) return E({ k: 'wdagain', u: CREF }, m);
  if (R(/^\s*use any number of "?When Played"? abilities on friendly ([A-Z][a-z]+) units\.?/i)) return E({ k: 'wpspec', tr: m[1] }, m);
  if (R(/^\s*search your deck for a card and draw it\.?/i)) return E({ k: 'srchany' }, m);
  if (R(/^\s*search your deck for a Bounty upgrade, reveal it, and draw it\.?\s*(?:you may play that upgrade(?: \(paying its cost\))?\.?)?/i)) return E({ k: 'srchbty' }, m);
  if (R(/^\s*search the top (\d+) cards of your deck for a unit that costs the same as or less than this unit's power\.?\s*play it for free\.?\s*it enters play ready\.?/i)) return E({ k: 'eyesion', n: +m[1] }, m);
  if (R(/^\s*(?:you may )?heal damage from another unit equal to the damage on this unit\.?/i)) return E({ k: 'ggiant' }, m);
  if (R(/^\s*attach this upgrade to a friendly ([\w ]+?) token\.?/i)) return E({ k: 'rogerr', tok: m[1] }, m);
  if (R(/^\s*defeat up to (\d+) ((?:enemy |friendly |non-leader )*)units that each cost (\d+) or less\.?/i)) return E({ k: 'defupto', n: +m[1], w: m[2].trim(), c: +m[3] }, m);
  if (R(/^\s*each friendly unit deals (\d+) damage to a different enemy unit\.?/i)) return E({ k: 'nute', n: +m[1] }, m);
  if (R(/^\s*(?:you may )?defeat an enemy Credit token\.?/i)) return E({ k: 'dcred', may }, m);
  if (R(/^\s*deal (\d+) damage to its controller's base\.?/i)) return E({ k: 'cbase', n: +m[1], u: CREF }, m);
  if (R(/^\s*defeat all upgrades on the defending unit\.?/i)) return E({ k: 'r5d4' }, m);
  if (R(/^\s*defeat an Experience token on this unit\.?/i)) return E({ k: 'xpoff' }, m);
  if (R(/^\s*(?:you may )?ready a non-unit leader\.?/i)) return E({ k: 'traya', may }, m);
  if (R(/^\s*attached unit can't be attacked this phase\.?/i)) return E({ k: 'ottt' }, m);
  if (R(/^\s*this unit doesn't ready during the next regroup phase\.?/i)) return E({ k: 'nordself' }, m);
  if (R(/^\s*defeat this unit\.?/i)) return E({ k: 'defself' }, m);
  if (R(/^\s*exhaust up to (\d+) units in the same arena with combined cost (\d+) or less\.?/i)) return E({ k: 'leiaex', n: +m[1], c: +m[2] }, m);
  if (R(/^\s*exhaust any number of units with a combined power of (\d+) or less\.?\s*((?:if you control a Force unit, )?those units lose all abilities for this phase\.?)?/i)) return E({ k: 'mtrick', c: +m[1], force: !!m[2] }, m);
  if (R(/^\s*defeat all Shield tokens on a unit\.?\s*deal (\d+) damage to that unit\.?/i)) return E({ k: 'pshot', n: +m[1] }, m);
  if (R(/^\s*(?:you may )?heal all damage from a unit that costs (\d+) or less and give (\d+) Shield tokens to it\.?/i)) return E({ k: 'mando2', c: +m[1], n: +m[2], may }, m);
  if (R(/^\s*(?:then, )?deal damage to each unit equal to half its remaining HP, rounded down\.?/i)) return E({ k: 'halfeach' }, m);
  if (R(/^\s*(?:then, )?deal (\d+) damage to a base or another unit in the same arena\.?/i)) return E({ k: 'collat', n: +m[1], u: CREF }, m);
  if (R(/^\s*(?:you may )?return an upgrade that was attached to this unit to its owner's hand\.?/i)) return E({ k: 'garsax', may }, m);
  if (R(/^\s*an opponent may give an Experience token to a unit\.?/i)) return E({ k: 'oppxp' }, m);
  return null; }
function readZone(body) { if (/^\s*(?:you may )?exhaust an enemy unit or resource\.?\s*$/i.test(String(body || ''))) return { k: 'exur', txt: String(body).trim(), pre: '', rest: '' }; let b = String(body || '').replace(/\u00a0/g, ' ').replace(/[’]/g, "'").replace(/\s*\([^)]*\)/g, '').replace(/\s+\./g, '.').replace(/(\w)\{/g, '$1 {').replace(/\}(?=\w)/g, '} ').replace(/[ \t]{2,}/g, ' ').replace(/\s*\n\s*/g, ' ').replace(/non[–—]leader/gi, 'non-leader'); let m;
  const E = (o, m) => ({ ...o, txt: m[0].trim(), pre: '', rest: b.slice(m.index + m[0].length) }); const R = re => (m = b.match(re));
  if (R(/^\s*if a friendly unit left play this phase, this event costs \{cost_\d+\} less to play\.?/i) || R(/^\s*(?:you may )?discard an? \{\w+\} card from your hand instead of paying this event's cost\.?/i)) { const r2 = b.slice(m.index + m[0].length); const e2 = /\S/.test(r2) ? readFx(r2) : null; return e2 && !/\S/.test(String(e2.pre || '').replace(/^\s*you may\s*/i, '')) ? e2 : E({ k: 'nop' }, m); }
  if (R(/^\s*(?:and )?another card from your hand on the bottom of your deck\.?/i)) return E({ k: 'handtuck', where: 'bottom' }, m);
  if (R(/^\s*return an? ((?:friendly |enemy )?non-leader )unit to its owner's hand\.(?=\s*\S)/i)) { const e = readFx(m[0]); if (e && e.k === 'bounce') return { ...e, txt: m[0].trim(), pre: '', rest: b.slice(m.index + m[0].length) }; }
  if (R(/^\s*choose a friendly (non-leader )?unit\. an opponent takes control of it\.?/i)) return E({ k: 'give', w: 'friendly ' + (m[1] || '') }, m);
  if (R(/^\s*(?:you may )?have an opponent take control of this unit\.?/i)) return E({ k: 'giveself' }, m);
  if (R(/^\s*take control of an enemy credit token\.?/i)) return E({ k: 'gorn' }, m);
  if (R(/^\s*take control of an enemy resource\.\s*when this unit leaves play, that resource's owner takes control of it\.?/i)) return E({ k: 'stealres' }, m);
  if (R(/^\s*:?\s*(?:if the defending non-leader unit was defeated, )?resource that unit(?: under your control)?\.?/i)) return E({ k: 'arq' }, m);
  if (R(/^\s*that unit's owner takes control of it\.?/i)) return E({ k: 'ctlback', it: CREF }, m);
  if (R(/^\s*the attacking player takes control of this upgrade and attaches it to a unit they control\.?/i)) return E({ k: 'dsp' }, m);
  if (R(/^\s*take control of an upgrade that costs 3 or less and attach it to an eligible unit of your choice\.?/i)) return E({ k: 'evc', harm: true }, m);
  if (R(/^\s*(?:you may )?pay the cost of an upgrade attached to another non-vehicle unit\. if you do, take control of that upgrade and attach it to this unit, if able\. if it can't attach to this unit, defeat it instead\.?/i)) return E({ k: 'prev', harm: true }, m);
  if (R(/^\s*(?:you may )?take control of a non-leader vehicle unit that costs 6 or less without a pilot on it\. if you do, ready it\. at the start of the next regroup phase, return that unit to its owner's hand\.?/i)) return E({ k: 'commandeer', harm: true }, m);
  if (R(/^\s*take control of it\.(\s*at the start of the (?:next )?regroup phase, its owner takes control of it\.?)?/i)) return E({ k: 'steal', ref: true, harm: false, w: '', then: '', back: m[1] ? 'regroup' : '' }, m);
  if (R(/^\s*(?:you may )?take control of a non-leader unit that player controls\.\s*when this unit leaves play, that unit's owner takes control of that unit\.?/i)) { let o = null; try { o = GAME.meta.lastpa?.bo || null; } catch { } return E({ k: 'steal', harm: true, other: false, w: 'non-leader', then: '', back: 'leave', ...(o ? { ctlSeat: o } : {}) }, m); }
  if (R(/^\s*choose any number of friendly units\. each of those units captures an enemy non-leader unit in the same arena\.?/i)) return E({ k: 'finalizer' }, m);
  if (R(/^\s*each friendly unit captures an enemy non-leader unit in the same arena\.?/i)) return E({ k: 'capeach' }, m);
  if (R(/^\s*a friendly unit captures each enemy non-leader unit that attacked your base this phase\.?/i)) return E({ k: 'rwr', w: 'friendly' }, m);
  if (R(/^\s*choose an enemy non-leader unit that attacked your base this phase\. a friendly unit in the same arena captures that unit\.?/i)) { let ids = []; try { ids = zAtkMe(GAME.meta.active || GAME.view); } catch { } return E({ k: 'ephcap', harm: true, idl: ids }, m); }
  if (R(/^\s*a friendly unit captures an enemy non-leader unit( in the same arena)?\.?/i)) return E({ k: 'pick2', step: 1, act: 'capby2', w: 'friendly', w2: 'enemy non-leader', other: false, other2: false, same: !!m[1], harm: false }, m);
  if (R(/^\s*(?:if the defending unit was defeated, )?(?:you may )?choose an enemy non-leader unit\. this unit captures it\.?/i)) { const e = readFx('This unit captures an enemy non-leader unit.'); return e && e.k ? { ...e, txt: m[0].trim(), pre: '', rest: b.slice(m.index + m[0].length) } : E({ k: 'capby', captor: 'self', w: 'enemy non-leader', harm: true }, m); }
  if (R(/^\s*choose a friendly unit\. if you do, play a unit from your hand\. it costs \{cost_1\} less\. the chosen unit captures it\.?/i)) return E({ k: 'djcap', w: 'friendly' }, m);
  if (R(/^\s*(?:you may )?choose an enemy unit and another friendly non-leader unit\. if you do, heal 6 damage from your base and the enemy unit captures the friendly unit\.?/i)) return E({ k: 'pick2', step: 1, act: 'landocap', w: 'enemy', w2: 'friendly non-leader', other: false, other2: true, same: false, harm: false }, m);
  if (R(/^\s*choose a captured card guarded by a unit you control\. you may play it for free under your control\.?/i)) return E({ k: 'dryden' }, m);
  if (R(/^\s*discard a captured card guarded by a friendly unit\.?/i)) return E({ k: 'altdeal' }, m);
  if (R(/^\s*deal 3 damage to a unit\. if that unit is guarding any captured cards, deal 6 damage instead\.?/i)) return E({ k: 'dbr', w: '', harm: true, n: 3 }, m);
  if (R(/^\s*the player who takes control of the lower-cost unit creates credit tokens equal to the difference between those units' costs\.?/i)) return E({ k: 'dxcred' }, m);
  if (R(/^\s*play a non-\s*\{villainy\}\s*unit that costs less than the returned unit from your hand for free\.?/i)) { let lim = 0; try { lim = CREF && inst(CREF) ? def(inst(CREF)).c || 0 : 0; } catch { } return E({ k: 'qgplay', lim }, m); }
  if (R(/^\s*(?:if it's returned to your hand, )?(?:you may )?play it for free\.?/i)) return E({ k: 'retplay', it: CREF }, m);
  if (R(/^\s*(?:if it survived, )?(?:you may )?return this upgrade to its owner's hand\.?/i)) return E({ k: 'upret' }, m);
  if (R(/^\s*(?:then, )?(?:if it has 0 power and isn't a leader, )?(?:you may )?return it to its owner's hand\.?/i)) return E(/0 power/i.test(m[0]) ? { k: 'htret', it: CREF } : { k: 'bounce', ref: true, w: '' }, m);
  if (R(/^\s*return this unit to (?:your|his|her|its|his owner's|her owner's|its owner's) hand(?: from play)?\.?/i)) return E({ k: 'bounceself' }, m);
  if (R(/^\s*(?:you may )?resource this unit(?: from (?:its owner's|your) discard pile)?( and ready it)?\.?/i)) return E({ k: 'resthis', ready: !!m[1] }, m);
  if (R(/^\s*reveal the top card of your deck\. if it's a unit, draw it\. give an experience token to a friendly unit\. resource this event\.?/i)) return E({ k: 'issue' }, m);
  if (R(/^\s*(?:if it shares an aspect with your base, )?(?:you may )?return it to your hand\.?/i)) return E({ k: 'retit', it: (() => { try { return CREF && inst(CREF) && ['discard', 'deck'].includes(inst(CREF).z) ? CREF : null; } catch { return null; } })() }, m);
  if (R(/^\s*return each unit in your discard pile that was defeated this phase to your hand\.?/i)) return E({ k: 'legion' }, m);
  if (R(/^\s*choose a card in your discard pile\. resource it if it shares a name with a unit you control\.?/i)) return E({ k: 'marauder' }, m);
  if (R(/^\s*reveal any number of resources you control\. play each unit revealed this way for free\.?/i)) return E({ k: 'endless' }, m);
  if (R(/^\s*reveal 3 enemy resources\. defeat each resource with the smuggle keyword revealed this way\. for each resource defeated this way, its controller resources the top card of their deck\.?/i)) return E({ k: 'scanoff' }, m);
  if (R(/^\s*choose 3 cards in your discard pile with different names\. if you do, return 1 of them at random to your hand\.?/i)) return E({ k: 'aphra3' }, m);
  if (R(/^\s*(?:you may )?return (?:an? )?(?:(\w+) |\{(\w+)\}\s*)?card discarded this way to (the top of your deck|your hand)\.?/i)) return E({ k: 'twpick', top: /deck/i.test(m[3]), ...(m[1] ? { tr: m[1] } : {}), ...(m[2] ? { asp: ASPI[m[2]] || m[2] } : {}) }, m);
  if (R(/^\s*return each of those cards with an odd cost to your hand\.?/i)) return E({ k: 'twodd' }, m);
  if (R(/^\s*for each (\w+) card discarded this way, ready a resource\.?/i)) return E({ k: 'twtrait', tr: m[1] }, m);
  if (R(/^\s*choose a unit in your discard pile that costs 7 or less\. either put that card on the bottom of your deck and heal 3 damage from your base or return it to your hand\.?/i)) return E({ k: 'trask' }, m);
  if (R(/^\s*for each friendly unit or upgrade that has an odd cost, ready a resource\.?/i)) return E({ k: 'hanodd' }, m);
  if (R(/^\s*for each friendly unit, ready a friendly resource\.?/i)) return E({ k: 'readyper' }, m);
  if (R(/^\s*for every (\d+) resources you control, create an? (\w+) token\.?/i)) return E({ k: 'tokper', per: +m[1], kind: TOKEN_KIND[m[2].toLowerCase()] || 'beast' }, m);
  if (R(/^\s*pay any number of resources\. create that many clone trooper tokens\. each opponent creates that many battle droid tokens\.?/i)) return E({ k: 'clonewars' }, m);
  if (R(/^\s*pay up to \{cost_(\d+)\}\s*\. for each resource paid this way, give an experience token to this unit\.?/i)) return E({ k: 'payxp', self: true, max: +m[1] }, m);
  if (R(/^\s*choose a non-leader unit and pay any number of resources\. for each resource paid this way, give an experience token to the chosen unit\.?/i)) return E({ k: 'emerg', w: 'non-leader' }, m);
  if (R(/^\s*(?:if you control a force unit, )?pay any number of resources and deal 2 damage to the chosen unit for each resource paid this way\.?/i)) return E({ k: 'flight', it: CREF }, m);
  if (R(/^\s*for each resource returned this way, create a credit token\.?/i)) return E({ k: 'credtw' }, m);
  if (R(/^\s*return (up to )?(\d+) friendly resources to their owners' hands\.(\s*then, you may resource up to 3 cards from your hand\.?)?/i)) return E({ k: 'resret', upTo: !!m[1], n: +m[2], then: m[3] ? 'reshand' : null }, m);
  if (R(/^\s*return up to 2 non-leader units in the same arena with a combined cost 3 or less to their owners' hands\.?/i)) return E({ k: 'sweep' }, m);
  if (R(/^\s*(?:and )?return (?:all|each) upgrades? on it(?: that cost (\d+) or less)? to (?:its|their) owners?'s? hands?\.?/i)) return E({ k: 'retups', ref: true, lim: m[1] ? +m[1] : null, it: CREF }, m);
  if (R(/^\s*return this unit and each upgrade on (?:her|him|it) to their owners' hands\.?/i)) return E({ k: 'retselfups' }, m);
  if (R(/^\s*(?:you may )?return a non-leader unit that costs 2 or less or an exhausted non-leader unit that costs 4 or less to its owner's hand\.?/i)) return E({ k: 'razor', harm: true }, m);
  if (R(/^\s*(?:you may )?put an enemy non-leader unit on the bottom of its owner's deck\. its owner draws 2 cards\.?/i)) return E({ k: 'tuckdraw', w: 'enemy non-leader', harm: true }, m);
  if (R(/^\s*that player discards a random card from their hand\.?/i)) return E({ k: 'rnddisc' }, m);
  if (R(/^\s*exhaust (a|an|\d+) (ready friendly|enemy|friendly)? ?resources?(?: that player controls)?\.?/i)) { const who = /that player/i.test(m[0]) ? 'that' : /friendly/i.test(m[2] || '') ? 'friendly' : /enemy/i.test(m[2] || '') ? 'enemy' : 'any'; return E({ k: 'exhres', n: /^\d+$/.test(m[1]) ? +m[1] : 1, who }, m); }
  if (R(/^\s*(?:or resource\.?)/i)) return E({ k: 'nop' }, m);
  if (R(/^\s*(?:if you control no token units, )?put (\d+) cards from your hand on the bottom of your deck(?: in any order)?\.?/i)) return E({ k: 'handbot', n: +m[1] }, m);
  if (R(/^\s*look at cards from the top of your deck equal to the number of units that were defeated this phase\. draw 1 and put the others on the bottom of your deck in a random order\.?/i)) return E({ k: 'wartime' }, m);
  if (R(/^\s*for each friendly leader unit, you may resource a card from your hand and ready it\. if you do, defeat that many friendly resources at the start of the regroup phase\.?/i)) return E({ k: 'sundari' }, m);
  if (R(/^\s*(?:if no resources were paid to play this unit, )?give an experience token to it\.?/i) && /no resources were paid/i.test(m[0])) return E({ k: 'weequay' }, m);
  if (R(/^\s*either pay \{cost_(\d+)\}\s*or return this unit to (?:her|his|its) owner's hand\.?/i)) return E({ k: 'payorret', n: +m[1] }, m);
  return null; }
function readLast(body) { let b = String(body || '').replace(/\u00a0/g, ' ').replace(/[’]/g, "'").replace(/\s*\([^)]*\)/g, '').replace(/\s+\./g, '.').replace(/(\w)\{/g, '$1 {').replace(/\}(?=\w)/g, '} ').replace(/[ \t]{2,}/g, ' '); let m;
  const E = (o, m) => ({ ...o, txt: m[0].trim(), pre: '', rest: b.slice(m.index + m[0].length) });
  b = b.replace(/^(\s*)(?:you may )?choose (an? [^.]*?unit)\.\s*if you do, it (loses|gains|gets|can't)/i, '$1$2 $3').replace(/^(\s*)all units\b/i, '$1Each unit').replace(/^(\s*)also give/i, '$1Give').replace(/^(\s*)give a third /i, '$1Give another ');
  // reference / chosen / each forms
  if ((m = b.match(/^\s*return a friendly space unit and any number of non-leader upgrades on it to their owners' hands\.\s*the next time you play a copy of that unit this phase, you may play it for free\.?/i))) return E({ k: 'jump', w: 'friendly space' }, m);
  if ((m = b.match(/^\s*the next time you use a [“"]When Played[”"] ability this phase, you may use that ability again\.?/i))) return E({ k: 'qgjset' }, m);
  if ((m = b.match(/^\s*give an enemy unit ([+\-–]\d+)\/([+\-–]\d+) for this phase\.\s*if (a friendly unit was defeated this phase), give that enemy unit ([+\-–]\d+)\/([+\-–]\d+) for this phase instead\.?/i))) return E({ k: 'pfx', w: 'enemy', harm: true, bp: +m[1].replace('–', '-'), bh: +m[2].replace('–', '-'), alt: { c: m[3], bp: +m[4].replace('–', '-'), bh: +m[5].replace('–', '-') }, kws: [], lkw: [] }, m);
  if ((m = b.match(/^\s*it can't attack bases for this attack\.?/i))) return E({ k: 'nop' }, m);
  const TG = `(?<tg>this unit and an enemy unit|it and an enemy unit|it|that unit|that enemy unit|he|she|him|her|they each|they|them|each of those units|those units|this unit|(?:all|each|each other) ${WORDS}units?(?: with (?:Hidden|Sentinel))?|(?:an?|another) Resistance unit or a unit with a Resistance upgrade on it|(?:an?|another) ${WORDS}unit(?: in this arena)?)`;
  const mk = (tg, mods, extra = {}) => { const e = { k: 'pfx', ...mods, ...extra }; const t = tg.toLowerCase().trim();
    if (t === 'this unit and an enemy unit') { e.selfPlus = true; e.w = 'enemy'; e.harm = false; }
    else if (t === 'it and an enemy unit') { e.refPlus = true; e.w = 'enemy'; e.harm = false; }
    else if (/^(it|that unit|that enemy unit|he|she|him|her)$/.test(t)) e.ref = true;
    else if (/^(they each|they|them|each of those units|those units)$/.test(t)) e.grp = true;
    else if (t === 'this unit') e.self = true;
    else if (/resistance unit or a unit with a resistance upgrade/.test(t)) { e.trUp = 'Resistance'; e.other = /^another/.test(t); e.w = ''; }
    else { const mm = t.match(new RegExp(`^(all|each other|each|an?|another) ${WORDS}units?( with (?:hidden|sentinel))?( in this arena)?$`, 'i')); if (!mm) return null; e.each = /^(all|each)/.test(mm[1]); e.other = /other/.test(mm[1]); e.w = (mm[2] || '').trim() + (mm[4] ? ' thisarena' : ''); if (mm[3]) e.kwf = /hidden/i.test(mm[3]) ? 'Hidden' : 'Sentinel'; }
    return e; };
  if ((m = b.match(new RegExp(`^\\s*(?:you may )?(?:for this phase, )?give ${TG} (?<mods>(?:[+\\-–]\\d+\\/[+\\-–]\\d+|${KWN})(?:(?:,\\s*(?:and\\s+)?|\\s+and\\s+)(?:[+\\-–]\\d+\\/[+\\-–]\\d+|${KWN}))*) (?:for this phase|this phase)(?<only> if it's the only non-leader unit you control in its arena)?\\.?`, 'i')))) {
    const mods = parseMods(m.groups.mods); if (mods) { const e = mk(m.groups.tg, mods, { only: !!m.groups.only, may: /^\s*you may/i.test(m[0]) }); if (e) return E(e, m); } }
  if ((m = b.match(new RegExp(`^\\s*(?:you may )?(?:for this phase, )?${TG} (?<mods>(?:gets?|gains?|loses?|can't|cannot)\\b[^.]*?)(?: for this phase| this phase| for these attacks)?\\.`, 'i')))) {
    const mods = parseMods(m.groups.mods); if (mods && (/this phase|these attacks/i.test(m[0]) || mods.nrw || mods.nord || mods.nrr)) { const e = mk(m.groups.tg, mods); if (e) return E(e, m); } }
  if ((m = b.match(/^\s*for this phase, give an? (\w* ?)unit \+1\/\+1 for each different aspect it has\.?/i))) return E({ k: 'pfx', perAsp: true, w: m[1].trim(), bp: 0, bh: 0, kws: [], lkw: [] }, m);
  if ((m = b.match(/^\s*(?:you may )?double (another friendly|a friendly|a) unit's power for this phase\.?/i))) return E({ k: 'pfx', dbl: true, w: /friendly/i.test(m[1]) ? 'friendly' : '', other: /another/i.test(m[1]), bp: 0, bh: 0, kws: [], lkw: [] }, m);
  if ((m = b.match(/^\s*for each friendly unit with a different name, give each unit you control \+1\/\+1 for this phase\.?/i))) return E({ k: 'unity' }, m);
  if ((m = b.match(/^\s*for this phase, (each friendly (?:(\w+) )?unit|it) gains(?: (Restore \d+|Sentinel) and)?:?\s*[“"]([^”"]+)[”"]\.?/i))) return E({ k: 'pgain', ref: /^it$/i.test(m[1]), each: !/^it$/i.test(m[1]), w: 'friendly' + (m[2] ? ' ' + m[2] : ''), kws: m[3] || '', gt: m[4].replace(/^(On Defense|On Attack|When Defeated)\s*:?\s*/i, '$1: ') }, m);
  if ((m = b.match(/^\s*choose an? ((?:[\w-]+ )*?)unit\.\s*for this phase, it gains(?: (Restore \d+|Sentinel) and)?:?\s*[“"]([^”"]+)[”"]\.?/i))) return E({ k: 'pgain', pick: true, w: m[1].trim(), kws: m[2] || '', gt: m[3].replace(/^(On Defense|On Attack|When Defeated)\s*:?\s*/i, '$1: ') }, m);
  if ((m = b.match(/^\s*(?:you may )?pay \{cost_(\d+)\} and discard a card from your hand\.\s*if you do,\s*/i))) return E({ k: 'paydisc', n: +m[1] }, m);
  if ((m = b.match(/^\s*play it from your discard pile\.?$/i))) return E({ k: 'dpnow', pay: true }, m);
  if ((m = b.match(/^\s*for this phase, while a base is being attacked by an enemy unit, the attacker gets -(\d+)\/-0\.?/i))) return E({ k: 'slym', n: +m[1] }, m);
  if ((m = b.match(/^\s*(?:you may )?choose (?:up to (\d+)|another) units?\.\s*if you have the initiative, you may choose up to (\d+) other units instead\.\s*give each chosen unit \+(\d+)\/\+(\d+) for this phase\.?/i))) return E({ k: 'kalani', n1: 1, n2: +m[2], bp: +m[3], bh: +m[4] }, m);
  if ((m = b.match(/^\s*choose up to (\d+) units that share the same trait\.\s*each of those units gets \+(\d+)\/\+(\d+) for this phase\.?/i))) return E({ k: 'grpbuff', n: +m[1], share: true, bp: +m[2], bh: +m[3] }, m);
  if ((m = b.match(/^\s*choose up to 1 (\w+) unit and up to 1 (\w+) unit\.\s*give each chosen unit ([^.]+?) for this phase\.?/i))) return E({ k: 'heroes', tr1: m[1], tr2: m[2], mods: m[3] }, m);
  if ((m = b.match(/^\s*ready up to (\d+) units(?: with combined cost (\d+) or less)?\.\s*(?:they each|each of those units) (gains? [^.]+|gets [^.]+) for this phase\.?/i))) { const mods = parseMods(m[3]); if (mods) return E({ k: 'grpready', n: +m[1], budget: m[2] ? +m[2] : null, mods }, m); }
  if ((m = b.match(/^\s*put up to (\d+) (\w+) units from your discard pile on the bottom of your deck in a random order\.\s*give that many units \+(\d+)\/\+(\d+) for this phase\.?/i))) return E({ k: 'lumi', n: +m[1], tr: m[2], bp: +m[3], bh: +m[4] }, m);
  if ((m = b.match(/^\s*name a trait\.\s*enemy cards, including those not in play, lose that trait for this phase\.?/i))) return E({ k: 'traitname' }, m);
  if ((m = b.match(/^\s*choose an opponent\.\s*if you control more units than that opponent, they can't play events for this phase\.?/i))) return E({ k: 'noev' }, m);
  if ((m = b.match(/^\s*choose an opponent\.\s*for every (\d+) resources they control, create an? ([\w-]+) token and give it (\w+) for this phase\.?/i))) return E({ k: 'timely', per: +m[1], tok: m[2], kw: m[3] }, m);
  if ((m = b.match(/^\s*this card can't be played from your hand\.?/i))) return E({ k: 'nop' }, m);
  if ((m = b.match(/^\s*defeat a unit with power and remaining HP both equal to the number of ready resources you control\.?/i))) return E({ k: 'oim', harm: true }, m);
  if ((m = b.match(/^\s*an opponent gives (\d+) Advantage tokens to a unit they control\.\s*if they do,\s*/i))) return E({ k: 'oppadv', n: +m[1] }, m);
  if ((m = b.match(/^\s*the next unit you play this phase with (\d+) or less power enters play ready\.?/i))) return E({ k: 'nextrdy', maxp: +m[1] }, m);
  if ((m = b.match(/^\s*the next card you play using Plot this phase costs\s*\{cost_(\d+)\}\s*less\.?/i))) return E({ k: 'plotdisc', n: +m[1] }, m);
  if ((m = b.match(/^\s*the next time it would be dealt damage this phase, prevent (\d+) of that damage\.?/i))) return E({ k: 'prevn', ref: true, n: +m[1] }, m);
  if ((m = b.match(/^\s*the next time you take the initiative this phase, exhaust all units\.?/i))) return E({ k: 'premon' }, m);
  if ((m = b.match(/^\s*(?:you may )?deal up to (\d+) damage to your base\.\s*the next unit you play this phase costs\s*\{cost_(\d+)\}\s*less for every (\d+) damage dealt this way\.?/i))) return E({ k: 'enoch', max: +m[1], per: +m[3], n: +m[2] }, m);
  // play from discard later this phase
  if ((m = b.match(/^\s*for this phase, (?:this unit's owner|you) may play (it|that card|those cards|the discarded cards)(?: again)?(?: from (?:your|their) discard pile)?(?:,? (for free|ignoring its aspect penalties)|, and they each cost\s*\{cost_(\d+)\}\s*less)?\.?/i))) return E({ k: 'dplater', what: m[1].toLowerCase(), free: /free/i.test(m[2] || ''), ign: /aspect/i.test(m[2] || ''), disc: +(m[3] || 0), owner: /owner/i.test(m[0]), mill: /their discard pile/i.test(m[0]) }, m);
  if ((m = b.match(/^\s*choose an opponent\.\s*for this phase, they may play this unit from its owner's discard pile for free\.?/i))) return E({ k: 'dplater', what: 'self', free: true, toOpp: true }, m);
  if ((m = b.match(/^\s*(?:you may )?play (it|that unit) (?:again )?from your discard pile for free\.?/i))) return E({ k: 'dpnow', ref: /^it$/i.test(m[1]) || true, again: /again/i.test(m[0]) }, m);
  if ((m = b.match(/^\s*its owner may play it for free\.?/i))) return E({ k: 'ownplay', ref: true }, m);
  if ((m = b.match(/^\s*its controller resources it from its owner's discard pile\.?/i))) return E({ k: 'resref', ref: true }, m);
  if ((m = b.match(/^\s*(?:you may )?resource this unit from its owner's discard pile\.?/i))) return E({ k: 'resselfd' }, m);
  if ((m = b.match(/^\s*(?:you may )?put this card from your discard pile on top of your deck\.?/i))) return E({ k: 'topself' }, m);
  if ((m = b.match(/^\s*return this (?:upgrade|unit|card) from your discard pile to your hand\.?/i))) return E({ k: 'retself' }, m);
  if ((m = b.match(/^\s*choose a unit in your discard pile\.\s*if it was defeated this phase, resource it\.?/i))) return E({ k: 'spark' }, m);
  if ((m = b.match(/^\s*return up to (\d+) units that were defeated this phase from your discard pile to your hand\.?/i))) return E({ k: 'dtpret', n: +m[1] }, m);
  if ((m = b.match(/^\s*(?:you may )?have this unit capture that unit from your discard pile\.?/i))) return E({ k: 'capdisc' }, m);
  if ((m = b.match(/^\s*(?:you may )?play an? \{villainy\} unit that costs (\d+) or less from your discard pile for free\.\s*if it's not a (\w+) or (\w+) unit, deal damage equal to its cost to this unit\.?/i))) return E({ k: 'tz2', max: +m[1], tr1: m[2], tr2: m[3] }, m);
  if ((m = b.match(/^\s*play any number of upgrades from your discard pile on this unit(?:,? paying their costs)?\.?/i))) return E({ k: 'kyloup' }, m);
  if ((m = b.match(/^\s*ready them\.?/i))) return E({ k: 'readygrp' }, m);
  if ((m = b.match(/^\s*(?:you may )?ready a friendly resource\.?/i))) return E({ k: 'readyres1' }, m);
  if ((m = b.match(/^\s*for each friendly unit that was defeated this phase, ready a friendly resource\.?/i))) return E({ k: 'sanhill' }, m);
  if ((m = b.match(/^\s*choose (Grit|Restore 1|Sentinel|Shielded|[A-Z][a-z]+(?: \d)?)(?:, ([^.]+?))?,? or ([A-Z][a-z]+(?: \d)?)\.\s*while this unit is in play, each friendly (\w+) unit gains the chosen keyword\.?/i))) { const opts = [m[1], ...(m[2] ? m[2].split(/,\s*/) : []), m[3]].map(x => x.trim()).filter(Boolean); return E({ k: 'yul', opts, tr: m[4] }, m); }
  if ((m = b.match(/^\s*(?:you may )?attack with (?:him|her)\.\s*for this attack, (?:he|she) gains (Overwhelm|Saboteur) and can't attack bases\.?/i))) { const e2 = readFx('Attack with attached unit.'); if (e2) { e2.bonus = { ...(e2.bonus || { p: 0, sab: false, rs: 0 }), [m[1] === 'Overwhelm' ? 'ow' : 'sab']: true }; e2.noBase = true; e2.txt = m[0].trim(); e2.pre = ''; e2.rest = b.slice(m.index + m[0].length); return e2; } }
  if ((m = b.match(/^\s*if attached unit is ([^,]+), you may attack with (?:him|her|it)\.\s*for this attack, (?:he|she|it) gains (\w+) and can't attack bases\.?/i))) return E({ k: 'maulsaber', nm: m[1].trim(), kw: m[2] }, m);
  return null; }
const UW = '((?:friendly |enemy |other |non-leader |non-unique |unique |non-Vehicle |non-vehicle |ground |space |exhausted |ready |damaged |\\{\\w+\\}\\s*|(?:' + TRAITW + ') )*)';
function readChosen(body) { let m; const b = String(body || '').replace(/[’]/g, "'").replace(/\s*\([^)]*\)/g, '').replace(/\s+\./g, '.'); const R = (re) => b.match(new RegExp('^\\s*(?:you may )?' + re, 'i')); const end = m => b.slice(m.index + m[0].length);
  if ((m = R(`(?:choose )?(an?|another) ${UW}unit(?:\\. (?:That|The chosen) unit)? deals damage equal to its (power|remaining HP|Raid) to (an?|another) ${UW}unit( in (?:its|the same) arena)?\\.?`))) return { k: 'pick2', step: 1, act: 'udmg', stat: /HP/i.test(m[3]) ? 'hp' : /Raid/i.test(m[3]) ? 'raid' : 'p', w: m[2] || '', w2: m[5] || '', other: m[1] === 'another', other2: m[4] === 'another', same: !!m[6], harm: false, txt: m[0].trim(), pre: '', rest: end(m) };
  if ((m = R(`choose (an?|another|2) ${UW}units?(?: and (an?|another) ${UW}unit)?( in the same arena)?\\.\\s*(?:If you do,\\s*)?(deal (\\d+) damage to each of them|defeat those units|exchange control of those units|the enemy unit captures the friendly unit|each of those units deals damage equal to its power to the other)\\.?`))) {
    const two = m[1] === '2', act = /^deal/i.test(m[6]) ? 'dmg' : /^defeat/i.test(m[6]) ? 'defeat' : /exchange/i.test(m[6]) ? 'swap' : /captures/i.test(m[6]) ? 'capture' : 'cross';
    return { k: 'pick2', step: 1, w: m[2] || '', w2: two ? m[2] || '' : m[4] || '', other: m[1] === 'another', other2: m[3] === 'another', same: !!m[5], act, n: +(m[7] || 0), harm: /enemy/i.test(m[2] || '') || act !== 'capture' && act !== 'swap', txt: m[0].trim(), pre: '', rest: end(m) }; }
  if ((m = R(`choose an? ${UW}unit\\.\\s*Its owner puts it on the top or bottom of their deck\\.?`))) return { k: 'topbot', w: m[1] || '', harm: true, txt: m[0].trim(), pre: '', rest: end(m) };
  if ((m = R(`choose (an?|another) ${UW}unit\\.\\s*(For this phase, that unit can't deal combat damage|Prevent all combat damage that would be dealt to and dealt by that unit for this phase|For this phase, while that unit is defending, the attacker gets ([+\\-–]\\d+)\\/[+\\-–]0|It can't be attacked this phase|For this phase, if damage would be dealt to that unit, prevent 1 of that damage|It doesn't ready during the next regroup phase)\\.?`))) {
    const t = m[3], mk = /can't deal combat/i.test(t) ? 'nocd' : /dealt to and dealt by/i.test(t) ? 'nocdt' : /defending/i.test(t) ? 'defm' : /can't be attacked/i.test(t) ? 'noatk' : /prevent 1/i.test(t) ? 'prev1' : 'nord';
    const v = m[4] ? sgn(m[4]) : 0; return { k: 'mark', mk, v, w: m[2] || '', other: m[1] === 'another', harm: ['nocd', 'nocdt', 'nord'].includes(mk) || (mk === 'defm' && v > 0), txt: m[0].trim(), pre: '', rest: end(m) }; }
  if ((m = R(`choose (an?|another) ${UW}unit\\.\\s*While this unit is in play, the chosen unit gets ([+\\-–]\\d+)\\/([+\\-–]\\d+)(?: and gains (\\w+))?\\.?`))) return { k: 'bond', w: m[2] || '', other: m[1] === 'another', p: sgn(m[3]), h: sgn(m[4]), kw: m[5] || '', harm: sgn(m[3]) < 0, txt: m[0].trim(), pre: '', rest: end(m) };
  if ((m = R(`choose an aspect\\.\\s*Give each (enemy |friendly )?unit with that aspect ([+\\-–]\\d+)\\/([+\\-–]\\d+) for this phase\\.?`))) return { k: 'aspbuff', side: (m[1] || '').trim(), p: sgn(m[2]), h: sgn(m[3]), txt: m[0].trim(), pre: '', rest: end(m) };
  if ((m = R(`choose an? ${UW}unit\\.\\s*(?:You may )?deal (\\d+) damage to it for each (friendly unit|damage on this unit)\\.?`))) return { k: 'dmg', n: 0, nfn: 'cnt', per: +m[2], nq: m[3], w: m[1] || '', harm: true, txt: m[0].trim(), pre: '', rest: end(m) };
  if ((m = R(`choose (an?|another) ${UW}unit\\.\\s*(?:If you do,\\s*)?give an Advantage token to it for each other friendly unit\\.?`))) return { k: 'adv', n: 1, perOther: true, w: m[2] || '', other: m[1] === 'another', txt: m[0].trim(), pre: '', rest: end(m) };
  if ((m = R(`choose a friendly unit\\.\\s*If it has Sentinel, give an Experience token to it\\.\\s*Otherwise, it gains Sentinel for this phase\\.?`))) return { k: 'sentexp', w: 'friendly ', txt: m[0].trim(), pre: '', rest: end(m) };
  if ((m = R(`choose an? ${UW}unit\\.\\s*Each friendly (\\w+) unit in the same arena deals damage equal to its power to that unit\\.?`))) return { k: 'focus', w: m[1] || '', tr: m[2], harm: true, txt: m[0].trim(), pre: '', rest: end(m) };
  if ((m = R(`choose an? ${UW}unit(?: that costs (\\d+) or less)?\\.\\s*Return it and each enemy non-leader unit with the same name as it to their owners' hands\\.?`))) return { k: 'clearname', w: m[1] || '', ...(m[2] ? { flt: { cost: [+m[2], 'less'] } } : {}), harm: true, txt: m[0].trim(), pre: '', rest: end(m) };
  if ((m = R(`choose an opponent\\.\\s*Defeat each unit that player controls\\.?`))) return { k: 'oppact', act: 'wipe', txt: m[0].trim(), pre: '', rest: end(m) };
  return null; }
function readExtra(body) { let m;
  { const b = String(body || '').replace(/[’]/g, "'"); const R2 = re => b.match(re); const rest = m => b.slice(m.index + m[0].length); const E = (o, m) => ({ ...o, txt: m[0].trim(), pre: '', rest: rest(m) });
    if ((m = R2(/^\s*name a card\.\s*while this unit is in play, each non-leader card an opponent owns with that name, including those not in play, loses all abilities\s*(?:\([^)]*\))?\.?/i))) return E({ k: 'namecard', mode: 'noab' }, m);
    if ((m = R2(/^\s*name a card\.\s*while this unit is in play, opponents can't play (?:the named card|cards with that name)\.?/i))) return E({ k: 'namecard', mode: 'noplay' }, m);
    if ((m = R2(/^\s*name a card\.\s*cards with that name can't be played this phase\.?/i))) return E({ k: 'namecard', mode: 'jam' }, m);
    if ((m = R2(/^\s*look at an opponent's hand, then name a card\.\s*while this unit is in play, each card with that name costs\s*\{cost_(\d+)\}\s*more for your opponents to play\.?/i))) return E({ k: 'namecard', mode: 'tax', n: +m[1], look: true }, m);
    if ((m = R2(/^\s*name a card\.\s*(?:an opponent reveals their hand and discards a card with that name from it|look at an opponent's hand and discard a card with that name from it)\.?/i))) return E({ k: 'namecard', mode: 'handdisc', look: /look at/i.test(m[0]) }, m);
    if ((m = R2(/^\s*name a card\.\s*the defending player reveals their hand\.\s*for each card in their hand with that name, create a spy token\.?/i))) return E({ k: 'namecard', mode: 'spy' }, m);
    if ((m = R2(/^\s*name a card, then an opponent reveals their hand\.\s*for each card with that name in their hand, give an experience token to this unit\.?/i))) return E({ k: 'namecard', mode: 'xp' }, m);
    if ((m = R2(/^\s*name a card, then discard the top card of the defending player's deck\.\s*if a card with that name is discarded, this unit gets \+(\d+)\/\+0 for this attack\.?/i))) return E({ k: 'namecard', mode: 'zuck', n: +m[1] }, m);
    if ((m = R2(/^\s*(?:you may )?look at an opponent's hand\.\s*you may discard a card from it\.\s*if you do, (?:they|that player) draws? a card\.?/i))) return E({ k: 'handlook', may: true, redraw: true }, m);
    if ((m = R2(/^\s*look at an opponent's hand and discard a card from it\.\s*if you do, they draw a card\.(?:\s*if the discarded card is a unit, for this phase you may play it from their discard pile, ignoring its aspect penalties\.)?/i))) return E({ k: 'handlook', redraw: true, talzin: /aspect penalties/i.test(m[0]) }, m);
    if ((m = R2(/^\s*exhaust an enemy unit\.\s*if you do, look at its controller's hand and discard a card from it that shares an aspect with that unit\.?/i))) return E({ k: 'hfq', harm: true }, m);
    if ((m = R2(/^\s*look at an opponent's hand\.\s*then, choose a non-leader unit that opponent controls that costs (\d+) or less and return it to its owner's hand\.?/i))) return E({ k: 'beguile', lim: +m[1] }, m);
    if ((m = R2(/^\s*each player reveals their hand\.\s*in player order, each player discards a card from the hand of the player to their right\.\s*then, each player draws a card\.?/i))) return E({ k: 'revint' }, m);
    if ((m = R2(/^\s*(?:you may )?discard 2 cards named ([^.]+?) from your hand\.\s*if you do, this unit gets \+(\d+)\/\+0 and gains overwhelm for this attack\.?/i))) return E({ k: 'keeper', nm: m[1].trim(), n: +m[2] }, m);
    if ((m = R2(/^\s*(?:you may )?defeat a friendly ([A-Z][\w-]*) unit not named ([^.]+?)\.\s*then, you may play that unit from your discard pile for free\.?/i))) return E({ k: 'daka', tr: m[1], nm: m[2].trim() }, m);
    if ((m = R2(/^\s*choose a non-vehicle unit in your discard pile not named ([^.]+?)\.\s*for this phase, you may play that unit from your discard pile\.\s*it costs\s*\{cost_(\d+)\}\s*less\.?/i))) return E({ k: 'boga', nm: m[1].trim(), disc: +m[2] }, m);
    if ((m = R2(/^\s*for each upgrade on attached unit not named advantage\s*(?:\(including this one\))?,\s*give an advantage token to attached unit\.?/i))) return E({ k: 'unfett' }, m); }
  { const b = String(body || '').replace(/[’]/g, "'").replace(/–/g, '-'); const R2 = re => b.match(re); const rest = m => b.slice(m.index + m[0].length); const E = (o, m) => ({ ...o, txt: m[0].trim(), pre: '', rest: rest(m) });
    if ((m = R2(/^\s*(?:you may )?reveal a resource you control\.\s*if it shares a name with a friendly\s*\{?unique\}?\s*unit, return the resource to its owner's hand and resource the top card of your deck\.?/i))) return E({ k: 'huntres' }, m);
    if ((m = R2(/^\s*reveal the top 4 cards of your deck\.\s*an opponent discards 2 of them\.\s*draw 1 of the remaining cards and discard the other\.?/i))) return E({ k: 'trench4' }, m);
    if ((m = R2(/^\s*(?:you may )?reveal the top card of any player's deck\.\s*exhaust a unit that costs the same as or less than the revealed card\.?/i))) return E({ k: 'thrawnrev' }, m);
    if ((m = R2(/^\s*put (the top card of your deck|a card from your hand) into play as a resource and ready it\.\s*at the start of the next action phase, defeat a resource you control\.?/i))) return E({ k: 'hanres', from: /hand/i.test(m[1]) ? 'hand' : 'top' }, m);
    if ((m = R2(/^\s*reveal the top card of your deck, then attack with a unit\.\s*if the revealed card and that unit have different odd costs, that unit gets \+1\/\+0 for this attack\.?/i))) return E({ k: 'hanrev' }, m);
    if ((m = R2(/^\s*look at all of an opponent's resources\.\s*you may play 1 of those cards for free\.\s*if you do, that opponent resources the top card of their deck\.?/i))) return E({ k: 'tearres' }, m);
    if ((m = R2(/^\s*play the top card of your deck\s*(?:\(paying its cost\))?\s*\.?/i))) return E({ k: 'topplay', disc: 0, nodisc: true }, m);
    if ((m = R2(/^\s*look at the top card of your deck\.\s*either draw that card or discard it and heal (\d+) damage from your base\.?/i))) return E({ k: 'rwalk', n: +m[1] }, m);
    if ((m = R2(/^\s*resource the top card of your deck\.\s*ready each card resourced this way\.?/i))) return E({ k: 'restop1', ready: true }, m);
    if ((m = R2(/^\s*resource this event and the top card of your deck\.?/i))) return E({ k: 'stockpile' }, m);
    if ((m = R2(/^\s*reveal the top (\d+) cards of your deck\.\s*for each\s*\{(\w+)\}\s*card revealed this way, deal (\d+) damage to an enemy base\.\s*you may discard any of the revealed cards and put the rest back on top(?: of your deck)? in any order\.?/i))) return E({ k: 'cause', n: +m[1], asp: m[2], d: +m[3] }, m);
    if ((m = R2(/^\s*choose a number, then look at the top card of your deck\.\s*if its cost is the chosen number, you may reveal and draw it\.?\s*(?:\([^)]*\))?/i))) return E({ k: 'c3po' }, m);
    if ((m = R2(/^\s*look at the top card of your deck\.\s*you may use the force\s*(?:\([^)]*\))?\s*\.\s*if you do, play that card\.\s*it costs\s*\{cost_(\d+)\}\s*less\.?/i))) return E({ k: 'foresee', disc: +m[1] }, m);
    if ((m = R2(/^\s*(?:you may )?return a resource you control to its owner's hand\.?/i))) return E({ k: 'resret' }, m);
    if ((m = R2(/^\s*(?:if this unit survived, )?reveal the top card of a deck, then choose a player\.\s*they may play the revealed card for free\.\s*if they do, a different player creates credit tokens equal to that card's cost\.?/i))) return E({ k: 'verm', surv: /survived/i.test(m[0]) }, m);
    if ((m = R2(/^\s*(?:you may )?reveal the top (\d+) cards of a deck\.\s*if you do, you may exhaust a unit that shares a trait with one of those cards\.\s*put those cards on the bottom of that deck in (any|a random) order\.?/i))) return E({ k: 'slicer', n: +m[1], rnd: /random/i.test(m[2]) }, m);
    if ((m = R2(/^\s*reveal the top card of your deck and an opponent's deck\.\s*for each card that costs (\d+) or more revealed this way, this unit gets -(\d+)\/-(\d+) for this phase\.?/i))) return E({ k: 'therm', c: +m[1], p: +m[2], h: +m[3] }, m);
    if ((m = R2(/^\s*choose a unit\.\s*one at a time, reveal cards from your deck until you choose to stop or have revealed (\d+) cards\.\s*if the combined cost of the revealed cards is (\d+) or less, deal that much damage to the chosen unit\.\s*put the revealed cards on the bottom of your deck in a random order\.?/i))) return E({ k: 'cocky', max: +m[1], lim: +m[2], harm: true }, m);
    if ((m = R2(/^\s*look at (\d+) enemy resources\.\s*you may defeat 1 of them\.\s*if you do, its controller puts the top card of their deck into play as a resource and readies it\.?/i))) return E({ k: 'elia', n: +m[1] }, m); }
  { const b = String(body || '').replace(/[’]/g, "'").replace(/[“”]/g, '"'); const R2 = re => b.match(re); const rest = m => b.slice(m.index + m[0].length);
    // "… unless its controller …": the controller of the chosen unit decides
    if ((m = R2(/^\s*(?:you may )?(?:choose an? ((?:enemy |friendly |non-leader |ground |space )*)unit\.\s*)?(deal (\d+) damage to|exhaust|return) (that unit|an? ((?:enemy |friendly |non-leader |ground |space |ready )*)unit)(?: to its owner's hand)? unless its controller (discards a card from their hand|pays\s*\{cost_(\d+)\}|says "no\."(?:\s*If they do, draw (\d+) cards?\.)?|says, "It could be worse\."(?:\s*If they do, you may play a card named It's Worse from your hand or resources for free\.)?)\.?/i))) {
      const act = /^deal/i.test(m[2]) ? 'dmg' : /^exhaust/i.test(m[2]) ? 'exh' : 'bounce'; const alt = /discards/i.test(m[6]) ? 'disc' : /pays/i.test(m[6]) ? 'pay' : /worse/i.test(m[6]) ? 'worse' : 'no';
      return { k: 'unless', act, n: +(m[3] || 0), alt, pay: +(m[7] || 0), drw: +(m[8] || 0), w: (m[1] || m[5] || '').trim(), harm: act !== 'bounce' || true, txt: m[0].trim(), pre: '', rest: rest(m) }; }
    if ((m = R2(/^\s*(?:you may )?choose an opponent\.\s*they choose a unit they control\.\s*deal (\d+) damage to it\.?/i))) return { k: 'oppch', n: +m[1], txt: m[0].trim(), pre: '', rest: rest(m) };
    if ((m = R2(/^\s*for each player, deal (\d+) damage to a unit that player controls\.?/i))) return { k: 'perpldmg', n: +m[1], txt: m[0].trim(), pre: '', rest: rest(m) };
    if ((m = R2(/^\s*each player may return a non-leader unit to its owner's hand\.\s*then, defeat all non-leader units\.?/i))) return { k: 'eachch', nl: true, act: 'bouncewipe', may: true, n: 0, txt: m[0].trim(), pre: '', rest: rest(m) };
    if ((m = R2(/^\s*each player with (\d+) or more cards in their hand discards (a|\d+) cards? from their hand\.?/i))) return { k: 'eachdisc', min: +m[1], n: num(m[2]), txt: m[0].trim(), pre: '', rest: rest(m) };
    if ((m = R2(/^\s*each player discards all but (\d+) cards\s*(?:\(of their choice\)\s*)?from their hand\.?/i))) return { k: 'eachdisc', keep: +m[1], txt: m[0].trim(), pre: '', rest: rest(m) };
    if ((m = R2(/^\s*(?:you may )?choose an opponent and (disclose[^.(]*?)\s*(?:\([^)]*\))?\s*\.\s*If you do, that opponent (discards \d+ cards? from their hand)\.?/i))) { const e = readFx0(`${m[1].charAt(0).toUpperCase() + m[1].slice(1)}. If you do, an opponent ${m[2]}.`); if (e) return { ...e, txt: m[0].trim(), rest: rest(m) }; }
    if ((m = R2(/^\s*choose up to 2 non-leader units\.\s*an opponent chooses 1 of those units\.\s*return that unit to its owner's hand and put the other on the bottom of its owner's deck\.?/i))) return { k: 'ihnc', txt: m[0].trim(), pre: '', rest: rest(m) };
    if ((m = R2(/^\s*choose a ready non-leader unit controlled by each player\.\s*if you do, each player takes control of the chosen unit controlled by the player to their right\.\s*at the start of the regroup phase, each player takes control of each unit they own that was chosen for this ability\.?/i))) return { k: 'impro', txt: m[0].trim(), pre: '', rest: rest(m) };
    if ((m = R2(/^\s*an opponent chooses one:\s*\n?\s*(?:•\s*)?([^\n]+?)\s*\n\s*(?:•\s*)?([\s\S]+)$/i))) return { k: 'oppchoose', o1: m[1].trim(), o2: m[2].trim().split(/\n/)[0], txt: m[0].trim(), pre: '', rest: '' };
    if ((m = R2(/^\s*take control of this unit\.\s*any player may use this ability\.?/i))) return { k: 'takeself', txt: m[0].trim(), pre: '', rest: rest(m) }; }
  { const b = String(body || '').replace(/[’]/g, "'");
    if ((m = b.match(/^\s*look at the top card of your deck\.\s*you may play it\.\s*it costs\s*\{cost_(\d+)\}\s*less\.(\s*if your base has (\d+) or less remaining HP, you may play it for free instead\.|\s*if you don't, you may discard it\.)?/i))) return { k: 'topplay', disc: +m[1], nodisc: !/discard/i.test(m[2] || ''), freeHP: m[3] ? +m[3] : null, txt: m[0].trim(), pre: '', rest: b.slice(m.index + m[0].length) };
    if ((m = b.match(/^\s*look at the top card of your deck\.\s*if it costs (\d+) or less, you may play it for free\.?/i))) return { k: 'topplay', disc: 99, maxc: +m[1], nodisc: true, txt: m[0].trim(), pre: '', rest: b.slice(m.index + m[0].length) }; }
  { const b = String(body || '').replace(/[’]/g, "'").replace(/\s*\([^)]*\)/g, '');
    if ((m = b.match(/^\s*choose an opponent\.\s*they shuffle their discard pile and put it on the bottom of their deck\.?/i))) return { k: 'shufdisc', txt: m[0].trim(), pre: '', rest: b.slice(m.index + m[0].length) };
    if ((m = b.match(/^\s*bases can't be healed for this phase\.?/i))) return { k: 'nobheal', txt: m[0].trim(), pre: '', rest: b.slice(m.index + m[0].length) };
    if ((m = b.match(/^\s*(?:you may )?the next unit you play this phase gains ([A-Z][a-z]+(?: \d+)?(?:,? (?:and )?[A-Z][a-z]+(?: \d+)?)*) for this phase\.?/i))) return { k: 'nextkw', kws: m[1].replace(/,? and /g, ', '), txt: m[0].trim(), pre: '', rest: b.slice(m.index + m[0].length) };
    if ((m = b.match(/^\s*(?:you may )?choose (an? (?:[\w{}-]+ )*?unit)(?: and|\.) give (it|(?:an?|\d+) (?:Experience|Shield) tokens? to it|[+\-–]\d+\/[+\-–]\d+ for this phase)(?: and give it ([+\-–]\d+\/[+\-–]\d+) for this phase)?(?: (\+\d+\/\+\d+) for this phase)?\.?/i))) { let g = m[2]; if (/^it$/i.test(g) && m[4]) g = m[4] + ' for this phase'; if (!/^it$/i.test(g)) { const t2 = /to it$/i.test(g) ? `Give ${g.replace(/ to it$/i, '')} to ${m[1]}.` : `Give ${m[1]} ${g}.`; const e = readFx0(t2); if (e && !/\S/.test(e.pre || '')) return { ...e, txt: m[0].trim(), rest: b.slice(m.index + m[0].length) }; } }
    if ((m = b.match(/^\s*(?:you may )?look at an opponent's hand\.?$/i))) return { k: 'peekhand', txt: m[0].trim(), pre: '', rest: '' };
    if ((m = b.match(/^\s*(?:you may )?put a card from your hand on (?:the )?(top|bottom|top or bottom) of your deck\.?/i))) return { k: 'handtuck', where: m[1].toLowerCase(), txt: m[0].trim(), pre: '', rest: b.slice(m.index + m[0].length) };
    if ((m = b.match(/^\s*choose up to (\d+) (cards|units) in (?:a|your) discard pile\.\s*put them on the bottom of (?:their owner's|your) deck in a random order(?: and create that many ([\w -]+?) tokens)?\.?/i))) return { k: 'restock', n: +m[1], t: m[2].toLowerCase(), any: /in a discard/i.test(m[0]), tok: m[3] || null, txt: m[0].trim(), pre: '', rest: b.slice(m.index + m[0].length) };
    if ((m = b.match(/^\s*each player chooses an? ((?:non-leader )?)unit they control\.\s*(defeat those units|deal (\d+) damage to each chosen unit|deal (\d+) damage to each unit not chosen this way)\.?/i))) return { k: 'eachch', nl: !!m[1], act: /^defeat/i.test(m[2]) ? 'defeat' : m[3] ? 'dmg' : 'dmgnot', n: +(m[3] || m[4] || 0), txt: m[0].trim(), pre: '', rest: b.slice(m.index + m[0].length) }; }
  { const b = String(body || '').replace(/[’]/g, "'"); if ((m = b.match(/^\s*(?:you may )?deal damage to (an? ((?:enemy |friendly |ground |space |non-leader |other )*)unit( or base)?|your base|a base) equal to (?:the number of )?([^.]+?)\.(?!\d)/i)) && !/divided/i.test(m[4]) && cntOk(m[4])) {
    if (/base$/i.test(m[1]) && !m[3]) return { k: 'dmgbase', who: /your/i.test(m[1]) ? 'your' : 'a', n: 0, nfn: 'cnt', nq: m[4], txt: m[0].trim(), pre: '', rest: b.slice(m.index + m[0].length) };
    return { k: 'dmg', n: 0, nfn: 'cnt', nq: m[4], w: m[2] || '', orBase: !!m[3], harm: !/friendly/i.test(m[2] || ''), txt: m[0].trim(), pre: '', rest: b.slice(m.index + m[0].length) }; }
    if ((m = b.match(/^\s*(?:you may )?give (an?|\d+) (Experience|Shield) tokens? and (an?|\d+) (Experience|Shield) tokens? to (an? ((?:enemy |friendly |other |ground |space |non-leader |non-Vehicle |(?:non-)?\{\w+\}\s*)*)unit(?: that costs (\d+) or less)?|it|this unit)\.?/i))) { const cnt = { exp: 0, sh: 0 }; cnt[/exp/i.test(m[2]) ? 'exp' : 'sh'] += num(m[1]); cnt[/exp/i.test(m[4]) ? 'exp' : 'sh'] += num(m[3]); return { k: /this unit/i.test(m[5]) ? 'tokmixs' : 'tokmix', xp: cnt.exp, sh: cnt.sh, w: m[6] || '', lim: m[7] ? +m[7] : null, self: /this unit/i.test(m[5]), ref: /^it$/i.test(m[5]), harm: false, txt: m[0].trim(), pre: '', rest: b.slice(m.index + m[0].length) }; }
    if ((m = b.match(/^\s*heal all damage from each ((?:friendly |enemy |other |ground |space )*)unit\.?/i))) return { k: 'healall', w: m[1].trim(), txt: m[0].trim(), pre: '', rest: b.slice(m.index + m[0].length) };
    if ((m = b.match(/^\s*deal (\d+) damage to a random ((?:enemy |friendly |ground |space |non-leader )*)unit\.?/i))) return { k: 'rnddmg', n: +m[1], w: m[2].trim(), txt: m[0].trim(), pre: '', rest: b.slice(m.index + m[0].length) };
    if ((m = b.match(/^\s*give an Experience token to the (?:(friendly) )?unit with the most power(?: among (friendly|enemy)\s*((?:\{\w+\}\s*|[A-Z][\w-]* )*)units)?\.?/i))) return { k: 'mostexp', w: ((m[1] || m[2] || '') + ' ' + (m[3] || '')).trim(), txt: m[0].trim(), pre: '', rest: b.slice(m.index + m[0].length) }; }
  { const b = String(body || '').replace(/[’]/g, "'"); if ((m = b.match(/^\s*(?:you may )?(defeat|exhaust|return) (?:any number of|up to 99) ((?:friendly |enemy |other |non-leader |non-unique |ready |exhausted |damaged |ground |space |(?:non-)?\{\w+\}\s*|(?:non-)?[A-Z][\w-]* )*?)(units?|tokens?|resources?)( you own but don't control| with a total of (\d+) or less remaining HP)?(?: to their owners' hands)?\.?/i))) return { k: 'anyn', act: m[1].toLowerCase(), w: m[2].trim(), what: m[3].toLowerCase().replace(/s$/, ''), owned: /own but/i.test(m[4] || ''), hp: m[5] ? +m[5] : null, txt: m[0].trim(), pre: '', rest: b.slice(m.index + m[0].length) }; }
  { const b = String(body || '').replace(/[’]/g, "'").replace(/\b(non-[\w]+), (non-[\w]+)\b/g, '$1 $2');
    if ((m = b.match(/^\s*(?:you may )?return (up to (\d+)|an?|any number of) ((?:non-unique |unique |non-leader |(?:non-)?\{\w+\}\s*|[A-Z][\w-]* )*)(unit|event|upgrade|card)s?(?: that costs (\d+) or less)? from (your|a) discard pile to (?:your|its owner's|their owners') hands?\.?/i))) return { k: 'recur', t: m[4].toLowerCase(), w: m[3].trim(), lim: m[5] ? +m[5] : null, max: m[2] ? +m[2] : /any number/i.test(m[1]) ? 99 : 1, any: m[6].toLowerCase() === 'a', txt: m[0].trim(), pre: '', rest: b.slice(m.index + m[0].length) };
    if ((m = b.match(/^\s*(?:you may )?put (?:an?|another) ((?:non-unique |unique |non-leader |(?:non-)?\{\w+\}\s*|[A-Z][\w-]* )*)(unit|event|upgrade|card) (?:in|from) (your|a) discard pile on (top|the bottom) of (?:your|its owner's) deck\.?/i))) return { k: 'dtuck', t: m[2].toLowerCase(), w: m[1].trim(), any: m[3].toLowerCase() === 'a', top: m[4].toLowerCase() === 'top', may: /^\s*you may/i.test(b), txt: m[0].trim(), pre: '', rest: b.slice(m.index + m[0].length) };
    if ((m = b.match(/^\s*(?:you may )?return each ((?:non-leader |friendly |enemy |ground |space |non-unique )*)unit to its owner's hand\.?/i))) return { k: 'bounceall', w: m[1].trim(), txt: m[0].trim(), pre: '', rest: b.slice(m.index + m[0].length) }; }
  if ((m = body.match(/^\s*(?:you may )?look at the top (card|(\d+|two|three) cards) of (your|a|that player's) deck\.\s*(?:(?:You may )?put (?:it|any number of them) on the bottom of (?:your|that|its owner's) deck(?: and the rest on top(?: in any order)?)?|(?:You may )?discard (it|1 of them)(?:\.\s*Put the rest back on top in any order)?)\.?/i))) {
    const n = m[2] ? num(m[2]) : 1; return { k: /discard/i.test(m[0]) ? 'scrydisc' : 'scry', n, who: m[3].toLowerCase() === 'your' ? 'own' : 'any', txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) }; }
  if ((m = body.match(/^\s*look at the top card of each player's deck\.?/i))) return { k: 'peek', txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/^\s*Reveal the top (\d+|two|three) cards of your deck\.\s*Draw an? (unit|card|event|upgrade) revealed this way, then discard the other revealed cards\.?/i))) return { k: 'revdraw', n: num(m[1]), t: m[2].toLowerCase(), txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/^\s*(?:you may )?reveal the top card of your deck\.(?=\s*If )/i))) return { k: 'revtop', txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) };
  { const r = readChosen(body); if (r) return r; }
  if ((m = body.match(/^\s*(?:you may )?(?:it gains|give it) ((?:(?:Ambush|Grit|Hidden|Overwhelm|Saboteur|Sentinel|Shielded|Raid \d+|Restore \d+|Exploit \d+)(?:,? (?:and )?|\s+)?)+)for this phase\.?/i))) return { k: 'kwref', ref: true, kws: m[1].trim().replace(/,?\s*and\s*$/, ''), txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/^\s*(?:you may )?give (a|\d+|two) Weakness tokens? to (?:it|that unit)\.?/i))) return { k: 'weakref', ref: true, n: num(m[1]), harm: true, txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/^\s*(?:you may )?defeat (a|an|\d+) (?:friendly )?Credit tokens?\.\s*If you do,\s*/i))) return { k: 'credpay', n: num(m[1]), txt: m[0].trim(), pre: '', rest: ' ' + body.slice(m.index + m[0].length) };
  if ((m = body.match(/^\s*(?:you may )?defeat a resource you (?:own and )?control\.?/i))) return { k: 'defresnow', txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/^\s*(?:you may )?attack with (?:it|that unit|him|her)\.?(\s*During this attack, (?:she|he|it) deals (?:its )?combat damage before the defending unit\.?|, dealing combat damage first\.?)?/i))) return { k: 'attackwith', ref: true, ...(m[1] ? { firstIf: '*' } : {}), txt: m[0].trim(), self: false, other: false, w: '', aspects: [], traits: [], costLe: null, exOk: false, entered: false, noBase: false, then: '', after: '', gta: '', fap: 0, bonus: { p: 0, ow: false, sab: false, rs: 0 }, pre: '', rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(new RegExp(`^\\s*(?:you may )?take control of (an?|another) ${WORDS}unit(?: (?:that costs (\\d+) or less|with a Weakness token on it))?(?:,? (and ready it|then defeat it))?\\.?(\\s*(?:When this unit leaves play, that unit's owner takes control of (?:that unit|it)|At the start of the (?:next )?regroup phase, (?:its|that (?:token )?unit['’]s) owner takes control of it)\\.?)?`, 'i')))) {
    const flt = {}; if (m[3]) flt.cost = [+m[3], 'less']; if (/Weakness/i.test(m[0])) flt.weak = 1;
    return { k: 'steal', harm: true, other: m[1].toLowerCase() === 'another', w: m[2] || '', ...(Object.keys(flt).length ? { flt } : {}), then: (m[4] || '').toLowerCase(), back: m[5] ? (/leaves play/i.test(m[5]) ? 'leave' : 'regroup') : '', txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) }; }
  if ((m = body.match(/^\s*(?:you may )?create (a|an|one|two|three|\d+) Credit tokens?\.?/i))) return { k: 'credit', n: num(m[1]), txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/^\s*(?:you may )?use the Force\s*\.\s*If you (do|don['’]t),\s*/i))) return { k: 'useforce', dont: /n/i.test(m[1]), txt: m[0].trim(), pre: '', rest: ' ' + body.slice(m.index + m[0].length) };
  if ((m = body.match(/^\s*(?:you may )?give (an?|\d+|two|three) Advantage tokens? to (this unit|him|her|it|that unit|each other friendly unit|each friendly unit|(?:an?|another) ((?:friendly |enemy |other |ground |space |non-leader |\{\w+\}\s*|[A-Z][a-z]+ )*)unit)\.?/i))) {
    const who = m[2].toLowerCase(), n = num(m[1]); const e = { k: 'adv', n, txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) };
    if (/^(this unit|him|her)$/.test(who)) e.self = true; else if (/^(it|that unit)$/.test(who)) e.ref = true; else if (/^each/.test(who)) { e.each = true; e.w = 'friendly'; e.other = /other/.test(who); } else { e.w = m[3] || ''; e.other = /^another/.test(who); }
    return e; }
  if ((m = body.match(/^\s*(?:You may )?Deal (?:(\d+) indirect damage|indirect damage equal to (this unit's power|its power|the number of [^.]+?)|indirect damage) to (a player|the defending player|each opponent)( equal to the number of ([^.]+))?\.?(\s*If ([^,]+), deal (\d+) indirect damage instead\.?)?(\s*If a base is damaged this way, draw a card\.?)?/i))) {
    const q = m[5] || (/^the number of /i.test(m[2] || '') ? m[2].replace(/^the number of /i, '') : '');
    if (!q || cntOk(q)) return { k: 'indirect', n: +(m[1] || 0), pow: /power/i.test(m[2] || ''), nq: q, to: m[3].toLowerCase(), ifc: m[7] || '', ifn: +(m[8] || 0), drawb: !!m[9], harm: true, txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) }; }
  if ((m = body.match(/^\s*Discard (\d+) cards from the defending player['’]s deck\.\s*Deal unpreventable damage equal to the difference in the discarded cards['’] costs to this unit\.?/i))) return { k: 'trench', n: +m[1], txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/^\s*Resource the top card of your deck\.?/i))) return { k: 'restop1', txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/^\s*Ready (\d+|a) friendly resources?\.?/i))) return { k: 'readyres', n: m[1] === 'a' ? 1 : +m[1], txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/^\s*(?:Choose a unit\.\s*)?For this phase, it gains:?\s*[“"]Bounty\s*[—–-]\s*([^”"]+)[”"]\.?/i))) return { k: 'gbounty', body: m[1].trim(), txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/^\s*If you own this unit, play it from your discard pile for free and give an Experience token to it\.?/i))) return { k: 'breplay', txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/^\s*Play this unit from its owner['’]s discard pile or from capture for free \(?under your control\)?\.\s*It enters play ready\.\s*At the start of the regroup phase, defeat it\.?/i))) return { k: 'bsteal', txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/^\s*(you may )?(?:If this card is a unit, )?(Flip this leader and attach (?:him|her|it)|attach (?:this unit|it|him|her)|Attach this upgrade) (?:as an upgrade )?to (a friendly |an enemy |a |an )?((?:Fighter or Transport |Vehicle )?unit|The Ghost)( without a Pilot on it)?\.?(\s*Take control of that unit\.?)?/i))) {
    const who = /friendly/i.test(m[3] || '') ? 'friendly' : /enemy/i.test(m[3] || '') ? 'enemy' : 'any';
    return { k: 'selfpilot', txt: m[0].trim(), may: !!m[1], lead: /^Flip/i.test(m[2]), who, trs: /Fighter or Transport/i.test(m[4]) ? ['Fighter', 'Transport'] : [], named: /The Ghost/i.test(m[4]) ? 'The Ghost' : null, noPilot: !!m[5], take: !!m[6], pre: '', rest: body.slice(m.index + m[0].length) }; }
  if ((m = body.match(/^\s*(?:Choose )?(an? |up to (\d+) )?((?:friendly |enemy )?)units?\.?\s*(?:It|Those units)? ?loses? all abilities for this (round|phase)\.?(?:\s*If it costs (\d+) or less, defeat it\.?)?/i)) && /loses? all abilities/i.test(m[0])) return { k: 'noab', txt: m[0].trim(), w: m[3] || '', n: m[2] ? +m[2] : 1, until: m[4].toLowerCase(), defLe: m[5] ? +m[5] : null, pre: '', rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/^\s*Take an extra action after this one\.?/i))) return { k: 'xact', txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/^\s*(?:In player order, )?each opponent may heal (\d+) damage from their base\.\s*For each player that does, give (\d+) Experience tokens? to a unit\.?/i))) return { k: 'oppmay', heal: +m[1], xp: +m[2], txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/^\s*(?:If this unit is attacking a unit, )?(?:you may )?give this unit \+(\d+)\/\+0 for this attack\.\s*If you do, defeat this unit after completing this attack\.?/i))) return { k: 'hammer', ap: +m[1], txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/^\s*(you may )?play an?\s*((?:\{\w+\}\s*)?(?:(?:non-)?[A-Z][a-z]+ )*)(unit|upgrade|card)( that was defeated this phase)? from your discard pile\.\s*It costs\s*\{cost_(\d+)\}\s*less\.?(?:\s*If it['’]s an? (\w+) unit, it costs\s*\{cost_(\d+)\}\s*less instead\.?)?/i))) {
    const xr = readRiders(body.slice(m.index + m[0].length)); const end = m.index + m[0].length + xr.used;
    return { k: 'dplay', txt: body.slice(m.index, end).trim(), may: !!m[1], w: m[2].trim(), t: m[3].toLowerCase(), dtp: !!m[4], n: +m[5], alt: m[6] ? { tr: m[6], n: +m[7] } : null, riders: xr.r, pre: '', rest: body.slice(end) }; }
  if ((m = body.match(/^\s*(?:you may )?resource a card from your hand and ready it\.\s*If you do, defeat that many friendly resources at the start of the regroup phase\.?/i))) return { k: 'resready', txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/^\s*Defeat (a|\d+) friendly resources?\.?/i))) return { k: 'defres1', n: m[1] === 'a' ? 1 : +m[1], txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/^\s*The Force is with you(?:\s*\(create your Force token\))?\.?/i))) return { k: 'forceon', txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/^\s*Return a friendly resource to its owner['’]s hand\.?/i))) return { k: 'resret', txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/^\s*(defeat|return) (an?|all) ((?:(?:non-)?unique |(?:non-)?\{\w+\}\s*|friendly |enemy )*)upgrades?(?: that costs (\d+) or less)?( on a unit)?(?: to (?:its|their) owner['’]s hand)?\.?/i)) && !/^\s*\S+ \S+ [^.]*? on it\b/i.test(body.slice(0, m[0].length + 6))) {
    const all = /^all$/i.test(m[2]); if (all && !m[5]) return null;
    return { k: all ? 'upgall' : 'upg', how: m[1].toLowerCase(), w: m[3].trim().toLowerCase(), lim: m[4] ? +m[4] : null, harm: true, txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) }; }
  if ((m = body.match(/^\s*Choose a unit\.\s*If it has more different keywords than it has Experience tokens on it, give an Experience token to it and deal (\d+) damage to it\.?/i))) return { k: 'kwxp', n: +m[1], txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) };
  const RX = (mm, o) => ({ txt: mm[0].trim(), pre: '', rest: body.slice(mm.index + mm[0].length), ...o });
  if ((m = body.match(/^\s*Deal (\d+) damage to the defending unit\. If this unit is upgraded, deal (\d+) damage to the defending unit instead\.?/i))) return RX(m, { k: 'dmgdef', n: +m[1], n2: +m[2], ifup: true });
  if ((m = body.match(/^\s*Deal (\d+) damage to the (?:defending unit|defender)( or (?:to )?a base)?\.?/i))) return m[2] ? RX(m, { k: 'dmg', n: +m[1], w: 'defub', harm: true }) : RX(m, { k: 'dmgdef', n: +m[1] });
  if ((m = body.match(/^\s*Deal 1 damage to the defending unit for each different cost among cards in your discard pile\.?/i))) return RX(m, { k: 'dmgdef', n: 1, nfn: 'disccost' });
  if ((m = body.match(/^\s*Exhaust the (?:defending unit|defender)(?: and deal (\d+) damage to it)?\.?[”"]?/i))) return RX(m, { k: 'exhdef', n: m[1] ? +m[1] : 0 });
  if ((m = body.match(/^\s*Defeat all upgrades on the defending unit\.?/i))) return RX(m, { k: 'defups' });
  if ((m = body.match(/^\s*(?:The defending unit|it) gets [–-](\d+)\/[–-]0 for this attack\.?[”"]?/i))) return RX(m, { k: 'atkmod', dp: -m[1] });
  if ((m = body.match(/^\s*(?:this unit gets|give this unit) \+(\d+)\/\+0( and gains Overwhelm)? for this attack( for each damaged unit the defending player controls)?( and deals combat damage before the defending unit)?\.?/i))) return RX(m, { k: 'atkmod', ap: +m[1], ow: !!m[2], perdmg: !!m[3], first: !!m[4] });
  if ((m = body.match(/^\s*Prevent all combat damage that would be dealt to this unit for this attack\.?/i))) return RX(m, { k: 'atkmod', nodmg: true });
  if ((m = body.match(/^\s*Choose an? (enemy |friendly )?unit\.\s*Deal (\d+) damage to it for each friendly ([A-Za-z]+) unit\.?/i))) return { k: 'dmg', n: 0, per: +m[2], nfn: 'pertr', ptr: m[3], w: (m[1] || ''), harm: true, txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/^\s*attack an enemy unit with it\.?/i))) return { k: 'attackwith', txt: m[0].trim(), self: true, other: false, w: '', aspects: [], traits: [], costLe: null, exOk: true, noBase: true, bonus: { p: 0, ow: false, sab: false, rs: 0 }, pre: '', rest: body.slice(m.index + m[0].length) };
  // "An opponent deals 1 damage to a unit." / "heals 1 damage from their base" / "creates a Beast token" / "takes control of this unit"
  if ((m = body.match(/^\s*(?:you may have )?an opponent (deals|heals|creates|draws|takes control of this unit)\b([^.]*)\.?/i))) {
    const v = m[1].toLowerCase(); let sub = null;
    if (v === 'deals') sub = 'Deal' + m[2]; else if (v === 'heals') sub = ('Heal' + m[2]).replace(/\btheir\b/gi, 'your'); else if (v === 'creates') sub = 'Create' + m[2]; else if (v === 'draws') sub = 'Draw' + m[2];
    return { k: 'oppdo', ctl: /takes control/i.test(v), sub: sub ? sub.trim() + '.' : null, txt: m[0].trim().replace(/\.$/, ''), pre: '', rest: body.slice(m.index + m[0].length) }; }
  // "Pay {cost_2}. If you do, …"
  if ((m = body.match(/^\s*(?:you may )?pay\s*\{cost_(\d+)\}\.\s*If you do,\s*/i))) return { k: 'paycost', n: +m[1], txt: m[0].trim(), pre: '', rest: ' ' + body.slice(m.index + m[0].length) };
  // "This unit gains Sentinel for this phase."
  if ((m = body.match(/^\s*This unit gains ((?:Sentinel|Overwhelm|Grit|Saboteur|Ambush|Hidden|Raid \d+|Restore \d+)(?:(?:,| and) (?:Sentinel|Overwhelm|Grit|Saboteur|Ambush|Hidden|Raid \d+|Restore \d+))*) for this phase\.?/i))) return { k: 'kwself', kws: m[1].replace(/ and /g, ', '), txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) };
  // "Give an Experience token and a Shield token to this unit."
  if ((m = body.match(/^\s*Give an Experience token and a Shield token to this unit\.?/i))) return { k: 'xpshself', txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) };
  // "Deal 1 damage to each of any number of units." (the bot and the Apply button hit each enemy unit)
  if ((m = body.match(/^\s*Deal (\d+) damage to each of any number of units\.?/i))) return { k: 'dmg', n: +m[1], each: true, w: 'enemy ', harm: true, txt: m[0].trim(), note: 'Applied to each enemy unit', pre: '', rest: body.slice(m.index + m[0].length) };
  // "For each opponent, you may exhaust a unit / a resource that player controls."
  if ((m = body.match(/^\s*For each opponent, (?:you may )?exhaust an? (unit|resource) that player controls\.?/i))) return { k: 'peropp', what: m[1].toLowerCase(), txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) };
  // Ahsoka: "Look at the top card of your deck. You may play it, discard it, or leave it on top of your deck. If you play it, it costs 1 less."
  if ((m = body.match(/^\s*Look at the top card of your deck\.\s*You may play it(?:\s*\(paying its cost\))?\s*, discard it, or leave it on top of your deck\.(?:\s*If you play it, it costs\s*\{cost_(\d+)\}\s*less\.)?/i))) return { k: 'topplay', disc: m[1] ? +m[1] : 0, txt: m[0].trim(), pre: '', rest: body.slice(m.index + m[0].length) };
  return null; }
function oppHelpPick(A) { return opps(A).sort((a, b) => baseRem(a) - baseRem(b))[0]; }
function applyOppDo(A, e, o, srcName, src) {
  if (e.ctl) { if (src && inst(src) && ['ground', 'space'].includes(inst(src).z)) { setCard(src, { ctrl: o === src.split('-')[0] ? null : o }); announce(`${srcName}: ${seatName(o)} takes control of it`, [src]); } return; }
  if (!e.sub) return; announce(`${srcName}: ${seatName(A)} chooses ${seatName(o)}`);
  // Easy Prey: "An opponent creates a Beast token. Give a Weakness token to it." - the rest acts on what the opponent made, so it goes with their part
  const r = String(e.rest || '').trim(), withO = /^Create/.test(e.sub) && /^Give an? (?:Weakness|Shield|Experience) tokens? to (?:it|them)\b/i.test(r);
  if (withO) { const tk = readFx(e.sub); if (tk && tk.k === 'token' && tk.kind) { createToken(o, tk.kind, tk.n || 1); const ids = (GAME.meta.lgrp?.ids || []).filter(i => inst(i)); const wk = /Weakness/i.test(r);
      for (const i of ids) { const x = inst(i); if (wk) setCard(i, { mp: (x.mp || 0) - 1, mh: (x.mh || 0) - 1, wk: (x.wk || 0) + 1 }); else if (/Shield/i.test(r)) setCard(i, { sh: (x.sh || 0) + 1 }); else setCard(i, { xp: (x.xp || 0) + 1 }); }
      log(`${srcName}: ${seatName(o)}'s new token${ids.length > 1 ? 's get' : ' gets'} ${wk ? 'a Weakness token (-1/-1)' : /Shield/i.test(r) ? 'a Shield token' : 'an Experience token'}`); if (wk) sweepSoon(); return; } }
  fire([{ src, n: srcName, lab: `${seatName(o)} resolves`, body: withO ? e.sub + ' ' + r : e.sub }], o); if (r && !withO) fire([{ src, n: srcName, lab: 'Then', body: r }], A); }
function topPlay(A, e, choice, srcName, src) { const top = (GAME.seats[A].deck || [])[0]; if (!top) { announce(`${srcName}: ${seatName(A)}’s deck is empty`); return; }
  if (choice === 'discard') { moveTo(top, 'discard'); announce(`${srcName}: ${seatName(A)} discards ${cname(top)} from the top of their deck`); return; }
  if (choice === 'leave') { log(`${srcName}: ${seatName(A)} leaves the top card where it is`); return; }
  moveTo(top, 'hand'); if (e.disc) mp({ disc: { ['w' + nk()]: { s: A, n: e.disc, f: { iid: top }, left: 1, until: 'turn', k: phaseKey(), src: srcName, riders: {} } } });
  announce(`${srcName}: ${seatName(A)} takes ${cname(top)} from the top of their deck to play it now${e.disc >= 99 ? ' for free' : e.disc ? ` (it costs ${e.disc} less)` : ''}`, [top]); }
function aiTopPlay(A, e, srcName, src) { const top = (GAME.seats[A].deck || [])[0]; if (!top) return;
  const c = def(inst(top)); const cost = Math.max(0, costOf(A, c) - (e.disc || 0)); const out = []; moveTo(top, 'hand');
  try { playMoves(out, A, top, cost, readyPay(A).length, aiLevel()); } catch { }
  const best = out.filter(o => o.iid === top).sort((a, b) => b.v - a.v)[0];
  if (best && best.v >= 1.5) { log(`${srcName}: ${seatName(A)} plays the top card of their deck`); best.cost = cost; aiExec(A, best); return; }
  moveTo(top, 'deck'); if (keepVal(A, top) < 1.5 && !e.nodisc) topPlay(A, e, 'discard', srcName, src); else topPlay(A, e, 'leave', srcName, src); }
// conditions that aren't "If you control …": base damage, discard pile size, hand size, the defending unit …
function enteredUnits(sid) { const k = phaseKey(); return ctlUnits(sid).filter(u => u.x.ent === k || u.x.pr === GAME.meta.round && GAME.meta.phase === 'action'); }
function evalCond2(sid, c, src, pa) { let m; const lp = GAME.meta.lastpa && GAME.meta.lastpa.k === phaseKey() ? GAME.meta.lastpa : null, P = phT(), sx = src && inst(src);
  { const L = (k, s2) => ((P[k] || {})[s2 || sid] || []); c = String(c).replace(/[’]/g, "'").trim();
    if (/^you gave a token upgrade to a unit this phase$/i.test(c)) return L('tu').length > 0;
    if (/^there are (\d+) or more different aspects among friendly units$/i.test(c)) { const n = +c.match(/\d+/)[0]; return new Set(ctlUnits(sid).flatMap(u => def(u.x).as || [])).size >= n; }
    if (/^this unit wasn't defeated by combat damage$/i.test(c)) { const lp2 = GAME.meta.lastpa; return !(lp2 && lp2.k === phaseKey() && (lp2.a === src || lp2.t === src)); }
    if (/^this is the first time this unit has attacked this phase$/i.test(c)) return Object.values(P.at || {}).flat().filter(x => x && (x.iid === src || x === src)).length <= 1;
    if (/^it shares an aspect with your base$/i.test(c)) { const i = CREF && inst(CREF) && !['ground', 'space'].includes(inst(CREF).z) ? CREF : (GAME.meta.lastmill || [])[0]; const b = baseOf(sid); if (!i || !inst(i) || !b) return false; const ba = def(inst(b)).as || []; return (def(inst(i)).as || []).some(a => ba.includes(a)); }
    if (/^it's returned to your hand$/i.test(c)) return !!CREF && inst(CREF)?.z === 'hand' && CREF.split('-')[0] === sid;
    if (/^it survived$/i.test(c)) { if (sx && sx.z === 'up') return ['ground', 'space'].includes(inst(sx.at)?.z); return !!CREF && ['ground', 'space'].includes(inst(CREF)?.z); }
    if (/^it has 0 power and isn't a leader$/i.test(c)) return !!CREF && ['ground', 'space'].includes(inst(CREF)?.z) && stats(CREF).p === 0 && !isLdrU(CREF, inst(CREF));
    if (/^no resources were paid to play this unit$/i.test(c)) return !!PAY_LAST && PAY_LAST.iid === src && PAY_LAST.n === 0;
    if (/^the defending non-leader unit was defeated$/i.test(c)) { const q = GAME.meta.lastpa; return !!q?.t && inst(q.t)?.z === 'discard'; }
    if (/^that unit is guarding any captured cards$/i.test(c)) return !!CREF && capturedBy(CREF).length > 0;
    if ((m = c.match(/^you've dealt (\d+) or more damage to an enemy base this phase$/i))) return L('bd').reduce((a, x) => a + (x.n || 0), 0) >= +m[1];
    if (/^a base was healed this phase$/i.test(c)) return Object.values(P.bh || {}).some(a => a.length);
    if (/^you discarded a card from your hand or deck this phase$/i.test(c)) return L('dc').length > 0;
    if (/^this (?:unit|upgrade) was discarded from your hand or deck this phase$/i.test(c)) return L('dc').some(x => x.iid === src);
    if (/^a friendly unit was defeated while attacking this phase$/i.test(c)) return L('left').some(x => x.atk);
    if ((m = c.match(/^you attacked with another (\w+) unit this phase$/i))) { const h = sx?.z === 'up' ? sx.at : src; return L('at').some(a => a.iid !== h && (a.tr || []).some(t => t.toLowerCase() === m[1].toLowerCase())); }
    if (/^an opponent attacked your base during their previous action this phase$/i.test(c)) return opps(sid).some(o => { const a = L('at', o); return a.length && a[a.length - 1].bo === sid; });
    if (/^it was defeated this phase$/i.test(c)) return !!CREF && defeatedThisPhase().some(x => x.iid === CREF);
    if (/^you control that unit$/i.test(c)) { const r = CREF && inst(CREF); return !!r && ['ground', 'space'].includes(r.z) && ctrlOf({ sid: CREF.split('-')[0], x: r }) === sid; }
    if ((m = c.match(/^you control fewer units than that unit's controller$/i))) { const r = CREF && inst(CREF); if (!r) return false; const o = ctrlOf({ sid: CREF.split('-')[0], x: r }); return ctlUnits(sid).length < unitsOf(o).length; }
    if ((m = c.match(/^this upgrade was on a friendly (\w+) unit$/i))) { const h = sx && (sx.lat || sx.at); const hx = h && inst(h); return !!hx && hasTraitW(def(hx), m[1]) && h.split('-')[0] === sid; }
    if ((m = c.match(/^(\d+) or more friendly units entered play this phase$/i))) return allCards().filter(o => ctrlOf(o) === sid && ['ground', 'space'].includes(o.x.z) && (o.x.ent === phaseKey() || o.x.pr === GAME.meta.round)).length >= +m[1];
    if ((m = c.match(/^attached unit is (.+)$/i))) { const h = sx?.at && inst(sx.at); if (!h) return false; const d = def(h); return m[1].split(/ or /i).some(w => { w = w.trim().replace(/^an?\s+/i, '').replace(/\s*unit$/i, ''); return String(d.n || '').toLowerCase().startsWith(w.toLowerCase()) || hasTraitW(d, w); }); } }
  const host = sx?.z === 'up' ? sx.at : src, me = lp && (lp.a === src || lp.a === host) ? lp : null;
  if ((m = c.match(/^(?:this unit|it|he|she) dealt combat damage to (a|an opponent's|a player's|your|the defending player's) base$/i))) return !!me && (me.cdb || 0) > 0 && (!/your/i.test(m[1]) || me.bo === sid);
  if ((m = c.match(/^(?:this unit|it) dealt (\d+) or more combat damage to a base$/i))) return !!me && (me.cdb || 0) >= +m[1];
  if (/^(?:this unit|it) dealt damage to a base$/i.test(c)) return !!me && (me.cdb || 0) > 0;
  if (/^this unit dealt combat damage$/i.test(c)) return !!me && ((me.cdb || 0) + (me.cdu || 0)) > 0;
  if (/^this unit dealt combat damage to (?:a non-leader unit|1 or more non-leader units)$/i.test(c)) return !!me && (me.cdu || 0) > 0 && !!me.tnl;
  if (/^combat damage was dealt to this unit$/i.test(c)) return !!me && (me.cda || 0) > 0;
  if ((m = c.match(/^this unit survived and (.+)$/i))) { if (!(sx && ['ground', 'space'].includes(sx.z))) return false; return evalCond(sid, m[1], src); }
  if (/^an enemy unit left play this phase$/i.test(c)) return Object.entries(P.left || {}).some(([o, l]) => o !== sid && l.length);
  if (/^(?:a unit|a friendly unit) left play this phase$/i.test(c)) return /friendly/i.test(c) ? !!(P.left[sid] || []).length : Object.values(P.left || {}).some(l => l.length);
  if (/^this unit wasn't defeated by combat damage$/i.test(c)) { const pk = GAME.meta.patk; return !(pk && (pk.a === src || pk.t === src)); }
  if ((m = c.match(/^(an enemy|a friendly|a) ((?:non-leader |non-token |\{\w+\}\s*|[A-Za-z_]+ )*?)unit was defeated this phase$/i))) return defeatedThisPhase().some(u => (m[1].toLowerCase() === 'a' || (m[1].toLowerCase() === 'a friendly' ? u.s === sid : u.s !== sid)) && cardTrOk({ tr: u.tr, as: u.as || [], t: 'Unit', u: 0, tok: u.tok }, m[2].replace(/non-leader/i, '').trim()) && !(/non-leader/i.test(m[2]) && u.ldr));
  if ((m = c.match(/^you've defeated an enemy unit this phase$/i))) return defeatedThisPhase().some(u => u.s !== sid && u.by === sid);
  if ((m = c.match(/^you played (an? |another )((?:non-unit |non-unique |unique |\{\w+\}\s*|[A-Za-z_]+ |or )*?)(card|event|unit|upgrade) this phase$/i))) { const l = (P.pl[sid] || []).filter(x => x.iid !== src); const w = m[2] + (m[3] === 'card' ? '' : m[3]); return l.some(x => cardTrOk(x, w)); }
  if (/^you played another card this phase$/i.test(c)) return (P.pl[sid] || []).some(x => x.iid !== src);
  if ((m = c.match(/^an opponent played (\d+) or more cards this phase$/i))) return Object.entries(P.pl || {}).some(([o, l]) => o !== sid && l.length >= +m[1]);
  if (/^you created a token this phase$/i.test(c)) return !!(P.tok[sid] || []).length;
  if ((m = c.match(/^you(?:'ve)? attacked with (another |a |an )((?:non-token |[A-Za-z_]+ |\{\w+\}\s*)*?)unit this phase$/i))) { const l = (P.at[sid] || []).filter(x => !/another/i.test(m[1]) || x.iid !== src); return l.some(x => (!/non-token/i.test(m[2]) || !x.tok) && cardTrOk(x, m[2].replace(/non-token/i, '').replace(/_/g, ' '))); }
  if (/^a friendly unit attacked this phase$/i.test(c)) return !!(P.at[sid] || []).length;
  if (/^no other units have attacked this phase$/i.test(c)) return !Object.values(P.at || {}).some(l => l.some(x => x.iid !== src));
  if (/^this is the first time this unit has attacked this phase$/i.test(c)) return (P.at[sid] || []).filter(x => x.iid === src).length <= 1;
  if ((m = c.match(/^an opponent controls more (space |ground )?units than you$/i))) { const n = o => ctlUnits(o).filter(u => !m[1] || u.x.z === m[1].trim()).length; return opps(sid).some(o => n(o) > n(sid)); }
  if ((m = c.match(/^an opponent controls an? (?:([A-Z][\w-]+|\{\w+\}) )?(ground |space )?unit$/))) { const w = m[1], ar = m[2] && m[2].trim(); return opps(sid).some(o => ctlUnits(o).some(u => (!ar || u.x.z === ar) && (!w || (/^\{/.test(w) ? (def(u.x).as || []).includes(ASPI[w.slice(1, -1)]) : hasTraitW(def(u.x), w) || kwOf(def(u.x)).includes(w))))); }
  if (/^an opponent controls an upgrade$/i.test(c)) return allCards().some(o => o.x.z === 'up' && inst(o.x.at) && ctrlOf({ sid: o.x.at.split('-')[0], x: inst(o.x.at) }) !== sid);
  if (/^you control more units than the defending player$/i.test(c)) { const ds = defSeatOf() || (lp && inst(lp.t) ? (inst(lp.t).z === 'base' ? lp.t.split('-')[0] : ctrlOf({ sid: lp.t.split('-')[0], x: inst(lp.t) })) : null); return !!ds && ctlUnits(sid).length > ctlUnits(ds).length; }
  if ((m = c.match(/^attached unit is (.+)$/i))) { const h = sx?.z === 'up' ? inst(sx.at) : null; if (!h) return false; const d = def(h); return m[1].split(/ or /i).some(w => { w = w.trim().replace(/^an?\s+/i, '').replace(/\s*unit$/i, '').replace(/^a\s*(?=\{)/i, ''); return (d.n || '').toLowerCase() === w.toLowerCase().replace(/_/g, ' ') || cardTrOk(d, w.replace(/_/g, ' ')); }); }
  if (/^your base was attacked this phase$/i.test(c)) return GAME.meta.hitb?.[sid] === phaseKey();
  if (/^an enemy base was damaged this phase$/i.test(c) || /^you've dealt damage to an enemy base this phase$/i.test(c)) { const b = GAME.meta.bhit || {}; return Object.entries(b).some(([k, v]) => v === phaseKey() && (/^an enemy/i.test(c) ? !k.startsWith(sid + '_') : k.endsWith('_' + sid))); }
  if ((m = c.match(/^you have (\d+) or fewer cards in your hand$/i))) return zoneList(sid, 'hand').length <= +m[1];
  if (/^you have no cards in your hand$/i.test(c)) return !zoneList(sid, 'hand').length;
  if (/^the defending unit is exhausted$/i.test(c)) { const t = pa && inst(pa.t); return !!t && t.z !== 'base' && !!t.ex; }
  if (/^the defending unit has a Bounty$/i.test(c)) { const t = pa && inst(pa.t); return !!t && t.z !== 'base' && bountyOf(pa.t).length > 0; }
  if ((m = c.match(/^the defending unit isn't an? (\w+) or (\w+)$/i))) { const t = pa && inst(pa.t); return !!t && t.z !== 'base' && !hasTraitW(def(t), m[1]) && !hasTraitW(def(t), m[2]); }
  if (/^this unit isn't attacking a base$/i.test(c)) { const P2 = GAME.meta.patk; return !!P2 && P2.a === src && inst(P2.t)?.z !== 'base'; }
  if ((m = c.match(/^there are (\d+) or more exhausted units in play$/i))) return allCards().filter(o => ['ground', 'space'].includes(o.x.z) && o.x.ex).length >= +m[1];
  if ((m = c.match(/^another player controls (\d+) or more exhausted units$/i))) return opps(sid).some(o => ctlUnits(o).filter(u => u.x.ex).length >= +m[1]);
  if ((m = c.match(/^there are (\d+) or more different (keywords|aspects) among friendly units$/i))) { const set = new Set(); for (const u of ctlUnits(sid)) for (const k of (m[2] === 'keywords' ? kwOf(def(u.x)) : def(u.x).as || [])) set.add(String(k).replace(/ \d+$/, '')); return set.size >= +m[1]; }
  if ((m = c.match(/^there is an? \{(\w+)\} card in your discard pile$/i))) return zoneList(sid, 'discard').some(i => (def(inst(i)).as || []).includes(ASPI[m[1]]));
  if (/^your base is upgraded$/i.test(c)) return attachedTo(baseOf(sid)).length > 0;
  if ((m = c.match(/^this unit had (\d+) or more power$/i))) return (GAME.meta.lkp?.[src] ?? (sx ? stats(src).p : 0)) >= +m[1];
  if (/^you have the initiative$/i.test(c)) return GAME.meta.init === sid;
  if (/^you have fewer cards in (?:your )?hand than an opponent$/i.test(c)) return opps(sid).some(o => zoneList(o, 'hand').length > zoneList(sid, 'hand').length);
  if (/^you have more cards in (?:your )?hand than an opponent$/i.test(c)) return opps(sid).some(o => zoneList(o, 'hand').length < zoneList(sid, 'hand').length);
  if (/^you control fewer resources than an opponent$/i.test(c)) return opps(sid).some(o => resCount(o).all > resCount(sid).all);
  if (/^you control more resources than an opponent$/i.test(c)) return opps(sid).some(o => resCount(o).all < resCount(sid).all);
  if (/^you control fewer units than an opponent$/i.test(c)) return opps(sid).some(o => ctlUnits(o).length > ctlUnits(sid).length);
  if (/^no player has taken the initiative this phase$/i.test(c)) return !GAME.meta.cnt?.initiative;
  if (/^the defending player controls more resources than you$/i.test(c)) { const ds = defSeatOf(); return !!ds && resCount(ds).all > resCount(sid).all; }
  { const R = CREF && inst(CREF); const rd = R ? def(R) : null;
    if (/^(?:it's|it is) a leader unit$/i.test(c) && R) return isLdrU(CREF, R);
    if ((m = c.match(/^(?:it(?:'s| is)|that (?:unit|card) is) (not |non-)?(?:an? )?((?:non-)?(?:\{\w+\}\s*|unique |[A-Za-z_]+ )*?)(unit|card|event|upgrade)?$/i)) && R) { const w = (m[2] || '') + (m[3] && m[3] !== 'card' ? m[3] : ''); const r = cardTrOk(rd, w.trim()); return m[1] ? !r : r; }
    if ((m = c.match(/^(?:it|that card|that unit) costs (\d+) or (less|more)$/i)) && R) return m[2] === 'less' ? (rd.c || 0) <= +m[1] : (rd.c || 0) >= +m[1];
    if ((/^(?:its cost is odd|it has an odd cost)$/i.test(c)) && R) return (rd.c || 0) % 2 === 1;
    if ((m = c.match(/^it has (\d+) or more (power|damage on it)$/i)) && R) return /power/.test(m[2]) ? stats(CREF).p >= +m[1] : (R.d || 0) >= +m[1];
    if (/^it has 0 power and isn't a leader$/i.test(c) && R) return stats(CREF).p === 0 && !isLdrU(CREF, R);
    if ((m = c.match(/^it (shares|doesn't share) an aspect with your base$/i)) && R) { const r = (rd.as || []).some(a => (BY[GAME.seats[sid].base]?.as || []).includes(a)); return /^shares/i.test(m[1]) ? r : !r; }
    if (/^it survived$/i.test(c) && CREF) return !!R && ['ground', 'space'].includes(R.z);
    if (/^(?:it's|that unit is|a unit is) defeated this way$/i.test(c) && CREF) return !R || !['ground', 'space'].includes(R.z) || stats(CREF).rem <= 0;
    if (/^it's returned to your hand$/i.test(c) && CREF) return !!R && R.z === 'hand';
    if (/^it shares a trait with a friendly unit$/i.test(c) && R) return ctlUnits(sid).some(u => (def(u.x).tr || []).some(t => (rd.tr || []).includes(t)));
    if (/^you control that unit$/i.test(c) && R) return ctrlOf({ sid: CREF.split('-')[0], x: R }) === sid; }
  if (/^your base has more damage on it than an enemy base$/i.test(c)) { const d0 = inst(baseOf(sid))?.d || 0; return opps(sid).some(o => (inst(baseOf(o))?.d || 0) < d0); }
  if (/^a friendly leader unit left play this phase$/i.test(c)) return (P.left[sid] || []).some(x => x.ldr);
  if (/^a friendly upgrade was defeated this phase$/i.test(c)) return !!(P.upd || {})[sid];
  if ((m = c.match(/^(?:this unit|it) has (\d+) or more (power|damage on it)$/i))) { const u = host && inst(host); if (!u) return false; return /power/.test(m[2]) ? stats(host).p >= +m[1] : (u.d || 0) >= +m[1]; }
  { const R = CREF && inst(CREF); const rd = R ? def(R) : null; const me = host || src;
    if (/^(?:it's|it is) a leader unit$/i.test(c) && R) return isLdrU(CREF, R);
    { const mg = c.match(/^a friendly ([A-Z][\w-]+(?: [A-Z][\w-]+)?) unit was defeated this phase$/); if (mg) return defeatedThisPhase().some(x => x.s === sid && (x.tr || []).includes(mg[1])); }
    if (/^this unit dealt combat damage to a player's base$/i.test(c)) c = 'this unit dealt combat damage to a base';
    if (/^this unit dealt combat damage to a base$/i.test(c)) { const u = me; const pa2 = GAME.meta.lastpa; return !!u && !!inst(u) && inst(u).bdk === phaseKey() && (!pa2 || pa2.a !== u || inst(pa2.t)?.z === 'base'); }
    if ((m = c.match(/^(?:it's|it is) (?:an? )?([A-Z][A-Za-z_-]+)$/)) && R && !/^(unit|card|event|upgrade|token)$/i.test(m[1])) return hasTraitW(rd, m[1].replace(/_/g, ' '));
    if ((m = c.match(/^(?:this unit|it) has (\d+) or more ([A-Za-z]+ )?upgrades attached(?: to (?:him|her|it))?$/i))) { const u = me && inPlayU(me) ? me : null; if (!u) return false; return attachedTo(u).filter(o => !m[2] || hasTraitW(def(o.x), m[2].trim())).length >= +m[1]; }
    if ((m = c.match(/^an opponent controls no (ground|space) units$/i))) return opps(sid).some(o => !ctlUnits(o).some(u => u.x.z === m[1].toLowerCase()));
    if (/^a friendly non-leader unit shares a trait with a friendly leader$/i.test(c)) { const lt = new Set([...zoneList(sid, 'leader').map(i => def(inst(i))), ...ctlUnits(sid).filter(u => isLdrU(u.iid, u.x)).map(u => def(u.x))].flatMap(d => d.tr || [])); return ctlUnits(sid).some(u => !isLdrU(u.iid, u.x) && (def(u.x).tr || []).some(t => lt.has(t))); }
    if (/^it attacked this action$/i.test(c)) { if (!CREF) return false; return Object.values(P.at || {}).some(l => (l || []).some(a => a.iid === CREF && a.an === (GAME.meta.actn || 0))); }
    if (/^this unit was ready$/i.test(c)) { const r = GAME.meta.ldx; if (r && [me, CREF, src].includes(r.iid)) return !r.ex; if (me && inPlayU(me)) return !inst(me).ex; return false; }
    if (/^this unit is attacking an exhausted unit that didn't enter play this round$/i.test(c)) { const pa2 = GAME.meta.patk; if (!pa2 || (pa2.a !== me && pa2.a !== src)) return false; const dx = inst(pa2.t); return !!dx && ['ground', 'space'].includes(dx.z) && !!dx.ex && dx.pr !== GAME.meta.round; }
    if ((m = c.match(/^an opponent controls an? (.+?) base$/i))) { const ns = m[1].split(/\s*[,\/]\s*(?:or\s+)?|\s+or\s+/).map(x => x.trim().toLowerCase()).filter(Boolean); return opps(sid).some(o => { const b = baseOf(o); const d = b && def(inst(b)); return !!d && ns.some(n => (d.tr || []).some(t => t.toLowerCase() === n) || (d.n || '').toLowerCase() === n); }); }
    if ((m = c.match(/^you discarded an? (upgrade|unit|event) this way$/i))) { const ids = GAME.meta.tw?.ids || []; return ids.some(i => inst(i) && new RegExp(m[1], 'i').test(def(inst(i)).t || '')); }
    if (/^you give a shield (?:token )?to an enemy unit this way$/i.test(c)) { const ids = GAME.meta.lgrp?.k === phaseKey() ? GAME.meta.lgrp.ids || [] : []; return ids.some(i => inPlayU(i) && zCtl(i) !== sid); }
    if ((m = c.match(/^you disclosed \{(\w+)\}$/i))) { const ids = GAME.meta.disc0 || []; return ids.some(i => inst(i) && (def(inst(i)).as || []).includes(ASPI[m[1]])); }
    if (/^no friendly units were damaged by this ability$/i.test(c)) { const ids = GAME.meta.lgrp?.k === phaseKey() ? GAME.meta.lgrp.ids || [] : []; return !ids.some(i => inst(i) && zCtl(i) === sid); } }
  return undefined; }
function phT() { const p = GAME.meta.ph; return p && p.k === phaseKey() ? p : { k: phaseKey(), pl: {}, at: {}, left: {}, tok: {}, tu: {}, bd: {}, bh: {}, dc: {} }; }
function phAdd(kind, sid, item) { try { const p = phT(); const cur = { ...(p[kind] || {}) }; cur[sid] = [...(cur[sid] || []), item]; mp({ ph: { ...p, [kind]: cur } }); GAME.meta.ph = { ...p, [kind]: cur }; } catch { } }
function cardTrOk(d, w) { w = w.trim().replace(/\s+/g, ' '); if (!w) return true; return w.split(/ or /i).some(alt => alt.replace(/(\w)\{/g, '$1 {').split(/\s+/).filter(Boolean).every(t => { const neg = /^non-/i.test(t), b = t.replace(/^non-/i, ''); let has;
  if (/^\{(\w+)\}$/.test(b)) has = (d.as || []).includes(ASPI[b.slice(1, -1)]); else if (/^unit$/i.test(b)) has = /Unit/.test(d.t || ''); else if (/^event$/i.test(b)) has = d.t === 'Event'; else if (/^upgrade$/i.test(b)) has = /Upgrade/.test(d.t || ''); else if (/^unique$/i.test(b)) has = !!d.u; else if (/^token$/i.test(b)) has = !!d.tok; else has = (d.tr || []).some(x => x.toLowerCase() === b.toLowerCase().replace(/_/g, ' '));
  return neg ? !has : has; })); }
function evalCond(sid, c, src) { c = String(c).replace(/\s*\((?:including[^)]*|as a leader or (?:a )?unit)\)/gi, '').trim().replace(/[’]/g, "'").replace(/(\w)\{/g, '$1 {').replace(/\}(?=\w)/g, '} '); let m; const pa = GAME.meta.patk || GAME.meta.lastpa;
  { const r = evalCond2(sid, c.replace(/\bFirst Order\b/g, 'First_Order').replace(/\bBounty Hunter\b/g, 'Bounty_Hunter'), src, pa); if (r !== undefined) return r; }
  if (/^you played this unit from your hand$/i.test(c)) return !!inst(src)?.pfh;
  if (/^this unit is attacking a (unit|base)$/i.test(c)) { const P = GAME.meta.patk; if (!P || P.a !== src) return false; const isB = inst(P.t)?.z === 'base'; return /base$/i.test(c) ? isB : !isB; }
  if ((m = c.match(/^(\d+) or more friendly units entered play this phase(?:\s*\([^)]*\))?$/i))) return enteredUnits(sid).length >= +m[1];
  if ((m = c.match(/^(another|a) friendly unit entered play this phase(?:\s*\([^)]*\))?$/i))) return enteredUnits(sid).filter(u => m[1].toLowerCase() !== 'another' || u.iid !== src).length >= 1;
  if ((m = c.match(/^a base has (\d+) or more damage on it$/i))) return live().some(o => (inst(baseOf(o))?.d || 0) >= +m[1]);
  if ((m = c.match(/^your base has (\d+) or more damage on it$/i))) return (inst(baseOf(sid))?.d || 0) >= +m[1];
  if ((m = c.match(/^there are (\d+) or more cards in your discard pile$/i))) return zoneList(sid, 'discard').length >= +m[1];
  if (/^you have fewer cards in (?:your )?hand than an opponent$/i.test(c)) return opps(sid).some(o => zoneList(o, 'hand').length > zoneList(sid, 'hand').length);
  if (/^you control fewer resources than an opponent$/i.test(c)) return opps(sid).some(o => resCount(o).all > resCount(sid).all);
  if (/^you control fewer units \(including this one\) than an opponent$/i.test(c)) return opps(sid).some(o => unitsOf(o).length > ctlUnits(sid).length);
  if (/^the defending unit was defeated$/i.test(c)) { if (!pa) return null; const x = inst(pa.t); return !x || !['ground', 'space'].includes(x.z); }
  if (/^the defending player controls no ready resources$/i.test(c)) { if (!pa) return null; const o = pa.t.split('-')[0]; return readyRes(o).length === 0; }
  if (/^a friendly unit was defeated this phase$/i.test(c)) return defeatedThisPhase().some(x => x.s === sid);
  if (/^this unit survived$/i.test(c)) return !!(src && inst(src) && ['ground', 'space'].includes(inst(src).z));
  { const P = GAME.meta.patk; const tx = P && inst(P.t); const isU = tx && ['ground', 'space'].includes(tx.z); const dsid = P && tx ? (tx.z === 'base' ? P.t.split('-')[0] : ctrlOf({ sid: P.t.split('-')[0], x: tx })) : null;
    if (P && /^the defending unit is exhausted$/i.test(c)) return !!(isU && tx.ex);
    if (P && /^the defending unit has a Bounty$/i.test(c)) return !!(isU && /Bounty\s*[—–-]/.test((def(tx).tx || '') + attachedTo(P.t).map(u => def(u.x).tx || '').join(' ')));
    if (P && /^the defending unit isn['’]t a Droid or Vehicle$/i.test(c)) return !!(isU && !hasTraitW(def(tx), 'Droid') && !hasTraitW(def(tx), 'Vehicle'));
    if (P && /^the defending player controls more resources than you$/i.test(c)) return resCount(dsid).all > resCount(sid).all;
    if (P && /^this unit (?:is attacking a unit|isn['’]t attacking a base)$/i.test(c)) return !!isU;
    if (P && /^this unit is attacking an exhausted unit that didn['’]t enter play this round$/i.test(c)) return !!(isU && tx.ex && tx.pr !== GAME.meta.round && tx.ent !== phaseKey());
    if (/^this unit is upgraded$/i.test(c)) return !!(src && inst(src) && pvUpN({ iid: src, x: inst(src) }));
    if (/^this unit has (\d+) or more (?:remaining HP|power)$/i.test(c)) { const mm = c.match(/(\d+) or more (remaining HP|power)/i); return !!(src && inst(src) && (/power/i.test(mm[2]) ? stats(src).p : stats(src).rem) >= +mm[1]); }
  }
  { WO_UNK = false; const r = whileOk(c, sid, src); if (!WO_UNK) return r; WO_UNK = false; }
  return null; }

// ---------- "Choose N players / a base" and "Each player / each opponent …" ----------
const PNUM = w => ({ a: 1, an: 1, one: 1, two: 2, three: 3 })[String(w).toLowerCase()] || +w || 1;
// one player's part of the effect: "heal 1 damage from their base and create a Battle Droid token"
function readPlClauses(t) {
  t = String(t || '').replace(/\s*\([^)]*\)/g, '').trim().replace(/\.$/, ''); if (!t) return null;
  const parts = t.split(/,?\s+and\s+(?=(?:may\s+)?(?:draws?|heals?|creates?|discards?|deals?|takes?|resources?|read(?:y|ies)|defeats?)\b)|,\s*then,?\s+/i); const out = [];
  for (let p of parts) { p = p.trim().replace(/^may\s+/i, ''); let m;
    if ((m = p.match(/^draws? (a|an|one|two|three|\d+) cards?$/i))) out.push({ v: 'draw', n: PNUM(m[1]) });
    else if ((m = p.match(/^heals? (\d+) damage from (?:their|your|its) base$/i))) out.push({ v: 'heal', n: +m[1] });
    else if ((m = p.match(/^creates? (a|an|one|two|three|\d+) (Battle Droid|Clone Trooper|Spy|X-Wing|TIE Fighter|Beast|Mandalorian|Credit)s? tokens?$/i))) out.push(m[2].toLowerCase() === 'credit' ? { v: 'credit', n: PNUM(m[1]) } : { v: 'token', n: PNUM(m[1]), kind: TOKEN_KIND[m[2].toLowerCase()] });
    else if ((m = p.match(/^discards? (a|an|one|two|three|\d+) (random )?cards? from (?:their|your) hand$/i))) out.push({ v: 'discard', n: PNUM(m[1]), rand: !!m[2] });
    else if ((m = p.match(/^discards? all but (\d+) cards? from (?:their|your) hand$/i))) out.push({ v: 'discardto', n: +m[1] });
    else if (/^defeats? a resource (?:they|you) control$/i.test(p)) out.push({ v: 'defres' });
    else if ((m = p.match(/^(?:deals?|takes?) (\d+) damage (?:to|on) (?:their|your) base$/i))) out.push({ v: 'dmgbase', n: +m[1] });
    else if (/^resources? the top card of (?:their|your) deck$/i.test(p)) out.push({ v: 'restop' });
    else if ((m = p.match(/^read(?:y|ies) (a|an|one|two|\d+) resources?$/i))) out.push({ v: 'readyres', n: PNUM(m[1]) });
    else return null; }
  return out.length ? out : null; }
const PL_GOOD = c => ['draw', 'heal', 'token', 'credit', 'restop', 'readyres'].includes(c.v);
function plLabel(cl) { return cl.map(c => ({ draw: `draw ${c.n}`, heal: `heal ${c.n} from their base`, token: `create ${c.n} ${TOKENS[c.kind]?.n || 'token'}${c.n > 1 ? 's' : ''}`, credit: `create ${c.n} Credit${c.n > 1 ? 's' : ''}`, discard: `discard ${c.n}${c.rand ? ' at random' : ''}`, discardto: `discard down to ${c.n}`, defres: 'defeat a resource', dmghand: 'damage to their base equal to their hand size', dmgbase: `${c.n} damage to their base`, restop: 'resource their top card', readyres: `ready ${c.n} resource${c.n > 1 ? 's' : ''}` })[c.v]).join(' + '); }
function readPlayers(body) { let m;
  if ((m = body.match(/^\s*Heal (\d+) damage from each of any number of bases\.?/i))) return { k: 'players', n: 'any', cl: [{ v: 'heal', n: +m[1] }], txt: m[0].trim().replace(/\.$/, ''), pre: '', rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/^\s*(?:you may\s+)?choose (a|one|two|three|\d+|any number of) players?\.\s*(?:If you do,\s*)?(?:They each|They|That player|Each of them|Each chosen player)\s+([^.]+\.)/i))) {
    const cl = readPlClauses(m[2]); if (!cl) return null;
    return { k: 'players', n: /any/i.test(m[1]) ? 'any' : PNUM(m[1]), cl, txt: m[0].trim().replace(/\.$/, ''), pre: '', rest: body.slice(m.index + m[0].length) }; }
  if ((m = body.match(/^\s*Deal damage to each player['’]s base equal to the number of cards in that player['’]s hand\.?/i))) return { k: 'eachpl', who: 'all', cl: [{ v: 'dmghand' }], txt: m[0].trim().replace(/\.$/, ''), pre: '', rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/^\s*(Each player|Each opponent|Each other player)(?: (who controls more resources than you|whose base you['’]ve damaged this phase))? ((?:may )?(?:draws?|heals?|creates?|discards?|deals?|takes?|resources?|read(?:y|ies)|defeats?)\b[^.]*\.)/i))) {
    const cl = readPlClauses(m[3]); if (!cl) return null;
    return { k: 'eachpl', who: /opponent|other/i.test(m[1]) ? 'opps' : 'all', cond: m[2] ? (/resources/i.test(m[2]) ? 'moreres' : 'hitbase') : null, cl, txt: m[0].trim().replace(/\.$/, ''), pre: '', rest: body.slice(m.index + m[0].length) }; }
  if ((m = body.match(/^\s*choose a base\.\s*(Heal (\d+) damage from each other base|Heal (\d+) damage from it for each unit you control|The next time damage would be dealt to it this phase, prevent that damage)\.?/i))) {
    const mode = m[2] ? 'healother' : m[3] ? 'healper' : 'gate';
    return { k: 'pickbase', mode, n: +(m[2] || m[3] || 0), txt: m[0].trim().replace(/\.$/, ''), pre: '', rest: body.slice(m.index + m[0].length) }; }
  return null; }
function applyPlClauses(A, p, cl, srcName, src) {
  for (const c of cl) switch (c.v) {
    case 'draw': draw(p, c.n); log(`${srcName}: ${seatName(p)} draws ${c.n}`); break;
    case 'heal': { const b = baseOf(p); if (!b) break; const was = inst(b).d || 0; setCard(b, { d: Math.max(0, was - c.n) }); log(`${srcName}: ${seatName(p)} heals ${Math.min(was, c.n)} from their base`); break; }
    case 'token': createToken(p, c.kind, c.n); break;
    case 'credit': sp(p, { credits: (GAME.seats[p].credits || 0) + c.n }); log(`${srcName}: ${seatName(p)} creates ${c.n} Credit token${c.n > 1 ? 's' : ''}`); break;
    case 'discard': applyPickFx(A, { k: 'oppdisc', who: 'they', seat: p, n: c.n, rand: c.rand, txt: `discard ${c.n}`, rest: '' }, srcName, src); break;
    case 'discardto': { const hand = zoneList(p, 'hand'), k = hand.length - c.n; if (k <= 0) { log(`${srcName}: ${seatName(p)} has ${hand.length} cards, nothing to discard`); break; } openPick({ kind: 'discard', s: p, own: p, actor: A, ids: hand, elig: hand, min: k, max: k, e: { rest: '' }, srcName, src, title: `${srcName}: discard down to ${c.n} cards`, note: `Choose ${k} card${k > 1 ? 's' : ''} to discard.` }); break; }
    case 'defres': { const rs = zoneList(p, 'resource'); const r = rs.find(i => inst(i).ex) || rs[0]; if (r) { const wx = inst(r).ex; moveTo(r, 'discard'); log(`${srcName}: ${seatName(p)} defeats a resource (${wx ? 'an exhausted one' : 'a ready one'})`); } break; }
    case 'dmghand': { const b = baseOf(p), n = zoneList(p, 'hand').length; if (b && n) { damage(b, n, srcName, { by: A, ability: true }); log(`${srcName}: ${n} damage to ${seatName(p)}’s base (cards in hand)`); } break; }
    case 'dmgbase': { const b = baseOf(p); if (b) { damage(b, c.n, srcName, { by: A, ability: true }); log(`${srcName}: ${c.n} damage to ${seatName(p)}’s base`); } break; }
    case 'restop': { const top = (GAME.seats[p].deck || [])[0]; if (top) { moveTo(top, 'resource', { ex: true }); log(`${srcName}: ${seatName(p)} resources the top card of their deck`); } break; }
    case 'readyres': { const ex = zoneList(p, 'resource').filter(r => inst(r).ex).slice(0, c.n); const cards = {}; for (const r of ex) cards[r] = { ex: false }; if (ex.length) sp(p, { cards }); log(`${srcName}: ${seatName(p)} readies ${ex.length} resource${ex.length === 1 ? '' : 's'}`); break; }
  } }
// the bot's pick: helpful effects go to itself first, then the opponents who threaten it least; harmful ones go to its strongest rivals
function aiPlayers(A, e) { const good = e.cl.every(PL_GOOD); const os = opps(A).sort((a, b) => baseRem(b) - baseRem(a));
  if (e.n === 'any') return good ? [A] : os;
  return (good ? [A, ...os.slice().reverse()] : [...os, A]).slice(0, e.n); }
function aiBase(A, e) { const bs = live().map(baseOf).filter(Boolean);
  if (e.mode === 'healper') return bs.sort((a, b) => (a.startsWith(A) ? -1 : 0) - (b.startsWith(A) ? -1 : 0))[0];
  if (e.mode === 'healother') return bs.filter(b => !b.startsWith(A + '-')).sort((a, b) => (inst(a).d || 0) - (inst(b).d || 0))[0] || bs[0];
  return baseOf(A); }
function applyPlayers(A, e, seats, srcName, src) {
  if (!seats.length) { log(`${srcName}: no players chosen`); return; } try { mp({ lastpl: seats }); GAME.meta.lastpl = seats; } catch { }
  announce(e.k === 'eachpl' ? `${srcName}: ${seats.map(seatName).join(', ')} → ${plLabel(e.cl)}` : `${srcName}: ${seatName(A)} chooses ${seats.map(seatName).join(' and ')} → ${plLabel(e.cl)}`);
  for (const p of seats) applyPlClauses(A, p, e.cl, srcName, src);
  later(() => chainNext(A, e, null, srcName, src)); }
function applyPickBase(A, e, b, srcName, src) { const o = b.split('-')[0];
  if (e.mode === 'healother') { for (const x of live().map(baseOf).filter(y => y && y !== b)) setCard(x, { d: Math.max(0, (inst(x).d || 0) - e.n) }); announce(`${srcName}: ${seatName(A)} chooses ${seatName(o)}’s base. Every other base heals ${e.n}.`); }
  else if (e.mode === 'healper') { const n = unitsOf(A).length * e.n; setCard(b, { d: Math.max(0, (inst(b).d || 0) - n) }); announce(`${srcName}: ${seatName(o)}’s base heals ${n} (1 per unit ${seatName(A)} controls)`, [b]); }
  else { mp({ sgate: { ...(GAME.meta.sgate || {}), [b]: phaseKey() } }); announce(`${srcName}: the next damage to ${seatName(o)}’s base this phase will be prevented`, [b]); }
  later(() => chainNext(A, e, null, srcName, src)); }

// ---------- "Choose one / two" and "Either … or …" ----------
function readChoose(body) { let m;
  if ((m = body.match(/^\s*(?:You may )?choose (one|two)(, in any order| that hasn['’]t been chosen this phase|\. You may choose the same option more than once)?:\s*\n?((?:\s*•[^\n]+\n?)+)/i))) {
    const opts = m[3].split('\n').map(l => l.replace(/^\s*•\s*/, '').trim()).filter(Boolean); if (opts.length < 2) return null;
    return { k: 'choose', txt: m[0].trim(), opts, n: /two/i.test(m[1]) ? 2 : 1, rep: /same option/i.test(m[2] || ''), once: /hasn['’]t been chosen/i.test(m[2] || ''), may: /^\s*You may/i.test(m[0]), pre: '', rest: body.slice(m.index + m[0].length) }; }
  if ((m = body.match(/^\s*If you control an?:\s*\n?((?:\s*•[^\n]+\n?)+)/i))) { const opts = m[1].split('\n').map(l => l.replace(/^\s*•\s*/, '').trim()).filter(Boolean);
    return { k: 'ifeach', txt: m[0].trim(), opts: opts.map(o => { const q = o.match(/^(.+?unit),\s*(.+)$/i); return q ? { cond: q[1], body: q[2] } : null; }).filter(Boolean), pre: '', rest: '' }; }
  if ((m = body.match(/^\s*(?:You may )?Either (.+?) or (.+?)\.\s*$/i)) && !/^\s*(?:pay|put|draw that)/i.test(m[1])) { let a = m[1].trim(), b = m[2].trim(); if (/^\d+ damage/i.test(b)) b = (a.match(/^(\w+)/)?.[1] || 'Deal') + ' ' + b;
    const cap = x => x[0].toUpperCase() + x.slice(1) + '.'; return { k: 'choose', txt: m[0].trim(), opts: [cap(a), cap(b)], n: 1, pre: '', rest: '' }; }
  return null; }
function chooseLeft(e, tr) { const x = inst(tr.src), pk = phaseKey(); const used = e.once && x?.chz && String(x.chz).split('|')[0] === pk ? String(x.chz).split('|')[1].split(',').map(Number) : [];
  return e.opts.map((o, i) => i).filter(i => !used.includes(i) && !(tr.done || []).includes(i) || (e.rep && !used.includes(i))); }
// value of an option for a bot
function optScore(sid, body, src) { const e = readFx(String(body).replace(/^You may /i, '')); if (!e) return 0.3;
  if (needsTarget(e)) { const tg = fxTargets(e, sid, src); if (!tg.length) return 0; const enemy = tg.some(t => ctrlOf({ sid: t.split('-')[0], x: inst(t) }) !== sid); if (e.harm && !enemy) return 0.1; }
  return ({ dmg: 3, defeat: 3.5, defeatn: 3.2, bounce: 2.5, draw: 2.2, exp: 2, token: 2, oppdisc: 1.8, buff: 1.5, shield: 1.6, exhaust: 1.5, heal: 1.2, healunit: 1, mill: 0.8, readyres: 1.4, recur: 2, resself: 1.6, ready: 1.2, gainkw: 1 })[e.k] ?? 1; }
// run the chosen option as its own prompt; for "choose two" ask again afterwards
function chooseOpt(tr, e, i) { const sid = tr.s, done = [...(tr.done || []), i];
  if (e.once && tr.src && inst(tr.src)) { const x = inst(tr.src), pk = phaseKey(); const used = x.chz && String(x.chz).split('|')[0] === pk ? String(x.chz).split('|')[1] : ''; setCard(tr.src, { chz: `${pk}|${[used, i].filter(s => s !== '').join(',')}` }); }
  log(`${tr.n}: ${seatName(sid)} chooses “${e.opts[i]}”`);
  fire([{ src: tr.src, n: tr.n, lab: 'chosen', body: e.opts[i] }], sid);
  if (done.length < e.n) { const left = chooseLeft(e, { ...tr, done }); if (left.length) fire([{ src: tr.src, n: tr.n, lab: `choose ${e.n - done.length} more`, body: tr.body, fx: { ...e, n: e.n }, done }], sid); } }
function runIfEach(tr, e) { const ok = e.opts.filter(o => evalControl(tr.s, 'a ' + o.cond.replace(/^an?(?:\s+|(?=\{))/i, ''), tr.src) === true); if (!ok.length) { announce(`${tr.n}: you don’t control any of the listed units, so nothing happens`); return; } announce(`${tr.n}: ${ok.map(o => o.cond).join(', ')} → ${ok.length} effect${ok.length > 1 ? 's' : ''}`); for (const o of ok) fire([{ src: tr.src, n: tr.n, lab: o.cond, body: o.body[0].toUpperCase() + o.body.slice(1) }], tr.s); }
function aiChoose(tr, e) { const left = chooseLeft(e, tr); if (!left.length) return; const best = left.map(i => ({ i, v: optScore(tr.s, e.opts[i], tr.src) })).sort((a, b) => b.v - a.v)[0];
  if (e.may && best.v < 0.5) { log(`↳ ${tr.n}: no good choice, skipped`); return; } chooseOpt(tr, e, best.i); }
// ---------- card pickers: deck search, disclose, discard ----------
const autoPick = s => isBot(s) && aiLevel();
function readSearch(body) {
  const m = body.match(/search the top (\d+) cards of your deck(?:, or \d+ cards instead if [^,]+,)? for (.+?),? (?:reveal (?:it|them),? )?(?:and )?(draw (?:it|them)|play (?:it|them|each of them)(?: for free)?|resource it|discard (?:it|them)|put (?:it|them) on top of your deck(?: in any order)?)(?:,? and deal (\d+) damage to each of them)?\.?(?:\s*It costs\s*\{cost_(\d+)\}\s*less(?: and enters play ready)?\.?)?/i);
  if (!m) return null; const f = readSearchFilter(m[2]); if (!f) return null;
  const a = m[3].toLowerCase(); const act = /^draw/.test(a) ? 'draw' : /^play/.test(a) ? (/free/.test(a) ? 'playfree' : 'play') : /^resource/.test(a) ? 'resource' : /^discard/.test(a) ? 'discard' : 'top';
  const xr = act === 'play' || act === 'playfree' ? readRiders(body.slice(m.index + m[0].length)) : { r: {}, used: 0 }; const end = m.index + m[0].length + xr.used;
  return { k: 'search', txt: body.slice(m.index, end).trim(), n: +m[1], f, act, dmg: m[4] ? +m[4] : 0, disc: m[5] ? +m[5] : (xr.r.disc || 0), ready: /enters play ready/i.test(m[0]) || !!xr.r.ready, riders: xr.r, pre: body.slice(0, m.index), rest: body.slice(end) }; }
function readSearchFilter(fs) {
  let t = ' ' + fs.replace(/\{(\w+)\}/g, ' {$1} ').replace(/\s+/g, ' ').trim() + ' ', m; const f = { min: 0, max: 1, types: [], traits: [], aspects: [] };
  if ((m = t.match(/^ (up to (\d+)|any number of|(\d+)|an?) /i))) { f.max = m[2] ? +m[2] : m[3] ? +m[3] : /any/i.test(m[1]) ? 99 : 1; t = ' ' + t.slice(m[0].length); }
  if ((m = t.match(/ with combined cost (\d+) or less /i))) { f.comb = +m[1]; t = t.replace(m[0], ' '); }
  if ((m = t.match(/ that (?:each )?costs? (\d+) or less /i))) { f.maxc = +m[1]; t = t.replace(m[0], ' '); }
  if (/ that shares a Trait with a unit you control /i.test(t)) { f.shareTr = true; t = t.replace(/ that shares a Trait with a unit you control /i, ' '); }
  if (/ that shares an aspect with a friendly unit /i.test(t)) { f.shareAs = true; t = t.replace(/ that shares an aspect with a friendly unit /i, ' '); }
  if (/ with Plot /i.test(t)) { f.plot = true; t = t.replace(/ with Plot /i, ' '); }
  if (/\b(that|which|same|chosen|attach|than)\b/i.test(t)) return null;
  for (const a of t.matchAll(/\{(\w+)\}/g)) if (ASPI[a[1]]) f.aspects.push(ASPI[a[1]]); t = t.replace(/\{\w+\}/g, ' ');
  if (/non-unit/i.test(t)) { f.nonUnit = true; t = t.replace(/non-unit/i, ' '); }
  if ((m = t.match(/ (ground|space) /i))) { f.arena = m[1][0].toUpperCase() + m[1].slice(1).toLowerCase(); t = t.replace(m[0], ' '); }
  const parts = t.split(/,|\s+and\/or\s+|\s+or\s+/).map(x => x.trim()).filter(Boolean); let anyT = false;
  for (let p of parts) { const ty = p.match(/\b(cards?|units?|upgrades?|events?)$/i); if (ty) { p = p.slice(0, ty.index).trim(); const w = ty[1].toLowerCase(); if (!/^card/.test(w)) f.types.push(w.startsWith('unit') ? 'Unit' : w.startsWith('upgrade') ? 'Upgrade' : 'Event'); }
    if (p) { if (!/^[A-Za-z' -]+$/.test(p)) return null; f.traits.push(p.toLowerCase()); anyT = true; } }
  if (anyT && f.types.length && parts.length > 1) f.or = true; return f; }
function searchOk(f, d, sid) {
  const tyOk = !f.types.length || f.types.includes(d.t), trOk = !f.traits.length || (d.tr || []).some(t => f.traits.includes(t.toLowerCase()));
  if (f.or ? !(tyOk || trOk) : !(tyOk && trOk)) return false;
  if (f.nonUnit && d.t === 'Unit') return false; if (f.aspects.length && !f.aspects.some(a => (d.as || []).includes(a))) return false;
  if (f.maxc != null && (d.c || 0) > f.maxc) return false; if (f.comb != null && (d.c || 0) > f.comb) return false; if (f.arena && !(d.ar || []).includes(f.arena)) return false; if (f.plot && !hasPlot(d)) return false;
  if (f.shareTr && !ctlUnits(sid).some(u => (def(u.x).tr || []).some(t => (d.tr || []).includes(t)))) return false;
  if (f.shareAs && !ctlUnits(sid).some(u => (def(u.x).as || []).some(a => (d.as || []).includes(a)))) return false; return true; }
function readDisclose(body) { const m = body.match(/disclose\s*((?:\{\w+\}\s*(?:,\s*)?(?:and\/or\s*|or\s*)?)+)\s*\.?/i); if (!m) return null;
  const as = [...m[1].matchAll(/\{(\w+)\}/g)].map(x => ASPI[x[1]]).filter(Boolean); if (!as.length) return null;
  return { k: 'disclose', txt: m[0], as, mode: /and\/or/i.test(m[1]) ? 'andor' : /\bor\b/i.test(m[1]) ? 'any' : 'all', pre: body.slice(0, m.index), rest: body.slice(m.index + m[0].length) }; }
function discloseOk(e, ids) { const pool = ids.map(i => def(inst(i)).as || []);
  if (e.mode !== 'all') return pool.some(a => a.some(x => e.as.includes(x)));
  // every required icon must be covered by a different icon among the revealed cards
  const need = {}; for (const a of e.as) need[a] = (need[a] || 0) + 1; const have = {}; for (const a of pool.flat()) have[a] = (have[a] || 0) + 1; return Object.keys(need).every(a => (have[a] || 0) >= need[a]); }
function discloseBest(e, sid) { const hand = zoneList(sid, 'hand'); if (!discloseOk(e, hand)) return null; const pick = [];
  if (e.mode !== 'all' && e.as.length > 1 && /and\/or/i.test(e.txt || '')) { for (const a of e.as) { if (pick.some(i => (def(inst(i)).as || []).includes(a))) continue; const c = hand.filter(i => !pick.includes(i) && (def(inst(i)).as || []).includes(a)).sort((x, y) => (def(inst(y)).as || []).filter(z => e.as.includes(z)).length - (def(inst(x)).as || []).filter(z => e.as.includes(z)).length)[0]; if (c) pick.push(c); } if (pick.length) return pick; }
  const need = {}; for (const a of e.as) need[a] = (need[a] || 0) + 1; const left = [...hand];
  while (!discloseOk(e, pick)) { left.sort((a, b) => (def(inst(b)).as || []).filter(x => need[x]).length - (def(inst(a)).as || []).filter(x => need[x]).length); const nx = left.shift(); if (!nx) break; pick.push(nx); for (const x of def(inst(nx)).as || []) if (need[x]) need[x]--; }
  return discloseOk(e, pick) ? pick : hand; }
function readDiscard(body) { let m;
  if ((m = body.match(/look at an opponent['’]s hand and discard (?:a|an) ((?:non-unit )?(?:card|unit|event))(?: from it)?\.?/i))) return { k: 'lookdisc', txt: m[0], what: m[1].toLowerCase(), pre: body.slice(0, m.index), rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/(an opponent|each opponent|each player|that player|they|its controller|that opponent)\s+(?:may\s+)?discards?\s+(a|an|\d+|two)\s+(random\s+)?cards?\s+from\s+(?:their|his|her)\s+hand\.?/i))) return { k: 'oppdisc', txt: m[0], who: m[1].toLowerCase(), n: num(m[2]), rand: !!m[3], may: /may/i.test(m[0]), pre: body.slice(0, m.index), rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/discard (a|an|\d+|up to \d+|any number of) ((?:\{\w+\}\s*)?(?:[A-Z][A-Za-z]+ )?)(cards?|units?|events?)(?: that costs (\d+) or more)? from your hand\.?/i))) return { k: 'discard', txt: m[0], n: /any number/i.test(m[1]) ? 99 : num(m[1].replace(/up to /i, '')), upto: /up to|any number/i.test(m[1]), w: (m[2] || '').trim(), ty: m[3].toLowerCase(), minc: m[4] ? +m[4] : null, pre: body.slice(0, m.index), rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/discard (?:(a|\d+|two) cards?|the top card) from (your|an opponent['’]s|the defending player['’]s|a|each opponent['’]s) deck\.?/i)) || (m = body.match(/discard (the top card)() of (your|the defending player['’]s) deck\.?/i))) { const who = (m[3] || m[2] || 'your').toLowerCase().replace('’', "'"); return { k: 'mill', txt: m[0], n: m[1] && !/top card/i.test(m[1]) ? num(m[1]) : 1, who, pre: body.slice(0, m.index), rest: body.slice(m.index + m[0].length) }; }
  if ((m = body.match(/discard your hand\.?/i))) return { k: 'discard', txt: m[0], n: 99, all: true, ty: 'card', w: '', pre: body.slice(0, m.index), rest: body.slice(m.index + m[0].length) };
  if ((m = body.match(/discard (?:a|an|1) random card from your hand\.?/i))) return { k: 'discard', txt: m[0], n: 1, rand: true, ty: 'card', w: '', pre: body.slice(0, m.index), rest: body.slice(m.index + m[0].length) };
  return null; }
function discOk(e, d) { if (e.minc != null && (d.c || 0) < e.minc) return false; if (/^unit/.test(e.ty || '') && d.t !== 'Unit') return false; if (/^event/.test(e.ty || '') && d.t !== 'Event') return false;
  if (e.w) { const a = e.w.match(/\{(\w+)\}/); if (a && !(d.as || []).includes(ASPI[a[1]])) return false; const tr = e.w.replace(/\{\w+\}/g, '').trim(); if (tr && !(d.tr || []).some(t => t.toLowerCase() === tr.toLowerCase())) return false; }
  if (e.what) { if (/non-unit/.test(e.what) && d.t === 'Unit') return false; if (/^unit/.test(e.what) && d.t !== 'Unit') return false; if (/^event/.test(e.what) && d.t !== 'Event') return false; } return true; }
const shuffleA = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const cardList = ids => ids.map(i => `${cname(i)} (cost ${def(inst(i)).c ?? 0})`).join(', ');
function defSeatOf() { const pa = GAME.meta.patk, dt = pa && inst(pa.t); return dt ? (dt.z === 'base' ? pa.t.split('-')[0] : ctrlOf({ sid: pa.t.split('-')[0], x: dt })) : null; }
// open a picker (or let a bot choose at once)
function openPick(pk) { pk = { ...pk, pid: pk.pid || rid(6) }; if (autoPick(pk.s)) { const sel = aiPick(pk); return pickDone(pk, sel); } if (GAME.meta.cpick) { mp({ cpq: [...(GAME.meta.cpq || []), pk] }); return; } mp({ cpick: pk }); }
function aiPick(pk) { if (pk.kind === 'zpick') { if (pk.op === 'djcap2') return [[...(pk.elig || pk.ids)].sort((a, b) => (def(inst(b)).c || 0) - (def(inst(a)).c || 0))[0]].filter(Boolean); return zAiPick(pk); } const el = pk.elig || pk.ids, D = i => def(inst(i));
  if (pk.kind === 'disclose') return discloseBest(pk.e, pk.s) || [];
  if (pk.kind === 'discard') { if (pk.rand) return shuffleA(el).slice(0, pk.max); if (pk.min === 0 && pk.may) return []; const wt = (String(pk.e?.rest || '').match(/If you discarded an? (upgrade|unit|event) this way/i) || [])[1]; const pref = i => wt && new RegExp(wt, 'i').test(D(i).t || '') ? -100 : 0; return [...el].sort((a, b) => (pref(a) + (D(a).c || 0)) - (pref(b) + (D(b).c || 0))).slice(0, pk.max); }
  if (pk.kind === 'scry') { const mine = pk.own === pk.s, r = resCount(pk.s).all; return pk.ids.filter(i => mine ? (D(i).c || 0) > r + 2 : (D(i).c || 0) <= r + 1); }
  if (pk.kind === 'scrydisc') { const mine = pk.own === pk.s, r = resCount(pk.s).all; const c = [...pk.ids].sort((a, b) => (D(b).c || 0) - (D(a).c || 0)); return mine ? c.filter(i => (D(i).c || 0) > r + 3).slice(0, 1) : c.slice(0, 1); }
  if (pk.kind === 'revdraw') return [...el].sort((a, b) => (D(b).c || 0) - (D(a).c || 0)).slice(0, 1);
  if (pk.kind === 'view') return [];
  if (pk.kind === 'handtuck') return [...el].sort((a, b) => (D(b).c || 0) - (D(a).c || 0)).slice(0, 1);
  if (pk.kind === 'restock') return [...el].filter(i => i.split('-')[0] !== pk.s).slice(0, pk.max).concat(pk.tok ? el.filter(i => i.split('-')[0] === pk.s) : []).slice(0, pk.max);
  if (pk.kind === 'paydisc') { if (el.length < 2 || readyPay(pk.s).length < pk.n + 2) return []; return [[...el].sort((a, b) => keepVal(pk.s, a) - keepVal(pk.s, b))[0]]; }
  if (pk.kind === 'grpready') { const own = el.filter(i => ctrlOf({ sid: i.split('-')[0], x: inst(i) }) === pk.s).sort((a, b) => stats(b).p - stats(a).p); const out = []; let tot = 0; for (const i of own) { const c = D(i).c || 0; if (pk.budget != null && tot + c > pk.budget) continue; out.push(i); tot += c; if (out.length >= pk.max) break; } return out; }
  if (pk.kind === 'lumi') return el.slice(0, pk.max);
  if (pk.kind === 'spark') { const d = el.filter(i => (pk.dtp || []).includes(i)); return [(d.length ? d : el).sort((a, b) => (D(b).c || 0) - (D(a).c || 0))[0]]; }
  if (pk.kind === 'dtpret' || pk.kind === 'tz2') return [...el].sort((a, b) => (D(b).c || 0) - (D(a).c || 0)).slice(0, pk.max);
  if (pk.kind === 'kyloup') return [...el].sort((a, b) => (D(b).c || 0) - (D(a).c || 0)).slice(0, 1);
  if (pk.kind === 'hlook' || pk.kind === 'rvi') { if (!el.length) return []; return [[...el].sort((a, b) => keepVal(pk.own, b) - keepVal(pk.own, a))[0]]; }
  if (pk.kind === 'bogapk') return [[...el].sort((a, b) => (D(b).c || 0) - (D(a).c || 0))[0]];
  if (pk.kind === 'huntres') { const m = el.filter(r => ctlUnits(pk.s).some(u => def(u.x).u && def(u.x).n === D(r).n)); return m.slice(0, 1); }
  if (pk.kind === 'tr4a') return [...el].sort((a, b) => keepVal(pk.by, b) - keepVal(pk.by, a)).slice(0, pk.max);
  if (pk.kind === 'tr4b' || pk.kind === 'hanhand') { const s2 = [...el].sort((a, b) => keepVal(pk.s, b) - keepVal(pk.s, a)); return pk.kind === 'tr4b' ? [s2[0]] : [s2[s2.length - 1]]; }
  if (pk.kind === 'tearpk') { const s2 = el.filter(i => D(i).t === 'Unit').sort((a, b) => (D(b).c || 0) - (D(a).c || 0)); return s2.length ? [s2[0]] : el.slice(0, 1); }
  if (pk.kind === 'eliapk') return el.slice(0, 1);
  if (pk.kind === 'defres') { const s2 = [...el].sort((a, b) => (inst(b).ex ? 1 : 0) - (inst(a).ex ? 1 : 0)); return [s2[0]]; }
  if (pk.kind === 'scry' && pk.disc) { const r = resCount(pk.s).all; return el.filter(i => (D(i).c || 0) > r + 3); }
  if (pk.kind === 'ochpick') { const n = pk.n; const sc = i => { const x = inst(i), st = stats(i); if (x.sh) return -10; if (st.rem > n) return -(st.rem - n) * 0.1 - (D(i).c || 0) * 0.01; return 5 + (D(i).c || 0); }; return [[...el].sort((a, b) => sc(a) - sc(b))[0]]; }
  if (pk.kind === 'ppdmg') { const n = pk.n; if (pk.own === pk.s) { const sc = i => (inst(i).sh ? -10 : 0) - stats(i).rem + (D(i).c || 0) * 0.1; return [[...el].sort((a, b) => sc(a) - sc(b))[0]]; } const sc = i => (!inst(i).sh && stats(i).rem <= n ? 10 + (D(i).c || 0) : stats(i).p * 0.5 - stats(i).rem * 0.1); return [[...el].sort((a, b) => sc(b) - sc(a))[0]]; }
  if (pk.kind === 'ihnc1') { const en = el.filter(i => ctrlOf({ sid: i.split('-')[0], x: inst(i) }) !== pk.s); return [...en].sort((a, b) => (D(b).c || 0) - (D(a).c || 0)).slice(0, 2); }
  if (pk.kind === 'ihnc2') { const mine = el.filter(i => i.split('-')[0] === pk.s); if (mine.length) return [mine.sort((a, b) => (D(b).c || 0) - (D(a).c || 0))[0]]; return [[...el].sort((a, b) => (D(a).c || 0) - (D(b).c || 0))[0]]; }
  if (pk.kind === 'impick') { const q = GAME.meta.imp?.[pk.impId]; const v = i => (D(i).c || 0) + stats(i).p; const srt = [...el].sort((a, b) => v(b) - v(a)); if (!q) return [srt[0]]; const ord = order().filter(o => q.seats.includes(o)); const ia = ord.indexOf(q.A), right = ord[(ia - 1 + ord.length) % ord.length]; return pk.own === q.A ? [srt[srt.length - 1]] : pk.own === right ? [srt[0]] : [srt[srt.length - 1]]; }
  if (pk.kind === 'echpick' && pk.act === 'bouncewipe') { const own = el.filter(i => i.split('-')[0] === pk.s); return own.length ? [own.sort((a, b) => (D(b).c || 0) - (D(a).c || 0))[0]] : []; }
  if (pk.kind === 'echpick') { const us = [...el].sort((a, b) => (D(a).c || 0) - (D(b).c || 0)); return pk.act === 'dmgnot' ? [us[us.length - 1]] : [us[0]]; }
  if (pk.kind === 'anyn') { if (pk.harm) { let tot = 0; return [...el].filter(i => { if (pk.hp == null) return true; const r = stats(i).rem; if (tot + r > pk.hp) return false; tot += r; return true; }); } const rs = String(pk.e?.rest || ''); if (pk.act === 'exhaust' && /create|token/i.test(rs)) return el.filter(i => !(def(inst(i)).t === 'Unit' && stats(i).p > 3)); if (/token|credit|draw/i.test(rs) && pk.act === 'defeat') return el.filter(i => inst(i).tok || (def(inst(i)).c || 0) <= 2).slice(0, 2); return []; }
  if (pk.kind === 'dtuck') return [...el].sort((a, b) => (D(a).c || 0) - (D(b).c || 0)).slice(0, 1);
  if (pk.kind === 'recur') return [...el].sort((a, b) => (D(b).c || 0) - (D(a).c || 0)).slice(0, 1);
  if (pk.kind === 'lookdisc') return [...el].sort((a, b) => (D(b).c || 0) - (D(a).c || 0)).slice(0, 1);
  // search: best (highest cost) cards it can take, within the combined-cost limit and what it can pay for
  let budget = pk.comb ?? 99, out = [], ready = readyPay(pk.s).length; for (const i of [...el].sort((a, b) => (D(b).c || 0) - (D(a).c || 0))) { if (out.length >= pk.max) break; const c = D(i).c || 0; if (c > budget) continue; if (pk.act === 'play') { const pay = Math.max(0, costOf(pk.s, D(i)) - (pk.disc || 0)); if (pay > ready) continue; ready -= pay; } budget -= c; out.push(i); } return out; }
function pickValid(pk, sel) { if (pk.kind === 'zpick' && !zValid(pk, sel)) return false; if (pk.kind === 'disclose') return sel.length > 0 && discloseOk(pk.e, sel); if (sel.length < (pk.min || 0) || sel.length > pk.max) return false; if (pk.comb != null && sel.reduce((a, i) => a + (def(inst(i)).c || 0), 0) > pk.comb) return false; return sel.every(i => (pk.elig || pk.ids).includes(i)); }
function pickDone(pk, sel, declined) {
  const A = pk.actor || pk.s, sn = pk.srcName, next = () => { if (GAME.meta.cpick && GAME.meta.cpick.pid !== pk.pid) return; const q = GAME.meta.cpq || []; if (q.length) { const [h, ...r] = q; mp({ cpq: r, cpick: null }); later(() => openPick(h)); } else { mp({ cpick: null }); later(() => later(() => { if (GAME?.meta?.patk && !pendingTrigs().length && !GAME.meta.cpick) continueAttack(); })); } };
  const chain = () => { if (pk.e && String(pk.e.rest || '').trim()) { PENDCH++; later(() => { try { chainNext(A, { ...pk.e, srcCtl: pk.e.srcCtl }, null, sn, pk.src); } finally { PENDCH = Math.max(0, PENDCH - 1); if (!PENDCH && GAME?.meta?.patk) later(continueAttack); } }); } };
  if (pk.kind === 'zpick') { if (pk.op === 'djcap2') { next(); const i = sel[0], t = pk.captor; if (!i || !inPlayU(t)) return; const c = Math.max(0, costOf(A, def(inst(i)), i) - 1); payRes(A, c); const d = def(inst(i)); moveTo(i, (d.ar || ['Ground'])[0].toLowerCase(), { ex: true }); log(`${sn}: ${seatName(A)} plays ${cname(i)} paying ${c}; ${cname(t)} captures it`); captureUnit(i, t); later(() => { fire(timedAbilities(i, 'When Played'), A); playWatch(A, 'unit', i); }); return; } return zDone(pk, sel, next, chain); }
  if (pk.kind === 'dplay') { for (const i of sel) { const d = def(inst(i)); const n = pk.e.alt && (d.tr || []).includes(pk.e.alt.tr) ? pk.e.alt.n : pk.e.n; const cost = Math.max(0, costOf(pk.s, d, i) - n); moveTo(i, 'hand'); log(`${sn}: ${seatName(pk.s)} plays ${cname(i)} from their discard pile for ${cost}`); withSeat(pk.s, () => playCard(i, cost, cost)); const rd = pk.e.riders; if (d.t === 'Unit' && rd) later(() => applyRiders(i, { ...rd, disc: 0 }, sn, pk.s)); else if (d.t === 'Upgrade' && rd && (rd.rgdef || rd.eopret)) { const y = inst(i); if (y && y.z === 'up') applyRiders(i, rd, sn, pk.s); else setCard(i, { rdp: { r: rd, sn, sid: pk.s, ph: phaseKey() } }); } } next(); if (sel.length) chain(); return; }
  if (pk.kind === 'resready') { for (const i of sel) { moveTo(i, 'resource', { ex: false }); log(`${sn}: ${seatName(pk.s)} resources ${cname(i)} ready. At the start of the regroup phase they defeat a resource.`); mp({ delay: { ['d' + rid(5)]: { sid: pk.s, z: null, body: 'Defeat a friendly resource.', src: pk.src, n: sn } } }); } next(); return; }
  if (pk.kind === 'scry' && pk.disc) { for (const i of sel) moveTo(i, 'discard'); log(`${sn}: ${seatName(pk.s)} discards ${sel.length ? cardList(sel) : 'nothing'}; the rest stay on top`); next(); chain(); return; }
  if (pk.kind === 'scry') { const rest = pk.ids.filter(i => !sel.includes(i)); const o = pk.own; const deck = (GAME.seats[o].deck || []).filter(i => !pk.ids.includes(i)); sp(o, { deck: [...rest, ...deck, ...sel] }); log(`${sn}: ${seatName(pk.s)} puts ${sel.length} card${sel.length === 1 ? '' : 's'} on the bottom of ${o === pk.s ? 'their' : seatName(o) + '’s'} deck and ${rest.length} back on top`); next(); chain(); return; }
  if (pk.kind === 'scrydisc') { for (const i of sel) moveTo(i, 'discard'); log(`${sn}: ${seatName(pk.s)} ${sel.length ? 'discards ' + cardList(sel) : 'discards nothing'}`); next(); chain(); return; }
  if (pk.kind === 'revdraw') { for (const i of pk.ids) { if (sel.includes(i)) moveTo(i, 'hand'); else moveTo(i, 'discard'); } log(`${sn}: ${seatName(pk.s)} draws ${cardList(sel)} and discards the rest`); next(); chain(); return; }
  if (pk.kind === 'view') { next(); chain(); return; }
  if (pk.kind === 'jumpup') { next(); jumpFinish(pk.s, pk.unit, sel, sn); return; }
  if (pk.kind === 'paydisc') { const i = sel[0]; next(); if (!i) { log(`${sn}: skipped`); return; } payRes(pk.s, pk.n); moveTo(i, 'discard'); log(`${sn}: pays ${pk.n} and discards ${cname(i)}`); chainNext(pk.s, { rest: pk.e.rest, srcCtl: pk.s }, null, sn, pk.src); return; }
  if (pk.kind === 'grpready') { let ids = sel.slice(0, pk.max); if (pk.budget != null) { let tot = 0; ids = ids.filter(i => { const c = def(inst(i)).c || 0; if (tot + c > pk.budget) return false; tot += c; return true; }); } next(); for (const i of ids) { setCard(i, { ex: false }); } mp({ lgrp: { k: phaseKey(), ids } }); if (ids.length) applyFx2(pk.s, { k: 'pfx', grp: true, ...pk.mods }, ids, sn, pk.src); log(`${sn}: readies ${cardList(ids) || 'nothing'}`); return; }
  if (pk.kind === 'lumi') { next(); for (const i of shuffleA([...sel])) moveTo(i, 'deck', { bottom: true }); const n = sel.length; log(`${sn}: ${n} unit${n === 1 ? '' : 's'} put on the bottom of the deck`); if (n) { const e2 = { k: 'buff', bp: pk.bp, bh: pk.bh, w: '', upto: true, left: n }; if (fxTargets(e2, pk.s, pk.src).length) fire([{ src: pk.src, n: sn, lab: 'choose', body: `Give ${n} unit${n > 1 ? 's' : ''} +${pk.bp}/+${pk.bh} for this phase (one at a time).`, fx: e2 }], pk.s); } return; }
  if (pk.kind === 'spark') { const i = sel[0]; next(); if (!i) return; if ((pk.dtp || []).includes(i)) { moveTo(i, 'resource', { ex: true }); log(`${sn}: ${cname(i)} was defeated this phase, so it is resourced`); } else log(`${sn}: ${cname(i)} wasn't defeated this phase`); return; }
  if (pk.kind === 'dtpret') { next(); for (const i of sel) moveTo(i, 'hand'); if (sel.length) log(`${sn}: returns ${cardList(sel)} to hand`); return; }
  if (pk.kind === 'tz2') { const i = sel[0]; next(); if (!i) return; const d = def(inst(i)); playForeign(pk.s, i, sn); if (!hasTraitW(d, pk.tr1) && !hasTraitW(d, pk.tr2) && pk.src && inst(pk.src)) { later(() => { damage(pk.src, d.c || 0, sn); log(`${sn}: ${cname(i)} isn't a ${pk.tr1} or ${pk.tr2} unit, so ${d.c || 0} damage to ${cname(pk.src)}`); }); } return; }
  if (pk.kind === 'kyloup') { const i = sel[0]; next(); if (!i || !inst(pk.host) || !['ground', 'space'].includes(inst(pk.host).z)) return; const d = def(inst(i)); const cost = costOf0(pk.s, d, i, pk.host); if (readyPay(pk.s).length < cost) { toast('Not enough resources'); return; } payRes(pk.s, cost); moveTo(i, 'up', { at: pk.host }); setCard(i, { at: pk.host }); announce(`${sn}: plays ${cname(i)} from the discard pile on ${cname(pk.host)} for ${cost}`, [i]); later(() => { fireFor(i, 'When Played', pk.s); applyFx2(pk.s, { k: 'kyloup', srcCtl: pk.s }, null, sn, pk.host); }); return; }
  if (pk.kind === 'hlook') { const i = sel[0]; next(); if (!i) { log(`${sn}: ${seatName(pk.s)} discards nothing from ${seatName(pk.own)}’s hand`); return; } const d = def(inst(i)); moveTo(i, 'discard'); announce(`${sn}: ${seatName(pk.s)} discards ${cname(i)} from ${seatName(pk.own)}’s hand`, [i]); if (pk.redraw) { draw(pk.own, 1); log(`${sn}: ${seatName(pk.own)} draws a card`); }
    if (pk.talzin && d.t === 'Unit') fire([{ src: pk.src, n: sn, lab: 'Play it?', body: `You may play ${cname(i)} from ${seatName(pk.own)}’s discard pile this phase, ignoring its aspect penalties (cost ${d.c || 0}).`, fx: { k: 'ask2', type: 'talzin', A: pk.s, card: i, yl: `Play ${cname(i)} (${d.c || 0})`, nl: 'Not now' } }], pk.s); return; }
  if (pk.kind === 'rvi') { for (const i of sel) moveTo(i, 'discard'); if (sel.length) log(`${sn}: ${seatName(pk.s)} discards ${cname(sel[0])} from ${seatName(pk.own)}’s hand`); next(); const q = GAME.meta.rvi?.[pk.rvi]; if (q) { const left = q.left - 1; if (left <= 0) { mp({ rvi: { [pk.rvi]: null } }); for (const o of q.seats) draw(o, 1); log(`${sn}: each player draws a card`); } else mp({ rvi: { [pk.rvi]: { ...q, left } } }); } return; }
  if (pk.kind === 'bogapk') { const c = sel[0]; next(); if (!c) return; const d = def(inst(c)); fire([{ src: pk.src, n: sn, lab: 'Play it?', body: `Play ${cname(c)} from your discard pile for ${pk.disc} less?`, fx: { k: 'ask2', type: 'boga', A: pk.s, card: c, disc: pk.disc, yl: `Play ${cname(c)}`, nl: 'Not now' } }], pk.s); return; }
  if (pk.kind === 'huntres') { const r = sel[0]; next(); if (!r) return; const nm = def(inst(r)).n; const ok = ctlUnits(pk.s).some(u => def(u.x).u && def(u.x).n === nm); announce(`${sn}: ${seatName(pk.s)} reveals ${cname(r)} from their resources${ok ? '' : ' (no friendly unique unit shares its name)'}`, [r]); if (ok) { moveTo(r, 'hand'); const tp = (GAME.seats[pk.s].deck || [])[0]; if (tp) moveTo(tp, 'resource', { ex: true }); log(`${sn}: returns it to hand and resources the top card of the deck`); } return; }
  if (pk.kind === 'tr4a') { next(); for (const i of sel) moveTo(i, 'discard'); log(`${sn}: ${seatName(pk.s)} discards ${cardList(sel)}`); const rest = pk.ids.filter(i => !sel.includes(i) && inst(i)?.z === 'deck'); if (!rest.length) return; if (rest.length === 1) { moveTo(rest[0], 'hand'); log(`${sn}: ${seatName(pk.by)} draws ${cname(rest[0])}`); return; } openPick({ kind: 'tr4b', s: pk.by, own: pk.by, ids: rest, elig: rest, min: 1, max: 1, e: { rest: '' }, srcName: sn, src: pk.src, title: `${sn}: draw 1 of these (the other is discarded)` }); return; }
  if (pk.kind === 'tr4b') { for (const i of pk.ids) { if (sel.includes(i)) moveTo(i, 'hand'); else moveTo(i, 'discard'); } log(`${sn}: ${seatName(pk.s)} draws ${cardList(sel)} and discards the other`); next(); return; }
  if (pk.kind === 'hanhand') { const i = sel[0]; if (i) { moveTo(i, 'resource', { ex: false }); log(`${sn}: ${seatName(pk.s)} puts a card from their hand into play as a ready resource`); mp({ adelay: { ['a' + rid(5)]: { sid: pk.s, n: sn } } }); } next(); return; }
  if (pk.kind === 'tearpk') { const i = sel[0]; next(); if (!i) { log(`${sn}: ${seatName(pk.s)} plays nothing`); return; } if (playForeign(pk.s, i, sn)) { const tp = (GAME.seats[pk.own].deck || [])[0]; if (tp) { moveTo(tp, 'resource', { ex: true }); log(`${sn}: ${seatName(pk.own)} resources the top card of their deck`); } } return; }
  if (pk.kind === 'eliapk') { const r = sel[0]; next(); if (!r) { log(`${sn}: ${seatName(pk.s)} defeats nothing`); return; } moveTo(r, 'discard'); const tp = (GAME.seats[pk.own].deck || [])[0]; if (tp) moveTo(tp, 'resource', { ex: false }); announce(`${sn}: defeats ${cname(r)}; ${seatName(pk.own)} puts the top card of their deck into play as a ready resource`); return; }
  if (pk.kind === 'defres') { for (const i of sel) moveTo(i, 'discard'); log(`${sn}: ${seatName(pk.s)} defeats a resource`); next(); return; }
  if (pk.kind === 'ochpick') { const u = sel[0]; if (u) { damage(u, pk.n, sn, { by: pk.by, ability: true }); log(`${sn}: ${seatName(pk.s)} chooses ${cname(u)}, which takes ${pk.n} damage`); sweepSoon(); } next(); chain(); return; }
  if (pk.kind === 'ppdmg') { const u = sel[0]; if (u) { damage(u, pk.n, sn, { by: pk.s, ability: true }); log(`${sn}: ${pk.n} damage to ${cname(u)}`); sweepSoon(); } next(); return; }
  if (pk.kind === 'ihnc1') { next(); if (!sel.length) return; const A = pk.s; if (sel.length === 1) { moveTo(sel[0], 'hand'); log(`${sn}: ${cname(sel[0])} returns to its owner’s hand`); return; } const ctl = sel.map(i => ctrlOf({ sid: i.split('-')[0], x: inst(i) })).filter(o => o !== A); const os = opps(A); let o = ctl.find(c => os.includes(c)) || rivalOf(A) || os[0]; if (!o) return; openPick({ kind: 'ihnc2', s: o, own: o, ids: sel, elig: sel, min: 1, max: 1, by: A, e: { rest: '' }, srcName: sn, src: pk.src, title: `${sn}: choose the unit that returns to its owner’s hand (the other goes to the bottom of its owner’s deck)` }); return; }
  if (pk.kind === 'ihnc2') { const h = sel[0] || pk.ids[0]; const other = pk.ids.find(i => i !== h); moveTo(h, 'hand'); if (other) moveTo(other, 'deck', { bottom: true }); announce(`${sn}: ${seatName(pk.s)} chooses ${cname(h)} to return to hand${other ? `; ${cname(other)} goes to the bottom of its owner’s deck` : ''}`); next(); return; }
  if (pk.kind === 'impick') { const q = GAME.meta.imp?.[pk.impId]; next(); if (q && sel[0]) { const ch = { ...q.ch, [pk.own]: sel[0] }; mp({ imp: { [pk.impId]: { ...q, ch } } }); if (q.seats.every(o => ch[o])) later(() => impFinish(pk.impId)); } return; }
  if (pk.kind === 'handtuck') { const i = sel[0]; if (i) { const bot = pk.where === 'bottom' || (pk.where === 'top or bottom' && (pk.bot || autoPick(pk.s))); moveTo(i, 'deck', bot ? { bottom: true } : {}); log(`${sn}: ${seatName(pk.s)} puts a card from their hand on the ${bot ? 'bottom' : 'top'} of their deck`); } next(); chain(); return; }
  if (pk.kind === 'restock') { for (const i of shuffleA([...sel])) moveTo(i, 'deck', { bottom: true }); log(`${sn}: ${sel.length} card${sel.length === 1 ? '' : 's'} put on the bottom of their owners’ decks`); if (pk.tok && sel.length) { const tk = Object.keys(TOKENS).find(k => new RegExp(TOKENS[k].n.split(' ').pop(), 'i').test(pk.tok)); for (let j = 0; j < sel.length; j++) if (tk) createToken(pk.s, tk); } mp({ tw: { n: sel.length, ids: sel } }); next(); chain(); return; }
  if (pk.kind === 'echpick') { const q = GAME.meta.ech?.[pk.echId]; next(); if (q) { const q2 = { ...q, ch: [...q.ch, ...sel], i: q.i + 1 }; mp({ ech: { [pk.echId]: q2 } }); later(() => echNext(pk.echId)); } return; }
  if (pk.kind === 'anyn') { let s2 = [...sel]; if (pk.hp != null) { let tot = 0; s2 = s2.filter(i => { const r = stats(i).rem; if (tot + r > pk.hp) return false; tot += r; return true; }); }
    for (const i of s2) { if (pk.act === 'defeat') defeat(i); else if (pk.act === 'exhaust') setCard(i, { ex: true }); else moveTo(i, 'hand'); }
    mp({ tw: { n: s2.length, ids: s2 } }); log(`${sn}: ${seatName(pk.s)} ${pk.act === 'return' ? 'returns' : pk.act + 's'} ${s2.length ? cardList(s2) : 'nothing'}`); sweepSoon(); next(); chain(); return; }
  if (pk.kind === 'dtuck') { if (!sel.length) { log(`${sn}: nothing is put back`); next(); return; } for (const i of sel) moveTo(i, 'deck', pk.top ? {} : { bottom: true }); try { mp({ tw: { n: sel.length, ids: [...sel] } }); } catch { } log(`${sn}: ${seatName(pk.s)} puts ${cname(sel[0])} on ${pk.top ? 'top' : 'the bottom'} of its owner’s deck`); next(); chain(); return; }
  if (pk.kind === 'resret') { for (const i of sel) { log(`${sn}: ${seatName(pk.s)} returns ${cname(i)} from their resources to their hand`); moveTo(i, 'hand'); } next(); if (sel.length) chain(); return; }
  if (pk.kind === 'search') { const rest = pk.ids.filter(i => !sel.includes(i));
    if (sel.length) announce(`${sn}: ${seatName(pk.s)} reveals ${cardList(sel)} from the top ${pk.ids.length} of their deck`, sel);
    else log(`${sn}: ${seatName(pk.s)} searched the top ${pk.ids.length} cards and took nothing`);
    if (pk.act === 'top') { for (const i of [...sel].reverse()) moveTo(i, 'deck'); for (const i of shuffleA(rest)) moveTo(i, 'deck', { bottom: true }); }
    else { for (const i of shuffleA(rest)) moveTo(i, 'deck', { bottom: true }); }
    for (const i of sel) { const d = def(inst(i));
      if (pk.act === 'draw') { moveTo(i, 'hand'); const st = GAME.seats[pk.s], r = GAME.meta.round; if (GAME.meta.phase === 'action') sp(pk.s, { drp: r, drn: (st.drp === r ? st.drn || 0 : 0) + 1 }); }
      else if (pk.act === 'resource') moveTo(i, 'resource', { ex: false });
      else if (pk.act === 'discard') moveTo(i, 'discard');
      else if (pk.act === 'play' || pk.act === 'playfree') { moveTo(i, 'hand'); const cost = pk.act === 'playfree' ? 0 : Math.max(0, costOf(pk.s, d) - (pk.disc || 0)); PLAY_FREE = pk.act === 'playfree'; try { withSeat(pk.s, () => playCard(i, cost, cost)); } finally { PLAY_FREE = false; } if (d.t === 'Unit') later(() => { const x = inst(i); if (!x || !['ground', 'space'].includes(x.z)) return; if (pk.ready) setCard(i, { ex: false }); applyRiders(i, { ...(pk.riders || {}), ready: false, disc: 0 }, sn, pk.s); if (pk.dmg) { damage(i, pk.dmg, sn, { by: pk.s, ability: true }); later(() => { if (inst(i) && hpDead(i)) defeat(i); }); } }); } }
    if (pk.act === 'discard') { try { mp({ tw: { n: sel.length, ids: sel } }); } catch { } }
    next(); if (sel.length) chain(); return; }
  if (pk.kind === 'recur') { if (sel.length) { for (const i of sel) moveTo(i, 'hand'); announce(`${sn}: ${seatName(pk.s)} returns ${cardList(sel)} from their discard pile to their hand`, []); } next(); if (sel.length) chain(); return; }
  if (pk.kind === 'disclose') { if (declined || !sel.length || !discloseOk(pk.e, sel)) { log(`${sn}: ${seatName(pk.s)} doesn’t disclose`); next(); ifNot(pk.e?.rest, pk.s, sn, pk.src); return; }
    try { mp({ disc0: sel }); } catch { } announce(`${sn}: ${seatName(pk.s)} discloses ${sel.map(i => `${cname(i)} (${(def(inst(i)).as || []).join('/')})`).join(', ')}`, sel); next(); chain(); return; }
  if (pk.kind === 'discard' || pk.kind === 'lookdisc') { if (!sel.length) { log(`${sn}: ${seatName(pk.own)} discards nothing`); next(); if (!pk.needDo) chain(); return; }
    for (const i of sel) moveTo(i, 'discard'); mp({ lastd: { k: nk(), c: sel.map(i => def(inst(i)).c || 0) }, tw: { n: sel.length, ids: sel } });
    announce(`${sn}: ${seatName(pk.own)} discards ${cardList(sel)}${pk.kind === 'lookdisc' ? ` (chosen by ${seatName(pk.s)})` : ''}`, []); later(() => watch(l => /^when a player discards a card from a hand$/.test(l)));
    next(); chain(); return; }
  next(); }
// effects that open a picker
function applyPickFx(sid, e, srcName, src) {
  const A = e.srcCtl || sid;
  if (['namecard', 'handlook', 'beguile', 'indirect', 'oppact', 'scry', 'scrydisc', 'peekhand', 'shufdisc', 'oppch', 'oppchoose', 'trench4', 'thrawnrev', 'tearres', 'slicer', 'therm', 'elia'].includes(e.k)) { applyFx2(A, e, null, srcName, src); return; }
  if (e.k === 'search') { const deck = (GAME.seats[A].deck || []).slice(0, src && inst(src) && pvUnitX(inst(src)) && pvLinesOf(src).some(q => /^If you would search a number of cards from your deck, search twice that number of cards instead$/.test(q.t)) ? e.n * 2 : e.n); if (!deck.length) { announce(`${srcName}: ${seatName(A)}’s deck is empty`); return; }
    const elig = deck.filter(i => searchOk(e.f, def(inst(i)), A));
    return openPick({ kind: 'search', s: A, own: A, ids: deck, elig, min: 0, max: e.f.max, comb: e.f.comb, act: e.act, dmg: e.dmg, disc: e.disc, ready: e.ready, riders: e.riders || {}, e: { rest: e.rest }, srcName, src, title: `${srcName}: search the top ${deck.length} cards of your deck`, note: searchNote(e) }); }
  if (e.k === 'disclose') { const hand = zoneList(A, 'hand'); if (!discloseOk(e, hand)) { announce(`${srcName}: ${seatName(A)} can’t disclose ${e.as.join(e.mode === 'all' ? ' + ' : ' or ')} from their hand`); ifNot(e.rest, A, srcName, src); return; }
    return openPick({ kind: 'disclose', s: A, own: A, ids: hand, elig: hand.filter(i => (def(inst(i)).as || []).some(a => e.as.includes(a))), min: 1, max: 99, e: { ...e }, srcName, src, title: `${srcName}: disclose ${e.as.join(e.mode === 'all' ? ' + ' : ' or ')}`, note: 'Reveal cards from your hand whose aspect icons include these. They stay in your hand.' }); }
  if (e.k === 'discard') { const hand = zoneList(A, 'hand'), elig = hand.filter(i => discOk(e, def(inst(i)))); if (!elig.length) { log(`${srcName}: ${seatName(A)} has no card to discard`); return; }
    if (e.all) return pickDone({ kind: 'discard', s: A, own: A, ids: hand, srcName, src, e: { rest: e.rest } }, hand);
    if (e.rand) { const pick = shuffleA(elig).slice(0, e.n); return pickDone({ kind: 'discard', s: A, own: A, ids: hand, srcName, src, e: { rest: e.rest } }, pick); }
    return openPick({ kind: 'discard', s: A, own: A, ids: hand, elig, min: e.upto ? 0 : Math.min(e.n, elig.length), max: Math.min(e.n, elig.length), may: e.upto, e: { rest: e.rest }, needDo: /^\W*If you do/i.test(e.rest || ''), srcName, src, title: `${srcName}: discard ${e.upto ? 'up to ' : ''}${e.n > 50 ? 'any number of' : e.n} card${e.n > 1 ? 's' : ''} from your hand` }); }
  if (e.k === 'oppdisc') { const who = e.who; let seats;
    if (/each opponent/.test(who)) seats = opps(A); else if (/each player/.test(who)) seats = live(); else if (/that player|they|its controller|that opponent/.test(who)) seats = [e.seat || defSeatOf() || (opps(A).length === 1 ? opps(A)[0] : null)].filter(Boolean); else seats = e.seat ? [e.seat] : opps(A).length === 1 ? opps(A) : null;
    if (!seats) { if (autoPick(A)) { seats = [rivalOf(A)].filter(Boolean); if (!seats.length) { log(`${srcName}: no opponent left`); return; } } else return fire([{ src, n: srcName, lab: 'Choose an opponent', body: `Choose which opponent discards: ${e.txt}`, fx: { k: 'pickseat', e, seats: opps(A), actor: A } }], A); }
    for (const o of seats) { const hand = zoneList(o, 'hand'); if (!hand.length) { log(`${srcName}: ${seatName(o)} has no cards in hand`); continue; }
      if (e.rand) { pickDone({ kind: 'discard', s: o, own: o, actor: A, ids: hand, srcName, src, e: { rest: '' } }, shuffleA(hand).slice(0, e.n)); continue; }
      const ntd = /^\s*If they do,\s*/i.test(e.rest || ''); openPick({ kind: 'discard', s: o, own: o, actor: A, ids: hand, elig: hand, min: e.may ? 0 : Math.min(e.n, hand.length), max: Math.min(e.n, hand.length), may: e.may, needDo: ntd, chainAs: A, e: { rest: seats.length === 1 ? String(e.rest || '').replace(/^\s*If they do,\s*/i, '') : '', srcCtl: A }, srcName, src, title: `${srcName}: ${seatName(A)} makes you discard ${e.n > 1 ? e.n + ' cards' : 'a card'} from your hand`, note: e.may ? 'You may decline.' : 'Choose which card to discard.' }); }
    return; }
  if (e.k === 'lookdisc') { const os = opps(A); const o = e.seat || (os.length === 1 ? os[0] : autoPick(A) ? rivalOf(A) : null);
    if (!o) return fire([{ src, n: srcName, lab: 'Choose an opponent', body: `Choose whose hand to look at: ${e.txt}`, fx: { k: 'pickseat', e, seats: os, actor: A } }], A);
    const hand = zoneList(o, 'hand'); log(`${srcName}: ${seatName(A)} looks at ${seatName(o)}’s hand`); if (!hand.length) { log(`${srcName}: ${seatName(o)} has no cards in hand`); return; }
    const elig = hand.filter(i => discOk(e, def(inst(i)))); return openPick({ kind: 'lookdisc', s: A, own: o, actor: A, ids: hand, elig, min: elig.length ? 1 : 0, max: 1, e: { rest: e.rest }, srcName, src, title: `${srcName}: ${seatName(o)}’s hand`, note: elig.length ? `Choose a${/unit|event/.test(e.what) ? ' ' + e.what : ' card'} to discard.` : 'There is nothing you can discard.' }); }
  if (e.k === 'mill') { let o = /your/.test(e.who) ? A : /defending/.test(e.who) ? defSeatOf() : e.seat || null; const cands = /^a$/.test(e.who) ? live() : opps(A);
    if (/each opponent/.test(e.who)) { for (const x of opps(A)) millN(x, e.n, srcName); return later(() => chainNext(A, e, null, srcName, src)); }
    if (!o) { if (cands.length === 1) o = cands[0]; else if (autoPick(A)) o = /^a$/.test(e.who) ? rivalOf(A) : rivalOf(A); else return fire([{ src, n: srcName, lab: 'Choose a deck', body: `Choose whose deck: ${e.txt}`, fx: { k: 'pickseat', e, seats: cands, actor: A } }], A); }
    millN(o, e.n, srcName); return later(() => chainNext(A, e, null, srcName, src)); } }
function echNext(id) { const q = GAME.meta.ech?.[id]; if (!q) return;
  while (q.i < q.seats.length) { const o = q.seats[q.i]; const ids = ctlUnits(o).filter(u => !q.nl || !isLdrU(u.iid, u.x)).map(u => u.iid); if (!ids.length) { q.i++; continue; }
    mp({ ech: { [id]: { ...q } } }); openPick({ kind: 'echpick', s: o, own: o, ids, elig: ids, min: q.act === 'bouncewipe' ? 0 : 1, max: 1, may: q.act === 'bouncewipe', echId: id, act: q.act, srcName: q.sn, src: q.src, title: `${q.sn}: choose a unit you control` }); return; }
  mp({ ech: { [id]: null } }); const all = allCards().filter(o => ['ground', 'space'].includes(o.x.z));
  if (q.act === 'bouncewipe') { for (const i of q.ch) moveTo(i, 'hand'); const rest = allCards().filter(o => ['ground', 'space'].includes(o.x.z) && !isLdrU(o.iid, o.x)); for (const o of rest) defeat(o.iid); announce(`${q.sn}: ${q.ch.length ? q.ch.map(cname).join(', ') + ' returned to hand; ' : ''}${rest.length} non-leader unit${rest.length === 1 ? '' : 's'} defeated`); sweepSoon(); return; }
  if (q.act === 'defeat') { for (const i of q.ch) defeat(i); announce(`${q.sn}: defeats ${q.ch.map(cname).join(', ') || 'nothing'}`); }
  else if (q.act === 'dmg') { for (const i of q.ch) damage(i, q.n, q.sn, { by: q.A, ability: true }); announce(`${q.sn}: ${q.n} damage to ${q.ch.map(cname).join(', ')}`); }
  else { const hit = all.filter(o => !q.ch.includes(o.iid)); for (const o of hit) damage(o.iid, q.n, q.sn, { by: q.A, ability: true }); announce(`${q.sn}: ${q.n} damage to each unit not chosen (${hit.length})`); }
  sweepSoon(); }
function totDmg() { return allCards().filter(o => ['ground', 'space', 'base'].includes(o.x.z)).reduce((a, o) => a + (o.x.d || 0), 0) + Object.values(GAME.meta.dph?.l || []).reduce((a, u) => a + (u.dd || 0), 0); }
function jumpFinish(A, t, ups, sn) { for (const u of ups) if (inst(u)?.z === 'up') moveTo(u, 'hand'); const nm = def(inst(t)).n; moveTo(t, 'hand'); mp({ disc: { ['w' + nk()]: { s: A, n: 99, f: { name: nm }, left: 1, until: 'phase', k: phaseKey(), src: sn, riders: {} } } }); log(`${sn}: returns ${cname(t)}${ups.length ? ` and ${cardList(ups)}` : ''} to hand; the next copy of ${nm} you play this phase is free`); }
function allTraits() { if (!window.__CTRS) window.__CTRS = [...new Set(Object.values(BY).flatMap(c => c?.tr || []))].sort(); return window.__CTRS; }
function aiTraitName(A) { const cnt = {}; for (const o of opps(A)) for (const u of unitsOf(o)) for (const t of def(u.x).tr || []) cnt[t] = (cnt[t] || 0) + 1 + (hasKw(def(u.x), 'Sentinel') ? 1 : 0); for (const o of opps(A)) for (const i of zoneList(o, 'hand')) for (const t of def(inst(i)).tr || []) cnt[t] = (cnt[t] || 0) + 0.5; const b = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]; return b ? b[0] : 'Force'; }
function allNames() { if (!window.__CNAMES) window.__CNAMES = [...new Set(Object.values(BY).filter(c => c && c.n && c.t !== 'Base').map(c => c.n))].sort(); return window.__CNAMES; }
function unknownCards(o) { return [...zoneList(o, 'hand'), ...(GAME.seats[o].deck || [])]; }
function aiNameCard(A, e) { const D = i => def(inst(i)); let pool;
  const o = e.looked || (e.mode === 'spy' || e.mode === 'zuck' ? defSeatOf() : null) || rivalOf(A);
  if (e.mode === 'tax' && e.looked) pool = zoneList(e.looked, 'hand'); else if (e.mode === 'noab') { const inPlay = opps(A).flatMap(q => ctlUnits(q).filter(u => u.iid.split('-')[0] === q && !isLdrU(u.iid, u.x)).map(u => u.iid)); pool = inPlay.length ? inPlay : opps(A).flatMap(unknownCards); } else if (['noplay', 'jam', 'tax'].includes(e.mode)) pool = opps(A).flatMap(unknownCards); else pool = o ? unknownCards(o) : [];
  pool = pool.filter(i => D(i).t !== 'Leader'); if (!pool.length) return allNames()[0]; const cnt = {}; for (const i of pool) { const n = D(i).n; cnt[n] = (cnt[n] || 0) + 1 + (D(i).c || 0) * 0.05; } return Object.entries(cnt).sort((a, b) => b[1] - a[1])[0][0]; }
function firstActOk(sid) { if (GAME?.meta?.phase !== 'action') return false; const a = GAME.meta.acts; return !(a && a.k === phaseKey() && (a.s?.[sid] || 0) > 0); }
function namedBlock(sid, d, iid) { if (/Play only as your first action in the action phase/i.test(d?.tx || '') && !firstActOk(sid)) return `${d.n} can only be played as your first action in the action phase`; { const ne = GAME?.meta?.noev?.[sid]; if (ne && ne.k === phaseKey() && d.t === 'Event') return `You can’t play events this phase (${ne.sn})`; if (/This card can['’]t be played from your hand/i.test(d.tx || '') && (!iid || inst(iid)?.z === 'hand')) return `${d.n} can’t be played from your hand`; } const L = Object.values(GAME?.meta?.named || {}).filter(Boolean); for (const q of L) { if (q.name !== d.n) continue; if (q.mode === 'jam' && q.k === phaseKey()) return `${d.n} can’t be played this phase (${q.sn})`; if (q.mode === 'noplay' && q.by !== sid && namedLive(q)) return `${d.n} can’t be played while ${q.sn} is in play`; } return null; }
function namedTax(sid, d) { let n = 0; for (const q of Object.values(GAME?.meta?.named || {})) if (q && q.mode === 'tax' && q.name === d.n && q.by !== sid && namedLive(q)) n += q.n; return n; }
function namedLive(q) { const u = inst(q.src); return !!u && ['ground', 'space'].includes(u.z) && u.k === q.k2; }
function applyNamed(A, e, nm, sn, src) { nm = String(nm || '').trim(); const real = allNames().find(n => n.toLowerCase() === nm.toLowerCase()) || nm; announce(`${sn}: ${seatName(A)} names “${real}”`);
  const handOf = o => zoneList(o, 'hand'), match = i => (def(inst(i)).n || '').toLowerCase() === real.toLowerCase();
  if (['noplay', 'jam', 'tax'].includes(e.mode)) { mp({ named: { ['n' + rid(5)]: { mode: e.mode, name: real, by: A, src, k2: inst(src)?.k, k: phaseKey(), n: e.n || 0, sn } } }); return; }
  if (e.mode === 'noab') { const kk = inst(src)?.k; let c = 0; for (const o of opps(A)) for (const [i, x] of Object.entries(GAME.seats[o].cards)) if (def(x).n === real && BY[x.c]?.t !== 'Leader') { setCard(i, { noab: { gsrc: src, gk: kk } }); c++; } log(`${sn}: ${c} opponent card${c === 1 ? '' : 's'} named ${real} lose all abilities while ${cname(src)} is in play`); return; }
  if (e.mode === 'handdisc') { const os = opps(A).filter(o => handOf(o).length); const o = e.seat || (os.length === 1 ? os[0] : (isBot(A) && aiLevel()) ? os.sort((a, b) => handOf(b).filter(match).length - handOf(a).filter(match).length)[0] : os[0]); if (!o) { log(`${sn}: no opponent has cards in hand`); return; } const hit = handOf(o).find(match); announce(`${sn}: ${seatName(o)} reveals their hand${hit ? ` and discards ${cname(hit)}` : `; no card named ${real}`}`); if (!isBot(A)) openPick({ kind: 'view', s: A, own: o, ids: handOf(o), elig: [], min: 0, max: 0, may: true, e: { rest: '' }, srcName: sn, src, title: `${sn}: ${seatName(o)}’s hand` }); if (hit) moveTo(hit, 'discard'); return; }
  if (e.mode === 'spy' || e.mode === 'xp') { const o = e.mode === 'spy' ? defSeatOf() : (e.seat || rivalOf(A)); if (!o) { log(`${sn}: no defending player`); return; } const k = handOf(o).filter(match).length; announce(`${sn}: ${seatName(o)} reveals their hand: ${k} card${k === 1 ? '' : 's'} named ${real}`); if (!isBot(A)) openPick({ kind: 'view', s: A, own: o, ids: handOf(o), elig: [], min: 0, max: 0, may: true, e: { rest: '' }, srcName: sn, src, title: `${sn}: ${seatName(o)}’s hand` }); for (let j = 0; j < k; j++) { if (e.mode === 'spy') createToken(A, 'spy'); else if (src && inst(src)) giveExp(src, 1); } return; }
  if (e.mode === 'zuck') { const o = defSeatOf(); if (!o) return; const tp = (GAME.seats[o].deck || [])[0]; if (!tp) return; const hit = match(tp); moveTo(tp, 'discard'); announce(`${sn}: discards ${cname(tp)} from ${seatName(o)}’s deck${hit ? ` — it matches, +${e.n}/+0 for this attack` : ''}`, [tp]); if (hit) applyFx2(A, { k: 'atkmod', ap: e.n }, null, sn, src); return; } }
function playForeign(A, i, sn, paid) { const x = inst(i); if (!x) return false; PAY_LAST = { iid: i, n: paid || 0 }; const d = def(x); const own = i.split('-')[0];
  if (d.t === 'Unit') { const ar = (d.ar || ['Ground'])[0].toLowerCase(); moveTo(i, ar, { ex: true, ctrl: own === A ? undefined : A }); setCard(i, { pr: GAME.meta.round, ...(hasKw(d, 'Shielded') ? { sh: 1 } : {}) }); announce(`${sn}: ${seatName(A)} plays ${cname(i)}${paid ? ` (paying ${paid})` : ' for free'}`, [i]); if (!hasKw(d, 'Shielded') && hasKw(def(inst(i)), 'Shielded')) setCard(i, { sh: 1 }); later(() => { if (!pvPlayed(i, A)) fireFor(i, 'When Played', A); playWatch(A, 'unit', i); }); return true; }
  if (d.t === 'Event') { moveTo(i, 'discard'); announce(`${sn}: ${seatName(A)} plays ${cname(i)}${paid ? ` (paying ${paid})` : ' for free'}`, [i]); if (!evNoAb(A, i)) fire([{ src: i, n: d.n, lab: 'Event', body: evBody(d.tx) }], A); playWatch(A, 'event', i); return true; }
  if (own === A && d.t === 'Upgrade') { moveTo(i, 'hand'); mp({ disc: { ['w' + nk()]: { s: A, n: 99, f: { iid: i }, left: 1, until: 'turn', k: phaseKey(), src: sn, riders: {} } } }); announce(`${sn}: ${seatName(A)} takes ${cname(i)} to play it${paid ? ` (paid ${paid})` : ' for free'}`, [i]); return true; }
  log(`${sn}: ${cname(i)} is an upgrade; play it by hand`); return false; }
function cockyStep(A, u, k, sn, src, e) { const ids = (GAME.seats[A].deck || []).slice(0, k + 1); const tot = ids.reduce((a, i) => a + (def(inst(i)).c || 0), 0);
  if (ids.length <= k) return cockyEnd(A, u, k, sn, e); announce(`${sn}: revealed ${cardList(ids)} (total cost ${tot})`, ids);
  if (k + 1 >= e.max) return cockyEnd(A, u, k + 1, sn, e);
  fire([{ src, n: sn, lab: 'Reveal another?', body: `Revealed so far: ${ids.length} card${ids.length > 1 ? 's' : ''}, total cost ${tot}. ${tot <= e.lim ? `If you stop now, ${cname(u)} takes ${tot} damage.` : `Total is over ${e.lim}, so no damage.`}`, fx: { k: 'ask2', type: 'cocky', A, u, n: k + 1, tot, max: e.max, lim: e.lim, yl: 'Reveal another card', nl: 'Stop' } }], A); }
function cockyEnd(A, u, k, sn, e) { const ids = (GAME.seats[A].deck || []).slice(0, k); const tot = ids.reduce((a, i) => a + (def(inst(i)).c || 0), 0); const rest = (GAME.seats[A].deck || []).slice(k); sp(A, { deck: [...rest, ...shuffleA(ids)] });
  if (tot <= e.lim && inst(u) && ['ground', 'space'].includes(inst(u).z)) { damage(u, tot, sn, { by: A, ability: true }); announce(`${sn}: total cost ${tot}, so ${cname(u)} takes ${tot} damage`); sweepSoon(); } else announce(`${sn}: total cost ${tot} is over ${e.lim}, so no damage`); }
function runEyeAld(r) { const l = GAME.meta.eyed || []; if (!l.length) return; const now = l.filter(x => x.r <= r), keep = l.filter(x => x.r > r); mp({ eyed: keep }); for (const x of now) { const us = allCards().filter(o => inPlayU(o.iid) && zCtl(o.iid) !== x.A).map(o => o.iid); if (!us.length) { log(`${x.sn}: no enemy units`); continue; } for (const u of us) { const payer = zCtl(u); fire([{ src: null, n: x.sn, lab: `${seatName(payer)} decides`, body: `Pay ${x.n} or ${cname(u)} is exhausted.`, fx: { k: 'ask2', type: 'unless', A: x.A, o: payer, u, act: 'exh', alt: 'pay', pay: x.n, yl: `Pay ${x.n}`, nl: `Exhaust ${cname(u)}` } }], payer); } } }
function runActDelays() { const d = GAME.meta.adelay || {}; for (const [id, x] of Object.entries(d)) { if (!x) continue; mp({ adelay: { [id]: null } }); const rs = zoneList(x.sid, 'resource'); if (!rs.length) continue;
  if (isBot(x.sid) || rs.length === 1) { const r = [...rs].sort((a, b) => (inst(b).ex ? 1 : 0) - (inst(a).ex ? 1 : 0))[0]; moveTo(r, 'discard'); log(`${x.n}: ${seatName(x.sid)} defeats a resource (${cname(r)})`); }
  else openPick({ kind: 'defres', s: x.sid, own: x.sid, ids: rs, elig: rs, min: 1, max: 1, e: { rest: '' }, srcName: x.n, src: null, title: `${x.n}: defeat a resource you control` }); } }
function aiAsk2(e) {
  if (e.type === 'pv') return pvAiAsk(e);
  if (e.type === 'bolster') return aiBolster(e);
  if (e.type === 'retplay' || e.type === 'retcard' || e.type === 'revself') return true; if (e.type === 'weakself') return (inst(e.card)?.wk || 0) < 3; if (e.type === 'lyon') return true; if (e.type === 'healor') { const u = inst(e.card); return !!u && (stats(e.card).rem <= 2 || baseRem(e.A) > 12); } if (e.type === 'rdyexr') return zoneList(e.A, 'resource').includes(e.card); if (e.type === 'k2so') { const b = baseOf(e.o); const rem = b ? (def(inst(b)).h || 30) - (inst(b).d || 0) : 99; return rem <= 8 || !zoneList(e.o, 'hand').length || zoneList(e.o, 'hand').length <= 1; } if (e.type === 'trask') return baseRem(e.A) <= 8;
  if (e.type === 'rdyex') return inst(e.card) ? ctrlOf({ sid: e.card.split('-')[0], x: inst(e.card) }) === e.A : true;
  if (e.type === 'latts') { const c = e.card; const p = inst(c) ? stats(c).p : 0; return !allCards().some(o => o.x.z === 'ground' && ctrlOf(o) !== e.A && !o.x.sh && stats(o.iid).rem === p + 1); }
  if (e.type === 'qgj' || e.type === 'credamb' || e.type === 'again') return true;
  if (e.type === 'ownplay') return true; if (e.type === 'dp') return readyPay(e.A).length >= lplayCost(e);
  if (e.type === 'keeper') return true;
  if (e.type === 'talzin') return readyPay(e.A).length >= costIgn(e.A, def(inst(e.card)), e.card);
  if (e.type === 'boga') return readyPay(e.A).length >= Math.max(0, costOf(e.A, def(inst(e.card)), e.card) - e.disc);
  if (e.type === 'rwalk') { const b = baseOf(e.A), dmg = b ? inst(b).d || 0 : 0; return keepVal(e.A, e.card) >= 1.2 || dmg < 2; }
  if (e.type === 'foresee') { const c = Math.max(0, costOf(e.A, def(inst(e.card)), e.card) - e.disc); return readyPay(e.A).length >= c && keepVal(e.A, e.card) >= 1; }
  if (e.type === 'verm') { const d = def(inst(e.card)); return ['Unit', 'Event'].includes(d.t) && (d.c || 0) >= 1; }
  if (e.type === 'cocky') { const r = stats(e.u).rem; return e.tot < r && e.tot <= e.lim - 4; }
  if (e.type === 'unless') { const x = inst(e.u); if (!x) return false; const d = def(x), st = stats(e.u), val = (d.c || 0) + st.p / 2; const o = e.o;
    if (e.alt === 'no') { const lethal = e.act === 'dmg' && !x.sh && st.rem <= e.n; return lethal && val >= 3; }
    if (e.alt === 'worse') return val >= 3;
    const lethal = e.act === 'dmg' && !x.sh && st.rem <= e.n, matters = e.act === 'dmg' ? lethal || e.n >= st.rem / 2 : e.act === 'exh' ? !x.ex && st.p >= 3 : val >= 3;
    if (e.alt === 'disc') return matters && zoneList(o, 'hand').length >= (lethal ? 1 : 3) && val >= 2;
    if (e.alt === 'pay') return matters && readyPay(o).length >= e.pay && val >= e.pay; return false; }
  if (e.type === 'oppchoose') { const A = e.A; const v1 = Math.min(6, resCount(A).all - resCount(A).ready) * 0.6 + (zoneList(A, 'hand').length ? 0.5 : 0); const ex = ctlUnits(A).filter(u => u.x.ex); const best = ex.reduce((b, u) => Math.max(b, stats(u.iid).p + (hasTraitW(def(u.x), 'Wookiee') ? 4 : 0)), 0); return v1 <= best; }
  if (e.type === 'worseplay') return true;
  return false; }
function lplayList(sid) { const k = phaseKey(); return Object.entries(GAME?.meta?.lplay || {}).filter(([, q]) => q && q.A === sid && q.k === k && inst(q.card)?.z === 'discard'); }
function lplayCost(q) { const d = def(inst(q.card)); if (q.type === 'dp') return q.free ? 0 : Math.max(0, (q.ign ? costIgn(q.A, d, q.card) : costOf(q.A, d, q.card)) - (q.disc || 0)); return q.type === 'boga' ? Math.max(0, costOf(q.A, d, q.card) - (q.disc || 0)) : costIgn(q.A, d, q.card); }
function useLplay(id) { const q = GAME.meta.lplay?.[id]; if (!q || q.k !== phaseKey() || inst(q.card)?.z !== 'discard') { toast('That play has expired'); return; } if (GAME.meta.phase !== 'action') { toast('Only in the action phase'); return; } if (readyPay(q.A).length < lplayCost(q)) { toast(`Needs ${lplayCost(q)} ready resources`); return; } mp({ lplay: { [id]: null } }); resolveAsk2({ ...q, later: true }, true, q.sn, q.src); }
function resolveAsk2(e, yes, sn, src) {
  if (e.type === 'bolster') { if (!yes) { log(`${sn}: Bolster not used`); return; } if (!inPlayU(e.card) || !inPlayU(e.to)) { log(`${sn}: Bolster can't be used now`); return; } defeat(e.card); later(() => { if (!inPlayU(e.to)) return; setCard(e.to, { xp: (inst(e.to).xp || 0) + e.n }); log(`Bolster ${e.n}: ${cname(e.to)} gets ${e.n} Experience token${e.n > 1 ? 's' : ''}`); }); return; }
  if (e.type === 'pv') return pvAsk(e, yes, sn, src);
  if (e.type === 'retplay') { if (yes && inst(e.card)?.z === 'hand') playForeign(e.A, e.card, sn, 0); return; }
  if (e.type === 'healor') { const u = e.card; if (yes && inPlayU(u)) { const d = inst(u).d || 0; setCard(u, { d: Math.max(0, d - e.n) }); log(`${sn}: heals ${Math.min(d, e.n)} from ${cname(u)}`); } else { const b = baseOf(e.A); if (b) { const d = inst(b).d || 0; setCard(b, { d: Math.max(0, d - e.n) }); log(`${sn}: ${seatName(e.A)} heals ${Math.min(d, e.n)} from their base`); } } return; }
  if (e.type === 'lyon') { const u = e.card; if (!inPlayU(u)) return; const x = inst(u); setCard(u, yes ? { xp: (x.xp || 0) + 1 } : { sh: (x.sh || 0) + 1 }); log(`${sn}: ${cname(u)} gets another ${yes ? 'Experience' : 'Shield'} token`); return; }
  if (e.type === 'weakself') { if (!yes || !inPlayU(e.card)) { log(`${sn}: no Weakness token given`); return; } setCard(e.card, { wk: (inst(e.card).wk || 0) + 1 }); log(`${sn}: ${cname(e.card)} gets a Weakness token`); if (String(e.rest || '').trim()) fire([{ src: e.card, n: sn, lab: 'then', body: e.rest }], e.A); return; }
  if (e.type === 'k2so') { const o = e.o; if (!GAME.seats[o]) return; if (yes || !zoneList(o, 'hand').length) { const b = baseOf(o); if (b) { damage(b, e.n, sn, { by: e.A, ability: true }); log(`${sn}: ${e.n} damage to ${seatName(o)}’s base`); } return; } applyFx2(e.A, { k: 'oppdisc', who: 'that player', seat: o, n: 1, txt: 'that player discards a card from their hand.', srcCtl: e.A, rest: '' }, null, sn, src); return; }
  if (e.type === 'rdyexr') { const c = e.card; if (!inst(c) || inst(c).z !== 'resource') return; setCard(c, { ex: !yes }); log(`${sn}: ${yes ? 'readies' : 'exhausts'} ${cname(c)}`); return; }
  if (e.type === 'revself') { if (!yes || inst(e.card)?.z !== 'hand') { log(`${sn}: ${seatName(e.A)} keeps it hidden`); return; } announce(`${sn}: ${seatName(e.A)} reveals ${cname(e.card)} from their hand`); if (String(e.rest || '').trim()) fire([{ src: e.card, n: sn, lab: 'reveal', body: e.rest }], e.A); return; }
  if (e.type === 'retcard') { const c = e.card; if (!yes || !inst(c)) return; log(`${sn}: returns ${cname(c)} to its owner’s hand`); moveTo(c, inst(c).tok ? 'gone' : 'hand'); return; }
  if (e.type === 'trask') { const c = e.card; if (!inst(c) || inst(c).z !== 'discard') return; if (yes) { moveTo(c, 'deck', { bottom: true }); const b = baseOf(e.A); if (b) { const was = inst(b).d || 0; setCard(b, { d: Math.max(0, was - 3) }); } log(`${sn}: ${cname(c)} goes on the bottom of the deck; heals 3 from ${seatName(e.A)}’s base`); } else { moveTo(c, 'hand'); log(`${sn}: returns ${cname(c)} to hand`); } return; }
  if (e.type === 'rdyex') { const c = e.card; if (!inst(c) || !['ground', 'space'].includes(inst(c).z)) return; setCard(c, { ex: !yes }); log(`${sn}: ${yes ? 'readies' : 'exhausts'} ${cname(c)}`); return; }
  if (e.type === 'latts') { const c = e.card; if (inst(c) && ['ground', 'space'].includes(inst(c).z)) { if (yes) setCard(c, { sh: (inst(c).sh || 0) + 1 }); else setCard(c, { xp: (inst(c).xp || 0) + 1 }); log(`${sn}: gives ${cname(c)} ${yes ? 'a Shield' : 'an Experience'} token`); } if (String(e.rest || '').trim()) later(() => chainNext(e.A, { rest: e.rest, srcCtl: e.A }, null, sn, src)); return; }
  if (e.type === 'again') { const l = e.ldr, x = l && inst(l); if (!yes || !x) return; if (x.z === 'leader') { if (x.ex || readyPay(e.A).length < e.pay) return; if (e.pay) payRes(e.A, e.pay); setCard(l, { ex: true }); } else { if (x.agr === GAME.meta.round) return; setCard(l, { agr: GAME.meta.round }); } log(`${sn}: ${seatName(e.A)} uses ${e.ab.n}’s “${e.ab.lab}” ability again`); fire([{ ...e.ab, again: 1 }], e.A); return; }
  if (e.type === 'qgj') { if (!yes || !inst(e.card)) return; fire(timedAbilities(e.card, 'When Played').map(a => ({ ...a, lab: 'When Played (again)' })), e.A); return; }
  if (e.type === 'credamb') { if (!yes || !inst(e.card)) return; sp(e.A, { credits: Math.max(0, (GAME.seats[e.A].credits || 0) - 1) }); const r = zoneList(e.A, 'resource').find(i => inst(i).ex); if (r) setCard(r, { ex: false }); setCard(e.card, { pkw: `${phaseKey()}|Ambush` }); log(`${sn}: defeats a Credit token to pay 1 of the cost; ${cname(e.card)} gains Ambush for this phase`); if (!hasKw(BY[inst(e.card).c] || {}, 'Ambush')) fire([{ src: e.card, n: cname(e.card), lab: 'Ambush', body: 'You may ready this unit and attack an enemy unit with it.' }], e.A); return; }
  if (e.type === 'dp') { const c = e.card; if (!yes || inst(c)?.z !== 'discard') return; const cost = lplayCost(e); if (readyPay(e.A).length < cost) { log(`${sn}: not enough resources`); return; } if (cost) payRes(e.A, cost); playForeign(e.A, c, sn, cost); if (e.wk) later(() => { if (inPlayU(c)) { setCard(c, { wk: (inst(c).wk || 0) + e.wk }); log(`${sn}: ${cname(c)} gets ${e.wk} Weakness token${e.wk > 1 ? 's' : ''}`); } }); return; }
  if (e.type === 'ownplay') { const c = e.card; if (!yes || !inst(c)) return; if (e.shd) setCard(c, { pkw: `${phaseKey()}|Shielded` }); playForeign(e.A, c, sn); return; }
  if ((e.type === 'talzin' || e.type === 'boga') && !yes && !e.later && inst(e.card)?.z === 'discard') { mp({ lplay: { ['l' + rid(5)]: { type: e.type, A: e.A, card: e.card, disc: e.disc || 0, k: phaseKey(), sn, src } } }); log(`${sn}: ${seatName(e.A)} may still play ${cname(e.card)} from the discard pile this phase`); return; }
  if (e.type === 'keeper') { if (!yes) return; for (const i of e.ids) if (inst(i)?.z === 'hand') moveTo(i, 'discard'); applyFx2(e.A, { k: 'atkmod', ap: e.n, ow: true }, null, sn, src); return; }
  if (e.type === 'talzin') { const c = e.card; if (!yes || inst(c)?.z !== 'discard') return; const d = def(inst(c)); const cost = costIgn(e.A, d, c); if (readyPay(e.A).length < cost) { log(`${sn}: not enough resources`); return; } payRes(e.A, cost); playForeign(e.A, c, sn, cost); return; }
  if (e.type === 'boga') { const c = e.card; if (!yes || inst(c)?.z !== 'discard') return; const cost = Math.max(0, costOf(e.A, def(inst(c)), c) - e.disc); if (readyPay(e.A).length < cost) { log(`${sn}: not enough resources`); return; } payRes(e.A, cost); playForeign(e.A, c, sn, cost); return; }
  if (e.type === 'rwalk') { const c = e.card; if (!inst(c)) return; if (yes) { moveTo(c, 'hand'); log(`${sn}: ${seatName(e.A)} draws the top card`); } else { moveTo(c, 'discard'); const b = baseOf(e.A); if (b) setCard(b, { d: Math.max(0, (inst(b).d || 0) - e.n) }); announce(`${sn}: ${seatName(e.A)} discards ${cname(c)} and heals ${e.n} from their base`); } return; }
  if (e.type === 'foresee') { if (!yes) { log(`${sn}: ${seatName(e.A)} doesn’t use the Force`); return; } sp(e.A, { force: false }); GAME.seats[e.A].force = false; later(() => watch(l => l === 'when you use the force', e.A)); topPlay(e.A, { disc: e.disc }, 'play', sn, src); return; }
  if (e.type === 'verm') { const c = e.card; if (!yes || !inst(c)) { log(`${sn}: ${seatName(e.o)} doesn’t play it`); return; } const cost = def(inst(c)).c || 0; if (!playForeign(e.o, c, sn)) return; const others = live().filter(o => o !== e.o); const g = others.length === 1 ? others[0] : e.A !== e.o ? e.A : [...others].sort((a, b) => baseRem(b) - baseRem(a))[others.length - 1]; if (g && cost) { sp(g, { credits: (GAME.seats[g].credits || 0) + cost }); log(`${sn}: ${seatName(g)} creates ${cost} Credit token${cost > 1 ? 's' : ''}`); } return; }
  if (e.type === 'cocky') { if (yes) cockyStep(e.A, e.u, e.n, sn, src, e); else cockyEnd(e.A, e.u, e.n, sn, e); return; }
  if (e.type === 'oppchoose') { const b = (yes ? e.o1 : e.o2).replace(/^You (\w)/, (_, c) => c.toUpperCase()); announce(`${sn}: ${seatName(e.o)} chooses for ${seatName(e.A)}: ${yes ? e.o1 : e.o2}`); fire([{ src, n: sn, lab: 'chosen option', body: b }], e.A); return; }
  if (e.type === 'worseplay') { if (!yes) { log(`${sn}: ${seatName(e.A)} doesn’t play It’s Worse`); return; } const c = e.card; if (!inst(c)) return; moveTo(c, 'hand'); log(`${sn}: ${seatName(e.A)} plays It’s Worse for free`); withSeat(e.A, () => playCard(c, 0, 0)); return; }
  if (e.type === 'unless') { const x = inst(e.u); if (!x || !['ground', 'space'].includes(x.z)) return; const o = e.o, A = e.A;
    if (yes) {
      if (e.alt === 'disc') { const hand = zoneList(o, 'hand'); if (!hand.length) yes = false; else { log(`${sn}: ${seatName(o)} discards a card to protect ${cname(e.u)}`); openPick({ kind: 'discard', s: o, own: o, ids: hand, elig: hand, min: 1, max: 1, e: { rest: '' }, srcName: sn, src, title: `${sn}: discard a card from your hand` }); return; } }
      if (e.alt === 'pay') { if (readyPay(o).length < e.pay) yes = false; else { payRes(o, e.pay); log(`${sn}: ${seatName(o)} pays ${e.pay} to protect ${cname(e.u)}`); return; } }
      if (e.alt === 'no') { announce(`${sn}: ${seatName(o)} says “no”, so ${seatName(A)} draws ${e.drw}`); draw(A, e.drw); return; }
      if (e.alt === 'worse') { announce(`${sn}: ${seatName(o)} says “It could be worse.”`); const c = [...zoneList(A, 'hand'), ...zoneList(A, 'resource')].find(i => /^It's Worse$/i.test(String(def(inst(i)).n || '').replace(/[’]/g, "'"))); if (c) fire([{ src, n: sn, lab: 'It’s Worse', body: 'You may play It’s Worse from your hand or resources for free.', fx: { k: 'ask2', type: 'worseplay', A, card: c, yl: 'Play It’s Worse for free', nl: 'No' } }], A); return; } }
    if (e.act === 'dmg') { damage(e.u, e.n, sn, { by: A, ability: true }); log(`${sn}: ${e.n} damage to ${cname(e.u)}`); sweepSoon(); }
    else if (e.act === 'exh') { setCard(e.u, { ex: true }); log(`${sn}: ${cname(e.u)} is exhausted`); }
    else { moveTo(e.u, 'hand'); log(`${sn}: ${cname(e.u)} returns to its owner’s hand`); } } }
function impFinish(id) { const q = GAME.meta.imp?.[id]; if (!q) return; mp({ imp: { [id]: null } }); const ss = q.seats.filter(o => q.ch[o] && inst(q.ch[o]) && ['ground', 'space'].includes(inst(q.ch[o]).z)); if (ss.length < 2) { log(`${q.sn}: not enough units chosen`); return; }
  const ord = order().filter(o => ss.includes(o)); const moves = [];
  for (let i = 0; i < ord.length; i++) { const taker = ord[i], from = ord[(i - 1 + ord.length) % ord.length]; const u = q.ch[from]; moves.push([u, taker]); }
  for (const [u, taker] of moves) { const own = u.split('-')[0]; setCard(u, { ctrl: own === taker ? null : taker }); mp({ delay: { ['d' + rid(5)]: { sid: taker, iid: u, k: inst(u).k, act: 'ctlret', n: q.sn, body: '' } } }); }
  announce(`${q.sn}: ${moves.map(([u, tk]) => `${seatName(tk)} takes ${cname(u)}`).join(', ')}. Each returns at the start of the regroup phase.`); }
function giveExp(i, n) { setCard(i, { xp: (inst(i).xp || 0) + n }); }
function twList(q, sid) { const tw = GAME.meta.tw; if (!tw || !(tw.ids || []).length || !/defeated this way$/i.test(String(q || ''))) return null; const A = tw.A || sid; const ctl = i => tw.ctl?.[i] || i.split('-')[0]; let l = tw.ids.filter(i => !inPlayU(i) || stats(i).rem <= 0); if (/\benemy\b/i.test(q)) l = l.filter(i => ctl(i) !== A); else if (/\bfriendly\b/i.test(q)) l = l.filter(i => ctl(i) === A); const w = String(q).replace(/\b(the number of|friendly|enemy|other|each|units?|tokens?|cards?|defeated|this way)\b/gi, '').trim(); if (w) l = l.filter(i => inst(i) && unitHas({ x: inst(i), iid: i }, w)); return l; }
function twCount(q) { { const l = twList(q); if (l) return l.length; } const tw = GAME.meta.tw; if (!tw) return 0; const m = String(q || '').replace(/[’]/g, "'").match(/^(?:the number of )?(?:(?:cards|units|resources|tokens|damage)\s+)?((?:[^ ]+ )*?)(cards?|units?|resources?|tokens?|damage)?\s*(?:with an odd cost\s*)?(?:revealed|discarded|defeated|exhausted|returned|paid|dealt|healed|resourced)? ?this way$/i); if (!m) return tw.n || 0;
  const w = (m[1] || '').replace(/\b(friendly|enemy|other|each|that)\b/gi, '').trim(); const odd = /odd cost/i.test(q); const ids = tw.ids || []; if (!ids.length || (!w && !odd)) return tw.n || 0;
  return ids.filter(i => { const x = inst(i); if (!x) return false; const d = def(x); if (odd && (d.c || 0) % 2 !== 1) return false; if (w && /^(unit|event|upgrade)$/i.test(w)) return (d.t || '').toLowerCase() === w.toLowerCase(); const w2 = w.replace(/\b(cards?|units?)\b/gi, '').trim(); return !w2 || unitHas({ x, iid: i }, w2); }).length; }
function lhDo(A, i, e, sn, src) { damage(i, e.n, sn, { by: A, ability: true }); log(`${sn}: ${e.n} damage to ${cname(i)}`); sweepSoon(); later(() => chainNext(A, e, i, sn, src)); }
function ifNot(rest, A, sn, src) { const m = String(rest || '').match(/^[\s.]*If you (?:don't|don’t|do not),\s*(.+)$/is); if (!m) return false; const b = m[1].trim(); fire([{ src, n: sn, lab: 'you didn’t', body: b.charAt(0).toUpperCase() + b.slice(1) }], A); return true; }
function millN(o, n, sn) { if (!o || !GAME.seats[o]) { log(`${sn}: no deck to discard from`); return; } const top = (GAME.seats[o].deck || []).slice(0, n); if (!top.length) { log(`${sn}: ${seatName(o)}’s deck is empty`); return; } for (const i of top) moveTo(i, 'discard'); mp({ lastd: { k: nk(), c: top.map(i => def(inst(i)).c || 0) }, lastmill: top, tw: { n: top.length, ids: top } });
  announce(`${sn}: discards ${cardList(top)} from the top of ${seatName(o)}’s deck${top.length === 2 ? ` (cost difference ${Math.abs((def(inst(top[0])).c || 0) - (def(inst(top[1])).c || 0))})` : ''}`); }
function searchNote(e) { const f = e.f, bits = []; bits.push(f.max >= 99 ? 'any number of' : f.max > 1 ? `up to ${f.max}` : 'one');
  bits.push([f.aspects.join('/'), f.nonUnit ? 'non-unit' : '', f.arena || '', f.traits.join(f.or ? ' or ' : '/'), f.types.join('/') || 'card'].filter(Boolean).join(' ')); if (f.maxc != null) bits.push(`costing ${f.maxc} or less`); if (f.comb != null) bits.push(`with combined cost ${f.comb} or less`); if (f.plot) bits.push('with Plot'); if (f.shareTr) bits.push('sharing a Trait with a unit you control'); if (f.shareAs) bits.push('sharing an aspect with a friendly unit');
  const act = { draw: 'draw it', play: 'play it' + (e.disc ? ` for ${e.disc} less` : ''), playfree: 'play it for free', resource: 'resource it', discard: 'discard it', top: 'put it on top of your deck' }[e.act];
  return `Take ${bits.join(' ')} and ${act}. The other cards go to the bottom of your deck in a random order. Matching cards are outlined in green.`; }
function cpickHTML() { const pk = GAME.meta.cpick; if (!pk) return ''; const mine = pk.s === GAME.view || (GAME.local && !isBot(pk.s));
  if (!mine) return `<div class="cpwait">⏳ Waiting for ${esc(seatName(pk.s))}: ${esc(pk.title)}</div>`;
  if (!UI.cps || UI.cpk !== pk.title + pk.ids.join()) { UI.cps = []; UI.cpk = pk.title + pk.ids.join(); }
  const sel = UI.cps, ok = pickValid(pk, sel), el = pk.elig || pk.ids;
  const verb = pk.kind === 'dplay' ? 'Play it' : pk.kind === 'resready' ? 'Resource it ready' : pk.kind === 'resret' ? 'Return to hand' : pk.kind === 'search' ? ({ draw: 'Draw', play: 'Play', playfree: 'Play for free', resource: 'Resource', discard: 'Discard', top: 'Put on top' }[pk.act] || 'Take') : pk.kind === 'disclose' ? 'Disclose' : pk.kind === 'recur' ? 'Return to hand' : 'Discard';
  const tiles = pk.ids.map(i => { const d = def(inst(i)); const on = sel.includes(i), can = el.includes(i); return `<div class="cpt ${on ? 'on' : ''} ${can ? 'can' : 'no'}">${tile(d).replace('data-act="showc"', `data-act="cpk" data-i="${esc(i)}"`)}</div>`; }).join('');
  const comb = pk.comb != null ? ` · combined cost ${sel.reduce((a, i) => a + (def(inst(i)).c || 0), 0)}/${pk.comb}` : '';
  return `<div class="detpop cpick"><div class="detbox" role="dialog" aria-label="${esc(pk.title)}"><h3>${esc(pk.title)}</h3>${pk.note ? `<p class="muted">${esc(pk.note)}</p>` : ''}<div class="cpts">${tiles}</div>
    <div class="row"><button class="pri" data-act="cpkgo" ${ok ? '' : 'disabled'}>${verb}${sel.length ? ` ${sel.length} selected` : ''}${comb}</button>${(pk.min || 0) === 0 || pk.kind === 'disclose' ? `<button data-act="cpkno">${pk.kind === 'search' ? 'Take nothing' : 'Decline'}</button>` : ''}</div></div></div>`; }
// ---- "Choose an arena" ----
function arenaEffect(e, z) { const t = e.then.replace(/\([^)]*\)/g, ' ').replace(/^you may /i, '').trim(); const e2 = readFx(t.replace(/ in that arena/gi, '')); if (e2) { e2.arena = z; if (!['dmg', 'exhaust', 'weak', 'buff', 'defeat', 'shield', 'exp', 'healunit', 'ready'].includes(e2.k)) return null; e2.each = true; } return e2; }
function applyArena(sid, e, z, srcName, src) {
  const t = e.then.replace(/\([^)]*\)/g, ' ').trim(); let m; const AZ = z === 'ground' ? 'ground' : 'space';
  log(`${srcName}: ${seatName(sid)} chooses the ${AZ} arena`);
  if ((m = t.match(/^At the start of the (?:next )?regroup phase,\s*([\s\S]+)$/i))) { mp({ delay: { ['d' + rid(5)]: { sid, z, body: m[1], src, n: srcName } } }); announce(`${srcName}: ${seatName(sid)} chose the ${AZ} arena. This happens at the start of the regroup phase.`); return; }
  if ((m = t.match(/^For this phase, each ((?:enemy |friendly )?)unit in that arena gains:?\s*[“"]([^”"]+)[”"]/i))) { const us = allCards().filter(o => o.x.z === z && (!/enemy/.test(m[1]) || ctrlOf(o) !== sid) && (!/friendly/.test(m[1]) || ctrlOf(o) === sid)); for (const o of us) setCard(o.iid, { gtx: m[2], gtk: phaseKey() }); announce(`${srcName}: each unit in the ${AZ} arena gains “${m[2]}” for this phase`, us.map(o => o.iid)); return; }
  if ((m = t.match(/^A friendly ((?:space |ground )?)unit deals damage equal to its power to each enemy unit in that arena/i))) { fire([{ src, n: srcName, lab: `${AZ} arena`, body: `Choose a friendly ${m[1]}unit. It deals damage equal to its power to each enemy unit in the ${AZ} arena.`, fx: { k: 'arenapow', z, pw: m[1].trim(), harm: true } }], sid); return; }
  const e2 = arenaEffect(e, z);
  if (!e2) { fire([{ src, n: srcName, lab: `${AZ} arena`, body: t }], sid); return; }
  const hit = fxTargets(e2, sid, src); applyFx2(sid, e2, null, srcName, src); announce(`${srcName}: ${fxLabel(e2)} — each ${e2.w ? e2.w.trim() + ' ' : ''}unit in the ${AZ} arena (${hit.length})`, hit);
}
function runDelays() { const d = GAME.meta.delay || {}; for (const [id, x] of Object.entries(d)) { if (!x) continue; mp({ delay: { [id]: null } });
  if (x.act === 'ctlret' && x.lv) { mp({ delay: { [id]: x } }); continue; }
  if (x.act) { const y = inst(x.iid); if (!y || y.k !== x.k || !['ground', 'space', 'up'].includes(y.z)) { log(`${x.n}: ${cname(x.iid)} already left play`); continue; }
    if (x.act === 'ctlret') { setCard(x.iid, { ctrl: null }); log(`${x.n}: ${cname(x.iid)}’s owner takes control of it again`); continue; } if (x.act === 'unsh') { if ((y.sh || 0) > 0) setCard(x.iid, { sh: y.sh - 1 }); log(`${x.n}: the Shield token on ${cname(x.iid)} is defeated`); continue; } if (x.act === 'rethand') { log(`${x.n}: ${cname(x.iid)} returns to its owner’s hand`); moveTo(x.iid, 'hand'); continue; } if (x.act === 'bottom') { log(`${x.n}: ${cname(x.iid)} goes to the bottom of its owner’s deck`); moveTo(x.iid, 'deck', { bottom: true }); } else { log(`${x.n}: ${cname(x.iid)} is defeated (start of the regroup phase)`); defeat(x.iid); } continue; }
  if (/^You lose the game\.?$/i.test(x.body)) { const b = baseOf(x.sid); if (b) { const h = BY[GAME.seats[x.sid].base]?.h || 30; setCard(b, { d: h }); checkElim(x.sid, h); } announce(`${x.n}: ${seatName(x.sid)} loses the game`); continue; }
  if (/only player who controls units in that arena, you win/i.test(x.body)) { const who = live().filter(s => allCards().some(o => o.x.z === x.z && ctrlOf(o) === s)); if (who.length === 1 && who[0] === x.sid) for (const o of live()) if (o !== x.sid) { const b = baseOf(o); const h = BY[GAME.seats[o].base]?.h || 30; if (b) setCard(b, { d: h }); checkElim(o, h); } announce(who.length === 1 && who[0] === x.sid ? `${x.n}: ${seatName(x.sid)} is the only player with units in the ${x.z} arena and wins the game!` : `${x.n}: ${seatName(x.sid)} is not the only player with units in the ${x.z} arena, so nothing happens.`); continue; }
  const e2 = arenaEffect({ then: x.body }, x.z); if (e2) { const hit = fxTargets(e2, x.sid, x.src); applyFx2(x.sid, e2, null, x.n, x.src); announce(`${x.n}: ${fxLabel(e2)} — each ${e2.w ? e2.w.trim() + ' ' : ''}unit in the ${x.z} arena`, hit); } else fire([{ src: x.src, n: x.n, lab: 'regroup', body: x.body }], x.sid); } }
function aiArena(sid, e, src) { let best = null;
  for (const z of ['ground', 'space']) { let v = 0; const e2 = arenaEffect(e, z);
    if (e2) { for (const i of fxTargets(e2, sid, src)) { if (e2.k === 'exhaust' && inst(i).ex) continue; const mine = ctrlOf({ sid: i.split('-')[0], x: inst(i) }) === sid; v += (e2.harm || e2.k === 'exhaust' ? 1 : -1) * (mine ? -1 : 1) * unitVal(i); } }
    else if (/you win the game/i.test(e.then || '')) { const us = allCards().filter(o => o.x.z === z && inPlayU(o.iid)); const mine = us.filter(o => ctrlOf(o) === sid).length, theirs = us.length - mine; v = mine ? 100 - 10 * theirs + mine : -50; }
    else { for (const o of allCards().filter(o => o.x.z === z)) v += ctrlOf(o) === sid ? -0.2 : unitVal(o.iid); if (/friendly space unit/i.test(e.then) && !unitsOf(sid).some(o => o.x.z === 'space')) v = -1; }
    if (!best || v > best.v) best = { z, v }; }
  return best; }
// ---- restrictions: "can't be captured, damaged, or defeated by enemy card abilities" ----
function baseGained(bid) { return attachedTo(bid).map(u => (def(u.x).tx || '').match(/Attached base gains:?\s*[“"]([^”"]+)[”"]/)?.[1] || '').filter(Boolean).join('\n'); }
function grantedText(iid) { return attachedTo(iid).filter(u => attachCondOk(def(u.x).tx, def(inst(iid)))).map(u => (def(u.x).tx || '').match(/Attached unit gains:?\s*[“"]([^”"]+)[”"]/)?.[1] || '').join('\n'); }
function immune(iid, k, sid) {
  const x = inst(iid); if (!x || !['ground', 'space'].includes(x.z)) return false; const ctl = ctrlOf({ sid: iid.split('-')[0], x }); if (!sid || ctl === sid) return false;
  const w0 = { dmg: 'damaged', dmgref: 'damaged', dmgself: 'damaged', defeat: 'defeated', defeatn: 'defeated', capture: 'captured', bounce: 'returned' }[k] || (/^exh/.test(k || '') ? 'exhausted' : null); if (w0 && pvImmune(iid, w0, ctl)) return true;
  const tx = (def(x).tx || '').split('\n').filter(l => !/^\s*(?:Friendly .*units can|This upgrade can)/.test(l)).join('\n') + '\n' + grantedText(iid); const re = /(While you have the initiative, [^.]*?)?can[’']t be ([^.]*?) by enemy card abilities/gi; let m;
  const what = { dmg: 'damaged', dmgref: 'damaged', dmgself: 'damaged', defeat: 'defeated', defeatn: 'defeated', capture: 'captured', bounce: 'returned' }[k]; if (!what) return false;
  while ((m = re.exec(tx))) { if (m[1] && GAME.meta.init !== ctl) continue; if (m[2].includes(what)) return true; }
  return false;
}
const phaseKey = () => `${GAME.meta.round || 0}-${GAME.meta.phase}`;
// damage that cards prevent before Shields are used
function preventDamage(iid, n, ctx) {
  const x = inst(iid), d = def(x); let p = 0; const notes = [];
  if (x.z === 'base') { const sid = iid.split('-')[0]; for (const o of allCards()) if (ctrlOf(o) === sid && ['ground', 'space', 'base', 'leader'].includes(o.x.z)) { const m = (def(o.x).tx || '').match(/If your base would be dealt more than (\d+) damage, prevent all but/i); if (m && n > +m[1]) { notes.push(def(o.x).n); n = +m[1]; } } return { n, notes }; }
  const ctl = ctrlOf({ sid: iid.split('-')[0], x }); const tx = (d.tx || '') + '\n' + grantedText(iid); let m;
  if (ctx?.ability && ctx.by && ctx.by !== ctl && (m = tx.match(/If an enemy card ability would deal damage to this unit, prevent (\d+)/i))) { p += +m[1]; notes.push(d.n); }
  if ((m = tx.match(/If this unit would be dealt damage, prevent (\d+)/i))) { p += +m[1]; notes.push(d.n); }
  if (/The first time this unit would take damage each phase, prevent that damage/i.test(tx) && x.pfp !== phaseKey()) { setCard(iid, { pfp: phaseKey() }); notes.push(d.n); return { n: 0, notes }; }
  for (const u of attachedTo(iid)) { const mm = (def(u.x).tx || '').match(/If attached unit is ([^,]+?) and damage would be dealt to (?:him|her|it), prevent (\d+)/i); if (mm && (d.n || '').startsWith(mm[1])) { p += +mm[2]; notes.push(def(u.x).n); } }
  for (const o of allCards()) if (o.iid !== iid && ctrlOf(o) === ctl && ['ground', 'space'].includes(o.x.z)) { const mm = (def(o.x).tx || '').match(/If damage would be dealt to another friendly unit, prevent (\d+)/i); if (mm) { p += +mm[1]; notes.push(def(o.x).n); } }
  return { n: Math.max(0, n - p), notes };
}
// ---- lasting stat effects ("Each enemy non-leader unit gets –2/–2") ----
const AURA_CACHE = new Map(); let AURA_DEPTH = 0;
const sgn = v => +String(v).replace('–', '-');
// "equal to the number of …" counts
function cntOk(q) { return countOf(q, null, null, null, true) !== null; }
function countOf(q, sid, src, t, test) { q = String(q || '').replace(/\s*\([^)]*\)/g, '').trim().replace(/[’]/g, "'").replace(/(\w)\{/g, '$1 {').replace(/\}(?=\w)/g, '} ').replace(/\s+/g, ' '); let m; const T = !!test, cu = () => T ? [] : ctlUnits(sid);
  { const tx0 = t && !Array.isArray(t) && inst(t) ? t : (CREF && inst(CREF) ? CREF : null); const self = /this unit$/i.test(q) ? src : tx0;
    if (/^damage on (?:it|that unit|this unit)$/i.test(q)) return T ? 0 : (self && inst(self) ? inst(self).d || 0 : 0);
    if (/^upgrades? that (?:was|were) (?:on|attached to) (?:it|that unit)$/i.test(q)) return T ? 0 : (self ? (GAME.meta.lastUps?.[self] || []).length : 0);
    if (/^upgrades? (?:on|attached to) (?:it|that unit|this unit)$/i.test(q)) return T ? 0 : (self ? attachedTo(self).length : 0);
    if (/^weakness tokens? on (?:it|that unit|this unit)$/i.test(q)) return T ? 0 : (self && inst(self) ? inst(self).wk || 0 : 0);
    if (/^experience tokens? that (?:was|were) on this unit$/i.test(q)) return T ? 0 : (inst(src) && ['ground', 'space'].includes(inst(src).z) ? inst(src).xp || 0 : (GAME.meta.ldx?.iid === src ? GAME.meta.ldx.xp || 0 : 0));
    if (/^different aspects? among the discarded cards$/i.test(q)) return T ? 0 : new Set((GAME.meta.lastmill || []).filter(i => inst(i)).flatMap(i => def(inst(i)).as || [])).size;
    if (/^other friendly units? with less power than (?:it|that unit)$/i.test(q)) return T ? 0 : (tx0 ? ctlUnits(sid).filter(o => o.iid !== tx0 && stats(o.iid).p < stats(tx0).p).length : 0);
    if (/^different aspects? (?:it|that unit) has$/i.test(q)) return T ? 0 : (tx0 ? new Set(def(inst(tx0)).as || []).size : 0);
    if ((m = q.match(/^(ground|space) units? you control$/i))) return T ? 0 : ctlUnits(sid).filter(o => o.x.z === m[1].toLowerCase()).length; }
  if (/^other cards? you played this phase$/i.test(q)) return T ? 0 : Math.max(0, ((phT().pl || {})[sid] || []).filter(p => p.iid !== src).length);
  if (/^friendly units? that (?:was|were) defeated this phase$/i.test(q)) return T ? 0 : defeatedThisPhase().filter(x => x.s === sid).length;
  if (/this way$/i.test(q)) return T ? 0 : twCount(q);
  if ((m = q.match(/^players? with (\d+) or more damage on (?:their|its) base$/i))) return T ? 0 : live().filter(o => (inst(baseOf(o))?.d || 0) >= +m[1]).length;
  { const R = !T && CREF && inst(CREF), tx = t && !Array.isArray(t) && inst(t) ? t : null, sx = src && inst(src);
    if ((m = q.match(/^twice (?:the number of )?(.+)$/i))) { const n = countOf(m[1], sid, src, t, test); return n === null ? null : 2 * n; }
    if (/^the amount of damage on (?:this unit|it)$/i.test(q)) return T ? 0 : (sx?.d || 0);
    if (/^the total amount of damage on all units you control$/i.test(q)) return T ? 0 : cu().reduce((a, o) => a + (o.x.d || 0), 0);
    if ((m = q.match(/^(attached unit|that unit|this unit|the returned unit|the defeated unit|its)'s? (power|cost|remaining HP)$/i))) { if (T) return 0; const who = /attached/i.test(m[1]) ? (sx && sx.z === 'up' ? sx.on : null) : /^this/i.test(m[1]) ? src : /^its$/i.test(m[1]) ? (tx || CREF) : CREF; if (!who || !inst(who)) return /power/i.test(m[2]) && who ? (GAME.meta.lkp?.[who] ?? 0) : 0; return /power/i.test(m[2]) ? (['ground', 'space'].includes(inst(who).z) ? stats(who).p : GAME.meta.lkp?.[who] ?? def(inst(who)).p ?? 0) : /cost/i.test(m[2]) ? (def(inst(who)).c || 0) : stats(who).rem; }
    if (/^1 less than its remaining HP$/i.test(q)) return T ? 0 : tx ? Math.max(0, stats(tx).rem - 1) : 0;
    if (/^half its remaining HP, rounded (down|up)$/i.test(q)) { if (T) return 0; if (!tx) return 0; const r = inst(tx).z === 'base' ? (BY[inst(tx).c]?.h || 30) - (inst(tx).d || 0) : stats(tx).rem; return /down/i.test(q) ? Math.floor(r / 2) : Math.ceil(r / 2); } }
  if ((m = q.match(/^every (\d+) (.+)$/i))) { const n = countOf(m[2].replace(/^(resource|damage)s? /i, x => x), sid, src, t, test); return n === null ? null : T ? 0 : Math.floor(n / +m[1]); }
  if (/^enemy units?$/i.test(q)) return T ? 0 : allCards().filter(o => ['ground', 'space'].includes(o.x.z) && ctrlOf(o) !== sid).length;
  if ((m = q.match(/^other friendly ([A-Za-z' ]+?) units?$/i))) return cu().filter(u => u.iid !== src && hasTraitW(def(u.x), m[1])).length;
  if (/^other friendly units?$/i.test(q)) return cu().filter(u => u.iid !== src).length;
  if (/^friendly exhausted units?$/i.test(q)) return cu().filter(u => u.x.ex).length;
  if (/^friendly upgrades?$/i.test(q)) return T ? 0 : allCards().filter(o => o.x.z === 'up' && inst(o.x.at) && ctrlOf({ sid: o.x.at.split('-')[0], x: inst(o.x.at) }) === sid).length;
  if (/^opponents?$/i.test(q)) return T ? 0 : opps(sid).length;
  if (/^different aspects? among units you control$/i.test(q)) return T ? 0 : new Set(cu().flatMap(u => def(u.x).as || [])).size;
  if ((m = q.match(/^(enemy|friendly) units? (?:that was |that were )?defeated this phase$/i))) return T ? 0 : defeatedThisPhase().filter(u => m[1].toLowerCase() === 'friendly' ? u.s === sid : u.s !== sid).length;
  if (/^other cards? you played this phase$/i.test(q)) return T ? 0 : (phT().pl[sid] || []).filter(x => x.iid !== src).length;
  if ((m = q.match(/^players? with (\d+) or more damage on their base$/i))) return T ? 0 : live().filter(o => (inst(baseOf(o))?.d || 0) >= +m[1]).length;
  if ((m = q.match(/^([A-Za-z]+) leaders? you control$/i))) return T ? 0 : allCards().filter(o => ['leader', 'ground', 'space', 'up'].includes(o.x.z) && isLdrU(o.iid, o.x) && o.sid === sid && hasTraitW(BY[o.x.c], m[1])).length;
  if ((m = q.match(/^friendly units? with (\d+) or more remaining HP$/i))) return cu().filter(u => stats(u.iid).rem >= +m[1]).length;
  if (/^different costs? among cards in your discard pile$/i.test(q)) return T ? 0 : new Set(zoneList(sid, 'discard').map(i => def(inst(i)).c || 0)).size;
  if (/^damage on your base$/i.test(q)) return T ? 0 : inst(baseOf(sid))?.d || 0;
  if ((m = q.match(/^\{(\w+)\} aspect icons? among friendly units$/i))) return T ? 0 : cu().reduce((a, u) => a + (def(u.x).as || []).filter(x => x === ASPI[m[1]]).length, 0);
  if ((m = q.match(/^friendly (space|ground) units$/i))) return T ? 0 : cu().filter(u => u.x.z === m[1].toLowerCase()).length;
  if (/^friendly units?$/i.test(q) || /^units you control$/i.test(q)) return cu().length;
  if (/^damage on this unit$/i.test(q)) return T ? 0 : (src && inst(src)?.d) || 0;
  if (/^cards? in your hand$/i.test(q)) return T ? 0 : zoneList(sid, 'hand').length;
  if ((m = q.match(/^resources you control(?: minus (\d+))?$/i))) return T ? 0 : Math.max(0, resCount(sid).all - +(m[1] || 0));
  if (/^Experience tokens on friendly units$/i.test(q)) return cu().reduce((a, u) => a + (u.x.xp || 0), 0);
  if (/^damaged enemy units$/i.test(q)) return T ? 0 : allCards().filter(o => ['ground', 'space'].includes(o.x.z) && ctrlOf(o) !== sid && (o.x.d || 0) > 0).length;
  if (/^units you control in its arena$/i.test(q)) { if (T) return 0; const tz = t && inst(t)?.z; const us = cu(); return tz ? us.filter(u => u.x.z === tz).length : Math.max(us.filter(u => u.x.z === 'ground').length, us.filter(u => u.x.z === 'space').length); }
  if (/^friendly Credit tokens$/i.test(q)) return T ? 0 : GAME.seats[sid]?.credits || 0;
  if ((m = q.match(/^([A-Z][\w' ]*?) units you control$/))) return cu().filter(u => hasTraitW(def(u.x), m[1])).length;
  if ((m = q.match(/^friendly ([A-Z][\w' ]*?) units?$/))) return cu().filter(u => hasTraitW(def(u.x), m[1])).length;
  if (/^friendly leader units?$/i.test(q)) return T ? 0 : leaderUnits(sid);
  if (/^friendly units? or upgrades? that (?:has|have) an odd cost$/i.test(q)) return T ? 0 : cu().filter(u => (def(u.x).c || 0) % 2 === 1).length + allCards().filter(o => o.x.z === 'up' && inst(o.x.at) && ctrlOf({ sid: o.x.at.split('-')[0], x: inst(o.x.at) }) === sid && (def(o.x).c || 0) % 2 === 1).length;
  if ((m = q.match(/^(friendly|enemy) ((?:non-leader |non-unique |unique |damaged |exhausted |ready |ground |space |(?:non-)?\{\w+\}\s*|(?:non-)?[A-Z][\w-]* )+)units?$/i))) { if (T) return 0; const w = m[2].trim(); return allCards().filter(o => ['ground', 'space'].includes(o.x.z) && (m[1].toLowerCase() === 'friendly' ? ctrlOf(o) === sid : ctrlOf(o) !== sid) && (w2 => !w2 || unitHas(o, w2))(w.replace(/\bexhausted\b/i, '').trim()) && (!/exhausted/i.test(w) || o.x.ex)).length; }
  return null; }
// ---- indirect damage: the receiving player assigns it among their units and base; it can't be prevented ----
function indCond(c, A, src) { c = String(c || '').trim(); let m; const sx = src && inst(src);
  if ((m = c.match(/^this unit is an? ([\w ]+?) unit$/i))) { const u = sx?.z === 'up' ? inst(sx.at) : sx; return !!u && hasTraitW(def(u), m[1]); }
  if ((m = c.match(/^you control an? ([\w ]+?) unit$/i))) return ctlUnits(A).some(u => hasTraitW(def(u.x), m[1]));
  if ((m = c.match(/^you control ([^()]+?)(?:\s*\(.*\))?$/i))) { const nm = m[1].trim().toLowerCase(); return allCards().some(o => ['ground', 'space', 'up', 'leader'].includes(o.x.z) && (o.x.z === 'up' ? inst(o.x.at) && ctrlOf({ sid: o.x.at.split('-')[0], x: inst(o.x.at) }) === A : ctrlOf(o) === A) && (def(o.x).n || '').toLowerCase() === nm); }
  return false; }
function indAmount(e, A, src) { let n = e.pow ? (src && inst(src) && ['ground', 'space'].includes(inst(src).z) ? stats(src).p : (GAME.meta.lkp?.[src] ?? 0)) : e.nq ? (countOf(e.nq, A, src, null) ?? 0) : e.n; if (e.ifc && indCond(e.ifc, A, src)) n = e.ifn; return n; }
function indAssigner(A, o, src) { if (o === A) return o;
  if (ctlUnits(A).some(u => /You assign all indirect damage you deal to opponents/i.test(def(u.x).tx || ''))) return A;
  if (src && inst(src) && /You assign all indirect damage dealt by this unit/i.test(grantedText(src))) return A; return o; }
function indTargets(o, by) { const b = baseOf(o); return [...(b ? [b] : []), ...ctlUnits(o).filter(u => !immune(u.iid, 'dmg', by)).map(u => u.iid)]; }
function indCap(iid) { const x = inst(iid); if (!x) return 0; if (x.z === 'base') return 999; return Math.max(0, stats(iid).rem); }
function startIndirect(A, o, e, srcName, src) { if (!o || !GAME.seats[o]) { log(`${srcName}: no player to deal indirect damage to`); return; } let n = indAmount(e, A, src);
  if (o !== A) { const ha = ctlUnits(A).filter(u => /Indirect damage you deal to opponents is increased by 1/i.test(def(u.x).tx || '')).length; if (ha) { n += ha; log(`${srcName}: indirect damage +${ha} (Hunting Aggressor)`); } }
  if (n <= 0) { log(`${srcName}: 0 indirect damage, so nothing happens`); return; }
  try { mp({ indph: { ...(GAME.meta.indph || {}), [A]: phaseKey() } }); } catch { }
  const who = indAssigner(A, o, src), fx = { k: 'indasg', o, by: A, n, drawb: !!e.drawb, nm: srcName, ...(e.ifb ? { ifb: e.ifb, src } : {}), ...(e.twr ? { twr: e.twr, src } : {}) };
  if ((isBot(who) && aiLevel()) || !indTargets(o, A).some(i => inst(i)?.z !== 'base')) return resolveIndirect(fx, aiIndirect(fx, who), srcName);
  fire([{ src, n: srcName, lab: 'Assign indirect damage', body: `${who === o ? 'Assign' : `Assign (you choose for ${seatName(o)})`} ${n} indirect damage among ${who === o ? 'your' : seatName(o) + '’s'} base and units. It can’t be prevented.`, fx }], who); }
function aiIndirect(fx, who) { const o = fx.o, a = {}; let left = fx.n; const ts = indTargets(o, fx.by), b = ts.find(i => inst(i)?.z === 'base'), us = ts.filter(i => i !== b);
  const val = i => (def(inst(i)).c || 0) + stats(i).p;
  if (who !== o) { for (const u of us.filter(i => indCap(i) <= left).sort((x, y) => val(y) - val(x))) { const k = indCap(u); if (k > left) continue; a[u] = k; left -= k; } if (left && b) a[b] = left; else if (left && us[0]) a[us[0]] = (a[us[0]] || 0) + left; return a; }
  const brem = b ? (BY[GAME.seats[o].base]?.h || 30) - (inst(b).d || 0) : 0;
  if (b && left < brem - 2) { a[b] = left; return a; }
  for (const u of us.sort((x, y) => val(x) - val(y))) { if (!left || (b && left < brem - 2)) break; const k = Math.min(indCap(u), left); if (k > 0) { a[u] = k; left -= k; } }
  if (left && b) a[b] = (a[b] || 0) + left; return a; }
function resolveIndirect(fx, a, srcName) { const parts = []; let baseHit = 0;
  for (const [iid, k] of Object.entries(a || {})) { if (!k || !inst(iid)) continue; const isB = inst(iid).z === 'base'; const got = damage(iid, k, srcName, { by: fx.by, ability: true, unprev: true, ind: true }); if (isB) baseHit += got; parts.push(`${got} to ${isB ? seatName(iid.split('-')[0]) + '’s base' : cname(iid)}`); }
  log(`${srcName}: ${fx.n} indirect damage to ${seatName(fx.o)}: ${parts.join(', ') || 'none'}`);
  try { for (const [iid, k] of Object.entries(a || {})) if (k && inst(iid) && ['ground', 'space'].includes(inst(iid).z)) for (const s2 of live()) watch(l => l === 'when indirect damage is dealt to a unit', s2, { cref: iid }); } catch { }
  if (fx.ifb) { if (baseHit > 0) fire([{ src: fx.src || null, n: srcName, lab: 'base damaged', body: fx.ifb + '.' }], fx.by); else log(`${srcName}: no base was damaged this way`); }
  { const hit = Object.entries(a || {}).filter(([i, k]) => k && inst(i) && inst(i).z !== 'base').map(([i]) => i); mp({ tw: { n: Object.values(a || {}).reduce((q, k) => q + (k || 0), 0), ids: hit, A: fx.by } }); if (fx.twr) later(() => fire([{ src: fx.src || null, n: srcName, lab: 'then', body: fx.twr }], fx.by)); }
  if (fx.drawb && baseHit > 0) { draw(fx.by, 1); log(`${srcName}: a base was damaged this way, so ${seatName(fx.by)} draws a card`); }
  sweepSoon(); }
// traits of more than one word (First Order, Bounty Hunter, Capital Ship, New Republic …)
let MWT_ = null; const MWT = () => MWT_ ||= new RegExp('\\b(?:' + [...new Set(CARDS.flatMap(c => [...(c.tr || []), ...(c.b?.tr || [])]).filter(t => / /.test(t)).map(t => t.toLowerCase()))].join('|') + ')\\b', 'gi');
function unitHas(o, w) { const d = def(o.x); const toks = w.toLowerCase().replace(/\}/g, '} ').replace(MWT(), q => q.replace(/ /g, '_')).split(/\s+/).filter(Boolean);
  for (const t of toks) { const neg = t.startsWith('non-'), b = neg ? t.slice(4) : t; let has;
    if (b === 'leader') has = isLdrU(o.iid, o.x); else if (b === 'damaged') has = (o.x.d || 0) > 0; else if (b === 'undamaged') has = !(o.x.d > 0); else if (b === 'exhausted') has = !!o.x.ex; else if (b === 'ready') has = !o.x.ex; else if (b === 'upgraded') has = pvUpN(o) > 0; else if (b === '{unique}') has = !!d.u && !o.x.tok; else if (b === 'token') has = !!o.x.tok;
    else if (b === 'ground' || b === 'space') has = o.x.z === b; else if (b === 'unique') has = !!d.u && !o.x.tok; else if (/^\{\w+\}$/.test(b)) has = (d.as || []).includes(ASPI[b.slice(1, -1)]); else has = (d.tr || []).some(x => x.toLowerCase().replace(/ /g, '_') === b);
    if (neg ? has : !has) return false; }
  return true; }
function defeatedThisPhase() { const d = GAME.meta.dph; return d && d.k === phaseKey() ? (d.l || []) : []; }
let WO_UNK = false;
function whileOk(cond, sid, iid) { const c = cond.trim().replace(/\u2011/g, '-').replace(/\{unique\}/g, 'unique').replace(/\b(an? ?)(?=unique|non-unique)/, 'a '); let m; const x = (iid && inst(iid)) || {}; { const q = pvWhile(c, sid, iid); if (q !== null) return q; }
  if (/^this unit is undamaged$/i.test(c)) return !(x.d || 0);
  if (/^this is the only friendly non-leader ground unit$/i.test(c)) return x.z === 'ground' && !ctlUnits(sid).some(u => u.iid !== iid && u.x.z === 'ground' && !isLdrU(u.iid, u.x));
  if ((m = c.match(/^you control (a|another) token unit$/i))) return ctlUnits(sid).some(u => u.x.tok && (m[1] === 'a' || u.iid !== iid));
  if ((m = c.match(/^you control another ([A-Za-z]+) card$/i))) { const t = m[1].toLowerCase(); return allCards().some(o => o.iid !== iid && ctrlOf(o) === sid && ['ground', 'space', 'up', 'leader'].includes(o.x.z) && (def(o.x).tr || []).some(q => q.toLowerCase() === t)); }
  if ((m = c.match(/^you control ([^{}]+?)$/)) && !/\b(unit|units|resources|base|card)\b/i.test(m[1])) { const nm = m[1].trim().toLowerCase(); if (allCards().some(o => ctrlOf(o) === sid && ['ground', 'space', 'leader'].includes(o.x.z) && (def(o.x).n || '').toLowerCase() === nm)) return true; }
  if (/^this unit is ready$/i.test(c)) return !x.ex;
  if ((m = c.match(/^this unit has (\d+) or more power$/i))) return stats(iid).p >= +m[1];
  if ((m = c.match(/^an enemy unit (is upgraded|is damaged|is exhausted|has a Bounty)$/i))) return opps(sid).some(o => unitsOf(o).some(u => m[1] === 'is upgraded' ? pvUpN(u) > 0 : m[1] === 'is damaged' ? (u.x.d || 0) > 0 : m[1] === 'is exhausted' ? !!u.x.ex : /Bounty/.test(def(u.x).tx || '') || attachedTo(u.iid).some(a => /Bounty/.test(def(a.x).tx || ''))));
  if ((m = c.match(/^an opponent controls (\d+) or more (?:(ground|space) )?units$/i))) return opps(sid).some(o => unitsOf(o).filter(u => !m[2] || u.x.z === m[2].toLowerCase()).length >= +m[1]);
  if ((m = c.match(/^an opponent controls an? (.+?) unit$/i))) return opps(sid).some(o => evalControl(o, 'a ' + m[1] + ' unit', null) === true);
  if (/^you control more units than an opponent$/i.test(c)) return opps(sid).some(o => unitsOf(o).length < ctlUnits(sid).length);
  if (/^you control fewer units than an opponent(?: \(including this unit\))?$/i.test(c)) return opps(sid).some(o => unitsOf(o).length > ctlUnits(sid).length);
  if (/^you have more cards in (?:your )?hand than an opponent$/i.test(c)) return opps(sid).some(o => zoneList(o, 'hand').length < zoneList(sid, 'hand').length);
  if ((m = c.match(/^a base has (\d+) or more damage on it$/i))) return order().some(o => (inst(baseOf(o))?.d || 0) >= +m[1]);
  if (/^each resource you control is exhausted$/i.test(c)) { const r = zoneList(sid, 'resource'); return r.length > 0 && r.every(i => inst(i).ex); }
  if (/^a leader unit has been defeated this phase$/i.test(c)) return defeatedThisPhase().some(e => e.ldr);
  if (/^an enemy unit has attacked your base this phase$/i.test(c)) return (GAME.meta.hitb?.[sid] === phaseKey());
  if (/^you have the initiative$/i.test(c)) return GAME.meta.init === sid;
  if (/^you have fewer cards in (?:your )?hand than an opponent$/i.test(c)) return opps(sid).some(o => zoneList(o, 'hand').length > zoneList(sid, 'hand').length);
  if (/^you have more cards in (?:your )?hand than an opponent$/i.test(c)) return opps(sid).some(o => zoneList(o, 'hand').length < zoneList(sid, 'hand').length);
  if (/^you control fewer resources than an opponent$/i.test(c)) return opps(sid).some(o => resCount(o).all > resCount(sid).all);
  if (/^you control more resources than an opponent$/i.test(c)) return opps(sid).some(o => resCount(o).all < resCount(sid).all);
  if (/^you control fewer units than an opponent$/i.test(c)) return opps(sid).some(o => ctlUnits(o).length > ctlUnits(sid).length);
  if (/^this unit is upgraded$/i.test(c)) return pvUpN({ iid, x }) > 0;
  if (/^this unit is exhausted$/i.test(c)) return !!inst(iid).ex;
  if (/^this unit is damaged$/i.test(c)) return (inst(iid).d || 0) > 0;
  if ((m = c.match(/^you have (\d+) or more cards in your hand$/i))) return zoneList(sid, 'hand').length >= +m[1];
  if (/^the Force is with you$/i.test(c)) return !!GAME.seats[sid]?.force;
  if ((m = c.match(/^you control (.+)$/i))) return evalControl(sid, m[1], iid) === true;
  WO_UNK = true; return false; }
function perCount(per, sid, iid, self) { const c = per.trim(); let m; const us = unitsOf(sid); { const q = pvPer(c, sid, iid); if (q !== null) return q; }
  if (/^other friendly Pilot unit and upgrade$/i.test(c)) { const me = self || iid; return ctlUnits(sid).filter(o => o.iid !== me && hasTraitW(def(o.x), 'Pilot')).length + allCards().filter(o => o.x.z === 'up' && o.iid !== me && isPilotOn(o) && inst(o.x.at) && ['ground', 'space'].includes(inst(o.x.at).z) && ctrlOf({ sid: o.x.at.split('-')[0], x: inst(o.x.at) }) === sid).length; }
  if (/^Pilot on (?:it|this unit|him|her)$/i.test(c)) return attachedTo(iid).filter(isPilotOn).length;
  if (/^resource you control$/i.test(c)) return resCount(sid).all;
  if (/^upgrade on (him|her|it|this unit)$/i.test(c)) return attachedTo(iid).length;
  if (/^card in your hand$/i.test(c)) return zoneList(sid, 'hand').length;
  if (/^damage on (it|him|her)$/i.test(c)) return inst(iid).d || 0;
  if (/^damage on your base$/i.test(c)) return inst(baseOf(sid))?.d || 0;
  if ((m = c.match(/^other friendly (.+?) unit$/i))) return us.filter(o => o.iid !== iid && unitHas(o, m[1].toLowerCase())).length;
  if (/^ready friendly token unit$/i.test(c)) return us.filter(o => o.x.tok && !o.x.ex).length;
  if ((m = c.match(/^(.+?) unit in your discard pile$/i))) return zoneList(sid, 'discard').filter(i => (def(inst(i)).tr || []).includes(m[1])).length;
  return 0; }
function auraMods(iid) {
  const r = { p: 0, h: 0, src: [] }; if (AURA_DEPTH > 1) return r; const x = inst(iid); if (!x || !['ground', 'space'].includes(x.z)) return r;
  AURA_DEPTH++;
  try {
    return pvAura(iid, x, def(x));
  } finally { AURA_DEPTH--; }
  return r;
}
// units left with no remaining HP are defeated (also when a lasting effect lowers their HP)
let SWEEP = 0;
function sweepSoon() { if (SWEEP) return; SWEEP = 1; setTimeout(() => { SWEEP = 0; if (!GAME || GAME.meta.status !== 'playing') return;
  for (const o of allCards()) { if (!['ground', 'space'].includes(o.x.z)) continue; if (!hpDead(o.iid)) continue;
    log(`${cname(o.iid)} has no remaining HP${auraMods(o.iid).src.length ? ' (' + auraMods(o.iid).src.join(', ') + ')' : ''}`); const id = o.iid; setTimeout(() => { if (GAME && inst(id) && hpDead(id)) defeat(id); }, 5); } }, 90); }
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
    const bare = l.replace(/,? and:? "[^"]*"|\b(gains?):? ?"[^"]*"/g, '$1').trim(); const bare2 = bare.replace(/(gets? [+-]\d+\/[+-]\d+) and gains?,?$/, '$1'); if (!bare2 || /gains?,?$/.test(bare2)) continue; for (const sen of bare2.split(/(?<=[a-z\d"}%])\.\s+(?=[A-Z])/)) { const u = sen.trim().replace(/\.$/, ''); if (u && !PV_LABEL.test(u)) own.push(u); } }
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
function pvArenas(a, z) { const out = [z]; { const k = String(inst(a)?.akw || '').match(/@(ground|space)/); if (k) out.push(k[1]); } for (const e of pvLinesOf(a)) { if (/may attack units in either arena/i.test(e.t)) return ['ground', 'space']; const m = e.t.match(/^This unit can attack (?:units in the (ground|space) arena|(ground|space) units)$/); if (m) out.push(m[1] || m[2]); } return out; }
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
function pvMiss(sid, c) { return missFrom(seatAspects(sid), c.as); }
// aspect penalties to ignore (in resources) for this card; t = the unit an upgrade goes on
function pvIgnore(sid, c, t) { const miss = pvMiss(sid, c); if (!miss.length || !GAME?.meta?.phase) return 0; const all = miss.length * 2; const T = c.tr || [], U = c.t === 'Unit', has = w => { for (const q of w.replace(/\}/g, '} ').split(/\s+/).filter(Boolean)) { const neg = /^non-/.test(q), b = neg ? q.slice(4) : q; const ok = /^\{/.test(b) ? (c.pas || c.as || []).includes(ASPI[b.slice(1, -1)]) : T.some(z => z.toLowerCase() === b.toLowerCase()); if (neg ? ok : !ok) return false; } return true; };
  let m, part = 0; const self = pvNorm(c.tx); if ((m = self.match(/While playing this unit, ignore (?:her|his|its) \{(\w+)\} aspect penalty if you control ([^.\n]+)/)) && U && miss.includes(ASPI[m[1]]) && whileOk('you control ' + m[2].trim(), sid, null)) part = miss.filter(a => a === ASPI[m[1]]).length * 2;
  if (t && c.t === 'Upgrade' && (m = self.match(/While playing this upgrade on an? (\w+) unit, ignore its aspect penalty/)) && inst(t) && hasTraitW(def(inst(t)), m[1])) return all;
  for (const e of PVI().L) { if (e.up || e.ctl !== sid || !/ignore the aspect penalt/i.test(e.t)) continue; let s = e.t; if ((m = s.match(/^While (.+?), (ignore .+)$/))) { if (!whileOk(m[1], sid, e.iid)) continue; s = m[2]; }
    if ((m = s.match(/^ignore the aspect penalt(?:y|ies) on (?!the first|each)(.*?)\s?(units|cards) you play$/i)) && (m[2] === 'cards' || U) && has(m[1])) return all;
    if ((m = s.match(/^ignore the aspect penalties on the first (\w+) unit you play each round$/i)) && U && has(m[1]) && !pvPlays(sid).some(p => p.t === 'Unit' && (p.tr || []).includes(m[1]))) return all;
    if (/^ignore the aspect penalties of the first non-unit card you play each phase$/i.test(s) && !U && !pvPlays(sid).some(p => p.t !== 'Unit')) return all;
    if (t && e.iid === t && (m = s.match(/^ignore the aspect penalties on each (\w+) upgrade you play on this unit$/i)) && c.t === 'Upgrade' && T.includes(m[1])) return all; }
  for (const i of zoneList(sid, 'discard')) if ((m = pvNorm(BY[inst(i).c]?.tx).match(/While this unit is in your discard pile, ignore the aspect penalties on cards you play named ([^.\n]+)/)) && c.n === m[1].trim()) return all;
  return part; }
// discounts from cards in play that don't depend on where the card goes
function pvDisc(sid, c, why) { let n = 0, m; const U = c.t === 'Unit', T = c.tr || []; const add = (k, e) => { n += k; why?.push(`−${k}: ${pvRaw(e.via && inst(e.via) ? inst(e.via) : e.x).n}`); };
  for (const e of PVI().L) { if (e.up || e.ctl !== sid || !/ you play/.test(e.t) || !/cost/.test(e.t)) continue; const s = e.t;
    if ((m = s.match(/^Each (.+?) (unit|event|upgrade|card) you play costs \{cost_(\d+)\} less$/i))) { if ((m[2] === 'card' || c.t.toLowerCase() === m[2]) && T.some(t => t.toLowerCase() === m[1].toLowerCase())) add(+m[3], e); continue; }
    if ((m = s.match(/^The first (?:([A-Z][\w ]*?) )?(unit|upgrade|event|card) you play each (?:round|phase)( that has a "When Defeated" ability)? costs \{cost_(\d+)\} less$/))) { const ok = (t, tr, tx) => (m[2] === 'card' || t.toLowerCase() === m[2]) && (!m[1] || (tr || []).includes(m[1])) && (!m[3] || /When Defeated/.test(tx || '')); if (ok(c.t || '', T, c.tx) && !pvPlays(sid).some(p => ok(p.t || '', p.tr, pvCard(p).tx))) add(+m[4], e); continue; }
    if ((m = s.match(/^While (.+?), the first, second, and third units you play each round cost \{cost_(\d+)\} less, \{cost_(\d+)\} less, and \{cost_(\d+)\} less, respectively$/)) && U && (whileOk(m[1], sid, e.iid) || costCond(sid, m[1].replace(/^you control a /, 'you control a ')))) { const k = pvPlays(sid).filter(p => p.t === 'Unit').length; if (k < 3) add(+m[2 + k], e); } }
  return n; }
function pvTax(sid, c) { let n = 0, m; for (const e of PVI().L) { if (e.up || e.ctl === sid || !/more$/.test(e.t)) continue; if (c.t === 'Event' && (m = e.t.match(/^Each event an opponent plays costs \{cost_(\d+)\} more$/))) n += +m[1]; if ((m = e.t.match(/^While (.+?), cards your opponents play cost \{cost_(\d+)\} more$/)) && whileOk(m[1], e.ctl, e.iid)) n += +m[2]; } return n; }
const pvHalf = (sid, n) => n > 0 && pvHas(sid, /^While paying costs, you pay half as many resources, rounded up$/) ? Math.ceil(n / 2) : n;
// upgrades that cost less on some units ("This upgrade costs 1 less to play on an Imperial unit", Guardian of the Whills, Pit Droid Team …)
function pvOnDisc(sid, c, t, iid) { if (c.t !== 'Upgrade' || !t || !inst(t) || inst(t).z === 'base') return 0; let n = Math.min(pvIgnore(sid, c, t) - pvIgnore(sid, c), Math.max(0, penalty(sid, c) - discInfo(sid, c, iid).ign)), m; const o = { iid: t, sid: t.split('-')[0], x: inst(t) }, s = pvNorm(c.tx);
  if ((m = s.match(/This upgrade costs \{cost_(\d+)\} less to play on an? (.+?) unit/)) && unitHas(o, m[2].toLowerCase())) n += +m[1]; if ((m = s.match(/While playing this upgrade on ([^,\n]+), it costs \{cost_(\d+)\} less to play/)) && def(o.x).n === m[1]) n += +m[2];
  const ul = GAME.meta.upl && GAME.meta.upl.r === GAME.meta.round ? GAME.meta.upl.l || [] : [];
  for (const e of PVI().L) { if (e.up || e.ctl !== sid) continue; if (e.iid === t && (m = e.t.match(/^The first upgrade you play on this unit each round costs \{cost_(\d+)\} less$/)) && !ul.some(q => q.s === sid && q.h === t)) n += +m[1];
    if (e.iid !== t && (m = e.t.match(/^The first upgrade you play on another friendly unit each phase costs \{cost_(\d+)\} less$/)) && pvCtl(t) === sid && !ul.some(q => q.s === sid && q.h !== e.iid && q.c === sid)) n += +m[1]; }
  return n; }
function pvBestOn(sid, c, iid) { if (c.t !== 'Upgrade' || isFortify(c)) return 0; let b = 0; for (const o of allCards()) if (pvUnit(o) && !pvAttachWhy(c, o.iid, sid)) b = Math.max(b, pvOnDisc(sid, c, o.iid, iid)); return b; }
function pvUpPlayed(sid, up, host) { const r = GAME.meta.round, cur = GAME.meta.upl?.r === r ? GAME.meta.upl.l || [] : []; mp({ upl: { r, l: [...cur, { s: sid, h: host, c: inst(host) ? pvCtl(host) : null }] } }); }
// what is still to pay when the upgrade goes on t (the cost shown was for the cheapest legal unit)
let PLAY_FREE = false;
function onExtras(sid, iid) { const out = {}; for (const o of allCards()) if (pvUnit(o)) out[o.iid] = PLAY_FREE ? 0 : pvOnExtra(sid, iid, o.iid); return out; }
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
// ---- capture and rescue effects ----
function readCapture(body) {
  const m = body.match(/(This unit|have this unit|[Hh]e|Attached unit|Another friendly unit|A friendly unit|Your base|It) (?:captures?|capture) (an?|up to (\d+)|any number of) ((?:enemy |friendly |non-leader |non-Vehicle |ground |space |exhausted |, )*)units?([^.]*)/);
  if (!m) return null;
  const who = m[1].toLowerCase(), rest = m[5] || '', w = (m[4] || '').replace(/,/g, ' ');
  const e = { k: 'capture', harm: true, txt: m[0], w, captor: /this unit|^he$/.test(who) ? 'self' : who === 'attached unit' ? 'attached' : who === 'your base' ? 'base' : who === 'it' ? 'manual' : who.startsWith('another') ? 'another' : 'choose' };
  if (m[3] || /any number/.test(m[2])) { const t = rest.match(/total of (\d+) or less remaining HP/); e.multi = { max: m[3] ? +m[3] : 99, total: t ? +t[1] : null }; }
  if (/in the same arena/.test(rest)) e.same = true;
  let c = rest.match(/costs? (\d+) or less/); if (c) e.costLe = +c[1];
  if (/with less power than it/.test(rest)) e.lessPow = true; if (/with less remaining HP than it/.test(rest)) e.lessRem = true;
  if (/equal to or less than the number of resources paid to play this unit/.test(rest) && PAY_LAST) { e.costLe = PAY_LAST.n || 0; } else if (/that attacked your base|equal to or less than the number/.test(rest)) e.check = true;
  return e;
}
function capCaptor(e, src, ctx = {}) {
  if (ctx.captor) return ctx.captor; const x = inst(src); if (!x) return null;
  if (e.captor === 'self') return src; if (e.captor === 'attached') return x.z === 'up' ? x.at : null;
  return null;
}
function captureTargets(e, sid, src, ctx) {
  const captor = capCaptor(e, src, ctx);
  if (!captor) { // first pick who captures
    if (e.captor === 'base') return [baseOf(sid)].filter(Boolean);
    if (['choose', 'another', 'manual'].includes(e.captor)) return unitsOf(sid).map(u => u.iid).filter(i => e.captor !== 'another' || i !== src);
    return [];
  }
  const cx = inst(captor); if (!cx) return []; const cs = stats(captor), w = e.w.toLowerCase(), picked = ctx.picked || [];
  const used = picked.reduce((a, i) => a + Math.max(0, stats(i).rem), 0);
  return allCards().filter(o => ['ground', 'space'].includes(o.x.z) && o.iid !== captor && !picked.includes(o.iid)).filter(o => {
    const c = ctrlOf(o), d = def(o.x), st = stats(o.iid);
    if (w.includes('enemy') && c === sid) return false; if (w.includes('friendly') && c !== sid) return false;
    if (/\bnon-unique\b/.test(w) && d.u && !o.x.tok) return false; if (/(^|\s)unique\b/.test(w) && !(d.u && !o.x.tok)) return false;
    if (w.includes('non-leader') && isLdrU(o.iid, o.x)) return false;
    if (w.includes('non-vehicle') && (d.tr || []).includes('Vehicle')) return false;
    if (w.includes('ground') && o.x.z !== 'ground') return false; if (w.includes('space') && o.x.z !== 'space') return false;
    if (/(^|\s)exhausted\b/.test(w) && !o.x.ex) return false;
    if (e.same && cx.z !== 'base' && o.x.z !== cx.z) return false;
    if (e.costLe != null && (d.c || 0) > e.costLe) return false;
    if (e.lessPow && st.p >= cs.p) return false; if (e.lessRem && st.rem >= cs.rem) return false;
    if (e.multi?.total != null && used + Math.max(0, st.rem) > e.multi.total) return false;
    return true;
  }).map(o => o.iid);
}
function readRescue(body) {
  const m = body.match(/rescue (?:a|any) (?:captured )?card(?: they own)?(?: guarded by (this unit|that unit|a friendly unit))?/i); if (!m) return null;
  const d = body.match(/If (?:they|you) do, draw (\d+|a|two) cards?/i);
  return { k: 'rescue', txt: m[0], own: /they own/i.test(m[0]), guard: (m[1] || '').toLowerCase(), drawAfter: d ? num(d[1]) : 0, defending: /^The defending player/i.test(body) };
}
function rescueTargets(e, sid, src) {
  return allCards().filter(o => o.x.z === 'captured').filter(o => {
    if (e.guard === 'this unit' && o.x.at !== src) return false;
    if (e.guard === 'a friendly unit' && ctrlOf({ sid: o.x.at.split('-')[0], x: inst(o.x.at) || {} }) !== sid) return false;
    if (e.own && o.iid.split('-')[0] !== sid) return false; return true;
  }).map(o => o.iid);
}
function aiCapture(sid, e, src) {
  let captor = capCaptor(e, src);
  if (!captor) { const opts = captureTargets(e, sid, src, {}); captor = opts.sort((a, b) => stats(b).p - stats(a).p)[0]; }
  if (!captor) return null; const picked = []; const max = e.multi ? e.multi.max : 1;
  while (picked.length < max) { const ts = captureTargets(e, sid, src, { captor, picked }).filter(t => ctrlOf({ sid: t.split('-')[0], x: inst(t) }) !== sid || e.w.includes('friendly')); if (!ts.length) break; picked.push(ts.sort((a, b) => unitVal(b) - unitVal(a))[0]); }
  return picked.length ? { captor, picked } : null;
}
// ---- moving upgrades (and Pilot units/leaders) between units ----
function readMove(body) {
  if (/attach a friendly Pilot unit or upgrade to this unit/i.test(body)) return { k: 'moveup', txt: 'Attach a friendly Pilot to this unit', dest: 'self', pilotOnly: true, friendly: true, fromPlay: true };
  const m = body.match(/(take control of )?an? ((?:friendly |non-Pilot |token )*)upgrade on (?:a|this|a friendly) unit (?:and )?(?:attach it )?to (?:another|a different) eligible ((?:friendly |Vehicle )*)unit( controlled by the same player)?/i)
    || body.match(/attach an? ((?:friendly |non-Pilot |token )*)upgrade on (a friendly unit|a unit|this unit) to (?:another|a different) eligible ((?:friendly |Vehicle )*)unit( controlled by the same player)?/i);
  if (!m) return null;
  const all = m[0].toLowerCase();
  return { k: 'moveup', txt: m[0], takeCtl: /take control/.test(all), friendly: /friendly upgrade/.test(all), onFriendly: /on a friendly unit/.test(all), onSelf: /on this unit/.test(all), nonPilot: /non-pilot/.test(all), token: /token upgrade/.test(all),
    destFriendly: /eligible (?:friendly )/.test(all), destVehicle: /eligible (?:friendly )?vehicle/.test(all), sameCtl: /controlled by the same player/.test(all) };
}
const inPlayUnit = iid => ['ground', 'space'].includes(inst(iid)?.z);
const hostCtl = up => { const h = inst(up)?.at; const hx = h && inst(h); return hx ? ctrlOf({ sid: h.split('-')[0], x: hx }) : null; };
function moveSources(e, sid, src) {
  const out = allUps().filter(o => inPlayUnit(o.x.at)).filter(o => {
    const d = def(o.x), pil = isPilotOn(o);
    if (e.pilotOnly && !pil) return false; if (e.nonPilot && pil) return false; if (e.token && !o.x.tku) return false;
    if (e.friendly && ctrlOf(o) !== sid && hostCtl(o.iid) !== sid) return false;
    if (e.onFriendly && hostCtl(o.iid) !== sid) return false; if (e.onSelf && o.x.at !== src) return false;
    if (e.dest === 'self' && o.x.at === src) return false;
    return true; }).map(o => o.iid);
  if (e.fromPlay) out.push(...unitsOf(sid).filter(u => u.iid !== src && (def(u.x).tr || []).includes('Pilot') && !u.x.tok).map(u => u.iid));
  return out;
}
function moveDests(e, sid, up, src) {
  const x = inst(up); if (!x) return []; const pil = isPilotOn({ x }) || x.z !== 'up';
  if (e.dest === 'self') return canPilot(src) || !pil ? [src] : [];
  const host = x.at, hc = hostCtl(up);
  return allCards().filter(o => ['ground', 'space'].includes(o.x.z) && o.iid !== host && o.iid !== up).filter(o => {
    const c = ctrlOf(o), d = def(o.x);
    if (e.destFriendly && c !== sid) return false; if (e.sameCtl && c !== hc) return false;
    if (e.destVehicle && !(d.tr || []).includes('Vehicle')) return false;
    if (pil && !canPilot(o.iid)) return false; return true; }).map(o => o.iid);
}
// move an attached card (upgrade, Pilot unit or leader pilot) — or, for Corvus, a Pilot unit in play — onto another unit
function moveUpgrade(up, target, opts = {}) {
  const x = inst(up), tx = inst(target); if (!x || !tx || !['ground', 'space'].includes(tx.z)) return false;
  if (x.tku) { dropTok(up, target); return true; }
  const name = cname(up), d = def(x);
  if (x.z !== 'up') { // a Pilot unit in play becomes a pilot upgrade (its upgrades are defeated, damage removed)
    const pi = pilotInfo(BY[x.c]) || { up: BY[x.c]?.up || [0, 0] }; detachAll(up);
    setCard(up, { z: 'up', at: target, pil: true, d: 0, sh: 0, xp: 0, ex: false, ctrl: null, mp: pi.up[0], mh: pi.up[1], k: nk() });
    log(`${name} is attached to ${cname(target)} as a pilot (+${pi.up[0]}/+${pi.up[1]})`); return true;
  }
  const from = x.at; const patch = { at: target, k: nk() };
  if (opts.takeCtl) { patch.ctrl = opts.takeCtl === up.split('-')[0] ? null : opts.takeCtl; }
  setCard(up, patch); later(() => { traitorDetach(up, from); traitorAttach(up, target); }); log(`${name} moves from ${cname(from)} to ${cname(target)}${opts.takeCtl ? ` (now controlled by ${seatName(opts.takeCtl)})` : ''}`);
  later(() => { for (const i of [from, target]) { const ix = inst(i); if (ix && ['ground', 'space'].includes(ix.z) && hpDead(i)) defeat(i); } });
  return true;
}
// ---- Action abilities ("Action [cost]: effect") on leaders, units, upgrades and bases ----
function actionsOf(iid) {
  const x = inst(iid); if (!x) return []; const d = def(x); const out = [];
  const scan = (text, src, n, gained) => { for (const m of String(text || '').matchAll(/(?:^|\n|[“"])\s*Action(?: \[([^\]]*)\])?:\s*([^\n”"]+)/g)) { if (!gained && /gains:?\s*$/.test(String(text).slice(0, m.index + 1).split('\n').pop())) continue; out.push(parseActionCost(m[1] || '', withBullets(String(text), Object.assign([m[0], m[1], m[1], m[2]], { index: m.index })), src, n)); } };
  if (x.z !== 'up' || x.pil) scan(d.tx, iid, d.n);
  // Epic Action (once per game) on bases and other non-leader cards. A leader's Epic Action is its deploy, handled elsewhere.
  if (BY[x.c]?.t !== 'Leader' && (x.z !== 'up' || x.pil)) for (const m of String(d.tx || '').matchAll(/(?:^|\n)\s*Epic Action(?: \[([^\]]*)\])?:\s*([^\n]+)/g)) { const a = parseActionCost(m[1] || '', withBullets(String(d.tx), Object.assign([m[0], m[1], m[1], m[2]], { index: m.index })), iid, d.n); a.epic = true; a.label = 'Epic Action' + (a.label !== 'free' ? ': ' + a.label : ''); out.push(a); }
  if (['ground', 'space'].includes(x.z)) for (const u of attachedTo(iid)) { const ud = def(u.x); for (const g of String(ud.tx || '').matchAll(/gains:?\s*[“"]([^”"]+)[”"]/g)) scan(g[1], iid, `${d.n} (from ${ud.n})`, true); if (/^Action \[/m.test(ud.tx || '') && !/gains/.test(ud.tx || '')) scan(ud.tx, u.iid, ud.n); }
  if (x.z === 'base') for (const u of attachedTo(iid)) { const ud = def(u.x); for (const g of String(ud.tx || '').matchAll(/gains:?\s*[“"]([^”"]+)[”"]/g)) scan(g[1], iid, `${d.n} (from ${ud.n})`, true); if (/^Action(?: \[|:)/m.test(ud.tx || '') && !/gains/.test(ud.tx || '') && !/play this upgrade from your discard/i.test(ud.tx || '')) scan(ud.tx, u.iid, ud.n); }
  if (pvUnitX(x) && !d.noab && allCards().some(o => pvUnit(o) && !noabOn(o.x) && /Each unit \(including enemy units\) gains:/.test(def(o.x).tx || ''))) { const k = Math.max(1, Math.ceil(stats(iid).rem / 2)); out.push(parseActionCost('{exhaust}', `Discard ${k} card${k > 1 ? 's' : ''} from an opponent’s deck.`, iid, `${d.n} (from Satine Kryze)`)); }
  return out.map((a, i) => ({ ...a, idx: i, holder: iid }));
}
function parseActionCost(cost, body, src, n) {
  const parts = cost.split(',').map(t => t.trim()).filter(Boolean); const a = { src, n, body, res: 0, exhaust: false, force: false, defeatSelf: false, manual: [] };
  for (const p of parts) { const m = p.match(/^\{cost_(\d+)\}$/); if (m) a.res += +m[1]; else if (p === '{exhaust}') a.exhaust = true; else if (/^use the Force/i.test(p)) a.force = true; else if (/^defeat this (upgrade|unit)$/i.test(p)) a.defeatSelf = true; else a.manual.push(p.replace(/\{exhaust\}/g, 'exhaust')); }
  a.once = /Use this ability only once each round/i.test(body); a.any = /Any player may use this ability|Only opponents may use this ability/i.test(body); a.oppOnly = /Only opponents may use this ability/i.test(body); { const ci = a.manual.findIndex(p => /^defeat a friendly Credit token$/i.test(p)); if (ci >= 0) { a.manual.splice(ci, 1); a.credit = 1; a.label = (a.label || cost); } } { const g = body.match(/Use this ability no more than (\d+) times each game/i); if (g) a.maxGame = +g[1]; }
  a.step = []; a.manual = a.manual.filter(p => { const q = p.toLowerCase(); const map = { 'exhaust a friendly unit': 'Exhaust a friendly ready unit.', 'defeat a friendly token': 'Defeat a friendly token unit.', 'discard a unit from your hand': 'Discard a unit from your hand.', 'discard a card from your hand': 'Discard a card from your hand.' }; if (!map[q] && /^(?:defeat a friendly (?:unit|upgrade|resource)|ready an exhausted enemy unit|discard (?:a|\d+) cards?(?: that costs \d+ or more)? from your (?:hand|deck)|deal \d+ damage to (?:your base|a friendly unit)|return (?:a friendly [\w ]*unit|this unit) to (?:its|his|her) owner['’]s hand|defeat a heroic resolve on this unit)$/.test(q)) map[q] = p.charAt(0).toUpperCase() + p.slice(1).replace(/to (?:his|her) owner/, 'to its owner') + '.'; if (map[q]) { a.step.push({ cost: q, body: map[q] }); return false; } return true; });
  a.label = [a.res ? `${a.res} resource${a.res > 1 ? 's' : ''}` : '', a.exhaust ? 'exhaust' : '', a.force ? 'use the Force' : '', a.defeatSelf ? 'defeat it' : '', ...a.manual].filter(Boolean).join(', ') || 'free';
  return a;
}
function actionBlock(sid, a) {
  const x = inst(a.src); if (!x) return 'gone';
  if (a.exhaust && x.ex) return 'It is exhausted'; if (a.force && !GAME.seats[sid]?.force) return 'You don’t have the Force';
  if (a.oppOnly && ctrlOf({ sid: a.src.split('-')[0], x }) === sid) return 'Only opponents may use this ability'; if (a.once && x.au === GAME.meta.round) return 'Already used this round'; if (a.credit && pvNoCredits(sid)) return 'Your Credit tokens have no abilities right now'; if (a.credit && (GAME.seats[sid]?.credits || 0) < a.credit) return 'Needs a Credit token'; if (readyPay(sid).length < a.res) return `Needs ${a.res} ready resources`;
  for (const st of a.step || []) { const c = st.cost, H = zoneList(sid, 'hand').filter(i => i !== a.src); let m; if (c === 'defeat a friendly unit' && !ctlUnits(sid).some(u => !isLdrU(u.iid, u.x) || u.iid !== a.src)) return 'Needs a friendly unit to defeat'; if (c === 'defeat a friendly upgrade' && !allUps().some(o => ctrlOf(o) === sid)) return 'Needs a friendly upgrade to defeat'; if (c === 'defeat a friendly resource' && !zoneList(sid, 'resource').length) return 'Needs a resource to defeat'; if (c === 'ready an exhausted enemy unit' && !allCards().some(o => inPlayU(o.iid) && o.x.ex && ctrlOf(o) !== sid)) return 'Needs an exhausted enemy unit to ready'; if ((m = c.match(/^discard (\d+) cards from your hand/)) && H.length < +m[1]) return `Needs ${m[1]} cards in your hand to discard`; if ((m = c.match(/^discard a card that costs (\d+) or more/)) && !H.some(i => (def(inst(i)).c || 0) >= +m[1])) return `Needs a card that costs ${m[1]} or more in your hand to discard`; if (c === 'discard a card from your deck' && !(GAME.seats[sid].deck || []).length) return 'Your deck is empty'; if ((m = c.match(/^return a friendly ([\w ]*?) ?unit to/)) && !ctlUnits(sid).some(u => !isLdrU(u.iid, u.x) && (!m[1] || (def(u.x).tr || []).some(t => t.toLowerCase() === m[1])))) return `Needs a friendly ${m[1]} unit to return`; if (/^deal \d+ damage to a friendly unit/.test(c) && !ctlUnits(sid).length) return 'Needs a friendly unit'; }
  if (GAME.meta.phase !== 'action') return 'Only in the action phase';
  if (a.epic && x.epa) return 'Epic Action already used this game'; if (a.maxGame && (x.gu || 0) >= a.maxGame) return `Already used ${a.maxGame} times this game`;
  for (const st of a.step || []) { if (st.cost === 'exhaust a friendly unit' && !unitsOf(sid).some(u => !u.x.ex)) return 'Needs a ready friendly unit to exhaust'; if (st.cost === 'defeat a friendly token' && !unitsOf(sid).some(u => u.x.tok)) return 'Needs a friendly token unit to defeat'; if (/discard a (unit|card) from your hand/.test(st.cost) && !zoneList(sid, 'hand').some(i => st.cost.includes('unit') ? def(inst(i)).t === 'Unit' : true)) return `Needs a ${st.cost.includes('unit') ? 'unit' : 'card'} in your hand to discard`; }
  return null;
}
function useAction(holder, idx, sid) {
  const a = actionsOf(holder)[idx]; if (!a) return; sid = sid || ctrlOf({ sid: holder.split('-')[0], x: inst(holder) });
  const why = actionBlock(sid, a); if (why) { toast(why); return false; }
  if (a.credit) sp(sid, { credits: Math.max(0, (GAME.seats[sid].credits || 0) - a.credit) });
  const paid = a.res ? payRes(sid, a.res) : 0; const patch = {}; if (a.exhaust) patch.ex = true; if (a.epic) patch.epa = true; if (a.maxGame) patch.gu = (inst(a.src)?.gu || 0) + 1; if (a.once) patch.au = GAME.meta.round; if (Object.keys(patch).length) setCard(a.src, patch);
  if (a.force) { sp(sid, { force: false }); GAME.seats[sid].force = false; later(() => watch(l => l === 'when you use the force', sid)); }
  log(`${seatName(sid)} uses ${a.n}’s Action [${a.label}]`);
  if (a.defeatSelf) defeat(a.src);
  // costs without a choice are paid at once; the others are asked for before the effect
  const auto = (a.step || []).filter(x => /^(?:deal \d+ damage to your base|return this unit|discard a card from your deck|defeat a heroic resolve)/.test(x.cost)); for (const x of auto) { if (/^return this/.test(x.cost)) moveTo(a.src, 'hand'); else if (/^deal/.test(x.cost)) { const b = baseOf(sid), n = +x.cost.match(/\d+/)[0]; if (b) { damage(b, n, null, { by: sid }); log(`${a.n}: ${n} damage to ${seatName(sid)}’s own base`); } } else if (/^discard/.test(x.cost)) { const top = (GAME.seats[sid].deck || [])[0]; if (top) { moveTo(top, 'discard'); log(`${a.n}: ${seatName(sid)} discards ${cname(top)} from the top of their deck`); } } else { const h = allUps().find(o => (o.x.at === holder || o.x.at === a.src || o.iid === a.src) && def(o.x).n === 'Heroic Resolve'); if (h) defeat(h.iid); } }
  const pre = (a.step || []).filter(x => !auto.includes(x)).map(x => x.body).join(' '); if (pre) log(`${a.n}: first pay the cost (${(a.step || []).map(x => x.cost).join(', ')})`);
  fire([{ src: a.src, n: a.n, lab: a.epic ? 'Epic Action' : 'Action', body: pre ? `${pre} Then, ${a.body.charAt(0).toLowerCase()}${a.body.slice(1)}` : a.body, note: a.manual.length ? `Also pay by hand: ${a.manual.join(', ')}` : '' }], sid);
  return true;
}
// "Attack with a unit …" (from actions and other abilities)
function giveSupport(t, src) { const sx = inst(src), tx = inst(t); if (!sx || !tx || t === src) return; const atx = { c: sx.c || null, tok: sx.tok || null, src }; setCard(t, { atx }); tx.atx = atx; log(`Support: ${def(tx).n.replace(/ \(.*$/, '')} attacks with ${def(sx).n}’s abilities for this attack`); }
function clearSupport(t) { const x = inst(t); if (x?.akw) { setCard(t, { akw: null }); x.akw = null; } if (x?.atx) { setCard(t, { atx: null }); x.atx = null; } }
function clearAllSupport() { for (const o of allCards()) if (o.x.atx || o.x.akw) clearSupport(o.iid); }
// "for this attack" sentences: +N/+0, keywords and "the defending unit gets -N/-0", each with its own condition or "for each" count
function atkMods(tail) {
  const out = []; const t = String(tail || '').replace(/[“"][^”"]*[”"]/g, ' ').replace(/\([^)]*\)/g, ' ').replace(/[’]/g, "'");
  for (let st of t.split(/(?<=\.)\s+/)) { st = st.trim(); if (!/this attack/i.test(st)) continue; let cond = '', m;
    if ((m = st.match(/^If (.+?), (?=(?:it|the attacker|that (?:ground |space )?unit|the defending unit)\b)/i))) { cond = m[1]; st = st.slice(m[0].length); } else if ((m = st.match(/ if ([^.]+)\.?$/i))) { cond = m[1]; st = st.slice(0, m.index); }
    const o = { cond, p: 0, per: '', kws: [], dp: 0 };
    if ((m = st.match(/(?:it|the attacker|unit) (?:also )?gets \+(\d+)\/\+0/i))) { o.p = +m[1]; const f = st.match(/ for each ([^.]+?)(?: for this attack| at the start of this attack)?\.?$/i); if (f) o.per = f[1]; }
    if ((m = st.match(/gains ((?:Overwhelm|Saboteur|Grit|Restore \d+|Raid \d+)(?:(?:, and |, | and )(?:Overwhelm|Saboteur|Grit|Restore \d+|Raid \d+))*)/))) o.kws = m[1].split(/, and |, | and /);
    if (/can attack ground units/i.test(st)) o.ar = 'ground';
    if ((m = st.match(/defending unit gets [–\-−](\d+)\/[–\-−]0/i))) o.dp = -m[1];
    if (/defending unit loses all abilities/i.test(st)) o.dna = 1;
    if (o.p || o.kws.length || o.dp || o.ar || o.dna) out.push(o); }
  return out; }
const atkLate = o => !!(o.dp || o.dna || /defend|attack(?:s|ing) (?:a|an) /i.test(o.cond + ' ' + o.per));
function atkCond(c, a, t, sid, src) { if (!c) return true; let m; const ad = def(inst(a)), T = t && inst(t);
  if ((m = c.match(/^it(?:'s attacking| attacks) an? (ground |space )?unit$/i))) return !!T && T.z !== 'base' && (!m[1] || T.z === m[1].trim());
  if (/^it shares a trait with another friendly unit$/i.test(c)) return ctlUnits(sid).some(u => u.iid !== a && (def(u.x).tr || []).some(x => (ad.tr || []).includes(x)));
  if ((m = c.match(/^you control (more|the same number of) units (?:than|as) the defending player$/i))) { if (!T) return false; const o = T.z === 'base' ? t.split('-')[0] : zCtl(t), x = ctlUnits(sid).length, y = ctlUnits(o).length; return m[1] === 'more' ? x > y : x === y; }
  if ((m = c.match(/^it's an? ([A-Za-z ]+?)(?: unit)?$/i)) && cardTrOk({ ...ad, t: 'Unit' }, m[1])) return true;
  const o0 = CREF; CREF = a; try { return evalCond(sid, c, src) === true; } finally { CREF = o0; } }
function atkPer(q, a, t, sid, src) { const T = t && inst(t); if (!q) return 1; if (/damage on the defending unit/i.test(q)) return T && T.z !== 'base' ? T.d || 0 : 0;
  if (/defending player/i.test(q)) { if (!T) return 0; const o = T.z === 'base' ? t.split('-')[0] : zCtl(t); return ctlUnits(o).filter(u => !/in its arena/i.test(q) || u.x.z === inst(a).z).length; }
  return countOf(q, sid, src, a) || 0; }
// applied when the attacker is chosen (the conditions that need the defender wait for startAttack)
function atkEarly(e, a, sid, src, sn) { let p = 0; const kws = [], late = []; for (const o of e.mods || []) { if (atkLate(o)) { late.push(o); continue; } if (!atkCond(o.cond, a, null, sid, src)) { log(`${sn}: “${o.cond}” isn’t true, so ${cname(a)} doesn’t get that bonus`); continue; } p += o.p * atkPer(o.per, a, null, sid, src); kws.push(...o.kws); if (o.ar) kws.push('@' + o.ar); }
  if (kws.length) { const v = kws.join(', '); setCard(a, { akw: v }); inst(a).akw = v; CKW_C = new Map(); log(`${sn}: ${cname(a)} gains ${kws.map(k => k[0] === '@' ? `“can attack ${k.slice(1)} units”` : k).join(', ')} for this attack`); } return { p, late }; }
// the first part of "Exhaust a friendly unit. If you do, attack with another unit." isn't the attack: resolve what comes before it first
function readAttackFirst(body) {
  const aw = readAttackWith(body); if (!aw) return null; const i = body.indexOf(aw.txt); if (i <= 0) return aw; const pre = body.slice(0, i);
  if (/^\s*(?:If [^.]*,\s*)?(?:you may |then,? ?(?:you may )?)?$/i.test(pre.replace(/\([^)]*\)/g, ' '))) return aw;
  let c = -1; for (const m of pre.matchAll(/\.\s+|\n|,? then,? (?=(?:you may )?$)/gi)) c = m.index + m[0].length; if (c <= 0) return aw; let e1 = null; const head = pre.slice(0, c).replace(/,? then,? $/i, '.').trim();
  try { e1 = readFx(head) || readFx(head.replace(/^You may /i, '')); } catch { } if (!e1 || e1.k === 'attackwith') return aw; const tl = body.slice(c).trim(); return { ...e1, rest: [String(e1.rest || '').trim(), tl.charAt(0).toUpperCase() + tl.slice(1)].filter(Boolean).join(' ') }; }
function readAttackWith(body) {
  { const mm = body.match(/^\s*(?:You may )?[Aa]ttack with (up to )?(\d+|any number of) ((?:other |friendly |space |ground |\{\w+\}\s*|(?:non-)?unique |[A-Z][a-z]+ )*)units(?:\s*\(one at a time\))?\s*(,? even if (?:those units are|they['’]re) exhausted)?\.?/i);
    if (mm) { const w = mm[3] || '', btr = body.match(/Each ([A-Z][A-Za-z ]+?) that attacks this way gets \+(\d+)\/\+0/);
      return { k: 'attackwith', multi: true, txt: mm[0].trim(), self: false, other: /\bother\b/i.test(w), w: w.toLowerCase(), aspects: [...w.matchAll(/\{(\w+)\}/g)].map(x => ASPI[x[1]]), traits: [...w.replace(/\{\w+\}/g, '').matchAll(/\b([A-Z][a-z]+)\b/g)].map(x => x[1]), costLe: null, exOk: !!mm[4], entered: false,
        noBase: /can['’]t attack bases/i.test(body), nodmg: /Prevent all combat damage that would be dealt to (?:each of them|them|it)/i.test(body), btr: btr ? { tr: btr[1].trim(), p: +btr[2] } : null, left: /any/i.test(mm[2]) ? 99 : +mm[2], may: !!mm[1] || /any/i.test(mm[2]) || /^\s*You may/i.test(body), excl: [], bonus: { p: 0, ow: false, sab: false, rs: 0 }, pre: '', rest: '' }; } }
  const m = body.match(/[Aa]ttack with (a|an|another|this) ?((?:friendly |token |space |ground |entered |damaged |non-leader |\{\w+\}|[A-Z]{2,} |[A-Z][a-z]+ )*)unit( that costs (\d+) or less)?(?: that entered play this phase)?(, even if it['’]s exhausted)?/); if (!m) return null;
  const w = m[2] || '', b = body.match(/(?<!If [^.]*)(?:It|the attacker) gets \+(\d+)\/\+0(?: and gains (\w+))? for this attack/) || [];
  const g = body.match(/(?:It|the attacker) gains (Overwhelm|Saboteur|Grit|Restore (\d+)) for this attack/) || [];
  const aft = body.match(/After completing this attack,\s*([^.]+\.?)/i), fta = body.match(/For this attack, it gets \+(\d+)\/\+0(?: and gains:?\s*[“"]((?:On Attack|When Attack Ends):[^”"]+)[”"])?/i);
  const tail0 = body.slice(m.index + m[0].length); const thn = tail0.match(/(?:Then,?\s*(?:you may )?attack with another|If you do, (?:you may )?attack with an?)[\s\S]*$/i); const mods = atkMods(thn ? tail0.slice(0, thn.index) : tail0);
  return { k: 'attackwith', then: thn ? thn[0] : '', after: aft ? aft[1] : '', gta: fta?.[2] || '', fap: fta ? +fta[1] : 0, sup: /other abilities for this attack/.test(body), txt: m[0], self: m[1] === 'this', other: m[1] === 'another', w, aspects: [...w.matchAll(/\{(\w+)\}/g)].map(x => ASPI[x[1]]), traits: [...w.matchAll(/\b([A-Z][A-Za-z]+)\b/g)].map(x => x[1]).filter(t => !['Attack'].includes(t)), costLe: m[4] ? +m[4] : null, exOk: !!m[5], entered: /that entered play this phase/i.test(body) || /\bentered\b/.test(m[2] || ''), noBase: /can['’]t attack bases/i.test(body), mods,
    bonus: { p: mods.filter(o => !o.cond && !o.per && !o.dp).reduce((q, o) => q + o.p, 0), ow: mods.some(o => !o.cond && o.kws.includes('Overwhelm')), sab: mods.some(o => !o.cond && o.kws.includes('Saboteur')), rs: 0 } };
}
function afterAttack(pa, me) { let body = String(pa.after || '').trim(); if (!body) return; const x = inst(pa.a), alive = !!x && ['ground', 'space'].includes(x.z); const sn = pa.an || 'After the attack'; let m;
  if ((m = body.match(/^if (?:the attacker|it|that unit) survived,\s*/i))) { if (!alive) { log(`${sn}: the attacker didn't survive, so nothing happens`); return; } body = body.slice(m[0].length); }
  if ((m = body.match(/^if (?:that unit|it|the attacker) damaged a base,\s*/i))) { if (!pa.tb) { log(`${sn}: it didn't damage a base, so nothing happens`); return; } body = body.slice(m[0].length); }
  if (/^defeat (?:it|that unit|this unit|the attacker)\.?$/i.test(body)) { if (alive) { log(`${sn}: after completing this attack, ${cname(pa.a)} is defeated`); defeat(pa.a); } return; }
  fire([{ src: pa.asrc || pa.a, n: sn, lab: 'after attack', body: body.charAt(0).toUpperCase() + body.slice(1) }], me); }
// only units that have something they can attack (Loth-Wolf and other "can't attack" units are never offered)
function attackWithTargets(e, sid, src) { return attackWithTargets0(e, sid, src).filter(u => targets(u).some(t => !e.noBase || inst(t)?.z !== 'base')); }
function attackWithTargets0(e, sid, src) {
  if (e.self) return inPlayUnit(src) ? [src] : [];
  if (e.ref && e.k === 'attackwith') return e.refT && inPlayUnit(e.refT) && !inst(e.refT).ex ? [e.refT] : [];
  if (e.att) { const h = inst(src)?.z === 'up' ? inst(src).at : null; return h && inPlayUnit(h) && !inst(h).ex ? [h] : []; }
  return unitsOf(sid).filter(u => {
    const d = def(u.x); if ((e.excl || []).includes(u.iid)) return false; if (/\bnon-unique\b/.test(e.w || '') && d.u && !u.x.tok) return false; if (/(^|\s)unique\b/.test(e.w || '') && !(d.u && !u.x.tok)) return false; if (!e.exOk && u.x.ex) return false; if (e.other && u.iid === src) return false; if (e.entered && !(u.x.ent === phaseKey() || u.x.pr === GAME.meta.round)) return false;
    if (/token/i.test(e.w) && !u.x.tok) return false; if (/\bdamaged\b/.test(e.w) && !(u.x.d > 0)) return false; if (/non-leader/.test(e.w) && isLdrU(u.iid, u.x)) return false; if (/space/.test(e.w) && u.x.z !== 'space') return false; if (/ground/.test(e.w) && u.x.z !== 'ground') return false;
    if (e.aspects.length && !e.aspects.every(a => (d.as || []).includes(a))) return false;
    for (const t of e.traits) if (!(d.tr || []).some(x => x.toLowerCase() === t.toLowerCase())) return false;
    if (e.costLe != null && (d.c || 0) > e.costLe) return false; return true; }).map(u => u.iid);
}
function drawnThisPhase(sid) { const s = GAME.seats[sid]; return s.drp === GAME.meta.round && GAME.meta.phase === 'action' ? s.drn || 0 : 0; }
// Dedra Meero style: "Choose an enemy unit. Its controller may deal N damage to it. If they don't, draw a card."
function readChoice(body) { const m = body.match(/Choose an enemy unit\. Its controller may deal (\d+) damage to it\. If they don['’]t, draw (a|\d+) cards?/i); return m ? { k: 'choicedmg', txt: m[0], n: +m[1], m: num(m[2]), harm: true, w: 'enemy ' } : null; }
// ---- opponent decisions: "An opponent chooses…", "Its controller may… If they don't…", "chooses one:" ----
function readThen(t) { t = String(t || '').trim();
  let m = t.match(/deal (\d+) damage to (?:it|that unit)/i); if (m) return { t: 'dmg', n: +m[1] };
  if (/^Exhaust that unit/i.test(t)) return { t: 'exhaust' }; if (/^Defeat that unit/i.test(t)) return { t: 'defeat' };
  if (/Give a Weakness token to it/i.test(t)) return { t: 'weak' }; return { t: 'text', text: t }; }
function readDecide(body) {
  let m = body.match(/An opponent chooses an? ((?:ready |non-leader |ground |space )*)unit( or base)? they control\.\s*(?:You may )?([^.\n]+)/i);
  if (m) return { k: 'decide', txt: m[0], opts: [{ label: 'Choose one of your units' + (m[2] ? ' or your base' : ''), t: 'pick', w: m[1] || '', base: !!m[2], then: readThen(m[3]) }] };
  m = body.match(/Choose an enemy unit\. Its controller may deal (\d+) damage to it\. If they don['’]t, draw (a|\d+) cards?/i);
  if (m) return { k: 'decidetgt', txt: m[0], n: +m[1], m: num(m[2]), harm: true, w: 'enemy ' };
  m = body.match(/An opponent may choose a non-leader unit they control\. If they do, this unit captures that unit\. If they don['’]t, ready this unit/i);
  if (m) return { k: 'decide', txt: m[0], opts: [{ label: 'Give up a non-leader unit (it gets captured)', t: 'pick', w: 'non-leader ', then: { t: 'captureby' } }, { label: 'Decline (it readies)', t: 'readysrc' }] };
  m = body.match(/Choose an opponent\. They may discard a random card from their hand\. If they don['’]t, create (\d+) Battle Droid tokens/i);
  if (m) return { k: 'decide', txt: m[0], opts: [{ label: 'Discard a random card from your hand', t: 'discardrand' }, { label: `Decline (they create ${m[1]} Battle Droids)`, t: 'tokens', kind: 'droid', n: +m[1] }] };
  m = body.match(/Reveal the top card of your deck\. An opponent may pay\{cost_(\d+)\}\. If they don['’]t, draw that card/i);
  if (m) return { k: 'decide', txt: m[0], reveal: true, opts: [{ label: `Pay ${m[1]} resource${+m[1] > 1 ? 's' : ''}`, t: 'pay', n: +m[1] }, { label: 'Decline (they draw the revealed card)', t: 'drawactor', n: 1 }] };
  m = body.match(/An opponent chooses one:\s*\n((?:•[^\n]+\n?)+)/i);
  if (m) return { k: 'decide', txt: 'An opponent chooses one', opts: m[1].trim().split('\n').map(l => ({ label: l.replace(/^•\s*/, '').trim(), t: 'text', text: l.replace(/^•\s*/, '').trim() })) };
  return null;
}
function announce(text, hl) { mp({ ann: { text, k: nk(), hl: hl || [] } }); log(`📣 ${text}`); }
// the actor's effect asks an opponent to decide
function sendDecision(actor, e, src, srcName, opp) {
  const os = opps(actor); if (!os.length) return;
  if (!opp) { if (os.length === 1 || (isBot(actor) && aiLevel())) opp = os.length === 1 ? os[0] : rivalOf(actor);
    else return fire([{ src, n: srcName, lab: 'Choose an opponent', body: `Choose which opponent decides: ${e.txt}`, fx: { k: 'pickopp', e, opps: os, actor } }], actor); }
  let top = null; if (e.reveal) { top = (GAME.seats[actor].deck || [])[0]; if (top) announce(`${seatName(actor)} reveals ${cname(top)} from the top of their deck`); }
  fire([{ src, n: srcName, lab: `${seatName(opp)} decides`, body: e.txt + (top ? ` (revealed: ${cname(top)})` : ''), fx: { k: 'decide2', opts: e.opts, actor, opp, src, srcName } }], opp);
}
function decidePickTargets(o, sid) {
  const w = (o.w || '').toLowerCase(); const out = unitsOf(sid).filter(u => { if (w.includes('ready') && u.x.ex) return false; if (w.includes('non-leader') && isLdrU(u.iid, u.x)) return false; if (w.includes('ground') && u.x.z !== 'ground') return false; if (w.includes('space') && u.x.z !== 'space') return false; return true; }).map(u => u.iid);
  if (o.base) { const b = baseOf(sid); if (b) out.push(b); } return out;
}
// apply option i of a decision (t = the unit/base picked, when the option needs one)
function applyDecision(f, i, t) {
  const o = f.opts[i], me = f.opp, A = f.actor, sn = f.srcName; const L = n => `${seatName(me)} chose to ${n}`;
  const kill = iid => later(() => { const x = inst(iid); if (x && ['ground', 'space'].includes(x.z) && hpDead(iid)) defeat(iid); });
  switch (o.t) {
    case 'pick': { const th = o.then; const tn = t && (inst(t)?.z === 'base' ? `${seatName(me)}’s base` : cname(t)); if (!t) { announce(`${seatName(me)} has no eligible unit, so nothing happens (${sn})`); break; }
      const what = th.t === 'dmg' ? `takes ${th.n} damage` : th.t === 'exhaust' ? 'is exhausted' : th.t === 'defeat' ? 'is defeated' : th.t === 'weak' ? 'gets a Weakness token (-1/-1)' : th.t === 'captureby' ? `is captured by ${cname(f.src)}` : `is the target: ${th.text}`;
      announce(f.tgt ? `${seatName(me)} chose to take the damage: ${tn} ${what} (${sn})` : `${seatName(me)} chose ${tn}, so it ${what} (${sn})`, [t]);
      if (th.t === 'dmg') { damage(t, th.n, sn); kill(t); }
      else if (th.t === 'exhaust') { setCard(t, { ex: true }); }
      else if (th.t === 'defeat') defeat(t);
      else if (th.t === 'weak') { const x = inst(t); setCard(t, { mp: (x.mp || 0) - 1, mh: (x.mh || 0) - 1, wk: (x.wk || 0) + 1 }); kill(t); }
      else if (th.t === 'captureby') captureUnit(t, f.src);
      else fire([{ src: f.src, n: sn, lab: 'Resolve', body: `${th.text} (target: ${tn})` }], A); break; }
    case 'pickfixed': return applyDecision({ ...f, opts: [{ t: 'pick', then: o.then }] }, 0, f.tgt);
    case 'readysrc': announce(`${seatName(me)} declined, so ${cname(f.src)} readies`, [f.src]); setCard(f.src, { ex: false }); break;
    case 'discardrand': { const h = zoneList(me, 'hand'); if (!h.length) { announce(`${L('discard a random card')}, but their hand is empty`); break; } const c = h[Math.floor(Math.random() * h.length)]; moveTo(c, 'discard'); announce(`${L('discard a random card')}: ${cname(c)}`); break; }
    case 'tokens': announce(`${seatName(me)} declined, so ${seatName(A)} creates ${o.n} ${TOKENS[o.kind].n}s`); createToken(A, o.kind, o.n); break;
    case 'pay': { const got = payRes(me, o.n); announce(`${L(`pay ${got}`)} resource${got === 1 ? '' : 's'}${got < o.n ? ` (only ${got} were ready)` : ''}`); break; }
    case 'drawactor': draw(A, o.n); announce(`${seatName(me)} declined, so ${seatName(A)} draws ${o.n} (${sn})`); break;
    case 'text': announce(`${seatName(me)} chose: ${o.text}`); fire([{ src: f.src, n: sn, lab: `${seatName(me)} chose`, body: o.text }], A); break;
  }
}
function aiDecide(f) {
  const me = f.opp; const cost = (o) => {
    if (o.t === 'pick') { const ts = decidePickTargets(o, me); if (!ts.length) return { v: 0, t: null }; let best = null;
      for (const t of ts) { const x = inst(t), base = x.z === 'base'; const th = o.then; let v;
        if (th.t === 'dmg') v = base ? th.n * 1.1 : (inst(t).sh ? 0.3 : th.n >= stats(t).rem ? unitVal(t) + 1 : th.n * 0.4); else if (th.t === 'exhaust') v = stats(t).p * 0.5; else if (th.t === 'weak') v = 1 >= stats(t).rem ? unitVal(t) : 1; else v = unitVal(t) + (th.t === 'captureby' ? 1 : 0);
        if (!best || v < best.v) best = { v, t }; } return best; }
    if (o.t === 'pickfixed') { const t = f.tgt, x = inst(t); if (!x) return { v: 0 }; return { v: x.sh ? 0.3 : o.then.n >= stats(t).rem ? unitVal(t) + 1 : o.then.n * 0.4 }; }
    if (o.t === 'readysrc') return { v: 2 }; if (o.t === 'discardrand') return { v: zoneList(me, 'hand').length ? 1.6 : 0 }; if (o.t === 'tokens') return { v: o.n * 1.1 };
    if (o.t === 'pay') return { v: readyRes(me).length >= o.n ? o.n * 0.9 : 99 }; if (o.t === 'drawactor') return { v: o.n * 1.6 }; return { v: 2 + Math.random() };
  };
  let best = null; f.opts.forEach((o, i) => { const c = cost(o); if (!best || c.v < best.v) best = { i, ...c }; }); return best;
}
// ---- board-state conditions: "If you control a {cunning} unit, … instead" ----
function ctlUnits(sid) { return allCards().filter(o => ['ground', 'space'].includes(o.x.z) && ctrlOf(o) === sid); }
function hasTraitW(d, t) { t = t.toLowerCase(); return (d.tr || []).some(x => x.toLowerCase() === t); }
// true / false, or null when the condition isn't one we can read
function evalControl(sid, cond, src) { cond = String(cond).replace(/\s*\((?:including[^)]*|as a leader or (?:a )?unit)\)/gi, '').trim(); if (/^that unit$/i.test(cond)) cond = 'you control that unit'; if (/^you control (?:that unit|fewer units than that unit['’]s controller)$/i.test(String(cond).trim())) return evalCond2(sid, String(cond).trim(), src);
  let c = String(cond).trim().replace(/\u2011/g, '-');
  { const nm = c.match(/^((?:[A-Z][\w'’-]*\s?)+?)(?: or ((?:[A-Z][\w'’-]*\s?)+))?$/); if (nm && !/\bunits?\b|\bbase\b|\bleader\b/i.test(c)) { const names = [nm[1], nm[2]].filter(Boolean).map(x => x.trim().toLowerCase()); const all = allCards().filter(o => ctrlOf(o) === sid && ['ground', 'space', 'leader', 'up'].includes(o.x.z)); if (CARDS.some(k => names.includes(String(k.n).toLowerCase()))) return all.some(o => names.includes(String(def(o.x).n || BY[o.x.c]?.n || '').toLowerCase())); } }
  { const parts = c.split(/ or (?=an? |another )/); if (parts.length > 1 && !/\{/.test(c)) { const r = parts.map(x => evalControl(sid, x, src)); return r.includes(true) ? true : r.includes(null) ? null : false; } } const us = ctlUnits(sid), other = /^another\b/i.test(c); const pool = other ? us.filter(u => u.iid !== src) : us;
  let m;
  if ((m = c.match(/^(?:an?|another)\s*((?:\{\w+\}\s*(?:or\s*)?)+)\s*unit$/i))) { const as = [...m[1].matchAll(/\{(\w+)\}/g)].map(x => ASPI[x[1]]); return pool.some(u => (def(u.x).as || []).some(a => as.includes(a))); }
  if ((m = c.match(/^(\d+) or more ([A-Za-z ]+?) units(?: \(including this one\))?$/i))) return pool.filter(u => hasTraitW(def(u.x), m[2])).length >= +m[1];
  if ((m = c.match(/^(?:(\d+) or more|at least (\d+)) units(?: \(including this one\))?$/i))) return pool.length >= +(m[1] || m[2]);
  if ((m = c.match(/^no other ([A-Za-z ]+?) units$/i))) return !us.some(u => u.iid !== src && hasTraitW(def(u.x), m[1]));
  if (/^no token units$/i.test(c)) return !us.some(u => u.x.tok);
  if (/^exactly one unit$/i.test(c)) return us.length === 1;
  if ((m = c.match(/^a unit with (\d+) or more power$/i))) return pool.some(u => stats(u.iid).p >= +m[1]);
  if ((m = c.match(/^a non-\s*\{(\w+)\}\s*unit$/i))) return pool.some(u => !(def(u.x).as || []).includes(ASPI[m[1]]));
  if ((m = c.match(/^an?\s*\{(\w+)\}\s*leader or base$/i))) { const a = ASPI[m[1]], S = GAME.seats[sid]; return [S.base, S.leader, S.leader2].filter(Boolean).some(id => (BY[id]?.as || []).includes(a)) || allCards().some(o => ctrlOf(o) === sid && o.x.z === 'leader' && (BY[o.x.c]?.as || []).includes(a)); }
  if (/^an? leader unit$/i.test(c)) return pool.some(u => isLdrU(u.iid, u.x));
  if (/^(?:a|another) damaged unit$/i.test(c)) return pool.some(u => u.x.d > 0);
  if (/^(?:an|another) exhausted unit$/i.test(c)) return pool.some(u => u.x.ex);
  if ((m = c.match(/^a unit that costs (\d+) or less$/i))) return pool.some(u => (def(u.x).c || 0) <= +m[1]);
  if ((m = c.match(/^a unit with (\d+) or more remaining HP$/i))) return pool.some(u => stats(u.iid).rem >= +m[1]);
  if (/^a unit in each arena$|^a ground unit and a space unit$/i.test(c)) return pool.some(u => u.x.z === 'ground') && pool.some(u => u.x.z === 'space');
  if ((m = c.match(/^an? ([A-Za-z ]+?) base$/i))) { const b = BY[GAME.seats[sid].base]; return !!b && (hasTraitW(b, m[1]) || (b.n || '').toLowerCase().includes(m[1].toLowerCase())); }
  if ((m = c.match(/^(\d+) or more resources$/i))) return resCount(sid).all >= +m[1];
  if (/^fewer resources than an opponent$/i.test(c)) return opps(sid).some(o => resCount(o).all > resCount(sid).all);
  if (/^more space units than an opponent$/i.test(c)) return opps(sid).some(o => unitsOf(o).filter(u => u.x.z === 'space').length < us.filter(u => u.x.z === 'space').length);
  if (/^fewer units(?: \(including this one\))? than an opponent$/i.test(c)) return opps(sid).some(o => unitsOf(o).length > us.length);
  if (/^more units than (?:the defending player|that opponent)$/i.test(c)) { const pa = GAME.meta.patk; const o = pa ? pa.t.split('-')[0] : null; return o ? us.length > unitsOf(o).length : null; }
  if ((m = c.match(/^([A-Z][\w' -]+?)(?: \(as an? [^)]*\))?$/)) && BY && Object.values(BY).some(d => (d.n || '').toLowerCase() === m[1].toLowerCase())) { const nm = m[1].toLowerCase(); return allCards().some(o => ctrlOf(o) === sid && ['ground', 'space', 'leader', 'up'].includes(o.x.z) && (BY[o.x.c]?.n || '').toLowerCase() === nm); }
  if ((m = c.match(/^(?:an?|another) ([A-Za-z ]+?) unit$/i))) return pool.some(u => hasTraitW(def(u.x), m[1]));
  return null;
}
const nums = t => [...String(t).matchAll(/[+\-–]?\d+/g)].map(x => x[0]);
function swapNums(a, b) { const na = nums(a), nb = nums(b); if (!na.length || na.length !== nb.length) return null; let i = 0; return a.replace(/[+\-–]?\d+/g, () => nb[i++]); }
// rewrite an effect for the current board: pick the "instead" version, or drop an unmet "If you control …," clause
let CREF = null; let PAY_LAST = null;
function applyConditions(body, sid, src) { if (/^\s*Choose (?:one|two|three|any number)[^:\n]*:\s*\n\s*•/i.test(String(body || ''))) return { body: String(body), note: '' }; body = String(body || '').replace(/^\s*:\s*/, '').replace(/\b((?:[A-Z][\w']+, )+(?:or )?[A-Z][\w']+) base\b/g, (w, l) => l.replace(/,\s*(?:or\s+)?/g, '/') + ' base'); if (src !== undefined) { const p = pendingTrigs().find(t => t.src === src && t.cref); CREF = p ? p.cref : CREF; }
  let b = String(body || '').replace(/\u2011/g, '-'), note = '';
  const m = b.match(/^(.*?)\s*If you control ((?:[^,(]|\([^)]*\))+?), (.+?) instead\.?(\s.*)?$/s);
  if (m && !/^(?:fewer|more) [\w ]+ than /i.test(m[2])) { const ok = evalControl(sid, m[2], src); const cond = m[2].replace(/\{(\w+)\}/g, (q, a) => ' ' + ASPI[a] + ' ').replace(/\s+/g, ' ').trim().replace(/\ba (?=[AEIOU])/g, 'an ');
    if (ok === null) return { body: b, note: `Check by hand: “If you control ${cond}”` };
    if (ok) { const alt = m[3].trim(); const strong = readFx(alt.replace(/^you may /i, '')) && /unit|base|Experience|damage|card/i.test(alt) ? alt : swapNums(m[1], alt) || alt; b = strong + '.' + (m[4] || ''); note = `You control ${cond}: the stronger effect applies.`; }
    else { b = m[1] + (m[4] || ''); note = `You don’t control ${cond}: the basic effect applies.`; }
    return { body: b.trim(), note };
  }
  const n = b.match(/^(.*?)If you control ((?:[^,(]|\([^)]*\))+?), (.+)$/s);
  if (n && !/instead/.test(n[3]) && !/^(?:fewer|more) [\w ]+ than /i.test(n[2])) { const ok = evalControl(sid, n[2], src); const cond = n[2].replace(/\{(\w+)\}/g, (q, a) => ' ' + ASPI[a] + ' ').replace(/\s+/g, ' ').trim().replace(/\ba (?=[AEIOU])/g, 'an ');
    if (ok === null) return { body: b, note: `Check by hand: “If you control ${cond}”` };
    if (ok) return { body: (n[1] + n[3]).trim(), note: `You control ${cond}: condition met.` };
    const before = n[1].trim(); return { body: before, note: `You don’t control ${cond}: that part has no effect.`, none: !before }; }
  { const q = b.match(/^\s*If ((?:[^,(]|\([^)]*\))+?), (.+)$/s); if (q && /^it(?:'s|’s| costs| is| has)\b/i.test(q[1]) && !(CREF && inst(CREF))) { const lr = GAME.meta.tw?.ids?.slice(-1)[0] || GAME.meta.rev || (GAME.meta.lastmill || [])[0]; if (lr && inst(lr)) CREF = lr; } if (q && !/^you control\b(?! (?:fewer|more) [\w ]+ than )/i.test(q[1]) && !/^you do$/i.test(q[1])) { const ok = evalCond(sid, q[1], src); if (ok === true) { let nb = q[2].trim(); if (/entered play this phase/i.test(q[1])) nb = nb.replace(/\b(?:1|one) of them\b/i, 'a friendly unit that entered play this phase'); nb = nb.charAt(0).toUpperCase() + nb.slice(1); return { body: nb, note: `Condition met: ${q[1]}` }; } if (ok === false) { const i = q[2].search(/\.\s+(?=[A-Z])/); let after = i >= 0 ? q[2].slice(i + 1).trim() : ''; while (/^(?:If (?:you|they) do\b|Then\b|For this attack\b|It (?:costs|enters play|gains)\b|If [^.]*\binstead\b|[^.]*\b(?:from it|those cards|of them|that player|captures (?:it|them)|that unit['’]s owner takes control)\b)/i.test(after)) { const j = after.search(/\.\s+(?=[A-Z])/); after = j >= 0 ? after.slice(j + 1).trim() : ''; } return { body: after, note: `Condition not met: ${q[1]}`, none: !after }; } } }
  return { body: b, note };
}
// mandatory effects with nothing to choose are applied at once
const AUTO_KINDS = [...OK1, ...ZK.filter(k => !ZT.includes(k)), 'tokasg', 'divdmg', 'kelna', 'latts', 'qgjset', 'paydisc', 'unity', 'pgain', 'slym', 'kalani', 'grpbuff', 'heroes', 'grpready', 'lumi', 'traitname', 'noev', 'timely', 'nop', 'oppadv', 'nextrdy', 'plotdisc', 'prevn', 'premon', 'enoch', 'dplater', 'dpnow', 'ownplay', 'resref', 'retself', 'spark', 'dtpret', 'capdisc', 'tz2', 'kyloup', 'readygrp', 'readyres1', 'sanhill', 'yul', 'maulsaber', 'namecard', 'handlook', 'beguile', 'revint', 'keeper', 'daka', 'boga', 'unfett', 'huntres', 'trench4', 'thrawnrev', 'hanres', 'hanrev', 'tearres', 'rwalk', 'stockpile', 'cause', 'c3po', 'foresee', 'verm', 'slicer', 'therm', 'elia', 'oppch', 'perpldmg', 'eachdisc', 'ihnc', 'impro', 'oppchoose', 'takeself', 'shufdisc', 'nobheal', 'nextkw', 'peekhand', 'handtuck', 'restock', 'eachch', 'tokmixs', 'healall', 'rnddmg', 'mostexp', 'anyn', 'dtuck', 'bounceall', 'scry', 'scrydisc', 'peek', 'revdraw', 'revtop', 'oppact', 'defresnow', 'credit', 'indirect', 'trench', 'restop1', 'breplay', 'bsteal', 'xact', 'oppmay', 'discwin', 'dplay', 'resready', 'defres1', 'forceon', 'resret', 'dmgdef', 'exhdef', 'defups', 'atkmod', 'kwself', 'xpshself', 'eachpl', 'recur', 'resself', 'search', 'discard', 'oppdisc', 'lookdisc', 'mill', 'discwin', 'readyself', 'expself', 'shieldself', 'healself', 'draw', 'token', 'readyres', 'heal', 'dmgself'];
// ---- the queue ----
function pendingTrigs() { return Object.entries(GAME?.meta?.trig || {}).filter(([, t]) => t).sort((a, b) => (a[1].late ? 1 : 0) - (b[1].late ? 1 : 0) || a[1].k - b[1].k).map(([id, t]) => ({ id, ...t })); }
function leaderUnits(sid) { return allCards().filter(o => ctrlOf(o) === sid && isLdrU(o.iid, o.x) && (['ground', 'space'].includes(o.x.z) || o.x.z === 'up')).length; }
function offerAgain(a, sid) { if (a.again || a.fx || !['On Attack', 'When Defeated'].includes(a.lab)) return; const re = new RegExp(`^When you use an? [“"]${a.lab}[”"] ability: (.*)`, 'im'); for (const o of allCards()) { if (ctrlOf(o) !== sid || !(o.x.z === 'leader' || inPlayU(o.iid))) continue; const m = String(def(o.x).tx || '').match(re); if (!m) continue; const ld = o.x.z === 'leader', pay = +(m[1].match(/pay ?\{cost_(\d+)\}/) || [])[1] || 0; if (ld ? o.x.ex || readyPay(sid).length < pay : o.x.agr === GAME.meta.round) continue; const nm = def(o.x).n; later(() => { const x = inst(o.iid); if (!x || (x.z === 'leader' ? x.ex : x.agr === GAME.meta.round)) return; fire([{ src: o.iid, n: nm, lab: 'Use it again?', body: `You may ${ld ? (pay ? `pay ${pay} and ` : '') + 'exhaust this leader to ' : ''}use ${a.n}’s “${a.lab}” ability again.`, fx: { k: 'ask2', type: 'again', A: sid, ldr: o.iid, pay, ab: { src: a.src, n: a.n, lab: a.lab, body: a.body, ...(a.cref ? { cref: a.cref } : {}) }, yl: 'Use it again', nl: 'No' } }], sid); }); } }
function fire(list, sid) {
  for (const a of list) try { offerAgain(a, sid); } catch { }
  list = list.flatMap(a => { if (a.fx) return [a]; const m = String(a.body || '').match(/^(If (?!you do)[^.]+\.)\s+(If (?!you do|it|that|they)[^.]+\.)$/i); if (!m || /instead/i.test(m[0])) return [a]; return [{ ...a, body: m[1] }, { ...a, body: m[2] }]; });
  list = list.flatMap(a => { if (a.fx || !/^For each card discarded this way, choose a different option:/i.test(a.body || '')) return [a]; const mt = String((a.src && inst(a.src) && def(inst(a.src)).tx) || '').match(/choose a different option:\s*\n((?:[^\n]+\n?){1,6})/i); const opts = mt ? mt[1].split('\n').map(l => l.replace(/^\s*•\s*/, '').trim()).filter(l => l && !/^(?:When|On Attack|Action|Ambush|Raid|Sentinel)\b/.test(l)) : []; const n = Math.min(opts.length, GAME.meta.tw?.n || 0); if (!opts.length) return [a]; if (!n) { announce(`${a.n}: no cards discarded, so no options`); return []; } return [{ ...a, lab: `choose ${n}`, body: `Choose ${n} different option${n > 1 ? 's' : ''}:`, fx: { k: 'choose', opts, n, rep: false, txt: `Choose ${n}` } }]; });
  list = list.flatMap(a => { const m = !a.fx && !/^For each friendly leader unit,/i.test(a.body || '') && String(a.body || '').match(/^For (each|every) ([^,]+?), ([\s\S]+)$/i); if (!m || (/player|opponent|different name/i.test(m[2]) && !/^player with \d+ or more damage on their base$/i.test(m[2])) || (/this way/i.test(m[2]) && !GAME.meta.tw)) return [a];
    const q = (/^every/i.test(m[1]) ? 'every ' : '') + m[2]; const n = /this way/i.test(m[2]) ? twCount(m[2]) : countOf(q, sid, a.src, a.cref || null); if (n === null) return [a]; if (!n) { announce(`${a.n}: no ${m[2]}, so nothing happens`); return []; }
    let b = m[3].trim(); b = b.charAt(0).toUpperCase() + b.slice(1); const tl = /this way/i.test(m[2]) ? twList(m[2], sid) : null; return Array.from({ length: Math.min(n, 12) }, (_, i) => ({ ...a, lab: `${a.lab} (${i + 1} of ${n})`, body: b, ...(tl && tl[i] ? { cref: tl[i] } : {}) })); });
  list = list.flatMap(a => { const m = !a.fx && String(a.body || '').match(/^For each friendly leader unit, (.+)$/is); if (!m) return [a]; const n = leaderUnits(sid); if (!n) { announce(`${a.n}: you control no leader units, so nothing happens`); return []; } let b = m[1].trim(); b = b.charAt(0).toUpperCase() + b.slice(1); return Array.from({ length: n }, (_, i) => ({ ...a, lab: `${a.lab} (${i + 1} of ${n})`, body: b })); });
  for (const a of list) {
    const tr = { s: sid, src: a.src, n: a.n, lab: a.lab, body: a.body, k: nk(), ...(a.cref ? { cref: a.cref } : {}), ...(a.fx ? { fx: a.fx } : {}), ...(a.note ? { note: a.note } : {}), ...(a.done ? { done: a.done, late: 1 } : {}) };
    const pa = GAME.meta.patk; if (/^The defending player/i.test(a.body) && pa && pa.a === a.src) { const tx = inst(pa.t); const dsid = tx ? (tx.z === 'base' ? pa.t.split('-')[0] : ctrlOf({ sid: pa.t.split('-')[0], x: tx })) : null; if (dsid && dsid !== sid) { tr.srcCtl = sid; tr.s = sid = dsid; } }
    { const mm = !tr.fx && String(tr.body || '').match(/^(Create (?:an?|one|two|three|\d+) [^.]+? tokens?\.)\s*(?:Then,?\s*)?(you may [\s\S]+)$/i); const e0 = mm && readFx(mm[1]);
      if (e0 && /token/i.test(e0.k)) { applyFx2(tr.s, e0, null, tr.n, tr.src); announce(`${tr.n} (${tr.lab}): ${fxLabel(e0)}`, inst(tr.src) ? [tr.src] : []); fire([{ src: a.src, n: a.n, lab: a.lab, body: mm[2].charAt(0).toUpperCase() + mm[2].slice(1) }], tr.s); continue; } }
    if (isBot(tr.s) && aiLevel()) { withSeat(tr.s, () => aiResolveTrig(tr)); continue; }
    if (tr.fx?.k === 'dmgbase' && tr.fx.who === 'seat' && !/\bmay\b/i.test(tr.body)) { applyFx2(tr.s, tr.fx, null, tr.n, tr.src); announce(`${tr.n} (${tr.lab}): ${tr.fx.n} damage to ${seatName(tr.fx.seat)}’s base`, [baseOf(tr.fx.seat)]); continue; }
    if (tr.cref) CREF = tr.cref; const cd0 = tr.fx ? null : applyConditions(tr.body, tr.s, tr.src); if (cd0 && /^If /i.test(tr.body) && cd0.none) { announce(`${tr.n} (${tr.lab}): ${cd0.note}`); continue; }
    if (!tr.fx && !/^You may/i.test(tr.body) && !(/^If /i.test(tr.body) && /^If /i.test(cd0.body) && !/^If you own this unit, play it/i.test(tr.body)) && (!/\bmay\b/i.test(cd0.body.split('.')[0]) || /^(?:In player order, )?each opponent may/i.test(cd0.body))) { const e = trigFx(tr);
      if (e?.k === 'none') { announce(`${tr.n} (${tr.lab}): ${e.note}`); continue; }
      const whole = e && (AUTO_KINDS.includes(e.k) || (e.k === 'adv' && (e.self || e.each)) || (e.refAt && e.ref) || (e.each && ['exhaust', 'dmg', 'defeat', 'weak', 'buff', 'shield', 'exp', 'healunit'].includes(e.k))) && e.txt && applyConditions(tr.body, tr.s, tr.src).body.replace(/\(.*?\)/g, '').replace(/\s*Use this ability only once each round\.?/i, '').replace(/[.\s]+$/, '').trim().toLowerCase() === e.txt.replace(/[.\s]+$/, '').trim().toLowerCase();
      if (whole) { applyFx2(tr.s, e, null, tr.n, tr.src); announce(`${tr.n} (${tr.lab}): ${fxLabel(e)}${e.cnote ? ' — ' + e.cnote : ''}`, inst(tr.src) ? [tr.src] : []); continue; }
      const plain = e && e.txt && ['exp', 'shield', 'healunit', 'buff', 'ready'].includes(e.k) && !e.each && applyConditions(tr.body, tr.s, tr.src).body.replace(/\(.*?\)/g, '').replace(/\s*Use this ability only once each round\.?/i, '').replace(/[.\s]+$/, '').trim().toLowerCase() === e.txt.replace(/[.\s]+$/, '').trim().toLowerCase();
      if (plain) { const tg = fxTargets(e, tr.s, tr.src); if (tg.length === 1) { applyFx2(tr.s, e, tg[0], tr.n, tr.src); announce(`${tr.n} (${tr.lab}): ${fxLabel(e)} → ${cname(tg[0])} (the only choice)`, [tg[0]]); LASTAUTO = { t: tg[0], s: tr.s }; continue; } if (!tg.length) { announce(`${tr.n} (${tr.lab}): no valid target, so nothing happens`); continue; } } }
    const id = 'tr' + rid(5); mp({ trig: { [id]: tr } }); log(`⚡ ${a.n} — ${a.lab}: waiting for ${seatName(sid)}`); settleSoon();
  }
}
function fireFor(iid, timing, sid) { const x = inst(iid); if (!x) return; const who = sid || ctrlOf({ sid: iid.split('-')[0], x }); const ab = timedAbilities(iid, timing); fire(ab, who);
  if (timing === 'When Played' && ab.length) { const q = GAME.meta.qgj?.[who]; if (q && q.k === phaseKey()) { mp({ qgj: { [who]: null } }); later(() => fire([{ src: q.src, n: q.sn, lab: 'Use it again?', body: `You may use ${cname(iid)}’s “When Played” ability again.`, fx: { k: 'ask2', type: 'qgj', A: who, card: iid, yl: 'Use it again', nl: 'No' } }], who)); } } }
function clearTrig(id) { mp({ trig: { [id]: null } }); later(() => { if (!pendingTrigs().length) continueAttack(); else settleSoon(); }); }
// ---------- settle the front of the queue ----------
// A human player is only asked when there is something to decide. An effect that can't do anything (no legal target, a cost
// that can't be paid, an empty hand) is announced and skipped, and a mandatory effect with nothing to choose, or with a
// single legal target, resolves by itself. Bots resolve theirs in fire().
const ASK_UI = ['decide2', 'arena', 'choose', 'ifeach', 'players', 'topplay2', 'pickbase', 'pickseat', 'pickopp', 'payorret', 'namepick', 'asknum', 'ask2', 'omayask', 'indasg', 'divasg', 'aspbuff', 'topbot2', 'lukeno', 'hammer', 'choicedmg2', 'moveup'];
let SETTLE = 0, LASTAUTO = null;
function settleSoon() { if (SETTLE) return; SETTLE = 1; setTimeout(() => { SETTLE = 0; if (GAME) { try { settleTrigs(); } catch (x) { console.error(x); } } }, 80); }
const OWN_ASK = ['topplay', 'playres', 'dplay'];   // these open their own prompt for the optional part
const isMay = (tr, e) => (e && !AUTO_KINDS.includes(e.k) && !OWN_ASK.includes(e.k) && /\byou may\b/i.test(e.txt || '')) || /^\s*(?:you )?may\b|\byou may\b/i.test(String(tr.fx && /^then$/i.test(tr.lab) ? tr.body : applyConditions(tr.body, tr.s, tr.src).body).split(/\.\s/)[0]);
const pickNeeded = (e, s) => needsTarget(e) || (e.k === 'dmgbase' && (e.who === 'a' || (e.who === 'an enemy' && opps(s).length > 1)));
// why the ability can't do anything now, or null
function cantDo(tr, e) {
  const A = e.srcCtl || tr.s;
  if (e.k === 'useforce' && !e.dont && !GAME.seats[A]?.force) return `${seatName(A)} doesn’t have the Force`;
  if (e.k === 'paycost' && readyPay(A).length < e.n) return `${seatName(A)} can’t pay ${e.n}`;
  if (e.k === 'exhself' && (!inst(tr.src) || inst(tr.src).ex)) return `${inst(tr.src) ? cname(tr.src) : tr.n} is already exhausted`;
  if (e.k === 'discard' && !e.who && !/discard your hand/i.test(tr.body || '') && !zoneList(A, 'hand').filter(i => i !== tr.src).length) return `${seatName(A)} has no cards in hand`;
  if (['topplay', 'c3po', 'mill', 'peek', 'scry', 'scrydisc', 'revtop', 'restop1'].includes(e.k) && !e.who && !(GAME.seats[A]?.deck || []).length) return `${seatName(A)}’s deck is empty`;
  if (['heal', 'healunit'].includes(e.k) && !/\b(?:it|this way|that much|healed)\b/i.test(e.rest || '') && !e.orBase0) { const l = fxTargets(e, tr.s, tr.src); if (l.length && l.every(i => !(inst(i)?.d > 0))) return 'nothing is damaged'; }
  if (e.k === 'credpay' && !(GAME.seats[A]?.credits >= e.n)) return `${seatName(A)} has no Credit token`;
  if (e.k === 'divasg' && !(e.ts || []).some(i => inst(i))) return 'no valid target';
  if (e.k === 'moveup' && !moveSources(e, tr.s, tr.src).length) return 'no upgrade can move';
  if (e.k !== 'dmgbase' && pickNeeded(e, tr.s) && !fxTargets(e, tr.s, tr.src).length) return 'no valid target';
  return null;
}
// the sentences after an ability that couldn't happen: "If you don't …" and independent ones still resolve
function afterCant(tr, e, skipped) {
  let r = String(e.rest || '').replace(/\([^)]*\)/g, ' ').replace(/^[\s.,;]+/, ''); if (!/[a-z]{3}/i.test(r)) return;
  // declined: the rest of the same sentence goes with it
  if (skipped) { if (/card fix: ghost2/i.test(r)) return; if (/^[a-z]/.test(r)) { const j = r.search(/\.\s+(?=[A-Z])/); if (j < 0) return; r = r.slice(j + 1).trim(); } }
  let no = r.match(/^If (?:you|they) (?:don['’]t|do not|can['’]t),\s*/i);
  if (!no && /\bIf (?:you|they) do\b/i.test(tr.body)) { const k = r.search(/\bIf (?:you|they) (?:don['’]t|do not|can['’]t),/i); if (k < 0) return; r = r.slice(k); no = r.match(/^[^,]+,\s*/); }
  if (no) r = r.slice(no[0].length);
  else { while (/^(?:(?:and|then)\b[, ]*)?(?:If (?:you|they) do\b|If (?:it|that|he|she|the)\b)/i.test(r) || (/^(?:and|then) /.test(r) && !/^and \d+ (?:indirect )?damage to\b/i.test(r)) || /\b(?:it|its|that unit|that card|that player|them|those|this way|the chosen|instead)\b/i.test(r.split(/\.\s/)[0])) { const j = r.search(/\.\s+(?=[A-Z])/); if (j < 0) return; r = r.slice(j + 1).trim(); const n2 = r.match(/^If (?:you|they) (?:don['’]t|do not|can['’]t),\s*/i); if (n2) { r = r.slice(n2[0].length); break; } } }
  r = r.replace(/^Then,?\s*/i, '').replace(/^and (?=\d+ (?:indirect )?damage to)/i, 'Deal '); if (!/[a-z]{3}/i.test(r) || /^Use this ability/i.test(r)) return;
  fire([{ src: tr.src, n: tr.n, lab: 'then', body: r.charAt(0).toUpperCase() + r.slice(1) }], tr.s);
}
function settleTrigs() {
  const M = GAME?.meta; if (!M || M.status !== 'playing' || M.cpick || UI.mode) return; const tr = pendingTrigs()[0]; if (!tr || !canResolve(tr) || isBot(tr.s)) return;
  const say = why => { announce(`${tr.n} (${tr.lab}): ${why}`, inst(tr.src) ? [tr.src] : []); };
  if (tr.lab === 'Ambush') { const ok = inst(tr.src) && targets(tr.src).some(t => inst(t)?.z !== 'base' || pvAmbBase(pvCtl(tr.src))); if (!ok) { say('there is no enemy unit it can attack'); clearTrig(tr.id); } return; }
  const e = trigFx(tr); if (!e) return; if (e.k === 'none') { say(e.note); clearTrig(tr.id); return; }
  const why = cantDo(tr, e); if (why) { clearTrig(tr.id); say(why + (isMay(tr, e) ? '' : ', so it does nothing')); afterCant(tr, e); return; }
  if (isMay(tr, e) || e.may || e.upto || e.upTo || ASK_UI.includes(e.k) || (!tr.fx && /^If /i.test(applyConditions(tr.body, tr.s, tr.src).body) && !/^If you do/i.test(tr.body))) return;
  if (pickNeeded(e, tr.s)) { if (e.k === 'capture' || e.each) return; const tg = fxTargets(e, tr.s, tr.src); if (tg.length !== 1) return; clearTrig(tr.id); say(`${fxLabel(e)} → ${cname(tg[0])} (the only choice)`); LASTAUTO = { t: tg[0], s: tr.s }; applyFx2(tr.s, e, tg[0], tr.n, tr.src); return; }
  clearTrig(tr.id); say(fxLabel(e)); applyFx2(tr.s, e, e.ref ? (tr.cref && inst(tr.cref) ? tr.cref : e.refT || null) : null, tr.n, tr.src);
}
// watchers: other cards in play that react ("When a friendly unit is defeated:", "When you play an event:", "When the regroup phase starts:" …)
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
let EV_PARSE = false;
function evQual(q, iid, s, o, info) { if (EV_PARSE) return true;
  const x = inst(iid) || info?.x; if (!x) return false; const d = info?.d || def(x); const c = info?.ctl || zCtl(iid) || iid.split('-')[0];
  if ((q.art === 'another' || q.art === 'each other') && o && iid === o.iid) return false;
  const isU = d.t === 'Unit' || (d.t === 'Leader' && x.side === 'U') || !!x.tok || ['ground', 'space'].includes(x.z);
  if (q.noun === 'unit' && !isU) return false; if (q.noun === 'event' && d.t !== 'Event') return false; if (q.noun === 'upgrade' && d.t !== 'Upgrade' && !(x.z === 'up')) return false; if (q.noun === 'leader' && BY[x.c]?.t !== 'Leader') return false;
  let ws = q.words; for (const t of evTraits2()) if (ws.includes(t)) ws = ws.split(t).join(t.replace(/ /g, '~'));
  for (const w of ws.split(/\s+/).filter(Boolean)) { const neg = w.startsWith('non-'), b = (neg ? w.slice(4) : w).replace(/~/g, ' '); let ok;
    if (b === 'friendly') ok = c === s; else if (b === 'enemy') ok = c !== s; else if (b === 'ground' || b === 'space') ok = x.z === b; else if (b === 'unique') ok = !!d.u && !x.tok; else if (b === 'token') ok = !!x.tok;
    else if (b === 'leader') ok = isLdrU(iid, x); else if (b === 'unit') ok = isU; else if (b === 'upgraded') ok = pvUpN({ iid, x }) > 0; else if (b === 'damaged') ok = !!x.d; else if (b === 'exhausted') ok = !!x.ex;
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
function watch(test, sid, ctx) {
  for (const s of live()) {
    if (sid && s !== sid) continue;
    const onB = o => o.x.z === 'up' && inst(o.x.at)?.z === 'base';
    const mine = allCards().filter(o => ctrlOf(o) === s && ['ground', 'space', 'leader', 'base', 'up'].includes(o.x.z) && !(o.x.z === 'up' && !o.x.pil && !onB(o)) && !(ctx && o.iid === ctx.iid));
    for (const o of mine) { const d = def(o.x); const r = GAME.meta.round || 0;
      const list = abilitiesOf(d.tx).filter(a => (!a.gained || onB(o)) && a.labs.some(l => test(l.toLowerCase(), s))).filter(a => !(/only once each round/i.test(a.body) && o.x.once === r)).map(a => {
        const it = { src: o.iid, n: d.n, lab: a.labs.find(l => test(l.toLowerCase(), s)) || a.labs.join('/'), body: a.body };
        if (ctx?.cref) it.cref = ctx.cref; if (ctx?.amt != null) it.body = subAmt(it.body, ctx.amt);
        { const lm = it.body.match(/^\s*If that opponent paid less than the card['’]s cost to play it,\s*/i); if (lm) it.body = ctx && ctx.paid != null && ctx.paid < (ctx.cost || 0) ? it.body.slice(lm[0].length).replace(/^./, c => c.toUpperCase()) : ''; }
        if (ctx) { it.note = `Triggered by: ${ctx.n} (${seatName(ctx.who)})`; const m = a.body.match(/Deal (\d+) damage to (?:its controller|that player)['’]s base/i); if (m) it.fx = { k: 'dmgbase', n: +m[1], who: 'seat', seat: ctx.who, txt: m[0] }; }
        return it; });
      for (let q = list.length - 1; q >= 0; q--) if (!list[q].body) list.splice(q, 1);
      if (list.some(a => /only once each round/i.test(a.body))) setCard(o.iid, { once: r });
      if (list.length) fire(list, s); }
  }
}
function aiResolveTrig(tr) {
  const sid = tr.s; const e = trigFx(tr); if (e?.k === 'none') { log(`↳ ${tr.n} (${tr.lab}): ${e.note}`); return; }
  const cdb = tr.fx ? tr.body : applyConditions(tr.body, sid, tr.src).body;
  if (!e || !tr.fx && /^If /i.test(cdb) && !/^If you do/i.test(cdb) && !['ifeach', 'dock'].includes(e.k)) { log(`↳ ${tr.n} (${tr.lab}): ${tr.body.slice(0, 140)} — not automated, skipped`); return; }
  if (e.k === 'playres') { applyFx2(sid, e, null, tr.n, tr.src); if (GAME.meta.fromres) aiFromWindow(sid); return; }
  if (e.k === 'arena') { const b = aiArena(sid, e, tr.src); if (!b || (b.v <= 0 && /^you may/i.test(e.then))) { log(`↳ ${tr.n}: no good arena, skipped`); return; } return applyArena(sid, e, b.z, tr.n, tr.src); }
  if (e.k === 'arenapow') { const u = fxTargets(e, sid, tr.src).sort((a, b) => stats(b).p - stats(a).p)[0]; if (!u) { log(`↳ ${tr.n}: no friendly unit to deal the damage`); return; } return applyFx2(sid, e, u, tr.n, tr.src); }
  if (e.k === 'decide2') { const d = aiDecide(e); return applyDecision(e, d.i, d.t); }
  if (e.k === 'omayask' || e.k === 'hammer' || e.k === 'payorret' || e.k === 'indirect' || e.k === 'ask2' || e.k === 'asknum' || e.k === 'namepick') return applyFx2(sid, e, null, tr.n, tr.src);
  if (e.k === 'aspbuff') { const cnt = a => allCards().filter(o => ['ground', 'space'].includes(o.x.z) && (e.side === 'enemy' ? ctrlOf(o) !== sid : ctrlOf(o) === sid) && (def(o.x).as || []).includes(a)).reduce((v, o) => v + unitVal(o.iid), 0); const best = Object.values(ASPI).sort((x, y) => cnt(y) - cnt(x))[0]; return applyFx2(sid, e, best, tr.n, tr.src); }
  if (e.k === 'topbot2') return applyFx2(sid, e, ctrlOf({ sid: e.u.split('-')[0], x: inst(e.u) || {} }) === sid ? 'yes' : 'no', tr.n, tr.src);
  if (e.k === 'oppact') return applyFx2(sid, e, null, tr.n, tr.src);
  if (e.k === 'indasg') return applyFx2(sid, { ...e, al: aiIndirect(e, sid) }, null, tr.n, tr.src); if (e.k === 'divasg') return applyFx2(sid, { ...e, al: aiDivide(e, sid, tr.src) }, null, tr.n, tr.src);
  if (e.k === 'rdyex') { const us = fxTargets(e, sid, tr.src); const mine = u => ctrlOf({ sid: u.split('-')[0], x: inst(u) }) === sid; const u = us.filter(u => mine(u) && inst(u).ex).sort((x, y) => unitVal(y) - unitVal(x))[0] || us.filter(u => !mine(u) && !inst(u).ex).sort((x, y) => unitVal(y) - unitVal(x))[0]; if (!u) { log(`↳ ${tr.n}: nothing worth readying or exhausting`); return; } return applyFx2(sid, e, u, tr.n, tr.src); }
  if (['divpick', 'maxfp', 'maxfp3', 'lsa'].includes(e.k) || (e.k === 'pick2' && e.act === 'udmg' && e.step === 1)) { const ts = fxTargets(e, sid, tr.src).filter(u => ctrlOf({ sid: u.split('-')[0], x: inst(u) }) === sid); const sc = u => e.k === 'lsa' ? -unitVal(u) + stats(u).p : e.k === 'pick2' ? udmgN(u, e.stat) : stats(u).p; const u = ts.sort((x, y) => sc(y) - sc(x))[0]; if (!u || (e.k !== 'lsa' && sc(u) <= 0)) { log(`↳ ${tr.n} (${tr.lab}): no friendly unit worth using`); return; } return applyFx2(sid, e, u, tr.n, tr.src); } if (e.k === 'lukeno') return applyFx2(sid, e, 'yes', tr.n, tr.src);
  if (e.k === 'pickopp') { return sendDecision(e.actor, e.e, tr.src, tr.n, rivalOf(e.actor)); }
  if (e.k === 'choose') return aiChoose(tr, e);
  if (e.k === 'ifeach') return runIfEach(tr, e);
  if (e.k === 'players') return applyPlayers(sid, e, e.n !== 'any' && live().length <= e.n ? live() : aiPlayers(sid, e), tr.n, tr.src);
  if (e.k === 'pickbase') return applyPickBase(sid, e, aiBase(sid, e), tr.n, tr.src);
  if (e.k === 'pickseat' && e.e?.k === 'oppdo') return applyOppDo(e.actor, e.e, oppHelpPick(e.actor), tr.n, tr.src);
  if (e.k === 'topplay2') return aiTopPlay(sid, e, tr.n, tr.src);
  if (e.k === 'upg' || e.k === 'upgall') { const hc = u => { const h = inst(inst(u)?.at); return h ? (h.z === 'base' ? inst(u).at.split('-')[0] : ctrlOf({ sid: inst(u).at.split('-')[0], x: h })) : null; }; const ts = fxTargets(e, sid, tr.src).filter(t => e.k === 'upg' ? hc(t) !== sid : ctrlOf({ sid: t.split('-')[0], x: inst(t) }) !== sid).sort((a, b) => (e.k === 'upg' ? (def(inst(b)).c || 0) - (def(inst(a)).c || 0) : unitVal(b) - unitVal(a))); if (!ts.length) { log(`↳ ${tr.n} (${tr.lab}): no enemy upgrade to ${e.how}`); return; } return applyFx2(sid, e, ts[0], tr.n, tr.src); }
  if (e.k === 'kwxp') { const ts = fxTargets(e, sid, tr.src).filter(t => ctrlOf({ sid: t.split('-')[0], x: inst(t) }) === sid && (inst(t).sh || stats(t).rem + 1 > e.n)).sort((a, b) => unitVal(b) - unitVal(a)); if (!ts.length) { log(`↳ ${tr.n} (${tr.lab}): no friendly unit with more keywords than Experience`); return; } return applyFx2(sid, e, ts[0], tr.n, tr.src); }
  if (e.k === 'pickseat' && e.e?.k === 'verm') { const ee = e.e; return applyFx2(e.actor, e.e.stage === 'deck' ? { ...ee, deck: e.actor } : { ...ee, pl: e.actor }, null, tr.n, tr.src); }
  if (e.k === 'pickseat') return applyPickFx(e.actor, { ...e.e, seat: rivalOf(e.actor) }, tr.n, tr.src);
  if (['search', 'disclose', 'discard', 'oppdisc', 'lookdisc', 'mill'].includes(e.k)) return applyFx2(sid, e, null, tr.n, tr.src);
  if (e.k === 'decide') return applyFx2(sid, e, null, tr.n, tr.src);
  if (e.k === 'choicedmg2') { const st = stats(e.t); return applyFx2(sid, e, st.rem > e.n && unitVal(e.t) > 3 ? 'yes' : 'no', tr.n, tr.src); }
  if (e.nfn === 'drawn' && !e.n) { log(`↳ ${tr.n}: no cards drawn this phase, so no damage`); return; }
  if (e.nfn === 'lastd' && !e.n) { log(`↳ ${tr.n}: the costs are the same, so no damage`); return; }
  if (e.k === 'attackwith') { const us = attackWithTargets(e, sid, tr.src); let best = null; for (const u of us) for (const x of targets(u)) { const sim = simAttack(u, x); const v = sim.v + e.bonus.p * 0.5; if (!best || v > best.v) best = { u, v }; } if (!best || best.v <= 0) { log(`↳ ${tr.n}: no good attack`); return; } return applyFx2(sid, e, best.u, tr.n, tr.src); }
  if (e.k === 'capture') { if (e.check) { log(`↳ ${tr.n} (${tr.lab}): capture condition not automated, skipped`); return; } const pl = aiCapture(sid, e, tr.src); if (!pl) { log(`↳ ${tr.n} (${tr.lab}): nothing to capture`); return; } e.captorIid = pl.captor; return applyFx2(sid, e, pl.picked, tr.n, tr.src); }
  if (e.k === 'moveup') { const srcs = moveSources(e, sid, tr.src).filter(u => ctrlOf({ sid: u.split('-')[0], x: inst(u) }) === sid || hostCtl(u) === sid); let best = null;
    for (const u of srcs) for (const t of moveDests(e, sid, u, tr.src)) { if (ctrlOf({ sid: t.split('-')[0], x: inst(t) }) !== sid) continue; const v = unitVal(t) - (inst(u).z === 'up' && inst(u).at ? unitVal(inst(u).at) : 2) + (inst(t).ex ? 0 : 1); if (!best || v > best.v) best = { u, t, v }; }
    if (!best || best.v <= 0) { log(`↳ ${tr.n} (${tr.lab}): no upgrade worth moving`); return; } moveUpgrade(best.u, best.t, e.takeCtl ? { takeCtl: sid } : {}); return; }
  if (e.k === 'rescue') { e.srcCtl = tr.srcCtl; const ts = rescueTargets(e, sid, tr.src).filter(t => t.split('-')[0] === sid); const best = ts.sort((a, b) => cardVal(def(inst(b))) - cardVal(def(inst(a))))[0]; if (!best || (e.drawAfter && cardVal(def(inst(best))) < 4)) { log(`↳ ${tr.n} (${tr.lab}): ${seatName(sid)} declines to rescue`); return; } return applyFx2(sid, e, best, tr.n, tr.src); }
  if (e.ref && tr.cref && inst(tr.cref) && !e.harm) return applyFx2(sid, e, tr.cref, tr.n, tr.src);
  if (needsTarget(e) || (e.k === 'dmgbase' && e.who === 'a')) {
    const ts = fxTargets(e, sid, tr.src); if (!ts.length) return;
    const harmful = e.harm || e.k === 'dmgbase';
    const score = t => { const x = inst(t); if (x.z === 'base') { const o = t.split('-')[0]; return o === sid ? -99 : baseW(o, sid) + lethalBonus(o, sid, e.n); } const mine = ctrlOf({ sid: t.split('-')[0], x }) === sid; const v = unitVal(t) + (e.k === 'dmg' && e.n >= stats(t).rem ? 3 : 0); let f = 1; if (/^exhaust/.test(e.k) && x.ex) f = 0.05; if (/^ready/.test(e.k) && !x.ex) f = 0.05; if (e.k === 'healunit') f = x.d ? 0.3 + Math.min(1, x.d / (e.n || 1)) : 0.02; return (harmful ? (mine ? -v : v) : (mine ? v : -v)) * f; };
    if (harmful && /^friendly/i.test(e.w || '') && /^\W*(?:If you do|For each [^.]*this way)/i.test(e.rest || '') && allCards().some(o => inPlayU(o.iid) && zCtl(o.iid) !== sid)) { const c = [...ts].sort((a, b) => unitVal(a) - unitVal(b))[0]; return applyFx2(sid, e, c, tr.n, tr.src); }
    const best = ts.sort((a, b) => score(b) - score(a))[0]; const must = !/\bmay\b|\bup to\b/i.test(String(tr.body || '').split(/\.\s/)[0]) && !/^If /i.test(String(tr.body || '')); if (score(best) <= 0 && !must) { log(`↳ ${tr.n} (${tr.lab}): no good target, skipped`); return; }
    UI.flash = { [best]: 'glow-trig', until: Date.now() + 1500 };
    return applyFx2(sid, e, best, tr.n, tr.src);
  }
  applyFx2(sid, e, null, tr.n, tr.src);
}
// ---- attacks with triggers ----
// startAttack fires On Attack (attacker) and On Defense (defender) first; damage waits until those prompts are resolved.
function startAttack(a, t, o) {
  { const why = inst(a) && inst(t) && pvAtkWhy(a, t); if (why) { log(`${why}, so there is no attack`); if (GAME.meta.nextAtk?.a === a) mp({ nextAtk: null }); clearSupport(a); return; } }
  const ax = inst(a), me = ctrlOf({ sid: a.split('-')[0], x: ax }); setCard(a, { ex: true });
  let base0 = null; try { const s0 = simAttack(a, t); base0 = { ap0: s0.ap, dp0: s0.dp }; } catch { }
  try { const d = def(ax); phAdd('at', me, { an: GAME.meta.actn || 0, iid: a, tr: d.tr || [], as: d.as || [], tok: ax.tok ? 1 : 0, t: 'Unit', bo: inst(t)?.z === 'base' ? t.split('-')[0] : null }); } catch { }
  try { const SM = GAME.meta.slym; if (SM && SM.k === phaseKey() && inst(t)?.z === 'base' && me !== SM.by && opps(SM.by).includes(me)) { const na0 = GAME.meta.nextAtk && GAME.meta.nextAtk.a === a ? GAME.meta.nextAtk : { a, mod: {} }; mp({ nextAtk: { ...na0, mod: { ...(na0.mod || {}), ap: (na0.mod?.ap || 0) - SM.n } } }); GAME.meta.nextAtk = { ...na0, mod: { ...(na0.mod || {}), ap: (na0.mod?.ap || 0) - SM.n } }; log(`${cname(a)} gets -${SM.n}/-0 while attacking a base this phase`); } } catch { }
  const na = GAME.meta.nextAtk; let extra = {}; if (na && na.a === a) { const mod = { ...(na.mod || {}) }; if (na.btr && hasTraitW(def(ax), na.btr.tr)) { mod.ap = (mod.ap || 0) + na.btr.p; log(`${cname(a)} is a ${na.btr.tr}: +${na.btr.p}/+0 for this attack`); } for (const l of na.late || []) if (atkCond(l.cond, a, t, me, na.lsrc)) { const n = l.p * atkPer(l.per, a, t, me, na.lsrc); if (n) { mod.ap = (mod.ap || 0) + n; log(`${na.an}: ${cname(a)} gets +${n}/+0 for this attack`); } if (l.dp && inst(t)?.z !== 'base') { mod.dp = (mod.dp || 0) + l.dp; log(`${na.an}: ${cname(t)} gets ${l.dp}/-0 for this attack`); } if (l.kws.length) { const v = [inst(a).akw, ...l.kws].filter(Boolean).join(', '); setCard(a, { akw: v }); inst(a).akw = v; CKW_C = new Map(); const rs = l.kws.map(k => k.match(/^Restore (\d+)/)).filter(Boolean).reduce((q, k) => q + +k[1], 0); if (rs) o = { ...o, rs: (o.rs || 0) + rs }; } if (l.dna && inst(t)?.z !== 'base') { setCard(t, { noab: { until: 'atk', a } }); } }
    if (mod.nodmg) log(`All combat damage to ${cname(a)} is prevented for this attack`); extra = { mod, follow: na.follow || null, after: na.after || '', an: na.an, asrc: na.asrc, tb: inst(t)?.z === 'base', forceEnd: !!na.forceEnd }; if (na.gta) { setCard(a, { gta: na.gta, gtn: na.an }); log(`${cname(a)} gains “${na.gta}” for this attack`); } mp({ nextAtk: null }); }
  mp({ patk: { a, t, ...o, ...(base0 || {}), ...extra } }); if (o?.t2) log(`${cname(a)} attacks ${cname(t)} and ${cname(o.t2)}`);
  fireFor(a, 'On Attack', me);
  const tx = inst(t); if (tx && tx.z !== 'base') { fireFor(t, 'On Defense'); for (const u of attachedTo(t)) { const ab = abilitiesOf(def(u.x).tx).filter(a => a.labs.some(l => /^on attached unit['’]s defense$/i.test(l))); if (ab.length) fire(ab.map(a => ({ src: u.iid, n: def(u.x).n, lab: "On attached unit's defense", body: a.body })), me); } }
  if (o?.t2 && pvUnitX(inst(o.t2))) fireFor(o.t2, 'On Defense');
  watch(l => /^when a friendly .*unit attacks$/.test(l) && hasTrait(def(ax), l), me);
  try { evWatch({ t: 'atk', a, tg: t, who: me, n: cname(a) }); } catch { }
  if (!pendingTrigs().length) continueAttack();
}
function hasTrait(d, l) { const m = l.match(/^when a friendly (\w+) unit attacks/); return !m || (d.tr || []).some(t => t.toLowerCase() === m[1]); }
let PENDCH = 0;
function continueAttack() {
  const pa = GAME?.meta?.patk; if (!pa || PENDCH > 0 || pendingTrigs().length || GAME.meta.cpick || (GAME.meta.cpq || []).length) return;
  if (pvAsajj(pa)) return;
  const { a, t } = pa; const cb = inst(a) && inst(t) ? pvCombat(a, t) : {}; const amb = pvAmb(a); let sim2 = null, sT2 = null; if (pa.ap0 != null && inst(a) && inst(t)) try { sim2 = simAttack(a, t); } catch { } if (pa.t2 && pvUnitX(inst(pa.t2)) && pvUnitX(inst(a))) try { sT2 = simAttack(a, pa.t2); } catch { }
  mp({ patk: null, ...(GAME.meta.amba ? { amba: null } : {}) }); const ax = inst(a), tx = inst(t); if (!ax || !tx || !['ground', 'space'].includes(ax.z) || !['ground', 'space', 'base'].includes(tx.z)) { log('The attack ends: the attacker or the defender left play'); if (inst(pa.a)?.gta) setCard(pa.a, { gta: null }); afterAttack(pa, GAME.meta.active); if (pa.follow) later(() => { const me0 = pa.follow.fx && GAME.meta.active; if (attackWithTargets(pa.follow.fx, me0, pa.follow.src).length) fire([pa.follow], me0); }); return; }
  const me = ctrlOf({ sid: a.split('-')[0], x: ax });
  if (pa.sab && tx.sh) { setCard(t, { sh: 0 }); log(`Saboteur: ${cname(t)} loses its Shields`); }
  const raid = pvCondemned(a) ? 0 : kwNum(def(ax), 'Raid', a); for (const n of cb.notes || []) log(n); if (raid) log(`Raid ${raid}: ${cname(a)} gets +${raid} power for this attack`);
  let ap = pa.ap, dp = pa.dp; const md = pa.mod || {};
  if (pa.ap0 != null) { try { const s2 = sim2 || simAttack(a, t); ap = (pa.ap ?? s2.ap) + (s2.ap - pa.ap0); dp = (pa.dp ?? s2.dp) + (s2.dp - pa.dp0); } catch { } }
  ap = Math.max(0, (ap || 0) + (md.ap || 0)); dp = md.nodmg ? 0 : Math.max(0, (dp || 0) + (md.dp || 0));
  { const pk = phaseKey(), A0 = inst(a), T0 = inst(t); if (T0 && T0.z !== 'base' && String(T0.defm || '').startsWith(pk + '|')) { const v = +String(T0.defm).split('|')[1]; ap = Math.max(0, ap + v); log(`${cname(t)} is defending: the attacker gets ${v > 0 ? '+' : ''}${v}/+0`); }
    if (A0?.nocd === pk || (T0 && T0.nocdt === pk)) { if (ap) log(`${cname(a)} deals no combat damage this phase`); ap = 0; } if (T0 && T0.z !== 'base' && (T0.nocd === pk || A0?.nocdt === pk)) dp = 0; }
  { if ((md.hpd || hpdAtk(a, me)) && inPlayU(a)) { const r = stats(a).rem; if (r > ap) { log(`${cname(a)} deals combat damage equal to its remaining HP (${r}) instead of its power`); ap = r; } }
    if (tx.z !== 'base' && !md.nodmg && hpdDef(t)) { const r = stats(t).rem; if (r > dp) { log(`${cname(t)} deals combat damage equal to its remaining HP (${r}) while defending`); dp = r; } } }
  if ((ap !== pa.ap || dp !== pa.dp) && tx.z !== 'base') log(`After its abilities: ${cname(a)} deals ${ap}, ${cname(t)} deals back ${dp}`); else if (ap !== pa.ap) log(`After its abilities: ${cname(a)} deals ${ap}`);
  try { if (inst(a)) setCard(a, { atk: phaseKey() }); } catch { }
  REDIR = md.redir && inPlayU(md.redir) && md.redir !== a ? md.redir : null; try { resolveAttack(a, t, ap, dp, (pa.ow || md.ow) && !cb.noow, md.first || cb.af, { dh: cb.dh || 0, df: !!(cb.df || pa.dfi), t2: sT2 ? pa.t2 : null, dp2: sT2 ? (md.nodmg ? 0 : sT2.dp) : 0, ow2: sT2?.ow }); } finally { REDIR = null; }
  if (pa.rs > 0 && pvNoHeal()) log(`Restore ${pa.rs}: bases can’t be healed`); else if (pa.rs > 0) { const b = baseOf(me); const d = inst(b)?.d || 0; setCard(b, { d: Math.max(0, d - pa.rs) }); log(`Restore ${pa.rs}: ${seatName(me)} heals ${Math.min(pa.rs, d)} from their base`); }
  UI.arrow = { a, t, until: Date.now() + 900 };
  setTimeout(() => { if (!GAME) return; const x = inst(a); if (x && ['ground', 'space'].includes(x.z)) { fireFor(a, 'When Attack Ends', me); try { if (t && inPlayU(t)) fireFor(t, 'When Defense Ends', zCtl(t)); } catch { } try { evWatch({ t: 'atkend', a, tg: t, who: me, n: cname(a), dfd: !!tx && tx.z !== 'base' && !inPlayU(t) }); } catch { } try { watch(l => /^when a friendly unit['’]s attack ends$/.test(l), me, { n: cname(a), who: me, cref: a }); for (const u of attachedTo(a)) { const ab = abilitiesOf(def(u.x).tx).filter(q => q.labs.some(l => /^when attached unit['’]s attack ends$/i.test(l))); if (ab.length) fire(ab.map(q => ({ src: u.iid, n: def(u.x).n, lab: "When attached unit's attack ends", body: q.body, cref: a })), hostCtl(u.iid) || me); } } catch { } } for (const u of [a, t, pa.t2]) if (u && inst(u)?.adv && !pvHas(pvCtl(u), /^Advantage tokens on friendly units lose all abilities$/)) { setCard(u, { adv: 0 }); log(`${cname(u)}’s Advantage token${inst(u).adv > 1 ? 's are' : ' is'} defeated`); } clearSupport(a); if (inst(a)?.gta) setCard(a, { gta: null }); afterAttack(pa, me); if (pa.forceEnd) forcedEnd(me, 0); if (pa.follow) { const f = pa.follow; if (attackWithTargets(f.fx, me, f.src).length) fire([f], me); else log(`${f.n}: no other unit can attack`); } schedule(); }, 150);
}

// ---- attacks ----
function targets(a) { const ax = inst(a); if (!ax) return []; const pk = phaseKey(); if (ax.nat === pk || pvAtkWhy(a)) return []; let r = targets0(a).filter(t => !pvAtkWhy(a, t)); if (ax.nob === pk) r = r.filter(t => inst(t)?.z !== 'base'); if (ax.nvs && ax.nvs.k === pk) r = r.filter(t => { const y = inst(t); if (!y) return false; const o = y.z === 'base' ? t.split('-')[0] : ctrlOf({ sid: t.split('-')[0], x: y }); return o !== ax.nvs.s; }); return r; }
function targets0(a) {
  const ax = inst(a), ad = def(ax), out = [], ars = pvArenas(a, ax.z);
  for (const o of opps(ctrlOf({ sid: a.split('-')[0], x: ax }))) {
    const there = unitsOf(o).filter(u => ars.includes(u.x.z) && !hiddenNow(u.x));
    const sent = there.filter(u => hasKw(def(u.x), 'Sentinel'));
    if (sent.length && !(hasKw(ad, 'Saboteur') && !pvCondemned(a))) { out.push(...sent.map(u => u.iid)); continue; }
    out.push(...there.map(u => u.iid)); const b = baseOf(o); if (b) out.push(b);
  }
  return out;
}
function simAttack(a, t) {
  const ax = inst(a), ad = def(ax), sa = stats(a), tx = inst(t);
  const cb = pvCombat(a, t), cond = pvCondemned(a); const ap = Math.max(0, sa.p + (cond ? 0 : kwNum(ad, 'Raid', a)) + cb.ap);
  const restore = cond ? 0 : kwNum(ad, 'Restore'), me = ctrlOf({ sid: a.split('-')[0], x: ax });
  const heal = pvNoHeal() ? 0 : Math.min(restore, inst(baseOf(me))?.d || 0) * 0.6;
  if (tx.z === 'base') { const o = t.split('-')[0]; return { ap, dp: 0, ow: false, cb, v: ap * baseW(o, me) + heal + lethalBonus(o, me, ap) }; }
  const td = def(tx), st = stats(t), rem = st.rem + cb.dh; const sab = hasKw(ad, 'Saboteur') && !cond;
  const tsh = sab ? 0 : tx.sh || 0; const dp = Math.max(0, st.p + cb.dp);
  const kill0 = !tsh && ap >= rem, die0 = !(ax.sh > 0) && dp >= sa.rem; const die = die0 && !(cb.af && kill0), kill = kill0 && !(cb.df && !cb.af && die0);
  let v = tsh ? 1.5 : kill ? unitVal(t) + 2 : Math.min(ap, rem) * 0.35;
  v -= die ? unitVal(a) : (ax.sh > 0 ? 1.5 : Math.min(dp, sa.rem) * 0.3 * (cb.af && kill ? 0 : 1));
  const ow = ((hasKw(ad, 'Overwhelm') && !cond) || cb.ow) && !cb.noow; if (ow && kill) v += (ap - rem) * baseW(t.split('-')[0], me);
  return { ap, dp, ow, v: v + heal, sab, cb };
}
function doAttack(sid, a, t, sim) { startAttack(a, t, { ap: sim.ap, dp: sim.dp, ow: sim.ow, sab: sim.sab, rs: pvCondemned(a) ? 0 : kwNum(def(inst(a)), 'Restore'), ...(sim.cb?.dfMay && !(inst(a).sh > 0) && sim.dp < stats(a).rem && hasKw(def(inst(a)), 'Grit') ? { dfi: true } : {}), ...pvAiT2(a, t, sim) }); }

// ---- move generation ----
// the moves for playing one card (from hand, or from resources when `from` is set), with the bot's value for each
function playMoves(out, sid, iid, cost, ready, lvl, from) { const xp = !from && lvl !== 'easy' ? (() => { try { return exploitPlan(sid, iid, cost, ready); } catch { return null; } })() : null; const n0 = out.length; playMoves0(out, sid, iid, xp ? xp.cost : cost, ready, lvl, from); if (xp) for (let i = n0; i < out.length; i++) if (out[i].iid === iid && out[i].kind !== 'pilot') out[i].exp = xp.ids; }
function playMoves0(out, sid, iid, cost, ready, lvl, from) {
  const n0 = out.length; if (namedBlock(sid, def(inst(iid)), from === 'hand' || !from ? iid : null)) return;
    const x = inst(iid), c = def(x), ok = cost <= ready;
    if (!ok && !from && c.t === 'Unit' && lvl !== 'easy') { const al = pvAlt(sid, iid); if (al && al.min <= 2) out.push({ kind: 'alt', iid, cost, v: cardVal(c) + cost * 0.6 - al.min * (al.t === 'sarl' ? 2.5 : 0.8) }); }
    if (ok && c.t === 'Unit') {
      const fx = whenPlayed(c), fp = planFx(sid, fx);
      let v = cardVal(c) + cost * 0.6 + (fp ? fp.v : 0);
      out.push({ kind: 'unit', iid, cost, fx, fp, v, amb: hasKw(c, 'Ambush') });
    } else if (ok && c.t === 'Upgrade') {
      if (isFortify(c)) { const bs = baseOf(sid); if (bs && !from) out.push({ kind: 'upgrade', iid, cost, t: bs, b: [0, 0], v: 2.2 + cost * 0.5 }); return; }
      const xt = u => pvOnExtra(sid, iid, u.iid), hin = /(?:^|\n)\s*Attached unit can[’']t (?:attack|ready)/i.test(c.tx || ''); if (hin && !from) { const foe = allCards().filter(o => pvUnit(o) && ctrlOf(o) !== sid && !pvAttachWhy(c, o.iid, sid) && cost + xt(o) <= ready && !attachedTo(o.iid).some(u => u.x.c === x.c)).sort((p, q) => unitVal(q.iid) - unitVal(p.iid))[0]; if (foe) out.push({ kind: 'upgrade', iid, cost: cost + xt(foe), t: foe.iid, b: BONUS[x.c] || [0, 0], v: unitVal(foe.iid) * 0.7 + cost * 0.3 }); return; }
      const b = BONUS[x.c] || ((c.tx || '').match(/gets \+(\d+)\/\+(\d+)/) || []).slice(1).map(Number); if (!b || !b.length || !(b[0] + b[1])) return;
      const only = from?.on ? attachOnlyList(from.on, sid) : null; const mine = unitsOf(sid).filter(u => (!only || only.includes(u.iid)) && !pvAttachWhy(c, u.iid, sid) && cost + (from ? 0 : xt(u)) <= ready); if (!mine.length) return;
      const tgt = mine.sort((p, q) => (unitVal(q.iid) + (q.x.ex ? 0 : 1)) - (unitVal(p.iid) + (p.x.ex ? 0 : 1)))[0];
      out.push({ kind: 'upgrade', iid, cost: cost + (from ? 0 : xt(tgt)), t: tgt.iid, b, v: (b[0] + b[1] * 0.7) * 1.2 + cost * 0.4 + (tgt.x.ex ? 0 : 0.5) });
    }
    const pi = !from && c.t === 'Unit' && pilotInfo(c);
    if (pi) { const pc = pilotCost(sid, c), vs = pilotTargets(sid, BY[x.c]); if (pc <= ready && vs.length) {
      const tgt = vs.sort((p, q) => (unitVal(q) + (inst(q).ex ? 0 : 1)) - (unitVal(p) + (inst(p).ex ? 0 : 1)))[0];
      out.push({ kind: 'pilot', iid, cost: pc, t: tgt, v: (pi.up[0] + pi.up[1] * 0.7) * 1.25 + pc * 0.5 + (inst(tgt).ex ? 0 : 0.6) }); } }
    const adIds = !from && c.t === 'Event' && cost > 0 && lvl !== 'easy' ? altDiscIds(sid, iid) : [];
    const adPick = adIds.length ? [...adIds].sort((a, b) => (cardVal(def(inst(a))) || def(inst(a)).c || 0) - (cardVal(def(inst(b))) || def(inst(b)).c || 0))[0] : null;
    const adCost = adPick ? (cardVal(def(inst(adPick))) || def(inst(adPick)).c || 0) * 0.5 + 0.8 : 99;
    if ((ok || adPick) && c.t === 'Event' && lvl !== 'easy') {
      let fx = effectOf(c.tx), fp = planFx(sid, fx);
      if (!fp && altDiscAs(c)) { const rest = String(c.tx || '').replace(/\u00a0/g, ' ').replace(/^[^\n]*instead of paying[^\n]*\n?/i, '').trim(); const e2 = readFx(rest); if (e2) { const tg = needsTarget(e2) ? fxTargets({ ...e2, srcCtl: sid }, sid, iid) : [null]; const en = tg.filter(t => t && opps(sid).includes(zCtl(t)) && !inst(t).ex); if (tg.length && (!needsTarget(e2) || en.length)) { const bv = en.length ? Math.max(...en.map(t => unitVal(t) + attachedTo(t).length * 2)) : 2; fx = { k: 'firetx' }; fp = { v: 1.5 + bv * 0.5 }; } } }
      if (!fp) return;
      const useAd = adPick && (!ok || adCost < cost * 0.8); const ec = useAd ? 0 : cost; if (fp.v < (useAd ? adCost : cost * 0.8)) return;
      out.push({ kind: 'event', iid, cost: ec, fx, fp, v: fp.v + ec * 0.3 - (useAd ? adCost * 0.5 : 0), ...(useAd ? { altd: adPick } : {}) });
    }
  for (let i = n0; i < out.length; i++) if (from) { out[i].from = from.mode; out[i].v += 0.3; }
}
function moves(sid) {
  const out = [], s = GAME.seats[sid], ready = readyPay(sid).length, lvl = aiLevel();
  for (const iid of zoneList(sid, 'hand')) playMoves(out, sid, iid, costOf(sid, def(inst(iid)), iid), ready, lvl, null);
  // cards the bot can play from its resources (Smuggle, or an ability window like The Armorer's)
  for (const r of zoneList(sid, 'resource')) for (const o of resPlays(r)) if (o.mode !== 'plot') playMoves(out, sid, r, o.cost, ready, lvl, o);
  for (const u of unitsOf(sid)) { if (u.x.ex) continue; for (const t of targets(u.iid)) { const sim = simAttack(u.iid, t); out.push({ kind: 'attack', a: u.iid, t, sim, v: sim.v }); } }
  if (lvl !== 'easy') for (const m of aiActionMoves(sid, ready)) out.push(m);
  for (const l of zoneList(sid, 'leader')) {
    const x = inst(l), c = BY[x.c]; if (!c?.b || c.b.as || x.side === 'U' || x.epic) continue;
    if (resCount(sid).all >= (c.b.c || 0)) out.push({ kind: 'deploy', iid: l, v: (c.b.p || 0) + (c.b.h || 0) * 0.7 + 4 });
    const lp = leaderPilot(c), vs = lp && pilotTargets(sid);
    if (lp && vs.length && (lp.kind === 'epic' ? resCount(sid).all >= lp.need : !x.ex && ready >= lp.cost)) {
      const tgt = vs.sort((p, q) => (unitVal(q) + (inst(q).ex ? 0 : 1)) - (unitVal(p) + (inst(p).ex ? 0 : 1)))[0]; const w = whenUpgrade(c) || '';
      out.push({ kind: 'ldpilot', iid: l, t: tgt, cost: lp.kind === 'epic' ? 0 : lp.cost, v: (lp.up[0] + lp.up[1] * 0.7) * 1.25 + 4 + (inst(tgt).ex ? 0 : 0.6) + (/TIE Fighter|damage|Shield|ready/.test(w) ? 2.5 : 0) }); }
  }
  return out;
}
// which action abilities are worth using (only ones the bot can pay for and resolve on its own)
function aiActionMoves(sid, ready) {
  const out = []; for (const [lid, q] of lplayList(sid)) { const c = lplayCost(q); if (c <= ready && GAME.meta.phase === 'action') out.push({ kind: 'lplay', l: lid, iid: q.card, v: 1 + (def(inst(q.card)).c || 0) * 0.8 - c * 0.3 }); } const _o = out;
  const holders = allCards().filter(o => ['ground', 'space', 'leader', 'base'].includes(o.x.z) && !(o.x.z === 'leader' && o.x.side === 'U') && (ctrlOf(o) === sid || /Any player may use this ability/i.test(def(o.x).tx || '')));
  for (const o of holders) for (const a of actionsOf(o.iid)) { if (ctrlOf(o) !== sid && !a.any) continue; if (a.any && ctrlOf(o) === sid) continue;
    if (a.manual.length || a.defeatSelf || actionBlock(sid, a) || a.res > ready) continue;
    let ab = a.body; if (/^If /i.test(ab)) { const cd = applyConditions(ab, sid, a.src); if (cd.none || /^If /i.test(cd.body) || !cd.body) continue; ab = cd.body; } const e = readFx(ab.replace(/^You may /i, '')); if (!e) continue; if (e.nfn === 'drawn') e.n = drawnThisPhase(sid);
    let v = 0; const en = opps(sid).flatMap(q => unitsOf(q)).filter(u => !hiddenNow(u.x));
    if (e.k === 'dmg' && !e.each) { if (!e.n) continue; const ts = fxTargets(e, sid, a.src).filter(t => ctrlOf({ sid: t.split('-')[0], x: inst(t) }) !== sid); if (!ts.length) continue; v = Math.max(...ts.map(t => (inst(t).sh ? 1 : e.n >= stats(t).rem ? unitVal(t) + 2 : e.n * 0.5))); }
    else if (e.k === 'choicedmg') { if (!en.length) continue; v = 1.6 + e.n * 0.3; }
    else if (e.k === 'takeself') { const sx = inst(a.src); if (!sx) continue; v = 1 + (def(sx).c || 0) * 0.9 + stats(a.src).p * 0.4 - a.res * 0.5 - (a.credit ? 1 : 0); }
    else if (e.k === 'dmgbase') v = e.n * (e.who === 'each enemy' || e.who === 'each' ? opps(sid).length : 1);
    else if (e.k === 'draw') v = e.n * 1.8;
    else if (e.k === 'heal') { const d = inst(baseOf(sid))?.d || 0; v = Math.min(d, e.n) * 0.7; }
    else if (['shield', 'exp'].includes(e.k)) { if (!unitsOf(sid).length || (e.w && !fxTargets(e, sid, a.src).length)) continue; v = e.k === 'shield' ? 2 : 1.4 * e.n; }
    else if (e.k === 'kwxp') { const ts = fxTargets(e, sid, a.src).filter(t => ctrlOf({ sid: t.split('-')[0], x: inst(t) }) === sid && (inst(t).sh || stats(t).rem + 1 > e.n)); if (!ts.length) continue; v = 1.6 + (ts.some(t => inst(t).sh) ? 0.6 : 0); }
    else if (e.k === 'attackwith') { let best = 0; for (const u of attackWithTargets(e, sid, a.src)) for (const t of targets(u).filter(t => !e.noBase || inst(t)?.z !== 'base')) best = Math.max(best, simAttack(u, t).v + e.bonus.p * 0.5); v = best * 1.05; }
    else continue;
    if (a.exhaust && inPlayUnit(a.src)) v -= stats(a.src).p * 0.6 + 0.5; v -= a.res * 0.7 + (a.force ? 1.5 : 0);
    if (v > 0.5) out.push({ kind: 'action', h: a.holder, n: a.idx, iid: a.src, v });
  }
  return out;
}
function counterMove(sid) {
  const left = countersLeft(); if (!left.length) return { kind: 'pass', v: 0 };
  const sc = { initiative: 3 + (GAME.meta.init === sid ? -1 : 0.5), blast: opps(sid).reduce((a, o) => a + baseW(o, sid) + lethalBonus(o, sid, 1), 0) * 0.9, plan: 2.2 };
  const k = left.sort((a, b) => sc[b] - sc[a])[0]; return { kind: 'counter', k, v: sc[k] };
}

// ---- actions ----
// carry out one chosen move
function aiExec(sid, best) {
  if (best.exp?.length) { mp({ lastExpl: { card: best.iid, pows: best.exp.filter(i => inPlayU(i)).map(i => stats(i).p) } }); const dd = def(inst(best.iid)); for (const i of best.exp) if (inPlayU(i)) defeat(i); log(`${seatName(sid)} uses Exploit for ${cname(best.iid)}: defeats ${best.exp.length} unit${best.exp.length === 1 ? '' : 's'} (−${2 * best.exp.length} cost)`); useExploitGrant(sid, dd); }
  if (best.from) best.cost = resPrep(sid, best.iid, best.from);
  const ready = readyPay(sid);
  const pay = n => { const cards = {}; for (const r of ready.slice(0, n)) cards[r] = { ex: true }; if (n) sp(sid, { cards }); };
  const nm = cname(best.iid || best.a);
  if (best.kind === 'unit') {
    pay(best.cost); PAY_LAST = { iid: best.iid, n: best.cost }; const c = def(inst(best.iid)); const ar = (c.ar || ['Ground'])[0].toLowerCase();
    moveTo(best.iid, ar, { ex: true }); setCard(best.iid, { pr: GAME.meta.round }); log(`${seatName(sid)} plays ${nm} paying ${best.cost}`);
    const c2 = def(inst(best.iid)); if (hasKw(c2, 'Shielded')) { setCard(best.iid, { sh: 1 }); log(`${nm} gets a Shield`); }
    if (!pvPlayed(best.iid, sid)) fireFor(best.iid, 'When Played', sid); if (hasKw(c2, 'Ambush')) best.amb = true; playWatch(sid, 'unit', best.iid);
    if (best.amb) { setCard(best.iid, { ex: false }); mp({ amba: { a: best.iid, k: phaseKey() } }); const opts = targets(best.iid).filter(t => inst(t).z !== 'base' || pvAmbBase(sid)).map(t => ({ t, sim: simAttack(best.iid, t) })).sort((a, b) => b.sim.v - a.sim.v);
      if (opts[0] && opts[0].sim.v > 0) { log(`Ambush!`); doAttack(sid, best.iid, opts[0].t, opts[0].sim); } else { mp({ amba: null }); setCard(best.iid, { ex: true }); } }
  } else if (best.kind === 'upgrade') {
    pay(best.cost); PAY_LAST = { iid: best.iid, n: best.cost }; pvUpPlayed(sid, best.iid, best.t); moveTo(best.iid, 'up', { at: best.t }); setCard(best.iid, { mp: best.b[0], mh: best.b[1] }); log(`${seatName(sid)} plays ${nm} on ${inst(best.t)?.z === 'base' ? 'their base' : cname(best.t)} paying ${best.cost}`); fireFor(best.iid, 'When Played', sid); playWatch(sid, 'upgrade', best.iid);
  } else if (best.kind === 'pilot') {
    pay(best.cost); PAY_LAST = { iid: best.iid, n: best.cost }; attachPilot(best.iid, best.t); log(`${seatName(sid)} paid ${best.cost} for Piloting`);
  } else if (best.kind === 'event') {
    if (best.altd && inst(best.altd)?.z === 'hand') { moveTo(best.altd, 'discard'); log(`${seatName(sid)} discards ${cname(best.altd)} instead of paying ${nm}’s cost`); } if (best.fx?.k === 'firetx') { playCard(best.iid, best.cost, best.cost); } else { pay(best.cost); PAY_LAST = { iid: best.iid, n: best.cost }; moveTo(best.iid, 'discard'); log(`${seatName(sid)} plays event ${nm} paying ${best.cost}`); if (!evNoAb(sid, best.iid)) applyFx(sid, best.fx, best.fp, nm); }
  } else if (best.kind === 'attack') {
    doAttack(sid, best.a, best.t, best.sim);
  } else if (best.kind === 'deploy') { deployLeader(best.iid); aiPlots(sid); }
  else if (best.kind === 'action') { useAction(best.h, best.n, sid); }
  else if (best.kind === 'alt') { pvAltPlay(sid, best.iid); }
  else if (best.kind === 'lplay') { useLplay(best.l); }
  else if (best.kind === 'ldpilot') { pay(best.cost); PAY_LAST = { iid: best.iid, n: best.cost }; deployLeaderPilot(best.iid, best.t, true); }
  if (best.from) { if (best.from === 'smuggle') { fireFor(best.iid, 'When played using Smuggle', sid); watch(l => l === 'when you play a card using smuggle', sid); } watch(l => l === 'when you play a card from your resources', sid); }
}
// a bot plays a card from its resources: replace it with the top card of its deck (exhausted) and return what is still to pay
function resPrep(sid, iid, mode) {
  const x = inst(iid), opt = resPlays(iid).find(o => o.mode === mode) || resPlays(iid)[0]; const cost = opt ? opt.cost : costOf(sid, def(x));
  const pay = Math.max(0, cost - (!x.ex && cost > 0 ? 1 : 0)); const top = (GAME.seats[sid].deck || [])[0];
  moveTo(iid, 'hand'); if (top) moveTo(top, 'resource', { ex: true });
  if (mode === 'ability') mp({ fromres: null }); if (mode === 'plot') { const pw = GAME.meta.plotw; if (pw) mp({ plotw: { ...pw, ids: (pw.ids || []).filter(i => i !== iid) } }); }
  log(`${seatName(sid)} plays ${cname(iid)} from their resources (${opt ? opt.label : mode}) and resources the top card of their deck`); return pay;
}
// after deploying a leader, play any Plot cards worth playing, one at a time
function aiPlots(sid) { for (let k = 0; k < 6; k++) { const pw = GAME.meta.plotw; if (!pw || pw.sid !== sid) return; const out = [], ready = readyPay(sid).length;
  for (const r of pw.ids || []) for (const o of resPlays(r)) if (o.mode === 'plot') playMoves(out, sid, r, o.cost, ready, aiLevel(), o);
  const best = out.sort((a, b) => b.v - a.v)[0]; if (!best || best.v < 1.5) return; aiExec(sid, best); } }
// an ability let the bot play from its resources (The Armorer, Osha, When Has Become Now…)
function aiFromWindow(sid) { const out = [], ready = readyPay(sid).length; for (const r of zoneList(sid, 'resource')) for (const o of resPlays(r)) if (o.mode === 'ability' || (GAME.meta.fromres?.kind === 'smuggle' && o.mode === 'smuggle')) playMoves(out, sid, r, o.cost, ready, aiLevel(), o);
  const best = out.sort((a, b) => b.v - a.v)[0]; if (!best || best.v < 1) { mp({ fromres: null }); log(`↳ ${seatName(sid)} plays nothing from their resources`); return; } aiExec(sid, best); }
function aiAct(sid) {
  const lvl = aiLevel(); let ms = moves(sid);
  const noise = lvl === 'easy' ? 4 : lvl === 'normal' ? 1 : 0;
  for (const m of ms) m.s = m.v + Math.random() * noise;
  ms.sort((a, b) => b.s - a.s);
  const best = ms[0], floor = lvl === 'easy' ? 3 : 1.5;
  if (!best || best.s < floor) return aiFinish(sid);
  aiExec(sid, best);
  AI.wait = true; later(() => { withSeat(sid, () => { aiElimHeal(sid); endTurn(sid); }); AI.wait = false; aiTick(); });
}
function aiFinish(sid) {
  const c = counterMove(sid);
  if (c.kind === 'pass') return passFinal(sid);
  if (c.k === 'plan') { // take Plan without the human's dialog
    const cnt = GAME.meta.cnt || {}; if (cnt.plan) return passFinal(sid);
    mp({ cnt: { plan: sid } }); sp(sid, { passed: true }); GAME.seats[sid].passed = true; draw(sid, 1);
    const worst = zoneList(sid, 'hand').sort((a, b) => keepVal(sid, a) - keepVal(sid, b))[0]; if (worst) moveTo(worst, 'deck', { bottom: true });
    log(`${seatName(sid)} takes Plan: draws 1, then puts 1 on the bottom`); const nx = nextActive(sid); if (!nx) endPhase(); else mp({ active: nx }); return;
  }
  takeCounter(sid, c.k); AI.wait = true; later(() => { withSeat(sid, () => aiElimHeal(sid)); AI.wait = false; aiTick(); });
}
function aiElimHeal(sid) {
  const seen = (GAME.elimSeen ||= new Set()); for (const o of order()) if (GAME.seats[o]?.elim && !seen.has(o) && (GAME.meta.elimBy?.[o] || sid) === sid) { seen.add(o); const b = baseOf(sid); if (b && !GAME.seats[sid].elim) { setCard(b, { d: Math.max(0, (inst(b).d || 0) - 5) }); log(`${seatName(sid)} made the elimination and heals 5`); } }
}
function keepVal(sid, iid) {
  const c = def(inst(iid)), res = resCount(sid).all; let v = c.t === 'Event' ? (effectOf(c.tx) ? 3 : 1) : c.t === 'Upgrade' ? 2 : cardVal(c);
  const cost = costOf(sid, c); if (cost > res + 3) v -= (cost - res - 3) * 1.5; if (penalty(sid, c)) v -= 2; return v;
}
let AI_SETUP = 0; // a mulligan's state change runs tick() at once, which must not start this bot's setup a second time
function aiSetup(s) {
  if (AI_SETUP || GAME.seats[s].setup !== 1 || resCount(s).all > 0) return;
  AI_SETUP++; try { aiSetup0(s); } finally { AI_SETUP--; }
}
function aiSetup0(s) {
  const lvl = aiLevel(); let h = zoneList(s, 'hand');
  if (lvl !== 'easy' && !GAME.seats[s].mull && h.filter(i => (def(inst(i)).c || 0) <= 3).length < 2) { mulligan(s); h = zoneList(s, 'hand'); if (GAME.seats[s].setup !== 1 || resCount(s).all > 0) return; }
  const pick = lvl === 'easy' ? shuffle([...h]).slice(0, 2) : h.sort((a, b) => keepVal(s, a) - keepVal(s, b)).slice(0, 2);
  const cards = {}; pick.forEach(i => cards[i] = { z: 'resource', ex: false, k: nk() }); sp(s, { cards, setup: 2 });
  log(`${seatName(s)} keeps ${h.length - 2} and resources 2`);
}
function aiRegroup(s) {
  if (GAME.seats[s].rgDraw !== GAME.meta.round) regroupDraw(s);
  const h = zoneList(s, 'hand'), res = resCount(s).all;
  if (GAME.seats[s].rgRes !== GAME.meta.round && h.length && (res < 7 || h.length > 4)) { const w = h.sort((a, b) => keepVal(s, a) - keepVal(s, b))[0]; moveTo(w, 'resource', { ex: false }); sp(s, { rgRes: GAME.meta.round }); log(`${seatName(s)} resources a card`); }
  regroupReady(s);
}
function withSeat(sid, f) { const v = GAME.view; GAME.view = sid; AI.busy = true; try { f(); } catch (e) { console.error(e); } finally { GAME.view = v; AI.busy = false; } }
function aiTick() {
  if (!GAME || !isHost() || !aiLevel() || AI.paused || AI.timer || AI.busy || AI.wait) return;
  const m = GAME.meta; if (!m || m.status !== 'playing') return; if (m.patk || pendingTrigs().length) return;
  let job = null;
  if (m.phase === 'action' && isBot(m.active) && !GAME.seats[m.active]?.passed && !GAME.seats[m.active]?.elim) { const s = m.active; job = () => aiAct(s); }
  else if (m.phase === 'regroup') { const s = live().find(x => isBot(x) && !GAME.seats[x].regroup); if (s) job = () => aiRegroup(s); }
  if (!job) return;
  const sid = m.phase === 'action' ? m.active : live().find(x => isBot(x) && !GAME.seats[x].regroup);
  AI.timer = setTimeout(() => { AI.timer = 0; if (!GAME || AI.paused) return; const mm = GAME.meta; if (mm.phase !== m.phase || (mm.phase === 'action' && mm.active !== sid)) return aiTick(); withSeat(sid, job); aiTick(); }, ls.get('ts-aispeed', 900));
}

if (['localhost', '127.0.0.1'].includes(location.hostname)) window.__ts = { tokUps, upsOn, get lastAuto() { return LASTAUTO; }, set lastAuto(v) { LASTAUTO = v; }, settleTrigs, dragPlay, clickCard, seatAspects, pilotCost, costIgn, lplayCost, discInfo, pvMiss, missFrom, attachErr, allCards, sweepSoon, mclose, unitHas, rescue, PVI, pvReset, pvParse, pvCombat, pvAtkWhy, pvIgnore, pvAlt, pvAltPlay, pvHand, pvNoMull, pvImmune, pvUpImmune, pvWhile, pvPer, pvGroup, pvAttachWhy, readyPay, penalty, costOf0, hpDead, regroupReady, regroupDraw, cmenuFor, attackModal, whyIllegal, kwNum, pilotTargets, pilotSlots, woUnk: f => { WO_UNK = false; const r = f(); return [r, WO_UNK]; }, whileOk, perCount, actionsOf, timedAbilities, validate, resPlays, captureUnit, createToken, immune, targets, doAttack, lastOn, cantReady, noabOn, hasKw, endPhase, startRound, evBody, applyCardFixes, CARD_FIX, setEvParse: v => { EV_PARSE = v; }, evWatch, evMatch, evNorm, evQual, ctrlOf, isLdrU, ldrPilotOn, zLdr, resBlock, drawBlock, bolsterCheck, purgeCard, evNoAb, hpdDef, hpdAtk, aiInherit, aiResolveTrig, firstActOk, aiArena, runEyeAld, runIfEach, fireFor, exploitN, exploitPlan, fireBounty, abilitiesOf, timedAbilities, resolveAttack, resolveIndirect, openPick, phaseKey, setCREF: v => { CREF = v; }, zAiPick, oneApply, readOne, sufFlt, insteadRw, actBlock: actionBlock, attackWithTargets, divTargets, divStart, altDiscIds, altDiscPlay, playMoves, clearTrig, phAdd, zValid, payRes, attachedTo, playForeign, attach, zApply, zAsk, resList, aiDivide, divTargets, resolveDivide, divStart, readDiv, dmgWatch, healWatch, aiAsk2, udmgN, winMatch, fireFor, takeCounter, targets, hasKw, kwOf, fxTargets, readLast, evalCond, countOf, aiTraitName, stats, playWatch, useLplay, lplayList, aiActionMoves, ctlUnits, noabOn, aiNameCard, applyNamed, namedBlock, allNames, costOf, resolveAsk2,  aiAsk2, readyRes, actionsOf, useAction, trigFx, pickDone, aiSetup, aiTick, evalCond, fireFor, render, countOf, startIndirect, aiIndirect, get AIS() { return AI; }, isBot, whileOk, readFx, costCond, costPer, discInfo, openWins, readDiscWin, runEop, bountyOf, entersReady, regroupReady, readRiders, applyRiders, afterAttack, condKw, iidOf, hasKw, createToken,  penalty, readyRes, hmenuFor, markActed, get GAME() { return GAME; }, zoneList, sp, nk, unitsOf, targets, act, resolveAttack, stats, inst, endTurn, def, costOf, readyRes, playCard, countersLeft, takeCounter, passFinal, regroupDraw, moveTo, regroupReady, get NET() { return NET; }, VOICE, startGame, mp, humanAttack, attackModal, attachPilot, pilotTargets, pilotCost, pilotInfo, canPilot, whyIllegal, setCard, simAttack, moves, baseOf, clickCard, leaderPilot, deployLeaderPilot, defeat, resCount, pendingTrigs, readFx, fxTargets, abilitiesOf, timedAbilities, startAttack, deployLeader, captureUnit, rescue, capturedBy, aiCapture, applyFx2, fire, moveUpgrade, moveSources, moveDests, actionsOf, useAction, aiActionMoves, drawnThisPhase, draw, evalControl, applyConditions, trigFxT: trigFx, homeArena, arenaBlock, aiAct, aiExec, aiPlots, moves, withSeat, resPlays, playFromRes, smuggleInfo, openPlot, defeatInfo, defeatLabelOk, watch, applyArena, aiArena, runDelays, kwNum, auraMods, immune, damage, readFx2: readFx, get BY() { return BY; }, get CARDS() { return CARDS; }, get UI() { return UI; } };

// ---------- views ----------
let VIEW = 'play';
const UI = { art: ls.get('ts-art', true), sel: null, mode: null, deck: null, q: '', ft: '', fa: '', page: 0, lobbies: [], lobUnsub: null, rtab: 'log' };
function render() {
  for (const b of document.querySelectorAll('#nav button')) b.classList.toggle('on', b.dataset.nav === VIEW || (VIEW === 'table' && b.dataset.nav === GAME_RETURN));
  const m = $('#main'); const keep = {}; for (const f of m.querySelectorAll('input[id],select[id],textarea[id]')) keep[f.id] = f.type === 'checkbox' ? f.checked : f.value;
  const foc = document.activeElement?.id;
  if (VIEW === 'play') m.innerHTML = viewPlay();
  else if (VIEW === 'solo') m.innerHTML = viewSolo();
  else if (VIEW === 'decks') m.innerHTML = viewDecks();
  else if (VIEW === 'cards') m.innerHTML = viewCards();
  else if (VIEW === 'rules') m.innerHTML = viewRules();
  else if (VIEW === 'table') renderTable();
  setWall();
  if (VIEW !== 'table') for (const [id, v] of Object.entries(keep)) { const f = document.getElementById(id); if (f && f.tagName !== 'SELECT' || f && [...f.options].some(o => o.value === v)) { if (f.type === 'checkbox') f.checked = v; else if (id !== 'impmsg') f.value = v; } }
  if (foc) document.getElementById(foc)?.focus();
}
// lobby panel: AI bots for the empty seats of a live table (up to 4 players)
function lobbyBots(m) {
  const bots = SEATS.filter(s => m.seats[s]?.bot), empty = SEATS.filter(s => !m.seats[s]);
  if (!isHost()) return bots.length ? `<div class="muted">AI players: ${bots.map(s => esc(seatName(s)) + (m.seats[s].deck ? ' (' + esc(m.seats[s].deck) + ')' : '')).join(', ')} · ${esc(AI_LEVELS[m.ai] || 'Normal')}</div>` : '';
  const sd = ls.get('ts-sdd', []);
  return `<div class="botpanel"><b>🤖 AI players</b> <span class="muted">Empty seats can be played by an AI bot that runs in your browser.</span>
    <label>Difficulty <select id="bai">${Object.entries(AI_LEVELS).map(([k, v]) => `<option value="${k}" ${k === (m.ai || ls.get('ts-ai', 'normal')) ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    ${bots.map(s => `<div class="botrow"><span class="pill">${esc(seatName(s))}</span> ${esc(m.seats[s].deck || '')} <button class="sm" data-act="rmbot" data-s="${s}">Remove</button></div>`).join('')}
    ${empty.map((s, i) => `<div class="botrow"><span class="muted">Seat ${SEATS.indexOf(s) + 1} (empty)</span><select id="bd-${s}">${deckOptions(sd[i] || SAMPLES[(i + 1) % Math.max(1, SAMPLES.length)]?.id)}</select><button class="sm" data-act="addbot" data-s="${s}">Add AI bot</button></div>`).join('')}
    ${empty.length > 1 ? `<button class="sm" data-act="fillbots">Fill all ${empty.length} empty seats with AI bots</button>` : ''}</div>`;
}
async function addBot(s, deckId) {
  const m = GAME.meta, d = Decks.get(deckId); if (!d || m.seats[s] || m.status !== 'lobby') return;
  const n = SEATS.filter(x => m.seats[x]?.bot).length + 1, ai = $('#bai')?.value || m.ai || ls.get('ts-ai', 'normal');
  await GAME.store.put(P.seat(GAME.id, s), seatDocFromDeck(s, d));
  mp({ seats: { [s]: { bot: true, label: `AI ${n}`, deck: d.name } }, max: Math.max(m.max || 1, SEATS.indexOf(s) + 1), ai }); log(`AI ${n} takes seat ${SEATS.indexOf(s) + 1} with ${d.name}`);
}
function deckOptions(sel) { return Decks.all().map(d => `<option value="${esc(d.id)}" ${d.id === sel ? 'selected' : ''}>${esc(d.name)}${d.sample ? ' (sample)' : ''}</option>`).join(''); }
function hero(title, text) { return `<section class="hero"><div><h1>${esc(title)}</h1><p>${esc(text)}</p></div><div class="art" aria-hidden="true"><i class="s1"></i><i class="s2"></i><div class="dune"></div><div class="dune2"></div></div></section>`; }
function viewPlay() {
  if (WEB) return viewPlayWeb();
  const can = DB && ME.id;
  const lob = UI.lobbies.filter(g => g.status === 'lobby' || g.status === 'playing');
  return `<div class="page">${hero('Play Twin Suns with friends', 'Open a table for 2 to 4 players, pick your deck and share this page. Everyone on the page sees the same live table.')}
  <div class="grid2"><div class="card"><h3>Create a table</h3>
  ${can ? `<div class="row" style="margin-top:10px"><label>Table name<input id="tname" value="Twin Suns night"></label><label>Players<select id="tmax"><option>2</option><option>3</option><option selected>4</option></select></label><label>Your deck<select id="tdeck">${deckOptions(ls.get('ts-lastdeck'))}</select></label></div><p><button class="pri" data-act="create">Create table</button></p>`
      : `<p class="muted">Multiplayer saves the table to this page’s shared storage, so it works on the published page when you’re signed in. You can still use the Playtester and build decks here.</p>`}
  <p class="muted">Friends need access to this page. Outside your organization, invite them as Editors from the Share menu.</p></div>
  <div class="card"><h3>Open tables</h3><div class="lob" style="margin-top:10px">${lob.length ? lob.map(g => { const n = Object.values(g.seats || {}).filter(Boolean).length; const mineHere = Object.values(g.seats || {}).some(x => x?.uid === ME.id); return `<div class="g"><div><b>${esc(g.name)}</b><br><span class="muted">${n}/${esc(g.max)} players · ${g.status === 'lobby' ? 'waiting' : 'round ' + esc(g.round || 0)}</span></div><div class="row">${mineHere || g.status !== 'lobby' ? `<button data-act="open" data-g="${esc(g.id)}">${mineHere ? 'Rejoin' : 'Watch'}</button>` : `<select data-jd="${esc(g.id)}">${deckOptions(ls.get('ts-lastdeck'))}</select><button class="pri" data-act="join" data-g="${esc(g.id)}">Join</button>`}</div></div>`; }).join('') : `<p class="muted">${can ? 'No open tables yet. Create one and send your friends the link.' : 'Tables appear here on the shared page.'}</p>`}</div></div></div></div>`;
}
function viewPlayWeb() {
  const code = UI.joinCode || '';
  const name = `<label>Your name<input id="myname" maxlength="30" value="${esc(ME.name)}" placeholder="What friends see"></label>`;
  return `<div class="page">${hero('Play Twin Suns with friends', 'Open a table for 2 to 4 players, send the link, and talk over voice chat while you play. No accounts: your browser hosts the table.')}
  <div class="grid2">${code ? `<div class="card" style="border-color:var(--sun)"><h3>Join table ${esc(code)}</h3><div class="row" style="margin-top:10px">${name}<label>Your deck<select id="jdeck">${deckOptions(ls.get('ts-lastdeck'))}</select></label></div>
  <p><button class="pri" data-act="netjoin">Join table</button> <button data-act="netwatch">Just watch</button></p><p class="muted">No deck yet? Open <a href="#decks">My Decks</a> and paste your SWUDB deck (JSON or text export), then come back to this link.</p></div>` : ''}
  <div class="card"><h3>Create a table</h3><div class="row" style="margin-top:10px">${code ? '' : name}<label>Table name<input id="tname" value="Twin Suns night"></label><label>Players<select id="tmax"><option>2</option><option>3</option><option selected>4</option></select></label><label>Your deck<select id="tdeck">${deckOptions(ls.get('ts-lastdeck'))}</select></label></div>
  <p><button class="${code ? '' : 'pri'}" data-act="create">Create table and get link</button></p><p class="muted">Keep your tab open while you play: your browser runs the table. Voice chat starts from the table once everyone is in.</p></div>
  ${code ? '' : `<div class="card"><h3>Got a code or link?</h3><div class="row" style="margin-top:10px"><label>Table code or link<input id="jcode" placeholder="e.g. K7QP2M"></label></div><p><button data-act="gojoin">Continue</button></p></div>`}</div></div>`;
}
function saveName() { const i = $('#myname'); if (i) { ME.name = i.value.trim().slice(0, 30); ls.set('ts-name', ME.name); setStatus(); } }
function watchLobbies() {
  if (UI.lobUnsub || !DB) return;
  UI.lobUnsub = DB.collection('games').orderBy('created', 'desc').limit(40).onSnapshot(s => { UI.lobbies = s.docs.map(d => ({ ...d.data(), id: d.id })); if (VIEW === 'play') render(); }, () => { UI.lobUnsub = null; });
}
function viewSolo() {
  return `<div class="page">${hero('Playtester', 'Goldfish your deck or set up a full 3 or 4 seat Twin Suns table and play every seat yourself. Undo is on.')}
  <div class="card"><div class="row"><label>Your deck<select id="sdeck">${deckOptions(ls.get('ts-lastdeck'))}</select></label>
  <label>Dummy opponents<select id="sn">${[['0', 'None (goldfish)'], ['1', '1'], ['2', '2'], ['3', '3']].map(([v, t]) => `<option value="${v}" ${String(ls.get('ts-sn', 2)) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
  ${[0, 1, 2].map(i => `<label class="sdd" data-n="${i}" ${i >= ls.get('ts-sn', 2) ? 'hidden' : ''}>Dummy ${i + 1} deck<select id="sdd${i}">${deckOptions(ls.get('ts-sdd', [])[i] || SAMPLES[1]?.id)}</select></label>`).join('')}
  <label>Dummies played by<select id="sai">${[['normal', 'AI: Normal'], ['hard', 'AI: Hard'], ['easy', 'AI: Easy'], ['off', 'Me (manual)']].map(([k, t]) => `<option value="${k}" ${ls.get('ts-ai', 'normal') === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
  <p class="muted">With the AI on, each dummy sets up, mulligans, resources, plays cards, attacks, deploys its leader and claims counters on its own. Like Force Table’s bot, it weighs every move it can make and takes the best one, without long-term planning. It applies keywords (Sentinel, Raid, Overwhelm, Saboteur, Shielded, Restore, Ambush, Grit, Hidden) and common damage, draw, heal and defeat text. Other card text shows in the log for you to handle. Pick “Me (manual)” to play their turns yourself by switching the seat you’re acting as.</p>
  <p><button class="pri" data-act="solo">Start playtest</button></p></div></div>`;
}
function viewDecks() {
  const d = UI.deck && Decks.get(UI.deck);
  const list = Decks.all().map(x => { const v = validate(x); return `<div class="g"><div><b>${esc(x.name)}</b> ${x.precon ? '<span class="pill">Twin Suns precon</span>' : x.sample ? '<span class="pill">sample</span>' : ''}<br><span class="muted">${(x.leaders || []).map(i => esc(BY[i]?.n || '?')).join(' + ')} · ${v.n} cards · ${v.e.length ? '<span class="err">not legal</span>' : '<span class="ok">Twin Suns legal</span>'}</span></div><div class="row" style="flex-wrap:nowrap"><button data-act="edeck" data-d="${esc(x.id)}">Open</button>${x.sample ? '' : `<button class="danger" data-act="ldel" data-d="${esc(x.id)}" title="Delete this deck">Delete</button>`}</div></div>`; }).join('');
  return `<div class="page"><div class="grid2"><div class="card"><h2>My Decks</h2><div class="lob" style="margin-top:10px">${list}</div>
  <h3 style="margin-top:16px">Import a deck</h3><p class="muted">Paste SWUDB JSON, or a text list with lines like <code>1 | Darth Vader | Commanding the First Legion</code> or <code>SOR 010</code>, under Leaders, Base and Deck headings.</p>
  <textarea id="imp" placeholder="Paste a deck here"></textarea><div class="row"><input id="impname" placeholder="Deck name"><button class="pri" data-act="import">Import</button><button data-act="newdeck">Start empty deck</button></div><div id="impmsg"></div></div>
  <div class="card">${d ? deckEditor(d) : '<p class="muted">Open a deck to see its list, check legality and edit it.</p>'}</div></div></div>`;
}
function deckEditor(d) {
  const v = validate(d); const ro = d.sample;
  const grp = {}; for (const id of d.cards) { const c = BY[id]; if (!c) continue; (grp[c.t] ||= []).push(c); }
  const row = (c, rm) => `<div class="r"><span><span class="ic">${esc(c.c ?? '')}</span> <a href="#" data-act="showc" data-c="${esc(c.id)}">${esc(c.n)}${c.s ? ', ' + esc(c.s) : ''}</a> <span class="muted">${esc(c.set)} ${esc(c.num)}</span></span>${ro ? '' : `<button class="sm" data-act="${rm}" data-c="${esc(c.id)}">Remove</button>`}</div>`;
  const curve = Array(8).fill(0); for (const id of d.cards) { const c = BY[id]?.c || 0; curve[Math.min(7, c)]++; } const mx = Math.max(1, ...curve);
  return `<div class="row" style="justify-content:space-between"><h2>${ro ? esc(d.name) : `<input id="dname" value="${esc(d.name)}" style="font-size:20px;width:100%">`}</h2></div>
  <div class="row">${ro ? `<button class="pri" data-act="copydeck">Copy to My Decks</button>` : `<button class="pri" data-act="savedeck">Save</button><button data-act="deldeck">Delete</button>`}<button data-act="exportdeck">Copy as text</button><button data-act="testdeck">Playtest</button></div>
  <div>${v.e.map(x => `<div class="err">✗ ${esc(x)}</div>`).join('') || '<div class="ok">✓ Twin Suns legal: 2 leaders, 1 base, ' + v.n + ' singleton cards.</div>'}${v.w.map(x => `<div class="muted">⚠ ${esc(x)}</div>`).join('')}</div>
  <div class="row" style="align-items:flex-end;height:60px;gap:4px">${curve.map((n, i) => `<div title="${n} cards cost ${i}${i === 7 ? '+' : ''}" style="flex:1;display:grid;gap:2px;text-align:center;font-size:11px"><div style="height:${n / mx * 40}px;background:var(--sun);border-radius:3px"></div>${i}${i === 7 ? '+' : ''}</div>`).join('')}</div>
  <div class="dl"><h3>Leaders</h3>${d.leaders.map(i => BY[i] && row(BY[i], 'rmlead')).join('')}<h3>Base</h3>${BY[d.base] ? row(BY[d.base], 'rmbase') : '<span class="muted">none</span>'}
  ${['Unit', 'Event', 'Upgrade'].map(t => grp[t] ? `<h3>${t}s (${grp[t].length})</h3>` + grp[t].sort((a, b) => (a.c || 0) - (b.c || 0) || a.n.localeCompare(b.n)).map(c => row(c, 'rmcard')).join('') : '').join('')}</div>
  ${ro ? '' : `<h3>Add cards</h3><div class="row"><input id="dq" placeholder="Search name or text" value="${esc(UI.dq || '')}"><button data-act="dsearch">Search</button></div><div class="dl" id="dres">${deckSearchRes(d)}</div>`}`;
}
function searchCards(q, ft, fa, lim = 60, off = 0) {
  const nq = norm(q); const out = [];
  for (const c of CARDS) { if (ft && c.t !== ft) continue; if (fa && !(c.as || []).includes(fa)) continue; if (nq && !norm(c.n + ' ' + (c.s || '') + ' ' + (c.tx || '') + ' ' + (c.tr || []).join(' ')).includes(nq)) continue; out.push(c); }
  out.sort((a, b) => (a.t === 'Leader' ? -2 : a.t === 'Base' ? -1 : 0) - (b.t === 'Leader' ? -2 : b.t === 'Base' ? -1 : 0) || (a.c || 0) - (b.c || 0) || a.n.localeCompare(b.n));
  return { n: out.length, list: out.slice(off, off + lim) };
}
function deckSearchRes(d) {
  if (!UI.dq) return ''; const r = searchCards(UI.dq, '', '', 25);
  return r.list.map(c => `<div class="r"><span><span class="ic">${esc(c.c ?? '')}</span> <a href="#" data-act="showc" data-c="${esc(c.id)}">${esc(c.n)}${c.s ? ', ' + esc(c.s) : ''}</a> <span class="muted">${esc(c.t)} · ${(c.as || []).map(esc).join('/')}</span></span><button class="sm" data-act="addcard" data-c="${esc(c.id)}" ${d.cards.includes(c.id) ? 'disabled' : ''}>Add</button></div>`).join('') + (r.n > 25 ? `<p class="muted">${r.n - 25} more, refine the search.</p>` : '');
}
function tile(c, extra = '') {
  const src = artSrc(c); const wide = src && (c.t === 'Leader' || c.t === 'Base');
  return `<div class="cd ${c.t === 'Leader' ? 'leader' : c.t === 'Base' ? 'base' : ''} ${src ? 'art' : ''} ${wide ? 'wide' : ''}" data-act="showc" data-c="${esc(c.id)}" ${src ? '' : `title="${esc(c.n + (c.s ? ', ' + c.s : ''))}"`} ${extra}>${src ? imgTag(src) : ''}<span class="band" style="background:${band(c.as)}"></span>${c.c != null && c.t !== 'Base' ? `<span class="cost">${esc(c.c)}</span>` : ''}<span class="nm">${esc(c.n)}</span><span class="sb">${esc(c.s || '')}</span><span class="ty">${esc(c.t)}${c.tr ? ' · ' + esc(c.tr.slice(0, 2).join(', ')) : ''}</span><span class="ph">${c.t === 'Unit' || c.t === 'Leader' ? `<span class="p">${esc(c.p ?? 0)}</span><span class="h">${esc(c.h ?? 0)}</span>` : c.t === 'Base' ? `<span></span><span class="h">${esc(c.h)}</span>` : ''}</span></div>`;
}
function viewCards() {
  const r = searchCards(UI.q, UI.ft, UI.fa, 60, UI.page * 60);
  return `<div class="page"><div class="card"><h2>Card database</h2><p class="muted">All ${CARDS.length} cards from the official database, every one legal in Twin Suns.</p>
  <div class="row"><input id="cq" placeholder="Search name, text or trait" value="${esc(UI.q)}"><select id="cft"><option value="">All types</option>${['Leader', 'Base', 'Unit', 'Event', 'Upgrade'].map(t => `<option ${UI.ft === t ? 'selected' : ''}>${t}</option>`).join('')}</select>
  <select id="cfa"><option value="">All aspects</option>${Object.keys(ASP).map(a => `<option ${UI.fa === a ? 'selected' : ''}>${a}</option>`).join('')}</select><button data-act="csearch">Search</button><span class="muted">${r.n} cards</span></div></div>
  <div class="grid2" style="grid-template-columns:minmax(0,1fr) 340px"><div class="cgrid">${r.list.map(c => tile(c)).join('')}</div><div class="side"><div class="detail" id="cdet"><p class="muted">Pick a card to read it.</p></div></div></div>
  <div class="row">${UI.page > 0 ? '<button data-act="cprev">Previous</button>' : ''}${(UI.page + 1) * 60 < r.n ? '<button data-act="cnext">Next</button>' : ''}</div></div>`;
}
function cardDetailHTML(c, x) {
  const leader = c.t === 'Leader' || c.front; const f = c.front || c;
  const fs = artSrc(f), bs = leader ? artSrc(f, true) : null;
  const pics = fs ? `<div class="pics">${c.front && bs ? imgTag(bs) + imgTag(fs) : imgTag(fs) + (bs ? imgTag(bs) : '')}</div>` : '';
  const tokOn = x ? [['shield', x.sh], ['exp', x.xp], ['weak', x.wk]].filter(([, n]) => n > 0) : [];
  const tokRow = tokOn.length && ART() && ARTMAP ? `<div class="tokon"><div class="muted">Tokens on this unit</div><div class="row">${tokOn.map(([k, n]) => `<span class="tokmini" title="${esc(TOKEN_OTHER[k].n)}">${artSrc(TOKEN_OTHER[k]) ? imgTag(artSrc(TOKEN_OTHER[k])) : ''}<b>${esc(TOKEN_OTHER[k].n)} ×${esc(n)}</b><small>${esc(TOKEN_OTHER[k].tx)}</small></span>`).join('')}</div></div>` : '';
  let h = pics + `<div><h3>${c.u ? '<span class="uq">⟡</span> ' : ''}${esc(c.n)}</h3>${c.s ? `<div class="muted">${esc(c.s)}</div>` : ''}<div class="row" style="margin-top:4px">${(c.as || []).map(a => `<span class="asp" style="background:${ASP[a]};color:${a === 'Heroism' ? '#2a1d12' : '#fff'}">${esc(a)}</span>`).join(' ')} <span class="pill">${esc(c.t)}</span>${c.set ? `<span class="pill">${esc(c.set)} ${esc(c.num)}</span>` : ''}${c.ar ? `<span class="pill">${esc(c.ar.join('/'))}</span>` : ''}</div></div>`;
  const st = []; if (c.c != null && c.t !== 'Base') st.push(`Cost ${esc(c.c)}`); if (!['Event', 'Upgrade', 'Base'].includes(c.t) && c.p != null) st.push(`${esc(c.p)} power`); if (c.h != null && c.t !== 'Upgrade' && c.t !== 'Event') st.push(`${esc(c.h)} HP`);
  if (c.t === 'Upgrade' && BONUS[c.id]) st.push(`+${BONUS[c.id][0]}/+${BONUS[c.id][1]}`);
  if (st.length) h += `<div><b>${st.join(' · ')}</b></div>`;
  if (c.tr) h += `<div class="muted">${esc(c.tr.join(' · '))}</div>`;
  if (c.noab) h += `<div class="tx"><b>Loses all abilities right now.</b> <span class="muted"><s>${icons(c.txd || '')}</s></span></div>`;
  else if (c.tx) h += `<div class="tx">${icons(c.txd || c.tx)}</div>`; if (c.ax) h += `<div class="tx muted">${icons(c.ax)}</div>`;
  if (leader && f.b && !c.front) h += `<div class="tx"><b>Unit side (deploy ${esc(f.b.c)}, ${esc(f.b.p)}/${esc(f.b.h)}):</b> ${icons(f.b.txd || f.b.tx)}</div>`;
  if (c.front) h += `<div class="tx muted"><b>Leader side:</b> ${icons(f.txd || f.tx)}</div>`;
  return h + tokRow;
}
function viewRules() {
  return `<div class="page">${hero('Twin Suns quick rules', 'The official format rules this table is built around, from the Comprehensive Rules v9.0 (9 Oct 2026).')}
  <div class="card rules"><h3>Decks</h3><ul><li>Exactly 2 different leaders. Their starting sides can’t have both Heroism and Villainy.</li><li>Exactly 1 base, and at least 80 other cards. Singleton: at most 1 copy of any card.</li><li>Both leaders and the base give their aspect icons to the deck.</li></ul>
  <h3>Setup</h3><ul><li>Both leaders start leader side up. Draw 6, mulligan once if you want, then resource 2.</li><li>The initiative, blast and plan counters start in the centre.</li></ul>
  <h3>Action phase</h3><ul><li>Turns go clockwise from the initiative player. You can’t pass while a counter is still available.</li><li>Each turn: play a card, attack, use an action ability, or take one available counter. Taking a counter is your pass for the round.</li><li><b>Initiative:</b> you act first next round. <b>Blast:</b> deal 1 damage to each opponent’s base. <b>Plan:</b> draw 1, then put 1 card from your hand on the bottom of your deck.</li><li>With 3 players, the third counter taken ends the phase. With 4, the last player keeps acting and passes when they choose.</li></ul>
  <h3>Regroup</h3><ul><li>Draw 2, you may resource 1, ready everything. Blast and plan return to the centre.</li></ul>
  <h3>Winning</h3><ul><li>A player at 0 base HP is eliminated and their cards leave the game. Whoever eliminated them heals 5 from their own base.</li><li>The game ends at the end of the phase with the first elimination. The highest remaining base HP wins, and ties share the win.</li><li>Sentinel only protects its controller. Deals aren’t binding.</li></ul>
  <h3>How this table works</h3><ul><li>It’s a shared sandbox like EDHLAB: the table tracks counters, turns and damage, and you resolve card text yourself.</li><li>Click any card to see its text and actions. Drag cards between zones on a computer.</li><li>Upgrade bonuses aren’t in the official data feed. The two sample decks have theirs filled in. For other upgrades, set the bonus with the power and HP buttons on the upgrade.</li></ul></div></div>`;
}

// ----- table view -----
function cardTile(iid, opts = {}) {
  const x = inst(iid); if (!x) return ''; const d = def(x); const sid = iid.split('-')[0];
  const hidden = opts.hidden; if (hidden) return `<div class="cd back" data-i="${esc(iid)}" title="Face down"></div>`;
  const s = ['ground', 'space', 'leader'].includes(x.z) || x.z === 'base' ? stats(iid) : null;
  const cls = ['cd', x.ex ? 'ex' : '', x.tok ? 'tok' : '', x.z === 'leader' ? 'leader' : '', x.z === 'base' ? 'base' : '', UI.sel === iid ? 'sel' : '', UI.rsel?.includes(iid) ? 'rpick' : ''].join(' ');
  let ph = '';
  if (x.z === 'base') ph = `<span class="hpbig">${esc(Math.max(0, d.h - (x.d || 0)))}<small>/${esc(d.h)}</small></span>`;
  else if (d.t === 'Unit' || d.t === 'Leader Unit' || d.t === 'Token Unit' || (x.z === 'leader')) ph = `<span class="ph${s?.aura?.length ? ' aura' : ''}"><span class="p">${esc(s ? s.p : d.p ?? 0)}</span><span class="h">${esc(s ? s.h : d.h ?? 0)}</span></span>`;
  const real = x.tok ? null : BY[x.c]; const back = real && real.t === 'Leader' && (x.side === 'U' || x.flp); const src = x.tok ? artSrc(TOKENS[x.tok]) : artSrc(real, back);
  const wide = src && (x.z === 'base' || (x.z === 'leader' && (!back || x.flp))); let mod = '';
  if (src && s && x.z !== 'base') { const pd = d.p ?? 0, hd = d.h ?? 0; if (s.p !== pd || s.h !== hd || x.z === 'leader') mod = `<span class="mod">${esc(s.p)}/${esc(s.h)}</span>`; }
  const own = SEATCOL[sid]; const ctl = x.ctrl ? `<span class="pill" style="position:absolute;left:8px;bottom:38px;font-size:9px;border-color:${own}">${esc(seatName(sid))}</span>` : '';
  const ups = ['ground', 'space', 'base'].includes(x.z) ? attachedTo(iid).map(u => `<div class="upg" data-i="${esc(u.iid)}" draggable="true" title="${esc(cname(u.iid))}">⊕ ${esc(def(u.x).n)} ${u.x.mp || u.x.mh ? `+${u.x.mp || 0}/+${u.x.mh || 0}` : ''}</div>`).join('') + capturedBy(iid).map(cp => `<div class="upg cap" data-i="${esc(cp.iid)}">⛓ Captured: ${esc(def(cp.x).n)} (${esc(seatName(cp.iid.split('-')[0]))})</div>`).join('') : '';
  const caps = ['ground', 'space'].includes(x.z) ? capturedBy(iid) : [];
  const under = caps.map((cp, i) => `<div class="cd back capback" data-i="${esc(cp.iid)}" style="--ci:${i}" aria-label="Captured card (face down)"></div>`).join('');
  return `<div class="slot${caps.length ? ' hascap' : ''}" style="--nc:${caps.length}">${under}<div class="${cls} ${src ? 'art' : ''} ${wide ? 'wide' : ''}" data-i="${esc(iid)}" draggable="true" ${src ? '' : `title="${esc(d.n + (d.s ? ', ' + d.s : ''))}"`}>${src ? imgTag(src) : ''}${mod}<span class="band" style="background:${band(d.as)}"></span>${d.c != null && x.z !== 'base' && x.z !== 'leader' ? `<span class="cost">${esc(d.c)}</span>` : x.z === 'leader' && BY[x.c]?.b ? `<span class="cost" title="Deploy cost">${esc(BY[x.c].b.c)}</span>` : ''}<span class="nm">${esc(d.n)}</span><span class="sb">${esc(d.s || '')}</span><span class="ty">${esc(d.t)}${(d.kw || []).length && x.z !== 'base' ? ' · ' + esc(d.kw.slice(0, 2).join(', ')) : ''}</span>${ph}${x.d && x.z !== 'base' ? `<span class="bd d">${esc(x.d)}</span>` : ''}${x.sh ? `<span class="bd s" data-i="${esc(iid)}~sh~0" title="Shield">🛡${esc(x.sh)}</span>` : ''}${x.xp ? `<span class="bd x" data-i="${esc(iid)}~xp~0" title="Experience">+${esc(x.xp)}</span>` : ''}${x.adv ? `<span class="bd av" data-i="${esc(iid)}~adv~0" title="Advantage">▲${esc(x.adv)}</span>` : ''}${x.wk ? `<span class="bd wk" data-i="${esc(iid)}~wk~0" title="Weakness">▼${esc(x.wk)}</span>` : ''}${ctl}</div>${ups}</div>`;
}
function boardHTML(sid, big) {
  const s = GAME.seats[sid], m = GAME.meta; if (!s) return '';
  const act = m.active === sid && m.phase === 'action', r = resCount(sid);
  const units = z => allCards().filter(o => o.x.z === z && ctrlOf(o) === sid && !GAME.seats[o.sid]?.elim).sort((a, b) => (a.x.k || 0) - (b.x.k || 0)).map(o => cardTile(o.iid)).join('');
  const st = s.elim ? '<span class="pill err">eliminated</span>' : act ? '<span class="pill" style="background:var(--sun);color:#1b0f08">acting now</span>' : s.passed && m.phase === 'action' ? '<span class="pill">passed</span>' : m.phase === 'regroup' ? (s.regroup ? '<span class="pill">regroup done</span>' : '<span class="pill">regrouping</span>') : m.phase === 'setup' ? (s.setup === 2 ? '<span class="pill">ready</span>' : '<span class="pill">setting up</span>') : '';
  const cnt = m.cnt || {}; const took = Object.entries(cnt).filter(([, v]) => v === sid).map(([k]) => k);
  const hand = zoneList(sid, 'hand').length, dk = (s.deck || []).length, dc = zoneList(sid, 'discard');
  const viewer = GAME.view === sid;
  return `<section class="board ${act ? 'act' : ''} ${s.elim ? 'elim' : ''}" data-seat="${sid}" style="border-top:4px solid ${SEATCOL[sid]}">${ART() ? artLayer(s.leaders?.[0] && leaderArt(s.leaders[0]), 'lead') : ''}
  <div class="bhead"><span class="who">${esc(seatName(sid))}</span>${m.init === sid ? '<span class="pill" title="Has the initiative">☀ initiative</span>' : ''}${took.map(k => `<span class="pill">took ${esc(k)}</span>`).join('')}${st}<span class="muted">${esc(s.deckName || '')}</span>${s.force ? '<span class="pill">The Force</span>' : ''}${s.credits ? `<span class="pill">${esc(s.credits)} credits</span>` : ''}</div>
  ${s.elim ? '' : `<div class="bstrip">${zoneList(sid, 'base').map(i => cardTile(i)).join('')}${zoneList(sid, 'leader').map(i => cardTile(i)).join('')}
  <div class="res" data-act="res" data-s="${sid}" data-drop="resource" data-seat="${sid}" title="Resources"><span class="muted">Resources</span><b>${r.ready}/${r.all}</b><span class="muted">ready</span>${seen(sid) && zoneList(sid, 'resource').some(i => resPlays(i).length) ? '<span class="resplayable">▶ playable</span>' : ''}</div>
  <div class="pile" data-act="deck" data-s="${sid}" data-drop="deck" data-seat="${sid}"><span><b>${dk}</b>deck</span></div>
  <div class="pile disc" data-act="disc" data-s="${sid}" data-drop="discard" data-seat="${sid}"><span><b>${dc.length}</b>discard${dc.length ? `<br><span class="muted" style="font-size:10px">${esc(def(inst(dc[dc.length - 1])).n)}</span>` : ''}</span></div>
  ${viewer ? '' : `<div class="pile disc" data-drop="hand" data-seat="${sid}"><span><b>${hand}</b>in hand</span></div>`}</div>
  <div class="zrow"><span class="zlab">Ground</span><div class="zone" data-drop="ground" data-seat="${sid}">${units('ground')}</div></div>
  <div class="zrow"><span class="zlab">Space</span><div class="zone" data-drop="space" data-seat="${sid}">${units('space')}</div></div>`}
  ${big && viewer && !s.elim ? bannersHTML() : ''}${big && viewer && !s.elim ? `<div class="zrow"><span class="zlab">Hand</span><div class="hand" data-drop="hand" data-seat="${sid}">${zoneList(sid, 'hand').map(i => cardTile(i)).join('') || '<span class="muted">Empty hand</span>'}</div></div>` : ''}
  </section>`;
}
function centerHTML() {
  const m = GAME.meta, v = GAME.view, cnt = m.cnt || {};
  const seats = SEATS.filter(s => m.seats[s]);
  const lbl = { initiative: ['Initiative', 'Act first next round'], blast: ['Blast', '1 damage to each opponent'], plan: ['Plan', 'Draw 1, bottom 1'] };
  if (m.status === 'lobby') {
    return `<div class="center"><div><div class="phase">Waiting for players</div><div class="muted">${seats.length}/${esc(m.max)} seated: ${seats.map(s => esc(seatName(s))).join(', ')}</div></div>
    ${v ? `<label>My deck<select id="chdeck">${deckOptions()}</select></label><button data-act="chdeck">Switch deck</button>` : ''}
    ${lobbyBots(m)}
    ${isHost() ? `<button class="pri" data-act="start" ${seats.length < 2 ? 'title="You can start alone to test, but invite friends first"' : ''}>Start game</button>` : '<span class="muted">The host starts the game.</span>'}
    <button data-act="copylink">Copy table link</button><button data-act="leave">Leave</button></div>`;
  }
  if (m.status === 'over') {
    const r = m.result || { rows: [] };
    return `<div class="center"><div><div class="phase">Game over</div><div>${r.rows.map(x => `<span class="pill" style="border-color:${SEATCOL[x.s]}">${esc(seatName(x.s))}: ${esc(x.hp)} HP${x.elim ? ' (eliminated)' : ''}${!x.elim && x.hp === r.best ? ' 🏆' : ''}</span>`).join(' ')}</div></div><button data-act="leave">Back</button>${GAME.local ? '<button data-act="undo">Undo</button>' : ''}</div>`;
  }
  const s = v && GAME.seats[v]; const myTurn = m.phase === 'action' && m.active === v && mine(v);
  let ctl = '';
  if (m.phase === 'setup' && s && mine(v)) {
    if (s.setup === 1) { const r = resCount(v).all, need = Math.max(0, 2 - r); UI.rsel = (UI.rsel || []).filter(i => inst(i)?.z === 'hand' && i.startsWith(v + '-')).slice(0, need); const k = UI.rsel.length;
      ctl = `<div><b>Setup:</b> ${pvNoMull(v) ? '<span class="muted">Your base says no mulligan.</span>' : s.mull ? '<span class="muted">Mulligan taken.</span>' : r > 0 ? '' : '<button data-act="mull">Mulligan (once)</button> <span class="muted">Decide first: you can’t mulligan after resourcing.</span>'} ${need ? `Click up to ${need} card${need > 1 ? 's' : ''} in your hand to pick ${need > 1 ? 'them' : 'it'}, then press Resource.` : 'You have 2 resources.'} <b>${r}/2</b></div>${need ? `<button class="pri" data-act="rselgo" ${k ? '' : 'disabled'}>Resource ${k ? k + ' selected card' + (k > 1 ? 's' : '') : 'selected cards'}</button>` : '<button class="pri" data-act="setupdone">I’m ready</button>'}`; }
    else ctl = '<span class="muted">Waiting for everyone to finish setup…</span>';
  } else if (m.phase === 'action') {
    const left = countersLeft();
    ctl = myTurn ? `<div class="ctr">${['initiative', 'blast', 'plan'].map(k => `<button data-act="counter" data-k="${k}" ${cnt[k] ? 'disabled class="taken"' : ''}><b>${lbl[k][0]}</b>${cnt[k] ? 'taken by ' + esc(seatName(cnt[k])) : esc(lbl[k][1])}</button>`).join('')}</div>
      <button class="pri" data-act="endturn">Done, next player</button>${!left.length ? '<button data-act="pass">Pass for the round</button>' : ''}`
      : `<div class="ctr">${['initiative', 'blast', 'plan'].map(k => `<span class="pill">${lbl[k][0]}: ${cnt[k] ? esc(seatName(cnt[k])) : 'available'}</span>`).join('')}</div><span class="muted">${esc(seatName(m.active))} is acting.</span>`;
  } else if (m.phase === 'regroup' && s && mine(v)) {
    const drew = s.rgDraw === m.round, did = s.rgRes === m.round, k = (UI.rsel || []).filter(i => inst(i)?.z === 'hand').length;
    ctl = s.regroup ? '<span class="muted">Waiting for others to regroup…</span>' : `<div><b>Regroup:</b> ${drew ? '✓ drew 2.' : '<button class="pri" data-act="rgdraw">Draw 2</button> First draw 2.'} ${!drew ? 'Then you may resource 1 card from your hand.' : did ? '✓ resourced a card.' : 'Click up to 1 card in your hand to pick it, then press Resource (or skip it).'}</div>${drew && !did ? `<button class="pri" data-act="rgres" ${k ? '' : 'disabled'}>Resource ${k ? 'selected card' : 'a card'}</button>` : ''}<button class="${drew && (did || !k) ? 'pri' : ''}" data-act="rgready">${drew ? '' : 'Draw 2, '}Ready all &amp; finish</button>`;
  }
  if (!isHost() && GAME.meta.phase === 'regroup' && live().every(x => GAME.seats[x].regroup)) ctl += '<button data-act="nextround">Start next round</button>';
  const seatsel = GAME.local || seats.filter(x => seen(x)).length > 1 ? `<label>Acting as<select id="viewas">${seats.map(x => `<option value="${x}" ${x === v ? 'selected' : ''}>${esc(seatName(x))}</option>`).join('')}</select></label>` : '';
  return `<div class="center"><div><div class="phase">Round ${esc(m.round || 0)} · ${esc(m.phase)}</div><div class="muted">${m.elimPending ? '<span class="err">A player was eliminated: the game ends at the end of this phase.</span>' : ''}</div></div>${m.elimPending && v && mine(v) && !GAME.seats[v]?.elim ? '<button data-act="elimheal" title="The player who made the elimination heals 5">I eliminated them: heal 5</button>' : ''}${seatsel}${ctl}
  <span style="flex:1"></span>${GAME.net && NET.code ? `<button data-act="copylink" title="Table code ${esc(NET.code)}">Invite link</button>` : ''}${isHost() && m.ai && SEATS.some(x => m.seats?.[x]?.bot) ? `<span class="pill">AI: ${esc(AI_LEVELS[m.ai] || m.ai)}${m.phase === 'action' && isBot(m.active) && !AI.paused ? ' · thinking…' : ''}</span><button data-act="aipause">${AI.paused ? 'Resume AI' : 'Pause AI'}</button><button data-act="aispeed" title="Change how fast the AI moves">Speed: ${({ 400: 'fast', 900: 'normal', 1500: 'slow' })[ls.get('ts-aispeed', 900)] || 'normal'}</button>` : ''}${GAME.local ? '<button data-act="undo">Undo</button>' : ''}<button data-act="logtog" class="${VS.log ? 'on' : ''}" aria-pressed="${VS.log ? 'true' : 'false'}" title="Show or hide the log and chat">Log &amp; chat</button><button data-act="tokens">Tokens</button><button data-act="menu">Menu ☰</button><button data-act="leave">Leave</button></div>`;
}
function renderTable() {
  const m = $('#main'); if (!GAME || !GAME.meta) { m.innerHTML = '<p class="loading">Opening the table…</p>'; return; }
  const seats = SEATS.filter(s => GAME.meta.seats[s] && GAME.seats[s]);
  const v = GAME.view; const o = order().length ? order() : seats; const vi = o.indexOf(v);
  const opps = vi >= 0 ? [...o.slice(vi + 1), ...o.slice(0, vi)] : o.filter(s => s !== v);
  const side = $('.table .side'); const chatVal = $('#chat')?.value || ''; const scroll = window.scrollY;
  const keepSide = side && UI.keepSide;
  m.innerHTML = `<div class="table"><div class="tmain">
  ${v && GAME.seats[v] && !GAME.seats[v].elim ? '' : bannersHTML()}<div class="opps">${opps.filter(s => GAME.seats[s]).map(s => boardHTML(s)).join('')}</div>${centerHTML()}${v && GAME.seats[v] ? boardHTML(v, true) : ''}</div>
  <aside class="side">${voiceHTML()}${logHTML()}</aside></div>${cpickHTML()}${detPopHTML()}`;
  const ch = $('#chat'); if (ch) ch.value = chatVal; window.scrollTo(0, scroll);
}
// What kind of event a log line is: an icon plus a word, so colour is never the only signal.
const LOGKINDS = [[/^📣/, '📣', 'Note', 'amber'], [/defeat|destroy|eliminat|knocked out/i, '☠', 'Defeat', 'red'], [/\bheal|restore/i, '✚', 'Heal', 'green'], [/captur|rescue/i, '⛓', 'Capture', 'amber'],
  [/attack|overwhelm|combat/i, '⚔', 'Attack', 'red'], [/damage|blast/i, '💥', 'Damage', 'red'], [/upgrade|attach|pilot/i, '⬆', 'Upgrade', 'purple'],
  [/shield|experience|token|advantage|weakness|the force/i, '◈', 'Token', 'purple'], [/⚡|↳|trigger|ability|when played|on attack|when defeated/i, '⚡', 'Ability', 'purple'],
  [/\bplays?\b|played|deploy|smuggle|\bplot\b/i, '▣', 'Played', 'blue'], [/resource/i, '⬇', 'Resource', 'blue'],
  [/draw|discard|hand|deck|mulligan|bottom|return|shuffle/i, '⇄', 'Moved', 'blue'], [/round|turn|regroup|initiative|pass|plan|counter|readies|action\.|is up|game (starts|over)|🏁/i, '▶', 'Turn', 'blue'],
  [/join|leaves|connect|seat|switches to/i, '👤', 'Table', 'blue']];
const logKind = m => LOGKINDS.find(k => k[0].test(m)) || null;
function seatTag(sid) { const i = SEATS.indexOf(sid); return `<span class="seat-tag${i >= 0 ? ' sc' + i : ''}">${esc(sid ? seatName(sid) : 'Table')}</span>`; }
function logLine(x, i) {
  const [t, sid, raw, chat] = x; const si = SEATS.indexOf(sid); const tm = `<span class="tm">${new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>`;
  const own = si >= 0 && GAME.meta?.seats?.[sid] && (chat || String(raw).startsWith(seatName(sid) + ' ') || String(raw).startsWith(seatName(sid) + ':'));
  const cls = 'logline' + (own ? ' sc' + si : '') + (i === 0 ? ' newest' : '') + (chat ? ' chat' : '') + (/^📣/.test(raw) ? ' lann' : '');
  if (chat) return `<div class="${cls}">${tm}<span class="lk"><span aria-hidden="true">💬</span> Chat:</span> ${seatTag(sid)} <span class="say">${esc(raw)}</span></div>`;
  let msg = String(raw); const k = logKind(msg); let who = '';
  const nm = sid && GAME.meta?.seats?.[sid] ? seatName(sid) : null;
  if (nm && msg.startsWith(nm + ' ')) { who = seatTag(sid) + ' '; msg = msg.slice(nm.length + 1); } else if (nm && msg.startsWith(nm + ': ')) { who = seatTag(sid) + ' '; msg = msg.slice(nm.length + 2); }
  if (k?.[1] === '📣') msg = msg.replace(/^📣\s*/, '');
  return `<div class="${cls}">${tm}${k ? `<span class="lk lk-${k[3]}"><span aria-hidden="true">${k[1]}</span> ${k[2]}:</span> ` : ''}${who}${esc(msg)}</div>`;
}
function modeHTML() { return `${UI.mode ? `<div class="center modebar"><b>${UI.mode.kind === 'attack' ? (UI.mode.noBase ? 'Attack: click an enemy unit to attack (bases can’t be attacked)' : 'Attack: click the unit or base to attack') : UI.mode.kind === 'attach' ? 'Attach: click a unit or base' : UI.mode.kind === 'capture' ? 'Capture: click the unit that captures it' : ['pilot', 'ldpilot'].includes(UI.mode.kind) ? 'Piloting: click a friendly vehicle without a pilot' : UI.mode.kind === 'trigmove' ? 'Move an upgrade: drag a glowing upgrade onto a green unit' : UI.mode.kind === 'trig' ? (UI.mode.captor ? 'Click the glowing unit(s) to capture' : 'Choose a target: click a glowing card or base') : ''}</b><button data-act="cancelmode">Cancel</button></div>` : ''}`; }
function bannersHTML() { return `<div class="banners">${modeHTML()}${annHTML()}${trigHTML()}</div>`; }
function detPopHTML() { if (!UI.sel || UI.mode || !inst(UI.sel)) return ''; return `<div class="detpop" data-act="detclose"><div class="detbox" data-act="noop" role="dialog" aria-label="Card details"><button class="sm detx" data-act="detclose" aria-label="Close">✕ Close</button>${detailHTML()}</div></div>`; }
function logHTML() {
  const e = Object.values(GAME.log?.e || {}).sort((a, b) => b[0] - a[0]).slice(0, 150);
  return `<div class="log"><div class="lhead"><b>Log &amp; chat</b><span class="sp"></span><button class="sm" data-act="logonly" title="Show only chat messages" aria-pressed="${UI.chatOnly ? 'true' : 'false'}">${UI.chatOnly ? 'Showing chat only' : 'Show chat only'}</button></div>
  <div class="lines" aria-live="polite">${e.filter(x => !UI.chatOnly || x[3]).map(logLine).join('') || '<span class="muted">Nothing yet.</span>'}</div>
  <form class="row" data-act="chatf"><input id="chat" placeholder="Type a message, then press Enter" style="flex:1" autocomplete="off" aria-label="Chat message"><button>Send</button></form></div>`;
}
// ---- View settings (saved on this device) and the page menu ----
const VS_DEF = { autoEnd: true, ui: 1, light: false, hc: false, roomy: false, compact: false, motion: 'system', wall: true, log: true };
const VS = { ...VS_DEF, ...ls.get('ts-view', {}) };
function applyView() {
  const b = document.body.classList; document.documentElement.style.setProperty('--ui', String(VS.ui));
  b.toggle('light', !!VS.light); b.toggle('hc', !!VS.hc); b.toggle('roomy', !!VS.roomy); b.toggle('compact', !!VS.compact); b.toggle('nowall', !VS.wall); b.toggle('nolog', !VS.log);
  b.toggle('calm', VS.motion === 'reduce' || (VS.motion === 'system' && matchMedia('(prefers-reduced-motion: reduce)').matches));
}
function saveVS() { ls.set('ts-view', VS); applyView(); }
const MOTION = { system: 'Follow system', reduce: 'Reduced', full: 'Full' };
function menuHTML() {
  const tg = (k, t) => `<button data-act="vstog" data-k="${k}" class="${VS[k] ? 'on' : ''}" aria-pressed="${VS[k] ? 'true' : 'false'}">${t}: ${VS[k] ? 'on' : 'off'}</button>`;
  const inGame = VIEW === 'table' && GAME;
  return `<div class="menu"><h3>Menu</h3>
  ${inGame ? `<h4>This table</h4><div class="mrow">${GAME.net && NET.code ? '<button data-act="copylink">Copy invite link</button>' : ''}<button data-act="vstog" data-k="log" class="${VS.log ? 'on' : ''}">Log &amp; chat: ${VS.log ? 'shown' : 'hidden'}</button><button data-act="tokens">Tokens</button>${GAME.local ? '<button data-act="undo">Undo</button>' : ''}<button data-act="leave">Leave table</button></div>` : ''}
  <h4>Go to</h4><div class="mrow">${[['play', 'Play'], ['solo', 'Playtester'], ['decks', 'My Decks'], ['cards', 'Cards'], ['rules', 'Rules']].map(([k, t]) => `<button data-act="mnav" data-nav="${k}">${t}</button>`).join('')}</div>
  <h4>View</h4>
  <label class="sl">Text size <input type="range" id="vs-ui" min="0.85" max="1.5" step="0.05" value="${VS.ui}" aria-label="Text size"><span id="vs-uiv">${Math.round(VS.ui * 100)}%</span></label>
  <div class="mrow">${tg('light', 'Soft light theme')}${tg('hc', 'High contrast')}${tg('roomy', 'Wider text spacing')}${tg('compact', 'Compact mode')}${tg('wall', 'Card art wallpaper')}<button data-act="vsautoend" class="${VS.autoEnd !== false ? 'on' : ''}">Auto end turn after an action: ${VS.autoEnd !== false ? 'on' : 'off'}</button>
  <button data-act="arttoggle" id="artbtn2">${UI.art ? 'Card art: on' : 'Card art: off'}</button>
  <button data-act="vsmotion">Motion: ${MOTION[VS.motion]}</button><button data-act="vsreset">Reset to default</button></div>
  <p class="muted">Motion “Follow system” uses your device’s reduced-motion setting; Reduced swaps glows and animations for still outlines. Browser zoom (Ctrl and + or −) also works. These settings are saved on this device.</p>
  <h4>Help</h4><div class="mrow"><button data-act="mhelp">How it works</button></div></div>`;
}
function openMenu() { modal(menuHTML()); }
function helpHTML() {
  return `<h3>How it works</h3><ul class="rules">
  <li><b>Play</b>: open a table and send the invite link. Up to 4 players sit. The host can fill empty seats with AI bots and pick their decks.</li>
  <li><b>Playtester</b>: play alone against 1 to 3 AI bots, or act for every seat yourself.</li>
  <li><b>My Decks</b>: import a deck from a SWUDB link or JSON. Decks are saved on this device.</li>
  <li>On your turn, take one action: play a card, attack, use an ability, or take a counter (Initiative, Blast, Plan). Click a card to read it and see what it can do.</li>
  <li>⚡ prompts ask you to pick targets for card abilities. Glows show valid targets: green = valid, amber = ability target, red = defender, blue = source. With reduced motion they are still outlines.</li>
  <li>The <b>Log &amp; chat</b> shows each event with an icon and a word (⚔ Attack, 💥 Damage, ✚ Heal, ☠ Defeat, ▣ Played…), and each player has a shape and colour (◆ ▲ ● ■). Chat messages have a blue background.</li></ul>`;
}
function detailHTML() {
  const iid = UI.sel; const x = iid && inst(iid);
  if (!x) return `<p class="muted">Click a card to read it and act on it. ${GAME.local ? 'You can act for every seat in the Playtester.' : ''}</p>`;
  const d = def(x), sid = iid.split('-')[0], isMine = mine(sid) || mine(x.ctrl) || GAME.local, s = ['ground', 'space', 'base', 'leader'].includes(x.z) ? stats(iid) : null;
  const hiddenHand = x.z === 'hand' && !seen(sid) && !GAME.local; if (hiddenHand) return '<p class="muted">That card is in someone’s hand.</p>';
  const resHidden = (x.z === 'resource' || x.z === 'deck') && !seen(sid) && !GAME.local; if (resHidden) return '<p class="muted">Face-down card.</p>';
  let h = cardDetailHTML(d.front ? d : (x.tok ? { ...d, t: 'Token Unit' } : d), x);
  h += `<div class="muted">Owner: ${esc(seatName(sid))}${x.ctrl ? ' · controlled by ' + esc(seatName(x.ctrl)) : ''} · in ${esc(x.z === 'up' ? 'play (upgrade)' : x.z)}</div>`;
  const B = (a, t, extra = '') => `<button class="sm" data-act="${a}" ${extra}>${t}</button>`;
  const ctl = (lab, k, v) => `<span class="ctl">${lab}<button class="sm" data-act="adj" data-k="${k}" data-v="-1">−</button><b>${esc(v || 0)}</b><button class="sm" data-act="adj" data-k="${k}" data-v="1">+</button></span>`;
  const a = [];
  if (x.z === 'hand') { const pen = penalty(sid, d), di = discInfo(sid, d, iid); const cost = costOf(sid, d, iid); if (di.n) a.push(`<span class="ok">Cost reduced: ${esc(di.why.join(' · '))}</span>`); a.push(`<span class="ctl">Pay<button class="sm" data-act="payadj" data-v="-1">−</button><b id="pay">${cost}</b><button class="sm" data-act="payadj" data-v="1">+</button></span>`, B('play', `Play${pen ? ' (incl. +' + pen + ' aspect)' : ''}`), ...(exploitN(sid, d, iid) && ctlUnits(sid).some(u => !isLdrU(u.iid, u.x)) ? [B('exploit', `Play with Exploit ${exploitN(sid, d, iid)}`)] : []), ...(altDiscAs(d) ? [B('altdisc', `Play by discarding a ${esc(altDiscAs(d).join('/'))} card`, altDiscIds(sid, iid).length ? '' : 'disabled title="No matching card in your hand"')] : []), ...(pilotInfo(d) ? [B('pilot', `Play as pilot (${pilotCost(sid, d)})`, pilotTargets(sid).length ? '' : 'disabled title="No friendly vehicle without a pilot"')] : []), B('to-resource', 'Resource'), B('to-discard', 'Discard'), B('to-deck', 'Top of deck'), B('to-deckb', 'Bottom of deck'), B('to-ground', 'Put in ground'), B('to-space', 'Put in space')); }
  if (x.z === 'leader') { a.push(B('exh', x.ex ? 'Ready' : 'Exhaust (use action)')); if (!x.epic && !BY[x.c]?.b?.as) a.push(B('deploy', `Deploy as unit (${BY[x.c]?.b?.c ?? '?'} resources)`)); const lp = leaderPilot(BY[x.c]); if (lp && (lp.kind === 'action' ? !x.ex : !x.epic)) a.push(B('ldpilot', lp.kind === 'epic' ? `Deploy as pilot upgrade on a vehicle (${lp.need} resources)` : `Attach as pilot on a vehicle (pay ${lp.cost}, exhaust)`, pilotTargets(sid).length ? '' : 'disabled title="No friendly vehicle without a pilot"')); if (x.epic) a.push('<span class="muted">Epic action used</span>'); }
  if (['ground', 'space'].includes(x.z)) {
    a.push(B('exh', x.ex ? 'Ready' : 'Exhaust'), B('attack', 'Attack…', x.ex ? 'disabled' : ''), ctl('Damage', 'd', x.d), ctl('Shield', 'sh', x.sh), ctl('Exp', 'xp', x.xp), ctl('Power', 'mp', x.mp), ctl('HP', 'mh', x.mh), B('defeat', 'Defeat'), B('to-hand', 'Return to hand'), B('to-deck', 'Top of deck'), B('to-deckb', 'Bottom of deck'), B('capture', 'Captured by…'), B(x.z === 'ground' ? 'to-space' : 'to-ground', x.z === 'ground' ? 'Move to space' : 'Move to ground'));
    if (!x.tok) a.push(B('to-resource', 'Resource it'));
    a.push(`<span class="ctl">Give control to <select id="ctrlto">${order().filter(o => o !== ctrlOf({ sid, x })).map(o => `<option value="${o}">${esc(seatName(o))}</option>`).join('')}</select>${B('control', 'Give')}</span>`);
    if (s) h += `<div><b>Now ${s.p} power · ${s.rem}/${s.h} HP left</b></div>`;
    if (s?.aura?.length) h += `<div class="cond">🌀 Lasting effects: ${esc(s.aura.join(' · '))}</div>`;
  }
  if (x.z === 'up') a.push(ctl('Power bonus', 'mp', x.mp), ctl('HP bonus', 'mh', x.mh), B('to-discard', 'Defeat (discard)'), B('to-hand', 'Return to hand'), B('reattach', 'Move to another unit'));
  if (x.z === 'captured') { h += `<div><b>⛓ Captured, face down under ${esc(cname(x.at))}.</b> It stays out of play until it’s rescued, or until that unit leaves play.</div>`; a.push(B('rescue', 'Rescue'), B('to-discard', 'Discard')); }
  if (x.z === 'base') { a.push(ctl('Damage', 'd', x.d), B('heal5', 'Heal 5'), B('dmg5', '5 damage')); }
  if (x.z === 'resource') for (const o of resPlays(iid)) a.push(`<button class="sm pri" data-act="resplay" data-m="${o.mode}">▶ Play with ${esc(o.label)} (${o.cost})</button>`);
  const ha = homeArena(x), toArena = ha ? [B('to-' + ha, `Play to ${ha}`)] : [];
  if (x.z === 'resource') a.push(B('exh', x.ex ? 'Ready' : 'Exhaust'), B('to-hand', 'To hand (Smuggle)'), B('to-discard', 'Discard'), ...toArena);
  if (x.z === 'discard') { const vw = GAME.local ? GAME.meta.active : GAME.view; for (const [lid, q] of Object.entries(GAME.meta?.lplay || {})) if (q && q.card === iid && q.A === vw && q.k === phaseKey()) a.push(`<button class="sm pri" data-act="lplay" data-l="${esc(lid)}">▶ Play (${esc(q.sn)}, ${lplayCost(q)})</button>`); }
  if (x.z === 'discard') a.push(B('to-hand', 'To hand'), B('to-deck', 'Top of deck'), B('to-deckb', 'Bottom of deck'), ...toArena, B('to-resource', 'Resource'));
  if (x.z === 'deck') a.push(B('to-hand', 'To hand'), B('to-discard', 'Discard'), ...toArena, B('to-resource', 'Resource'), B('to-deckb', 'Bottom of deck'));
  if (['ground', 'space', 'leader', 'base', 'up'].includes(x.z) && GAME.meta?.status === 'playing') {
    const holder = x.z === 'up' && !x.pil ? x.at : iid; const acts = x.z === 'up' && !x.pil ? actionsOf(holder).filter(q => q.src === iid) : actionsOf(iid);
    const actor = ctrlOf({ sid: holder.split('-')[0], x: inst(holder) || x });
    if (acts.length) h += `<div class="acts actab">${acts.map(q => { const why = actionBlock(actor, q); return `<button class="sm${why ? '' : ' pri'}" data-act="useact" data-h="${esc(holder)}" data-n="${q.idx}" ${why ? `disabled title="${esc(why)}"` : ''}>⚡ Action [${esc(q.label)}]</button><span class="muted acttx">${icons(q.body)}${why ? ` — ${esc(why)}` : ''}</span>`; }).join('<br>')}</div>`;
  }
  if (!isMine && !['ground', 'space', 'base', 'up', 'captured'].includes(x.z)) return h;
  return h + `<div class="acts">${a.join('')}</div>`;
}

// ----- modals -----
function modal(html) { const m = $('#modal'); m.innerHTML = `<div class="box">${html}<div class="row"><button data-act="mclose">Close</button></div></div>`; m.hidden = false; }
function mclose() { $('#modal').hidden = true; $('#modal').innerHTML = ''; $('#modal').classList.remove('atk'); if (UI.atk) { UI.atk = null; decorate(); } }
function listModal(title, sid, ids, acts, note = '') {
  modal(`<h3>${esc(title)}</h3>${note ? `<p class="muted">${esc(note)}</p>` : ''}<div class="mlist">${ids.map(i => { const d = def(inst(i)); return `<div class="it"><span><span class="ic">${esc(d.c ?? '')}</span> <b>${esc(d.n)}</b>${d.s ? ', ' + esc(d.s) : ''} <span class="muted">${esc(d.t)}</span></span><span class="row">${title === 'Resources' ? resPlays(i).map(o => `<button class="sm pri" data-act="m-resplay" data-m="${o.mode}" data-i="${esc(i)}">▶ Play with ${esc(o.label)} (${o.cost})</button>`).join('') : ''}${acts.map(([a, t]) => `<button class="sm" data-act="m-${a}" data-i="${esc(i)}">${t}</button>`).join('')}<button class="sm" data-act="m-show" data-i="${esc(i)}">Read</button></span></div>`; }).join('') || '<p class="muted">Nothing here.</p>'}</div>`);
}
function deckModal(sid) {
  const mineS = seen(sid);
  if (!mineS) return modal(`<h3>${esc(seatName(sid))}’s deck</h3><p>${(GAME.seats[sid].deck || []).length} cards.</p><div class="row"><button data-act="m-mill" data-s="${sid}">Discard top card</button></div>`);
  modal(`<h3>Deck (${(GAME.seats[sid].deck || []).length})</h3><div class="row"><button class="pri" data-act="m-draw" data-s="${sid}">Draw 1</button><button data-act="m-drawn" data-s="${sid}">Draw…</button><input id="nn" type="number" min="1" max="20" value="2" style="width:70px"><button data-act="m-look" data-s="${sid}">Look at top N</button><button data-act="m-search" data-s="${sid}">Search deck</button><button data-act="m-shuffle" data-s="${sid}">Shuffle</button><button data-act="m-mill" data-s="${sid}">Discard top card</button><button data-act="m-restop" data-s="${sid}">Resource top card</button></div>`);
}
const PILE_ACTS = [['hand', 'Hand'], ['ground', 'Ground'], ['space', 'Space'], ['resource', 'Resource'], ['discard', 'Discard'], ['top', 'Top'], ['bottom', 'Bottom']];
function planModal(sid, drawn) {
  if (!mine(sid)) return;
  setTimeout(() => listModal('Plan: put 1 card from your hand on the bottom of your deck', sid, zoneList(sid, 'hand'), [['planbot', 'Put on bottom']], drawn ? `You drew ${cname(drawn)}.` : ''), 60);
}
function tokenModal() {
  const v = GAME.view; if (!v) return;
  modal(`<h3>Tokens and counters for ${esc(seatName(v))}</h3><div class="row"><label>How many<input id="tn" type="number" min="1" max="10" value="1" style="width:80px"></label><label class="row" style="display:flex"><input id="tex" type="checkbox" checked> enters exhausted</label></div>
  <div class="row">${Object.entries(TOKENS).map(([k, t]) => `<button data-act="m-tok" data-k="${k}">${esc(t.n)} ${t.p}/${t.h} ${esc(t.ar[0])}</button>`).join('')}</div>
  <div class="row"><input id="tcn" placeholder="Custom token name" value="Mandalorian"><input id="tcp" type="number" value="2" style="width:70px" aria-label="Power"><input id="tch" type="number" value="2" style="width:70px" aria-label="HP"><select id="tca"><option>Ground</option><option>Space</option></select><button data-act="m-tokc">Create custom</button></div>
  <div class="row"><button data-act="m-force">${GAME.seats[v].force ? 'Lose' : 'Gain'} the Force</button><span class="ctl">Credits<button class="sm" data-act="m-cred" data-v="-1">−</button><b>${esc(GAME.seats[v].credits || 0)}</b><button class="sm" data-act="m-cred" data-v="1">+</button></span></div>`);
}
function whyIllegal(a, t) {
  const ax = inst(a), tx = inst(t), ad = def(ax), me = ctrlOf({ sid: a.split('-')[0], x: ax });
  const tsid = tx.z === 'base' ? t.split('-')[0] : ctrlOf({ sid: t.split('-')[0], x: tx });
  if (tsid === me) return 'That card is yours.';
  { const why = pvAtkWhy(a, t); if (why) return why + '.'; }
  if (tx.z !== 'base' && !pvArenas(a, ax.z).includes(tx.z)) return `Units can only attack units in the same arena (${ax.z}) or a base.`;
  if (tx.z !== 'base' && hiddenNow(tx)) return `${cname(t)} has Hidden and can’t be attacked this round.`;
  const sent = unitsOf(tsid).filter(u => pvArenas(a, ax.z).includes(u.x.z) && !hiddenNow(u.x) && hasKw(def(u.x), 'Sentinel'));
  if (sent.length && !(hasKw(ad, 'Saboteur') && !pvCondemned(a))) return `Sentinel: ${sent.map(u => cname(u.iid)).join(', ')} must be attacked first in the ${ax.z} arena.`;
  return null;
}
function attackModal(a, t) {
  UI.atk = { a, t };
  const ax = inst(a), ad = def(ax), tx = inst(t), tbase = tx.z === 'base'; const st = tbase ? null : stats(t);
  const sim = simAttack(a, t), sa = stats(a); const ab = UI.atkBonus && UI.atkBonus.a === a ? UI.atkBonus : null; if (ab) sim.ap += ab.p;
  const condm = pvCondemned(a), raid = condm ? 0 : kwNum(ad, 'Raid', a), grit = hasKw(ad, 'Grit') ? ax.d || 0 : 0, restore = (condm ? 0 : kwNum(ad, 'Restore')) + (UI.atkBonus?.a === a ? UI.atkBonus.rs || 0 : 0), sab = (hasKw(ad, 'Saboteur') && !condm) || (UI.atkBonus?.a === a && UI.atkBonus.sab);
  const ow = (sim.ow || (!tbase && !!ab?.ow)) && !sim.cb?.noow, bad = whyIllegal(a, t), never = !!pvAtkWhy(a, t), t2s = pvT2(a, t);
  const lines = [`Power ${sa.p}`];
  if (raid) lines.push(`Raid ${raid}: +${raid} power for this attack`);
  if (ab) lines.push(`Action bonus for this attack:${ab.p ? ` +${ab.p}/+0` : ''}${ab.ow ? ' Overwhelm' : ''}${ab.sab ? ' Saboteur' : ''}${ab.rs ? ` Restore ${ab.rs}` : ''}`);
  for (const n of sim.cb?.notes || []) lines.push(n);
  if (sim.cb?.af) lines.push(`${cname(a)} deals its combat damage first`); else if (sim.cb?.df) lines.push(`${cname(t)} deals its combat damage first`);
  if (grit) lines.push(`Grit: power includes +${grit} for its damage`);
  if (restore) lines.push(`Restore ${restore}: heals your base by ${restore}`);
  if (sab) lines.push(`Saboteur: ignores Sentinel${!tbase && tx.sh ? ' and defeats the defender’s Shields' : ''}`);
  if (ow) lines.push('Overwhelm: excess damage goes to the defender’s base');
  for (const ab of timedAbilities(a, 'On Attack')) lines.push(`⚡ On Attack (${ab.n}): ${ab.body} — you’ll be prompted before damage`);
  if (!tbase) for (const ab of timedAbilities(t, 'On Defense')) lines.push(`⚡ On Defense (${ab.n}): ${ab.body}`);
  if (!tbase && tx.sh && !sab) lines.push(`Defender has ${tx.sh} Shield${tx.sh > 1 ? 's' : ''}: the first damage is prevented`);
  const tgrit = !tbase && hasKw(def(tx), 'Grit') && tx.d ? ` (incl. Grit +${tx.d})` : '';
  modal(`<h3>${esc(cname(a))} attacks ${tbase ? esc(seatName(t.split('-')[0])) + '’s base' : esc(cname(t))}</h3>
  ${bad ? `<p class="warn" id="atkwarn">⚠ ${esc(bad)}</p>` : ''}
  <ul class="kwl">${lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>
  <div class="row"><label>Attacker deals<input id="ap" type="number" value="${sim.ap}" style="width:90px"></label>${tbase ? '' : `<label>Defender deals back${esc(tgrit)}<input id="dp" type="number" value="${sim.dp}" style="width:90px"></label><label class="row" style="display:flex"><input id="ow" type="checkbox" ${ow ? 'checked' : ''}> Overwhelm</label>`}</div>
  <div class="row">${restore ? `<label>Restore (heal your base)<input id="rs" type="number" value="${restore}" style="width:70px"></label>` : ''}${!tbase && sab ? `<label class="row" style="display:flex"><input id="sab" type="checkbox" ${tx.sh ? 'checked' : ''}> Saboteur: defeat Shields</label>` : ''}${sim.cb?.dfMay ? `<label class="row" style="display:flex"><input id="dfi" type="checkbox"> The defender deals its combat damage first</label>` : ''}${t2s.length ? `<label>Also attack<select id="t2"><option value="">No second unit</option>${t2s.map(i => `<option value="${esc(i)}">${esc(cname(i))} (${stats(i).p}/${stats(i).rem})</option>`).join('')}</select></label>` : ''}</div>
  <p class="muted">Numbers are filled in from the keywords. Adjust them for other card text before resolving.</p>
  <div class="row"><button class="pri" data-act="m-resolve" data-a="${esc(a)}" data-t="${esc(t)}"${never ? ' disabled' : ''}>${never ? 'Can’t attack' : bad ? 'Attack anyway' : 'Resolve attack'}</button></div>`); $('#modal').classList.add('atk'); decorate();
}
function humanAttack(a, t, ap, dp, ow, rs, sab, more) { startAttack(a, t, { ap, dp, ow, rs, sab, ...(more || {}) }); }

// ---------- trigger prompt, glow and attack arrow ----------
// "Deal 3 damage … If <condition>, you may deal 5 damage to that unit instead." → pick the number before reading
function insteadRw(body, sid, src) { body = String(body || '').replace(/attack with (her|him|it)\.\s*During this attack, (?:she|he|it) deals (?:its )?combat damage before the defending unit\.?/i, 'attack with $1, dealing combat damage first.'); { const o = String(body || '').match(/^\s*If ([^,]+), ([^.]+\.)\s*Otherwise, ([^.]+\.)\s*$/i); if (o) { let ok = false; try { ok = evalCond(sid, o[1], src) === true; } catch { } const t = ok ? o[2] : o[3]; return t.charAt(0).toUpperCase() + t.slice(1); } } const m = String(body || '').match(/^([\s\S]*?\b)(\d+)( (?:damage|Advantage tokens?|Experience tokens?)\b[^.]*)\.\s*If ([^,]+), (?:you may )?(?:deal|give) (\d+) (?:damage|Advantage tokens?|Experience tokens?)(?: to (?:that unit|it|that unit))? instead\.?\s*$/i); if (!m) return body; let ok = false; try { ok = evalCond(sid, m[4], src) === true; } catch { } return `${m[1]}${ok ? m[5] : m[2]}${m[3]}.`; }
// "If attached unit is a Mandalorian, give a Shield token to it": "it" is the attached unit; "If combat damage was dealt to this unit, … to it": this unit
function itOf(tr) { const x = tr.src && inst(tr.src); if (!x) return null; const b = String(tr.body || ''); if (/\battached unit\b/i.test(b)) return x.z === 'up' ? x.at : inPlayU(tr.src) ? tr.src : null; if (/\bthis unit\b/i.test(b) && inPlayU(tr.src)) return tr.src; return null; }
function trigFx(tr) { if (tr.fx) return { ...tr.fx }; CREF = tr.cref || null; const cd = applyConditions(insteadRw(tr.body, tr.s, tr.src), tr.s, tr.src); if (cd.none) return { k: 'none', note: cd.note }; const e = readFx(cd.body.replace(/^You may /i, '')); if (e) { e.srcCtl = tr.srcCtl; e.cnote = cd.note; if (e.ref && !e.refT) { const r = tr.cref && inst(tr.cref) ? tr.cref : itOf(tr); if (r) e.refT = r; } if (e.nfn === 'drawn') e.n = drawnThisPhase(tr.s); if (e.nfn === 'cnt' || e.nq) e.n = countOf(e.nq, tr.srcCtl || tr.s, tr.src, null) ?? 0; if (e.nfn === 'pertr') e.n = (e.per || 1) * ctlUnits(tr.s).filter(u => hasTraitW(def(u.x), e.ptr)).length; } return e; }
const trigCtx = id => UI.mode?.kind === 'trig' && UI.mode.id === id ? UI.mode : {};
function canResolve(tr) { return GAME.local || tr.s === GAME.view; }
function annHTML() { const a = GAME.meta.ann; return a ? `<div class="ann"><span>📣 ${esc(a.text)}</span><button class="sm" data-act="ann-ok">OK</button></div>` : ''; }
function trigHTML() {
  const ps = pendingTrigs(); if (!ps.length) return '';
  const tr = ps[0], e = trigFx(tr), me = canResolve(tr); const tg = e ? fxTargets(e, tr.s, tr.src) : []; const cx = trigCtx(tr.id);
  const B = (a, t, x = '') => { const pri = x.includes('class="pri sm"'); return `<button class="sm${pri ? ' pri' : ''}" data-act="${a}" data-id="${esc(tr.id)}" ${x.replace('class="pri sm"', '')}>${t}</button>`; };
  let btn = '';
  if (me) {
    if (tr.lab === 'Ambush') { const ok = inst(tr.src) && targets(tr.src).some(t => inst(t)?.z !== 'base' || pvAmbBase(pvCtl(tr.src))); btn = B('trig-amb', 'Ready it and attack', ok ? 'class="pri sm"' : `disabled title="${esc((inst(tr.src) && pvAtkWhy(tr.src)) || 'There is no enemy unit it can attack')}"`); }
    else if (e?.k === 'decide2') btn = e.opts.map((o, i) => B('trig-opt', esc(o.label), `data-o="${i}"${i === 0 ? ' class="pri sm"' : ''}`)).join('');
    else if (e?.k === 'arena') btn = B('trig-arena', '⛰️ Ground arena', 'data-z="ground" class="pri sm"') + B('trig-arena', '🚀 Space arena', 'data-z="space" class="pri sm"');
    else if (e?.k === 'choose') { const left = chooseLeft(e, tr); btn = `<span class="muted">${e.n > 1 && !(tr.done || []).length ? `Choose ${e.n === 2 ? 'two' : e.n}, one at a time:` : 'Choose:'}</span>` + e.opts.map((o, i) => B('trig-ch', icons(o), `data-o="${i}"${left.includes(i) ? ' class="pri sm"' : ' disabled title="Already chosen"'}`)).join(''); }
    else if (e?.k === 'ifeach') btn = B('trig-ifeach', `Apply each part you qualify for (${e.opts.filter(o => evalControl(tr.s, 'a ' + o.cond.replace(/^an?(?:\s+|(?=\{))/i, ''), tr.src) === true).length} of ${e.opts.length})`, 'class="pri sm"');
    else if (e?.k === 'players') { const sel = UI.psel?.id === tr.id ? UI.psel.l : []; const need = e.n === 'any' ? null : Math.min(e.n, live().length);
      btn = `<span class="muted">${need ? `Choose ${need} player${need > 1 ? 's' : ''}` : 'Choose any number of players'} (they each ${esc(plLabel(e.cl))}):</span>` + live().map(o => B('trig-ptog', (sel.includes(o) ? '✓ ' : '') + esc(seatName(o)) + (o === tr.s ? ' (you)' : ''), `data-o="${esc(o)}"${sel.includes(o) ? ' class="pri sm"' : ''}`)).join('') + B('trig-pgo', `Confirm ${sel.length ? sel.map(seatName).join(' + ') : ''}`, (need ? sel.length === need : true) ? 'class="pri sm"' : `disabled title="Pick ${need} players first"`); }
    else if (e?.k === 'topplay2') btn = B('trig-top', 'Play it', 'data-o="play" class="pri sm"') + (e.nodisc ? '' : B('trig-top', 'Discard it', 'data-o="discard"')) + B('trig-top', 'Leave it on top', 'data-o="leave"');
    else if (e?.k === 'pickbase') btn = `<span class="muted">Choose a base:</span>` + live().map(o => { const b = baseOf(o); return b ? B('trig-pbase', `${esc(seatName(o))}’s base (${esc(Math.max(0, def(inst(b)).h - (inst(b).d || 0)))} HP)`, `data-b="${esc(b)}" class="pri sm"`) : ''; }).join('');
    else if (e?.k === 'pickseat') btn = e.seats.map(o => B('trig-seat', esc(seatName(o)) + (o === tr.s ? ' (you)' : ''), `data-o="${esc(o)}"`)).join('');
    else if (e?.k === 'pickopp') btn = e.opps.map(o => B('trig-opp', `Ask ${esc(seatName(o))}`, `data-o="${esc(o)}"`)).join('');
    else if (e?.k === 'payorret') { const ok = readyPay(e.srcCtl || tr.s).length >= e.n; btn = B('trig-yes', `Yes: pay ${e.n} (exhaust ${e.n > 1 ? e.n + ' resources' : 'a resource'})`, ok ? 'class="pri sm"' : 'disabled title="No ready resource"') + B('trig-no', 'No: return it to your hand'); }
    else if (e?.k === 'namepick' && e.mode === 'trait') { if (!document.getElementById('traitnames')) { const dl = document.createElement('datalist'); dl.id = 'traitnames'; dl.innerHTML = allTraits().map(n => `<option value="${esc(n)}">`).join(''); document.body.appendChild(dl); } btn = `<input class="nmin" id="nm-${esc(tr.id)}" list="traitnames" placeholder="Type a trait" style="min-width:180px">` + B('trig-name', 'Name it', 'class="pri sm"') + B('trig-name-ai', 'Suggest'); }
    else if (e?.k === 'namepick') { if (!document.getElementById('cardnames')) { const dl = document.createElement('datalist'); dl.id = 'cardnames'; dl.innerHTML = allNames().map(n => `<option value="${esc(n)}">`).join(''); document.body.appendChild(dl); } btn = `<input class="nmin" id="nm-${esc(tr.id)}" list="cardnames" placeholder="Type a card name" style="min-width:220px">` + B('trig-name', 'Name it', 'class="pri sm"') + B('trig-name-ai', 'Suggest'); }
    else if (e?.k === 'asknum') btn = (e.opts || []).map(n => B('trig-num', esc(String(e.lab?.[n] ?? n)), `data-o="${n}"`)).join('');
    else if (e?.k === 'ask2') btn = B('trig-yes', esc(e.yl || 'Yes'), 'class="pri sm"') + B('trig-no', esc(e.nl || 'No'));
    else if (e?.k === 'omayask') { const q = GAME.meta.omay?.[e.id]; btn = B('trig-yes', `Yes: heal ${q?.heal ?? ''} from my base`, 'class="pri sm"') + B('trig-no', 'No'); }
    else if (e?.k === 'attackwith' && e.att) btn = tg.length ? B('trig-go1', `Yes: attack with ${esc(cname(tg[0]))}${e.firstIf && (def(inst(tg[0])).n || '').toLowerCase() === e.firstIf.toLowerCase() ? ' (deals its combat damage first)' : ''}`, `data-u="${esc(tg[0])}" class="pri sm"`) : `<span class="muted">The attached unit can’t attack (it’s exhausted)</span>`;
    else if (e?.k === 'indasg') { const cur = UI.ind?.id === tr.id ? UI.ind.a : {}, sum = Object.values(cur).reduce((x, y) => x + y, 0);
      btn = `<span class="muted">Assigned ${sum} of ${e.n}:</span>` + indTargets(e.o, e.by).map(i => { const isB = inst(i)?.z === 'base', k = cur[i] || 0, cap = indCap(i); return B('trig-ind', `${isB ? '🏠 Base' : esc(cname(i))} +1${k ? ` (${k})` : ''}${isB ? '' : ` · ${cap} HP left`}`, `data-u="${esc(i)}"${sum >= e.n || k >= cap ? ' disabled' : ''}`); }).join('')
        + B('trig-indr', 'Reset') + B('trig-inda', 'Auto-assign') + B('trig-indok', `Confirm`, sum === e.n ? 'class="pri sm"' : 'disabled'); }
    else if (e?.k === 'divasg') { const cur = UI.div?.id === tr.id ? UI.div.a : {}, sum = Object.values(cur).reduce((x, y) => x + y, 0), nx = e.slots ? e.slots[Object.values(cur).filter(Boolean).length] : null;
      btn = `<span class="muted">${e.heal ? 'Healed' : 'Assigned'} ${sum} of ${e.upTo ? 'up to ' : ''}${e.n}:</span>` + (e.ts || []).filter(i => inst(i)).map(i => { const x = inst(i), isB = x.z === 'base', k = cur[i] || 0, own = isB ? i.split('-')[0] === tr.s : ctrlOf({ sid: i.split('-')[0], x }) === tr.s; const dis = e.slots ? (k || nx == null) : (sum >= e.n || (e.heal && k >= (x.d || 0)));
        return B('trig-div', `${isB ? '🏠 ' + esc(seatName(i.split('-')[0])) + ' base' : esc(cname(i))}${own && !isB ? ' (yours)' : ''} ${e.slots ? (k ? `(${k})` : nx != null ? `+${nx}` : '') : `+1${k ? ` (${k})` : ''}`}${e.heal ? ` · ${x.d || 0} damage` : ` · ${stats(i).rem} HP left${x.sh ? ', Shield' : ''}`}`, `data-u="${esc(i)}"${dis ? ' disabled' : ''}`); }).join('')
        + B('trig-divr', 'Reset') + B('trig-diva', 'Auto-assign') + B('trig-divok', sum || !(e.upTo || e.may) ? 'Confirm' : 'Skip', divOk(e, cur) ? 'class="pri sm"' : 'disabled'); }
    else if (e?.k === 'aspbuff') btn = `<span class="muted">Choose an aspect:</span>` + Object.values(ASPI).map(a => B('trig-asp', esc(a), `data-o="${a}"`)).join('');
    else if (e?.k === 'topbot2') btn = B('trig-yes', 'Top of my deck', 'class="pri sm"') + B('trig-no', 'Bottom of my deck');
    else if (e?.k === 'lukeno') btn = B('trig-yes', 'Yes: keep him in the ground arena (exhausted)', 'class="pri sm"') + B('trig-no', 'No: put him in the discard pile');
    else if (e?.k === 'hammer') btn = B('trig-yes', `Yes: +${e.ap}/+0, then defeat it after the attack`, 'class="pri sm"') + B('trig-no', 'No');
    else if (e?.k === 'choicedmg2') btn = B('trig-yes', `Deal ${e.n} damage to ${esc(cname(e.t))}`, 'class="pri sm"') + B('trig-no', `Decline (${esc(seatName(e.actor))} draws ${e.m})`);
    else if (e?.k === 'moveup') btn = B('trig-move', 'Move an upgrade: drag it onto a glowing unit', moveSources(e, tr.s, tr.src).length ? 'class="pri sm"' : 'disabled title="No upgrade can move"');
    else if (e && (needsTarget(e) || (e.k === 'dmgbase' && (e.who === 'a' || (e.who === 'an enemy' && opps(tr.s).length > 1))))) btn = tg.length === 1 && e.k !== 'capture' && tr.lab !== 'Ambush' ? B('trig-one', `Yes: ${esc(fxLabel(e))} → ${esc(cname(tg[0]))}`, 'class="pri sm"') : B('trig-pick', `Choose target: ${esc(fxLabel(e))}`, tg.length ? 'class="pri sm"' : 'disabled title="No valid target"');
    else if (e) btn = B('trig-apply', `Apply: ${esc(fxLabel(e))}${e.each ? ' (each)' : ''}`, 'class="pri sm"');
    const capt = e?.k === 'capture' ? capCaptor(e, tr.src, cx) : null;
    if (capt && UI.mode?.kind === 'trig') btn += `<span class="muted">Captor: ${esc(cname(capt))}${e.multi ? ` · picked ${(cx.picked || []).length}${e.multi.total ? ` (${(cx.picked || []).reduce((a, i) => a + Math.max(0, stats(i).rem), 0)}/${e.multi.total} HP)` : ''}` : ''}</span>`;
    if (e?.multi && capt && UI.mode?.kind === 'trig') btn += B('trig-capdone', `Capture ${(cx.picked || []).length} selected`, (cx.picked || []).length ? 'class="pri sm"' : 'disabled');
    if (!['divasg', 'namepick', 'ask2', 'asknum', 'aspbuff', 'topbot2', 'indasg', 'lukeno', 'payorret', 'omayask', 'hammer', 'choicedmg2', 'decide2', 'pickopp', 'pickseat', 'topplay2'].includes(e?.k) && !(e?.k === 'choose' && (tr.done || []).length)) btn += B('trig-done', 'Done (I resolved it by hand)') + B('trig-skip', /^You may|^If /i.test(tr.body) || tr.lab === 'Ambush' ? 'Skip (decline)' : 'Skip');
  } else btn = `<span class="muted">Waiting for ${esc(seatName(tr.s))} to resolve this…</span>`;
  return `<div class="trig"><div><b>⚡ ${esc(tr.n)} · ${esc(tr.lab)}</b>${tr.s !== GAME.view && GAME.local && !/decides$/.test(tr.lab) ? ` <span class="pill">${esc(seatName(tr.s))} decides</span>` : ''}${ps.length > 1 ? ` <span class="muted">(${ps.length - 1} more waiting)</span>` : ''}${GAME.meta.patk ? ' <span class="muted">· the attack’s damage waits for this</span>' : ''}</div>
  <div class="tx">${icons(fixWords(tr.body))}</div>${tr.note ? `<div class="warn">${esc(tr.note)}</div>` : ''}${e?.nfn === 'drawn' ? `<div class="muted">Cards drawn this phase: ${e.n}</div>` : ''}${e?.cnote || e?.note ? `<div class="cond">🔎 ${esc(e.cnote || e.note)}</div>` : ''}${me && e && !/^Done/.test(btn) && (/^If /i.test(tr.body)) ? '<div class="muted">Check the condition before applying.</div>' : ''}<div class="row">${btn}</div></div>`;
}
const GLOWS = ['glow-ok', 'glow-trig', 'glow-tgt', 'glow-src'];
function decorate() {
  if (VIEW !== 'table' || !GAME?.meta) { UI.curArrow = null; return drawArrow(); }
  document.querySelectorAll(GLOWS.map(g => '.' + g).join(',')).forEach(el => el.classList.remove(...GLOWS));
  const add = (iid, c) => { if (iid) document.querySelectorAll(`[data-i="${CSS.escape(iid)}"]`).forEach(el => el.classList.add(c)); };
  const md = UI.mode; let arrow = null; const now = Date.now();
  if (md?.kind === 'attack' && inst(md.iid)) { add(md.iid, 'glow-src'); targets(md.iid).filter(t => !md.noBase || inst(t)?.z !== 'base').forEach(t => add(t, 'glow-ok')); arrow = { a: md.iid, mouse: true }; }
  if (md?.kind === 'trig') { const tr = pendingTrigs().find(x => x.id === md.id); if (tr) { const fe = trigFx(tr); (md.opt != null ? decidePickTargets(fe.opts[md.opt], tr.s) : fxTargets(fe, tr.s, tr.src, md)).forEach(t => add(t, 'glow-trig')); add(tr.src, 'glow-src'); if (md.captor) add(md.captor, 'glow-src'); (md.picked || []).forEach(t => add(t, 'glow-tgt')); } }
  if (md?.kind === 'trigmove') { const tr = pendingTrigs().find(x => x.id === md.id); if (tr) { const e = trigFx(tr); add(tr.src, 'glow-src'); if (md.pick) { add(md.pick, 'glow-tgt'); moveDests(e, tr.s, md.pick, tr.src).forEach(t => add(t, 'glow-ok')); } else moveSources(e, tr.s, tr.src).forEach(t => add(t, 'glow-trig')); } }
  if (DRAG && UI.dragDests) UI.dragDests.forEach(t => add(t, 'glow-ok'));
  if (['pilot', 'ldpilot'].includes(md?.kind)) pilotTargets(md.iid.split('-')[0]).forEach(t => add(t, 'glow-ok'));
  if (md?.kind === 'attach') allCards().filter(o => (['ground', 'space'].includes(o.x.z) || (md.fort && o.x.z === 'base')) && (!md.only || md.only.includes(o.iid))).forEach(o => add(o.iid, 'glow-ok'));
  const pt = pendingTrigs()[0]; if (pt && !md && pt.src && inst(pt.src)) add(pt.src, 'glow-src');
  const fl = UI.arrow && UI.arrow.until > now ? UI.arrow : null; const pa = GAME.meta.patk || UI.atk || fl;
  if (pa && inst(pa.a) && inst(pa.t)) { add(pa.a, 'glow-src'); add(pa.t, 'glow-tgt'); arrow = { a: pa.a, t: pa.t }; }
  for (const h of GAME.meta.ann?.hl || []) add(h, 'glow-tgt');
  if (UI.flash && UI.flash.until > now) for (const [k, v] of Object.entries(UI.flash)) if (k !== 'until') add(k, v);
  const nxt = Math.min(fl ? fl.until : Infinity, UI.flash?.until > now ? UI.flash.until : Infinity); if (nxt < Infinity) setTimeout(schedule, nxt - now + 30);
  UI.curArrow = arrow; drawArrow();
}
function centerOf(iid) { const el = [...document.querySelectorAll(`[data-i="${CSS.escape(iid)}"]`)].find(e => e.classList.contains('cd')) || document.querySelector(`[data-i="${CSS.escape(iid)}"]`); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
function drawArrow() {
  let svg = document.getElementById('arrow');
  const ar = UI.curArrow; if (!ar) { if (svg) svg.innerHTML = ''; return; }
  if (!svg) { svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.id = 'arrow'; document.body.appendChild(svg); }
  const a = centerOf(ar.a); const b = ar.mouse ? (UI.mx != null ? { x: UI.mx, y: UI.my } : null) : centerOf(ar.t); if (!a || !b) { svg.innerHTML = ''; return; }
  const col = ar.mouse ? '#ffb020' : '#ff3b30';
  svg.innerHTML = `<defs><marker id="ah" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${col}"/></marker></defs>
  <line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#0008" stroke-width="9" stroke-linecap="round"/><line class="ant" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${col}" stroke-width="5" stroke-linecap="round" stroke-dasharray="14 8" marker-end="url(#ah)"/><circle cx="${a.x}" cy="${a.y}" r="7" fill="${col}"/>`;
}
document.addEventListener('mousemove', e => { if (UI.curArrow?.mouse) { UI.mx = e.clientX; UI.my = e.clientY; drawArrow(); } });
window.addEventListener('scroll', () => drawArrow(), { passive: true }); window.addEventListener('resize', () => drawArrow());

// ---------- events ----------
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act],[data-i],[data-nav]'); if (!el) return;
  if (el.dataset.nav) { if (GAME && VIEW === 'table' && !confirmLeave()) return; if (el.closest('#modal')) mclose(); closeGame(); VIEW = el.dataset.nav; try { history.replaceState(null, '', '#' + VIEW); } catch { } if (VIEW === 'play') watchLobbies(); render(); return; }
  const a = el.dataset.act;
  if (el.tagName === 'A') e.preventDefault();
  // table card clicks
  if (!e.target.closest('#hmenu')) hideHMenu(); else if (a) setTimeout(hideHMenu, 0);
  if (!a && el.dataset.i && GAME) { return clickCard(el.dataset.i, el); }
  if (a === 'chatf') return;
  try { await handle(a, el, e); } catch (err) { console.error(err); toast('Something went wrong: ' + (err?.message || err)); }
});
function confirmLeave() { return true; }
document.addEventListener('submit', e => { e.preventDefault(); if (e.target.dataset.act === 'chatf') { const i = $('#chat'); const t = i.value.trim(); if (t && GAME) { log(t, true); i.value = ''; } } });
function clickCard(iid, el) {
  if (iid.includes('~') && !['trig', 'trigmove'].includes(UI.mode?.kind)) iid = iid.split('~')[0];
  const x = inst(iid); if (!x) return;
  { const m = GAME.meta, sid = iid.split('-')[0], st = GAME.seats[sid]; if (!UI.mode && m.phase === 'regroup' && x.z === 'hand' && sid === GAME.view && mine(sid) && st && !st.regroup && st.rgDraw === m.round && st.rgRes !== m.round) { UI.rsel = (UI.rsel || []).includes(iid) ? [] : [iid]; return schedule(); } }
  { const m = GAME.meta, sid = iid.split('-')[0]; if (!UI.mode && m.phase === 'setup' && x.z === 'hand' && sid === GAME.view && mine(sid) && GAME.seats[sid]?.setup === 1) { const need = Math.max(0, 2 - resCount(sid).all); UI.rsel = (UI.rsel || []).filter(i => inst(i)?.z === 'hand'); if (UI.rsel.includes(iid)) UI.rsel = UI.rsel.filter(i => i !== iid); else if (need) { UI.rsel.push(iid); if (UI.rsel.length > need) UI.rsel.shift(); } else return toast('You already have 2 resources'); return schedule(); } }
  if (UI.mode) {
    const md = UI.mode;
    if (md.kind === 'attack' && md.noBase && x.z === 'base') { toast('This attack can’t target a base: pick an enemy unit'); return; }
    if (md.kind === 'attack' && iid !== md.iid && ['ground', 'space', 'base'].includes(x.z) && pvAtkWhy(md.iid, iid)) { toast(pvAtkWhy(md.iid, iid)); return; }
    if (md.kind === 'attack' && iid !== md.iid && (['ground', 'space', 'base'].includes(x.z))) { UI.mode = null; attackModal(md.iid, iid); return; }
    if (md.kind === 'attach' && md.only && !md.only.includes(iid)) { toast('Pick one of the glowing units'); return; }
    if (md.kind === 'attach' && ['ground', 'space', 'base'].includes(x.z) && iid !== md.iid && attachErr(md.iid, iid)) { toast(attachErr(md.iid, iid)); return; }
    if (md.kind === 'attach' && ['ground', 'space', 'base'].includes(x.z) && iid !== md.iid) { const ex = md.paid != null && inst(md.iid)?.z !== 'up' ? md.xt?.[iid] ?? pvOnExtra(iidSeat(md.iid), md.iid, iid) : 0; if (ex && readyPay(iidSeat(md.iid)).length < ex) { toast(`It costs ${ex} more on ${cname(iid)}, and you don’t have the resources`); return; } act(() => { if (ex) { payRes(iidSeat(md.iid), ex); log(`${cname(md.iid)} costs ${ex} more on ${cname(iid)}`); } pvUpPlayed(iidSeat(md.iid), md.iid, iid); attach(md.iid, iid); const us = md.iid.split('-')[0]; fireFor(md.iid, 'When Played', us); playWatch(us, 'upgrade', md.iid); }); if (md.paid) log(`(${md.paid.trim()})`); UI.mode = null; UI.sel = md.iid; schedule(); return; }
    if (md.kind === 'trigmove') {
      const tr = pendingTrigs().find(t => t.id === md.id); if (!tr) { UI.mode = null; return schedule(); } const e = trigFx(tr);
      if (!md.pick || moveSources(e, tr.s, tr.src).includes(iid)) { if (!moveSources(e, tr.s, tr.src).includes(iid)) { toast('Pick one of the glowing upgrades'); return; } md.pick = iid; const only = moveDests(e, tr.s, iid, tr.src); if (e.dest !== 'self' || only.length !== 1) { toast('Now click (or drag onto) a green unit'); return schedule(); } iid = only[0]; }
      if (!moveDests(e, tr.s, md.pick, tr.src).includes(iid)) { toast('That unit isn’t eligible'); return; }
      const pk = md.pick; UI.mode = null; act(() => { moveUpgrade(pk, iid, e.takeCtl ? { takeCtl: tr.s } : {}); clearTrig(tr.id); }); return schedule();
    }
    if (md.kind === 'trig') {
      const tr = pendingTrigs().find(t => t.id === md.id); if (!tr) { UI.mode = null; return schedule(); }
      const e = trigFx(tr);
      if (md.opt != null) { if (!decidePickTargets(e.opts[md.opt], tr.s).includes(iid)) { toast('Pick one of your glowing cards'); return; } const oi = md.opt; UI.mode = null; act(() => { applyDecision(e, oi, iid); clearTrig(tr.id); }); return schedule(); }
      if (!fxTargets(e, tr.s, tr.src, md).includes(iid)) { toast('Pick one of the glowing targets'); return; }
      if (e.k === 'capture') {
        if (!capCaptor(e, tr.src, md)) { md.captor = iid; md.picked = []; toast(`${cname(iid)} will capture. Now click what it captures.`); return schedule(); }
        e.captorIid = capCaptor(e, tr.src, md);
        if (e.multi) { md.picked = [...(md.picked || []), iid]; if (md.picked.length < e.multi.max && fxTargets(e, tr.s, tr.src, md).length) { toast('Pick more, or press Capture'); return schedule(); } const pk = md.picked; UI.mode = null; act(() => { applyFx2(tr.s, e, pk, tr.n, tr.src); clearTrig(tr.id); }); return schedule(); }
      }
      UI.mode = null; act(() => { applyFx2(tr.s, e, iid, tr.n, tr.src); clearTrig(tr.id); }); return schedule();
    }
    if (md.kind === 'ldpilot' && iid !== md.iid) {
      if (!canPilot(iid)) { toast('Pick a friendly vehicle without a pilot'); return; }
      act(() => { deployLeaderPilot(md.iid, iid, false); if (md.paid) log(`(paid ${md.paid})`); }); UI.mode = null; UI.sel = iid; schedule(); return;
    }
    if (md.kind === 'pilot' && iid !== md.iid) {
      if (!canPilot(iid)) { toast('Pick a friendly vehicle without a pilot'); return; }
      act(() => { attachPilot(md.iid, iid); if (md.paid) log(`(paid ${md.paid} for Piloting)`); }); UI.mode = null; UI.sel = md.iid; schedule(); return;
    }
    if (md.kind === 'capture' && ['ground', 'space'].includes(x.z) && iid !== md.iid) { act(() => captureUnit(md.iid, iid)); UI.mode = null; schedule(); return; }
  }
  if (VIEW === 'table' && GAME.meta?.status === 'playing' && openCMenu(iid, el)) return;
  UI.sel = UI.sel === iid ? null : iid; schedule();
}
const BLOCKED = ['lplay', 'useact', 'endturn', 'pass', 'counter', 'play', 'attack', 'pilot', 'ldpilot', 'deploy', 'rgdraw', 'rgready', 'm-resolve'];
async function handle(a, el, e) {
  const v = GAME?.view, iid = el.dataset.i || UI.sel;
  if (GAME?.meta && BLOCKED.includes(a) && (pendingTrigs().length || GAME.meta.patk)) { const tr = pendingTrigs()[0]; toast(tr ? `Resolve ⚡ ${tr.n} (${tr.lab}) first` : 'Finish the current attack first'); return; }
  switch (a) {
    case 'cinfo': { hideHMenu(); UI.sel = iid; return schedule(); }
    case 'useact': { const h = el.dataset.h, us = el.dataset.s || undefined; UI.sel = null; return act(() => useAction(h, +el.dataset.n, us)); }
    case 'trig-opt': { const tr = pendingTrigs().find(t => t.id === el.dataset.id); if (!tr) return; const e = trigFx(tr), i = +el.dataset.o, o = e.opts[i];
      if (o.t === 'pick') { if (!decidePickTargets(o, tr.s).length) return act(() => { applyDecision(e, i, null); clearTrig(tr.id); }); UI.mode = { kind: 'trig', id: tr.id, opt: i }; toast('Click one of your glowing cards'); return schedule(); }
      return act(() => { applyDecision(e, i); clearTrig(tr.id); }); }
    case 'trig-ch': { const tr = pendingTrigs().find(t => t.id === el.dataset.id); if (!tr) return; const e = trigFx(tr), i = +el.dataset.o; if (!chooseLeft(e, tr).includes(i)) { toast('That option was already chosen'); return; } return act(() => { clearTrig(tr.id); chooseOpt(tr, e, i); }); }
    case 'trig-ifeach': { const tr = pendingTrigs().find(t => t.id === el.dataset.id); if (!tr) return; const e = trigFx(tr); return act(() => { clearTrig(tr.id); runIfEach(tr, e); }); }
    case 'trig-ptog': { const tr = pendingTrigs().find(t => t.id === el.dataset.id); if (!tr) return; const e = trigFx(tr); const o = el.dataset.o; let l = UI.psel?.id === tr.id ? [...UI.psel.l] : []; l = l.includes(o) ? l.filter(x => x !== o) : [...l, o]; if (e.n !== 'any' && l.length > e.n) l = l.slice(-e.n); UI.psel = { id: tr.id, l }; return render(); }
    case 'trig-pgo': { const tr = pendingTrigs().find(t => t.id === el.dataset.id); if (!tr) return; const e = trigFx(tr); const l = UI.psel?.id === tr.id ? UI.psel.l : []; if (e.n !== 'any' && l.length !== Math.min(e.n, live().length)) { toast(`Choose ${e.n} players first`); return; } UI.psel = null; return act(() => { clearTrig(tr.id); applyPlayers(tr.s, e, l, tr.n, tr.src); }); }
    case 'trig-pbase': { const tr = pendingTrigs().find(t => t.id === el.dataset.id); if (!tr) return; const e = trigFx(tr); return act(() => { clearTrig(tr.id); applyPickBase(tr.s, e, el.dataset.b, tr.n, tr.src); }); }
    case 'trig-top': { const tr = pendingTrigs().find(t => t.id === el.dataset.id); if (!tr) return; const e = trigFx(tr); return act(() => { clearTrig(tr.id); topPlay(tr.s, e, el.dataset.o, tr.n, tr.src); }); }
    case 'trig-seat': { const tr = pendingTrigs().find(t => t.id === el.dataset.id); if (!tr) return; const e = trigFx(tr); if (e.e?.k === 'oppdo') return act(() => { clearTrig(tr.id); applyOppDo(e.actor, e.e, el.dataset.o, tr.n, tr.src); }); return act(() => { clearTrig(tr.id); applyPickFx(e.actor, { ...e.e, seat: el.dataset.o }, tr.n, tr.src); }); }
    case 'cpk': { const pk = GAME.meta.cpick; if (!pk) return; const i = el.dataset.i; if (!(pk.elig || pk.ids).includes(i)) { toast('That card doesn’t match'); return; } UI.cps = UI.cps.includes(i) ? UI.cps.filter(x => x !== i) : pk.max === 1 && pk.kind !== 'disclose' ? [i] : [...UI.cps, i]; return schedule(); }
    case 'cpkgo': { const pk = GAME.meta.cpick; if (!pk || !pickValid(pk, UI.cps)) return; const sel = UI.cps; UI.cps = []; return act(() => pickDone(pk, sel)); }
    case 'cpkno': { const pk = GAME.meta.cpick; if (!pk) return; UI.cps = []; return act(() => pickDone(pk, [], true)); }
    case 'trig-opp': { const tr = pendingTrigs().find(t => t.id === el.dataset.id); if (!tr) return; const e = trigFx(tr); return act(() => { clearTrig(tr.id); sendDecision(e.actor, e.e, tr.src, tr.n, el.dataset.o); }); }
    case 'ann-ok': mp({ ann: null }); return;
    case 'trig-ind': case 'trig-indr': case 'trig-inda': { const tr = pendingTrigs().find(t => t.id === el.dataset.id); if (!tr) return; const e = trigFx(tr); if (!UI.ind || UI.ind.id !== tr.id) UI.ind = { id: tr.id, a: {} };
      if (a === 'trig-indr') UI.ind.a = {}; else if (a === 'trig-inda') UI.ind.a = aiIndirect(e, tr.s); else { const u = el.dataset.u, sum = Object.values(UI.ind.a).reduce((x, y) => x + y, 0); if (sum < e.n && (UI.ind.a[u] || 0) < indCap(u)) UI.ind.a[u] = (UI.ind.a[u] || 0) + 1; } return render(); }
    case 'trig-div': case 'trig-divr': case 'trig-diva': { const tr = pendingTrigs().find(t => t.id === el.dataset.id); if (!tr) return; const e = trigFx(tr); if (!UI.div || UI.div.id !== tr.id) UI.div = { id: tr.id, a: {} };
      if (a === 'trig-divr') UI.div.a = {}; else if (a === 'trig-diva') UI.div.a = aiDivide(e, tr.s, tr.src); else { const u = el.dataset.u, cur = UI.div.a, sum = Object.values(cur).reduce((x, y) => x + y, 0); if (e.slots) { const nx = e.slots[Object.values(cur).filter(Boolean).length]; if (nx != null && !cur[u]) cur[u] = nx; } else if (sum < e.n && !(e.heal && (cur[u] || 0) >= (inst(u)?.d || 0))) cur[u] = (cur[u] || 0) + 1; } return render(); }
    case 'trig-divok': { const tr = pendingTrigs().find(t => t.id === el.dataset.id); if (!tr) return; const e = trigFx(tr), al = UI.div?.id === tr.id ? UI.div.a : {}; if (!divOk(e, al)) return toast(e.slots ? 'Choose a unit for each amount first' : `Assign ${e.n} damage first`); UI.div = null; return act(() => { applyFx2(tr.s, { ...e, al }, null, tr.n, tr.src); clearTrig(tr.id); }); }
    case 'trig-indok': { const tr = pendingTrigs().find(t => t.id === el.dataset.id); if (!tr) return; const e = trigFx(tr), al = UI.ind?.id === tr.id ? UI.ind.a : {}; if (Object.values(al).reduce((x, y) => x + y, 0) !== e.n) return toast(`Assign all ${e.n} damage first`); UI.ind = null; return act(() => { applyFx2(tr.s, { ...e, al }, null, tr.n, tr.src); clearTrig(tr.id); }); }
    case 'trig-asp': { const tr = pendingTrigs().find(t => t.id === el.dataset.id); if (!tr) return; const e = trigFx(tr), o = el.dataset.o; return act(() => { applyFx2(tr.s, e, o, tr.n, tr.src); clearTrig(tr.id); }); }
    case 'trig-go1': { const tr = pendingTrigs().find(t => t.id === el.dataset.id); if (!tr) return; const e = trigFx(tr), u = el.dataset.u; return act(() => { applyFx2(tr.s, e, u, tr.n, tr.src); clearTrig(tr.id); }); }
    case 'trig-name': case 'trig-name-ai': { const tr = pendingTrigs().find(t => t.id === el.dataset.id); if (!tr) return; const e = trigFx(tr); const inp = document.getElementById('nm-' + tr.id); if (a === 'trig-name-ai') { if (inp) inp.value = e.mode === 'trait' ? aiTraitName(tr.s) : aiNameCard(tr.s, e); return; } const v = (inp?.value || '').trim(); const ok = (e.mode === 'trait' ? allTraits() : allNames()).find(n => n.toLowerCase() === v.toLowerCase()); if (!ok) return toast('Pick a card name from the list'); return act(() => { clearTrig(tr.id); applyFx2(tr.s, e, ok, tr.n, tr.src); }); }
    case 'trig-num': { const tr = pendingTrigs().find(t => t.id === el.dataset.id); if (!tr) return; return act(() => { applyFx2(tr.s, trigFx(tr), String(el.dataset.o), tr.n, tr.src); clearTrig(tr.id); }); }
    case 'trig-yes': case 'trig-no': { const tr = pendingTrigs().find(t => t.id === el.dataset.id); if (!tr) return; return act(() => { applyFx2(tr.s, trigFx(tr), a === 'trig-yes' ? 'yes' : 'no', tr.n, tr.src); clearTrig(tr.id); }); }
    case 'trig-move': UI.mode = { kind: 'trigmove', id: el.dataset.id }; toast('Drag a glowing upgrade onto a green unit (or click it, then click the unit)'); return schedule();
    case 'trig-arena': { const tr = pendingTrigs().find(t => t.id === el.dataset.id); if (!tr) return; const e = trigFx(tr); return act(() => { clearTrig(tr.id); applyArena(tr.s, e, el.dataset.z, tr.n, tr.src); }); }
    case 'trig-one': { const tr = pendingTrigs().find(t => t.id === el.dataset.id); if (!tr) return; const e = trigFx(tr), tg = fxTargets(e, tr.s, tr.src); if (tg.length !== 1) return schedule(); UI.mode = null; return act(() => { applyFx2(tr.s, e, tg[0], tr.n, tr.src); clearTrig(tr.id); }); }
    case 'trig-pick': UI.mode = { kind: 'trig', id: el.dataset.id, picked: [] }; toast('Click a glowing target'); return schedule();
    case 'trig-capdone': { const md = UI.mode, tr = pendingTrigs().find(t => t.id === el.dataset.id); if (!tr || md?.kind !== 'trig') return; const e = trigFx(tr); e.captorIid = capCaptor(e, tr.src, md); const pk = md.picked || []; UI.mode = null; act(() => { applyFx2(tr.s, e, pk, tr.n, tr.src); clearTrig(tr.id); }); return schedule(); }
    case 'trig-apply': { const tr = pendingTrigs().find(t => t.id === el.dataset.id); if (!tr) return; return act(() => { const e = trigFx(tr); applyFx2(tr.s, e, e && e.ref && tr.cref && inst(tr.cref) ? tr.cref : null, tr.n, tr.src); clearTrig(tr.id); }); }
    case 'trig-done': { const tr = pendingTrigs().find(t => t.id === el.dataset.id); if (!tr) return; if (UI.mode?.kind === 'trig') UI.mode = null; return act(() => { log(`✓ ${tr.n} (${tr.lab}) resolved by hand`); clearTrig(tr.id); }); }
    case 'trig-skip': { const tr = pendingTrigs().find(t => t.id === el.dataset.id); if (!tr) return; if (UI.mode?.kind === 'trig') UI.mode = null; return act(() => { log(`${tr.n} (${tr.lab}) skipped`); if (tr.lab === 'Ambush' && inst(tr.src)) setCard(tr.src, { ex: true }); clearTrig(tr.id); if (tr.lab !== 'Ambush') { const e = trigFx(tr); if (e && e.k === 'useforce' && e.dont) { const r = String(e.rest || '').replace(/^[\s.,]+/, ''); if (/[a-z]{3}/i.test(r)) fire([{ src: tr.src, n: tr.n, lab: 'then', body: r.charAt(0).toUpperCase() + r.slice(1) }], tr.s); } else if (e && e.k !== 'none') afterCant(tr, e, 1); } }); }
    case 'trig-amb': { const tr = pendingTrigs().find(t => t.id === el.dataset.id); if (!tr) return; act(() => { setCard(tr.src, { ex: false }); log(`Ambush: ${tr.n} readies to attack`); mp({ trig: { [tr.id]: null }, amba: { a: tr.src, k: phaseKey() } }); }); UI.mode = { kind: 'attack', iid: tr.src, amb: true, ...(pvAmbBase(pvCtl(tr.src)) ? {} : { noBase: true }) }; toast(UI.mode.noBase ? 'Now click the enemy unit to attack' : 'Now click the enemy unit or base to attack'); return schedule(); }
    case 'netjoin': case 'netwatch': { saveName(); const dk = a === 'netjoin' ? $('#jdeck').value : null; if (dk) ls.set('ts-lastdeck', dk); return netJoin(UI.joinCode, dk); }
    case 'gojoin': { const c = ($('#jcode').value || '').toUpperCase().replace(/^.*#JOIN-/, '').replace(/[^A-Z0-9]/g, ''); if (!c) return toast('Enter a table code'); UI.joinCode = c; try { history.replaceState(null, '', '#join-' + c); } catch { } return render(); }
    case 'vjoin': return VOICE.join();
    case 'vmute': return VOICE.toggleMute();
    case 'vleave': return VOICE.leave();
    case 'create': { const dk = $('#tdeck').value; ls.set('ts-lastdeck', dk); if (WEB) { saveName(); return netCreate($('#tname').value.trim(), +$('#tmax').value, dk); } return createTable($('#tname').value.trim(), +$('#tmax').value, dk); }
    case 'join': { const dk = $(`[data-jd="${el.dataset.g}"]`).value; ls.set('ts-lastdeck', dk); return joinTable(el.dataset.g, dk); }
    case 'open': GAME_RETURN = 'play'; return openGame(el.dataset.g);
    case 'solo': { const dk = $('#sdeck').value; ls.set('ts-lastdeck', dk); const n = +$('#sn').value; const ai = $('#sai').value; ls.set('ts-ai', ai); const dd = [0, 1, 2].map(i => $('#sdd' + i).value); ls.set('ts-sn', n); ls.set('ts-sdd', dd); return startSolo(dk, dd.slice(0, n), ai); }
    case 'aipause': { AI.paused = !AI.paused; toast(AI.paused ? 'AI paused. You can act for the dummies yourself.' : 'AI resumed'); schedule(); aiTick(); return; }
    case 'aispeed': { const sp2 = ls.get('ts-aispeed', 900); const nx = sp2 > 1200 ? 400 : sp2 > 600 ? 1500 : 900; ls.set('ts-aispeed', nx); toast(`AI speed: ${nx === 400 ? 'fast' : nx === 900 ? 'normal' : 'slow'}`); schedule(); return; }
    case 'start': return startGame();
    case 'leave': return leaveTable();
    case 'copylink': if (WEB && NET.code) { const l = joinLink(NET.code); try { await navigator.clipboard.writeText(l); toast('Link copied. Send it to your friends.'); } catch { toast('Copy this link: ' + l, 10000); } return; } try { await navigator.clipboard.writeText(location.href.split('#')[0] + '#table-' + GAME.id); toast('Link copied. Friends open it to join.'); } catch { toast('Copy this page’s link and add #table-' + GAME.id); } return;
    case 'chdeck': return changeDeck($('#chdeck').value);
    case 'addbot': { const s = el.dataset.s; return addBot(s, $('#bd-' + s).value); }
    case 'fillbots': { (async () => { for (const s of SEATS.filter(x => !GAME.meta.seats[x])) await addBot(s, $('#bd-' + s)?.value || SAMPLES[0]?.id); })(); return; }
    case 'rmbot': { const s = el.dataset.s; const nm = seatName(s); mp({ seats: { [s]: null } }); log(`${nm} leaves the table`); return; }
    case 'undo': if (!GAME.store.undo()) toast('Nothing to undo'); return;
    case 'lplay': { const l = el.dataset.l; UI.sel = null; return act(() => useLplay(l)); }
    case 'resplay': { const m = el.dataset.m; UI.sel = null; return act(() => playFromRes(iid, m)); }
    case 'cancelmode': if (UI.mode?.kind === 'attack') clearSupport(UI.mode.iid); if (UI.mode?.amb) { const i = UI.mode.iid; UI.mode = null; return act(() => { mp({ amba: null }); if (inst(i)) setCard(i, { ex: true }); log(`${cname(i)} doesn’t attack with Ambush`); }); } UI.mode = null; return schedule();
    case 'mull': return act(() => mulligan(v));
    case 'setupdone': sp(v, { setup: 2 }); log(`${seatName(v)} is ready`); return;
    case 'rselgo': { if (GAME.meta.phase !== 'setup' || GAME.seats[v]?.setup !== 1) return toast('Setup resourcing is finished'); const pick = (UI.rsel || []).filter(i => inst(i)?.z === 'hand' && i.split('-')[0] === v).slice(0, Math.max(0, 2 - resCount(v).all)); if (!pick.length) return toast('Click cards in your hand to pick them first'); UI.rsel = []; return act(() => { const cards = {}; for (const i of pick) cards[i] = { z: 'resource', ex: false, k: nk() }; sp(v, { cards }); log(`${seatName(v)} resources ${pick.length} card${pick.length > 1 ? 's' : ''}`); if (resCount(v).all >= 2) { sp(v, { setup: 2 }); log(`${seatName(v)} is ready`); } }); }
    case 'detclose': UI.sel = null; return schedule();
    case 'noop': return;
    case 'hplay': { hideHMenu(); UI.sel = null; const x = inst(iid); if (!x || x.z !== 'hand') return; const sid = iid.split('-')[0], d = def(x), cost = costOf(sid, d, iid); if (pvAlt(sid, iid)) return act(() => pvAltPlay(sid, iid)); if (readyPay(sid).length < cost) return toast(`You need ${cost} ready resources`); return act(() => playCard(iid, cost)); }
    case 'counter': return act(() => takeCounter(v, el.dataset.k));
    case 'endturn': return act(() => endTurn(v));
    case 'pass': return act(() => passFinal(v));
    case 'rgdraw': if (GAME.meta.phase !== 'regroup' || GAME.seats[v]?.rgDraw === GAME.meta.round) return; return act(() => regroupDraw(v));
    case 'rgres': { if (GAME.meta.phase !== 'regroup' || GAME.seats[v]?.rgDraw !== GAME.meta.round || GAME.seats[v]?.rgRes === GAME.meta.round) return toast('You can resource 1 card after drawing 2 in the regroup phase'); const pick = (UI.rsel || []).filter(i => inst(i)?.z === 'hand' && i.split('-')[0] === v).slice(0, 1); if (!pick.length) return toast('Click a card in your hand to pick it first'); UI.rsel = []; return act(() => { moveTo(pick[0], 'resource', { ex: false }); sp(v, { rgRes: GAME.meta.round }); log(`${seatName(v)} resources a card`); }); }
    case 'rgready': { const st = GAME.seats[v], pick = (UI.rsel || []).filter(i => inst(i)?.z === 'hand' && i.split('-')[0] === v).slice(0, 1); UI.rsel = []; return act(() => { if (st.rgDraw !== GAME.meta.round) regroupDraw(v); if (pick.length && st.rgRes !== GAME.meta.round) { moveTo(pick[0], 'resource', { ex: false }); sp(v, { rgRes: GAME.meta.round }); log(`${seatName(v)} resources a card`); } regroupReady(v); }); }
    case 'nextround': return act(() => startRound());
    case 'tokens': return tokenModal();
    case 'res': { const sid = el.dataset.s; if (!seen(sid)) return toast(`${seatName(sid)} has ${resCount(sid).all} resources, ${resCount(sid).ready} ready`); return listModal('Resources', sid, zoneList(sid, 'resource'), [['exh', 'Exhaust/ready'], ['hand', 'To hand'], ['discard', 'Discard']], `${resCount(sid).ready} of ${resCount(sid).all} ready`); }
    case 'deck': return deckModal(el.dataset.s);
    case 'disc': { const sid = el.dataset.s; return listModal(`${seatName(sid)}’s discard pile`, sid, zoneList(sid, 'discard').reverse(), seen(sid) ? PILE_ACTS.filter(p => p[0] !== 'discard') : []); }
    case 'mclose': return mclose();
    case 'menu': return openMenu();
    case 'mnav': { mclose(); const b = document.querySelector(`#nav button[data-nav="${el.dataset.nav}"]`); if (b) b.click(); return; }
    case 'vstog': { const k = el.dataset.k; VS[k] = !VS[k]; saveVS(); openMenu(); if (VIEW === 'table' && k === 'log') schedule(); return; }
    case 'vsmotion': VS.motion = VS.motion === 'system' ? 'reduce' : VS.motion === 'reduce' ? 'full' : 'system'; saveVS(); return openMenu();
    case 'vsautoend': VS.autoEnd = VS.autoEnd === false; saveVS(); return openMenu();
    case 'vsreset': Object.assign(VS, VS_DEF); saveVS(); return openMenu();
    case 'mhelp': return modal(helpHTML());
    case 'logtog': VS.log = !VS.log; saveVS(); return schedule();
    case 'logonly': UI.chatOnly = !UI.chatOnly; return schedule();
    // card detail actions
    case 'ldpilot': { const sid = iid.split('-')[0], lp = leaderPilot(BY[inst(iid).c]); if (!pilotTargets(sid).length) return toast('No friendly vehicle without a pilot');
      let paid = 0; if (lp.kind === 'epic') { if (resCount(sid).all < lp.need) toast(`You control ${resCount(sid).all} resources and need ${lp.need}. Deploying anyway.`); } else { paid = payRes(sid, lp.cost); }
      UI.sel = null; UI.mode = { kind: 'ldpilot', iid, paid }; toast('Click a friendly vehicle without a pilot'); return schedule(); }
    case 'pilot': { const sid = iid.split('-')[0], n = pilotCost(sid, def(inst(iid))); if (!pilotTargets(sid).length) return toast('No friendly vehicle without a pilot'); if (readyPay(sid).length < n) return toast(`You need ${n} ready resources`); const got = payRes(sid, n); UI.sel = null; UI.mode = { kind: 'pilot', iid, paid: got }; toast('Click a friendly vehicle without a pilot'); return schedule(); }
    case 'play': { const pay = +($('#pay')?.textContent || 0); if (readyPay(iid.split('-')[0]).length < pay) return toast(`You need ${pay} ready resources`); UI.sel = null; return act(() => playCard(iid, pay)); }
    case 'exploit': { const sid = iid.split('-')[0], d = def(inst(iid)), n = exploitN(sid, d, iid), ids = ctlUnits(sid).filter(u => !isLdrU(u.iid, u.x)).map(u => u.iid); if (!n || !ids.length) return toast('Nothing to exploit'); UI.sel = null; return act(() => openPick({ kind: 'zpick', op: 'exploit', s: sid, own: sid, ids, elig: ids, min: 0, max: n, may: true, e: { rest: '', srcCtl: sid, card: iid }, srcName: cname(iid), src: iid, title: `${cname(iid)}: Exploit ${n} — defeat up to ${n} of your units; it costs 2 less for each`, note: '', z: null })); }
    case 'altdisc': { const sid = iid.split('-')[0], ids = altDiscIds(sid, iid); if (!ids.length) return toast('No matching card in your hand to discard'); UI.sel = null; return act(() => { openPick({ kind: 'zpick', op: 'altdisc', s: sid, own: sid, ids, elig: ids, min: 1, max: 1, may: true, e: { rest: '', srcCtl: sid, card: iid }, srcName: cname(iid), src: iid, title: `${cname(iid)}: choose a ${altDiscAs(def(inst(iid))).join('/')} card to discard instead of paying its cost`, note: '', z: null }); }); }
    case 'payadj': { const p = $('#pay'); p.textContent = Math.max(0, +p.textContent + +el.dataset.v); return; }
    case 'exh': { const x = inst(iid); return act(() => { setCard(iid, { ex: !x.ex }); if (x.z === 'leader' && !x.ex) log(`${seatName(iid.split('-')[0])} uses ${def(x).n}’s action`); }); }
    case 'deploy': { const sid = iid.split('-')[0]; const need = BY[inst(iid).c]?.b?.c || 0; if (resCount(sid).all < need) toast(`You control ${resCount(sid).all} resources and need ${need}. Deploying anyway.`); return act(() => deployLeader(iid)); }
    case 'adj': { const x = inst(iid), k = el.dataset.k, nv = Math.max(k === 'mp' || k === 'mh' ? -20 : 0, (x[k] || 0) + +el.dataset.v); return act(() => { if (k === 'd' && x.z === 'base') { damage(iid, +el.dataset.v); } else setCard(iid, { [k]: nv }); if (k === 'd' && x.z !== 'base' && nv >= stats(iid).h) toast(`${def(x).n} has lethal damage. Click Defeat to remove it.`); }); }
    case 'elimheal': { const b = baseOf(v); if (b) act(() => { damage(b, -5); log(`${seatName(v)} made the elimination and heals 5`); }); return; }
    case 'heal5': return act(() => { damage(iid, -5); log(`${seatName(iid.split('-')[0])} heals 5`); });
    case 'dmg5': return act(() => { damage(iid, 5); log(`${seatName(iid.split('-')[0])}’s base takes 5`); });
    case 'defeat': UI.sel = null; return act(() => defeat(iid));
    case 'pvtop': { hideHMenu(); const t = (GAME.seats[el.dataset.s]?.deck || [])[0]; if (!t) return toast('Your deck is empty'); return modal(cardDetailHTML(BY[inst(t).c])); }
    case 'attack': { const why = pvAtkWhy(iid); if (why) return toast(why); } UI.mode = { kind: 'attack', iid }; toast('Now click the unit or base to attack'); return schedule();
    case 'capture': UI.mode = { kind: 'capture', iid }; return schedule();
    case 'reattach': UI.mode = { kind: 'attach', iid }; return schedule();
    case 'rescue': return act(() => rescue(iid));
    case 'control': { const to = $('#ctrlto').value; return act(() => { setCard(iid, { ctrl: to === iid.split('-')[0] ? null : to }); log(`${seatName(to)} takes control of ${cname(iid)}`); }); }
    case 'to-hand': case 'to-discard': case 'to-resource': case 'to-ground': case 'to-space': case 'to-deck': case 'to-deckb': {
      const z = a.slice(3); const n = cname(iid), sid = iid.split('-')[0], from = inst(iid).z;
      { const why = arenaBlock(iid, z); if (why) return toast(why); }
      return act(() => { if (z === 'deck' || z === 'deckb') moveTo(iid, 'deck', { bottom: z === 'deckb' }); else moveTo(iid, z, { ex: false }); const hid = from === 'hand' && z === 'resource' || from === 'deck' && z === 'hand'; log(`${seatName(sid)}: ${hid ? 'a card' : n} ${from} → ${z === 'deckb' ? 'bottom of deck' : z === 'deck' ? 'top of deck' : z}`); if (z !== 'ground' && z !== 'space') UI.sel = null; });
    }
    // modal actions
    case 'm-show': UI.sel = el.dataset.i; mclose(); return schedule();
    case 'm-draw': { const why = drawBlock(el.dataset.s); if (why) { toast(why); return mclose(); } } act(() => { draw(el.dataset.s, 1); log(`${seatName(el.dataset.s)} draws 1`); }); return mclose();
    case 'm-drawn': { { const why = drawBlock(el.dataset.s); if (why) { toast(why); return mclose(); } } const n = +$('#nn').value || 1; act(() => { draw(el.dataset.s, n); log(`${seatName(el.dataset.s)} draws ${n}`); }); return mclose(); }
    case 'm-look': { const sid = el.dataset.s, n = +$('#nn').value || 3; log(`${seatName(sid)} looks at the top ${n} cards`); return listModal(`Top ${n} of your deck`, sid, (GAME.seats[sid].deck || []).slice(0, n), PILE_ACTS); }
    case 'm-search': { const sid = el.dataset.s; log(`${seatName(sid)} searches their deck`); return listModal('Search your deck', sid, [...(GAME.seats[sid].deck || [])].sort((x, y) => def(inst(x)).n.localeCompare(def(inst(y)).n)), PILE_ACTS, 'Shuffle afterwards if the card says so.'); }
    case 'm-shuffle': act(() => { sp(el.dataset.s, { deck: shuffle([...(GAME.seats[el.dataset.s].deck || [])]) }); log(`${seatName(el.dataset.s)} shuffles their deck`); }); return mclose();
    case 'm-mill': { const sid = el.dataset.s, t = (GAME.seats[sid].deck || [])[0]; if (t) act(() => { moveTo(t, 'discard'); log(`${seatName(sid)} discards ${cname(t)} from the top of their deck`); }); return mclose(); }
    case 'm-restop': { { const why = resBlock(el.dataset.s, 'deck'); if (why) { toast(why); return mclose(); } } const sid = el.dataset.s, t = (GAME.seats[sid].deck || [])[0]; if (t) act(() => { moveTo(t, 'resource'); log(`${seatName(sid)} resources the top card of their deck`); }); return mclose(); }
    case 'm-planbot': act(() => { moveTo(el.dataset.i, 'deck', { bottom: true }); log(`${seatName(el.dataset.i.split('-')[0])} puts a card on the bottom of their deck`); }); return mclose();
    case 'm-hand': case 'm-ground': case 'm-space': case 'm-resource': case 'm-discard': case 'm-top': case 'm-bottom': case 'm-exh': {
      const i = el.dataset.i, z = a.slice(2), n = cname(i), sid = i.split('-')[0], from = inst(i).z;
      { const why = arenaBlock(i, z); if (why) return toast(why); }
      if (z === 'resource') { const why = resBlock(sid, from); if (why) return toast(why); }
      act(() => { if (z === 'resource') resNote(sid, from); if (z === 'exh') setCard(i, { ex: !inst(i).ex }); else if (z === 'top' || z === 'bottom') moveTo(i, 'deck', { bottom: z === 'bottom' }); else moveTo(i, z, { ex: z === 'resource' ? false : undefined }); if (z !== 'exh') log(`${seatName(sid)}: ${from === 'deck' && (z === 'hand' || z === 'top' || z === 'bottom' || z === 'resource') ? 'a card' : n} ${from} → ${z}`); });
      el.closest('.it')?.remove(); return;
    }
    case 'm-resplay': { const i = el.dataset.i, m = el.dataset.m; mclose(); return act(() => playFromRes(i, m)); }
    case 'm-tok': { const n = Math.max(1, Math.min(10, +$('#tn').value || 1)); act(() => createToken(v, el.dataset.k, n, $('#tex').checked)); return mclose(); }
    case 'm-tokc': { const n = Math.max(1, Math.min(10, +$('#tn').value || 1)); const cu = { n: $('#tcn').value.trim().slice(0, 40) || 'Token', p: +$('#tcp').value || 0, h: +$('#tch').value || 1, ar: [$('#tca').value], t: 'Token Unit' }; act(() => createToken(v, 'custom', n, $('#tex').checked, cu)); return mclose(); }
    case 'm-force': act(() => { const f = !GAME.seats[v].force; sp(v, { force: f }); log(`${seatName(v)} ${f ? 'gains' : 'uses'} the Force`); }); return tokenModal();
    case 'm-cred': act(() => sp(v, { credits: Math.max(0, (GAME.seats[v].credits || 0) + +el.dataset.v) })); return setTimeout(tokenModal, 30);
    case 'm-resolve': { const ap = +$('#ap').value || 0, dp = +($('#dp')?.value || 0), ow = !!$('#ow')?.checked, rs = +($('#rs')?.value || 0), sab = !!$('#sab')?.checked, t2 = $('#t2')?.value || null, dfi = !!$('#dfi')?.checked; { const why = pvAtkWhy(el.dataset.a, el.dataset.t); if (why) return toast(why); } UI.atk = null; UI.atkBonus = null; act(() => humanAttack(el.dataset.a, el.dataset.t, ap, dp, ow, rs, sab, { ...(t2 ? { t2 } : {}), ...(dfi ? { dfi } : {}) })); UI.sel = null; return mclose(); }
    // decks
    case 'edeck': UI.deck = el.dataset.d; UI.dq = ''; return render();
    case 'ldel': { const d = Decks.get(el.dataset.d); if (!d || d.sample) { toast('Built-in decks can’t be deleted'); return; } if (el.dataset.sure !== '1') { el.dataset.sure = '1'; el.textContent = 'Click again to delete'; setTimeout(() => { if (el.isConnected) { el.dataset.sure = ''; el.textContent = 'Delete'; } }, 4000); return; } await Decks.del(d.id); if (UI.deck === d.id) UI.deck = null; toast(`Deleted “${d.name}”`); return render(); }
    case 'import': {
      const r = await parseDeck($('#imp').value); const nm = $('#impname').value.trim(); if (nm) r.name = nm;
      if (!r.leaders.length && !r.cards.length) { $('#impmsg').innerHTML = `<p class="err">Couldn’t read any cards. ${r.missing.slice(0, 5).map(esc).join('; ')}</p>`; return; }
      const d = { id: 'd' + rid(10), name: r.name, leaders: r.leaders.slice(0, 2), base: r.base, cards: r.cards }; await Decks.save(d); UI.deck = d.id; render();
      if (r.missing.length) toast(`Imported. ${r.missing.length} lines weren’t recognised: ${r.missing.slice(0, 4).join('; ')}`, 8000); else toast('Deck imported'); return;
    }
    case 'newdeck': { const d = { id: 'd' + rid(10), name: 'New deck', leaders: [], base: null, cards: [] }; await Decks.save(d); UI.deck = d.id; return render(); }
    case 'savedeck': { const d = Decks.get(UI.deck); d.name = $('#dname').value.trim() || d.name; await Decks.save(d); toast('Saved'); return render(); }
    case 'copydeck': { const s = Decks.get(UI.deck); const d = { id: 'd' + rid(10), name: s.name + ' (copy)', leaders: [...s.leaders], base: s.base, cards: [...s.cards] }; await Decks.save(d); UI.deck = d.id; return render(); }
    case 'deldeck': { if (Decks.get(UI.deck)?.sample) { toast('Built-in decks can’t be deleted'); return; } if (el.dataset.sure !== '1') { el.dataset.sure = '1'; el.textContent = 'Click again to delete'; return; } await Decks.del(UI.deck); UI.deck = null; return render(); }
    case 'exportdeck': { const t = deckText(Decks.get(UI.deck)); try { await navigator.clipboard.writeText(t); toast('Deck list copied'); } catch { modal(`<h3>Deck list</h3><textarea readonly>${esc(t)}</textarea>`); } return; }
    case 'testdeck': ls.set('ts-lastdeck', UI.deck); VIEW = 'solo'; return render();
    case 'rmcard': case 'rmlead': case 'rmbase': { const d = Decks.get(UI.deck), c = el.dataset.c; if (a === 'rmcard') d.cards.splice(d.cards.indexOf(c), 1); if (a === 'rmlead') d.leaders = d.leaders.filter(x => x !== c); if (a === 'rmbase') d.base = null; d.name = $('#dname')?.value || d.name; await Decks.save(d); return render(); }
    case 'addcard': { const d = Decks.get(UI.deck), c = BY[el.dataset.c]; d.name = $('#dname')?.value || d.name; if (c.t === 'Leader') { if (d.leaders.length >= 2) return toast('Remove a leader first'); d.leaders.push(c.id); } else if (c.t === 'Base') d.base = c.id; else d.cards.push(c.id); await Decks.save(d); return render(); }
    case 'dsearch': UI.dq = $('#dq').value; $('#dres').innerHTML = deckSearchRes(Decks.get(UI.deck)); return;
    case 'showc': { const c = BY[el.dataset.c]; if (!c) return; const t = $('#cdet'); if (t) t.innerHTML = cardDetailHTML(c); else modal(cardDetailHTML(c)); return; }
    case 'csearch': UI.q = $('#cq').value; UI.ft = $('#cft').value; UI.fa = $('#cfa').value; UI.page = 0; return render();
    case 'cnext': UI.page++; return render();
    case 'arttoggle': UI.art = !UI.art; ls.set('ts-art', UI.art); el.textContent = UI.art ? 'Card art: on' : 'Card art: off'; { const ab = $('#artbtn'); if (ab && ab !== el) ab.textContent = el.textContent; } if (VIEW === 'table') schedule(); else render(); return;
    case 'cprev': UI.page--; return render();
  }
}
document.addEventListener('input', e => { if (e.target.id === 'vs-ui') { VS.ui = +e.target.value; saveVS(); const v = $('#vs-uiv'); if (v) v.textContent = Math.round(VS.ui * 100) + '%'; } });
document.addEventListener('change', e => { if (e.target.id === 'bai' && GAME && isHost()) { ls.set('ts-ai', e.target.value); mp({ ai: e.target.value }); return; } if (e.target.id === 'sn') { const n = +e.target.value; ls.set('ts-sn', n); document.querySelectorAll('.sdd').forEach(l => l.hidden = +l.dataset.n >= n); return; } if (e.target.id === 'viewas' && GAME) { GAME.view = e.target.value; UI.sel = null; schedule(); } });
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'cq') { e.preventDefault(); $('[data-act="csearch"]')?.click(); }
  if (e.key === 'Enter' && e.target.id === 'dq') { e.preventDefault(); $('[data-act="dsearch"]')?.click(); }
  if (e.key === 'Escape') { if (!$('#modal').hidden) mclose(); else if (UI.mode) { UI.mode = null; schedule(); } }
});
// drag and drop on the table
let DRAG = null;
document.addEventListener('dragstart', e => { const el = e.target.closest?.('[data-i]'); if (!el || !GAME) return; DRAG = el.dataset.i; UI.dragDests = dragDests(DRAG); if (UI.dragDests) setTimeout(decorate, 0); e.dataTransfer.setData('text/plain', DRAG); e.dataTransfer.effectAllowed = 'move'; });
function dragDests(iid) {
  const x = inst(iid); if (!x) return null; const md = UI.mode;
  if (md?.kind === 'trigmove') { const tr = pendingTrigs().find(q => q.id === md.id); if (tr) { const e = trigFx(tr); return moveSources(e, tr.s, tr.src).includes(iid) ? moveDests(e, tr.s, iid, tr.src) : []; } }
  if (x.z === 'up') return allCards().filter(o => ['ground', 'space'].includes(o.x.z) && o.iid !== x.at && (!isPilotOn({ x }) || canPilot(o.iid))).map(o => o.iid);
  return null;
}
document.addEventListener('dragover', e => { if (!DRAG) return; const z = e.target.closest('[data-drop],.cd[data-i]'); if (z && z.dataset.drop && GAME && arenaBlock(DRAG, z.dataset.drop)) return; if (z) { e.preventDefault(); document.querySelectorAll('.drop').forEach(x => x.classList.remove('drop')); z.classList.add('drop'); } });
document.addEventListener('dragend', () => { DRAG = null; if (UI.dragDests) { UI.dragDests = null; setTimeout(decorate, 0); } document.querySelectorAll('.drop').forEach(x => x.classList.remove('drop')); });
document.addEventListener('drop', e => {
  if (!DRAG || !GAME) return; e.preventDefault(); const iid = DRAG; DRAG = null; document.querySelectorAll('.drop').forEach(x => x.classList.remove('drop'));
  const x = inst(iid); if (!x) return; const d = def(x); const owner = iid.split('-')[0];
  const onCard = e.target.closest('.cd[data-i]');
  UI.dragDests = null;
  if (onCard && onCard.dataset.i !== iid) {
    const tid = onCard.dataset.i, t = inst(tid);
    const md = UI.mode; if (md?.kind === 'trigmove') { const tr = pendingTrigs().find(q => q.id === md.id); if (tr) { const fx = trigFx(tr); if (!moveSources(fx, tr.s, tr.src).includes(iid)) { toast('Drag one of the glowing upgrades'); return schedule(); } if (!moveDests(fx, tr.s, iid, tr.src).includes(tid)) { toast('That unit isn’t eligible'); return schedule(); } UI.mode = null; act(() => { moveUpgrade(iid, tid, fx.takeCtl ? { takeCtl: tr.s } : {}); clearTrig(tr.id); }); return schedule(); } }
    if (t && x.z === 'up' && ['ground', 'space'].includes(t.z) && tid !== x.at) { if (isPilotOn({ x }) && !canPilot(tid)) { toast('A pilot can only go on a Vehicle without a pilot'); return schedule(); } return act(() => moveUpgrade(iid, tid)); }
    if (t && (d.t === 'Upgrade') && ['ground', 'space', 'base'].includes(t.z)) { if (attachErr(iid, tid)) { toast(attachErr(iid, tid)); return schedule(); } if (x.z === 'hand') return dragPlay(iid, tid); return act(() => attach(iid, tid)); }
  }
  const z = e.target.closest('[data-drop]'); if (!z) return; const zone = z.dataset.drop, seat = z.dataset.seat; const n = cname(iid), from = x.z;
  { const why = arenaBlock(iid, zone); if (why) { toast(why); return schedule(); } }
  if (from === 'hand' && (zone === 'ground' || zone === 'space')) return dragPlay(iid);
  if (zone === 'resource' && from !== 'resource') { const why = resBlock(owner, from); if (why) { toast(why); return schedule(); } }
  act(() => { if (zone === 'resource' && from !== 'resource') resNote(owner, from);
    if (zone === 'ground' || zone === 'space') { if (x.z === 'leader') return deployLeader(iid); moveTo(iid, zone, { ctrl: seat, ex: ['ground', 'space'].includes(from) ? x.ex : from === 'hand' }); }
    else if (zone === 'deck') moveTo(iid, 'deck'); else moveTo(iid, zone);
    const hid = (from === 'hand' && zone === 'resource') || (from === 'deck'); log(`${seatName(owner)}: ${hid ? 'a card' : n} ${from} → ${zone === 'deck' ? 'top of deck' : zone}${seat !== owner && ['ground', 'space'].includes(zone) ? ' (' + seatName(seat) + ' controls it)' : ''}`);
  });
});

window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (WEB && h.startsWith('join-')) { if (!GAME) { UI.joinCode = h.slice(5).toUpperCase().replace(/[^A-Z0-9]/g, ''); VIEW = 'play'; render(); } return; } if (['play', 'solo', 'decks', 'cards', 'rules'].includes(h) && h !== VIEW) { closeGame(); VIEW = h; render(); } else if (h.startsWith('table-') && DB && (!GAME || GAME.id !== h.slice(6))) { GAME_RETURN = 'play'; openGame(h.slice(6)); } });
// hot reload: keep a Playtester game across a new version
window.claude?.hot?.snapshot?.(() => GAME?.local ? { solo: GAME.store.docs, view: GAME.view } : { v: VIEW });

document.addEventListener('error', e => { if (e.target?.tagName === 'IMG') e.target.remove(); }, true);
// ---------- boot ----------
// Mark that the active player has taken their action, so their turn can end by itself once everything has resolved.
function markActed(sid) { const m = GAME?.meta; if (m && m.phase === 'action' && sid && sid === m.active && m.acted !== sid) mp({ acted: sid }); }
const wrapAct = (f, who) => function (...a) { let s0; try { s0 = who(a); } catch { s0 = GAME?.meta?.active; } const r = f.apply(this, a); try { markActed(s0); } catch { } return r; };
const ownerOf = a => a[0]?.split('-')[0];
playCard = wrapAct(playCard, ownerOf); playFromRes = wrapAct(playFromRes, ownerOf); deployLeader = wrapAct(deployLeader, ownerOf); deployLeaderPilot = wrapAct(deployLeaderPilot, ownerOf);
startAttack = wrapAct(startAttack, a => ctrlOf({ sid: a[0]?.split('-')[0], x: inst(a[0]) })); useAction = wrapAct(useAction, a => a[2] || GAME?.meta?.active);
attachPilot = wrapAct(attachPilot, ownerOf); useLplay = wrapAct(useLplay, () => GAME?.meta?.active); altDiscPlay = wrapAct(altDiscPlay, () => GAME?.meta?.active);
let AE = { sig: '', n: 0 };
function autoEndCheck() {
  const m = GAME?.meta; if (pendingTrigs().length) settleSoon(); if (!m || VS.autoEnd === false || m.status !== 'playing' || m.phase !== 'action' || !m.acted || m.acted !== m.active) { AE.n = 0; return; }
  const s = m.active; if (!mine(s) || isBot(s) || GAME.view !== s && !GAME.local) { AE.n = 0; return; }
  const plotOpen = m.plotw?.sid === s && zoneList(s, 'resource').some(i => resPlays(i).length);
  const winOpen = openWins(s).some(w => w.until === 'turn' && zoneList(s, 'hand').some(i => winMatch(w, def(inst(i)), i) && costOf(s, def(inst(i)), i) <= readyPay(s).length));
  const busy = pendingTrigs().length || m.patk || UI.mode || !$('#modal').hidden || m.fromres || m.cpick || plotOpen || winOpen || GAME.seats[s]?.passed;
  if (busy) { AE.n = 0; return; }
  const sig = s + '|' + m.round + '|' + JSON.stringify(GAME.log?.e ? Object.keys(GAME.log.e).length : 0);
  if (AE.sig !== sig) { AE.sig = sig; AE.n = 0; }
  if (++AE.n >= 3) { AE.n = 0; act(() => endTurn(s)); toast('Action done, so your turn passes to the next player'); }
}
setInterval(() => { try { autoEndCheck(); } catch (e) { } }, 450);
if (!document.getElementById('hmenu')) { const d = document.createElement('div'); d.id = 'hmenu'; d.hidden = true; d.setAttribute('role', 'menu'); document.body.appendChild(d); }
document.addEventListener('keydown', e => { if (e.key === 'Escape' && GAME && UI.sel && !UI.mode) { UI.sel = null; schedule(); } });
(async function boot() {
  try { applyView(); matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", applyView); } catch { }
  try { await loadData(); } catch (e) { $('#main').innerHTML = `<p class="loading err">Couldn’t load the card database: ${esc(e.message)}</p>`; return; }
  const ab = $('#artbtn'); if (ab) ab.textContent = UI.art ? 'Card art: on' : 'Card art: off';
  const h = location.hash.slice(1); if (h.startsWith('join-')) UI.joinCode = h.slice(5).toUpperCase().replace(/[^A-Z0-9]/g, ''); VIEW = ['play', 'solo', 'decks', 'cards', 'rules'].includes(h) ? h : 'play'; render();
  await initPlatform(); await Decks.init(); watchLobbies();
  const restore = async data => {
    if (data?.solo) { const st = new LocalStore(); st.docs = data.solo; GAME_RETURN = 'solo'; await openGame('solo', st); if (data.view) GAME.view = data.view; return; }
    if (h.startsWith('table-') && DB) { GAME_RETURN = 'play'; openGame(h.slice(6)); return; }
    render();
  };
  if (window.claude?.hot?.ready) window.claude.hot.ready(restore); else restore(window.claude?.hot?.data);
})();
}

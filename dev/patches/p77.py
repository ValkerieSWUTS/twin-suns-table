p='/root/build/app.js'; s=open(p).read()
def R(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:90]); s=s.replace(a,b)
# an event's own cost-reduction lines are read when paying; they are not part of the effect (Dathomiri Magicks used to treat its
# "If you control a Force unit, this event costs 1 less" line as a condition on the whole event)
R("fire([{ src: iid, n: d.n, lab: 'Event', body: d.tx || '' }], sid);", "fire([{ src: iid, n: d.n, lab: 'Event', body: evBody(d.tx) }], sid);")
R("fire([{ src: i, n: d.n, lab: 'Event', body: d.tx || '' }], A);", "fire([{ src: i, n: d.n, lab: 'Event', body: evBody(d.tx) }], A);")
R("function applyCardFixes() {", "function evBody(tx) { return String(tx || '').split('\\n').filter(l => !/^(?:(?:If|While) [^,]+, )?this (?:unit|event|upgrade|card) costs\\s*\\{cost_\\d+\\}\\s*less to play\\b[^.]*\\.?$/i.test(l.trim())).join('\\n'); }\nfunction applyCardFixes() {")
R("ghost2: (A, src, sn) => { fire([{ src, n: sn, lab: 'second unit', body: 'You may give an Experience token and a Shield token to another unit.' }], A); },",
  "ghost2: (A, src, sn) => { fire([{ src, n: sn, lab: 'second unit', body: 'You may give an Experience token and a Shield token to a unit.' }], A); },")
open(p,'w').write(s); print('ok')
s=open(p).read(); k="if (['localhost', '127.0.0.1'].includes(location.hostname)) window.__ts = {"; s=s.replace(k,k+" evBody, applyCardFixes, CARD_FIX,",1); open(p,'w').write(s)
s=open(p).read()
R("ghost2: (A, src, sn) => { fire([{ src, n: sn, lab: 'second unit', body: 'You may give an Experience token and a Shield token to a unit.' }], A); },",
  "ghost2: (A, src, sn) => { const b = 'You may give an Experience token and a Shield token to another unit.'; const fx = { ...readFx('You may give an Experience token and a Shield token to a unit.'), txt: b, excl: CREF && inst(CREF) ? [CREF] : [] }; fire([{ src, n: sn, lab: 'second unit', body: b, fx }], A); },")
R("for (let k = 0; k < n; k++) fire([{ src, n: sn, lab: `unit ${k + 1} of up to ${n}`, body: 'You may play a non-Vehicle unit that costs 2 or less from your discard pile for free.' }], A); },",
  "for (let k = 0; k < n; k++) fire([{ src, n: sn, lab: `unit ${k + 1} of up to ${n}`, body: 'You may play a non-Vehicle unit that costs 2 or less from your discard pile for free.', fx: { k: 'dplay', t: 'unit', n: 99, may: true, maxc: 2, nveh: true, rest: '' } }], A); },")
R("if (e.t === 'upgrade' && d.t !== 'Upgrade') return false; if (e.dtp && !dtp.has(i)) return false;",
  "if (e.t === 'upgrade' && d.t !== 'Upgrade') return false; if (e.dtp && !dtp.has(i)) return false; if (e.maxc != null && (d.c || 0) > e.maxc) return false; if (e.nveh && hasTraitW(d, 'Vehicle')) return false;")
open(p,'w').write(s); print('ok2')
s=open(p).read()
R("const u = e.self ? src : t; if (!u || !inst(u)) break; if (e.xp) giveExp(u, e.xp);", "const u = e.self ? src : t; if (!u || !inst(u)) break; TOKMIX_LAST = u; if (e.xp) giveExp(u, e.xp);")
R("excl: CREF && inst(CREF) ? [CREF] : [] }", "excl: [TOKMIX_LAST, CREF].filter(i => i && inst(i)) }")
R("const CARD_FIX = [", "let TOKMIX_LAST = null;\nconst CARD_FIX = [")
open(p,'w').write(s); print('ok3')
s=open(p).read(); k="if (['localhost', '127.0.0.1'].includes(location.hostname)) window.__ts = {"; s=s.replace(k,k+" endPhase, startRound,",1); open(p,'w').write(s)

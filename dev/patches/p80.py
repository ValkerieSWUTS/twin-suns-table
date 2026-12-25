p='/root/build/app.js'; s=open(p).read()
def R(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:90]); s=s.replace(a,b)
# "… a ground unit that opponent controls" after an attack on an opponent's base (Seventh Sister): the defending player
R("    [/^\\s*in a different arena/i, () => { f.difAr = 1; }],", "    [/^\\s*that (?:opponent|player) controls/i, () => { f.thatOpp = 1; }],\n    [/^\\s*in a different arena/i, () => { f.difAr = 1; }],")
R("  if (f.difAr || f.sameAr) {", "  if (f.thatOpp) { const lp = GAME.meta.lastpa; let ds = null; try { ds = defSeatOf(); } catch { } if (!ds && lp) ds = lp.bo || (lp.t ? (inst(lp.t)?.z === 'base' ? lp.t.split('-')[0] : ctrlOf({ sid: lp.t.split('-')[0], x: inst(lp.t) })) : null); if (!ds || ctrlOf(o) !== ds) return false; }\n  if (f.difAr || f.sameAr) {")
open(p,'w').write(s); print('ok')

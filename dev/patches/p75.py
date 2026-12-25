p='/root/build/app.js'; s=open(p).read()
def R(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:90]); s=s.replace(a,b)
# "If you control Boba Fett or Jango Fett (as a leader or unit)": named cards, as a unit or as a leader
R("  let c = String(cond).trim().replace(/\\u2011/g, '-');\n  { const parts = c.split(/ or (?=an? |another )/);",
  "  let c = String(cond).trim().replace(/\\u2011/g, '-');\n  { const nm = c.match(/^((?:[A-Z][\\w'’-]*\\s?)+?)(?: or ((?:[A-Z][\\w'’-]*\\s?)+))?$/); if (nm && !/\\bunits?\\b|\\bbase\\b|\\bleader\\b/i.test(c)) { const names = [nm[1], nm[2]].filter(Boolean).map(x => x.trim().toLowerCase()); const all = allCards().filter(o => ctrlOf(o) === sid && ['ground', 'space', 'leader', 'up'].includes(o.x.z)); if (CARDS.some(k => names.includes(String(k.n).toLowerCase()))) return all.some(o => names.includes(String(def(o.x).n || BY[o.x.c]?.n || '').toLowerCase())); } }\n  { const parts = c.split(/ or (?=an? |another )/);")
# "If it costs 3 or less" right after a search, reveal or discard: "it" is that card
R("  { const q = b.match(/^\\s*If ((?:[^,(]|\\([^)]*\\))+?), (.+)$/s); if (q && !/^you control\\b(?! (?:fewer|more) [\\w ]+ than )/i.test(q[1]) && !/^you do$/i.test(q[1])) {",
  "  { const q = b.match(/^\\s*If ((?:[^,(]|\\([^)]*\\))+?), (.+)$/s); if (q && /^it(?:'s|’s| costs| is| has)\\b/i.test(q[1]) && !(CREF && inst(CREF))) { const lr = GAME.meta.tw?.ids?.slice(-1)[0] || GAME.meta.rev || (GAME.meta.lastmill || [])[0]; if (lr && inst(lr)) CREF = lr; } if (q && !/^you control\\b(?! (?:fewer|more) [\\w ]+ than )/i.test(q[1]) && !/^you do$/i.test(q[1])) {")
open(p,'w').write(s); print('ok')

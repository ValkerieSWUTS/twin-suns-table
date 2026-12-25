p='/root/build/app.js'; s=open(p).read()
def R(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:80]); s=s.replace(a,b)
# non-Vehicle / non-Trooper / non-Fighter targets required the trait instead of excluding it
R("for (const tr of ['Vehicle', 'Trooper', 'Fighter']) if (w.includes(tr.toLowerCase()) && !(d.tr || []).includes(tr)) return false;",
  "for (const tr of ['Vehicle', 'Trooper', 'Fighter']) { const tl = tr.toLowerCase(); if (new RegExp('(^|\\\\s)' + tl + '\\\\b').test(w) && !(d.tr || []).includes(tr)) return false; if (w.includes('non-' + tl) && (d.tr || []).includes(tr)) return false; }")
open(p,'w').write(s); print('ok')
s=open(p).read()
# bot target choice: no credit for exhausting an exhausted unit, readying a ready unit or healing an undamaged unit; mandatory effects are never skipped
R("const v = unitVal(t) + (e.k === 'dmg' && e.n >= stats(t).rem ? 3 : 0); return harmful ? (mine ? -v : v) : (mine ? v : -v); };",
  "const v = unitVal(t) + (e.k === 'dmg' && e.n >= stats(t).rem ? 3 : 0); let f = 1; if (/^exhaust/.test(e.k) && x.ex) f = 0.05; if (/^ready/.test(e.k) && !x.ex) f = 0.05; if (e.k === 'healunit') f = x.d ? 0.3 + Math.min(1, x.d / (e.n || 1)) : 0.02; return (harmful ? (mine ? -v : v) : (mine ? v : -v)) * f; };")
R("const best = ts.sort((a, b) => score(b) - score(a))[0]; if (score(best) <= 0) { log(`↳ ${tr.n} (${tr.lab}): no good target, skipped`); return; }",
  "const best = ts.sort((a, b) => score(b) - score(a))[0]; const must = !/\\bmay\\b|\\bup to\\b/i.test(String(tr.body || '').split(/\\.\\s/)[0]) && !/^If /i.test(String(tr.body || '')); if (score(best) <= 0 && !must) { log(`↳ ${tr.n} (${tr.lab}): no good target, skipped`); return; }")
open(p,'w').write(s); print('ok2')

p='/root/build/app.js'; s=open(p).read()
def R(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:90]); s=s.replace(a,b)
# evalControl strips "(including this one)" since p74, so its own "fewer units (including this one)" rule must take the short form too (Savage Opress)
R("  if (/^fewer units \\(including this one\\) than an opponent$/i.test(c)) return", "  if (/^fewer units(?: \\(including this one\\))? than an opponent$/i.test(c)) return")
open(p,'w').write(s); print('ok')

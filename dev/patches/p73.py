p='/root/build/app.js'; s=open(p).read()
def R(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:90]); s=s.replace(a,b)
# "Then, if …" follow-ups reached the condition reader as lowercase "if …" and were skipped
R("  if (/^If /i.test(body)) { fire([{ src, n: srcName, lab: 'then', body: body.trim(), ...(t && !Array.isArray(t) ? { cref: t } : {}) }], sid); return; }",
  "  if (/^If /i.test(body)) { const b1 = body.trim(); fire([{ src, n: srcName, lab: 'then', body: b1.charAt(0).toUpperCase() + b1.slice(1), ...(t && !Array.isArray(t) ? { cref: t } : {}) }], sid); return; }")
# keyword lines that follow an event's text (Smuggle, Plot …) are not part of its effect
R("  const sentence = r.split(/(?<=\\.)\\s+/)[0];\n  if (/^Use this ability|^\\s*$/i.test(sentence)) return;",
  "  const sentence = r.split(/(?<=\\.)\\s+/)[0];\n  if (/^Use this ability|^\\s*$/i.test(sentence)) return;\n  if (/^\\s*(?:Smuggle|Plot|Bounty|Coordinate|Exploit|Piloting|Shielded|Ambush|Sentinel|Saboteur|Overwhelm|Raid|Restore|Grit|Hidden)\\b(?:\\s*\\d+)?\\s*(?:\\[|—|\\(|$)/.test(r)) return;")
# "that costs the same as or less than the played unit / the card you played"
R("    [/^\\s*that costs the same as (?:the played unit|that unit|it)/i,",
  "    [/^\\s*that costs the same as or less than (?:the played unit|the card you played|that unit|it)/i, () => { const c = CREF && inst(CREF) ? def(inst(CREF)).c || 0 : null; if (c == null) throw 0; f.cost = [c, 'less']; }],\n    [/^\\s*that costs the same as (?:the played unit|that unit|it)/i,")
open(p,'w').write(s); print('ok')

import json,re,glob
n=0;t=0
for f in sorted(glob.glob('/root/ch/o?.json')):
  s=open(f).read(); d,_=json.JSONDecoder().raw_decode(s[s.index('['):])
  for r in d:
    t+=1
    if r.get('off') or r.get('errs'): continue
    if not r.get('diff'): continue
    b=re.sub(r'\([^)]*\)','',r['body'])
    b2=re.sub(r"\b(create|creates|draw|draws|discard|deploy(ed)?) an? [^.,]*|give (an?|\d+|another) [\w ]*tokens? to (this unit|him|her|it|attached unit)|an? (Experience|Shield|Advantage|Weakness|Credit) token",'',b,flags=re.I)
    if not re.search(r"\b(an?|another|up to \d+|any number of|each opponent|different|that player's) (?:[\w'{}-]+ ){0,4}(units?|upgrades?|resources?|players?|opponents?|bases?|arena|cards?)\b|\byou may\b|\bchoose\b",b2,re.I): continue
    lg=' ; '.join(r['log'])
    if 'the only choice' in lg: continue
    n+=1; print(r['i'],r['n'],'|',r['s'],'|',r['lab'],'|',b[:210].replace('\n',' '),'|| L:',' ; '.join(l for l in r['log'] if 'waiting' not in l)[:230])
print(n,t)

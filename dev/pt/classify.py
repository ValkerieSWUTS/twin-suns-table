import json,re,collections,sys,glob
R=[]
for f in sorted(glob.glob('/root/pt/o?.json')):
  R+=json.loads(open(f).readline())
print(len(R))
OKLOG=re.compile(r"Condition not met|nothing to choose|no good|nothing happens|no target|no .* to |isn't known|took nothing|defeats nothing|no legal|can't|cannot|declin|skipp|has no|none|not enough|no unit|no card|no enemy|no friendly|empty|doesn't|did not|no damaged|no upgrade",re.I)
NOTAUTO=re.compile(r"not automated|by hand|Check by hand",re.I)
cat=collections.defaultdict(list)
for r in R:
  d=[x for x in r.get('diff',[]) if not x.startswith('@patk') and not x.startswith('@lastpa')]
  lg=r.get('log',[])
  if r.get('flag'): c='nocard'
  elif r.get('errs'): c='error'
  elif any(NOTAUTO.search(x) for x in lg): c='notauto'
  elif d: c='changed'
  elif any(OKLOG.search(x) for x in lg): c='nothing-ok'
  elif lg: c='logged-nochange'
  else: c='silent'
  r['cat']=c; cat[c].append(r)
for k,v in cat.items(): print(k,len(v))
json.dump(R,open('/root/pt/all.json','w'))

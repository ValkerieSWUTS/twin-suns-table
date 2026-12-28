import json,sys,re
# zz.py PREFIX name-regex... : one failing test per pattern, with trace+log tail
R=[json.loads(l) for f in range(4) for l in open(f'{sys.argv[1]}.{f}.jsonl')]
for w in sys.argv[2:]:
  n=0
  for r in R:
    if re.search(w,r['file'].split('/')[-1]) and r['st'] in('fail','throw'):
      n+=1
      if n>1: continue
      print('#',w,r['i'],r['name'].split(' > ')[-1][:150],'|',r['msg'][:130],'| N',str(r.get('note'))[:110],'\n  ',' ; '.join(t.replace('player','p')[:75] for t in r['trace'][-6:]),'\n  L',' ; '.join(t.replace('player','p')[:110] for t in r['log'][-5:]) )

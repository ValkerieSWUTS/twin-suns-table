import json,collections,sys
# sm.py PREFIX words... : failing tests of files starting with word
p=sys.argv[1];R=[json.loads(l) for f in range(4) for l in open(f'{p}.{f}.jsonl')]
for w in sys.argv[2:]:
  for r in R:
    if r['st'] in('fail','throw') and r['file'].split('/')[-1].startswith(w):
      print('#',r['file'].split('/')[-1][:-8],r['i'],r['name'].split(' > ')[-1][:100],'|',r['msg'][:90],'| N',str(r.get('note'))[:90]);print('  T',' ; '.join(t.replace('player','p')[:60] for t in r['trace'][-5:]));print('  L',' ; '.join(t.replace('player','p')[:95] for t in r['log'][-4:]))

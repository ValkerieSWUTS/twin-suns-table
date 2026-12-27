import json,sys,re
# lg.py PREFIX n regex... : log tail (n lines) of the first failing test per pattern
R=[json.loads(l) for f in range(4) for l in open(f'{sys.argv[1]}.{f}.jsonl')]
for w in sys.argv[3:]:
  for r in R:
    if re.search(w,r['file'].split('/')[-1]) and r['st'] in('fail','throw'):
      print('#',w,r['i']);[print('   ',t.replace('player','p')[:170]) for t in r['log'][-int(sys.argv[2]):]];break

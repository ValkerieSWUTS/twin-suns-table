import json,collections,sys
R=[json.loads(l) for f in sys.argv[2:] for l in open(f)]
print(len(R),dict(collections.Counter(r['st'] for r in R)), 'soft',sum(1 for r in R if r.get('soft')))
if sys.argv[1]!='-':
  for r in R:
    if r['st'] in sys.argv[1].split(','): print('##',r['file'],r.get('i'),r['name'][-90:],'|',r.get('msg'),'\n  N',r.get('note'),r.get('errs',''),'\n  T',' ; '.join(r.get('trace',[])[-9:]),'\n  L',' ; '.join(x[:90] for x in r.get('log',[])[-6:]))

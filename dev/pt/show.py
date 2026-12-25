import json,sys
d=json.loads(open(sys.argv[1]).readline())
for r in d:
  print(r['i'],r['n'],'|',r['lab'],'|',r.get('kinds'),'| diff',len(r.get('diff',[])),'| errs',r.get('errs') or '', r.get('flag',''),'\n   B:',r['body'][:110],'\n   L:',[x[:90] for x in r.get('log',[])[:4]],'\n   D:',[x[:70] for x in r.get('diff',[])[:3]])

import json,sys,re,os,glob
# sh.py PREFIX name-regex [max per file]: message + log of failing tests
n=int(sys.argv[3]) if len(sys.argv)>3 else 1; c={}
for f in sorted(glob.glob(sys.argv[1]+'.?.jsonl')):
  for l in open(f):
    r=json.loads(l); b=os.path.basename(r['file'])[:-8]
    if r['st']=='pass' or not re.search(sys.argv[2],b): continue
    c[b]=c.get(b,0)+1
    if c[b]>n: continue
    print(f"## {b}#{r['i']} {r['st']} | {r.get('msg','')[:150]} {('N:'+str(r['note'])[:60]) if r.get('note') else ''}")
    print('  S',' ¶ '.join(re.sub(r'context\.|clickCard|expect\(|\)$|;$','',x)[:90] for x in r.get('src',[])[-7:]))
    print('  L',' ; '.join(re.sub(r'waiting for player\d','',x)[:110] for x in r.get('log',[]) if not re.search('ends their action|pass',x))[-330:])

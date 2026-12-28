import json,glob,sys,re,collections
pre,a,b=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]);thr=float(sys.argv[4]) if len(sys.argv)>4 else 1.0
R=collections.defaultdict(list)
for f in sorted(glob.glob(pre+'.?.jsonl')):
  for l in open(f): r=json.loads(l);R[r['file']].append(r)
S=[]
for k,v in R.items():
  f=[r for r in v if r['st'] in('fail','throw')];p=sum(r['st']=='pass' for r in v)
  bad=re.compile(r'no distribute|none for|is not a function|Cannot read|asknum|namepick|decide2 no match|: distribute')
  g=[r for r in f if not bad.search(str(r.get('note') or '')+r['msg']+' '.join(r.get('trace',[])))]
  if g and len(f)/(len(f)+p)>=thr: S.append((k,g))
S.sort(key=lambda x:(-len(x[1]),x[0]));sh=lambda s:re.sub(r'\(the only choice\)|, [A-Z][^:;→]{4,40}(?=[ :])','',re.sub(r'\[s(\d)-\w+ (\w+)\]',r'[\1 \2]',str(s))).replace('player','p').replace('waiting for p1','').replace('administrators-tower','base')
print(len(S))
for k,f in S[a:b]:
  r=f[0];n=r.get('note') or ''
  L=[x for x in r.get('log',[]) if not re.search('ends their action|: waiting for',x)][-3:]
  print('#',k.split('/')[-1][:-8],r['i'],'x%d'%len(f),'|',sh(r['msg'])[:150],('| N '+sh(n)[:80]) if n else '','\n  T',' ; '.join(sh(x)[:60] for x in r.get('trace',[])[-3:]),'| L',' ; '.join(sh(x)[:75] for x in L))

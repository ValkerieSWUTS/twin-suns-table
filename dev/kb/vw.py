import json,sys,re,os
# vw.py PREFIX start count [msgfilter] : clean failing tests, one per file, with text, source lines, log
R=[json.loads(l) for f in range(4) for l in open(f'{sys.argv[1]}.{f}.jsonl')]
seen=set();o=[];pat=re.compile(sys.argv[4] if len(sys.argv)>4 else '^(?!toBeActive)')
skip=set(open('/tmp/seen.txt').read().split()) if os.path.exists('/tmp/seen.txt') else set()
for r in R:
  if r['st'] not in('fail','throw') or not pat.search(r['msg']): continue
  if os.environ.get('NOTE')!='1' and r.get('note'): continue
  b=os.path.basename(r['file'])[:-8]; k=b
  if k in seen or b+'#'+str(r['i']) in skip: continue
  seen.add(k); o.append((b,r))
a,n=int(sys.argv[2]),int(sys.argv[3]); print(len(o))
f=lambda s:re.sub(r'context\.|expect\((.*)\)\.','\\1.',s)
for b,r in o[a:a+n]:
  print(f"## {b}#{r['i']} | {r['msg'][:170]}")
  print('  S',' ¶ '.join(re.sub(r'context\.|clickCard|\)$|;$','',x.replace('clickPrompt','cp').replace('player','p').replace('toBeAbleToSelectExactly','sel'))[:130] for x in r.get('src',[]) if not re.search(r'toHave(Exact)?(Pass|Prompt|Enabled|Choose|ExactPrompt)',x)))
  print('  L',' ; '.join(re.sub('waiting for player\d','',x)[:120] for x in r.get('log',[]) if not re.search('ends their action|pass',x))[-420:].replace('player','p'))

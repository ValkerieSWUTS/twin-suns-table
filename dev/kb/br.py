import json,sys,re
# br.py PREFIX part/parts msgregex : one compact line per failing file
R=[json.loads(l) for f in range(4) for l in open(f'{sys.argv[1]}.{f}.jsonl')]
a,b=map(int,sys.argv[2].split('/')); rx=sys.argv[3] if len(sys.argv)>3 else ''
seen={}
for r in R:
  if r['st'] not in('fail','throw') or not re.search(rx,r['msg']+' || '+str(r.get('note') or '-')): continue
  seen.setdefault(r['file'].split('/')[-1].replace('.spec.ts',''),[]).append(r)
def c(t): return re.sub(r'\[s(\d)-\w+ (\w)\w*\]',r'[\1\2]',re.sub(r'#[a-z0-9-]+','',t.replace('player','p').replace(' click ',':')))
for i,(f,l) in enumerate(sorted(seen.items())):
  if i%b!=a: continue
  r=l[0]; print(f'{f} {r["i"]} x{len(l)} "{r["name"].split(" > ")[-1][:90]}" | {c(r["msg"])[:120]} | {c(str(r.get("note") or "-"))[:60]} | T {" ; ".join(c(t)[:40] for t in r["trace"][-4:])} | L {" ; ".join(c(t)[:85] for t in r["log"][-3:])}')

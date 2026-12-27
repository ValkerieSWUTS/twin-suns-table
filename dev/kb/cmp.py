import json,glob,sys,collections
def L(p): return {(r['file'],r.get('i')):r for f in glob.glob(p+'.?.jsonl') for r in map(json.loads,open(f))}
a,b=L(sys.argv[1]),L(sys.argv[2]);bad=[(a[k],b[k]) for k in b if k in a and a[k]['st']=='pass' and b[k]['st']!='pass'];good=sum(1 for k in b if k in a and a[k]['st']!='pass' and b[k]['st']=='pass')
print('newly passing',good,'newly failing',len(bad))
n=int(sys.argv[3]) if len(sys.argv)>3 else 15
for x,r in bad[:n]: print('##',r['file'],r.get('i'),r['name'][-60:],'|',(r.get('msg') or '')[:260],'\n  N',(r.get('note') or '')[:170],r.get('errs',''),'\n  T',' ; '.join(x.replace('player','p') for x in r.get('trace',[])[-6:]),'\n  L',' ; '.join(x[:100] for x in r.get('log',[])[-5:]))

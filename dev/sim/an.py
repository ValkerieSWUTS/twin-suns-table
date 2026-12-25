import json,sys,glob,re,collections
files=sys.argv[1:]; G=[]
for f in files:
  for l in open(f): G.append(json.loads(l))
print('games',len(G))
over=[g for g in G if g.get('result')]; print('finished',len(over),'stalled/timeouts',sum(1 for g in G if g.get('stall')))
win=collections.Counter(); seatw=collections.Counter(); plays=collections.Counter(); rounds=[]; hp=collections.defaultdict(list)
for g in over:
  r=g['result']; best=r['best']; rounds.append(g['round'])
  for row in r['rows']:
    d=g['seats'][row['s']]; plays[d]+=1; hp[d].append(row['hp'])
    if not row['elim'] and row['hp']==best: win[d]+=1; seatw[row['s']]+=1
print('rounds avg %.1f min %d max %d'%(sum(rounds)/len(rounds),min(rounds),max(rounds)))
for d in plays: print(f'  {d:26s} wins {win[d]:3d}/{plays[d]}  ({100*win[d]/plays[d]:.0f}%)  avg end HP {sum(hp[d])/len(hp[d]):.1f}')
print('seat wins',dict(seatw))
errs=collections.Counter(e[:160] for g in G for e in g['errs']); print('errors',errs.most_common(8))
skip=collections.Counter(); hand=collections.Counter(); dup=0; other=collections.Counter()
for g in G:
  L=g['log']
  for i,l in enumerate(L):
    m=re.match(r'↳ (.+?) \((.+?)\): (.*)',l)
    if m:
      why=m.group(3)
      key=re.sub(r'\d+','N',why[-40:])
      if 'not automated' in why: skip[m.group(1).split(' (')[0]+' | '+m.group(2)+' | '+why[:90]]+=1
      else: other[why[:60]]+=1
    if i and l==L[i-1] and 'ends their action' in l: dup+=1
print('duplicate end-turn lines',dup)
print('TOP not-automated skips:'); [print('  ',n,k) for k,n in skip.most_common(40)]
print('other ↳ reasons:'); [print('  ',n,k) for k,n in other.most_common(15)]

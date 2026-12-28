import sys,re
# g.py WIDTHBEFORE WIDTHAFTER MAX regex... : excerpts of app.js
b,a,n=map(int,sys.argv[1:4]); L=open('/root/build/app.js').read().split('\n')
for rx in sys.argv[4:]:
  print('=== '+rx); k=0; last=None
  for i,l in enumerate(L,1):
    pos=-1
    for m in re.finditer(rx,l):
      if m.start()<pos: continue
      pos=m.end()+a; print(f'{i}:',l[max(0,m.start()-b):m.end()+a]); k+=1
      if k>=n: break
    if k>=n: break

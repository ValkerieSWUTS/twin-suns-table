# helper: from pt import *; S=rd(); S=rep(S,old,new[,count]); wr(S)
P='/root/build/app.js'
bad=[]
class A:
  def __init__(s): s.t=open(P).read()
  def r(s,o,n,c=1):
    k=s.t.count(o)
    if k!=c: bad.append((k,o[:110])); return
    s.t=s.t.replace(o,n)
  def w(s):
    if bad:
      print('NOT WRITTEN'); [print(b) for b in bad]; raise SystemExit(1)
    open(P,'w').write(s.t); import subprocess; print(subprocess.run(['node','--check',P],capture_output=True,text=True).stderr[:600] or 'ok')

import json,sys,re
# nm.py PREFIX "file#index"... : the test's source text
import glob,os
root='/home/user/swu-karabast/forceteki/test/server/cards'
R=[json.loads(l) for f in range(4) for l in open(f'{sys.argv[1]}.{f}.jsonl')]
for a in sys.argv[2:]:
  f,i=a.split('#'); r=next(r for r in R if f in r['file'] and str(r['i'])==i); src=open(os.path.join(root,r['file'])).read(); n=r['name'].split(' > ')[-1]
  k=src.find("it('"+n.replace("'","\\'")); k=k if k>=0 else src.find(n[:40]); e=src.find("\n            });",k); print('=====',a,n); print(re.sub(r'\n\s*\n','\n',re.sub(r'\n {12,}','\n  ',src[k:e]))[:int(os.environ.get('N','1300'))])

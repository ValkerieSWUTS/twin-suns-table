import json, sys, os, urllib.request, urllib.parse
from concurrent.futures import ThreadPoolExecutor
raw=json.load(open('/root/data/raw.json')); out=sys.argv[1]; os.makedirs(out,exist_ok=True)
jobs=[]
for g in raw.values():
    for d in g:
        uid=d['card']['cardUID']
        u=d['cardImage']['sizes']['w200']['url']; jobs.append((uid, u, d.get('orientation')))
        r=d.get('reverse') or {}
        ci=r.get('cardImage') if isinstance(r,dict) else None
        if ci and ci.get('sizes',{}).get('w200',{}).get('url'): jobs.append((uid+'b', ci['sizes']['w200']['url'], r.get('orientation')))
meta={}
def get(j):
    name,u,o=j; p=f"{out}/{name}.webp"; meta[name]=o
    if os.path.exists(p) and os.path.getsize(p)>0: return 0
    url=urllib.parse.quote(u, safe=':/')
    for t in range(4):
        try:
            data=urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=60).read()
            open(p,'wb').write(data); return len(data)
        except Exception as e: err=e
    print('FAIL',name,err,file=sys.stderr); return 0
with ThreadPoolExecutor(12) as ex: tot=sum(ex.map(get,jobs))
json.dump(meta,open('/root/data/imgmeta.json','w'))
print(len(jobs),'jobs', tot//1024,'KB downloaded')

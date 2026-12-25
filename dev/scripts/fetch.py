import json, urllib.request, sys, time
out={'leaders':[], 'bases':[], 'other':[]}
page=1
base="https://back.starwarsunlimited.com/api/card-database/cards?locale=en&limit=100&page=%d"
while True:
    req=urllib.request.Request(base%page, headers={'Accept-Encoding':'identity','User-Agent':'Mozilla/5.0'})
    d=json.load(urllib.request.urlopen(req, timeout=60))
    more=False
    for k in out:
        out[k]+=d[k]['docs']
        more = more or d[k]['hasNextPage']
    print(page, {k:len(v) for k,v in out.items()}, file=sys.stderr)
    if not more: break
    page+=1
json.dump(out, open(sys.argv[1],'w'))

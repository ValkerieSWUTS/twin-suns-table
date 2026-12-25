import json, urllib.request, sys
m={}
page=1
base="https://back.starwarsunlimited.com/api/card-database/cards?locale=en&limit=100&filters%5BprintingType%5D=all&page="
while True:
    for tr in range(6):
        try:
            d=json.load(urllib.request.urlopen(urllib.request.Request(base+str(page), headers={'User-Agent':'Mozilla/5.0'}), timeout=120)); break
        except Exception as e:
            print('retry',page,e,file=sys.stderr,flush=True); import time; time.sleep(5*(tr+1))
    more=False
    for k in d:
        for doc in d[k]['docs']:
            s=(doc.get('set') or {}).get('code'); n=doc.get('cardNumber'); uid=doc['card']['cardUID']
            vt=(doc.get('variantType') or {}).get('name') if isinstance(doc.get('variantType'),dict) else None
            if s and n is not None: m.setdefault(f"{s}_{int(n):03d}", uid)
        more = more or d[k]['hasNextPage']
    print(page, len(m), file=sys.stderr, flush=True)
    if not more: break
    page+=1
json.dump(m, open(sys.argv[1],'w'), separators=(',',':'))

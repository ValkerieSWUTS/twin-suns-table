import json, re, sys, html
raw=json.load(open(sys.argv[1]))
def txt(h):
    if not h: return ''
    h=re.sub(r'<i class="lexical-icon[^"]*" data-icon="([^"]+)">[^<]*</i>', lambda m:'{'+m.group(1)+'}', h)
    h=re.sub(r'<li[^>]*>','\n• ',h); h=re.sub(r'</p>\s*<p>','\n',h); h=re.sub(r'<br\s*/?>','\n',h)
    h=re.sub(r'<[^>]+>','',h)
    return html.unescape(h).strip()
def names(lst): return [x['name'] for x in (lst or []) if isinstance(x,dict)]
cards=[]; icons=set()
for grp,docs in raw.items():
    for doc in docs:
        c=doc['card']
        t=names(c.get('types'))
        o={'id':c['cardUID'],'n':c.get('title'),'s':c.get('subtitle') or '',
           't':t[0] if t else '', 'set':(doc.get('set') or {}).get('code'),'num':doc.get('cardNumber'),
           'u':bool(c.get('unique')),'c':c.get('cost'),'p':c.get('power'),'h':c.get('hp'),
           'ar':names(c.get('arenas')),'as':names(c.get('aspects')),'tr':names(c.get('traits')),'kw':names(c.get('keywords')),
           'tx':txt(c.get('abilityText_html')),'ax':txt(c.get('auxiliaryText_html')),
           'r':(doc.get('rarity') or {}).get('name') if isinstance(doc.get('rarity'),dict) else None,
           'ts':'Twin Suns' in names(c.get('gameFormats'))}
        for m in re.findall(r'\{([^}]+)\}', o['tx']+o['ax']): icons.add(m)
        r=c.get('reverse')
        if r and (r.get('title') or r.get('abilityText_html')):
            o['b']={'c':r.get('cost'),'p':r.get('power'),'h':r.get('hp'),'t':(names(r.get('types')) or [''])[0],
                    'ar':names(r.get('arenas')),'tx':txt(r.get('abilityText_html')),'ax':txt(r.get('auxiliaryText_html'))}
            if r.get('subtitle') and r.get('subtitle')!=o['s']: o['b']['s']=r['subtitle']
            for m in re.findall(r'\{([^}]+)\}', o['b']['tx']): icons.add(m)
        # strip empties
        o={k:v for k,v in o.items() if isinstance(v,(int,float)) and not isinstance(v,bool) or v not in (None,'',[],False)}
        cards.append(o)
json.dump(cards, open(sys.argv[2],'w'), separators=(',',':'), ensure_ascii=False)
print(len(cards), sorted(icons), file=sys.stderr)
from collections import Counter
print(Counter(c.get('t') for c in cards), Counter(c.get('set') for c in cards), file=sys.stderr)
print(sum(1 for c in cards if not c.get('ts')), 'not TS legal', file=sys.stderr)

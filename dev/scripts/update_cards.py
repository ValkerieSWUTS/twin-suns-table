#!/usr/bin/env python3
"""Monthly card update for the Twin Suns table.

Checks the official card database (back.starwarsunlimited.com, the data feed behind
www.starwarsunlimited.com/card-database) and SWUDB (swudb.com, which also lists preview
cards before release). Merges new cards and official text changes into cards.json,
keeps every hand-made field (up, bi, ...) on existing cards, downloads art for new
cards and writes a report.

usage: python3 update_cards.py BUILD_DIR OUT_DIR [--dry]
  BUILD_DIR  folder with cards.json, printings.json and img/  (e.g. /root/build)
  OUT_DIR    where raw data and report.json / report.md go
"""
import json, os, re, sys, html, time, io, urllib.request, urllib.error

B, OUT = sys.argv[1], sys.argv[2]
DRY = '--dry' in sys.argv
os.makedirs(OUT, exist_ok=True)
UA = {'User-Agent': 'Mozilla/5.0 (twin-suns-table card update)', 'Accept-Encoding': 'identity'}


def get(url, data=None, tries=6):
    for t in range(tries):
        try:
            hdr = dict(UA)
            body = None
            if data is not None:
                body = json.dumps(data).encode(); hdr['Content-Type'] = 'application/json'
            r = urllib.request.urlopen(urllib.request.Request(url, data=body, headers=hdr), timeout=120)
            return r.read()
        except urllib.error.HTTPError as e:
            if 400 <= e.code < 500 and e.code != 429: raise
            print('retry', url, e, file=sys.stderr, flush=True); time.sleep(4 * (t + 1))
        except Exception as e:
            print('retry', url, e, file=sys.stderr, flush=True); time.sleep(4 * (t + 1))
    raise RuntimeError('failed: ' + url)


def getj(url, data=None):
    return json.loads(get(url, data))

# ---------------------------------------------------------------- official feed
OFF = 'https://back.starwarsunlimited.com/api/card-database/cards?locale=en&limit=100&page=%d'
def fetch_official():
    out = {'leaders': [], 'bases': [], 'other': []}; page = 1
    while True:
        d = getj(OFF % page); more = False
        for k in out:
            out[k] += d[k]['docs']; more = more or d[k]['hasNextPage']
        print('official page', page, {k: len(v) for k, v in out.items()}, file=sys.stderr, flush=True)
        if not more: break
        page += 1
    return out

def fetch_printings():
    m = {}; page = 1
    base = 'https://back.starwarsunlimited.com/api/card-database/cards?locale=en&limit=100&filters%5BprintingType%5D=all&page='
    while True:
        d = getj(base + str(page)); more = False
        for k in d:
            for doc in d[k]['docs']:
                s = (doc.get('set') or {}).get('code'); n = doc.get('cardNumber'); uid = doc['card']['cardUID']
                if s and n is not None: m.setdefault(f"{s}_{int(n):03d}", uid)
            more = more or d[k]['hasNextPage']
        print('printings page', page, len(m), file=sys.stderr, flush=True)
        if not more: break
        page += 1
    return m

def txt(h):
    if not h: return ''
    h = re.sub(r'<i class="lexical-icon[^"]*" data-icon="([^"]+)">[^<]*</i>', lambda m: '{' + m.group(1) + '}', h)
    h = re.sub(r'<li[^>]*>', '\n• ', h); h = re.sub(r'</p>\s*<p>', '\n', h); h = re.sub(r'<br\s*/?>', '\n', h)
    h = re.sub(r'<[^>]+>', '', h)
    return html.unescape(h).strip()

def names(lst): return [x['name'] for x in (lst or []) if isinstance(x, dict)]

def strip(o): return {k: v for k, v in o.items() if isinstance(v, (int, float)) and not isinstance(v, bool) or v not in (None, '', [], False)}

def proc_official(doc):
    c = doc['card']; t = names(c.get('types'))
    o = {'id': c.get('cardUID') or 'pv-%s' % c['id'], 'pv': None if c.get('cardUID') else 1, 'n': c.get('title'), 's': c.get('subtitle') or '', 't': t[0] if t else '',
         'set': (doc.get('set') or {}).get('code'), 'num': doc.get('cardNumber'),
         'u': bool(c.get('unique')), 'c': c.get('cost'), 'p': c.get('power'), 'h': c.get('hp'),
         'ar': names(c.get('arenas')), 'as': names(c.get('aspects')), 'tr': names(c.get('traits')), 'kw': names(c.get('keywords')),
         'tx': txt(c.get('abilityText_html')), 'ax': txt(c.get('auxiliaryText_html')),
         'r': (doc.get('rarity') or {}).get('name') if isinstance(doc.get('rarity'), dict) else None,
         'ts': 'Twin Suns' in names(c.get('gameFormats'))}
    r = c.get('reverse')
    if r and (r.get('title') or r.get('abilityText_html')):
        b = {'c': r.get('cost'), 'p': r.get('power'), 'h': r.get('hp'), 't': (names(r.get('types')) or [''])[0],
             'ar': names(r.get('arenas')), 'tx': txt(r.get('abilityText_html')), 'ax': txt(r.get('auxiliaryText_html'))}
        if r.get('subtitle') and r.get('subtitle') != o['s']: b['s'] = r['subtitle']
        o['b'] = b
    o = strip(o)
    for k in ('p', 'h'): o.setdefault(k, None)
    return o

def img_official(doc):
    out = []
    try: out.append(('', doc['cardImage']['sizes']['w200']['url'], doc.get('orientation')))
    except Exception: pass
    r = doc.get('reverse') or {}
    ci = r.get('cardImage') if isinstance(r, dict) else None
    if ci and ci.get('sizes', {}).get('w200', {}).get('url'): out.append(('b', ci['sizes']['w200']['url'], r.get('orientation')))
    return out

# ---------------------------------------------------------------- SWUDB
SW = 'https://swudb.com'
ASP = {1: 'Aggression', 2: 'Command', 3: 'Cunning', 4: 'Vigilance', 5: 'Heroism', 6: 'Villainy'}
TYP = {0: 'Leader', 1: 'Base', 2: 'Unit', 3: 'Event', 4: 'Upgrade'}
ARN = {0: 'Ground', 1: 'Space'}
ICON = {'T': '{exhaust}', 'Exhaust': '{exhaust}', 'U': '{unique}'}
UNKNOWN = set()

def sw_text(t):
    if not t: return ''
    t = t.replace('\r', '')
    t = re.sub(r'\{p-epic-action\}[\s\S]*?\{/p\}', '', t)        # official text leaves the deploy line out
    t = re.sub(r'<br\s*/?\s*>', '\n', t); t = re.sub(r'\{/?(?:strong|em|trait|keyword)\}', '', t)   # styling tags
    t = re.sub(r'\{li\}', '\n• ', t)
    t = re.sub(r'\{p-[a-z-]+\}', '', t)                         # {p-keyword-border-shaded} etc.
    t = re.sub(r'\{(?:power|hp):([+-]?\d+)\}', r'\1', t)            # {power:+2}/{hp:+0} -> +2/+0, {power:10} -> 10
    t = re.sub(r'\{([a-z][a-z \'-]*[a-z])\}', lambda m: m.group(0) if m.group(1) in ('unique', 'exhaust', 'aggression', 'command', 'cunning', 'vigilance', 'heroism', 'villainy') or ' ' not in m.group(1) else m.group(1).title(), t)
    t = re.sub(r'\{/?(?:p|b|i|u|ul|ol|li|br)\}', lambda m: '\n' if m.group(0) == '{/p}' else '', t)
    t = re.sub(r'\{powerplus:(-?\d+)\}', lambda m: ('+' if int(m.group(1)) >= 0 else '') + m.group(1), t)
    t = re.sub(r'\{hpplus:(-?\d+)\}', lambda m: ('+' if int(m.group(1)) >= 0 else '') + m.group(1), t)
    t = re.sub(r'\{powerminus:(\d+)\}', r'–\1', t); t = re.sub(r'\{hpminus:(\d+)\}', r'–\1', t)
    t = re.sub(r'\{R(\d+)\}', r'{cost_\1}', t)
    def kw(m):
        k, v = m.group(1), m.group(2)
        if k in ICON: return ICON[k]
        if k.lower() in ('aggression', 'command', 'cunning', 'vigilance', 'heroism', 'villainy', 'unique', 'exhaust'): return '{' + k.lower() + '}'
        if re.match(r'cost_\d+$', k): return '{' + k + '}'
        if v is not None: return k.replace('_', ' ').title() + ' ' + v
        if re.match(r'^[a-z_]+$', k): return k.replace('_', ' ').title()
        UNKNOWN.add(k); return '{' + k + '}'
    t = re.sub(r'\{([A-Za-z_0-9]+)(?::([^}]*))?\}', kw, t)
    t = re.sub(r'[ \t]*(\{(?:unique|aggression|command|cunning|vigilance|heroism|villainy)\})[ \t]*', r'\1', t)   # official text has no spaces around these
    t = t.replace('}, {', '},{'); t = re.sub(r'[ \t]{2,}', ' ', t)
    t = re.sub(r'[ \t]+\n', '\n', t); t = re.sub(r'\n{2,}', '\n', t)
    return t.strip()

KEYWORDS = ['Sentinel', 'Raid', 'Overwhelm', 'Restore', 'Ambush', 'Saboteur', 'Hidden', 'Shielded', 'Grit', 'Piloting', 'Smuggle',
            'Bounty', 'Plot', 'Support', 'Exploit', 'Coordinate', 'Fortify', 'Bolster']
def kw_of(*texts):
    out = []
    for t in texts:
        for line in (t or '').split('\n'):
            for k in KEYWORDS:
                if re.match(k + r'\b', line.strip()) and k not in out: out.append(k)
    return out

def epic(t):
    m = re.search(r'\{p-epic-action\}([\s\S]*?)\{/p\}', t or '')
    return 'Epic Action: ' + sw_text('{p}' + m.group(1) + '{/p}') if m else ''

def sw_card(d, setc, num):
    t = TYP.get(d.get('cardType'), d.get('cardTypeDescription') or '')
    o = {'id': 'swudb-%s' % d['cardId'], 'n': d['cardName'], 's': d.get('title') or '', 't': t, 'set': setc, 'num': int(num) if str(num).isdigit() else num,
         'u': bool(d.get('isUnique')), 'c': d.get('cost'), 'p': d.get('power'), 'h': d.get('hitPoints'),
         'ar': [ARN[d['arena']]] if d.get('arena') in ARN and t in ('Unit', 'Leader') else [],
         'as': [ASP[a] for a in d.get('aspects') or [] if a in ASP], 'tr': d.get('traits') or [],
         'tx': sw_text(d.get('frontAbilityText')), 'ts': True, 'pv': 1}
    # same shape as the official records: leaders show unit stats on the front, no front cost, the deploy line in ax
    if t == 'Leader':
        o['b'] = {'c': d.get('cost'), 'p': d.get('power'), 'h': d.get('hitPoints'), 't': 'Leader Unit', 'ar': o['ar'], 'tx': sw_text(d.get('backAbilityText')), 'ax': ''}
        o['bi'] = 1; o.pop('c', None); o['ax'] = epic(d.get('frontAbilityText'))
        o['kw'] = kw_of(o['b']['tx'])
    else:
        o['kw'] = kw_of(o['tx'])
    if t in ('Base', 'Event', 'Upgrade'):
        o['p'] = o.get('p') or 0; o['h'] = o.get('h') or 0; o['c'] = o.get('c') or 0
    if d.get('powerBonus') is not None or d.get('hitPointBonus') is not None:
        o['up'] = [d.get('powerBonus') or 0, d.get('hitPointBonus') or 0]
    o = strip(o)
    for k in ('p', 'h'): o.setdefault(k, None)
    return o

def fetch_swudb():
    sets = getj(SW + '/api/card/getAllSets')
    flat = []
    def walk(l):
        for s in l:
            flat.append(s); walk(s.get('children') or [])
    walk(sets)
    out = []
    for s in flat:
        ab = s['expansionAbbreviation']
        try: info = getj(SW + '/api/card/getSetInfo', {'expansionAbbreviation': ab})
        except Exception as e:
            print('swudb set failed', ab, e, file=sys.stderr); continue
        for g in info.get('printingGroups') or []:
            if g is not info['printingGroups'][0]: continue        # first group is the normal printing
            for p in g.get('printings') or []:
                out.append({'set': ab, 'num': p['cardNumber'], 'name': p['cardName'], 'img': p.get('frontImagePath'), 'back': p.get('backImagePath'),
                            'type': s.get('expansionType'), 'release': s.get('releaseDate')})
    return sets, out

# ---------------------------------------------------------------- merge
ICONRX = re.compile(r'\{(unique|cunning)\}')
def fixu(new, ref):
    """The official feed draws the unique symbol with the Cunning icon. Where ref (our fixed text, or SWUDB's) has
    {unique} at the same icon position, use it."""
    if not new or not ref or '{cunning}' not in new: return new
    a = ICONRX.findall(new); b = ICONRX.findall(ref)
    if len(a) != len(b): return new
    it = iter(b)
    return ICONRX.sub(lambda m: '{unique}' if next(it) == 'unique' else m.group(0), new)

def sw_aspects(o):
    """The official feed lists each aspect once, so a card with 2 of the same icon (Protector: Vigilance, Vigilance) looks like it
    has 1. Aspect penalties count icons (comp rules 8.1), so take the list from SWUDB. Returns None when SWUDB lacks the card."""
    n = str(o.get('num')); tries = ['%03d' % int(n), '%02d' % int(n)] if n.isdigit() else [n]   # TS26 uses 2 digits
    for t in tries:
        try: d = getj(SW + '/api/card/getPrintingInfo', {'expansionAbbreviation': o['set'], 'cardNumber': t})
        except urllib.error.HTTPError: continue
        if (d.get('cardName') or '').strip().lower() == (o.get('n') or '').strip().lower(): return [ASP[a] for a in d.get('aspects') or [] if a in ASP]
    return None

def key(c): return (str(c.get('n') or '').strip().lower(), str(c.get('s') or '').strip().lower(), (c.get('t') or '').split(' ')[0])

# values settled by hand where the official feed is wrong: { "<card id>:<field>": { "n": name, "value": ..., "why": ... } }; "b.tx" is a leader's back
OVRF = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'overrides.json')
OVR = json.load(open(OVRF, encoding='utf-8')) if os.path.exists(OVRF) else {}

def main():
    cards = json.load(open(f'{B}/cards.json'))
    by_id = {c['id']: c for c in cards}
    by_key = {}
    for c in cards: by_key.setdefault(key(c), c)
    by_setnum = {(c.get('set'), str(c.get('num'))): c for c in cards}
    rep = {'date': time.strftime('%Y-%m-%d'), 'new_official': [], 'new_preview': [], 'replaced_preview': [], 'changed': [], 'unknown_icons': [], 'errors': []}

    raw = fetch_official(); json.dump(raw, open(f'{OUT}/raw_official.json', 'w'))
    off = []; imgs = {}
    for g in raw.values():
        for doc in g:
            o = proc_official(doc); off.append(o); imgs[o['id']] = img_official(doc)
    off_keys = {key(o) for o in off}

    try: sets, sw = fetch_swudb(); json.dump({'sets': sets, 'printings': sw}, open(f'{OUT}/raw_swudb.json', 'w'))
    except Exception as e: sets, sw = [], []; rep['errors'].append('swudb: %s' % e)
    # an official record with no cardUID is an unfinished preview (no cost, no leader back): use SWUDB's copy when it has one
    sw_sn = {(p['set'], str(int(p['num'])) if str(p['num']).isdigit() else p['num']) for p in sw}
    off = [o for o in off if not (o.get('pv') and (o.get('set'), str(o.get('num'))) in sw_sn)]
    off_keys = {key(o) for o in off}
    sw_by_setnum = {(p['set'], str(int(p['num'])) if str(p['num']).isdigit() else p['num']): p for p in sw}

    new_cards = []
    for o in off:
        old = by_id.get(o['id'])
        if old is None:
            prev = by_key.get(key(o))
            if prev is not None and prev.get('pv') and not o.get('pv'):
                # a preview card is now official: take the official record, keep hand fields
                keep = {k: prev[k] for k in ('up',) if k in prev and 'up' not in o}
                if set(prev.get('as') or []) >= set(o.get('as') or []): keep['as'] = prev.get('as') or []
                o.update(keep); rep['replaced_preview'].append({'old': prev['id'], 'new': o['id'], 'n': o['n'], 's': o.get('s', '')})
                cards[cards.index(prev)] = o; by_id[o['id']] = o; continue
            if prev is not None: continue                       # same card under another printing id
            new_cards.append(o); rep['new_official'].append({'id': o['id'], 'n': o['n'], 's': o.get('s', ''), 'set': o.get('set'), 'num': o.get('num'), 't': o.get('t')})
            continue
        ch = {}
        U = lambda v: v.replace('{unique}', '{cunning}') if isinstance(v, str) else v   # the official feed draws unique as {cunning}; cards.json has the fix
        for f in ('tx', 'ax', 'c', 'p', 'h', 'tr', 'kw', 'as', 'ar', 'ts', 'u'):
            if f in ('p', 'h') and old.get(f) is None and o.get(f) is None: continue
            if f == 'as' and ((old.get('b') or {}).get('as') or set(old.get('as') or []) >= set(o.get('as') or [])): continue   # keep double icons, icons the feed lacks (Gungan Battle Wagon) and flip leaders (Palpatine)
            if U(old.get(f) or None) != U(o.get(f) or None): ch[f] = [old.get(f), fixu(o.get(f), old.get(f))]
        if o.get('b') and old.get('b') and U(o['b'].get('tx') or '') != U(old['b'].get('tx') or ''): ch['b.tx'] = [old['b'].get('tx'), fixu(o['b'].get('tx'), old['b'].get('tx'))]
        for f in list(ch):                                      # settled by hand against the card image: the feed can't undo it
            if f"{o['id']}:{f}" in OVR: ch.pop(f)
        if ch:
            for f, (a, b2) in ch.items():
                if f == 'b.tx': old['b']['tx'] = b2
                elif b2 in (None, '', [], False): old.pop(f, None)
                else: old[f] = b2
            rep['changed'].append({'id': o['id'], 'n': o['n'], 's': o.get('s', ''), 'fields': {k: v for k, v in ch.items()}})

    # new official cards: upgrade stat bonuses and the unique icon, from SWUDB
    for o in new_cards:
        try:
            a = sw_aspects(o)
            if a is None: rep['errors'].append('no SWUDB aspects for %s (check for double aspect icons by hand)' % o['n'])
            elif a: o['as'] = a
        except Exception as e: rep['errors'].append('swudb aspects %s: %s (check for double aspect icons by hand)' % (o['n'], e))
        up = o.get('t') == 'Upgrade' or 'Piloting' in (o.get('tx') or '') + (o.get('ax') or '')
        cun = '{cunning}' in (o.get('tx') or '') + ((o.get('b') or {}).get('tx') or '')
        if not (up or cun): continue
        try:
            d = getj(SW + '/api/card/getPrintingInfo', {'expansionAbbreviation': o['set'], 'cardNumber': '%03d' % int(o['num'])})
            if up and (d.get('powerBonus') is not None or d.get('hitPointBonus') is not None): o['up'] = [d.get('powerBonus') or 0, d.get('hitPointBonus') or 0]
            if cun:
                lead = o.get('t') == 'Leader'
                if o.get('tx'): o['tx'] = fixu(o['tx'], sw_text(d.get('frontAbilityText')))
                if o.get('b') and o['b'].get('tx'): o['b']['tx'] = fixu(o['b']['tx'], sw_text(d.get('backAbilityText')))
        except Exception as e: rep['errors'].append('swudb check %s: %s (check {cunning} vs {unique} by hand)' % (o['n'], e))
        if o.get('b'): o['bi'] = 1

    # preview cards only on SWUDB
    have_keys = {key(c) for c in cards} | {key(o) for o in new_cards}
    have_setnum = set(by_setnum) | {(o.get('set'), str(o.get('num'))) for o in off}   # (dropped previews are not in off)
    sw_imgs = {}
    for p in sw:
        num = str(int(p['num'])) if str(p['num']).isdigit() else p['num']
        if (p['set'], num) in have_setnum: continue
        if p.get('type') not in (1, None): continue           # core sets only; tokens, promos and precons are reprints
        try: d = getj(SW + '/api/card/getPrintingInfo', {'expansionAbbreviation': p['set'], 'cardNumber': p['num']})
        except Exception as e: rep['errors'].append('swudb %s %s: %s' % (p['set'], p['num'], e)); continue
        if d.get('isToken'): continue
        o = sw_card(d, p['set'], p['num'])
        if key(o) in have_keys or key(o) in off_keys: continue
        if p.get('release'): o['rel'] = str(p['release'])[:10]
        have_keys.add(key(o)); new_cards.append(o)
        im = lambda pth: SW + '/images' + pth.lstrip('~') if pth.lstrip('~').startswith('/cards/') else SW + pth.lstrip('~')
        sw_imgs[o['id']] = [('', im(d['frontImagePath']), 'horizontal' if o.get('t') in ('Leader', 'Base') else None)] + \
            ([('b', im(d['backImagePath']), None)] if d.get('backImagePath') and o.get('t') == 'Leader' else [])
        rep['new_preview'].append({'id': o['id'], 'n': o['n'], 's': o.get('s', ''), 'set': p['set'], 'num': p['num'], 't': o.get('t'), 'release': d.get('releaseDate')})
        time.sleep(0.2)
    rep['unknown_icons'] = sorted(UNKNOWN)

    for k, v in OVR.items():
        i, f = k.split(':', 1); c = next((x for x in cards + new_cards if x['id'] == i), None)
        if c is None: continue
        if f.startswith('b.'): c.setdefault('b', {})[f[2:]] = v['value']
        else: c[f] = v['value']
    cards += new_cards
    # art for new cards (w200 webp in img/)
    try:
        from PIL import Image
        os.makedirs(f'{B}/img', exist_ok=True)
        for o in new_cards:
            for suf, url, orient in (imgs.get(o['id']) or sw_imgs.get(o['id']) or []):
                f = f"{B}/img/{o['id']}{suf}.webp"
                if os.path.exists(f): continue
                try:
                    try: data = get(url)
                    except Exception:
                        if url.startswith(SW) or not str(o.get('num', '')).isdigit(): raise
                        url = '%s/images/cards/%s/%03d%s.png' % (SW, o['set'], int(o['num']), '-back' if suf else ''); data = get(url)   # SWUDB copy
                    im = Image.open(io.BytesIO(data)).convert('RGB')
                    if orient == 'horizontal' and im.height > im.width: im = im.rotate(-90, expand=True)
                    if im.width > im.height: im = im.resize((279, 200))
                    else: im = im.resize((200, 279))
                    if not DRY: im.save(f, 'WEBP', quality=85)
                except Exception as e: rep['errors'].append('img %s: %s' % (o['n'], e))
    except ImportError: rep['errors'].append('Pillow missing: no art downloaded')

    try:
        if '--skip-printings' in sys.argv: raise RuntimeError('skipped by --skip-printings')
        pr = fetch_printings(); old = json.load(open(f'{B}/printings.json'))
        if len(pr) >= len(old) * 0.95:
            for k, v in pr.items():
                if v in by_id or any(c['id'] == v for c in new_cards): old.setdefault(k, v)
            if not DRY: json.dump(old, open(f'{B}/printings.json', 'w'), separators=(',', ':'))
            rep['printings'] = len(old)
    except Exception as e: rep['errors'].append('printings: %s' % e)

    if not DRY: json.dump(cards, open(f'{B}/cards.json', 'w'), separators=(',', ':'), ensure_ascii=False)
    rep['total_cards'] = len(cards)
    json.dump(rep, open(f'{OUT}/report.json', 'w'), indent=1, ensure_ascii=False)
    L = ['# Card update %s' % rep['date'], '', 'Total cards: %d' % len(cards), '',
         '## New official cards (%d)' % len(rep['new_official'])] + ['- %s%s (%s %s, %s)' % (c['n'], ', ' + c['s'] if c['s'] else '', c['set'], c['num'], c['t']) for c in rep['new_official']] + \
        ['', '## New preview cards from SWUDB (%d)' % len(rep['new_preview'])] + ['- %s%s (%s %s, %s, releases %s)' % (c['n'], ', ' + c['s'] if c['s'] else '', c['set'], c['num'], c['t'], c.get('release')) for c in rep['new_preview']] + \
        ['', '## Previews now official (%d)' % len(rep['replaced_preview'])] + ['- %s%s' % (c['n'], ', ' + c['s'] if c['s'] else '') for c in rep['replaced_preview']] + \
        ['', '## Official text or stat changes (%d)' % len(rep['changed'])] + ['- %s%s: %s' % (c['n'], ', ' + c['s'] if c['s'] else '', ', '.join(c['fields'])) for c in rep['changed']] + \
        ['', '## Problems (%d)' % len(rep['errors'])] + ['- ' + e for e in rep['errors']] + (['', 'Unknown SWUDB icons: ' + ', '.join(rep['unknown_icons'])] if rep['unknown_icons'] else [])
    open(f'{OUT}/report.md', 'w').write('\n'.join(L) + '\n')
    print(json.dumps({k: (len(v) if isinstance(v, list) else v) for k, v in rep.items()}))

if __name__ == '__main__':
    main()

#!/usr/bin/env python3
"""Compares every card in cards.json with SWUDB, so errors in the official feed are found by themselves.

Checked: text (front, back, epic action), cost, power, HP, aspects (with double icons), traits, arena, unique, upgrade bonuses.
Both sources can be wrong, so nothing is changed silently, apart from --fix: a value our data lacks and SWUDB has (an upgrade
bonus, a second aspect icon) is filled in and listed. Every other difference is listed until somebody has read the card image and settled it:
  - our side is wrong: put the right value in overrides.json (update_cards.py applies it last, so the feed can't undo it)
  - our side is right: run again with --accept ID ("ID" as in the report), which stores the pair in reviewed.json
A settled difference comes back when either side changes.

usage: python3 check_cards.py BUILD_DIR OUT_DIR [--fix] [--accept ID ...|all] [--cache]
Takes about 2 minutes. Exit code 0; OUT_DIR/data-check.md and data-check.json hold the result."""
import json, os, re, sys, hashlib, unicodedata, concurrent.futures as cf
HERE = os.path.dirname(os.path.abspath(__file__)); B, OUT = sys.argv[1], sys.argv[2]
argv, sys.argv = sys.argv, [sys.argv[0], B, OUT]; sys.path.insert(0, HERE); import update_cards as U; sys.argv = argv
import urllib.error
REV = os.path.join(HERE, 'reviewed.json')

def load(p, d): return json.load(open(p, encoding='utf-8')) if os.path.exists(p) else d
def low(s): return unicodedata.normalize('NFKD', s or '').replace('’', "'").replace('‘', "'").lower().strip()

def fetch(c):
    n = str(c.get('num'))
    for t in (['%03d' % int(n), '%02d' % int(n), n] if n.isdigit() else [n]):
        try: d = U.getj(U.SW + '/api/card/getPrintingInfo', {'expansionAbbreviation': c.get('set'), 'cardNumber': t})
        except urllib.error.HTTPError: continue
        if d and re.sub(r'\W', '', low(d.get('cardName'))) == re.sub(r'\W', '', low(c['n'])): return c['id'], d
    return c['id'], None

# SWUDB keeps the first printed wording of older cards; the official feed has the current one. These pairs mean the same
SAME = [(r'<br ?>', ' '), (r'\b(?:costs? )+(?=\d)', ''), (r'\bpenalt(?:y|ies)\b', 'penalty'), (r'\bdefending unit\b', 'defender'), (r'\bon defense\b', 'when this unit is attacked'),
        (r'\bputs? (this card|it|him|her|this unit|this upgrade|that unit|the top card of (?:your|their) deck) into play as a resource', r'resource \1'), (r'<unique>', '<u>'), (r'\bunique\b', '<u>'), (r'\+0\b', '0'), (r'[()}<>]*[()}][()}<>]*|< ?br ?>', ' '), (r'\bapostrophe\b', ''),
        (r'when attack ends if (this unit|the attached unit|it|attached unit) survived(?: and)?', r'when \1 completes an attack'), (r'when (this unit|attached unit|a friendly unit)s? attack ends if (?:this unit|it|attached unit) survived', r'when \1 completes an attack'),
        (r'when attack ends if (?:the )?(?:defender|defending unit) was defeated', 'when this unit attacks and defeats a unit'), (r'when attack ends if this unit dealt combat damage to', 'when this unit deals combat damage to'),
        (r'^epic action |\bepic action\b', ' ')]
def norm(t):
    """the words and numbers that matter: no reminder text, icon spacing, bullets, quotes or case"""
    t = unicodedata.normalize('NFKC', t or '').replace('\u00a0', ' ').replace('{unique}', '{u}')
    t = re.sub(r'\([^()]*\)', ' ', t); t = re.sub(r'\([^()]*\)', ' ', t)
    t = re.sub(r'\{cost_(\d+)\}', r' \1 ', t); t = re.sub(r'\{r(\d+)\}', r' \1 ', t); t = re.sub(r'\{([A-Z][A-Za-z ]*)\}', r'\1', t); t = re.sub(r'\{([a-z_]+)\}', r' <\1> ', t)
    t = re.sub(r'\{[^}]*\}', ' ', t); t = re.sub(r"[’‘`']", '', t); t = re.sub(r'[‐‑–—−]', '-', t); t = re.sub(r'(?<!\d)-(?!\d)|[“”"•,.:;\[\]!?/]', ' ', t)
    t = unicodedata.normalize('NFKD', t); t = ''.join(ch for ch in t if not unicodedata.combining(ch))
    t = re.sub(r'\s+', ' ', t).strip().lower()
    for a, b in SAME: t = re.sub(a, b, t)
    return re.sub(r'\s+', ' ', t).strip()

def diffs(c, d):
    t = c['t'].split(' ')[0]; out = []; b = c.get('b') or {}
    def add(f, ours, sw, fill=None): out.append({'field': f, 'ours': ours, 'swudb': sw, 'fill': fill})
    L = t == 'Leader'; flip = L and b and not (b.get('t') or '').startswith('Leader Unit') and not b.get('p')
    ft = U.sw_text(d.get('frontAbilityText')); bt = U.sw_text(d.get('backAbilityText'))
    # the feed splits a card's text over two fields (Piloting, deploy lines); SWUDB has it in one, so compare the words of both
    mine, his = [c.get('tx') or '', c.get('ax') or ''], [ft, U.epic(d.get('frontAbilityText'))]; W = lambda l: sorted(' '.join(norm(x) for x in l).split())
    if W(mine) != W(his): add('tx', '\n'.join(x for x in mine if x), '\n'.join(x for x in his if x))
    if L and norm(b.get('tx')) != norm(bt): add('b.tx', b.get('tx') or '', bt)
    st = b if L and b.get('p') is not None else c
    if t in ('Unit', 'Leader') and not flip:
        for f, k in (('p', 'power'), ('h', 'hitPoints')):
            if (st.get(f) or 0) != (d.get(k) or 0): add(f, st.get(f), d.get(k))
    if t == 'Base' and (c.get('h') or 0) != (d.get('hitPoints') or 0): add('h', c.get('h'), d.get('hitPoints'))
    co = (b.get('c') if L else c.get('c'))
    if t != 'Base' and (co or 0) != (d.get('cost') or 0): add('c', co, d.get('cost'))
    a, s = sorted(c.get('as') or []), sorted(U.ASP[x] for x in d.get('aspects') or [] if x in U.ASP)
    if a != s: add('as', a, s, s if set(a) <= set(s) and len(s) > len(a) else None)
    a, s = sorted(low(x) for x in c.get('tr') or []), sorted(low(x) for x in d.get('traits') or [])
    if a != s: add('tr', a, s)
    if t in ('Unit',) and d.get('arena') in U.ARN and (c.get('ar') or [None])[0] != U.ARN[d['arena']]: add('ar', c.get('ar'), U.ARN[d['arena']])
    if t != 'Base' and bool(c.get('u')) != bool(d.get('isUnique')): add('u', bool(c.get('u')), bool(d.get('isUnique')))
    pb, hb = d.get('powerBonus'), d.get('hitPointBonus')
    if (pb or hb) and list(c.get('up') or [0, 0]) != [pb or 0, hb or 0]: add('up', c.get('up'), [pb or 0, hb or 0], None if c.get('up') else [pb or 0, hb or 0])
    for x in out: x.update(id=c['id'] + ':' + x['field'], card=c['id'], n=c['n'] + (', ' + c['s'] if c.get('s') else ''), set='%s %s' % (c.get('set'), c.get('num')), sig=hashlib.sha1(json.dumps([norm(str(x['ours'])), norm(str(x['swudb']))]).encode()).hexdigest()[:12])
    return out

def main():
    raw = open(f'{B}/cards.json', encoding='utf-8').read(); cards = json.loads(raw); cache = f'{OUT}/swudb_all.json'; os.makedirs(OUT, exist_ok=True)
    if '--cache' in argv and os.path.exists(cache): sw = load(cache, {})
    else:
        with cf.ThreadPoolExecutor(16) as ex: sw = dict(ex.map(fetch, cards))
        json.dump(sw, open(cache, 'w'))
    rev = load(REV, {}); new, old, filled, missing = [], [], [], []
    for c in cards:
        d = sw.get(c['id'])
        if not d: missing.append(c); continue
        for x in diffs(c, d):
            if x['fill'] is not None and '--fix' in argv: c[x['field']] = x['fill']; filled.append(x)
            elif rev.get(x['id'], {}).get('sig') == x['sig']: old.append(x)
            else: new.append(x)
    if '--accept' in argv:
        ids = argv[argv.index('--accept') + 1:]
        for x in new[:]:
            if 'all' in ids or x['id'] in ids: rev[x['id']] = {'sig': x['sig'], 'n': x['n']}; new.remove(x); old.append(x)
        json.dump(rev, open(REV, 'w'), indent=0, ensure_ascii=False, sort_keys=True)
    if filled: json.dump(cards, open(f'{B}/cards.json', 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii='\\u' in raw[:200000])
    json.dump({'new': new, 'reviewed': old, 'filled': filled, 'missing': [c['id'] for c in missing]}, open(f'{OUT}/data-check.json', 'w'), indent=1, ensure_ascii=False)
    sh = lambda v: json.dumps(v, ensure_ascii=False) if not isinstance(v, str) else v.replace('\n', ' / ')
    L = ['# Card data compared with SWUDB', '', f'{len(cards)} cards, {len(new)} differences to look at, {len(old)} settled earlier, {len(filled)} filled in, {len(missing)} not found on SWUDB', '']
    for h, l in (('To look at (read the card image)', new), ('Filled in from SWUDB', filled)):
        if l: L += [f'## {h}'] + [f"- **{x['n']}** ({x['set']}) `{x['id']}`\n  - ours: {sh(x['ours'])}\n  - SWUDB: {sh(x['swudb'])}" for x in l] + ['']
    if missing: L += ['## Not found on SWUDB'] + [f"- {c['n']} ({c.get('set')} {c.get('num')})" for c in missing]
    open(f'{OUT}/data-check.md', 'w', encoding='utf-8').write('\n'.join(L) + '\n'); print(L[2])

if __name__ == '__main__': main()

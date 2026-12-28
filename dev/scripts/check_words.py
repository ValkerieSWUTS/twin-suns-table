#!/usr/bin/env python3
"""Finds card wordings the engine doesn't understand yet, by card, after a card update or an engine change.

It joins four checks and compares them with the last release (words-baseline.json):
  audit     /root/audit.list.json      an ability no reader matches
  play-test /root/pt/all.json          an ability that ran but did nothing, needed a person, or gave an error
  always-on /root/passives.out         a constant line no reader matches ("This unit can't ...")
  Karabast  KB.?.jsonl (optional)      a card test that fails and didn't before
Only entries that are new, or worse than in the baseline, are listed, so an empty report means that nothing needs teaching.

usage: python3 check_words.py OUT.md [KARABAST_PREFIX] [--save]     --save stores the present result as the new baseline (do that at release)"""
import json, glob, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__)); BASE = os.path.join(HERE, 'words-baseline.json')
a = [x for x in sys.argv[1:] if not x.startswith('--')]; out = a[0]; kb = a[1] if len(a) > 1 else None; save = '--save' in sys.argv
RANK = {'changed': 0, 'nothing-ok': 1, 'logged-nochange': 2, 'silent': 3, 'nocard': 3, 'notauto': 4, 'error': 5}
WHY = {'nothing-ok': 'ran, but found nothing to do on the test board', 'logged-nochange': 'wrote a log line, but nothing changed', 'silent': 'did nothing and said nothing', 'notauto': 'asks the player to resolve it by hand', 'error': 'gave an error', 'nocard': 'could not be set up'}
key = lambda x: '|'.join([x['n'], x.get('s') or '', x.get('w') or '', x.get('lab') or '', re.sub(r'\s+', ' ', x.get('body') or '')])
load = lambda p, d=None: json.load(open(p, encoding='utf-8')) if os.path.exists(p) else d
now = {'audit': {}, 'play': {}, 'always': [], 'kb': [], 'kbn': 0}
for x in load('/root/audit.list.json'):
    if x['st'] != 'ok': now['audit'][key(x)] = x['st']
for x in load('/root/pt/all.json', []): now['play'][key(x)] = x['cat']
if os.path.exists('/root/passives.out'): now['always'] = sorted(l.strip() for l in open('/root/passives.out', encoding='utf-8') if ' [' in l and '] ' in l)
if kb:
    for f in glob.glob(kb + '.?.jsonl'):
        for l in open(f, encoding='utf-8'):
            r = json.loads(l); now['kbn'] += 1
            if r['st'] not in ('pass', 'unsup', 'setup'): now['kb'].append(f"{r['file']} > {r['name']}")
    now['kb'].sort()
old = load(BASE, {'audit': {}, 'play': {}, 'always': [], 'kb': []})
nm = lambda k: '**%s**%s, %s: %s' % (k.split('|')[0], ', ' + k.split('|')[1] if k.split('|')[1] else '', k.split('|')[3] or 'text', k.split('|', 4)[4][:220])
L1 = [nm(k) for k in now['audit'] if k not in old['audit']]
L2 = [f"{nm(k)}  → {WHY.get(v, v)}" for k, v in now['play'].items() if v not in ('changed',) and RANK.get(v, 9) > RANK.get(old['play'].get(k, 'changed'), 0) and not (k in old['play'] and v == 'nothing-ok')]
L3 = [l for l in now['always'] if l not in old['always']]
RND = re.compile(r'HanSoloGamblinMan|TheWillOfTheForce|LomPyke|ChopperMetalMenace|EliaKane|DontTouchAnything')
ok = set(old['kb']); L4 = [k for k in now['kb'] if k not in ok and not RND.search(k)] if kb else []
M = ['# Card wordings to teach', '', f"{len(L1)} abilities not read, {len(L2)} abilities without a visible result, {len(L3)} always-on lines not read" + (f", {len(L4)} Karabast tests newly failing (of {now['kbn']})" if kb else ''), '', 'Compared with the last release. Each entry needs a look: teach the engine (RUNBOOK step 3), or, when the result is right, let `--save` store it at release.', '']
for h, l in (('Not read at all', L1), ('Read, but nothing visible happened in the play-test', L2), ('Always-on lines no reader matches', L3), ('Karabast tests newly failing', L4)):
    if l: M += ['## ' + h] + ['- ' + x for x in l] + ['']
open(out, 'w', encoding='utf-8').write('\n'.join(M) + '\n'); print(M[2])
if save:
    if not kb: now['kb'] = old['kb']
    now.pop('kbn'); now['play'] = {k: v for k, v in now['play'].items()}; json.dump(now, open(BASE, 'w', encoding='utf-8'), ensure_ascii=False, indent=0, sort_keys=True); print('baseline saved')

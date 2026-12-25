#!/usr/bin/env python3
"""Add art for cards that have an image in BUILD/img but no cell in art.json yet.
New cells go on new sprite sheets appended to art.json, so existing sheets and indexes never change.
usage: python3 add_sprites.py BUILD_DIR"""
import json, os, sys
from PIL import Image
B = sys.argv[1]
cards = json.load(open(f'{B}/cards.json'))
art = json.load(open(f'{B}/art.json'))
os.makedirs(f'{B}/sp', exist_ok=True)
CELL = {'p': (200, 279, 5, 5), 'l': (279, 200, 4, 5)}
items = {'p': [], 'l': []}
for c in cards:
    for suf in ('', 'b'):
        k = c['id'] + suf; f = f'{B}/img/{k}.webp'
        if k in art['m'] or not os.path.exists(f): continue
        im = Image.open(f).convert('RGB')
        items['l' if im.width > im.height else 'p'].append((k, im))
added = 0
for o, lst in items.items():
    W, H, C, R = CELL[o]; per = C * R
    n = sum(1 for s in art['s'] if s[0].startswith('n' + o))
    for s in range(0, len(lst), per):
        chunk = lst[s:s + per]; rows = (len(chunk) + C - 1) // C
        sh = Image.new('RGB', (W * C, H * rows), (17, 17, 17))
        for i, (k, im) in enumerate(chunk):
            sh.paste(im.resize((W, H), Image.LANCZOS), ((i % C) * W, (i // C) * H)); art['m'][k] = [len(art['s']), i]; added += 1
        name = f'n{o}{n}.webp'; n += 1
        sh.save(f'{B}/sp/{name}', 'WEBP', quality=82, method=6)
        art['s'].append([name, C, rows, o])
json.dump(art, open(f'{B}/art.json', 'w'), separators=(',', ':'))
print(added, 'new images,', len(art['s']), 'sheets')

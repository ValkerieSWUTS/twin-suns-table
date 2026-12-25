import json,re,collections,sys
d=json.load(open('/root/audit.list.json'))
ok=sum(1 for x in d if x['st']=='ok'); tot=len(d)
cats=[
 ('Name a card, or look at / reveal a hand', r'name a card|look at an opponent|reveal(s)? (their|your) hand|look at .*hand'),
 ('Look at or reveal the top of a deck', r'look at the top|reveal the top|reveal cards from|top card of'),
 ('Lasting rules for a phase or while in play (e.g. "for this phase, each friendly unit gains…", "can\'t be played", "may play it from the discard pile")', r'for this phase|while this unit is in play|this phase,|can\'t|cannot|next time|the next (card|unit|event)|from (your|their|its owner\'s) discard pile'),
 ('Each player or an opponent makes a choice ("an opponent chooses", "unless its controller…", "any player may")', r'each player|an opponent chooses|unless its controller|they choose|any player may|choose an opponent'),
 ('Damage divided among units, or "that much" damage', r'divided|that much|damage equal|a second unit'),
 ('Capture, take control, move cards between zones', r'captur|take control|takes control|rescue|bottom of|top of (your|its)|resource|return'),
 ('"For each …" / "this way" steps', r'for each|for every|this way|that many'),
 ('Choosing units, traits or aspects first, then acting on them', r'^choose|choose (up to|any number|a|an|another)'),
 ('Conditions the engine can\'t check yet ("If …")', r'^(cond )?if |\bif\b'),
]
groups=collections.OrderedDict((c[0],[]) for c in cats); groups['Other one-off wordings']=[]
for x in d:
    if x['st']=='ok': continue
    l=re.sub(r'^(PRE|COND)\s*','',x.get('left','')).lower()
    nm=x['n']+(', '+x['s'] if x.get('s') else '')
    for c,rx in cats:
        if re.search(rx,l): groups[c].append(nm); break
    else: groups['Other one-off wordings'].append(nm)
out=[f"# Card abilities not fully automated yet (24 Dec 2026, third pass)\n",
f"These abilities still show a trigger card with a \"Done (I resolved it by hand)\" button at some point. Many have their first part automated and only a later step left to do by hand. The scan read {tot} abilities across all cards: {ok} now resolve on their own (1,083 at the start of today, 1,327 after the second pass), and {tot-ok} still need a hand step somewhere.\n"]
for g,ns in groups.items():
    u=sorted(set(ns)); 
    if not u: continue
    out.append(f"## {g} ({len(ns)})\n\n"+', '.join(u)+"\n")
open(sys.argv[1] if len(sys.argv)>1 else '/root/automation-gaps.md','w').write('\n'.join(out))
for g,ns in groups.items(): print(len(ns),g)

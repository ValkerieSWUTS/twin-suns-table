# p90: card text errors found by checking every card against SWUDB (2026-12-28)
import json,sys
p=sys.argv[1]+'/cards.json';raw=open(p,encoding='utf-8').read();C=json.loads(raw)
def g(n,s,t=None): return next(c for c in C if c['n']==n and c.get('s')==s and (t is None or c['t']==t))
b=g('Bazine Netal','Spy for the First Order'); b['tx']="When Played: Look at an opponent's hand. You may discard 1 of those cards. If you do, that player draws a card.\nSmuggle [{cost_4}{cunning}{villainy}] (If this card is a resource, you may play it for its Smuggle cost. Replace it with the top card of your deck.)"
n=g('Nute Gunray','Vindictive Viceroy','Leader'); n['tx']='Action [{exhaust}]: If 2 or more friendly units were defeated this phase, create a Battle Droid token.'; n['b']['tx']='On Attack: Create a Battle Droid token.'
k=g('Bo-Katan Kryze','Princess in Exile','Leader'); k['tx']='Action [{exhaust}]: If you attacked with a Mandalorian unit this phase, deal 1 damage to a unit.'
o=g('Grogu','Charming Companion','Leader'); o['ax']=o['ax'].replace('{cunning}unit','{unique}unit')
UP={'Resilient':[0,3],"Rex's DC-17s":[3,2],'Inspiring Mentor':[1,1],'Academy Training':[2,2],'Devotion':[1,1],"Infiltrator's Skill":[1,1],'Hotshot DL-44 Blaster':[2,0],'Hold-Out Blaster':[1,0]}
for c in C:
  if c['t']=='Upgrade' and c['n'] in UP and not c.get('up'): c['up']=UP[c['n']]
sep=(',',':') if '", "' not in raw[:400] else None
open(p,'w',encoding='utf-8').write(json.dumps(C,ensure_ascii=('\\u' in raw[:200000]),separators=sep))

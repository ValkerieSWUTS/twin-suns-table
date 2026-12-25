import json, os
from PIL import Image
B='/root/build'; OUT='/root/sp'
cards=json.load(open(f'{B}/cards.json'))
meta=json.load(open('/root/data/imgmeta.json'))
PW,PH,PC,PR=200,279,5,5   # portrait cell & grid
LW,LH,LC,LR=279,200,4,5   # landscape
items=[]
key=lambda c:(c.get('set') or '', int(c.get('num') or 0) if str(c.get('num') or '0').isdigit() else 0)
for c in sorted(cards,key=key):
  for suf in ('','b'):
    f=f"{B}/img/{c['id']}{suf}.webp"
    if not os.path.exists(f): continue
    im=Image.open(f).convert('RGB')
    land = meta.get(c['id']+suf)=='horizontal'
    if land and im.height>im.width: im=im.rotate(-90,expand=True)
    if not land and im.width>im.height: land=True
    items.append((c['id']+suf, 'l' if land else 'p', im))
sheets=[]; mp={}
for o,(W,H,C,R) in (('p',(PW,PH,PC,PR)),('l',(LW,LH,LC,LR))):
  lst=[x for x in items if x[1]==o]; per=C*R
  for s in range(0,len(lst),per):
    chunk=lst[s:s+per]; rows=(len(chunk)+C-1)//C
    sh=Image.new('RGB',(W*C,H*rows),(17,17,17))
    for k,(id_,_,im) in enumerate(chunk):
      sh.paste(im.resize((W,H),Image.LANCZOS),((k%C)*W,(k//C)*H))
      mp[id_]=[len(sheets),k]
    name=f"{o}{s//per}.webp"; sh.save(f'{OUT}/{name}','WEBP',quality=82,method=6)
    sheets.append([name,C,rows,o])
json.dump({'s':sheets,'m':mp},open(f'{B}/art.json','w'),separators=(',',':'))
print(len(sheets),'sheets',len(mp),'images')

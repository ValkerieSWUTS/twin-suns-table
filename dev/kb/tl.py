import json,sys
C=json.load(open('/root/build/cards.json'));C=C if isinstance(C,list) else C.get('cards',C)
for a in sys.argv[1:]:
  for c in C:
    if (c['n']+', '+str(c.get('s') or '')).lower().startswith(a.lower()):
      print('*',c['n'],c.get('s') or '',c['t'][0],c.get('c'),str(c.get('p'))+'/'+str(c.get('h')),'|',str(c.get('tx')).replace('\n',' / '),('| B: '+str(c['b'].get('tx')).replace('\n',' / ')) if c.get('b') and c['b'].get('tx') else '')

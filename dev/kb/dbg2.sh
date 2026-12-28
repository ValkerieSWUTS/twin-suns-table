# dbg.sh FILTER idx : one test with pending list
cd /root/kb; LOGS=1 node rundbg.js /tmp/dbg2.jsonl 0 1 "$1" $2; python3 -c "
import json
for l in open('/tmp/dbg2.jsonl'):
  r=json.loads(l); print('##',r['file'],r['i'],r['st'],r.get('msg'));
  for t in r.get('trace',[]): print('   T',t[:400])
  for t in r.get('log',[]): print('   L',t[:200])
"

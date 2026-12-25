#!/usr/bin/env bash
# Card-wide automation audit: reads every ability of every card through the engine's parser.
# Writes /root/audit.list.json and the gaps report (default /root/automation-gaps.md). Prints "ok N of M".
set -euo pipefail
OUT="${1:-/root/automation-gaps.md}"
cd /root/tools
timeout 1500 node h.js "$(cat audit.txt)" > /root/audit.raw
python3 - <<'PY'
import json
s=open('/root/audit.raw').read(); i=s.index('[')
d,_=json.JSONDecoder().raw_decode(s[i:])
if isinstance(d,str): d=json.loads(d)
json.dump(d,open('/root/audit.list.json','w'))
ok=sum(1 for x in d if x['st']=='ok'); print('ok',ok,'of',len(d))
PY
python3 /root/rep/gen.py "$OUT"

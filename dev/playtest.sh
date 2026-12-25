#!/usr/bin/env bash
# Behaviour play-test (Force Table review step 1): plays every ability in the audit list on a set board and sorts the result into
# changed / nothing-ok / logged-nochange / silent / notauto / error. Run dev/audit.sh first (it writes /root/audit.list.json).
# Takes about 7 minutes. Output: /root/pt/all.json, summary on stdout; python3 /root/pt/show.py <category> lists the cards.
set -euo pipefail
REPO="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p /root/pt; cp "$REPO"/dev/pt/* /root/pt/; cp /root/audit.list.json /root/build/pt-list.json
N=$(python3 -c "import json;print(len(json.load(open('/root/audit.list.json'))))"); S=$(( (N + 2) / 3 ))
bash /root/pt/run.sh 0 $S /root/pt/o0.json & bash /root/pt/run.sh $S $((2*S)) /root/pt/o1.json & bash /root/pt/run.sh $((2*S)) $N /root/pt/o2.json & wait
cd /root/pt && python3 classify.py

#!/usr/bin/env bash
# Behaviour play-test (Force Table review step 1): plays every ability in the audit list on a set board and sorts the result into
# changed / nothing-ok / logged-nochange / silent / notauto / error. Run dev/audit.sh first (it writes /root/audit.list.json).
# Takes about 4 minutes. Output: /root/pt/all.json, summary on stdout; python3 /root/pt/show.py <category> lists the cards.
set -euo pipefail
REPO="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p /root/pt; cp "$REPO"/dev/pt/* /root/pt/; cp /root/audit.list.json /root/build/pt-list.json
N=$(python3 -c "import json;print(len(json.load(open('/root/audit.list.json'))))"); K=${PARTS:-6}; S=$(( (N + K - 1) / K ))
rm -f /root/pt/o?.json; for w in $(seq 0 $((K - 1))); do E=$(( (w + 1) * S )); [ $E -gt $N ] && E=$N; bash /root/pt/run.sh $((w * S)) $E /root/pt/o$w.json & done; wait
cd /root/pt && python3 classify.py

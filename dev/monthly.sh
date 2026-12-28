#!/usr/bin/env bash
# Monthly card update, steps 1-3 of RUNBOOK.md: set up, merge new cards and art, compare every card with SWUDB, and find every
# wording the engine can't handle yet. Takes about 45 minutes. After it: settle data-check.md, teach what words.md lists, test, release.
set -euo pipefail
REPO="$(cd "$(dirname "$0")/.." && pwd)"
bash "$REPO/dev/setup.sh"
python3 /root/scripts/update_cards.py /root/build /root/upd ${1:-}
python3 /root/scripts/add_sprites.py /root/build
python3 /root/scripts/check_cards.py /root/build /root/upd --fix
bash "$REPO/dev/newcards.sh"
echo; cat /root/upd/report.md; echo; cat /root/upd/data-check.md; echo; cat /root/upd/words.md

#!/usr/bin/env bash
# Monthly card update, steps 1-3 of RUNBOOK.md: set up, merge new cards and art, run the audit.
# Takes about 35 minutes (the full printings list is ~100 pages). After it, automate what the report lists, test, release.
set -euo pipefail
REPO="$(cd "$(dirname "$0")/.." && pwd)"
bash "$REPO/dev/setup.sh"
python3 /root/scripts/update_cards.py /root/build /root/upd ${1:-}
python3 /root/scripts/add_sprites.py /root/build
bash "$REPO/dev/audit.sh" /root/automation-gaps.md
echo; cat /root/upd/report.md; echo; echo "Gaps report: /root/automation-gaps.md"

#!/usr/bin/env bash
# Finds wordings the engine can't handle yet: audit, always-on lines, play-test and Karabast's card tests, compared with the last release.
# usage: bash dev/newcards.sh [--save]      result: /root/upd/words.md   (--save, at release: today's result becomes the baseline)
# Takes about 8 minutes. Needs dev/setup.sh first (test server on :8123).
set -euo pipefail
REPO="$(cd "$(dirname "$0")/.." && pwd)"; mkdir -p /root/upd
bash "$REPO/dev/audit.sh" /root/automation-gaps.md
(cd /root/tools && node passives.js) > /root/passives.out
bash "$REPO/dev/playtest.sh" > /root/upd/playtest.log
# Karabast adds tests for new cards as it releases them, so take the latest ones
KB=""; F=/home/user/swu-karabast/forceteki
if [ -d "$F/.git" ]; then git -C "$F" pull -q --ff-only || true; else mkdir -p "$(dirname "$F")"; git clone -q --depth 1 https://github.com/SWU-Karabast/forceteki.git "$F" || true; fi
if [ -d "$F/test/server/cards" ]; then
  mkdir -p /root/kb; cp -r "$REPO"/dev/kb/. /root/kb/; (cd /root/kb && [ -d node_modules/esbuild ] || npm i --silent --no-audit --no-fund esbuild >/dev/null)
  rm -f /root/upd/kb.?.jsonl; bash /root/kb/all.sh /root/upd/kb && KB=/root/upd/kb
else echo "Karabast's tests could not be fetched, so that check is skipped"; fi
python3 "$REPO/dev/scripts/check_words.py" /root/upd/words.md $KB ${1:-}

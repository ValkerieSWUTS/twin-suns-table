#!/usr/bin/env bash
# Rebuilds the dev workspace (/root/tools, sim, rep, scripts, build) from this repo and starts the local test server.
# usage: bash dev/setup.sh            (run from anywhere; the repo is the folder above dev/)
set -euo pipefail
REPO="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p /root/tools /root/sim /root/rep /root/scripts /root/build /root/data
cp -r "$REPO"/dev/tools/. /root/tools/; cp -r "$REPO"/dev/sim/. /root/sim/; cp -r "$REPO"/dev/rep/. /root/rep/; cp -r "$REPO"/dev/scripts/. /root/scripts/
# the site itself
for f in index.html app.js style.css back.webp cards.json art.json printings.json samples.json peerjs.min.js; do cp "$REPO/$f" /root/build/; done
rm -rf /root/build/sp /root/build/fonts; cp -r "$REPO/sp" "$REPO/fonts" /root/build/
mkdir -p /root/build/img
# browser: the tests launch /usr/bin/google-chrome
if [ ! -x /usr/bin/google-chrome ]; then
  CH=$(ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome 2>/dev/null | head -1 || true); [ -z "$CH" ] && CH=/opt/pw-browsers/chromium
  printf '#!/bin/sh\nexec "%s" "$@"\n' "$CH" > /usr/bin/google-chrome; chmod +x /usr/bin/google-chrome
fi
(cd /root/tools && npm install --silent --no-audit --no-fund >/dev/null)
python3 -c "import PIL" 2>/dev/null || pip install -q pillow
# local server on 127.0.0.1:8123
if ! curl -s -o /dev/null http://127.0.0.1:8123/index.html; then
  cd /root/build; setsid nohup python3 -m http.server 8123 --bind 127.0.0.1 >/tmp/http.log 2>&1 </dev/null & disown
  sleep 2
fi
curl -s -o /dev/null -w 'server %{http_code}\n' http://127.0.0.1:8123/index.html

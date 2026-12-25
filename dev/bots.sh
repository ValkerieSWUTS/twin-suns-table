#!/usr/bin/env bash
# 24 bot-only 4-player games (3 runners x 8 games, 4 precon decks). usage: bash dev/bots.sh <batch-name>
B="${1:-b}"; cd /root/sim
for i in 0 1 2; do node run.js $((i*8)) 8 /root/sim/${B}_$i.jsonl hard > /root/sim/${B}_$i.log 2>&1 & done; wait
python3 an.py /root/sim/${B}_*.jsonl

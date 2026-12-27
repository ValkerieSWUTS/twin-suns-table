#!/bin/bash
# all.sh OUTPREFIX [filter]
cd /root/kb; for w in 0 1 2 3; do node run.js $1.$w.jsonl $w 4 "$2" & done; wait; python3 rep.py - $1.?.jsonl

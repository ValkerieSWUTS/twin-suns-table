#!/bin/bash
# q.sh FILTER [n] : run and show failing tests with logs
cd /root/kb; rm -f /tmp/q.*; ./all.sh /tmp/q "$1" 2>/dev/null; NOTE=1 python3 vw.py /tmp/q 0 ${2:-20}

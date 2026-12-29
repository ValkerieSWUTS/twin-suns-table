#!/usr/bin/env bash
# Regression tests: runs every /root/tools/tNN.js (NN >= 21). Prints one line per test and a total.
# A test fails when its output has a FAIL or THROW line. usage: bash dev/test.sh [t74 t75 ...]
cd /root/tools
LIST="$*"; [ -z "$LIST" ] && LIST=$(ls t*.js | sed 's/\.js$//' | sort -V | awk '{n=$0; sub(/^t/,"",n); sub(/[a-z]+$/,"",n); if (n+0 >= 21) print}')   # t1-t20 are early UI tests, not kept up
bad=0; n=0
for t in $LIST; do
  o=$(timeout 400 node "$t.js" 2>&1); rc=$?; f=$(printf '%s\n' "$o" | grep -c -E '^(FAIL|THROW)|FAIL ' || true)
  [ "$rc" -ne 0 ] && { f=$((f+1)); o="$o"$'\n'"FAIL the test stopped early (exit $rc)"; }   # a crash used to count as a pass
  n=$((n+1)); [ "$f" -gt 0 ] && { bad=$((bad+1)); echo "$t fail=$f"; printf '%s\n' "$o" | grep -E 'FAIL|THROW' | head -5; } || echo "$t fail=0"
done
echo "TOTAL $((n-bad)) of $n passed"

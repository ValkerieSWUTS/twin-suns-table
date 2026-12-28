#!/bin/bash
# reg.sh : dev/test.sh split into 4 parallel parts
cd /root/tools; L=$(ls t*.js | sed 's/\.js$//' | sort -V | awk '{n=$0; sub(/^t/,"",n); sub(/[a-z]+$/,"",n); if (n+0 >= 21) print}')
for w in 0 1 2 3; do bash /home/user/twin-suns-table/dev/test.sh $(echo "$L" | awk -v w=$w 'NR%4==w') > /tmp/reg.$w & done; wait; grep -h -v "fail=0" /tmp/reg.?

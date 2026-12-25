#!/bin/bash
# run.sh START END OUT
sed "s/__START__/$1/; s/__END__/$2/" /root/pt/pt.txt > /tmp/pt-$1.txt
cd /root/tools && N=2 timeout 3000 node h.js "$(cat /tmp/pt-$1.txt)" > $3

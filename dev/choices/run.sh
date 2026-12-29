sed "s/__START__/$1/; s/__END__/$2/" /root/ch/pt.txt > /tmp/ch-$1.txt
cd /root/tools && N=2 timeout 580 node h.js "$(cat /tmp/ch-$1.txt)" > $3

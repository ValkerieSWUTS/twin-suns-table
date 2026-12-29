# Online table tests
Real browsers around one table, with a local matchmaking server (npm `peer`) on 127.0.0.1:9000. The site takes `?peerhost=127.0.0.1&peerport=9000` on localhost.

    mkdir -p /root/net && cp dev/net/* /root/net/ && cd /root/net && npm install
    SECS=40 node run.js 4                       # 4 players play by themselves; every browser's table must match the host's ("DIFF … 0")
    ST=./resilience.js node run.js 3            # a guest refreshes, the host refreshes, a copy is damaged on purpose; every line must say 0; if the game ends before the host refresh the test times out, so use LEG=3 for shorter play
    PORT=9004 node off.js                       # what visitors get while the lobby is switched off
    PORT=9005 node home.js                      # the site name goes to the Home Page and asks first during a game (SHOT=/tmp/x saves pictures)
    PORT=9003 node lobby.js                     # public lobby, disclaimer gate, seat rules, mute and remove; every line must say ok; opens the lobby with ?lobby=1 (SHOT=/tmp/x saves pictures)
    node phone.js                               # phone and tablet: nothing wider than the screen, playtest comes back after a refresh (pictures in /tmp)
    node decklists.js                           # finds every card by name; the two-printings list is expected

`merge()` joins objects, so writing a whole new object under an old key leaves old entries in the other browsers. Put such data under a new key and set the old one to null.

`PORT` lets lobby.js and run.js run side by side. The other tests set `ts-terms` in localStorage to skip the disclaimer, so change its date there (patch.js, tools/t29.js) when `TERMS_V` in app.js changes.

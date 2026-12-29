# Karabast card tests on the twin suns engine

Karabast's server is open source (https://github.com/SWU-Karabast/forceteki, MIT) and has about 8,600 written card tests.
These tools run them against our `app.js` in a browser page and list every card whose result differs.

Set up: clone forceteki to `/home/user/swu-karabast/forceteki`, copy this folder to `/root/kb`, run `npm i esbuild` there, and have the
build served on :8123 (`dev/setup.sh`).

| Tool | What it does |
| --- | --- |
| `./all.sh /tmp/k1 [filter]` | runs all tests (about a minute, 4 workers) and prints the counts |
| `for w in 0 1; do node runkw.js /tmp/kw.$w.jsonl $w 2 & done; wait` | runs the 162 core keyword tests (`test/server/core/abilities`), which `all.sh` leaves out |
| `python3 cmp.py /tmp/k1 /tmp/k2 20` | compares two runs: newly passing and newly failing tests |
| `python3 zz.py /tmp/k1 regex` | shows the failing tests that match, with clicks and log |
| `python3 lg.py /tmp/k1 40 regex` | longer log for a matching test |
| `python3 zero.py /tmp/k1 A B` | cards with no passing test at all |
| `python3 tl.py "Card name"` | the card's text and stats in `cards.json` |
| `node fx.js "Card name"` | how the engine reads each ability of a card |
| `node px.js "text"` | how the engine reads any text |
| `node ev.js "js using T"` | runs JavaScript in the page |

Not every failing test is a bug here. Many use prompts that Karabast words or orders differently, premier (1 v 1) rules, or
setups the adapter can't build ("unsup"). Look at each one before changing the engine. These tests give a random result:
Han Solo Gamblin' Man 3, The Will of the Force 4, Lom Pyke 1, Chopper Metal Menace, Elia Kane.

## Helpers for reading results
- `q.sh "FILTER" [n]` runs only the matching spec files and prints the failing tests; `sh.py PREFIX nameRegex [max]` prints failing tests with the last test lines and the game log.
- `g.py before after max regex…` prints excerpts of app.js (its lines are very long); `pt.py` is the exact-match patch helper.
- `rd.js "effect text"…` shows how the reader understands a text; `cs.js` lists "If X, Y" bodies whose Y it can't read.
- `ev1.js 'JS using T'` evaluates an expression in a solo game page.
- `mkdbg.sh` then `dbg2.sh FILTER index` runs one test with every click and open prompt printed.
- Compare two builds only with the same `adapter.js`: changing the adapter changes the count by itself.

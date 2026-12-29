# Monthly card update runbook

This runs on the 15th of each month as a scheduled task. A fresh cloud session starts with only this repo,
so everything it needs is in `dev/`.

## 1. Set up

```bash
git clone https://github.com/ValkerieSWUTS/twin-suns-table.git /home/user/twin-suns-table   # or git pull
bash /home/user/twin-suns-table/dev/setup.sh
```

`setup.sh` copies the tools to `/root/tools`, `/root/sim`, `/root/rep` and `/root/scripts`, copies the site to
`/root/build`, installs playwright-core and starts the test server on http://127.0.0.1:8123.

Hosts the session needs: back.starwarsunlimited.com, cdn.svc.asmodee.net, swudb.com, www.starwarsunlimited.com.

## 2. Check the sources and merge new cards

`bash dev/monthly.sh` runs steps 1 to 3 in one go. By hand:

```bash
python3 /root/scripts/update_cards.py /root/build /root/upd          # add --dry to look without writing; ~30 min
cat /root/upd/report.md
python3 /root/scripts/add_sprites.py /root/build                     # art for the new cards
```

- Official data: https://back.starwarsunlimited.com/api/card-database/cards (the feed behind
  https://www.starwarsunlimited.com/card-database). New cards keep the official cardUID as `id`.
- SWUDB (https://swudb.com/api/card/getAllSets, getSetInfo, getPrintingInfo) lists preview cards before
  release. Those get `id` "swudb-N" and `pv:1`, plus `rel` (release date). When the official feed later
  carries the same card, it replaces the preview record automatically.
- Existing cards are never rebuilt. Hand-made fields (`up` upgrade bonuses, `bi`, stat fixes) stay. Official
  text and stat changes (errata) are applied and listed in the report.
- New upgrades get `up:[power,hp]` from SWUDB. Check the report's "Problems" list and fix anything by hand.

### Card data: compare with SWUDB

```bash
python3 /root/scripts/check_cards.py /root/build /root/upd --fix      # about 1 minute; result in /root/upd/data-check.md
```

The official feed has errors (wrong text, missing upgrade bonuses, one of two equal aspect icons), and so has SWUDB (mostly typing
errors and old wordings). The check compares text, stats, aspects, traits, arena, unique and upgrade bonuses of every card. Missing values are
filled in; every other difference is listed. Look at the card image (swudb.com/images/cards/SET/NNN.png, -back.png for a leader's back) and settle each one:

- our side is wrong: correct `cards.json` and add the value to `dev/scripts/overrides.json`, so the next feed update can't undo it;
- our side is right: `python3 /root/scripts/check_cards.py /root/build /root/upd --cache --accept <id:field> ...` stores it in `reviewed.json`.

Copy both files back to `dev/scripts/` at release. A clean result is "0 differences to look at".

## 3. Automate the new cards' abilities

```bash
bash /home/user/twin-suns-table/dev/audit.sh /root/automation-gaps.md   # prints "ok N of M"
```

`bash dev/newcards.sh` runs this audit, the always-on check, the play-test and Karabast's newest card tests together (about 8 minutes) and
writes `/root/upd/words.md`: only what is new or worse than at the last release, by card. An empty list means that nothing needs teaching.
At release, after the last engine change, run `bash dev/newcards.sh --save` and copy `dev/scripts/words-baseline.json` with the rest.

Every ability of every card must read as `ok`. For each card in the gaps report:

1. Play it in the engine with `/root/tools/play.txt` (fill `__L__` with `[[name, subtitle, label, body, w]]`)
   through `node /root/tools/h.js "<body>"`, and see what the log says.
2. Add the missing parse or effect to `/root/build/app.js` (readFx / readOne OK1 kinds / evalCond2 / sufFlt ...).
   The project's rules: abilities and triggers resolve automatically and in timing order before the turn
   passes. Where a choice is needed, the human player is prompted, and a bot decides with the AI based on the
   best result for the board at that time. Then the next steps run automatically.
3. Write a test `tNN.txt` + `tNN.js` (copy the newest one) for the new cards, then re-run the audit.
4. Run the behaviour play-test: it plays every ability on a set board and checks that something visibly happened.
   The audit only checks that the text parses; the play-test catches abilities that parse but do nothing.

```bash
bash /home/user/twin-suns-table/dev/playtest.sh      # ~7 min; prints counts per category
python3 /root/pt/show.py silent                      # also: logged-nochange, notauto, error
```

   Compare the counts with the last run (RUNBOOK notes below). New "silent", "logged-nochange" or "error" entries
   need a look. A wording only one card uses goes in the per-card fix list (`CARD_FIX` in app.js: the sentence
   it rewrites, and the wording or `card fix: <name>` handler in `CFIX` that replaces it), with a check in t80.
   Lasting effects all end through `lastOn` / `cantReady` (phase, round, attack, source, permanent); t81 checks them.

5. Check the always-on lines, which the audit above does not cover (it reads triggers, actions and events only):

```bash
cd /root/tools && node passives.js      # lists always-on lines that no reader matches
```

   Lines on the list are either deck rules or handled elsewhere; compare with the last run and look at new ones.
   Always-on text is read by the `pv*` functions in app.js (`PVI`, `pvParse`, `pvAtkWhy`, `pvCombat`); t82 checks them.

5. Check outcomes with Karabast's own card tests (about a minute per run; see `dev/kb/README.md`). Run them before and after a
   change to the engine and compare with `cmp.py`. The fifth release of 2026-12-28 passes about 7,480 of 8,643; the rest are listed
   there as test wording, premier rules, or cards still open.

## 4. Test

Test scripts step through prompts by hand, so `h.js` sets `__ts.hold = true`, which stops prompts with one possible answer from
settling themselves. A test of real play sets `T.hold = false` (see t84).


```bash
bash /home/user/twin-suns-table/dev/test.sh                # all regression tests, "TOTAL N of N passed"
bash /home/user/twin-suns-table/dev/bots.sh bYYYYMM        # 24 bot games: want 0 errors and 0 stalls
```

Online tables, phone layout and decklist forms have their own tests with real browsers: see `dev/net/README.md`. Run them after any
change to the stores (`NetStore`, `merge`, `mp`) or to `meta` keys that hold objects.

t29 needs a matchmaking server on 127.0.0.1:9000 (`cd /root/net && node -e "require('peer').PeerServer({port:9000,path:'/',host:'127.0.0.1'})"`). t22, t23, t24, t24d and t33 stop early because they
wait for buttons that the page no longer shows; they did so before 2026-12-29 too, but test.sh counted a crash as a pass until then.

## 5. Release

1. Copy the changed files from `/root/build` to the repo: `app.js`, `cards.json`, `art.json`, `printings.json`,
   `sp/`, plus new tests into `dev/tools/`.
2. Bump `?v=` on app.js and style.css in `index.html` (browsers cache them).
3. Commit and push to main. GitHub Pages deploys https://valkerieswuts.github.io/twin-suns-table/.
4. Republish the claude.ai artifact "Twin Suns Table" (slug 63f828e7-d621-4fe9-b49f-f7089fb3b06a) with the
   same files, using publish_files with mode replace (index.html, app.js, style.css, back.webp, cards.json, art.json,
   printings.json, samples.json, peerjs.min.js, fonts/, sp/). An artifact version holds at most 512 files.
5. Check the live site: `curl -s https://raw.githubusercontent.com/ValkerieSWUTS/twin-suns-table/main/index.html | grep '?v='`
   and the Pages build (`gh api repos/ValkerieSWUTS/twin-suns-table/pages/builds/latest`).
6. Post a summary in the Twin Suns project: new cards, errata, audit result, tests, bot games, versions.

## Notes

- Order of abilities (comp rules 7.6.9-12): `pendingTrigs` sorts by nesting level (`lvl`), then the active player, then the order the player
  chose. When a player has 2 or more different abilities at the same moment and at least one has a choice, `trigOrder` waits for their choice.
  `T.hold = true` in the tests turns this off; t88 tests it with `T.hold = false`.
- Ty Yorrick: `applyFx2` and `pickDone` first make a trial run that stores nothing (`tyTrial`). If it deals ability damage for a player who
  controls Ty, that player is asked, and the step runs with the answer in `TYC`. A new way to deal damage needs `{ by, ability: true }` to count.

- The official feed draws the unique symbol (⟡) with the Cunning icon. cards.json uses `{unique}`; the update
  script keeps that fix and takes the right icon for new cards from SWUDB.
- New set mechanics need new engine code. Read the rules on https://swudb.com/rules first (the official rules
  PDF host is blocked from the cloud sessions).
- `TSURL=http://127.0.0.1:8124 node /root/tools/h.js ...` points the harness at a second server, e.g. a copy of
  the build being tested.
- Play-test baseline (2026-12-25, after the Force Table follow-up): see the latest counts in the release commit message.
  Known test-only results: Palpatine "Playing Both Sides" (no unit side to place), and abilities that need an
  "it" from an earlier step (Quinlan Vos, Tactical Droid Commander, Tobias Beckett, Lux Bonteri, Sloane).
- The official feed lists each aspect once, so cards with 2 of the same icon come without the second one. Aspect penalties count
  icons (comp rules 8.1), so update_cards.py takes the list for new cards from SWUDB; anything it can't find is listed under
  "Problems". t83 checks the cost of every card against 6 sets of leaders and base, and every way of playing a card.

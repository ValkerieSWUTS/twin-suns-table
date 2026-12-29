# Choices the game makes for the player

Finds abilities with a choice ("you may", "a unit", "each opponent") that a human player is never asked about.
Set up: `mkdir -p /root/ch /root/pt; cp dev/choices/* /root/ch/`, run `bash dev/audit.sh`, copy `/root/audit.list.json` to `/root/build/pt-list.json`.
Run `bash /root/ch/run.sh START END /root/ch/oN.json` for about 8 slices side by side (under 2 minutes), then `python3 /root/ch/an.py`.
Most lines it prints are fine (no legal target, a condition that isn't met, "ready a resource"), so read them.

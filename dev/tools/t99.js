// Plan: the pop-up stays until a hand card is on the bottom of the deck, 2026-12-31
const { execFileSync } = require('child_process'); const fs = require('fs');
try { console.log(execFileSync('timeout', ['200', 'node', '/root/tools/h.js', fs.readFileSync('/root/tools/t99.txt', 'utf8')], { encoding: 'utf8', env: { ...process.env, N: '2' } })); } catch (e) { console.log('THROW ' + (e.stdout || e.message)); }

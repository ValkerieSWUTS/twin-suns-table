// Exploit on cards played from the discard pile or resources, and Pilot cards for A Fine Addition, 2026-12-29
const { execFileSync } = require('child_process'); const fs = require('fs');
try { console.log(execFileSync('timeout', ['200', 'node', '/root/tools/h.js', fs.readFileSync('/root/tools/t96.txt', 'utf8')], { encoding: 'utf8', env: { ...process.env, N: '2' } })); } catch (e) { console.log('THROW ' + (e.stdout || e.message)); }

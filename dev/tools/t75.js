// inherit, purge, Bolster and other Legacy of Skywalker cards
const { execFileSync } = require('child_process'); const fs = require('fs');
try { console.log(execFileSync('timeout', ['200', 'node', '/root/tools/h.js', fs.readFileSync('/root/tools/t75.txt', 'utf8')], { encoding: 'utf8' })); } catch (e) { console.log('THROW ' + (e.stdout || e.message)); }

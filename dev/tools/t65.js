// last 8 one-off cards
const { execFileSync } = require('child_process'); const fs = require('fs');
try { console.log(execFileSync('timeout', ['200', 'node', '/root/tools/h.js', fs.readFileSync('/root/tools/t65.txt', 'utf8')], { encoding: 'utf8' })); } catch (e) { console.log('THROW ' + (e.stdout || e.message)); }

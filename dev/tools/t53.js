// card-wide automation batch: credits, Advantage, Use the Force, conditions, take control, filters, attached unit, play windows
const { execFileSync } = require('child_process'); const fs = require('fs');
try { console.log(execFileSync('timeout', ['200', 'node', '/root/tools/h.js', fs.readFileSync('/root/tools/t53.txt', 'utf8')], { encoding: 'utf8' })); } catch (e) { console.log('THROW ' + (e.stdout || e.message)); }

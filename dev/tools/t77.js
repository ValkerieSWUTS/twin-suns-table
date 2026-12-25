// They Hate That Ship: opponent creates 2 ready TIE Fighters, then play a Vehicle for 3 less
const { execFileSync } = require('child_process'); const fs = require('fs');
try { console.log(execFileSync('timeout', ['200', 'node', '/root/tools/h.js', fs.readFileSync('/root/tools/t77.txt', 'utf8')], { encoding: 'utf8', env: { ...process.env, N: '2' } })); } catch (e) { console.log('THROW ' + (e.stdout || e.message)); }

// leader pilots: attached unit is a leader unit and gains the leader's quoted abilities while attached
const { execFileSync } = require('child_process'); const fs = require('fs');
try { console.log(execFileSync('timeout', ['200', 'node', '/root/tools/h.js', fs.readFileSync('/root/tools/t78.txt', 'utf8')], { encoding: 'utf8', env: { ...process.env, N: '1' } })); } catch (e) { console.log('THROW ' + (e.stdout || e.message)); }

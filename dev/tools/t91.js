// two defenders, damage order, Condemn, Shadow Caster, 2026-12-28
const { execFileSync } = require('child_process'); const fs = require('fs');
try { console.log(execFileSync('timeout', ['200', 'node', '/root/tools/h.js', fs.readFileSync('/root/tools/t91.txt', 'utf8')], { encoding: 'utf8', env: { ...process.env, N: '1' } })); } catch (e) { console.log('THROW ' + (e.stdout || e.message)); }

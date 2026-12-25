// per-card fixes and follow-up sentences (Force Table review, 2026-12-25)
const { execFileSync } = require('child_process'); const fs = require('fs');
try { console.log(execFileSync('timeout', ['200', 'node', '/root/tools/h.js', fs.readFileSync('/root/tools/t81.txt', 'utf8')], { encoding: 'utf8', env: { ...process.env, N: '1' } })); } catch (e) { console.log('THROW ' + (e.stdout || e.message)); }

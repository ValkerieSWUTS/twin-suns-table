// always-on ability audit: node passives.js   (part of the monthly update check)
const { execFileSync } = require('child_process'); const fs = require('fs');
console.log(execFileSync('timeout', ['200', 'node', '/root/tools/h.js', fs.readFileSync('/root/tools/passives.txt', 'utf8')], { encoding: 'utf8', env: { ...process.env, N: '1' } }));

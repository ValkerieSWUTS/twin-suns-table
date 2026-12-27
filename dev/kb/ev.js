// node ev.js "js expression using T (window.__ts)"... : evaluate in a solo game page
const { chromium } = require('/root/tools/node_modules/playwright-core');
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});const p=await b.newPage();await p.goto('http://127.0.0.1:8123/index.html#solo');await p.waitForSelector('#sdeck');await p.waitForTimeout(600);await p.selectOption('#sn','1');await p.selectOption('#sai','off');await p.click('[data-act=solo]');await p.waitForTimeout(900);
for(const x of process.argv.slice(2)){try{console.log(JSON.stringify(await p.evaluate(x=>{const T=window.__ts;return (0,eval)('(T=>('+x+'))')(T)},x)))}catch(e){console.log('ERR',String(e).slice(0,300))}}await b.close()})()

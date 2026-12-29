// The site name at the top: the new name shows everywhere, and it goes to the Home Page, asking first when a game is running. usage: node home.js
const { PeerServer } = require('peer'); const { chromium } = require('/root/tools/node_modules/playwright-core');
const PORT = +(process.env.PORT || 9005), U = (process.env.TSURL || 'http://127.0.0.1:8123') + '/index.html?peerhost=127.0.0.1&peerport=' + PORT, NAME = 'The Outer Rim';
let bad = 0; const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n, v ? '' : JSON.stringify(x)); };
(async () => {
  PeerServer({ port: PORT, path: '/', host: '127.0.0.1' }); const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-features=WebRtcHideLocalIpsWithMdns'] }); const errs = [];
  const shot = async (p, n) => { if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/${n}.png` }); };
  const mk = async (h, vp) => { const c = await b.newContext({ viewport: vp || { width: 1200, height: 900 } }); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(U + h); await p.waitForSelector('main .page'); return p; };
  const agree = async p => { for (const c of await p.$$('.tchk')) await c.check(); await p.click('[data-act=termsgo]'); };
  const home = p => p.evaluate(() => location.hash === '#play' && !!document.querySelector('[data-act=create]') && !window.__ts.GAME && document.querySelector('#modal').hidden);
  const inGame = p => p.waitForFunction(() => window.__ts.GAME?.meta && document.querySelector('.table, .lobby, [data-act=leave]'), null, { timeout: 15000 });
  const A = await mk('#rules'); ok('title', await A.title() === NAME && (await A.textContent('.brand')).trim() === NAME); ok('disclaimer uses the name', (await A.textContent('.foot')).startsWith(NAME));
  for (const h of ['rules', 'decks', 'cards', 'solo', 'legal']) { await A.evaluate(x => { location.hash = x; }, h); await A.waitForTimeout(150); await A.evaluate(() => scrollTo(0, 500)); await A.click('.brand'); ok('home from ' + h, await home(A) && await A.evaluate(() => scrollY === 0)); }
  ok('old name is gone', !/Twin Suns Table/.test(await A.content())); await shot(A, 'home');
  await A.focus('.brand'); await A.click('#nav [data-nav=rules]'); await A.focus('.brand'); await A.keyboard.press('Enter'); ok('works from the keyboard', await home(A));
  // playtest
  await A.click('#nav [data-nav=solo]'); await A.click('[data-act=solo]'); await inGame(A); await A.click('.brand'); ok('playtest asks first', await A.evaluate(() => !!window.__ts.GAME && /playtest is kept/.test(document.querySelector('#modal').textContent))); await shot(A, 'ask');
  await A.click('#modal [data-act=mclose]'); ok('close stays in the game', await A.evaluate(() => !!window.__ts.GAME && document.querySelector('#modal').hidden));
  await A.click('.brand'); await A.click('[data-act=homego]'); ok('then goes home', await home(A)); await A.click('#nav [data-nav=solo]'); ok('playtest can be continued', !!(await A.$('[data-act=soloresume]')));
  // online table
  await A.click('.brand'); await A.fill('#myname', 'Ana'); await A.click('[data-act=create]'); await agree(A); await inGame(A); const code = await A.evaluate(() => window.__ts.NET.code); await A.evaluate(() => { const m = document.querySelector('#modal [data-act=mclose]'); if (m) m.click(); });
  const B = await mk('#join-' + code); await B.fill('#myname', 'Ben'); await B.click('[data-act=netjoin]'); await agree(B); await B.waitForFunction(() => window.__ts.GAME?.view === 's1', null, { timeout: 15000 });
  await B.click('.brand'); ok('guest is told how to return', /same invite link/.test(await B.textContent('#modal'))); await B.click('[data-act=homego]'); ok('guest goes home', await home(B) || await B.evaluate(() => !window.__ts.GAME));
  await A.click('.brand'); ok('host is warned', /stops for everyone/.test(await A.textContent('#modal'))); await A.click('[data-act=homego]'); ok('host goes home, table can be reopened', await A.evaluate(() => !window.__ts.GAME && !!document.querySelector('[data-act=netreopen]')));
  await A.click('[data-act=netreopen]'); ok('the same table opens again', await A.waitForFunction(c => window.__ts.NET.code === c && window.__ts.GAME?.meta, code, { timeout: 15000 }).then(() => true, () => false));
  // phone
  const M = await mk('#solo', { width: 360, height: 740 }); const wide = () => M.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok('phone: page fits', await wide() <= 0, await wide()); await shot(M, 'phone'); await M.click('[data-act=solo]'); await inGame(M); ok('phone: table fits', await wide() <= 0, await wide()); await shot(M, 'phone-table'); await M.click('.brand'); ok('phone: asks first', !!(await M.$('[data-act=homego]')));
  ok('no page errors', !errs.length, errs); console.log(bad ? bad + ' FAILED' : 'all ok'); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message.slice(0, 600)); process.exit(1); });

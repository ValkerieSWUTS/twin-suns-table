const fs = require('fs');
module.exports = async (ctx) => { await ctx.addInitScript(() => { try { localStorage.setItem('ts-terms', JSON.stringify({ v: '2026-12-29', t: 1 })); } catch { } }); let s = fs.readFileSync(process.env.APP || '/root/build/app.js', 'utf8'); const r = (a, b) => { if (!s.includes(a)) throw new Error('patch ' + a); s = s.replace(a, b); };
  r("const isBot = s => !!GAME?.meta?.seats?.[s]?.bot;", "const isBot = s => !!GAME?.meta?.seats?.[s]?.bot || !!(window.__auto && s === window.__auto);");
  r("if (isBot(tr.s)) { if (!isHost()) return; startTrig", "if (isBot(tr.s)) { if (!isHost() && !window.__auto) return; startTrig");
  r("if (!GAME || !isHost() || !aiLevel()", "if (!GAME || (!isHost() && !window.__auto) || !aiLevel()");
  r("const aiLevel = () => GAME?.meta?.ai || null;", "const aiLevel = () => window.__auto ? 'hard' : GAME?.meta?.ai || null;");
  r("window.__ts = {", "window.__ts = { aiPick,");
  await ctx.route('**/app.js*', x => x.fulfill({ body: s, contentType: 'application/javascript' })); };

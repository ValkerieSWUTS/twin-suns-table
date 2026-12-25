// t47: Lom Pyke, Making a Withdrawal — each opponent yes/no, heal, then 2 XP per yes
const { execFileSync } = require('child_process');
const run = (b, n) => execFileSync('node', [__dirname + '/h.js', b], { env: { ...process.env, N: String(n) } }).toString().split('\n').filter(l => !/proxy|redirector|README|If a host|404/.test(l)).join('\n');
console.log('--- 3 opponents: human yes, human no, bot', run(String.raw`const r={};
for (const l of Object.keys(T.GAME.seats.s0.cards).filter(i=>T.GAME.seats.s0.cards[i].z==='leader')) T.setCard(l,{c:F('Count Dooku','Offering Aid').id});
const lom=T.CARDS.find(c=>c.n==='Lom Pyke'&&/Withdrawal/i.test(c.st||c.s||'')); RES('s0',9); PUT('s0','s0-h',lom,'hand'); PUT('s0','s0-u',V('Ground',5),'ground');
T.mp({seats:{s3:{bot:true}}}); for (const s of ['s1','s2','s3']) T.setCard(T.baseOf(s),{d:10}); await W(100);
T.playCard('s0-h'); await W(800); r.log0=LOG(3);
const btns=()=>[...document.querySelectorAll('[data-act=trig-yes],[data-act=trig-no]')].map(b=>b.textContent+' @'+b.dataset.id);
r.ask1={tr:TR(), btn:btns()}; document.querySelector('[data-act=trig-yes]')?.click(); await W(600);
r.ask2={tr:TR(), btn:btns()}; document.querySelector('[data-act=trig-no]')?.click(); await W(1500);
r.after={tr:TR(), bases:['s1','s2','s3'].map(s=>T.inst(T.baseOf(s)).d), log:LOG(7)};
for (let k=0;k<3;k++){ const p=document.querySelector('[data-act=trig-pick]'); if(!p) break; p.click(); await W(250); document.querySelector('.cd[data-i="s0-h"]')?.click(); await W(500); }
r.xp={lom:T.inst('s0-h')?.xp||T.inst('s0-h')?.x, unit:T.inst('s0-u')?.xp, raw:JSON.stringify(T.inst('s0-h')).slice(0,200), tr:TR(), log:LOG(3)}; return r;`, 3));
console.log('--- bot plays it', run(String.raw`const r={}; const lom=T.CARDS.find(c=>c.n==='Lom Pyke'&&/Withdrawal/i.test(c.st||c.s||'')); T.mp({seats:{s1:{bot:true}}}); RES('s1',9); PUT('s1','s1-h',lom,'hand'); T.setCard(T.baseOf('s0'),{d:7}); await W(100);
T.GAME.meta.active='s1'; T.mp({active:'s1'}); T.playCard('s1-h','s1'); await W(900); r.tr=TR(); r.btn=[...document.querySelectorAll('[data-act=trig-yes],[data-act=trig-no]')].map(b=>b.textContent); document.querySelector('[data-act=trig-yes]')?.click(); await W(2500); r.base0=T.inst(T.baseOf('s0')).d; r.lom=JSON.stringify(T.inst('s1-h')).slice(0,160); r.log=LOG(6); return r;`, 1));

console.log('--- bot plays it, human says no', run(String.raw`const r={}; const lom=T.CARDS.find(c=>c.n==='Lom Pyke'&&/Withdrawal/i.test(c.st||c.s||'')); T.mp({seats:{s1:{bot:true}}}); RES('s1',9); PUT('s1','s1-h',lom,'hand'); T.setCard(T.baseOf('s0'),{d:7}); await W(100);
T.GAME.meta.active='s1'; T.mp({active:'s1'}); T.playCard('s1-h','s1'); await W(900); r.tr=TR(); r.btn=[...document.querySelectorAll('[data-act=trig-yes],[data-act=trig-no]')].map(b=>b.textContent); document.querySelector('[data-act=trig-no]')?.click(); await W(2500); r.base0=T.inst(T.baseOf('s0')).d; r.lom=JSON.stringify(T.inst('s1-h')).slice(0,160); r.log=LOG(6); return r;`, 1));

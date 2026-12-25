// t46: Defiant Hammerhead yes/no and Salvaged Materials regroup defeat
const { run } = require('./t43.js');
const hdr = String.raw`for (const l of Object.keys(T.GAME.seats.s0.cards).filter(i=>T.GAME.seats.s0.cards[i].z==='leader')) T.setCard(l,{c:F('Count Dooku','Offering Aid').id});
const click=async s=>{ document.querySelector(s)?.click(); await W(350); };
const hh=T.CARDS.find(c=>c.n==='Defiant Hammerhead');
const atk=async (tgt)=>{ T.startAttack('s0-hh',tgt); await W(600); return [...document.querySelectorAll('[data-act^=trig]')].map(b=>b.textContent); };`;
for (const ans of ['yes', 'no']) console.log('--- hammerhead ' + ans, run(hdr + String.raw`
PUT('s0','s0-hh',hh,'space'); PUT('s1','s1-e',V('Space',6),'space'); await W(100); r.p=T.stats('s0-hh').p;
r.btn=await atk('s1-e'); await click('[data-act=trig-${ans}]'); await W(300); document.querySelector('[data-act=m-resolve]')?.click(); await W(1500);
r.res={hh:T.inst('s0-hh')?.z, e:{z:T.inst('s1-e')?.z,d:T.inst('s1-e')?.d}, log:LOG(5)}; return r;`));
console.log('--- hammerhead base', run(hdr + String.raw`
PUT('s0','s0-hh',hh,'space'); await W(100); r.btn=await atk(T.baseOf('s1')); await W(300); document.querySelector('[data-act=m-resolve]')?.click(); await W(1500); r.res={hh:T.inst('s0-hh')?.z, log:LOG(4)}; return r;`));
console.log('--- hammerhead bot', run(hdr + String.raw`
T.mp({seats:{s0:{bot:true}}}); PUT('s0','s0-hh',hh,'space'); PUT('s1','s1-e',V('Space',6),'space'); await W(100); T.startAttack('s0-hh','s1-e'); await W(3000); r.res={hh:T.inst('s0-hh')?.z, e:T.inst('s1-e')?.z, log:LOG(5)}; return r;`));
console.log('--- salvaged', run(hdr + String.raw`
const item=T.CARDS.find(c=>c.t==='Upgrade'&&(c.tr||[]).includes('Item')&&c.c>=2&&c.c<=4&&!/Attach to|When Played/.test(c.tx||''));
RES('s0',8); PUT('s0','s0-u',V('Ground',5),'ground'); PUT('s0','s0-it',item,'discard'); PUT('s0','s0-h',F('Salvaged Materials'),'hand'); await W(80);
T.playCard('s0-h'); await W(800); r.pick=T.GAME.meta.cpick?.title; await click('[data-act=cpk][data-i="s0-it"]'); await click('[data-act=cpkgo]'); await W(600);
r.mode=T.UI.mode?.kind; document.querySelector('.cd[data-i="s0-u"]')?.click(); await W(600); r.it1={z:T.inst('s0-it')?.z, at:T.inst('s0-it')?.at}; r.delay=Object.values(T.GAME.meta.delay||{}).filter(Boolean).map(d=>d.act); r.log=LOG(4);
T.runDelays(); await W(300); r.it2=T.inst('s0-it')?.z; r.log2=LOG(2);
// copy that left play and came back: no defeat
PUT('s0','s0-it2',item,'discard'); PUT('s0','s0-h3',F('Salvaged Materials'),'hand'); await W(50); T.playCard('s0-h3'); await W(800); await click('[data-act=cpk][data-i="s0-it2"]'); await click('[data-act=cpkgo]'); await W(600); document.querySelector('.cd[data-i="s0-u"]')?.click(); await W(600);
T.moveTo('s0-it2','hand'); await W(100); T.moveTo('s0-it2','up',{at:'s0-u'}); await W(200); T.runDelays(); await W(300); r.back=T.inst('s0-it2')?.z; r.log3=LOG(2); return r;`));

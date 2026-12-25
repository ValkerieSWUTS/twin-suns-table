// t51: Trench Run
const { run } = require('./t43.js');
console.log('--- trench run', run(String.raw`
const click=async s=>{ document.querySelector(s)?.click(); await W(350); };
for (const l of Object.keys(T.GAME.seats.s0.cards).filter(i=>T.GAME.seats.s0.cards[i].z==='leader')) T.setCard(l,{c:F('Count Dooku','Offering Aid').id});
const ftr=T.CARDS.find(c=>c.t==='Unit'&&(c.tr||[]).includes('Fighter')&&(c.ar||[]).includes('Space')&&c.h>=5&&!/On Attack|When Played|Ambush|Shielded/.test(c.tx||''));
PUT('s0','s0-f',ftr,'space'); DECK('s1',[T.CARDS.find(c=>c.t==='Unit'&&c.c===1),T.CARDS.find(c=>c.t==='Unit'&&c.c===4),V('Ground',3)]); PUT('s0','s0-tr',F('Trench Run'),'hand'); RES('s0',6); await W(80);
const p0=T.stats('s0-f').p; T.playCard('s0-tr'); await W(700); await click('[data-act=trig-pick]'); r.glow=[...document.querySelectorAll('.glow-trig')].map(e=>e.dataset.i); await click('.cd[data-i="s0-f"]'); await W(300);
const b1=T.baseOf('s1'); await click('.cd[data-i="'+b1+'"]'); await W(900); r.tr=TR(); r.btn=[...document.querySelectorAll('[data-act^=trig]')].map(b=>b.textContent);
r.mid={d:T.inst('s0-f').d, disc:T.zoneList('s1','discard').map(i=>T.def(T.inst(i)).c), log:LOG(4)}; await click('[data-act=m-resolve]'); await W(1500);
r.end={p0, f:{z:T.inst('s0-f').z, d:T.inst('s0-f').d, gta:!!T.inst('s0-f').gta}, base:T.inst(b1).d, log:LOG(4)}; return r;`));

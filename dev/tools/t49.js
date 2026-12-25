// t49: Poe Dameron (I Can Fly Anything) attaches himself; other attach-as-pilot cards
const { run } = require('./t43.js');
const hdr = String.raw`const click=async s=>{ document.querySelector(s)?.click(); await W(350); };
const veh=T.CARDS.filter(c=>c.t==='Unit'&&(c.tr||[]).includes('Vehicle')&&(c.tr||[]).includes('Fighter')&&(c.ar||[]).includes('Space')&&!/When Played|Ambush|Pilot/.test(c.tx||''));
const pick=async (id)=>{ await click('[data-act=trig-pick]'); const g=[...document.querySelectorAll('.glow-trig')].map(e=>e.dataset.i); await click('.cd[data-i="'+id+'"]'); await W(400); return g; };`;
console.log('--- poe leader', run(hdr + String.raw`
const poe=T.CARDS.find(c=>c.n==='Poe Dameron'&&c.t==='Leader'); const L=Object.keys(T.GAME.seats.s0.cards).find(i=>T.GAME.seats.s0.cards[i].z==='leader'); T.setCard(L,{c:poe.id,ex:false});
PUT('s0','s0-v1',veh[0],'space'); PUT('s0','s0-v2',veh[1],'space'); PUT('s0','s0-g',V('Ground',3),'ground'); PUT('s1','s1-v',veh[2],'space'); RES('s0',6); await W(80);
r.acts=T.actionsOf(L).map(a=>a.label); T.useAction(L,0,'s0'); await W(500); r.glow=await pick('s0-v1'); r.poe={z:T.inst(L).z, at:T.inst(L).at, side:T.inst(L).side}; r.v1=T.stats('s0-v1'); r.log=LOG(3);
// back side: move to the other vehicle
T.mp({round:(T.GAME.meta.round||1)+1}); await W(80); r.acts2=T.actionsOf(L).map(a=>a.label+': '+a.body.slice(0,50)); T.useAction(L,0,'s0'); await W(500); r.glow2=await pick('s0-v2'); r.poe2={z:T.inst(L).z, at:T.inst(L).at}; r.log2=LOG(2); return r;`));
for (const [nm, sub, tgt, pre] of [['Poe Dameron','One Hell','s0-v1','pay'],['Sidon Ithano','Corsair','s1-v',''],['Pantoran Starship Thief','','s1-v','pay']]) console.log('--- '+nm, run(hdr + String.raw`
PUT('s0','s0-v1',veh[0],'space'); PUT('s1','s1-v',veh[1],'space'); RES('s0',10); await W(80);
const c=T.CARDS.find(x=>x.n==='${nm}'&&(!'${sub}'||(x.s||'').includes('${sub}'))); PUT('s0','s0-p',c,'hand'); await W(50); T.playCard('s0-p',0); await W(800); r.tr=TR();
if ('${pre}') { await click('[data-act=trig-apply]'); await W(500); r.tr2=TR(); }
r.glow=await pick('${tgt}'); r.res={z:T.inst('s0-p')?.z, at:T.inst('s0-p')?.at, tgt:T.stats('${tgt}'), ctrl:T.inst('${tgt}')?.ctrl||null, tokens:Object.values(T.GAME.seats.s0.cards).filter(x=>x.tok&&['space','ground'].includes(x.z)).map(x=>x.tok), log:LOG(3)}; return r;`));
console.log('--- phantom', run(hdr + String.raw`
const gh=T.CARDS.find(x=>x.n==='The Ghost'&&x.t==='Unit'); const ph=T.CARDS.find(x=>x.n==='Phantom II'); PUT('s0','s0-gh',gh,'space'); PUT('s0','s0-ph',ph,'space'); RES('s0',4); await W(80); const p0=T.stats('s0-gh');
T.useAction('s0-ph',0,'s0'); await W(500); r.glow=await pick('s0-gh'); r.res={z:T.inst('s0-ph')?.z, at:T.inst('s0-ph')?.at, before:p0, after:T.stats('s0-gh'), log:LOG(2)}; return r;`));

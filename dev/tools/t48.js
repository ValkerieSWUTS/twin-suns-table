// t48: Millennium Falcon (enters ready, regroup pay-or-return), lose all abilities (Kazuda, Imprisoned, Tree Remembers), conditional enters ready
const { run } = require('./t43.js');
const hdr = String.raw`const click=async s=>{ document.querySelector(s)?.click(); await W(350); };
const fal=T.CARDS.find(c=>c.n==='Millennium Falcon'&&/Piece of Junk/.test(c.s||''));`;
console.log('--- read', run(hdr + String.raw`
for (const t of ['A friendly unit loses all abilities for this round. Take an extra action after this one.','An enemy unit loses all abilities for this phase. If it costs 3 or less, defeat it.','Choose up to 3 units. Those units lose all abilities for this round.','Choose a unit. It loses all abilities for this phase. Then, if you control a FORCE unit, pay any number of resources']) r[t.slice(0,30)]=JSON.stringify(T.readFx(t)).slice(0,260);
for (const n of ['Victor Squadron','Corellian Hounds','Luke Skywalker','Rose Tico','Salacious Crumb','Elzar Mann']) { const c=T.CARDS.find(x=>x.n===n&&/enters play ready/.test(x.tx||'')); r['ready '+n]=T.entersReady?T.entersReady('s0',c):'noexp'; }
return r;`));
console.log('--- falcon', run(hdr + String.raw`
RES('s0',8); PUT('s0','s0-f',fal,'hand'); await W(50); T.playCard('s0-f',3); await W(500); r.enter={z:T.inst('s0-f')?.z, ex:T.inst('s0-f')?.ex, log:LOG(2)};
// regroup: yes
T.setCard('s0-f',{ex:true}); T.regroupReady('s0'); await W(500); r.btn=[...document.querySelectorAll('[data-act=trig-yes],[data-act=trig-no]')].map(b=>b.textContent+(b.disabled?' (off)':'')); const r0=T.readyRes('s0').length; await click('[data-act=trig-yes]'); await W(300); r.yes={z:T.inst('s0-f')?.z, paid:r0-T.readyRes('s0').length, log:LOG(1)};
// regroup: no
T.regroupReady('s0'); await W(500); await click('[data-act=trig-no]'); await W(300); r.no={z:T.inst('s0-f')?.z, log:LOG(1)};
// bot with no resources returns it
PUT('s0','s0-f2',fal,'space'); for (const i of T.zoneList('s0','resource')) T.moveTo(i,'discard'); T.mp({seats:{s0:{bot:true}}}); await W(100); T.regroupReady('s0'); await W(1500); r.botNoRes={z:T.inst('s0-f2')?.z, log:LOG(2)}; return r;`));
console.log('--- kazuda + falcon', run(hdr + String.raw`
const kz=T.CARDS.find(c=>c.n==='Kazuda Xiono'&&c.t==='Leader'); const L=Object.keys(T.GAME.seats.s0.cards).find(i=>T.GAME.seats.s0.cards[i].z==='leader'); T.setCard(L,{c:kz.id,ex:false});
PUT('s0','s0-f',fal,'space'); RES('s0',4); await W(80); r.acts=T.actionsOf(L).map(a=>a.label+': '+a.body.slice(0,60));
T.useAction(L,0,'s0'); await W(500); await click('[data-act=trig-pick]'); r.glow=[...document.querySelectorAll('.glow-trig')].map(e=>e.dataset.i); await click('.cd[data-i="s0-f"]'); await W(500);
r.after={noab:JSON.stringify(T.inst('s0-f').noab), tx:T.def(T.inst('s0-f')).tx, xact:T.GAME.meta.xact, tr:TR(), log:LOG(3)};
T.endTurn('s0'); await W(200); r.active1=T.GAME.meta.active; r.log2=LOG(1);
T.setCard('s0-f',{ex:true}); T.regroupReady('s0'); await W(500); r.regroupTr=TR(); r.fz=T.inst('s0-f')?.z;
T.mp({round:(T.GAME.meta.round||1)+1}); await W(100); r.nextRoundTx=(T.def(T.inst('s0-f')).tx||'').slice(0,40); return r;`));
console.log('--- imprisoned', run(hdr + String.raw`
const imp=T.CARDS.find(c=>c.n==='Imprisoned'); PUT('s1','s1-f',fal,'space'); PUT('s0','s0-i',imp,'hand'); RES('s0',6); await W(80);
T.moveTo('s0-i','up',{at:'s1-f'}); await W(400); r.tx=T.def(T.inst('s1-f')).tx; r.log=LOG(1); T.moveTo('s0-i','discard'); await W(200); r.txAfter=(T.def(T.inst('s1-f')).tx||'').slice(0,30);
const sent=T.CARDS.find(c=>c.t==='Unit'&&(c.kw||[]).includes('Sentinel')&&/^Sentinel/.test(c.tx||'')); PUT('s1','s1-s',sent,'ground'); PUT('s0','s0-i2',imp,'hand'); await W(50); T.moveTo('s0-i2','up',{at:'s1-s'}); await W(400); r.sentKw=T.def(T.inst('s1-s')).kw; r.sentTx=T.def(T.inst('s1-s')).tx; return r;`));

// t44: full flows for bases (Mystic, Tomb, Sundari, Daimyo) and other multi-attack events
const { run } = require('./t43.js');
console.log('--- base flows', run(String.raw`
const b=B('s0'); PUT('s0','s0-u',V('Ground',5),'ground'); PUT('s1','s1-e',V('Ground',6),'ground');
const clr=()=>{ for (const k of Object.keys(T.GAME.meta.trig||{})) T.mp({trig:{[k]:null}}); T.mp({cpick:null}); };
const click=async s=>{ document.querySelector(s)?.click(); await W(350); };
// Mystic Monastery x4
T.setCard(b,{c:F('Mystic Monastery').id,gu:0}); await W(60); r.mystic=[];
for (let k=0;k<4;k++){ clr(); T.sp('s0',{force:false}); T.GAME.seats.s0.force=false; const ok=T.useAction(b,0,'s0'); await W(300); await click('[data-act=trig-apply]'); r.mystic.push({ok, block:T.actionBlock?T.actionBlock(b,T.actionsOf(b)[0],'s0'):null, force:T.GAME.seats.s0.force}); }
// Tomb: exhaust a friendly ready unit, then Force
clr(); T.sp('s0',{force:false}); T.GAME.seats.s0.force=false; T.setCard(b,{c:F('Tomb of Eilram').id,ex:false}); T.setCard('s0-u',{ex:false}); await W(60);
T.useAction(b,0,'s0'); await W(300); await click('[data-act=trig-pick]'); r.tombGlow=[...document.querySelectorAll('.glow-trig')].map(e=>e.dataset.i);
await click('.cd[data-i="s0-u"]'); await W(400); r.tomb={u:st('s0-u'), force:T.GAME.seats.s0.force, tr:TR(), log:LOG(3)};
// Sundari: resource a hand card ready, delayed defeat at regroup
clr(); for (const l of Object.keys(T.GAME.seats.s0.cards).filter(i=>T.GAME.seats.s0.cards[i].z==='leader').slice(0,1)) T.setCard(l,{side:'U',z:'ground'}); T.setCard(b,{c:F('Sundari Palace').id,epa:false}); PUT('s0','s0-h9',V('Ground'),'hand'); await W(60); const r0=T.zoneList('s0','resource').length;
T.useAction(b,0,'s0'); await W(300); await click('[data-act=trig-apply]'); r.sPick=!!T.GAME.meta.cpick; await click('[data-act=cpk][data-i="s0-h9"]'); await click('[data-act=cpkgo]');
r.sundari={res:T.zoneList('s0','resource').length-r0, ex:T.inst('s0-h9')?.ex, z:T.inst('s0-h9')?.z, delay:Object.values(T.GAME.meta.delay||{}).filter(Boolean).map(d=>d.body), log:LOG(2)};
T.runDelays(); await W(300); r.sundariRegroup={res:T.zoneList('s0','resource').length-r0, log:LOG(1)};
// Daimyo: off-aspect card cost
clr(); const myAs=new Set(T.aspectsOf?T.aspectsOf('s0'):[]); const off=T.CARDS.filter(c=>c.t==='Unit'&&c.c===3&&(c.as||[]).length===1&&['Vigilance','Command','Aggression','Cunning'].includes(c.as[0])).find(c=>{PUT('s0','s0-h8',c,'hand'); return T.costOf('s0',c,'s0-h8')>3;}); PUT('s0','s0-h8',off,'hand'); await W(50);
r.costBefore=T.costOf('s0',off,'s0-h8'); T.setCard(b,{c:F("Daimyo's Palace").id,epa:false}); await W(50); T.useAction(b,0,'s0'); await W(300); r.costAfter=T.costOf('s0',off,'s0-h8'); r.dlog=LOG(1);
return r;`));
console.log('--- multi attack', run(String.raw`
const out={};
for (const n of ['Outflank','Attack Run','Headhunting','Mon Mothma','Rebel Assault','Brothers','Strike True','Fleet Coordination']) { const c=T.CARDS.find(x=>x.n===n); if(!c){out[n]='missing';continue;} const e=T.readFx(c.tx||''); out[n]=e?JSON.stringify({k:e.k,multi:e.multi,left:e.left,w:e.w,traits:e.traits,exOk:e.exOk,noBase:e.noBase,nodmg:e.nodmg,btr:e.btr,rest:(e.rest||'').slice(0,60)}):'NULL: '+(c.tx||'').slice(0,80); }
r.read=out;
// Rebel Assault-like flow: Then attack with another
const ra=T.CARDS.find(x=>x.n==='Rebel Assault'); const rb=T.CARDS.filter(c=>c.t==='Unit'&&(c.tr||[]).includes('Rebel')&&(c.ar||[]).includes('Ground')&&!/On Attack|When Attack|Ambush/.test(c.tx||'')&&c.h>=3);
for (const l of Object.keys(T.GAME.seats.s0.cards).filter(i=>T.GAME.seats.s0.cards[i].z==='leader')) T.setCard(l,{c:F('Count Dooku','Offering Aid').id});
if (ra) { PUT('s0','s0-q1',rb[0],'ground'); PUT('s0','s0-q2',rb[1],'ground'); PUT('s1','s1-e',V('Ground',8),'ground'); PUT('s0','s0-ra',ra,'hand'); RES('s0',10); await W(80);
 T.playCard('s0-ra'); await W(600); document.querySelector('[data-act=trig-pick]')?.click(); await W(250); r.raGlow1=[...document.querySelectorAll('.glow-trig')].map(e=>e.dataset.i);
 document.querySelector('.cd[data-i="s0-q1"]')?.click(); await W(300); document.querySelector('.cd[data-i="s1-e"]')?.click(); await W(300); document.querySelector('[data-act=m-resolve]')?.click(); await W(1300);
 r.raMid={tr:TR(), log:LOG(3)}; document.querySelector('[data-act=trig-pick]')?.click(); await W(250); r.raGlow2=[...document.querySelectorAll('.glow-trig')].map(e=>e.dataset.i);
 document.querySelector('.cd[data-i="s0-q2"]')?.click(); await W(300); document.querySelector('.cd[data-i="s1-e"]')?.click(); await W(300); document.querySelector('[data-act=m-resolve]')?.click(); await W(1300); r.raEnd={e:st('s1-e'), tr:TR(), log:LOG(3)}; }
// Mon Mothma: When Played, any number of other units even if exhausted, no bases
const mm=T.CARDS.find(x=>x.n==='Mon Mothma'&&/any number of other units/.test(x.tx||'')); r.mmRead=JSON.stringify(T.readFx((mm.tx||'').replace(/^[\s\S]*?When Played:\s*/,''))).slice(0,300);
const yu=T.CARDS.find(x=>x.n==='Colonel Yularen'&&/costs less than it/.test(x.tx||'')); r.yuActs=T.actionsOf? null:null;
return r;`));
console.log('--- bot brothers', run(String.raw`
const us=T.CARDS.filter(c=>c.t==='Unit'&&c.u&&(c.ar||[]).includes('Ground')&&c.p>=2&&c.h>=4&&!/Ambush|When Attack|On Attack/.test(c.tx||''));
T.mp({seats:{s1:{bot:true}}}); PUT('s1','s1-a',us[0],'ground'); PUT('s1','s1-b',us[1],'ground'); PUT('s0','s0-e',V('Ground',8),'ground'); RES('s1',8); PUT('s1','s1-h',F('Brothers'),'hand');
T.GAME.meta.active='s1'; T.mp({active:'s1'}); T.playCard('s1-h','s1'); await W(5000);
r.bot={a:st('s1-a'), b:st('s1-b'), e:st('s0-e'), log:LOG(8), tr:TR()}; return r;`));

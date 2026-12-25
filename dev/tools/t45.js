// t45: play-then-rider cards (Sneak Attack, Triple Dark Raid, Unnatural Life, Nightbrother, Maz), and after-attack effects (Saw Gerrera, Flash the Vents, Asajj)
const { run } = require('./t43.js');
const hdr = String.raw`for (const l of Object.keys(T.GAME.seats.s0.cards).filter(i=>T.GAME.seats.s0.cards[i].z==='leader')) T.setCard(l,{c:F('Count Dooku','Offering Aid').id});
const clr=()=>{ for (const k of Object.keys(T.GAME.meta.trig||{})) T.mp({trig:{[k]:null}}); T.mp({cpick:null}); };
const click=async s=>{ document.querySelector(s)?.click(); await W(350); };`;
console.log('--- read', run(hdr + String.raw`
for (const n of ['Sneak Attack','Triple Dark Raid','Unnatural Life','Nightbrother','Maz Kanata','Salvaged Materials','Palpatine\'s Return','Home One','Reckless Landing']) { const c=T.CARDS.find(x=>x.n===n&&/regroup|enters play ready|Deal 4|discard pile\. It costs/.test(x.tx||'')); if(!c){r[n]='missing';continue;} const t=(c.tx||'').replace(/^[\s\S]*?(When Played|When Attack Ends): (If this unit survived, )?/,''); const e=T.readFx(t); r[n]=e?JSON.stringify({k:e.k,act:e.act,n:e.n,disc:e.disc,dtp:e.dtp,alt:e.alt,riders:e.riders,rest:(e.rest||'').slice(0,60)}):'NULL'; }
for (const n of ['Saw Gerrera','Flash the Vents','Asajj Ventress','Barrel Roll']) { const c=T.CARDS.find(x=>x.n===n&&/After completing this attack/.test(x.tx||'')); const e=T.readFx((c.tx||'').replace(/^Action \[[^\]]*\]:\s*/,'')); r[n]=e?JSON.stringify({k:e.k,after:e.after,bonus:e.bonus}):'NULL'; }
return r;`));
console.log('--- triple dark raid', run(hdr + String.raw`
const veh=T.CARDS.find(c=>c.t==='Unit'&&(c.tr||[]).includes('Vehicle')&&(c.ar||[]).includes('Space')&&c.c>=5&&c.c<=7&&!/When Played|Ambush/.test(c.tx||''));
DECK('s0',[V('Ground',3),veh,V('Ground',4)]); r.veh=veh.n; RES('s0',8); PUT('s0','s0-h',F('Triple Dark Raid'),'hand'); await W(80);
T.playCard('s0-h'); await W(800); await click('[data-act=trig-apply]'); r.pick=!!T.GAME.meta.cpick; const ids=T.GAME.meta.cpick?.elig||T.GAME.meta.cpick?.ids||[]; r.elig=ids.map(i=>T.def(T.inst(i)).n);
r.log0=LOG(3); const vi=ids.find(i=>T.def(T.inst(i)).id===veh.id)||ids[0]; if(!vi) return r; await click('[data-act=cpk][data-i="'+vi+'"]'); await click('[data-act=cpkgo]'); await W(800);
r.unit={z:T.inst(vi)?.z, ex:T.inst(vi)?.ex}; r.eop=Object.values(T.GAME.meta.eop||{}).filter(Boolean).length; r.log=LOG(4); T.runEop(); await W(200); r.afterPhase=T.inst(vi)?.z; return r;`));
console.log('--- unnatural life', run(hdr + String.raw`
RES('s0',8); const u=V('Ground',4); PUT('s0','s0-v',u,'ground'); await W(50); T.defeat('s0-v'); await W(300); PUT('s0','s0-h',F('Unnatural Life'),'hand'); await W(50);
T.playCard('s0-h'); await W(800); r.pick=!!T.GAME.meta.cpick; r.title=T.GAME.meta.cpick?.title; await click('[data-act=cpk][data-i="s0-v"]'); await click('[data-act=cpkgo]'); await W(800);
r.unit={z:T.inst('s0-v')?.z, ex:T.inst('s0-v')?.ex}; r.log=LOG(4); T.runDelays(); await W(300); r.regroup=T.inst('s0-v')?.z; return r;`));
console.log('--- saw gerrera', run(hdr + String.raw`
const saw=T.CARDS.find(c=>c.n==='Saw Gerrera'&&/After completing this attack/.test(c.tx||'')); const L=Object.keys(T.GAME.seats.s0.cards).find(i=>T.GAME.seats.s0.cards[i].z==='leader'); T.setCard(L,{c:saw.id,ex:false});
PUT('s0','s0-a',V('Ground',8),'ground'); PUT('s1','s1-e',V('Ground',2),'ground'); await W(80); const p0=T.stats('s0-a').p;
const ok=T.useAction(L,0,'s0'); await W(500); await click('[data-act=trig-pick]'); await click('.cd[data-i="s0-a"]'); await click('.cd[data-i="s1-e"]'); r.atk=JSON.stringify(T.GAME.meta.patk?.mod||T.UI.mode?.bonus||null); await click('[data-act=m-resolve]'); await W(1500);
r.res={ok, p0, a:T.inst('s0-a')?.z, e:{z:T.inst('s1-e')?.z,d:T.inst('s1-e')?.d}, log:LOG(5), tr:TR()}; return r;`));

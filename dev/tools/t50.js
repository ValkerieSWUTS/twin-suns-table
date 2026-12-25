// t50: every Bounty card — defeated by the active player, who collects it
const { run } = require('./t43.js');
console.log('--- bounties', run(String.raw`
const out={}; const units=T.CARDS.filter(c=>c.t==='Unit'&&/Bounty\s*[—–-]/.test(c.tx||'')); const ups=T.CARDS.filter(c=>c.t==='Upgrade'&&/gains:?\s*[“"]Bounty/.test(c.tx||''));
const clr=()=>{ for (const k of Object.keys(T.GAME.meta.trig||{})) T.mp({trig:{[k]:null}}); T.mp({cpick:null}); };
let n=0; PUT('s0','s0-a',V('Ground',5),'ground');
for (const c of [...units, ...ups]) { clr(); n++; const id='s1-b'+n; if (c.t==='Unit') PUT('s1',id,c,(c.ar||['Ground'])[0].toLowerCase(),{ex:/exhausted/.test(c.tx)}); else { PUT('s1',id,V('Ground',3),'ground'); PUT('s1',id+'u',c,'up',{at:id}); }
  await W(60); const L0=T.GAME.log?.length; T.defeat(id); await W(500);
  const tr=Object.values(T.GAME.meta.trig||{}).filter(Boolean); const btn=[...document.querySelectorAll('[data-act^=trig]')].map(b=>b.textContent).filter(t=>!/Done|Skip/.test(t));
  out[c.n+(c.s?' ('+c.s+')':'')]= tr.length ? 'PROMPT '+tr.map(t=>t.s+': '+(t.body||'').slice(0,50)).join(' | ')+' → '+btn.join(' / ') : 'AUTO '+LOG(2).join(' / ').slice(0,160); }
return out;`));
console.log('--- bounty details', run(String.raw`
const bo=i=>T.bountyOf(i).map(b=>b.body);
PUT('s1','s1-sy',F('Synara San'),'ground',{ex:false}); PUT('s1','s1-sx',F('Synara San'),'ground',{ex:true}); r.synaraReady=bo('s1-sy'); r.synaraExh=bo('s1-sx');
const cl=T.CARDS.find(c=>c.n==='The Client'); PUT('s1','s1-cl',cl,'ground'); r.clientOwn=bo('s1-cl');
const jb=T.CARDS.find(c=>c.n==='Jabba the Hutt'&&/Exaltedness/.test(c.s||'')); r.jabbaRead=JSON.stringify(T.readFx(jb.tx.replace(/^Action \[[^\]]*\]:\s*/,''))).slice(0,200);
PUT('s1','s1-v',V('Ground',3),'ground'); T.applyFx2?null:null;
const uq=T.CARDS.find(c=>c.t==='Unit'&&c.u&&!c.tx&&(c.ar||[]).includes('Ground'))||T.CARDS.find(c=>c.t==='Unit'&&c.u&&(c.ar||[]).includes('Ground')&&!/Bounty/.test(c.tx||''));
PUT('s1','s1-u',uq,'ground'); PUT('s1','s1-ut',F('Top Target'),'up',{at:'s1-u'}); PUT('s1','s1-nt',F('Top Target'),'up',{at:'s1-v'}); r.topUnique=bo('s1-u'); r.topNon=bo('s1-v');
PUT('s1','s1-q',F("Bounty Hunter's Quarry"),'up',{at:'s1-u'}); r.quarryUnique=bo('s1-u'); PUT('s1','s1-er',F('Enticing Reward'),'up',{at:'s1-v'}); r.enticingNon=bo('s1-v');
// Stolen Landspeeder: s0 owns it, s1 controls it; s0 defeats it and collects
PUT('s0','s0-sl',F('Stolen Landspeeder'),'ground',{ctrl:'s1'}); await W(80); T.defeat('s0-sl'); await W(900); r.stolen={z:T.inst('s0-sl')?.z, xp:T.inst('s0-sl')?.xp, ctrl:T.inst('s0-sl')?.ctrl||null, log:LOG(3)};
// Unrefusable Offer on an s1 unit, s0 collects
const for0=Object.keys(T.GAME.meta.trig||{}); for (const k of for0) T.mp({trig:{[k]:null}});
PUT('s1','s1-w',V('Ground',4),'ground'); PUT('s1','s1-uo',F('Unrefusable Offer'),'up',{at:'s1-w'}); await W(80); T.defeat('s1-w'); await W(900); r.offer={z:T.inst('s1-w')?.z, ex:T.inst('s1-w')?.ex, ctrl:T.inst('s1-w')?.ctrl||null, delay:Object.values(T.GAME.meta.delay||{}).filter(Boolean).map(d=>d.act), log:LOG(3)};
return r;`));

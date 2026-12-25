// t38: entered-play action abilities (Anakin / Padmé leaders and backs, Hello There, Disposable B1)
const { execFileSync } = require('child_process');
const pre = `const r={}; RES('s0',8); const ent=()=>(T.GAME.meta.round||0)+'-'+T.GAME.meta.phase;
const L=Object.entries(T.GAME.seats.s0.cards).filter(([i,x])=>x.z==='leader').map(([i])=>i); const lid=L[0];
const clr=()=>{ for (const k of Object.keys(T.GAME.meta.trig||{})) T.mp({trig:{[k]:null}}); };`;
const run = b => execFileSync('node', [__dirname + '/h.js', pre + b], { env: { ...process.env, N: '2' } }).toString().split('\n').filter(l => !/proxy|redirector|README|If a host|404/.test(l)).join('\n');
console.log('--- Anakin', run(`
T.setCard(lid,{c:F('Anakin Skywalker','Protect Her At All Costs').id,ex:false});
PUT('s0','s0-u1',V('Ground'),'ground',{ent:ent()}); PUT('s0','s0-old',V('Ground'),'ground');
T.useAction(lid,0,'s0'); await W(500); r.one={tr:TR(),log:LOG(1)};
T.setCard(lid,{ex:false}); T.createToken('s0','droid',1,false); await W(200);
T.useAction(lid,0,'s0'); await W(500); r.two=TR();
r.btn=[...document.querySelectorAll('[data-act^=trig]')].map(b=>b.textContent);
document.querySelector('[data-act=trig-pick]')?.click(); await W(200); r.glow=[...document.querySelectorAll('.cd')].filter(e=>/tg|glow|tgt/.test(e.className)).map(e=>e.dataset.i+':'+e.className.match(/\\S*(tg|glow)\\S*/g));
await PICK('s0-u1'); await W(400); r.after={tr:TR(),sh:T.inst('s0-u1').sh||0, oldsh:T.inst('s0-old').sh||0, log:LOG(1)};
return r;`));
console.log('--- Padme', run(`
T.setCard(lid,{c:F('Padmé Amidala','Follow My Lead').id,ex:false});
PUT('s0','s0-u1',V('Ground'),'ground',{ent:ent(),ex:true}); PUT('s0','s0-u2',V('Ground'),'ground',{ent:ent()}); PUT('s0','s0-old',V('Ground'),'ground'); PUT('s1','s1-e1',V('Ground',5),'ground');
T.useAction(lid,0,'s0'); await W(600); r.tr=TR(); r.btn=[...document.querySelectorAll('[data-act^=trig]')].map(b=>b.dataset.act+':'+b.textContent); r.log=LOG(2);
document.querySelector('[data-act=trig-pick]')?.click(); await W(300); r.mode=JSON.stringify(T.UI.mode||null).slice(0,300); r.ban=TXT('.banners, #banners, .bann');
return r;`));
console.log('--- Padme attack', run(`
T.setCard(lid,{c:F('Padmé Amidala','Follow My Lead').id,ex:false});
PUT('s0','s0-u1',V('Ground',4),'ground',{ent:ent(),ex:true}); PUT('s0','s0-u2',V('Ground'),'ground',{ent:ent()}); PUT('s0','s0-old',V('Ground'),'ground'); PUT('s1','s1-e1',V('Ground',5),'ground');
const act0=T.GAME.meta.active;
T.useAction(lid,0,'s0'); await W(600);
document.querySelector('[data-act=trig-pick]')?.click(); await W(300);
r.cand=[...document.querySelectorAll('.cd')].filter(e=>/glow-trig/.test(e.className)).map(e=>e.dataset.i);
document.querySelector('.cd[data-i="s0-u1"]')?.click(); await W(500);
r.tr=TR(); r.mode=JSON.stringify(T.UI.mode||null).slice(0,200); r.ban=TXT('.bann, .banners');
r.tgts=[...document.querySelectorAll('.cd, .base, [data-i]')].filter(e=>/glow-(ok|valid|tgt|green)|valid/.test(e.className)).map(e=>e.dataset.i);
r.activeStill=T.GAME.meta.active===act0;
const e1=document.querySelector('.cd[data-i="s1-e1"]'); e1?.click(); await W(600);
r.modal=TXT('.modal, #modal'); BTN(/^(Attack|Confirm|Resolve)/); await W(1200);
r.after={e1d:T.inst('s1-e1')?.d, e1z:T.inst('s1-e1')?.z, u1d:T.inst('s0-u1')?.d, base1:T.inst(T.baseOf('s1')).d||0, log:LOG(5), active:T.GAME.meta.active, act0};
return r;`));
console.log('--- others', run(`
PUT('s0','s0-a',V('Ground'),'ground',{ent:ent()}); PUT('s0','s0-b',V('Ground'),'ground',{ent:ent(),ex:true}); PUT('s0','s0-old',V('Ground'),'ground'); PUT('s1','s1-e1',V('Ground',5),'ground',{ent:ent()}); PUT('s1','s1-e2',V('Ground',5),'ground');
const fx=t=>{const e=T.readFx(t.replace(/^You may /,'')); return e&&{k:e.k,entered:e.entered,noBase:e.noBase,other:e.other,exOk:e.exOk,w:e.w};};
r.anBack=fx('Give a Shield token to another friendly unit that entered play this phase.');
r.anBackT=T.fxTargets(T.readFx('Give a Shield token to another friendly unit that entered play this phase.'),'s0','s0-a');
r.paBack=fx('You may attack with another friendly unit that entered play this phase, even if it\\'s exhausted. It can\\'t attack bases for this attack.');
r.hello=fx('Choose a unit that entered play this phase. It gets –4/–4 for this phase.');
r.helloT=T.fxTargets(T.readFx('Choose a unit that entered play this phase. It gets –4/–4 for this phase.'),'s0','x');
T.fire([{src:'s0-a',n:'Disposable B1',lab:'When Played',body:'If another friendly unit entered play this phase (including leader and token units), draw a card.'}],'s0'); await W(300); r.b1={tr:TR(),log:LOG(1)};
return r;`));
console.log('--- bot', run(`
T.setCard(lid,{c:F('Padmé Amidala','Follow My Lead').id,ex:false});
PUT('s0','s0-u1',V('Ground',4),'ground',{ent:ent(),ex:true}); PUT('s0','s0-u2',V('Ground'),'ground',{ent:ent(),ex:true}); PUT('s1','s1-e1',V('Ground',2),'ground');
const mv=T.aiActionMoves('s0',8)||[]; r.moves=mv.map(m=>[m.kind,m.v&&+m.v.toFixed?.(2)]);
return r;`));

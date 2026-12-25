// t39: On Attack resolves before combat damage
const { execFileSync } = require('child_process');
const pre = `const r={}; RES('s0',8); RES('s1',8);
const atk=async (a,t)=>{ T.UI.mode={kind:'attack',iid:a}; T.attackModal(a,t); await W(250); document.querySelector('[data-act=m-resolve]').click(); await W(500); };
const st=i=>{const x=T.inst(i); return x?{z:x.z,d:x.d||0,sh:x.sh||0,ex:!!x.ex}:null;};`;
const run = (b, n) => execFileSync('node', [__dirname + '/h.js', pre + b], { env: { ...process.env, N: n || '2' } }).toString().split('\n').filter(l => !/proxy|redirector|README|If a host|404/.test(l)).join('\n');
console.log('--- 1 human Sabine 2/3 -> shielded 3/3, ping the defender', run(`
PUT('s0','s0-sab',F('Sabine Wren','Explosives Artist'),'ground'); PUT('s1','s1-e',V('Ground',3),'ground',{sh:1});
await atk('s0-sab','s1-e'); r.btn=[...document.querySelectorAll('[data-act^=trig]')].map(b=>b.textContent);
document.querySelector('[data-act=trig-pick]')?.click(); await W(200); r.glow=[...document.querySelectorAll('.glow-trig')].map(e=>e.dataset.i);
document.querySelector('.cd[data-i="s1-e"]')?.click(); await W(1200);
r.e=st('s1-e'); r.sab=st('s0-sab'); r.log=LOG(4); return r;`));
console.log('--- 2 human Sabine skip -> shield takes the combat damage', run(`
PUT('s0','s0-sab',F('Sabine Wren','Explosives Artist'),'ground'); PUT('s1','s1-e',V('Ground',3),'ground',{sh:1});
await atk('s0-sab','s1-e'); document.querySelector('[data-act=trig-skip]')?.click(); await W(1200); r.e=st('s1-e'); r.log=LOG(3); return r;`));
console.log('--- 3 Migs (auto) and Grand Inquisitor style debuff', run(`
PUT('s0','s0-m',F('Migs Mayfeld','How About a Toast?'),'ground'); PUT('s1','s1-e',V('Ground',5),'ground',{sh:1});
await atk('s0-m','s1-e'); await W(800); r.migs={e:st('s1-e'),log:LOG(4)}; 
return r;`));
console.log('--- 4 bot Sabine', run(`
T.GAME.meta.seats.s0.bot=true; T.mp({ai:'hard'});
PUT('s0','s0-sab',F('Sabine Wren','Explosives Artist'),'ground'); PUT('s1','s1-e',V('Ground',3),'ground',{sh:1});
T.startAttack('s0-sab','s1-e',{ap:2,dp:T.stats('s1-e').p}); await W(1500); r.e=st('s1-e'); r.log=LOG(4); return r;`));
console.log('--- 5 others', run(`
const one=async (name,sub,eh,extra,pre2)=>{ for (const i of ['s0-a','s1-e','s1-e2','s1-u']) T.setCard(i,{z:'gone'}); await W(100);
 PUT('s0','s0-a',F(name,sub),'ground'); PUT('s1','s1-e',V('Ground',eh),'ground',extra||{}); if (pre2) await pre2();
 const before=T.stats('s1-e').p; await atk('s0-a','s1-e'); await W(900); return {e:st('s1-e'), a:st('s0-a'), log:LOG(3)}; };
r.kintan=await one('Kintan Intimidator',null,5);
r.bossk=await one('Bossk','Hunt By Instinct',5,{sh:1});
r.r5=await one('R5-D4','Built for Adventure',5,{},async()=>{ PUT('s1','s1-u',F('Academy Training')||C.find(c=>c.t==='Upgrade'&&!c.tx),'up',{at:'s1-e'}); });
r.aayla=await one('Aayla Secura','Master of the Blade',5);
r.sith=await one('Sith Trooper',null,6,{},async()=>{ PUT('s1','s1-e2',V('Ground',5),'ground',{d:1}); });
r.han=await one('Han Solo','Never Tell Me the Odds',6);
return r;`));

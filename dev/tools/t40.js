// t40: Savage Opress (most power gains Overwhelm), Maul Collective Ambition, Sith Traditions
const { execFileSync } = require('child_process');
const pre = `const r={}; RES('s0',8); RES('s1',8);
const L=s=>Object.entries(T.GAME.seats[s].cards).filter(([i,x])=>x.z==='leader').map(([i])=>i);
const st=i=>{const x=T.inst(i); return x?{z:x.z,d:x.d||0,sh:x.sh||0,xp:x.xp||0,ex:!!x.ex,p:T.stats(i).p,h:T.stats(i).h}:null;};
const atk=async (a,t)=>{ T.UI.mode={kind:'attack',iid:a}; T.attackModal(a,t); await W(250); const m=TXT('#modal'); document.querySelector('[data-act=m-resolve]').click(); await W(600); return m; };`;
const run = (b, n) => execFileSync('node', [__dirname + '/h.js', pre + b], { env: { ...process.env, N: n || '2' } }).toString().split('\n').filter(l => !/proxy|redirector|README|If a host|404/.test(l)).join('\n');
module.exports = { run };
if (require.main === module) {
console.log('--- savage', run(`
const [l0,l1]=L('s0'); T.setCard(l0,{c:F('Savage Opress','You Must Have Your Revenge').id,side:''}); if (l1) T.setCard(l1,{c:F('Maul','Collective Ambition').id,side:''});
PUT('s0','s0-big',V('Ground',5),'ground'); PUT('s0','s0-sm',V('Ground',2),'ground'); PUT('s1','s1-e',V('Ground',1),'ground');
await W(200); r.p={big:T.stats('s0-big').p, sm:T.stats('s0-sm').p}; r.ow={big:T.hasKw(T.def(T.inst('s0-big')),'Overwhelm','s0-big'), sm:T.hasKw(T.def(T.inst('s0-sm')),'Overwhelm','s0-sm')};
r.modal=await atk('s0-big','s1-e'); await W(600); r.base=T.inst(T.baseOf('s1')).d||0; r.log=LOG(3);
return r;`));
console.log('--- maul action', run(`
const [l0,l1]=L('s0'); T.setCard(l0,{c:F('Maul','Collective Ambition').id,side:'',ex:false});
PUT('s0','s0-kw',F('Savage Opress','Imbued With Hate'),'ground'); PUT('s0','s0-van',V('Ground',5),'ground'); PUT('s1','s1-e',V('Ground',3),'ground');
r.acts=T.actionsOf(l0).map(a=>a.body); T.useAction(l0,0,'s0'); await W(500); r.tr=TR(); r.btn=[...document.querySelectorAll('[data-act^=trig]')].map(b=>b.textContent);
document.querySelector('[data-act=trig-pick]')?.click(); await W(250); r.glow=[...document.querySelectorAll('.glow-trig')].map(e=>e.dataset.i);
document.querySelector('.cd[data-i="s0-kw"]')?.click(); await W(600); r.after={kw:st('s0-kw'), log:LOG(3), tr:TR()};
return r;`));
console.log('--- sith traditions', run(`
PUT('s0','s0-u',V('Ground',5),'ground'); PUT('s0','s0-o',V('Ground',4),'ground'); PUT('s0','s0-st',F('Sith Traditions'),'up',{at:'s0-u'}); PUT('s1','s1-e',V('Ground',6),'ground');
await W(200); r.tim=T.timedAbilities('s0-u','On Attack').map(a=>a.body); r.timd=T.timedAbilities('s0-u','When Defeated').map(a=>a.body);
await atk('s0-u','s1-e'); await W(800); r.u=st('s0-u'); r.o=st('s0-o'); r.tr=TR(); r.log=LOG(6);
return r;`));
}
if (require.main === module) {
console.log('--- savage + maul synergy and overwhelm', run(`
const [l0,l1]=L('s0'); T.setCard(l0,{c:F('Savage Opress','You Must Have Your Revenge').id,side:''}); T.setCard(l1,{c:F('Maul','Collective Ambition').id,side:'',ex:false});
const big=T.CARDS.find(c=>c.t==='Unit'&&!c.tx&&c.p===4&&(c.ar||[]).includes('Ground')); const sm=T.CARDS.find(c=>c.t==='Unit'&&!c.tx&&c.p===2&&(c.ar||[]).includes('Ground'));
PUT('s0','s0-big',big,'ground'); PUT('s0','s0-tie',big,'ground'); PUT('s0','s0-sm',sm,'ground'); const e=T.CARDS.find(c=>c.t==='Unit'&&!c.tx&&c.h===1&&(c.ar||[]).includes('Ground')); PUT('s1','s1-e',e,'ground');
await W(200); r.ow=['s0-big','s0-tie','s0-sm'].map(i=>T.hasKw(T.def(T.inst(i)),'Overwhelm'));
T.useAction(l1,0,'s0'); await W(400); document.querySelector('[data-act=trig-pick]')?.click(); await W(250); r.glow=[...document.querySelectorAll('.glow-trig')].map(e=>e.dataset.i);
document.querySelector('.cd[data-i="s0-big"]')?.click(); await W(500); r.big=st('s0-big'); r.owAfter=['s0-big','s0-tie'].map(i=>T.hasKw(T.def(T.inst(i)),'Overwhelm'));
r.modal=(await atk('s0-big','s1-e')).slice(0,200); await W(700); r.base=T.inst(T.baseOf('s1')).d||0; r.log=LOG(4);
return r;`));
console.log('--- sith traditions when defeated', run(`
PUT('s0','s0-u',V('Ground',5),'ground'); PUT('s0','s0-o',V('Ground',4),'ground'); PUT('s0','s0-st',F('Sith Traditions'),'up',{at:'s0-u'});
T.defeat('s0-u'); await W(600); r.tr=TR(); r.btn=[...document.querySelectorAll('[data-act^=trig]')].map(b=>b.textContent); r.o=st('s0-o'); r.log=LOG(4);
return r;`));
}

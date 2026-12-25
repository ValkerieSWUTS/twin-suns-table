// t42: the ⟡ unique symbol (was mislabelled as Cunning in the official data)
const { execFileSync } = require('child_process');
const body = String.raw`
const r={}; RES('s0',8);
const uq=T.CARDS.find(c=>c.t==='Unit'&&c.u&&(c.ar||[]).includes('Ground')&&!(c.as||[]).includes('Cunning')), nu=T.CARDS.find(c=>c.t==='Unit'&&!c.u&&!c.tx&&(c.ar||[]).includes('Ground')&&!(c.as||[]).includes('Cunning')), cun=T.CARDS.find(c=>c.t==='Unit'&&!c.u&&(c.as||[]).includes('Cunning')&&(c.ar||[]).includes('Ground'));
PUT('s1','s1-uq',uq,'ground'); PUT('s1','s1-nu',nu,'ground'); PUT('s1','s1-cun',cun,'ground'); PUT('s0','s0-me',nu,'ground');
const ea=F('Evade Arrest'); r.eaTx=ea.tx; r.eaDisp=ea.txd;
const t=(txt)=>{ const e=T.readFx(txt); return e?{k:e.k,w:e.w,tg:T.fxTargets(e,'s0','x').filter(i=>i.startsWith('s1-'))}:null; };
r.evade=t(ea.tx);
r.creative=t(F('Creative Thinking').tx.split('\n').find(l=>/non-unique/.test(l))?.replace(/^.*?:\s*/,'')||'Exhaust a non-unique unit.');
r.lor=t('Give an Experience token to a unique unit.');
r.star=t('Deal 6 damage to a non-unique ground unit.');
// display: card pop-up shows the ⟡ symbol
PUT('s0','s0-h',F('Evade Arrest'),'hand'); await W(200); T.UI.det='s0-h'; document.querySelector('.cd[data-i="s0-h"]')?.click(); await W(200); document.querySelector('[data-act=cinfo]')?.click(); await W(300);
r.popup=TXT('.detpop'); r.uqSpan=!!document.querySelector('.detpop .uq'); r.cunSpan=[...document.querySelectorAll('.detpop .asp')].map(x=>x.textContent);
// condition reading
PUT('s0','s0-rt',F('Rose Tico',"Now It's Worth It"),'hand'); r.roseTx=F('Rose Tico',"Now It's Worth It").tx;
r.atst=F('AT-ST Raider').tx;

// DRK-1: defeat a non-unique upgrade; the unique one must not glow
const upN=T.CARDS.find(c=>c.t==='Upgrade'&&!c.u&&/^Attach to a unit\.?$|^$/.test(c.tx||'')) || T.CARDS.find(c=>c.t==='Upgrade'&&!c.u&&!c.tx);
const upU=T.CARDS.find(c=>c.t==='Upgrade'&&c.u&&!/Pilot|Attach to a/.test(c.tx||''))||T.CARDS.find(c=>c.t==='Upgrade'&&c.u);
PUT('s1','s1-upn',upN,'up',{at:'s1-nu'}); PUT('s1','s1-upu',upU,'up',{at:'s1-uq'}); document.querySelector('#modal .x, [data-act=mclose], .detpop [data-act=close]')?.click(); await W(200);
T.fire([{src:'s0-me',n:'DRK-1 Probe Droid',lab:'When Played',body:'You may defeat a non-unique upgrade.'}],'s0'); await W(300);
r.drkBtn=[...document.querySelectorAll('[data-act^=trig]')].map(b=>b.textContent);
document.querySelector('[data-act=trig-pick]')?.click(); await W(250); r.drkGlow=[...document.querySelectorAll('.glow-trig')].map(e=>e.dataset.i);
document.querySelector('[data-i="s1-upn"]')?.click(); await W(500); r.drk={upn:T.inst('s1-upn').z, upu:T.inst('s1-upu').z, log:LOG(1)};
// Evade Arrest played by a human: pick non-unique units one at a time
T.fire([{src:'s0-h',n:'Evade Arrest',lab:'Event',body:T.def(T.inst('s0-h')).tx}],'s0'); await W(300);
document.querySelector('[data-act=trig-pick]')?.click(); await W(250); r.eaGlow=[...document.querySelectorAll('.glow-trig')].map(e=>e.dataset.i);
document.querySelector('.cd[data-i="s1-nu"]')?.click(); await W(400); r.eaNext=TR(); r.eaBtn=[...document.querySelectorAll('[data-act^=trig]')].map(b=>b.textContent);
document.querySelector('[data-act=trig-pick]')?.click(); await W(250); document.querySelector('.cd[data-i="s1-cun"]')?.click(); await W(400);
r.ea={nu:T.inst('s1-nu').ex, cun:T.inst('s1-cun').ex, uq:!!T.inst('s1-uq').ex, left:TR()};

// unique rule: a second copy of the same ⟡ unit makes the older one leave play
PUT('s0','s0-l1',uq,'ground'); PUT('s0','s0-l2',uq,'hand'); await W(100); T.moveTo('s0-l2','ground'); await W(500);
r.rule={old:T.inst('s0-l1').z, nw:T.inst('s0-l2').z, log:LOG(2)};
PUT('s0','s0-n1',nu,'ground'); PUT('s0','s0-n2',nu,'hand'); T.moveTo('s0-n2','ground'); await W(400); r.nonUq=[T.inst('s0-n1').z,T.inst('s0-n2').z];
// title shows ⟡ for a unique card
const luke=F('Luke Skywalker','I Can Save Him')||T.CARDS.find(c=>c.u&&c.t==='Unit'); PUT('s0','s0-lk',luke,'hand'); await W(200); document.querySelector('.cd[data-i="s0-lk"]')?.click(); await W(200); document.querySelector('[data-act=cinfo]')?.click(); await W(300);
r.title=document.querySelector('.detpop h3')?.textContent;
return r;`;
console.log(execFileSync('node', [__dirname + '/h.js', body], { env: { ...process.env, N: '2' } }).toString().split('\n').filter(l => !/proxy|redirector|README|If a host|404/.test(l)).join('\n'));

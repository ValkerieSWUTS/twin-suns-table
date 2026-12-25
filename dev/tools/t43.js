// t43: Brothers (attack with up to 2 unique units, no damage to them) and base Action / Epic Action abilities
const { execFileSync } = require('child_process');
const pre = String.raw`const r={}; RES('s0',8); RES('s1',8);
const st=i=>{const x=T.inst(i); return x?{z:x.z,d:x.d||0,ex:!!x.ex}:null;};
const B=s=>T.baseOf(s);`;
const run = (b) => execFileSync('node', [__dirname + '/h.js', pre + b], { env: { ...process.env, N: '2' } }).toString().split('\n').filter(l => !/proxy|redirector|README|If a host|404/.test(l)).join('\n');
module.exports = { run };
if (require.main === module) {
console.log('--- base actions now', run(String.raw`
const bases=T.CARDS.filter(c=>c.t==='Base'&&/Action/.test(c.tx||''));
r.list=[]; for (const b of bases) { T.setCard(B('s0'),{c:b.id,epic:false,ex:false}); await W(30); r.list.push(b.n+': '+T.actionsOf(B('s0')).map(a=>a.label+' → '+a.body.slice(0,40)).join(' | ')); }
T.setCard(B('s0'),{c:F('Security Complex').id}); PUT('s0','s0-u',V('Ground'),'ground'); await W(100);
document.querySelector('[data-i="'+B('s0')+'"]')?.click(); await W(300); r.menu=[...document.querySelectorAll('#hmenu button')].map(b=>b.textContent+(b.disabled?' (off)':''));
return r;`));
console.log('--- brothers now', run(String.raw`
const u1=T.CARDS.find(c=>c.t==='Unit'&&c.u&&(c.ar||[]).includes('Ground')&&c.p>=2), u2=T.CARDS.filter(c=>c.t==='Unit'&&c.u&&(c.ar||[]).includes('Ground')&&c.p>=2)[3], nu=T.CARDS.find(c=>c.t==='Unit'&&!c.u&&!c.tx&&(c.ar||[]).includes('Ground'));
PUT('s0','s0-a',u1,'ground'); PUT('s0','s0-b',u2,'ground'); PUT('s0','s0-n',nu,'ground'); PUT('s1','s1-e',V('Ground',8),'ground'); PUT('s0','s0-h',F('Brothers'),'hand');
r.fx=JSON.stringify(T.readFx(T.def(T.inst('s0-h')).tx)).slice(0,200);
T.playCard('s0-h'); await W(600); r.tr=TR(); r.btn=[...document.querySelectorAll('[data-act^=trig]')].map(b=>b.textContent); r.log=LOG(3);
return r;`));
}
if (require.main === module) {
console.log('--- brothers full', run(String.raw`
const us=T.CARDS.filter(c=>c.t==='Unit'&&c.u&&(c.ar||[]).includes('Ground')&&c.p>=2&&c.h>=4&&!/Ambush|When Attack|On Attack/.test(c.tx||'')); const nu=T.CARDS.find(c=>c.t==='Unit'&&!c.u&&!c.tx&&(c.ar||[]).includes('Ground'));
PUT('s0','s0-a',us[0],'ground'); PUT('s0','s0-b',us[1],'ground'); PUT('s0','s0-n',nu,'ground'); PUT('s1','s1-e',V('Ground',8),'ground'); PUT('s0','s0-h',F('Brothers'),'hand');
for (const l of Object.keys(T.GAME.seats.s0.cards).filter(i=>T.GAME.seats.s0.cards[i].z==='leader')) T.setCard(l,{c:F('Count Dooku','Offering Aid').id});
T.playCard('s0-h'); await W(600); r.btn=[...document.querySelectorAll('[data-act^=trig]')].map(b=>b.textContent);
document.querySelector('[data-act=trig-pick]')?.click(); await W(250); r.glow1=[...document.querySelectorAll('.glow-trig')].map(e=>e.dataset.i);
document.querySelector('.cd[data-i="s0-a"]')?.click(); await W(300); r.mode=T.UI.mode?.kind;
document.querySelector('.cd[data-i="s1-e"]')?.click(); await W(300); document.querySelector('[data-act=m-resolve]')?.click(); await W(1200);
r.after1={a:st('s0-a'), e:st('s1-e'), tr:TR(), log:LOG(4)};
document.querySelector('[data-act=trig-pick]')?.click(); await W(250); r.glow2=[...document.querySelectorAll('.glow-trig')].map(e=>e.dataset.i);
document.querySelector('.cd[data-i="s0-b"]')?.click(); await W(300); document.querySelector('.cd[data-i="s1-e"]')?.click(); await W(300); document.querySelector('[data-act=m-resolve]')?.click(); await W(1200);
r.after2={b:st('s0-b'), e:st('s1-e'), tr:TR(), log:LOG(4), active:T.GAME.meta.active};
return r;`));
}
if (require.main === module) {
console.log('--- bases', run(String.raw`
const L=Object.keys(T.GAME.seats.s0.cards).filter(i=>T.GAME.seats.s0.cards[i].z==='leader'); const b=B('s0');
PUT('s0','s0-u',V('Ground',5),'ground'); PUT('s1','s1-e',V('Ground',6),'ground',{d:1}); PUT('s0','s0-tk',V('Ground',2),'ground'); T.createToken('s0','droid',1,false);
const clr=()=>{ for (const k of Object.keys(T.GAME.meta.trig||{})) T.mp({trig:{[k]:null}}); T.mp({cpick:null}); };
const use=async (name)=>{ clr(); T.setCard(b,{c:F(name).id,epa:false,gu:0,ex:false}); await W(60); const a=T.actionsOf(b); if(!a.length) return 'NO ACTION'; const why=T.withSeat?null:null; const ok=T.useAction(b,0,'s0'); await W(500);
  return {label:a[0].label, ok, tr:TR().map(x=>x.slice(0,110)), btn:[...document.querySelectorAll('[data-act^=trig],[data-act=cpkgo]')].map(x=>x.textContent).slice(0,4), log:LOG(2), again:(T.actionsOf(b)[0]&&T.UI)?null:null}; };
r.security=await use('Security Complex');
r.tarkin=await use('Tarkintown');
r.jedha=await use('Jedha City');
r.fbm0=await use('First Battle Memorial');
T.setCard(L[0],{side:'U',z:'ground'}); T.setCard(L[1],{side:'U',z:'ground'}); await W(100);
r.fbm2=await use('First Battle Memorial');
r.exec=await use("Executioner's Arena");
PUT('s0','s0-h1',T.CARDS.find(c=>c.t==='Unit'&&(c.as||[]).includes('Aggression')&&c.c<=4),'hand');
r.daimyo=await use("Daimyo's Palace"); r.daimyoWins=Object.values(T.GAME.meta.disc||{}).filter(Boolean).map(w=>JSON.stringify(w.f));
r.ecl=await use('Energy Conversion Lab');
r.tomb=await use('Tomb of Eilram');
r.mystic=await use('Mystic Monastery'); r.mysticForce=T.GAME.seats.s0.force;
r.outpost=await use('Alliance Outpost');
PUT('s0','s0-h2',V('Ground'),'hand'); r.pit=await use('Great Pit of Carkoon');
r.citadel=await use('Citadel Research Center');
r.ship=await use('Shipbreaking Yard');
r.dooku=await use("Dooku's Palace");
r.sundari=await use('Sundari Palace');
r.menu=(()=>{ clr(); T.setCard(b,{c:F('Security Complex').id,epa:false}); return null; })(); await W(100); document.querySelector('[data-i="'+b+'"]')?.click(); await W(300); r.menu=[...document.querySelectorAll('#hmenu button')].map(x=>x.textContent+(x.disabled?' (off)':''));
return r;`));
}

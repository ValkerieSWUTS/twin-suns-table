// t41: board-state keyword and stat grants reach units with the right trait/aspect
const { execFileSync } = require('child_process');
const body = String.raw`
const out={ok:[],miss:[]}; const ASP={heroism:'Heroism',villainy:'Villainy'};
const L=Object.entries(T.GAME.seats.s0.cards).filter(([i,x])=>x.z==='leader').map(([i])=>i);
const cases=[['Omega','Close Your Eyes and Focus','b','asp:heroism','Grit'],['Mon Mothma','Forming a Coalition','b','tr:Official',null],['Bo-Katan Kryze','Reclaiming Mandalore','b','tr:Mandalorian',null],['Nute Gunray','Ring Ring, Space Calling','f','tr:Separatist','Restore'],['Darth Sidious','Under a Cloak of Darkness','f','tr:Separatist',null],["Obi-Wan's Interceptor",'Nothing Too Fancy','f','tr:Republic',null],['Obi-Wan Kenobi','Steadfast Knight','f','tr:Republic','Restore'],['Padmé Amidala','With Great Pleasure','f','asp:heroism',null],['Admiral Yularen','Advising Caution','f','asp:heroism',null],['Shaak Ti','Unity Wins Wars','f','token',null],['Naboo Royal Starship','Fit For A Queen','f','leader','Raid'],['General Hux','Fire Ventral Cannons!','f','tr:First Order',null],['Grand Inquisitor',"You're Right to Be Afraid",'f','tr:Inquisitor','Hidden'],['General Hux','No Terms, No Surrender','f','tr:First Order','Raid'],['Red Three','Unstoppable','f','asp:heroism','Raid'],['Teebo','Striped Hunter','f','tr:Ewok','Hidden'],['Savage Opress','You Must Have Your Revenge','f','most','Overwhelm']];
for (const [n,s,side,flt,k] of cases) { const c=F(n,s); if(!c){out.miss.push('notfound '+n);continue;}
  for (const i of ['s0-src','s0-v','s0-w']) T.setCard(i,{z:'gone'}); for (const i of Object.keys(T.GAME.seats.s0.cards)) if (T.GAME.seats.s0.cards[i].tok) T.setCard(i,{z:'gone'}); T.setCard(L[0],{side:'',z:'leader'}); T.setCard(L[1],{side:'',z:'leader'}); await W(30);
  if (c.t==='Leader') T.setCard(L[0],{c:c.id, side: side==='b'?'U':'', z: side==='b'?'ground':'leader'}); else PUT('s0','s0-src',c,(c.ar||['Ground'])[0].toLowerCase());
  let v; if (flt==='token') { T.createToken('s0','droid',1,false); v=Object.keys(T.GAME.seats.s0.cards).find(i=>T.GAME.seats.s0.cards[i].tok&&T.GAME.seats.s0.cards[i].z==='ground'); }
  else if (flt==='leader') { T.setCard(L[1],{side:'U',z:'ground'}); v=L[1]; }
  else if (flt==='most') { const u=T.CARDS.find(x=>x.t==='Unit'&&!x.tx&&x.p>=4); PUT('s0','s0-v',u,(u.ar||['Ground'])[0].toLowerCase()); const w=T.CARDS.find(x=>x.t==='Unit'&&!x.tx&&x.p===1); PUT('s0','s0-w',w,(w.ar||['Ground'])[0].toLowerCase()); v='s0-v'; }
  else { const [kind,val]=flt.split(':'); const u=T.CARDS.filter(x=>x.t==='Unit'&&x.id!==c.id&&(kind==='tr'?(x.tr||[]).includes(val):(x.as||[]).includes(ASP[val]))).sort((a,b)=>(a.tx||'').length-(b.tx||'').length)[0]; PUT('s0','s0-v',u,(u.ar||['Ground'])[0].toLowerCase()); v='s0-v'; }
  await W(80); const d=T.def(T.inst(v)), st=T.stats(v); const had=k?T.hasKw(T.CARDS.find(x=>x.id===T.inst(v).c)||d,k):false;
  let got = k ? T.hasKw(d,k)&&!had : (st.p!==(d.p||0)||st.h!==(d.h||0));
  if (flt==='most') got = got && !T.hasKw(T.def(T.inst('s0-w')),k);
  (got?out.ok:out.miss).push(n+' ('+s+') '+(k||'stats')+' p'+st.p+'/'+d.p+' h'+st.h+'/'+d.h);
}
return {ok:out.ok.length, miss:out.miss};`;
console.log(execFileSync('node', [__dirname + '/h.js', body], { env: { ...process.env, N: '2' } }).toString().split('\n').filter(l => !/proxy|redirector|README|If a host|404/.test(l)).join('\n'));

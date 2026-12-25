// pilots (Nien, Luke, Chewbacca, Han, Falcon, Poe), count damage, Raddus, indirect damage
const { execFileSync } = require('child_process');
const run = (body, n) => execFileSync('timeout', ['200', 'node', '/root/tools/h.js', body], { encoding: 'utf8', env: { ...process.env, N: String(n || 1) } });
const PRE = `RES('s0',8); RES('s1',8); const st=T.GAME.meta.status; const B=()=>T.render&&T.render(); const ok=(c,m)=>c?'ok '+m:'FAIL '+m; const out=[];`;
const tests = [
// 1 Nien as unit and as pilot, Falcon per-pilot
`${PRE}
PUT('s0','s0-q1',F('Nien Nunb','Loyal Co-Pilot'),'space'); PUT('s0','s0-q2',F('Poe Dameron','One Hell of a Pilot'),'ground'); PUT('s0','s0-q3',F('Millennium Falcon','Get Out And Push'),'space');
PUT('s0','s0-q4',F('Han Solo','Has His Moments'),'up',{at:'s0-q3',pil:true,mp:F('Han Solo','Has His Moments').up[0],mh:F('Han Solo','Has His Moments').up[1]});
await W(100); const n0=T.stats('s0-q1').p, nb=F('Nien Nunb','Loyal Co-Pilot').p;
out.push(ok(n0===nb+2,'Nien unit counts Poe unit + Han pilot: '+n0+' base '+nb));
const fb=F('Millennium Falcon','Get Out And Push').p, hu=F('Han Solo','Has His Moments').up[0];
out.push(ok(T.stats('s0-q3').p===fb+hu+1,'Falcon +1 per pilot: '+T.stats('s0-q3').p+' expect '+(fb+hu+1)));
T.sp('s0',{cards:{'s0-q1':{z:'up',at:'s0-q3',pil:true,mp:1,mh:2}}}); await W(100);
out.push(ok(T.stats('s0-q3').p===fb+hu+1+1+1+2,'Falcon with Han+Nien pilots: '+T.stats('s0-q3').p+' expect '+(fb+hu+1+1+1+2)));
return out;`,
// 2 Chewbacca pilot immunity
`${PRE}
const v=PUT('s0','s0-q1',V('Space'),'space'); PUT('s0','s0-q2',F('Chewbacca','Faithful First Mate'),'up',{at:'s0-q1',pil:true});
await W(100); out.push(ok(T.immune('s0-q1','defeat','s1'),'Chewie host immune to enemy defeat')); out.push(ok(T.immune('s0-q1','bounce','s1'),'and bounce')); out.push(ok(!T.immune('s0-q1','dmg','s1'),'not damage'));
return out;`,
// 3 Luke replacement when host defeated
`${PRE}
PUT('s0','s0-q1',V('Space'),'space'); PUT('s0','s0-q2',F('Luke Skywalker','You Still With Me?'),'up',{at:'s0-q1',pil:true,mp:3,mh:2});
await W(50); T.defeat('s0-q1'); await W(500); const x=T.GAME.seats.s0.cards['s0-q2'];
out.push(ok(x.z==='ground'&&x.ex,'Luke moved to ground exhausted: '+x.z+' '+x.ex)); out.push(ok(TR().some(t=>/Keep him/.test(t)),'asks to keep him: '+TR()));
BTN(/^No: put him/); await W(300); out.push(ok(T.GAME.seats.s0.cards['s0-q2'].z==='discard','No puts him in discard'));
// direct upgrade defeat
PUT('s0','s0-q3',V('Space'),'space'); PUT('s0','s0-q4',F('Luke Skywalker','You Still With Me?'),'up',{at:'s0-q3',pil:true}); await W(50); T.moveTo('s0-q4','discard'); await W(400);
out.push(ok(T.GAME.seats.s0.cards['s0-q4'].z==='ground','Luke saved when the upgrade itself is defeated')); BTN(/^Yes: keep/); await W(200); out.push(ok(T.GAME.seats.s0.cards['s0-q4'].z==='ground'&&!TR().length,'Yes keeps him'));
return out;`,
// 4 Han Solo played as pilot on Falcon: attack, combat damage first
`${PRE}
PUT('s0','s0-q1',F('Millennium Falcon','Get Out And Push'),'space'); PUT('s0','s0-q2',F('Han Solo','Has His Moments'),'hand');
PUT('s1','s1-e1',V('Space',3),'space');
await W(50); T.attachPilot('s0-q2','s0-q1'); await W(500); out.push(ok(TR().some(t=>/attack with attached unit/i.test(t)),'Han trigger: '+TR()));
document.querySelector('[data-act=trig-go1]')?.click(); await W(400); const fx=T.GAME.meta.nextAtk; out.push(ok(fx&&fx.mod&&fx.mod.first,'nextAtk first flag: '+JSON.stringify(fx&&fx.mod)));
return out.concat(LOG(6));`,
// 5 count damage
`${PRE}
PUT('s0','s0-q1',V('Space'),'space'); PUT('s0','s0-q2',V('Space'),'space'); PUT('s0','s0-q3',F('Resistance Blue Squadron'),'space'); PUT('s1','s1-e1',V('Ground',8),'ground');
let e=T.readFx('Deal damage to a unit equal to the number of friendly space units.'); out.push(ok(e&&e.nfn==='cnt','blue parse'));
T.applyFx2('s0',e,'s1-e1','Blue','s0-q3'); await W(200); out.push(ok(T.GAME.seats.s1.cards['s1-e1'].d===3,'Blue Squadron deals 3 incl itself: '+T.GAME.seats.s1.cards['s1-e1'].d));
DECK('s0',[V('Space'),V('Space'),V('Space'),V('Space')]); T.draw('s0',4); e=T.readFx('Deal damage to a unit equal to the number of cards in your hand.'); T.applyFx2('s0',e,'s1-e1','HH','s0-q3'); await W(200);
out.push(ok(T.GAME.seats.s1.cards['s1-e1'].d===7,'Hammerhead 4 more: '+T.GAME.seats.s1.cards['s1-e1'].d));
const L=['Deal damage to a unit equal to the number of Experience tokens on friendly units.','Deal damage to a unit equal to the number of damaged enemy units.','Deal damage to a unit equal to the number of resources you control.','Deal damage to a unit equal to the number of units you control in its arena.','Deal damage equal to the number of resources you control minus 3 to a ground unit.','Deal damage to a unit equal to the number of friendly Credit tokens.'];
for(const b of L){const r=T.readFx(b); out.push(ok(r&&r.k==='dmg'&&r.nfn==='cnt','parse '+b.slice(40,80)));}
return out;`,
// 6 Raddus Sentinel with another Resistance card, When Defeated damage
`${PRE}
const R=F('Raddus',"Holdo's Final Command"); PUT('s0','s0-q1',R,'space'); await W(100);
const sen0=T.hasKw(T.def(T.GAME.seats.s0.cards['s0-q1']),'Sentinel'); PUT('s0','s0-q2',F('Resistance Blue Squadron'),'space'); await W(100);
const sen1=T.hasKw(T.def(T.GAME.seats.s0.cards['s0-q1']),'Sentinel'); out.push(ok(sen1,'Raddus Sentinel with another Resistance card (before '+sen0+')'));
PUT('s1','s1-e1',V('Space'),'space'); const pw=T.stats('s0-q1').p; T.defeat('s0-q1'); await W(600);
out.push(ok(TR().some(t=>/power/i.test(t)),'When Defeated trigger: '+TR()));
document.querySelector('[data-act=trig-pick]')?.click(); await W(150); document.querySelector('[data-i="s1-e1"]')?.click(); await W(400);
out.push(ok(T.GAME.seats.s1.cards['s1-e1'].d===Math.min(pw,8)||T.GAME.seats.s1.cards['s1-e1'].z==='discard','damage = last power '+pw+': '+T.GAME.seats.s1.cards['s1-e1'].d+' '+T.GAME.seats.s1.cards['s1-e1'].z));
return out.concat(LOG(4));`,
// 7 Tactical Heavy Bomber: defender assigns, base hit draws
`${PRE}
T.GAME.meta.seats.s1.bot=0; const H=F('Tactical Heavy Bomber'); PUT('s0','s0-q1',H,'space'); PUT('s1','s1-e1',V('Space',3),'space'); DECK('s0',[V('Space'),V('Space')]);
const e=T.readFx("Deal indirect damage equal to this unit's power to the defending player. If a base is damaged this way, draw a card."); out.push(ok(e&&e.k==='indirect'&&e.pow&&e.drawb,'THB parse'));
T.mp({patk:{a:'s0-q1',t:T.baseOf('s1')}}); const h0=T.zoneList('s0','hand').length; T.applyFx2('s0',e,null,'THB','s0-q1'); await W(400);
out.push(ok(TR().some(t=>/Assign/.test(t)),'assign prompt to defender: '+TR()));
T.GAME.view='s1'; T.render(); await W(100); const pw=T.stats('s0-q1').p;
const bs=[...document.querySelectorAll('[data-act=trig-ind]')]; bs[1]?.click(); await W(80); for(let i=1;i<pw;i++){ document.querySelector('[data-act=trig-ind]').click(); await W(60);} 
document.querySelector('[data-act=trig-indok]')?.click(); await W(400);
out.push(ok(T.GAME.seats.s1.cards[T.baseOf('s1')].d===pw-1,'base got '+(pw-1)+': '+T.GAME.seats.s1.cards[T.baseOf('s1')].d)); out.push(ok(T.GAME.seats.s1.cards['s1-e1'].d===1,'unit got 1'));
out.push(ok(T.zoneList('s0','hand').length===h0+1,'attacker drew a card'));
T.mp({patk:null}); return out.concat(LOG(3));`,
// 8 other indirect cards parse, bots assign
`${PRE}
const L=['Deal 3 indirect damage to a player.','Deal 4 indirect damage to each opponent.','Deal indirect damage to a player equal to the number of Vehicle units you control.','Deal 8 indirect damage to a player. If you control a Capital Ship unit, deal 12 indirect damage instead.','Deal 1 indirect damage to a player. If you control Boba Fett (as a unit, upgrade, or leader), deal 2 indirect damage instead.','Deal 2 indirect damage to a player. If this unit is an Underworld unit, deal 3 indirect damage instead.','Deal 3 indirect damage to the defending player.'];
for(const b of L){const r=T.readFx(b); out.push(ok(r&&r.k==='indirect','parse '+b.slice(0,50)));}
T.GAME.meta.seats.s1.bot=1; PUT('s1','s1-e1',V('Space',3),'space'); const b1=T.baseOf('s1'), d0=T.GAME.seats.s1.cards[b1].d||0;
T.applyFx2('s0',T.readFx('Deal 4 indirect damage to each opponent.'),null,'Devastator','s0-q0'); await W(300);
out.push(ok((T.GAME.seats.s1.cards[b1].d||0)-d0+(T.GAME.seats.s1.cards['s1-e1'].d||0)===4,'bot assigned 4: base '+((T.GAME.seats.s1.cards[b1].d||0)-d0)+' unit '+T.GAME.seats.s1.cards['s1-e1'].d));
return out.concat(LOG(2));`,
// 9 Poe One Hell of a Pilot: token automatic, then attach prompt; Biggs
`${PRE}
const p=PUT('s0','s0-q1',F('Poe Dameron','One Hell of a Pilot'),'hand'); await W(50); T.moveTo('s0-q1','ground',{ex:true}); T.fireFor('s0-q1','When Played','s0'); await W(500);
const xw=Object.values(T.GAME.seats.s0.cards).filter(x=>x.tok==='xwing'&&x.z==='space').length; out.push(ok(xw===1,'X-Wing created automatically: '+xw)); out.push(ok(TR().some(t=>/attach/i.test(t)),'attach prompt: '+TR()));
PUT('s0','s0-q5',F('Biggs Darklighter',"They'll Never Stop Us"),'up',{at:'s0-q9',pil:true}); PUT('s0','s0-q9',V('Space'),'space'); 
return out;`,
`RES('s0',8); RES('s1',8); const ok=(c,m)=>c?'ok '+m:'FAIL '+m; const out=[];
const fighter=T.CARDS.find(c=>c.t==='Unit'&&(c.tr||[]).includes('Fighter')&&(c.tr||[]).includes('Vehicle')&&!c.tx&&c.ar.includes('Space'));
const transport=T.CARDS.find(c=>c.t==='Unit'&&(c.tr||[]).includes('Transport')&&(c.tr||[]).includes('Vehicle')&&c.ar.includes('Space'));
PUT('s0','s0-v1',fighter,'space'); PUT('s0','s0-p1',F('Academy Graduate'),'up',{at:'s0-v1',pil:true});
PUT('s0','s0-v2',fighter,'space'); PUT('s0','s0-p2',F('Interceptor Ace'),'up',{at:'s0-v2',pil:true});
PUT('s0','s0-v3',fighter,'space'); PUT('s0','s0-p3',F('Biggs Darklighter',"They'll Never Stop Us"),'up',{at:'s0-v3',pil:true});
PUT('s0','s0-v4',transport,'space'); PUT('s0','s0-p4',F('Biggs Darklighter',"They'll Never Stop Us"),'up',{at:'s0-v4',pil:true});
PUT('s0','s0-v5',fighter,'space'); PUT('s0','s0-p5',F('Hera Syndulla',"We've Lost Enough"),'up',{at:'s0-v5',pil:true});
await W(100); const kw=i=>T.hasKw(T.def(T.inst(i)),arguments[1]);
out.push(ok(T.hasKw(T.def(T.inst('s0-v1')),'Sentinel'),'Academy Graduate gives Sentinel'));
out.push(ok(T.hasKw(T.def(T.inst('s0-v2')),'Grit'),'Interceptor Ace gives Grit'));
out.push(ok(T.hasKw(T.def(T.inst('s0-v3')),'Overwhelm'),'Biggs on Fighter: Overwhelm'));
out.push(ok(T.stats('s0-v4').h===transport.h+1,'Biggs on Transport +0/+1: '+T.stats('s0-v4').h+' vs '+transport.h));
out.push(ok(T.kwNum(T.def(T.inst('s0-v5')),'Restore')===1,'Hera gives Restore 1'));
// real attack with Tactical Heavy Bomber vs human defender
T.GAME.meta.seats.s1.bot=0; PUT('s0','s0-b1',F('Tactical Heavy Bomber'),'space'); PUT('s1','s1-e1',V('Space'),'space'); DECK('s0',[V('Space'),V('Space')]); await W(100);
const h0=T.zoneList('s0','hand').length; const b1=T.baseOf('s1');
T.startAttack('s0-b1',b1,T.simAttack('s0-b1',b1)); await W(600);
out.push(ok(T.pendingTrigs().some(t=>t.s==='s1'&&/Assign/.test(t.lab)),'On Attack prompt goes to defender: '+TR()));
T.GAME.view='s1'; T.render(); await W(100); document.querySelector('[data-act=trig-inda]')?.click(); await W(100); document.querySelector('[data-act=trig-indok]')?.click(); await W(800);
out.push(ok(!T.GAME.meta.patk,'attack completed after assignment'));
out.push(ok(T.zoneList('s0','hand').length===h0+1,'drew a card (base took the damage)'));
return out.concat(LOG(6));
`,
];
(async () => { let i = 0; for (const t of tests) { i++; let o; try { o = run(t, i === 8 ? 1 : 1); } catch (e) { o = 'THROW ' + (e.stdout || e.message); } console.log('--- ' + i + '\n' + o.split('\n').filter(l => !/agent-proxy|redirector|network settings|README|Don't test|If a host/.test(l)).join('\n')); } })();

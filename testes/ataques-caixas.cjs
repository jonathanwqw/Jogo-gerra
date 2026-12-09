"use strict";
const {boot}=require('./interface.cjs');const app=boot();app.run(`{
Village.prototype.sound=()=>{};
let previous=enemyAttackProfile(0);for(let t=0;t<20000;t+=180){const p=enemyAttackProfile(t);assert(p.level>=previous.level);assert(p.waveUnits>=previous.waveUnits);assert(p.armyCap>=previous.armyCap);assert(p.raidInterval<=previous.raidInterval);assert(p.waveUnits<=36&&p.armyCap<=55&&p.raidInterval>=30);previous=p;}
assert.equal(enemyAttackProfile(240).level,1);assert.equal(enemyAttackProfile(420).level,2);assert.equal(enemyAttackProfile(600).level,3);
const w=new Village();w.waterSeed=42;w.startRival();w.units.length=0;w.nodes.clear();w.water=null;w.rival.water=null;w.time=241;
const ai=w.ai,b=w.rival;
for(let i=0;i<4;i++){const members=[];const group={id:600+i,name:'Defensores',key:'espadachins',members};for(let j=0;j<5;j++){const u=w.makeUnit('espadachim','rival',b.hall.x-5+i,b.hall.y-5+j*.2);u.squad=group;members.push(u);}w.squads.push(group);}
const stock=JSON.stringify(b.stock),count=w.units.length;ai.command();assert(ai.attacking);assert.equal(ai.raids,1);
const committed=[...ai.raidSquads].reduce((n,g)=>n+g.members.length,0);assert(committed<=ai.attackProfile.waveUnits);assert(committed<w.units.length,'defensive reserve');assert.equal(JSON.stringify(b.stock),stock);assert.equal(w.units.length,count,'commands do not spawn free units');
ai.raidEngagedAt=250;w.time=350;ai.command();assert(!ai.attacking);const next=ai.nextRaidAt;ai.command();assert(!ai.attacking);assert(ai.nextRaidAt===next);
w.time=1000;ai.command();assert(ai.attacking);assert(ai.attackLevel>1);assert([...ai.raidSquads].reduce((n,g)=>n+g.members.length,0)>committed);
const attacker=w.makeUnit('arqueiro','jogador',b.hall.x+5,b.hall.y+2);w.damage(b.hall,1,attacker,0);assert.strictEqual(ai.lastAggressor,attacker);assert(Number.isFinite(ai.counterReadyAt));ai.command();assert(w.units.filter(u=>u.team==='rival').every(u=>u.target===attacker));
let repeats=0;const attack=w.attackWith;w.attackWith=function(...args){repeats++;return attack.apply(this,args);};ai.command();assert.equal(repeats,0,'same defense target does not reset routes');w.attackWith=attack;
// Muitos golpes acordam a IA de forma agregada, sem uma decisão completa por golpe.
let commands=0;ai.commandJob=null;ai.commandIn=Infinity;ai.decisionJob=(function*(){for(;;)yield;})();ai.commandSteps=function*(){commands++;yield;};ai.wakeCooldown=0;
for(let i=0;i<60;i++){w.time+=.05;for(let n=0;n<10;n++)ai.wake('combat');ai.beginFrame();ai.update(.05);assert(ai.frameSlices<=6);}
assert(commands<=4);assert(ai.stats.peakFrameSlices<=6);
console.log('ATAQUES: níveis por tempo / expedições crescentes / intervalos limitados / reserva / recursos preservados / revide / não repetir ordens / 600 eventos agregados / orçamento por quadro OK');
const a=village.makeUnit('arqueiro','jogador',26,25),a2=village.makeUnit('arqueiro','jogador',26.5,25),l=village.makeUnit('lanceiro','jogador',28,25),c=village.makeUnit('bombarda','jogador',30,25);
const archers={id:801,members:[a,a2],key:'arqueiros',name:'Arqueiros'},spear={id:802,members:[l],key:'lanceiros',name:'Lanceiros'},gun={id:803,members:[c],key:'bombarda',name:'Bombarda'};a.squad=a2.squad=archers;l.squad=spear;c.squad=gun;village.squads.push(archers,spear,gun);
a.cooldown=a2.cooldown=1;a.hp=a2.hp=15;
setSelection({kind:'squad',squad:archers});assert.equal(selectedTroopCards(view,selection).length,0,'ordinary map selection does not show cards');
setTroopsOpen(true);troopPicks.add(a);troopPicks.add(a2);troopPicks.add(l);troopPicks.add(c);refreshTroops();let cards=selectedTroopCards(view,selection);assert.equal(cards.length,3,'one card per marked origin group');const bow=cards.find(d=>d.type==='arqueiro');assert.equal(bow.count,2);assert(!Object.hasOwn(bow,"hp"));assert.equal(bow.reload,.5);assert.equal(cards.find(d=>d.type==='lanceiro').reload,null);
a.cooldown=a2.cooldown=0;assert.equal(troopCardData([a,a2]).reload,1);a.cooldown=a2.cooldown=2;assert.equal(troopCardData([a,a2]).reload,0);
view.resize();view.centerOn(28,25);view.draw(selection);assert.equal(view.troopCardStats.drawn,3);assert.equal(view.troopCardStats.reloads,2);
setTroopsOpen(false);setSelection({kind:'none'});assert.equal(selectedTroopCards(view,selection).length,0);
setTroopsOpen(true);troopPicks.clear();troopPicks.add(a);selectPickedTroops();assert(selection.fromTroopsPanel);assert.equal(selectedTroopCards(view,selection).length,1);view.draw(selection);assert.equal(view.troopCardStats.drawn,1);
setSelection({kind:'hall'});view.draw(selection);assert.equal(view.troopCardStats.drawn,0);a.dead=true;setTroopsOpen(true);assert.equal(selectedTroopCards(view,selection).length,0);
assert(troopCardSprites.size<=48);console.log('CAIXAS: origem na aba Tropas / nenhuma na seleção comum / grupo e unidade / vida oculta / recarga real só para tiro / ocultação ao desmarcar / mortos / cache limitado OK');
}`);

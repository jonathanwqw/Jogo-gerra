"use strict";
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
Village.prototype.sound=()=>{};
const world=new Village();world.waterSeed=42;world.startRival();world.nodes.clear();world.water=null;world.rival.water=null;world.units.length=0;world.navigationRevision++;
const pump=dt=>{world.time+=dt;world.navigationQueue().beginFrame();world.navigationQueue().pump(dt);};
const u=world.makeUnit('espadachim','jogador',5.5,5.5);
assert(world.orderMove(u,9.5,5.5));
for(let i=0;i<600&&u.moveIntent.status!=='chegou';i++){pump(.05);world.updateUnit(u,.05);}
assert.equal(u.moveIntent.status,'chegou');assert(Math.hypot(u.x-9.5,u.y-5.5)<.65);
// A rota desapareceu antes da chegada: recupera a ordem, não declara sucesso.
world.orderMove(u,14.5,5.5);for(let i=0;i<100&&u._navigationPending;i++)pump(.05);
u.route=[];u.goal=null;u.order=null;world.updateUnit(u,.05);assert(u._navigationPending);assert.equal(u.moveIntent.tries,1);
for(let i=0;i<600&&u.moveIntent.status!=='chegou';i++){pump(.05);world.updateUnit(u,.05);}assert.equal(u.moveIntent.status,'chegou');
// Movimento bloqueado: sem animação falsa, sem teletransporte e com tentativas limitadas.
const frozen=world.makeUnit('espadachim','jogador',5.5,8.5),normalMove=world.moveUnit;world.orderMove(frozen,12.5,8.5);
world.moveUnit=function(unit,...args){if(unit===frozen){unit.step+=1;unit.vx=1;return;}return normalMove.call(this,unit,...args);};
const initialStep=frozen.step,requests=world.navigationQueue().stats.requested;
for(let i=0;i<200;i++){pump(.1);world.updateUnit(frozen,.1);}
assert.equal(frozen.x,5.5);assert.equal(frozen.y,8.5);assert.equal(frozen.step,initialStep);assert.equal(frozen.vx,0);assert.equal(frozen.motionStatus,'sem_caminho');assert(world.navigation.stats.requested-requests<=3);
world.moveUnit=normalMove;world.orderMove(frozen,9.5,8.5);for(let i=0;i<500&&frozen.moveIntent?.status!=='chegou';i++){pump(.05);world.updateUnit(frozen,.05);}assert.equal(frozen.moveIntent.status,'chegou');
// Trabalhador preso conserva a carga e interrompe a repetição depois das tentativas.
const worker=world.workers[0];worker.x=5.5;worker.y=12.5;worker.cargo=7;worker.cargoType='madeira';world.clear(worker);world.move(worker,12,12);
Object.defineProperty(worker,'x',{get:()=>5.5,set:()=>{},configurable:true});Object.defineProperty(worker,'y',{get:()=>12.5,set:()=>{},configurable:true});
const workerRequests=world.navigation.stats.requested;
for(let i=0;i<200;i++){pump(.1);world.updateWorker(worker,.1);}
assert.equal(worker.motionMoving,false);assert.equal(worker.cargo,7);assert.equal(worker.motionStatus,'sem_caminho');assert(world.navigation.stats.requested-workerRequests<=3);
Object.defineProperty(worker,'x',{value:5.5,writable:true,configurable:true});Object.defineProperty(worker,'y',{value:12.5,writable:true,configurable:true});
world.move(worker,9,12);for(let i=0;i<500&&worker.state!=='ocioso';i++){pump(.05);world.updateWorker(worker,.05);}assert(Math.hypot(worker.x-9.5,worker.y-12.5)<.1);assert.equal(worker.cargo,7);
// Cancelar uma ordem não deixa uma rota antiga voltar depois.
world.orderMove(frozen,15,8);world.stopSquad({members:[frozen]});for(let i=0;i<30;i++)pump(.05);assert.equal(frozen.moveIntent,null);assert.equal(frozen.route.length,0);
// Cada prédio militar usa seu próprio ponto e mantém grupos reais.
world.stock.madeira=world.stock.ouro=world.stock.pedra=world.stock.comida=10000;
world.hall.level=3;
for(const [i,kind]of ['quartel','cavalarica','fundicao'].entries()){
 const b=world.placeBuilding(kind,35+i*5,35,[],true);assert.equal(typeof b,'object');b.done=true;b.progress=1;b.hp=b.maxHp;b.rally={x:30,y:29,target:null};
 const sq=world.spawnSquad(b,BUILDINGS[kind].trains[0]);assert(sq.members.length);assert(sq.members.every(u=>u.moveIntent&&u.squad===sq));
 b.rally={x:world.rival.hall.x,y:world.rival.hall.y,target:world.rival.hall};const attackers=world.spawnSquad(b,BUILDINGS[kind].trains[0]);assert(attackers.members.every(u=>u.target===world.rival.hall));
 world.rival.hall.dead=true;const fallback=world.spawnSquad(b,BUILDINGS[kind].trains[0]);assert(fallback.members.every(u=>!u.target&&u.moveIntent));world.rival.hall.dead=false;
}
console.log('MOVIMENTO: chegada conferida / rota interrompida / tropa e NPC presos / carga preservada / tentativas limitadas / nova ordem / cancelamento / pontos de chegada e ataque em três prédios OK');
// Aba de tropas: grupos, unidades, filtros, morte e ordens por toque.
const ownA=village.makeUnit('espadachim','jogador',26,25),ownB=village.makeUnit('arqueiro','jogador',27,25),enemy=village.makeUnit('espadachim','rival',30,25);
const realA={id:900,name:'Espadachins',key:'espadachins',members:[ownA]},realB={id:901,name:'Arqueiros',key:'arqueiros',members:[ownB]};ownA.squad=realA;ownB.squad=realB;village.squads.push(realA,realB);
byId('troops-toggle').click();assert(!byId('troops-panel').hidden);assert(byId('workers-panel').hidden);
byId('troops-all').click();const unchanged=interfaceStats.writes;for(let n=0;n<10;n++)refreshTroops();assert.equal(interfaceStats.writes,unchanged);assert(troopPicks.has(ownA)&&troopPicks.has(ownB)&&!troopPicks.has(enemy));
byId('troops-units').click();assert.equal(troopListMode,'units');
byId('troops-type').value='arqueiro';refreshTroops();assert(troopCandidates().every(u=>u.type==='arqueiro'));
byId('troops-clear').click();byId('troops-all').click();assert(troopPicks.has(ownB)&&!troopPicks.has(ownA));
byId('troops-select').click();assert.equal(selection.kind,'squad');assert(selection.squad.selectionOnly);assert.equal(selection.squad.members.length,1);assert.strictEqual(ownB.squad,realB);
setTroopsOpen(true);byId('troops-move').click();assert(troopCommand);assert(!byId('troops-order-cancel').hidden);byId('troops-order-cancel').click();assert.equal(troopCommand,null);
setTroopsOpen(true);byId('troops-move').click();const originalWorldAt=view.worldAt;const originalHit=view.selectAt;
let point=null;for(let y=24;y<30&&!point;y++)for(let x=24;x<30&&!point;x++)if(!village.blocked(x,y))point=[x,y];assert(point);
view.worldAt=()=>project(point[0]+.5,point[1]+.5);view.selectAt=()=>({tile:point});useMap(500,350,false,true);assert(ownB.moveIntent);assert.equal(troopCommand,null);view.worldAt=originalWorldAt;view.selectAt=originalHit;
setTroopsOpen(true);byId('troops-attack').click();const original=view.selectAt;view.selectAt=()=>({unit:enemy});useMap(500,350,false,true);assert.strictEqual(ownB.target,enemy);assert.equal(troopCommand,null);assert(byId('troops-order-cancel').hidden);
setTroopsOpen(true);ownB.dead=true;refreshTroops();assert(!troopPicks.has(ownB));ownB.dead=false;
byId('workers-toggle').click();assert(byId('troops-panel').hidden);assert(!byId('workers-panel').hidden);
// Ponto marcado no mapa e remoção pela interface do prédio.
village.stock.madeira=10000;village.nodes.clear();const barrack=village.placeBuilding('quartel',32,32,[],true);assert.equal(typeof barrack,'object');barrack.done=true;barrack.progress=1;
setSelection({kind:'building',building:barrack});view.selectAt=()=>({unit:enemy});useMap(500,350,false,true);assert.strictEqual(barrack.rally.target,enemy);updateInterface();assert(byId('bk-rally').textContent.includes('Atacar'));
view.worldAt=()=>project(point[0]+.5,point[1]+.5);view.selectAt=()=>({tile:point});useMap(500,350,false,true);assert.equal(barrack.rally.x,point[0]);assert.equal(barrack.rally.target,null);assert.equal(selection.kind,'none');view.worldAt=originalWorldAt;setSelection({kind:'building',building:barrack});updateInterface();
panelActions['building-rally-clear']();updateInterface();assert.equal(barrack.rally,null);view.selectAt=original;
console.log('TROPAS: botão / grupos e unidades / filtro / seleção mista preserva esquadrões / fechar / cancelar por toque / ataque / remoção de mortos / ponto de encontro e remoção OK');
}`);

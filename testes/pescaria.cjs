"use strict";
const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
for(const f of ['ganchos.js','mundo.js','combate.js','economia.js','ia.js','desempenho.js','aldeia-nova.js','hidrografia.js','pescaria.js','navegacao.js','movimento.js'])vm.runInThisContext(fs.readFileSync(path.join(__dirname,'..',f),'utf8'),{filename:f});
Village.prototype.sound=()=>{};
const w=new Village();w.waterSeed=42;w.startRival();
console.log({lakes:w.water.lakes.map(l=>[Math.round(l.rx),Math.round(l.ry)]),streams:w.water.streams.map(s=>s.width),schools:w.fishSchools.length,gulls:w.seagulls.length});
assert(w.water.lakes.length===0&&w.water.streams.length===0,'V37: só o mar');assert(w.water.landConnected());assert(w.path(22,22,w.around(SIZE-22,SIZE-22,4)));
assert(w.fishSchools.length>=8);assert(w.seagulls.length>0&&w.seagulls.length<=24);
for(const f of w.fishSchools)assert(w.water.waterAt(Math.floor(f.x),Math.floor(f.y)));
w.hall.level=2;
assert(w.trainFishingBoat().includes('Cais'),'boats require a completed dock');
let dock=null;
for(let y=1;y<SIZE-2&&!dock;y++)for(let x=1;x<SIZE-2&&!dock;x++)if(!w.placementProblem(x,y,BUILDINGS.cais.size,'cais'))dock=w.placeBuilding('cais',x,y,[],true);
assert(dock&&typeof dock==='object');assert(w.trainFishingBoat(dock).includes('Cais'),'unfinished dock cannot train');
dock.done=true;dock.progress=1;dock.hp=dock.maxHp;
w.stock.madeira+=200;
const wood=w.stock.madeira;
assert.equal(w.trainFishingBoat(),null);assert.equal(w.stock.madeira,wood-75);w.cancelFishingBoat();assert.equal(w.stock.madeira,wood);assert.equal(w.boatQueue,0);
assert.equal(w.trainFishingBoat(),null);
// Mantém a população do cenário econômico livre para verificar o barco.
for(let i=0;i<160;i++)w.update(.25);
assert.equal(w.boats.length,1);assert.equal(w.population,4);
const boat=w.boats[0],school=boat.school;assert(school);const before=school.amount;
let sawNet=false;
for(let i=0;i<3600&&w.stock.comida<=200;i++){
 w.update(.25);if(boat.state==='pescando'&&boat.castTime>1)sawNet=true;
 assert(w.water.waterAt(Math.floor(boat.x),Math.floor(boat.y)),'boat stays on water');
 for(const f of w.fishSchools)assert(f.amount>=0);
}
assert(sawNet);assert(school.amount<before);assert(w.stock.comida>200,'fish delivered as food');assert(w.deliveries.some(d=>d.type==='comida'));
assert.equal(boat.auto,true,'retorno automático preserva a pesca repetida');
// Estoque cheio conserva toda a carga.
w.stopFishingBoat(boat);boat.cargo=10;w.stock.comida=w.level.storage;w.depositFish(boat);assert.equal(boat.cargo,10);assert.equal(boat.state,'armazem_cheio');w.stock.comida-=20;w.updateFishing(.1);assert.equal(boat.cargo,0);
// Ordem para terra é recusada, sem teletransporte.
const x=boat.x,y=boat.y;
assert(w.autoFish(boat));assert.equal(boat.auto,true);
assert.equal(w.routeBoat(boat,20,20,'indo'),false);assert.equal(boat.x,x);assert.equal(boat.y,y);
assert.equal(boat.auto,true,'uma rota recusada preserva o modo anterior');
assert(w.routeBoat(boat,x,y,'indo'));assert.equal(boat.auto,false,'a navegação manual desliga a pesca automática');
assert(w.autoFish(boat));assert(w.returnFishingBoat(boat));assert.equal(boat.auto,false,'o retorno manual desliga a pesca automática');
// Retângulos filtram os próprios NPCs/tropas; o grupo não altera os esquadrões reais.
const workers=entitiesInSelectionRectangle(w,{x0:-1,y0:-1,x1:SIZE+1,y1:SIZE+1},'workers',e=>[e.x,e.y]);assert.equal(workers.length,w.workers.length);
const soldier=w.makeUnit('espadachim','jogador',25,25),enemy=w.makeUnit('espadachim','rival',25,25),a={id:999,members:[soldier]};soldier.squad=a;
const troops=entitiesInSelectionRectangle(w,{x0:24,y0:24,x1:26,y1:26},'troops',e=>[e.x,e.y]);assert(troops.includes(soldier));assert(!troops.includes(enemy));const group=selectedTroopGroup(troops);assert(group.selectionOnly);assert.strictEqual(soldier.squad,a);
w.attackWith(group,enemy);assert.strictEqual(soldier.target,enemy);w.stopSquad(group);assert.equal(soldier.target,null);assert.strictEqual(soldier.squad,a);
assert(w.moveSquad(group,23,23));for(let i=0;i<100&&soldier._navigationPending;i++)w.navigationQueue().pump(.016);assert(soldier.route.length||soldier.goal);assert.strictEqual(soldier.squad,a);
console.log('WIDER WATER, CARDUMES, TRAIN/CANCEL/COST/POP, BOAT NAVIGATION, NET CYCLE, FINITE CATCH, FOOD DELIVERY, FULL STORAGE, WORKER/TROOP RECTANGLES OK');

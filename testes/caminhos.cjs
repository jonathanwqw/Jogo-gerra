"use strict";
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
let seed=71;const math=Object.create(Math);math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const context=vm.createContext({console,assert,performance,Math:math});
for(const file of ['ganchos.js','mundo.js','combate.js','economia.js','ia.js','desempenho.js','aldeia-nova.js','hidrografia.js','pescaria.js','navegacao.js','movimento.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),context,{filename:file});
vm.runInContext(`
Village.prototype.sound=()=>{};
function empty(){return new Village(()=>{},{empty:true});}
function flush(q){let frames=0;while(q.jobs.size&&frames++<5000){q.beginFrame();q.pump(.05);}assert(!q.jobs.size,'queue drains');return frames;}
function drain(iterator){let step;do{step=iterator.next();}while(!step.done);return step.value;}
const w=empty();
for(let i=0;i<120;i++){const x=30+i%30,y=35+Math.floor(i/30);w.nodes.set(indexOfTile(x,y),{type:'pedra',x,y,amount:100});}
for(let i=0;i<30;i++){
 const sx=5+Math.floor(Math.random()*(SIZE-20)),sy=5+Math.floor(Math.random()*(SIZE-20)),tx=5+Math.floor(Math.random()*(SIZE-20)),ty=5+Math.floor(Math.random()*(SIZE-20));
 const expected=new RouteWorkspace().search(w,sx,sy,[[tx,ty]]),actual=drain(new RouteWorkspace().searchSteps(w,sx,sy,[[tx,ty]]));assert.deepStrictEqual(actual,expected,'same A* route after yielding');
}
// Vários pedidos iguais compartilham o resultado e não compartilham arrays mutáveis.
const batch=empty(),q=batch.navigationQueue(),actors=[];
for(let i=0;i<128;i++){const a=batch.makeUnit('espadachim','jogador',40.5,40.5);actors.push(a);assert(batch.orderMove(a,110.5,110.5));}
q.beginFrame();const before=q.stats.quanta;q.pump(.05);q.pump(.05);q.pump(.05);assert(q.stats.quanta-before<=16,'one work budget across simulation substeps');
const frames=flush(q),work=q.workspaces.get('land');
assert.equal(work.stats.searches,1,'identical requests calculate once');assert.equal(work.stats.hits,127);
const original=actors[1].route[0][0];actors[0].route[0][0]=999;assert.equal(actors[1].route[0][0],original);
// Ordens diretas têm prioridade, sem excluir indefinidamente tarefas automáticas.
const priority=empty(),pq=priority.navigationQueue(),sequence=[];
function requestPriority(id,rank){const e={x:40.5,y:40.5};pq.request(priority,e,[[41,40]],{kind:'test',domain:'land',priority:rank,apply:()=>sequence.push(id)});}
requestPriority('background',1);for(let i=0;i<12;i++)requestPriority('direct'+i,0);flush(pq);
assert.equal(sequence[0],'direct0');assert.equal(sequence.indexOf('background'),8);
console.log('BATCH:',JSON.stringify({orders:128,calculations:work.stats.searches,reused:work.stats.hits,frames,peakWorkQuanta:q.stats.peakQuanta}));
// Última ordem prevalece, inclusive dentro do mesmo tile; fila não cresce com arrasto.
const latest=empty(),unit=latest.makeUnit('espadachim','jogador',40.5,40.5),lq=latest.navigationQueue();
for(let i=0;i<1000;i++)latest.orderMove(unit,70+(i%2)*.8,70.5);
assert.equal(lq.jobs.size,1);assert(lq.lanes[0].length+lq.lanes[1].length<70);flush(lq);assert.deepStrictEqual(unit.goal,[70.8,70.5]);
latest.orderMove(unit,120,120);latest.stopSquad({members:[unit]});flush(lq);assert(!unit.goal&&!unit.route.length&&!unit._navigationPending);
// Um alvo que muda de posição invalida o pedido antigo antes de sua aplicação.
const chase=empty(),pursuer=chase.makeUnit('espadachim','jogador',30,30),target=chase.makeUnit('espadachim','rival',120,120);pursuer.target=target;
chase.queueChaseRoute(pursuer,target,{x:120,y:120},[[120,120]]);target.x=130;flush(chase.navigationQueue());assert(!pursuer.route.length);assert(!pursuer._navigationPending);
// Uma alteração de terreno reinicia o cálculo em andamento; resultado velho não passa.
const terrain=empty(),walker=terrain.makeUnit('espadachim','jogador',10.5,10.5),tq=terrain.navigationQueue();terrain.orderMove(walker,SIZE-19.5,SIZE-19.5);
tq.beginFrame();tq.frameQuanta=15;tq.pump(.05);assert(tq.current,'large route is incremental');
for(let y=0;y<120;y++)terrain.nodes.set(indexOfTile(60,y),{type:'pedra',x:60,y,amount:100});
flush(tq);assert(tq.stats.restarted>0);assert(walker.route.length);for(const [x,y]of walker.route)assert(!terrain.blocked(Math.floor(x),Math.floor(y)));
// Consultas síncronas durante a fila usam outra memória de trabalho.
terrain.orderMove(walker,130,130);tq.beginFrame();tq.frameQuanta=15;tq.pump(.05);const sync=terrain.path(12,12,[[20,12]]);assert(sync);flush(tq);assert(walker.route.length);
// Uma mudança longe da rota conserva a rota existente. Obstáculo nela solicita reparo.
const revision=empty(),runner=revision.makeUnit('espadachim','jogador',40.5,40.5);revision.orderMove(runner,55.5,40.5);flush(revision.navigationQueue());
const saved=runner.route;revision.nodes.set(indexOfTile(100,100),{type:'pedra',x:100,y:100,amount:100});assert(revision.navigationRouteValid(runner));assert.strictEqual(runner.route,saved);
const next=runner.route[0];revision.nodes.set(indexOfTile(Math.floor(next[0]),Math.floor(next[1])),{type:'pedra',x:Math.floor(next[0]),y:Math.floor(next[1]),amount:100});
const x=runner.x,y=runner.y;revision.moveUnit(runner,.05,1,0);assert(runner._navigationPending);assert.equal(runner.x,x);assert.equal(runner.y,y);flush(revision.navigationQueue());assert(revision.navigationRouteValid(runner));
// Espera de aldeão não entrega nem coleta; cancelar conserva carga.
const workers=empty(),worker=workers.spawn();worker.cargo=10;worker.cargoType='madeira';const stock=workers.stock.madeira;
assert(workers.walk(worker,[[60,60]],'entregar'));workers.updateWorker(worker,100);assert.equal(workers.stock.madeira,stock);assert.equal(worker.cargo,10);workers.clear(worker);flush(workers.navigationQueue());assert(!worker.route.length);assert.equal(worker.cargo,10);
// Destino sem acesso não dispara A* a cada quadro; mudança relevante libera tentativa.
const trapped=empty(),attacker=trapped.makeUnit('espadachim','jogador',85.5,100.5),defender=trapped.makeUnit('espadachim','rival',100.5,100.5);
for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(dx||dy){const x=100+dx,y=100+dy;trapped.nodes.set(indexOfTile(x,y),{type:'pedra',x,y,amount:100});}
trapped.attackWith({members:[attacker]},defender);
for(let i=0;i<500;i++)trapped.updateCombat(.05);
const trq=trapped.navigationQueue(),tw=trq.workspaces.get('land');assert(tw);assert.equal(tw.stats.searches,1,'failed path cached until terrain changes');assert(trq.stats.requested<40,'negative retry backoff');assert.equal(attacker.x,85.5);
const requestsBeforeOpening=trq.stats.requested;trapped.nodes.delete(indexOfTile(99,100));for(let i=0;i<400&&attacker.x<90;i++)trapped.updateCombat(.05);assert(attacker.x>85.5,'opening route resumes movement');
console.log('FAILED DESTINATION:',JSON.stringify({calculationsBeforeOpening:1,requestsDuring25Seconds:requestsBeforeOpening,cacheHits:tw.stats.hits}));
// Um barco com rota pendente não pesca nem entrega comida à distância.
const sea=new Village();sea.waterSeed=42;sea.startRival();const boat=sea.spawnFishingBoat();assert(boat._navigationPending);const bx=boat.x,by=boat.y,food=sea.stock.comida,fish=boat.school.amount;
sea.updateFishing(30);assert.equal(boat.x,bx);assert.equal(boat.y,by);assert.equal(sea.stock.comida,food);assert.equal(boat.school.amount,fish);sea.stopFishingBoat(boat);flush(sea.navigationQueue());assert.equal(boat.state,'parado');
console.log('INCREMENTAL A* / FRAME BUDGET / CACHE ISOLATION / LATEST ORDER / STOP / MOVING TARGET / TERRAIN RESTART / SYNC QUERY ISOLATION / ROUTE REPAIR / WORKER CARGO / NEGATIVE CACHE OK');
`,context,{timeout:120000});

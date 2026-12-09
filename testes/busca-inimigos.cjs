"use strict";
const fs=require("fs"),path=require("path"),vm=require("vm"),assert=require("assert");
let seed=42;const math=Object.create(Math);
math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const ctx=vm.createContext({console,assert,Math:math,performance});
for(const file of ["ganchos.js","mundo.js","combate.js","economia.js","ia.js","desempenho.js","navegacao.js"]){
 vm.runInContext(fs.readFileSync(path.join(__dirname,"..",file),"utf8"),ctx,{filename:file});
 if(file==="ia.js")vm.runInContext("const linearHostileReference=Village.prototype.nearestHostile;",ctx);
}
vm.runInContext(`
const same=(actual,expected,message='same object/value')=>{
 if(actual!==expected)throw new Error(message+'; actual='+(actual?.id??actual?.team??actual)+'; expected='+(expected?.id??expected?.team??expected));
};
Village.prototype.sound=()=>{};
const w=new Village();w.startRival();
w.units.length=0;
for(let i=0;i<240;i++)w.makeUnit('espadachim',['jogador','rival','fera','inimigo'][i%4],Math.random()*(SIZE-10),Math.random()*(SIZE-10));
for(let i=0;i<500;i++){
 const probe={x:Math.random()*SIZE,y:Math.random()*SIZE,team:['jogador','rival','fera','inimigo'][i%4]},range=1+Math.random()*25;
 same(w.nearestHostile(probe,range),linearHostileReference.call(w,probe,range),'same nearest target, team and strict range');
}
// Empate: mantém a primeira entrada na ordem original, mesmo em setores distintos.
w.units.length=0;w.workers.length=0;w.rival.workers.length=0;
const first=w.makeUnit('espadachim','rival',7,40),second=w.makeUnit('espadachim','rival',9,40),probe={x:8,y:40,team:'jogador'};
same(w.nearestHostile(probe,2),first);assert.equal(w.nearestHostile(probe,1),null);
first.dead=true;same(w.nearestHostile(probe,2),second);
// Com a grade ativa, movimento entre setores deve atualizar a consulta no mesmo passo.
first.dead=false;w.rebuildCombatIndex();w._combatIndexActive=true;
first.x=30;w.combatSectors.move(first);same(w.nearestHostile(probe,2),second);
w._combatIndexActive=false;
// Prédios e aldeões de ambos os lados continuam candidatos.
w.units.length=0;
same(w.nearestHostile({x:w.rival.hall.x,y:w.rival.hall.y,team:'jogador'},2),w.rival.hall);
const worker=w.rival.spawn([40,40]);worker.x=40;worker.y=40;
same(w.nearestHostile({x:40,y:40,team:'jogador'},2),worker);
worker.dead=true;assert.equal(w.nearestHostile({x:40,y:40,team:'jogador'},2),null);
// Reutilização do alvo: zero consultas enquanto houver alvo vivo válido.
const fighter=w.makeUnit('espadachim','jogador',55,55),victim=w.makeUnit('espadachim','rival',55.8,55);
w.attackWith({members:[fighter]},victim);const before=w.hostileSearchStats().searches;
w.updateUnit(fighter,.01);assert.equal(w.hostileSearchStats().searches,before);
// Agenda real em combate: oito fases, sem todos buscarem no mesmo quadro.
const idle=new Village(()=>{},{empty:true});idle.units.length=0;idle.workers.length=0;
for(let i=0;i<200;i++)idle.makeUnit('espadachim','jogador',5+(i%20)*6,5+Math.floor(i/20)*6);
const counts=[];
for(let i=0;i<60;i++){idle.updateCombat(1/60);counts.push(idle.hostileSearchStats().stepSearches);}
assert.equal(idle.hostileSearchStats().rebuilds,60,'one index rebuild per combat step');
assert(idle.hostileSearchStats().searches<200*60*.2,'at least 80% fewer idle searches at 60 steps/s');
assert(Math.max(...counts)<=50,'no synchronized 200-unit search burst');
const stats=idle.hostileSearchStats();
console.log('IDLE WATCH:',JSON.stringify({units:200,steps:60,previousSearches:12000,searches:stats.searches,reduction:Math.round((1-stats.searches/12000)*100)+'%',peakPerStep:Math.max(...counts),candidates:stats.candidates}));
// Tempo grande não drena uma fila de buscas atrasadas.
const total=stats.searches;idle.updateCombat(5);assert(stats.searches-total<=200);
// Sem relógio de renderização: usa tempo simulado e não depende de Village.time.
const guard=idle.units[0];idle._combatIndexActive=true;
idle._hostileWatches.set(guard,{next:idle._hostileSearchClock+10});
const intruder=idle.makeUnit('espadachim','rival',guard.x+.5,guard.y);
idle.rebuildCombatIndex();
assert.equal(idle.acquireHostile(guard,2),null,'ordinary watch defers');
same(idle.acquireHostile(guard,2,guard,true),intruder,'lost-target urgent scan bypasses watch');
// Dano acorda a vigilância, sem substituir um alvo ainda válido.
guard.target=null;idle.damage(guard,1,null,0);
same(idle.acquireHostile(guard,2),intruder,'damage wakes idle observer');
idle._combatIndexActive=false;
// Caminho de updateUnit após morte de alvo realmente consulta sem aguardar agenda.
guard.target={dead:true,hp:0};guard.order={kind:'attack'};
idle._hostileWatches.set(guard,{next:idle._hostileSearchClock+10});
idle._combatIndexActive=true;idle.updateUnit(guard,.01);
same(guard.target,intruder);idle._combatIndexActive=false;
// Ordens do jogador não passam pela agenda de aquisição automática.
idle.attackWith({members:[guard]},intruder);same(guard.target,intruder);
// Torres usam o próprio prédio como identidade estável, não o centro temporário.
const tower=idle.placeBuilding('torre',Math.round(SIZE*.84),Math.round(SIZE*.69),[]);assert.equal(typeof tower,'object');tower.done=true;tower.hp=tower.maxHp;
const threat=idle.makeUnit('espadachim','rival',Math.round(SIZE*.84)-2,Math.round(SIZE*.69));
idle.rebuildCombatIndex();idle._combatIndexActive=true;
idle._hostileWatches.set(tower,{next:idle._hostileSearchClock+10});
idle.updateTowers(.01);assert(!tower.target,'idle tower uses schedule');
tower.target={dead:true,hp:0};idle.updateTowers(.01);same(tower.target,threat,'tower losing target rescans immediately');
const saved=tower.target;idle.damage(tower,1,intruder,0);idle.updateTowers(.01);same(tower.target,saved);
idle._combatIndexActive=false;
// Um inimigo que entra na área é adquirido na próxima janela (mais um passo).
const arrival=new Village(()=>{},{empty:true}),sentinel=arrival.makeUnit('espadachim','jogador',40,40);
arrival.updateCombat(1/60);arrival._hostileWatches.set(sentinel,{next:arrival._hostileSearchClock+.12});
const entrant=arrival.makeUnit('espadachim','rival',41,40);let elapsed=0;
while(!sentinel.target&&elapsed<.15){arrival.updateCombat(1/60);elapsed+=1/60;}
same(sentinel.target,entrant,'new enemy detected within watch interval plus one step');assert(elapsed<=.12+1/60+1e-9);
console.log('500 TARGET EQUIVALENCE CHECKS / TIES / STRICT RANGE / DEAD TARGETS / MOVEMENT / WORKERS / BUILDINGS / STAGGER / DAMAGE WAKE / DIRECT ORDERS / TOWERS OK');
`,ctx);

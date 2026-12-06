"use strict";
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
let seed=42;const math=Object.create(Math);math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const context=vm.createContext({console,assert,performance,Math:math});
for(const file of ['ganchos.js','mundo.js','combate.js','economia.js','ia.js','desempenho.js','aldeia-nova.js','hidrografia.js','pescaria.js','navegacao.js','movimento.js']){
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),context,{filename:file});
 if(file==='combate.js')vm.runInContext('const bruteSeparation=Village.prototype.separateUnits;',context);
}
vm.runInContext(`
Village.prototype.sound=()=>{};
const empty=()=>new Village(()=>{},{empty:true});
// Compara posições contra todos os pares, inclusive aglomerações e limites de setores.
for(let scenario=0;scenario<80;scenario++){
 const w=empty(),reference=empty(),count=scenario<20?2+scenario:80+scenario;
 w.blocked=reference.blocked=(x,y)=>!inside(x,y)||(x===51&&y>48&&y<54);
 for(let i=0;i<count;i++){
  const x=50+(Math.random()-.5)*(scenario%3===0?.5:scenario%3===1?3:30),y=50+(Math.random()-.5)*(scenario%3===0?.5:scenario%3===1?3:30);
  w.makeUnit('espadachim','jogador',x,y);reference.makeUnit('espadachim','jogador',x,y);
 }
 for(let step=0;step<12;step++){
  const dt=[0,.016,.05,.25,1][step%5];w.separateUnits(dt);bruteSeparation.call(reference,dt);
  assert.deepStrictEqual(w.units.map(u=>[u.x,u.y]),reference.units.map(u=>[u.x,u.y]),'exact separation scenario '+scenario+' step '+step);
 }
}
// Quarenta grupos distantes, com dez tropas próximas por grupo: mede pares locais.
const groups=empty();for(let group=0;group<40;group++)for(let n=0;n<10;n++)groups.makeUnit('espadachim','jogador',5+group%8*12+n%5*.18,5+Math.floor(group/8)*12+Math.floor(n/5)*.18);
groups.separateUnits(.05);const pairs=groups.separationStats.stepPairs,total=400*399/2;assert(pairs<total*.1);
console.log('SEPARATION:',JSON.stringify({units:400,allPairs:total,localPairs:pairs,reduction:Math.round((1-pairs/total)*100)+'%'}));
const candidates=groups.separationGrid.candidates,bounds=groups.separationGrid.boundsBuffer;
for(let i=0;i<100;i++){for(const u of groups.units){u.x=(u.x+3)%(SIZE-15)+1;u.y=(u.y+2)%(SIZE-15)+1;}groups.separateUnits(.05);}
assert.strictEqual(groups.separationGrid.candidates,candidates);assert.strictEqual(groups.separationGrid.boundsBuffer,bounds);assert(groups.separationGrid.cells.size+groups.separationGrid.pool.length<=401,'pooled cells bounded by troop count');
// Oráculo linear independente para a visão: não permite conhecimento fora de alcance.
const w=new Village();w.waterSeed=42;w.startRival();w.units.length=0;
for(let i=0;i<120;i++)w.makeUnit('cavaleiro','jogador',Math.random()*(SIZE-5),Math.random()*(SIZE-5));
for(let i=0;i<55;i++)w.makeUnit('arqueiro','rival',Math.random()*(SIZE-5),Math.random()*(SIZE-5));
const eyes=[...w.rival.workers,...w.units.filter(u=>u.team==='rival'),w.rival.hall],expected=new Set();let linearChecks=0;
for(const u of w.units.filter(u=>u.team==='jogador'))for(const e of eyes){linearChecks++;if(distanceSq(e.x,e.y,u.x,u.y)<14**2){expected.add(u.id);break;}}
w.ai.observe();assert.deepStrictEqual([...w.ai.memory.keys()],[...expected]);
console.log('VISIBILITY:',JSON.stringify({linearChecks,localChecks:w.ai.stats.visibilityChecks}));
w.time=181;w.units.length=0;w.ai.observe();assert.equal(w.ai.memory.size,0,'memory still expires after 180 simulated seconds');
// Um só orçamento de IA mesmo se o jogo executar vários subpassos.
const ai=w.ai;let strategy=0,commands=0;
ai.decisionJob=(function*(){for(;;){strategy++;yield;}})();ai.commandJob=(function*(){for(;;){commands++;yield;}})();ai.thinkIn=100;ai.commandIn=100;
ai.beginFrame();for(let i=0;i<8;i++)ai.update(.05);assert(strategy+commands<=6);assert(strategy&&commands,'both jobs get turns');
// Eventos repetidos não descartam um comando pela metade nem criam jobs paralelos.
ai.decisionJob=null;ai.thinkIn=Infinity;ai.commandJob=null;ai.commandIn=0;let completed=0;
ai.commandSteps=function*(){for(let i=0;i<20;i++)yield;completed++;};
for(let i=0;i<80;i++){ai.wake('combat');ai.beginFrame();ai.update(.05);}
assert(completed>=3&&completed<=4,'damage is coalesced while command jobs still complete');assert(ai.stats.peakFrameSlices<=6);
// Dano e perdas relevantes acordam ciclos; o revide local permanece imediato.
ai.commandWake=false;const victim=w.makeUnit('espadachim','rival',50,50),attacker=w.makeUnit('espadachim','jogador',50.5,50);
w.damage(victim,1,attacker,0);assert(ai.commandWake);assert.strictEqual(victim.target,attacker);
ai.thinkIn=100;w.kill(w.rival.workers[0],0);assert.equal(ai.thinkIn,0);
// Escolha de construção é incremental e revalida custos após uma interrupção.
const city=new Village();city.waterSeed=42;city.startRival();city.rival.stock.madeira=1000;
const build=city.ai.buildSteps('quartel'),before=city.rival.buildings.length;
assert.equal(build.next().done,false,'construction yields before scanning sites');city.rival.stock.madeira=0;
let result;do{result=build.next();}while(!result.done);assert.equal(result.value,false);assert.equal(city.rival.buildings.length,before);
// As provas de acesso do planejador também cedem execução em parcelas de A*.
city.rival.stock.madeira=1000;city.rival.path=()=>{throw Error('AI construction must not call synchronous path');};
const built=city.ai.build('quartel');assert(built);assert(city.ai.stats.pathSlices>0);assert(city.rival.stock.madeira>=0);
// Batalha de nível 4: 80 defensores e 55 atacantes, com ambos os orçamentos ativos.
const battle=new Village();battle.waterSeed=42;battle.startRival();battle.units.length=0;battle.time=1100;
for(const base of [battle,battle.rival]){base.hall.level=4;base.hall.hp=base.level.hp;}
for(let i=0;i<80;i++)battle.makeUnit('espadachim','jogador',24.5+i%20*.2,24.5+Math.floor(i/20)*.2);
const route=battle.path(SIZE-24,SIZE-24,battle.around(battle.hall.x,battle.hall.y,4)),approach=route[Math.max(0,route.length-8)];
for(let i=0;i<55;i++){
 const u=battle.makeUnit('espadachim','rival',approach[0]+(i%11-5)*.07,approach[1]+(Math.floor(i/11)-2)*.07);
 const squad={id:1000+i,key:'espadachins',name:'Esquadra de teste',members:[u]};u.squad=squad;battle.squads.push(squad);battle.attackWith(squad,battle.hall);
}
battle.ai.attacking=true;battle.ai.commandIn=8;
for(let frame=0;frame<500&&!battle.result;frame++){
 battle.ai.beginFrame();battle.navigationQueue().beginFrame();battle.update(.05);
 for(const u of battle.units)assert(!battle.water.waterAt(Math.floor(u.x),Math.floor(u.y)),'level 4 troops remain on land');
 assert(battle.ai.stats.peakFrameSlices<=6);assert(battle.navigationQueue().stats.peakQuanta<=16);
}
assert(battle.corpses.length>0||battle.units.some(u=>u.hp<u.maxHp),'level 4 battle actually engages');
console.log('LEVEL 4 BATTLE:',JSON.stringify({initialTroops:135,live: battle.units.length,aiMaxSlices:battle.ai.stats.peakFrameSlices,navigationMaxQuanta:battle.navigationQueue().stats.peakQuanta}));
console.log('80 SCENARIOS x 12 STEPS OF EXACT SEPARATION / OBSTACLES / BOUNDED POOL / VISION ORACLE / MEMORY / SHARED AI FRAME BUDGET / EVENTS / NO STARVATION / INCREMENTAL BUILD / COST REVALIDATION OK');
`,context,{timeout:120000});

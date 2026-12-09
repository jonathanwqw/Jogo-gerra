"use strict";
// V89: postos de coleta obrigatórios — madeireira/pedreira/mina, 5 por posto, depósito de 150 no posto,
// transporte de 3 carregadores (ociosos primeiro, depois os do posto; sem 3, avisa e para), custos, Rival constrói.
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
Village.prototype.sound=()=>{};
const v=village;if(v.ai)v.ai.update=()=>{};
const step=s=>{for(let i=0;i<s*20;i++){v.hall.hp=v.hall.maxHp;v.navigationQueue?.().beginFrame();v.update(.05);}};
const H=[v.hall.x+2,v.hall.y+2];
// 1. custos e liberação no nível 1
assert.deepEqual(BUILDINGS.madeireira.cost,{madeira:90});assert.deepEqual(BUILDINGS.pedreira.cost,{madeira:90,ouro:20});assert.deepEqual(BUILDINGS.mina.cost,{madeira:90,ouro:20});
v.hall.level=1;for(const k of ['madeireira','pedreira','mina'])assert.equal(v.buildRequirement(k),null,k+' liberado no nível 1');
// 2. sem posto, não coleta madeira/pedra/ouro (comida continua livre)
for(const w of v.workers)v.clear(w);
const ws=[];for(let i=0;i<9;i++)ws.push(v.spawn());
const tree=v.nearestResource('madeira',...H),gold=v.nearestResource('ouro',...H),bush=v.nearestResource('comida',...H);
// V92: sem posto coleta assim mesmo, com metade da carga, e entrega no Centro
v.gatherNote=null;assert(v.gather(ws[0],tree),'madeira sem posto');assert(/Sem madeireira.*metade da carga/.test(v.gatherNote),v.gatherNote);assert.equal(ws[0].post,null);v.clear(ws[0]);
v.gatherNote=null;assert(v.gather(ws[0],gold),'ouro sem posto');assert(/Sem mina/.test(v.gatherNote));v.clear(ws[0]);
assert(v.gather(ws[0],bush),'comida sem posto');v.clear(ws[0]);
// 3. madeireira pronta perto da mata: até 5; o sexto é recusado
v.stock.madeira=v.stock.ouro=v.stock.pedra=5000;
const spot=(()=>{for(let r=2;r<9;r++)for(let y=tree.y-r;y<=tree.y+r;y++)for(let x=tree.x-r;x<=tree.x+r;x++)if(!v.placementProblem(x,y,2,'madeireira'))return [x,y];})();
const mad=v.placeBuilding('madeireira',...spot,[],true);assert.equal(typeof mad,'object');v.completeHouse(mad);
for(let i=0;i<5;i++)assert(v.gather(ws[i],v.nearestResource('madeira',mad.x+1,mad.y+1)),'entra '+i);
assert.equal(postWorkers(v,mad).length,5);
v.gatherNote=null;assert(v.gather(ws[5],tree),'sexto coleta sem posto');assert(!postWorkers(v,mad).includes(ws[5])&&ws[5].post===null,'sexto fora do posto');assert(/cheia \\(5\\/5\\)/.test(v.gatherNote),v.gatherNote);v.clear(ws[5]);
// 4. entregam no posto, não no Centro
const wood0=v.stock.madeira;step(40);
assert(mad.stored>0,'posto recebeu: '+mad.stored);assert(Math.abs(v.stock.madeira-wood0)<1e-6,'nada direto no Centro');assert(mad.stored<=POSTO.cap);
// 5. cheio (150): 3 carregadores — ociosos primeiro; ícone (carrying) e entrega no Centro
const idle=[ws[6],ws[7],ws[8]];for(const w of idle){v.clear(w);w.x=mad.x+3;w.y=mad.y+3;}
v.stock.madeira=100;mad.stored=POSTO.cap;const before=v.stock.madeira;step(1.5);
assert(mad.transport,'transporte saiu');assert.deepEqual(mad.transport.left.slice().sort((a,b)=>a.id-b.id).map(w=>w.id),idle.map(w=>w.id).sort((a,b)=>a-b),'os 3 ociosos foram');
let carried=false;for(let i=0;i<60*20&&mad.transport;i++){v.navigationQueue?.().beginFrame();v.update(.05);if(idle.some(w=>w.carrying))carried=true;}
assert(carried,'levaram a carga (ícone)');assert(!mad.transport,'transporte terminou');
assert(v.stock.madeira-before>=POSTO.cap-1,'150 entraram no Centro: '+(v.stock.madeira-before));
assert(idle.every(w=>!w.transport&&!w.carrying),'carregadores liberados');
// 6. sem ociosos: vão 3 do próprio posto; quem volta, volta a coletar no posto
for(const w of v.workers)if(!postWorkers(v,mad).includes(w))v.gather(w,bush);
mad.stored=POSTO.cap;step(1.5);
assert(mad.transport&&mad.transport.left.every(w=>w.transport.wasWorker),'3 do posto');
for(let i=0;i<60*20&&mad.transport;i++){v.navigationQueue?.().beginFrame();v.update(.05);}
step(3);assert(postWorkers(v,mad).length>=4,'voltaram ao posto: '+postWorkers(v,mad).length);
// 7. a vila não tem 3 aldeões disponíveis (ociosos, do posto ou trabalhando): avisa e para a produção
const todos=v.workers;const dois=postWorkers(v,mad).slice(0,2);v.workers=dois;
const msgs=[];const om=v.onMessage;v.onMessage=m=>msgs.push(m);
mad.stored=POSTO.cap;step(2);v.onMessage=om;
assert(mad.paused&&!mad.transport,'parado');assert(msgs.some(m=>/faltam aldeões/.test(m)),'avisou: '+msgs.join('|'));
step(15);assert(mad.stored>=POSTO.cap-1&&!mad.transport,'produção parada (posto cheio)');
v.workers=todos;step(6);assert(mad.transport&&!mad.paused,'com gente de novo, o transporte sai');
for(let i=0;i<60*20&&mad.transport;i++){v.navigationQueue?.().beginFrame();v.update(.05);}
// 7b. carregadores chamados de outra tarefa voltam para ela
// 8. mina e pedreira: ouro só na mina
const gs=(()=>{for(let r=2;r<9;r++)for(let y=gold.y-r;y<=gold.y+r;y++)for(let x=gold.x-r;x<=gold.x+r;x++)if(!v.placementProblem(x,y,2,'mina'))return [x,y];})();
const mina=v.placeBuilding('mina',...gs,[],true);v.completeHouse(mina);const g=v.spawn();assert(v.gather(g,gold),'ouro com mina');assert.strictEqual(g.post,mina);
step(60);assert(mina.stored>0,'mina recebeu ouro: estado='+g.state+' tarefa='+g.task+' carga='+g.cargo+' alvo='+(g.target&&g.target.type)+' drop='+(g._dropTarget&&g._dropTarget.kind)+' dist='+Math.hypot(g.x-mina.x,g.y-mina.y).toFixed(1));
// 9. painel: mandar N aldeões
assert.equal(typeof postWorkers,'function');
// 10. Rival: sem posto, constrói o que falta e coleta
const r=v.rival;r.stock.madeira=r.stock.ouro=r.stock.pedra=2000;const rw=r.workers.find(w=>!w.dead)||r.spawn();
const rt=r.nearestResource('madeira',r.hall.x+2,r.hall.y+2);r.buildings.filter(b=>BUILDINGS[b.kind].post).forEach(b=>{b.dead=true;r.occupy(b,false);});
r.gatherProblem=null;const ok=r.gather(rw,rt);assert(ok&&!rw.post,'V92: rival coleta sem posto (meia carga)');assert(r._postNeed?.madeira,'e anota que precisa do posto');step(2);assert(r.buildings.some(b=>b.kind==='madeireira'&&!b.dead),'rival pôs a madeireira');
console.log('POSTOS: custos e nível 1 / sem posto coleta com metade da carga (V92) / 5 por posto / entrega no posto / 150 → 3 carregadores (ociosos primeiro, depois do posto) / ícone e entrega no Centro / sem 3 na vila: avisa e para; com gente, sai / ouro só na mina / Rival constrói o posto');
}`);

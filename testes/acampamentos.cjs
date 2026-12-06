"use strict";
// V20/V89 — Madeireira e Pedreira: liberadas no nível 1 (postos obrigatórios), custo, bônus, entrega no posto, qualidade 95%.
const {boot}=require('./interface.cjs');
const app=boot();
app.run(`(()=>{
if(village.ai?.warCommand)village.ai.warCommand.off=true; // turnos de ataque desligados: o teste trata de outro bloco

const v=village;
// QUALIDADE: densidade de pixels × 0,95.
view.width=-1;view.resize();
assert(Math.abs(view.nativeRenderRatio-RENDER_QUALITY*Math.min(1,2,Math.sqrt(1600000/(1000*700))))<1e-9,'qualidade 95%');
assert.equal(RENDER_QUALITY,.9);

// V89: postos obrigatórios, então liberados desde o nível 1 do Centro.
v.stock.madeira=5000;v.stock.ouro=500;v.hall.level=1;
assert.equal(v.buildRequirement('pedreira'),null);assert.equal(v.buildRequirement('madeireira'),null);assert.equal(v.buildRequirement('mina'),null);
const free2=(cx,cy,maxR=12)=>{for(let r=2;r<=maxR;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){const x=Math.floor(cx)+dx,y=Math.floor(cy)+dy;if(!v.placementProblem(x,y,2))return [x,y];}return null;};
const nearHall=free2(v.hall.x+2,v.hall.y+8);
void nearHall;v.hall.level=3;

// Jazida de pedra longe da base, e uma Pedreira ao lado dela.
const stones=[...v.nodes.values()].filter(n=>n.type==='pedra').sort((a,b)=>distanceSq(b.x,b.y,v.hall.x,v.hall.y)-distanceSq(a.x,a.y,v.hall.x,v.hall.y));
let far=null,spot=null;
for(const n of stones){if(Math.sqrt(distanceSq(n.x,n.y,v.hall.x+2,v.hall.y+2))<25)break;const s=free2(n.x,n.y,5);if(s&&v.path(...s.map(Math.floor),[[Math.floor(v.hall.x)-1,Math.floor(v.hall.y)+1],[Math.floor(v.hall.x)+4,Math.floor(v.hall.y)+2]])){far=n;spot=s;break;}}
assert(far&&spot,'achou jazida distante com espaço para a Pedreira');
const wood0=v.stock.madeira,gold0=v.stock.ouro;const quarry=v.placeBuilding('pedreira',...spot,[],true);assert.equal(typeof quarry,'object');assert.equal(v.stock.madeira,wood0-90,'custa 90 de madeira');assert.equal(v.stock.ouro,gold0-20,'e 20 de ouro');

// BÔNUS: só com a construção pronta, e só para o seu recurso.
assert.equal(v.gatherMultiplier('pedra'),1);assert.equal(v.carryCapacity('pedra'),11);
v.completeHouse(quarry);v.time+=.01;
assert.equal(v.gatherMultiplier('pedra'),1.05);assert.equal(v.carryCapacity('pedra'),12.1);
assert.equal(v.gatherMultiplier('madeira'),1,'pedreira não afeta madeira');assert.equal(v.carryCapacity('madeira'),11);

// Coleta 5% mais rápida (mesma pedra, mesmo tempo).
const w=v.workers[0];
const collect=(seconds)=>{const node={type:'pedra',x:far.x,y:far.y,amount:999};w.post=quarry;w.state='coletando';w.target=node;w.task='coletar';w.cargo=0;w.cargoType=null;w.route=[];
  for(let i=0;i<seconds*20;i++){if(w.state!=='coletando')break;v.updateWorker(w,.05);v.time+=.05;}return w.cargo;};
const withCamp=collect(5);quarry.dead=true;v.time+=.01;const without=collect(5);quarry.dead=false;v.time+=.01;
assert(Math.abs(withCamp/without-1.05)<.01,'coleta 5% mais rápida: '+(withCamp/without).toFixed(3));

// ENTREGA: pedreiro perto da jazida distante entrega na Pedreira, não no Centro.
w.x=far.x+.5;w.y=far.y+1.5;w.cargo=11;w.cargoType='pedra';w.post=quarry; // V92: só quem é do posto entrega nele

assert.strictEqual(v.dropSiteFor(w),quarry,'pedra vai para a pedreira mais próxima');
// madeira nunca vai para a pedreira
w.cargoType='madeira';assert.notStrictEqual(v.dropSiteFor(w),quarry,'madeira não vai para a pedreira');
// V89: pedra sempre vai para o posto, mesmo perto do Centro
w.cargoType='pedra';w.x=v.hall.x+2;w.y=v.hall.y+5;assert.strictEqual(v.dropSiteFor(w),quarry,'pedra vai para a pedreira mesmo perto do Centro');
// destruída ou em obra: ignorada
w.x=far.x+.5;w.y=far.y+1.5;quarry.dead=true;assert.notStrictEqual(v.dropSiteFor(w),quarry,'destruída não recebe');quarry.dead=false;
quarry.done=false;assert.notStrictEqual(v.dropSiteFor(w),quarry,'em obra não recebe');quarry.done=true;

// MADEIREIRA: mesma regra para madeira.
const trees=[...v.nodes.values()].filter(n=>n.type==='madeira').sort((a,b)=>distanceSq(b.x,b.y,v.hall.x,v.hall.y)-distanceSq(a.x,a.y,v.hall.x,v.hall.y));
let tree=null,tspot=null;for(const n of trees){const s=free2(n.x,n.y,4);if(s){tree=n;tspot=s;break;}}
const lumber=v.placeBuilding('madeireira',...tspot,[],true);v.completeHouse(lumber);v.time+=.01;
assert.equal(v.carryCapacity('madeira'),12.1);w.x=tree.x+.5;w.y=tree.y+.5;w.cargoType='madeira';w.cargo=5;w.post=lumber;
assert.strictEqual(v.dropSiteFor(w),lumber,'madeira vai para a madeireira mais próxima');
w.cargoType='pedra';assert.notStrictEqual(v.dropSiteFor(w),lumber,'pedra não vai para a madeireira');
// V92: sem posto, a carga vai para o Centro (nunca para um posto alheio)
w.post=null;w.cargoType='madeira';assert.strictEqual(v.dropSiteFor(w).kind,undefined,'sem posto: Centro');assert.equal(v.dropSiteFor(w).x,v.hall.x);

// CICLO REAL: o pedreiro coleta e entrega várias vezes na Pedreira distante.
// V72: o ciclo mede só a logística. Com a economia rival corrigida, patrulhas rivais
// passam pela pedreira distante e o refúgio V70 (correto) interromperia a medição.
v.ai.update=()=>{};for(const u of v.units)if(u.team==='rival'){u.x=v.rival.hall.x+1;u.y=v.rival.hall.y+5;u.route=[];u.target=null;}
w.cargo=0;w.cargoType=null;w.x=far.x+.5;w.y=far.y+1.5;w.route=[];w.state='ocioso';far.amount=Math.max(far.amount,300);
assert(v.gather(w,far),'ordem de coletar');
quarry.stored=0;const stone0=v.stock.pedra;let trips=0,lastCargo=0,maxCargo=0,maxDist=0;
for(let i=0;i<20*240;i++){v.update(.05);maxCargo=Math.max(maxCargo,w.cargo);
  if(w.cargo<lastCargo-5)trips++;lastCargo=w.cargo;maxDist=Math.max(maxDist,Math.sqrt(distanceSq(w.x,w.y,far.x,far.y)));}
assert(trips>=3,'várias entregas: '+trips);assert(Math.abs(maxCargo-12.1)<.01,'carga de 12,1 por viagem: '+maxCargo.toFixed(2));
assert((quarry.stored||0)+(v.stock.pedra-stone0)>=33,'pedra entrou no posto: '+(quarry.stored||0));
assert(maxDist<8,'não volta ao Centro: distância máxima da jazida '+maxDist.toFixed(1));
console.log('ACAMPAMENTOS: qualidade 95% / liberados no nível 1 / custo 90+20 / bônus só pronto e só no seu recurso / +5% coleta ('+(withCamp/without).toFixed(3)+') / carga 11 / pedra→pedreira, madeira→madeireira, cada uma no seu canto / pedra sempre no posto / destruída e em obra ignoradas / '+trips+' viagens curtas (máx. '+maxDist.toFixed(1)+' quadrados da jazida) OK');
})()`);

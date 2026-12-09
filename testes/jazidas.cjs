'use strict';
// V73: jazidas — agrupamento, vagas (5 + 1 por nível do Centro), coleta simples,
// jazida cheia desvia/avisa, saída libera vaga, fonte compartilhada e painel.
const {boot}=require('./interface.cjs');
const app=boot();
app.run(`{
const v=village;if(v.ai)v.ai.update=()=>{};
for(const w of v.workers)v.clear(w);
const step=s=>{for(let i=0;i<s*20;i++){v.hall.hp=v.hall.maxHp;v.navigationQueue?.().beginFrame();v.update(.05);}};
const H=[v.hall.x+2,v.hall.y+2];
// 1. Agrupamento
const reg=jazidaIndex(v);
assert(reg.list.length>10,'jazidas criadas: '+reg.list.length);
for(const d of reg.list){assert(JAZIDA.types.has(d.type));if(d.type==='madeira')assert(d.nodes.length<=JAZIDA.maxTrees,'mata dividida: '+d.nodes.length);}
for(const t of ['madeira','pedra','ouro'])assert(reg.list.some(d=>d.type===t),'tem jazida de '+t);
const bush=v.nearestResource('comida',...H);assert(!jazidaOf(v,bush),'arbusto não é jazida');
// 2. V89: a jazida não tem limite próprio (vale o do posto: 5 por madeireira/pedreira/mina)
assert.equal(jazidaSlots(v),Infinity,'jazida sem limite próprio');
// 3. coleta exige posto: com uma pedreira pronta perto, os aldeões entram na jazida e coletam
const stone=v.nearestResource('pedra',...H),dep=jazidaOf(v,stone);
v.stock.madeira=v.stock.ouro=5000;
const sp=(()=>{for(let r=2;r<9;r++)for(let y=stone.y-r;y<=stone.y+r;y++)for(let x=stone.x-r;x<=stone.x+r;x++)if(!v.placementProblem(x,y,2,'pedreira'))return [x,y];})();
const q=v.placeBuilding('pedreira',...sp,[],true);v.completeHouse(q);
const ws=[];for(let i=0;i<6;i++)ws.push(v.spawn());
for(let i=0;i<5;i++)assert(v.gather(ws[i],stone),'entra '+i);
assert.equal(jzMembers(dep,v).length,5);
step(90);
assert((q.stored||0)+v.stock.pedra>0,'coletou e entregou no posto');
assert(ws.slice(0,5).every(w=>w.jz===dep&&w.task==='coletar'),'continuam na jazida');
// 4. sexto: o posto está cheio (5/5) e a ordem é recusada com aviso
v.gatherNote=null;assert(v.gather(ws[5],stone),'posto cheio: coleta sem posto');assert.equal(ws[5].post,null);assert(/cheia \\(5\\/5\\)/.test(v.gatherNote),v.gatherNote);v.clear(ws[5]);
// 6. Ordem nova e refúgio liberam a vaga
const out=jzMembers(dep,v)[0];v.move(out,H[0]+6,H[1]+6);step(1);assert(!out.jz,'saiu da jazida');
const fug=jzMembers(dep,v)[0];fug.threatAt=v.time;step(1);assert(!fug.jz,'refugiado sai da jazida');
// 7. Painel: informação da jazida
const info=v.jazidaInfo(dep.nodes[0]);assert.equal(info.name,'Pedreira');assert(info.remaining>0&&info.sources===dep.nodes.length&&info.slots===Infinity);
// 8. Comida: dois na mesma fruta é permitido
const a=v.spawn(),b=v.spawn();assert(v.gather(a,bush)&&v.gather(b,bush));assert.strictEqual(a.target,b.target,'dividem o arbusto');
console.log('JAZIDAS: '+reg.list.length+' jazidas / sem limite próprio (vale o do posto) / coleta com pedreira / posto cheio avisa / saída e refúgio liberam vaga / fruta compartilhada OK');
}`);

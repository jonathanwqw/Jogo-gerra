"use strict";
// V91: (1) acabou a árvore, o próximo recurso é o mais perto do POSTO (não do recurso esgotado);
// (2) aldeões selecionados + toque no posto pronto = trabalham nele (até 5), pegando o recurso mais perto do posto;
// (3) sem posto, nada de madeira/pedra/ouro, nem pelo ponto de encontro do Centro.
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
Village.prototype.sound=()=>{};
const v=village;if(v.ai)v.ai.update=()=>{};
const step=s=>{for(let i=0;i<s*20;i++){v.hall.hp=v.hall.maxHp;v.navigationQueue?.().beginFrame();v.update(.05);}};
const H=[v.hall.x+2,v.hall.y+2];v.stock.madeira=v.stock.ouro=v.stock.pedra=5000;
for(const w of v.workers)v.clear(w);
const ws=[];for(let i=0;i<8;i++)ws.push(v.spawn());
// 3. sem posto: ponto de encontro numa árvore não faz o aldeão novo cortar
const tree=v.nearestResource('madeira',...H);
v.hall.rally={x:tree.x,y:tree.y,node:tree};const nw=v.spawn();assert(nw.task==='coletar'&&nw.target?.type==='madeira'&&!nw.post,'V92: sem madeireira, corta com metade da carga');v.hall.rally=null;v.clear(nw);
// madeireira perto da mata
const spot=(()=>{for(let r=2;r<9;r++)for(let y=tree.y-r;y<=tree.y+r;y++)for(let x=tree.x-r;x<=tree.x+r;x++)if(!v.placementProblem(x,y,2,'madeireira'))return [x,y];})();
const mad=v.placeBuilding('madeireira',...spot,[],true);v.completeHouse(mad);const C=[mad.x+1,mad.y+1];
// 2. toque no posto com 7 selecionados: 5 vão, 2 ficam
setSelection({kind:'workers',workers:ws.slice(0,7)});
const sel=view.selectAt;view.selectAt=()=>({building:mad});useMap(0,0,false,false);view.selectAt=sel;
assert.equal(postWorkers(v,mad).length,5,'5 no posto');
const near=v.nearestResource('madeira',...C,14);
console.log('D',Math.sqrt(distanceSq(near.x,near.y,...C)).toFixed(1),postWorkers(v,mad).map(w=>Math.sqrt(distanceSq(w.target.x,w.target.y,...C)).toFixed(1)).join());for(const w of postWorkers(v,mad))assert(Math.sqrt(distanceSq(w.target.x,w.target.y,...C))<=Math.sqrt(distanceSq(near.x,near.y,...C))+3,'pegou o recurso mais perto do posto');
assert(ws.slice(5,7).every(w=>!postWorkers(v,mad).includes(w)),'6º e 7º recusados');
// 1. esgota a árvore de um coletor: o próximo alvo é o mais perto do POSTO
const w=postWorkers(v,mad)[0];
// árvore longe do posto, com mata atrás dela
const woods=[...v.nodes.values()].filter(n=>n.type==='madeira'&&v.around(n.x,n.y).length);
let far=null;for(const n of woods){const d=distanceSq(n.x,n.y,...C);if(d>8**2&&d<13**2&&woods.some(m=>m!==n&&distanceSq(m.x,m.y,n.x,n.y)<5**2&&distanceSq(m.x,m.y,...C)>d)){far=n;break;}}
assert(far,'há árvore longe com mata atrás');
// durante o trabalho de um coletor do posto, a busca do próximo recurso parte do posto
const calls=[];v.nearestResource=function(...a){const r=Village.prototype.nearestResource.apply(this,a);calls.push({anchor:this._postAnchor,r,from:[a[1],a[2]]});return r;};
for(let i=0;i<30*20&&!calls.length;i++){for(const pw of postWorkers(v,mad))if(pw.target)pw.target.amount=Math.min(pw.target.amount,.05);v.navigationQueue?.().beginFrame();v.update(.05);}
assert(calls.length,'motor procurou o próximo recurso');assert(calls.some(c=>c.anchor===mad),'busca ancorada no posto');
delete v.nearestResource;
// e, ancorada, a busca a partir da árvore longe devolve a madeira perto do posto
v._postAnchor=mad;const next=v.nearestResource('madeira',far.x,far.y,8);v._postAnchor=null;
const plain=v.nearestResource('madeira',far.x,far.y,8);
assert(distanceSq(next.x,next.y,...C)<=3**2,'com posto: perto do posto');assert(distanceSq(plain.x,plain.y,...C)>6**2,'sem âncora: perto da árvore longe');
console.log('postos v91 ok');
}`);

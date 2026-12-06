"use strict";
const {boot}=require('./interface.cjs');
const app=boot();
app.run(`
const sidebar=document.querySelector('.sidebar');
assert.equal(selection.kind,'none');assert(sidebar.hidden,'starts with the full map');
setSelection({kind:'hall'});assert(!sidebar.hidden);assert(!byId('action-train-boat'),'boats no longer train at the hall');
const originalSelect=view.selectAt;
view.selectAt=()=>({tile:[30,30]});useMap(500,350,false,true);assert.equal(selection.kind,'none');assert(sidebar.hidden);
setEconomy(true);assert(!sidebar.hidden);useMap(500,350,false);assert(sidebar.hidden);assert(!economyOpen);
view.selectAt=()=>({worker:village.workers[0]});useMap(500,350,false,true);assert.equal(selection.kind,'workers');assert(!sidebar.hidden);
// Uma ordem de marcha permanece ativa depois de fechar os comandos.
let target=null;for(let y=20;y<30&&!target;y++)for(let x=20;x<30&&!target;x++)if(!village.blocked(x,y))target=[x,y];
const worker=village.workers[0];view.selectAt=()=>({tile:target});useMap(500,350,false,false);assert(sidebar.hidden);assert.equal(selection.kind,'none');assert(worker.route.length||worker._navigationPending||worker.state!=='ocioso');
view.selectAt=originalSelect;
village.hall.level=2;
assert(village.trainFishingBoat().includes('Cais'));
village.stock.madeira=3000;
assert(village.placementProblem(30,30,2,'cais'),'inland dock rejected');
const sites=[];for(let y=1;y<SIZE-2&&sites.length<2;y++)for(let x=1;x<SIZE-2&&sites.length<2;x++){
 if(village.placementProblem(x,y,2,'cais'))continue;
 const d=village.placeBuilding('cais',x,y,[],true);assert.equal(typeof d,'object');sites.push(d);
}
assert.equal(sites.length,2);const [a,b]=sites;
assert(village.trainFishingBoat(a).includes('Cais'));
for(const d of sites){d.done=true;d.started=true;d.progress=1;d.hp=d.maxHp;assert(village.water.waterAt(Math.floor(d.landing.x),Math.floor(d.landing.y)));assert(!village.water.waterAt(d.x,d.y));}
const wood=village.stock.madeira;assert.equal(village.trainFishingBoat(a),null);assert.equal(village.trainFishingBoat(b),null);assert.equal(village.stock.madeira,wood-150);assert.equal(village.boatQueue,2);
a.boatTraining=12;b.boatTraining=7;village.cancelFishingBoat(a);assert.equal(a.boatQueue,0);assert.equal(a.boatTraining,0);assert.equal(b.boatQueue,1);assert.equal(b.boatTraining,7);
setSelection({kind:'building',building:b});updateInterface();assert(!sidebar.hidden);assert(byId('boat-training-note').textContent.includes('33 s'));assert.equal(byId('boat-training-progress').value,7);
b.boatTraining=39.9;const previous=village.boats.length;village.updateFishing(.2);assert.equal(village.boats.length,previous+1);const boat=village.boats.at(-1);assert.equal(boat.dockId,b.id);assert.equal(boat.x,b.landing.x);assert.equal(boat.y,b.landing.y);assert.equal(boat.home.component,b.landing.component);assert.equal(b.boatQueue,0);
updateInterface();assert.equal(byId('dock-boats').textContent,'1');assert(byId('boat-training-progress').hidden);
village.trainFishingBoat(a);const refund=village.stock.madeira;village.removeBuilding(a);assert.equal(village.stock.madeira,refund+75);assert.equal(village.boatQueue,0);
village.trainFishingBoat(b);const lost=village.stock.madeira;village.kill(b,0);assert.equal(village.stock.madeira,lost,'destroyed queues do not refund');assert.equal(village.boatQueue,0);updateInterface();assert(sidebar.hidden,'destroyed selection closes');
// Oito orientações mantêm a vela vertical e reutilizam os sprites.
for(let d=0;d<8;d++){const s=boatSprite(d);assert.strictEqual(s,boatSprite(d));assert.equal(s.w,128);assert.equal(s.h,132);}
for(const landing of [{dx:0,dy:-1},{dx:1,dy:0},{dx:0,dy:1},{dx:-1,dy:0}]){
 const d={kind:'cais',x:20,y:20,size:2,done:true,progress:1,landing};const shape=drawDock(view.ctx,d);assert(shape.every(p=>p.every(Number.isFinite)));
 drawDock(view.ctx,{...d,done:false,progress:.5});drawDock(view.ctx,d,'ok');
}
setSelection({kind:'boat',boat});assert(!sidebar.hidden);view.selectAt=()=>({tile:[30,30]});useMap(500,350,false,true);assert(sidebar.hidden);
console.log('CAIS: terra/água / construção obrigatória / filas independentes / custo / cancelamento / saída no píer / seleção / perda e reembolso / 8 sprites / painel contextual / ordem preservada OK');
`);

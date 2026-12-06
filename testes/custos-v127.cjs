'use strict';
const {boot}=require('./interface.cjs');const a=boot();
a.run(`{
 const expected={aldeao:[50,55,61,67,74],gnomo:[100,105,111,116,122],madeira:[25,32,40,49,62],pedra:[125,157,196,245,306]};
 for(let level=1;level<=5;level++){
  const v=new Village(()=>{}, {empty:true});v.hall.level=level;v.stock.comida=v.stock.ouro=v.stock.madeira=v.stock.pedra=500;
  assert.equal(v.trainingCost().comida,expected.aldeao[level-1]);assert(!v.train({workerKind:'gnomo'}));
  assert.equal(v.buildingCost('torre').madeira,expected.madeira[level-1]);assert.equal(v.buildingCost('torre').pedra,expected.pedra[level-1]);
  const cost=v.trainingCost();assert(v.train());assert.equal(v.stock.comida,500-cost.comida);assert.equal(v.stock.ouro,500);
  const q=v.hall.queue;v.stock.comida=cost.comida-1;assert(!v.train());assert.equal(v.hall.queue,q);
  v.stock.comida=500-cost.comida;v.hall.level=5;v.cancelTrain();assert.equal(v.stock.comida,500,'estorno do preço pago antes de mudar nível');v.hall.level=level;
  const tower=v.buildingCost('torre');const size=BUILDINGS.torre.size;let spot=null;
  for(let y=v.hall.y+6;y<v.hall.y+20&&!spot;y++)for(let x=v.hall.x+6;x<v.hall.x+20&&!spot;x++)if(!v.placementProblem(x,y,size,'torre'))spot=[x,y];
  assert(spot);const b=v.placeBuilding('torre',...spot,[],true);assert.equal(typeof b,'object');assert.equal(v.stock.madeira,500-tower.madeira);assert.equal(v.stock.pedra,500-tower.pedra);
  v.hall.level=5;v.removeBuilding(b);assert.equal(v.stock.madeira,500);assert.equal(v.stock.pedra,500,'fundação estorna custo contratado');
  assert.deepEqual(v.buildingCost('casa'),HOUSE.cost,'outras construções mantêm custo');
 }
 assert.deepEqual(BUILDINGS.torre.cost,{madeira:25,pedra:125},'base compartilhada preservada');
 // Filas mistas preservam moeda, ordem e callback, inclusive contas de província.
 const v=new Village(()=>{}, {empty:true});v.hall.level=3;v.stock.comida=v.stock.ouro=500;v.jornada={gnomosDesbloqueados:true,atualizar(){}};
 const bank={comida:200,ouro:0};assert(v.train({account:bank}));assert.equal(bank.comida,139);assert(!GnomosJornada.treinar(v));assert(v.train());
 v.cancelTrain();assert.equal(v.stock.comida,500);assert.equal(v.stock.ouro,500);v.cancelTrain();assert.equal(bank.comida,200);
 // Custos mostrados e bloqueios usam os mesmos valores do pagamento.
 village.jornada={gnomosDesbloqueados:true};village.hall.level=3;village.stock.comida=60;village.stock.ouro=110;setSelection({kind:'hall'});updateInterface();
 assert(byId('action-train').disabled);assert(!byId('action-train-gnomo'));assert(hallPanel().includes('61'));
 village.stock.comida=61;village.stock.ouro=111;updateInterface();assert(!byId('action-train').disabled);assert(!byId('action-train-gnomo'));
 village.stock.madeira=39;village.stock.pedra=196;setSelection({kind:'workers',workers:[village.workers[0]]});updateInterface();assert.equal(byId('build-torre').getAttribute('aria-disabled'),'true');
 village.stock.madeira=40;updateInterface();assert.equal(byId('build-torre').getAttribute('aria-disabled'),'false');assert(byId('build-torre').querySelector('.cmd-costs').textContent.includes('196'));
 startPlacement('torre');assert.equal(placing.kind,'torre');updatePlacementBanner();assert(byId('placement-text').textContent.includes('196'));stopPlacement();
 console.log('V127: níveis 1–5 / custo mostrado e pago / bloqueios / moedas separadas / fila mista / banco provincial / estornos exatos / definições compartilhadas preservadas OK');
}`);

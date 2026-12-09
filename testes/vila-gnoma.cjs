'use strict';
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
 const v=village;if(v.ai)v.ai.update=()=>{};v.units=v.units.filter(u=>u.team==='jogador');v.rival.units=v.units;
 assert.equal(VilaGnoma.relationship({aceitouPedido:true,curou:true}),'aliados');for(const x of [{aceitouPedido:false,curou:true},{aceitouPedido:true,curou:false},{aceitouPedido:false,curou:false}])assert.equal(VilaGnoma.relationship(x),'hostil');
 assert(!hallPanel().includes('train-gnomo'));assert(!GnomosJornada.treinar(v));assert(!v.train({workerKind:'gnomo'}));assert(!BUILD_MENU.some(x=>ALQUIMIA.postos[x.id]));assert(v.buildRequirement('coletoraErvas'));
 const g=VilaGnoma.ensure(v,null,'aliados');assert(g,v.gnomeSetupError);assert(g!==v.rival);assert.equal(g.workers.length,3);assert(g.workers.every(w=>w.gnomo&&w.owner===g));assert(!v.workers.some(w=>w.owner===g));
 for(const m of Object.keys(GNOME_GOODS))assert.equal(g.available(m),0,'capital inicial não pode ser vendido');
 const gold=v.stock.ouro;assert(g.buy(v,'ervas'));assert.equal(v.stock.ouro,gold);
 g.commander.decisionSteps=function*(){};g.job=null;
 const step=s=>{for(let i=0;i<s*10;i++){v.navigationQueue().beginFrame();v.hall.hp=v.hall.maxHp;v.update(.1);}};
 const w=g.workers[0];
 for(const [m,s]of Object.entries(GNOME_GOODS)){
  const node=g.nearestResource(s.account,w.x,w.y);assert(node,'fonte de '+m);const src=v.nodes.get(indexOfTile(node.x,node.y)),normalAmount=src.amount;
  const before=g.harvested[s.account];g.clear(w);assert(g.gather(w,node));let k=0;while(g.harvested[s.account]<=before&&k++<5000)step(.1);
  assert(g.harvested[s.account]>before,'entrega real '+m+' estado '+w.state+' '+w.x+','+w.y);assert(g.available(m)>0,m+' à venda');assert.equal(src.amount,normalAmount,'não extrai recurso comum '+m);
  g.clear(w);const amount=g.available(m),old=v.alchemyStock()[m],coin=v.stock.ouro;assert.equal(g.buy(v,m),null);assert.equal(g.available(m),amount-1);assert.equal(v.alchemyStock()[m],old+1);assert.equal(v.stock.ouro,coin-s.price);assert.equal(g.sold[s.account],1);
 }
 // Do terreno à receita: compra somente o que foi efetivamente entregue.
 const foodBefore=g.harvested.comida;assert(g.gather(w,g.nearestResource('comida',w.x,w.y)));let ticks=0;while(g.harvested.comida<=foodBefore&&ticks++<5000)step(.1);g.clear(w);
 assert.equal(g.buy(v,'ervas',5),null);assert.equal(g.buy(v,'fungo',2),null);
 v.hall.level=2;let lot=null;for(let r=5;r<20&&!lot;r++)for(let y=v.hall.y-r;y<v.hall.y+r&&!lot;y++)for(let x=v.hall.x-r;x<v.hall.x+r&&!lot;x++)if(!v.placementProblem(x,y,2,'santuario'))lot=[x,y];
 const sanctuary=v.placeBuilding('santuario',...lot,[],true);assert.equal(typeof sanctuary,'object',String(sanctuary));v.completeHouse(sanctuary);const beforePotion=v.potionStock().cura;assert.equal(v.buyPotion('cura'),null);assert.equal(v.potionStock().cura,beforePotion+1);
 const saleBefore=g.available('casca');g.pay({madeira:2});assert.equal(g.available('casca'),Math.max(0,saleBefore-2),'produção usada em obra não pode ser vendida de novo');
 for(const t of TYPES)assert(Math.abs(g.harvested[t]-g.saleStock[t]-g.sold[t]-g.consumed[t])<1e-5,'proveniência '+t);
 const stock=v.alchemyStock().ervas,coin=v.stock.ouro;g.relation='hostil';assert(g.buy(v,'ervas'));assert.equal(v.stock.ouro,coin);assert.equal(v.alchemyStock().ervas,stock);assert(v.hostileTo({team:'jogador'},g.hall));g.relation='aliados';assert(!v.hostileTo({team:'jogador'},g.hall));assert(v.hostileTo({team:'rival'},g.hall));assert(v.hostileTo({team:'inimigo'},w));
 v.rebuildCombatIndex();assert(v.combatSectors.membership.has(w),'índice '+JSON.stringify({dead:w.dead,workers:g.workers.length,inc:g.workers.includes(w),team:w.team,result:v.result,gnomes:v.gnomes===g,keys:[...v.combatSectors.membership.keys()].filter(x=>x.team==="gnomos").map(x=>[x.id,x.isWorker])}));assert(v.combatBuildings().includes(g.hall));assert.equal(gnomoHallArt(g).team,'jogador');assert.equal(gnomoBuildingArt({owner:g,team:'gnomos'}).team,'jogador');assert(g.trainSquad());const shots=v.projectiles.length;g.shoot({},{});assert.equal(v.projectiles.length,shots);
 MercadoGnomo.open();assert(!byId('gnome-market').hidden);byId('workers-toggle').click();assert(byId('gnome-market').hidden,'um painel por vez');
 const raider=v.makeUnit('espadachim','rival',w.x+.3,w.y+.3);v.rebuildCombatIndex();assert(v.nearestHostile(raider,5)?.owner===g,'Caldrogo consegue adquirir alvo gnomo');
 const prev=v.result;v.kill(g.hall,0);assert(g.lost);assert.equal(v.result,prev,'perder gnomo não encerra partida');assert(g.buy(v,'ervas'));assert.strictEqual(VilaGnoma.ensure(v),g,'não recria vila perdida');
 console.log('VILA DO COMANDANTE: escolhas e relações / economia separada / quatro coletas e entregas físicas / estoque inicial indisponível / comércio debitado / origem de cada ingrediente / sem defesa / alvos reais / destruição sem game over / perda sem recriação / painel único OK');
}`);
const second=boot();second.run(`{
 const v=village;if(v.ai)v.ai.update=()=>{};const g=VilaGnoma.ensure(v,null,'aliados');assert(g);g.hall.queue=1;
 for(const w of [...g.workers])v.kill(w,0);
 v.navigationQueue().beginFrame();v.update(.1);assert(g.lost);assert.equal(g.hall.queue,0);assert.equal(g.workers.length,0);assert(!v.result);
 console.log('PERDA: morte de todos os moradores cancela a vila e impede renascimento por fila antiga OK');
}`);

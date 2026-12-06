"use strict";
// V128: sociedade independente; as chaves econômicas internas representam ingredientes.
const GNOME_GOODS={casca:{account:"madeira",price:2},ervas:{account:"comida",price:2},poOuro:{account:"ouro",price:6},fungo:{account:"pedra",price:4}};
function gnomoBuildingArt(b){const art=b._gnomeArt||(b._gnomeArt={});Object.assign(art,b,{team:"rival"});return art;}
function gnomoHallArt(g){const art=g._hallArt||(g._hallArt=Object.create(g));art.team="rival";art.hall=gnomoBuildingArt(g.hall);return art;}
class GnomeVillage extends Village {
 constructor(world,x,y,relation){
  super(()=>{}, {empty:true});this.isGnomeFaction=true;this.world=world;this.team="gnomos";this.relation=relation;this.lost=false;this.coins=0;
  this.stock={comida:100,madeira:100,pedra:50,ouro:0};this.saleStock=qty();this.harvested=qty();this.sold=qty();this.consumed=qty();
  this.occ=world.occ;this.forest=world.forest;this.water=world.water;this.units=world.units;this.squads=world.squads;this.effects=world.effects;
  this.sourceSeen=new Set();this.refreshSources();
  Object.assign(this.hall,{x,y,size:HALL_SIZE,team:"gnomos",owner:this,isBuilding:true,isHall:true,maxHp:this.level.hp});
  world.occupy(this.hall);
  for(const p of this.around(x,y,HALL_SIZE).slice(0,3))this.spawn([p[0]+.5,p[1]+.5]);
  this.commander=world.makeEconomicCommander(this);this.commander.statePlan={upgradeAt:level=>level*240,rushUpgrade:()=>this.commander.savingUpgrade};this.strategy=new RivalStrategist(world,this,this.commander);this.strategy.emit=()=>{};this.postsAfter=world.time+8;this.thinkAfter=world.time;this.sourceAfter=world.time+10;
 }
 get soldiers(){return 0;}
 get population(){return this.workers.filter(w=>!w.dead).length;}
 spawn(p){const w=super.spawn(p);w.gnomo=true;w.team="gnomos";w.owner=this;return w;}
 train(order){if(this.lost)return false;const before={...this.stock},ok=super.train(order);if(ok)this.recordSpending(before);return ok;}
 trainSquad(){return "Os gnomos não possuem defesa militar.";}
 trainFishingBoat(){return "Os gnomos coletam seus ingredientes em terra.";}
 updateCombat(){}
 updateHerds(){}
 shoot(){}
 pay(cost,refund=false,location=null){const before={...this.stock};super.pay(cost,refund,location);if(!refund)this.recordSpending(before);}
 recordSpending(before){if(!this.saleStock)return;for(const t of TYPES){const n=Math.min(this.saleStock[t],Math.max(0,before[t]-this.stock[t]));this.saleStock[t]-=n;this.consumed[t]+=n;}}
 creditDelivery(w,type,cargo=w.cargo){const n=super.creditDelivery(w,type,cargo);this.saleStock[type]+=n;this.harvested[type]+=n;return n;}
 // Somente fontes físicas já presentes no terreno. Nada é criado pelo comércio.
 refreshSources(){
  for(const [i,source] of this.world.nodes){
   if(this.sourceSeen.has(source)||!["madeira","pedra","ouro"].includes(source.type))continue;
   this.sourceSeen.add(source);
   const material=source.type==="madeira"?((source.x+source.y)%2?"ervas":"casca"):source.type==="ouro"?"poOuro":"fungo";
   const spec=ALQUIMIA.materiais[material],type=GNOME_GOODS[material].account,world=this.world;
   const node={x:source.x,y:source.y,type,material,rate:.5};
   Object.defineProperty(node,"amount",{enumerable:true,get(){return world.nodes.get(i)===source&&source.amount>0?(source.alchemyRemaining?.[material]??spec.reserva):0;},set(n){(source.alchemyRemaining||(source.alchemyRemaining={}))[material]=Math.max(0,n);}});
   this.nodes.set(i,node);
  }
 }
 available(material){const type=GNOME_GOODS[material]?.account;return type?Math.max(0,Math.floor(Math.min(this.stock[type],this.saleStock[type])+1e-6)):0;}
 buy(buyer,material,count=1){
  const spec=GNOME_GOODS[material];if(!spec||!Number.isSafeInteger(count)||count<=0)return "Quantidade inválida.";
  if(this.lost||this.hall.dead||!this.workers.some(w=>!w.dead))return "A vila gnoma foi perdida. Não há mais comércio.";
  if(this.relation!=="aliados")return "Os gnomos são hostis e não negociam com você.";
  if(this.available(material)<count)return "Os gnomos ainda não coletaram e entregaram essa quantidade.";
  const cost={ouro:spec.price*count};if(!buyer.canPay(cost))return "Ouro insuficiente.";
  buyer.pay(cost);this.stock[spec.account]-=count;this.saleStock[spec.account]-=count;this.sold[spec.account]+=count;this.coins+=cost.ouro;
  buyer.alchemyStock()[material]+=count;return null;
 }
 lose(){
  if(this.lost)return;this.lost=true;this.relation="perdidos";this.hall.dead=true;this.hall.hp=0;this.hall.queue=0;this.hall.workerOrders=[];this.job=null;
  for(const w of this.workers){this.clear(w);w.dead=true;w.hp=0;}this.workers=[];
  for(const b of this.buildings){b.dead=true;b.hp=0;this.world.occupy(b,false);}this.buildings=[];this.world.occupy(this.hall,false);
  this.world.onMessage("A vila gnoma foi perdida.");
 }
 tick(dt){
  if(this.lost)return;
  if(this.hall.dead||(!this.workers.some(w=>!w.dead))){this.lose();return;}
  this.units=this.world.units;this.squads=this.world.squads;this.time=this.world.time-dt;this.update(dt);this.hall.maxHp=this.level.hp;
  if(this.world.time>=this.postsAfter){this.postsAfter=this.world.time+8;this.strategy.planCamps();}
  if(this.world.time>=this.sourceAfter){this.sourceAfter=this.world.time+10;this.refreshSources();}
  if(!this.job&&this.world.time>=this.thinkAfter){this.job=this.commander.decisionSteps();this.thinkAfter=this.world.time+2;}
  const end=performance.now()+.5;let steps=0;
  while(this.job&&steps++<6&&performance.now()<end)if(this.job.next().done)this.job=null;
 }
}
const VilaGnoma=(()=>{
 function relationship(J){return J?.aceitouPedido===true&&J?.curou===true?"aliados":"hostil";}
 function plot(world,origin){
  const [cx,cy]=origin||[world.hall.x+32,world.hall.y+12],size=HALL_SIZE;
  for(let r=6;r<70;r+=3)for(let i=0;i<24;i++){
   const a=i*Math.PI/12,x=Math.round(cx+Math.cos(a)*r),y=Math.round(cy+Math.sin(a)*r);
   if(x<5||y<5||x+size>=SIZE-5||y+size>=SIZE-5||distanceSq(x,y,world.hall.x,world.hall.y)<22**2||(world.rival&&distanceSq(x,y,world.rival.hall.x,world.rival.hall.y)<20**2))continue;
   let ok=true;for(let yy=y-4;yy<y+size+4&&ok;yy++)for(let xx=x-4;xx<x+size+4;xx++){
    const n=world.nodes.get(indexOfTile(xx,yy));if(world.water?.wet?.[indexOfTile(xx,yy)]||world.occ.has(indexOfTile(xx,yy))||(n&&n.type!=="madeira")){ok=false;break;}
   }
   if(!ok)continue;
   // Reutiliza a abertura inicial de lotes do rival; apenas corta madeira do terreno.
   const removed=[];for(let yy=y-4;yy<y+size+4;yy++)for(let xx=x-4;xx<x+size+4;xx++){const n=world.nodes.get(indexOfTile(xx,yy));if(n){removed.push(n);world.nodes.delete(indexOfTile(xx,yy));}}
   const exits=world.around(x,y,size),start=world.around(world.hall.x,world.hall.y,HALL_SIZE)[0];
   if(start&&exits.length&&world.path(start[0],start[1],exits))return [x,y];
   for(const n of removed)world.nodes.set(indexOfTile(n.x,n.y),n);
  }
  return null;
 }
 function ensure(world,J=world.jornada,relation=relationship(J)){
  if(world.gnomes)return world.gnomes;
  const p=plot(world,J?.povoado?.centro);if(!p){world.gnomeSetupError="Sem terreno conectado para a vila gnoma.";return null;}
  world.gnomes=new GnomeVillage(world,...p,relation);return world.gnomes;
 }
 Ganchos.camada(Village.prototype,"update","gnomos:vila",base=>function(dt){
  const out=base.call(this,dt);if(this.world||this.result)return out;
  const J=this.jornada;if(!this.gnomes&&J?.povoado?.aberto&&this.time>=(this.gnomeSetupRetryAt||0)){this.gnomeSetupRetryAt=this.time+10;ensure(this,J);}
  if(this.gnomes)this.gnomes.tick(dt);return out;
 });
 return {ensure,relationship,plot};
})();

const MercadoGnomo=(()=>{
 const panel=document.createElement("section");panel.id="gnome-market";panel.className="gnome-market";panel.hidden=true;panel.setAttribute("aria-label","Comércio da vila gnoma");
 panel.innerHTML='<button type="button" id="gnome-market-close" aria-label="Fechar comércio">×</button><h2>Vila gnoma</h2><p id="gnome-relation"></p><p id="gnome-town-info"></p><p id="gnome-your-gold"></p>'+Object.entries(GNOME_GOODS).map(([k,s])=>'<div class="gnome-trade-row">'+iconIn(ALQUIMIA.materiais[k].icone)+'<strong>'+ALQUIMIA.materiais[k].nome+'</strong><span id="gnome-stock-'+k+'"></span><button type="button" data-gnome-buy="'+k+'">Comprar 1 · '+s.price+' ouro</button></div>').join('')+'<p id="gnome-trade-note" class="note"></p>';
 document.body.appendChild(panel);document.addEventListener("keydown",e=>{if(e.key==="Escape")uiWrite(panel,"hidden",true);});byId("gnome-market-close").addEventListener("click",()=>uiWrite(panel,"hidden",true));
 panel.addEventListener("click",e=>{const b=e.target.closest("button[data-gnome-buy]");if(!b)return;const g=village.gnomes;if(!g)return;const err=g.buy(village,b.dataset.gnomeBuy);showToast(err||"Ingrediente comprado.");updateInterface();});
 function refresh(){if(panel.hidden)return;const g=village.gnomes;if(!g){uiWrite(panel,"hidden",true);return;}
  uiWrite(byId("gnome-relation"),"textContent",g.lost?"Vila perdida":g.relation==="aliados"?"Aliados · precisam da sua proteção":"Hostis · comércio fechado");
  uiWrite(byId("gnome-town-info"),"textContent","Centro nível "+g.hall.level+" · "+g.workers.length+" moradores");uiWrite(byId("gnome-your-gold"),"textContent","Seu ouro: "+Math.floor(village.stock.ouro));
  for(const [k,s]of Object.entries(GNOME_GOODS)){const n=g.available(k);uiWrite(byId("gnome-stock-"+k),"textContent",n);uiWrite(panel.querySelector('[data-gnome-buy="'+k+'"]'),"disabled",g.lost||g.relation!=="aliados"||n<1||!village.canPay({ouro:s.price}));}
  uiWrite(byId("gnome-trade-note"),"textContent",g.lost?"Você perdeu esse fornecedor nesta partida.":g.relation!=="aliados"?"A relação depende de aceitar o pedido da senhora e curar o morador.":"Somente ingredientes coletados e entregues estão à venda. Proteja os moradores e o Centro.");
 }
 function open(){abrirPainelUnico("gnomeMarket");uiWrite(panel,"hidden",false);refresh();}
 Ganchos.camada(globalThis,"updateInterface","gnomos:mercado",base=>function(...args){const out=base(...args);refresh();return out;});
 Ganchos.camada(VillageMap.prototype,"selectAt","gnomos:selecao",base=>function(x,y,...args){
  const hit=base.call(this,x,y,...args),g=this.village.gnomes;if(!g||g.lost)return hit;
  const e=hit.worker||hit.building||hit.enemyTarget;if(e?.owner===g)return {enemyTarget:e,gnomeHall:e===g.hall,gnomeEntity:true};
  const [wx,wy]=unproject(...this.worldAt(x,y));if(g.inHall(Math.floor(wx),Math.floor(wy)))return {enemyTarget:g.hall,gnomeHall:true,gnomeEntity:true};return hit;
 });
 Ganchos.camada(globalThis,"useMap","gnomos:comercio",base=>function(x,y,modifier,touch){
  if(!placing&&!Pocoes.armed){const hit=view.selectAt(x,y,false,touch);if(hit.gnomeEntity){
   if(village.gnomes.relation==="hostil"&&["squad","unit"].includes(selection.kind))return base(x,y,modifier,touch);
   if(hit.gnomeHall)open();else showToast("Construção ou morador da vila gnoma. Negocie no Centro deles.");return;
  }}if(!panel.hidden)uiWrite(panel,"hidden",true);return base(x,y,modifier,touch);
 });
 const style=document.createElement("style");style.textContent=`.gnome-market{position:fixed;right:60px;top:65px;z-index:160;width:min(370px,calc(100vw - 120px));max-height:calc(100dvh - 85px);overflow:auto;padding:12px;background:#242c28f5;border:1px solid #667160;border-radius:7px;color:#e0e5d5;font:14px system-ui}.gnome-market[hidden]{display:none}.gnome-market h2{font-size:19px;margin:4px 0 10px}.gnome-market p{font-size:12px}#gnome-market-close{float:right;background:none;border:0;color:inherit;font-size:24px}.gnome-trade-row{display:grid;grid-template-columns:24px 1fr auto;gap:6px;align-items:center;padding:8px 0;border-top:1px solid #465142}.gnome-trade-row .panel-png{width:24px;height:24px}.gnome-trade-row button{grid-column:2/4;background:#354131;color:#e5ebdc;border:1px solid #65745a;border-radius:4px;padding:8px}.gnome-trade-row button:disabled{opacity:.4}`;(document.head||document.body).appendChild(style);
 let saved=null;try{saved=localStorage.getItem("aldeia-gnomos-relacao");}catch(_){}
 if(!village.jornada&&["aliados","hostil"].includes(saved))VilaGnoma.ensure(village,null,saved);
 return {open,refresh};
})();

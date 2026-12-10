"use strict";
// V128: sociedade independente; as chaves econômicas internas representam ingredientes.
// V142: deixou de ser gnoma. É a vila do Comandante: humanos, as mesmas casas do jogador
// pintadas de azul, branco e madeira escura. Os nomes internos (gnomes, "gnomos") ficam
// para não quebrar saves e testes; tudo que o jogador lê fala do Comandante.
const GNOME_GOODS={casca:{account:"madeira",price:2},ervas:{account:"comida",price:2},poOuro:{account:"ouro",price:6},fungo:{account:"pedra",price:4}};
function gnomoBuildingArt(b){const art=b._gnomeArt||(b._gnomeArt={});Object.assign(art,b,{team:"jogador"});return art;}
function gnomoHallArt(g){const art=g._hallArt||(g._hallArt=Object.create(g));art.team="jogador";art.hall=gnomoBuildingArt(g.hall);return art;}
// Paleta da vila do Comandante: telhados laranja/vermelhos viram azul, reboco claro vira
// branco e a madeira escurece para marrom quase preto. Feito por pixel numa imagem
// guardada por prédio (sem ctx.filter, que o Safari ignora).
const PaletaComandante=(()=>{
 const cache=new WeakMap();
 function hsl(r,g,b){r/=255;g/=255;b/=255;const M=Math.max(r,g,b),m=Math.min(r,g,b),l=(M+m)/2;if(M===m)return [0,0,l];const d=M-m,s=l>.5?d/(2-M-m):d/(M+m);let h=M===r?(g-b)/d+(g<b?6:0):M===g?(b-r)/d+2:(r-g)/d+4;return [h*60,s,l];}
 function rgb(h,s,l){const f=n=>{const k=(n+h/30)%12,a=s*Math.min(l,1-l);return Math.round(255*(l-a*Math.max(-1,Math.min(k-3,9-k,1))));};return [f(0),f(8),f(4)];}
 function cor(r,g,b){
  const [h,s,l]=hsl(r,g,b);
  if(s>.4&&(h<=22||h>=340)&&l>.3&&l<.75)return rgb(214,Math.min(.6,s),l*.9);                 // telhas e bandeira: azul
  if(h>=33&&h<=52&&s>=.3&&l>=.3&&l<.72)return rgb(214,Math.min(.55,s*.85),l*.86);              // palha do telhado: azul
  if(h>=18&&h<=62&&l>=.55)return rgb(h,s*.1,Math.min(.94,l*1.1));                              // reboco: branco
  if(h>=15&&h<=62&&s>.15)return rgb(h,s*.75,l*.7);                                             // madeira: marrom escuro
  return [r,g,b];
 }
 function recolorir(c,W,H){
  const im=c.getImageData(0,0,W,H),d=im.data,memo=new Map();
  for(let i=0;i<d.length;i+=4){if(d[i+3]<8)continue;const k=(d[i]<<16)|(d[i+1]<<8)|d[i+2];let o=memo.get(k);if(!o){o=cor(d[i],d[i+1],d[i+2]);memo.set(k,o);}d[i]=o[0];d[i+1]=o[1];d[i+2]=o[2];}
  c.putImageData(im,0,0);
 }
 // dono: objeto guardado no cache; area: [x0,y0,tamanho]; chave: o que muda o desenho.
 function desenhar(ctx,dono,area,chave,pintar){
  if(typeof document==="undefined"||typeof ctx.getTransform!=="function")return pintar(ctx);
  const T=ctx.getTransform(),k=Math.hypot(T.a,T.b);if(!(k>0)||Math.abs(T.b)>1e-6)return pintar(ctx);
  const [x,y,s]=area,PX=70,PT=s>=4?260:170,PB=40;
  const left=(x-(y+s))*TILE_X-PX,right=((x+s)-y)*TILE_X+PX,top=(x+y)*TILE_Y-PT,bottom=(x+y+2*s)*TILE_Y+PB;
  const Bx=Math.floor(left*k)-1,By=Math.floor(top*k)-1,W=Math.max(1,Math.ceil(right*k)-Bx+2),H=Math.max(1,Math.ceil(bottom*k)-By+2);
  const fullKey=chave+"|"+k.toFixed(3)+"|"+x+","+y;
  let e=cache.get(dono);
  if(!e||e.key!==fullKey){
   e=e||{};const c=e.canvas||(e.canvas=document.createElement("canvas"));if(c.width!==W||c.height!==H){c.width=W;c.height=H;}
   const g=c.getContext("2d",{willReadFrequently:true});g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,W,H);g.setTransform(k,0,0,k,-Bx,-By);
   e.shape=pintar(g);try{recolorir(g,W,H);}catch(_){}e.key=fullKey;e.Bx=Bx;e.By=By;cache.set(dono,e);
  }
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(e.canvas,e.Bx+Math.round(T.e),e.By+Math.round(T.f));ctx.restore();
  return e.shape;
 }
 function chave(b,owner){const dark=typeof daylightState==="function"&&owner?.world?Math.round(daylightState(owner.world.time).darkness*6):0;return [b.kind,b.done?1:0,b.done?0:Math.round((b.progress||0)*20),owner?.hall?.level||1,b.level||0,b.stage||0,dark].join(",");}
 return Object.freeze({desenhar,chave,cor});
})();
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
 spawn(p){const w=super.spawn(p);w.gnomo=true;w.team=this.team||"gnomos";w.owner=this;return w;}
 train(order){if(this.lost)return false;const before={...this.stock},ok=super.train(order);if(ok)this.recordSpending(before);return ok;}
 trainSquad(){return "A vila do Comandante não treina tropas.";}
 trainFishingBoat(){return "O Comandante coleta seus ingredientes em terra.";}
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
  if(this.lost||this.hall.dead||!this.workers.some(w=>!w.dead))return "A vila do Comandante foi perdida. Não há mais comércio.";
  if(this.relation!=="aliados")return "O Comandante é hostil e não negocia com você.";
  if(this.available(material)<count)return "Os moradores do Comandante ainda não coletaram e entregaram essa quantidade.";
  const cost={ouro:spec.price*count};if(!buyer.canPay(cost))return "Ouro insuficiente.";
  buyer.pay(cost);this.stock[spec.account]-=count;this.saleStock[spec.account]-=count;this.sold[spec.account]+=count;this.coins+=cost.ouro;
  buyer.alchemyStock()[material]+=count;return null;
 }
 lose(){
  if(this.lost)return;this.lost=true;this.relation="perdidos";this.hall.dead=true;this.hall.hp=0;this.hall.queue=0;this.hall.workerOrders=[];this.job=null;
  for(const w of this.workers){this.clear(w);w.dead=true;w.hp=0;}this.workers=[];
  for(const b of this.buildings){b.dead=true;b.hp=0;this.world.occupy(b,false);}this.buildings=[];this.world.occupy(this.hall,false);
  (this.dono || this.world).onMessage("A vila do Comandante foi perdida."); // V186: no PvP, só o dono deste Comandante vê
 }
 tick(dt){
  if(this.lost)return;
  if(this.hall.dead||(!this.workers.some(w=>!w.dead))){this.lose();return;}
  this.units=this.world.units;this.squads=this.world.squads;this.time=this.world.time-dt;this.update(dt);this.hall.maxHp=this.level.hp;
  if(this.world.time>=this.sourceAfter){this.sourceAfter=this.world.time+10;this.refreshSources();}
  // V181 (PvP): vila simples — só os aldeões que nasceram com ela, coletando; não cresce, não constrói, sem IA
  if(this.simples){
   // V187: aldeão que morre renasce no Centro dele, 1 a cada 3 minutos, até voltar aos 6
   const vivos=this.workers.filter(w=>!w.dead).length;
   if(vivos<6){if(this.renasceEm==null)this.renasceEm=this.world.time+180;else if(this.world.time>=this.renasceEm){const lugar=this.around(this.hall.x,this.hall.y,HALL_SIZE)[0];if(lugar)this.spawn([lugar[0]+.5,lugar[1]+.5]);this.renasceEm=vivos+1<6?this.world.time+180:null;}}
   else this.renasceEm=null;
   if(this.world.time>=this.thinkAfter){this.thinkAfter=this.world.time+3;
    const papeis=["madeira","comida","ouro","pedra","madeira","ouro"];
    this.workers.forEach((w,i)=>{if(w.dead||w.task)return;const n=this.nearestResource(papeis[i%papeis.length],this.hall.x+2,this.hall.y+2,45)||this.nearestResource(papeis[(i+1)%papeis.length],this.hall.x+2,this.hall.y+2,45);if(n)this.gather(w,n);});}
   return;
  }
  if(this.world.time>=this.postsAfter){this.postsAfter=this.world.time+8;this.strategy.planCamps();}
  if(!this.job&&this.world.time>=this.thinkAfter){this.job=this.commander.decisionSteps();this.thinkAfter=this.world.time+2;}
  const passoOnline=typeof Lockstep!=="undefined"&&Lockstep.dentro;
  const end=passoOnline?Infinity:performance.now()+.5;let steps=0;
  while(this.job&&steps++<6&&(passoOnline||performance.now()<end))if(this.job.next().done)this.job=null;
 }
}
const VilaGnoma=(()=>{
 function relationship(J){return J?.aceitouPedido===true&&J?.curou===true?"aliados":"hostil";}
 function plot(world,origin,base=world.hall){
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
   const exits=world.around(x,y,size),start=world.around(base.x,base.y,HALL_SIZE)[0];
   if(start&&exits.length&&world.path(start[0],start[1],exits))return [x,y];
   for(const n of removed)world.nodes.set(indexOfTile(n.x,n.y),n);
  }
  return null;
 }
 function ensure(world,J=world.jornada,relation=relationship(J)){
  if(world.gnomes)return world.gnomes;
  const p=plot(world,J?.povoado?.centro);if(!p){world.gnomeSetupError="Sem terreno conectado para a vila do Comandante.";return null;}
  world.gnomes=new GnomeVillage(world,...p,relation);return world.gnomes;
 }
 Ganchos.camada(Village.prototype,"update","gnomos:vila",base=>function(dt){
  const out=base.call(this,dt);if(this.world||this.result)return out;
  const J=this.jornada;if(!this.gnomes&&J?.povoado?.aberto&&this.time>=(this.gnomeSetupRetryAt||0)){this.gnomeSetupRetryAt=this.time+10;ensure(this,J);}
  if(this.gnomes)this.gnomes.tick(dt);if(this.gnomes2)this.gnomes2.tick(dt);return out;
 });
 // V181 (PvP): a vila do Comandante de cada jogador — simples, perto dele, com casinhas e 6 aldeões
 function simples(world,base,origem,time){
  const p=plot(world,origem,base);if(!p)return null;
  const g=new GnomeVillage(world,...p,"aliados");g.simples=true;g.team=time;g.hall.team=time;
  for(const w of g.workers)w.team=time;
  const livres=g.around(p[0],p[1],HALL_SIZE);
  for(let i=0;g.workers.length<6&&i<livres.length;i+=2)g.spawn([livres[i][0]+.5,livres[i][1]+.5]);
  let casas=0;
  for(let r=6;r<14&&casas<4;r+=2)for(let k=0;k<12&&casas<4;k++){
   const a=k*Math.PI/6+r,x=Math.round(p[0]+1+Math.cos(a)*r),y=Math.round(p[1]+1+Math.sin(a)*r);
   if(world.placementProblem(x,y,2)||world.water?.wet?.[indexOfTile(x,y)])continue;
   const b={id:g.nextBuildingId++,kind:"casa",x,y,size:2,paidCost:{},hp:HOUSE.hp,maxHp:HOUSE.hp,progress:1,done:true,started:true,queue:[],training:0,team:time,owner:g,isBuilding:true}; // V193: sem isBuilding, atacar a casinha travava o passo
   g.buildings.push(b);world.occupy(b);casas++;
  }
  return g;
 }
 return {ensure,relationship,plot,simples};
})();

const MercadoGnomo=(()=>{
 // V143: o comércio usa as mesmas peças dos painéis do jogador (retrato, estatísticas,
 // botões de ação com ícones e divisórias), na mesma lateral.
 const panel=document.createElement("aside");panel.id="gnome-market";panel.className="sidebar gnome-market";panel.hidden=true;panel.setAttribute("aria-label","Comércio com o Comandante");
 const lotes = [10, 20, 50, 100];
 const pedidos = Object.fromEntries(Object.keys(GNOME_GOODS).map(k => [k, 0]));
 const linha = ([k, item]) => {
  const material = ALQUIMIA.materiais[k];
  return '<section class="gnome-item"><h4>'+iconIn(material.icone)+material.nome+'</h4>'+
   '<div class="gnome-meta"><span>Em estoque <b id="gnome-stock-'+k+'">0</b></span><span>'+iconIn("ouro")+item.price+' por unidade</span></div>'+
   '<div class="gnome-lotes" role="group" aria-label="Quantidade de '+material.nome+'">'+
   lotes.map(n=>'<button type="button" data-gnome-material="'+k+'" data-gnome-add="'+n+'" aria-label="Adicionar '+n+'">+'+n+'</button>').join("")+'</div>'+
   '<div class="gnome-meta" aria-live="polite"><span>Quantidade <b id="gnome-qty-'+k+'">0</b></span><span>'+iconIn("ouro")+'<b id="gnome-total-'+k+'">0</b> de ouro</span></div>'+
   '<div class="gnome-controls"><button type="button" class="action" data-gnome-buy="'+k+'">'+iconIn("sack")+'<span>Comprar</span></button>'+
   '<button type="button" class="action" data-gnome-clear="'+k+'">'+iconIn("close")+'<span>Limpar</span></button></div><p id="gnome-warning-'+k+'" class="gnome-warning" role="status" hidden></p></section>';
 };
 panel.innerHTML='<div class="side-content">'+subject("Vila do Comandante",'<span id="gnome-relation"></span>',"hall","#5b8fd0",false).replace('</div></div>','</div><button class="icon-button subject-clear" type="button" id="gnome-market-close" title="Fechar" aria-label="Fechar comércio">'+icon("close")+'</button></div>')+
  '<dl class="stats"><div><dt>'+iconIn("people")+'População</dt><dd id="gnome-town-pop"></dd></div><div><dt>'+iconIn("hall")+'Centro</dt><dd id="gnome-town-level"></dd></div><div><dt>'+iconIn("ouro")+'Seu ouro</dt><dd id="gnome-your-gold"></dd></div></dl>'+
  '<section class="panel-group"><h3>'+iconIn("sack")+' Ingredientes</h3>'+Object.entries(GNOME_GOODS).map(linha).join("")+'</section>'+
  '<p id="gnome-trade-note" class="note"></p></div>';
 document.body.appendChild(panel);document.addEventListener("keydown",e=>{if(e.key==="Escape")uiWrite(panel,"hidden",true);});byId("gnome-market-close").addEventListener("click",()=>uiWrite(panel,"hidden",true));
 panel.addEventListener("click",e=>{
  const b=e.target.closest("button"), g=village.gnomes;
  if(!b || !g)return;
  const {gnomeMaterial,gnomeAdd,gnomeBuy,gnomeClear}=b.dataset;
  if(gnomeAdd) pedidos[gnomeMaterial]+=Number(gnomeAdd);
  else if(gnomeClear) pedidos[gnomeClear]=0;
  else if(gnomeBuy && pedidos[gnomeBuy]>0){
   const count=pedidos[gnomeBuy];
   const err=village.comprarIngrediente?village.comprarIngrediente(gnomeBuy,count):g.buy(village,gnomeBuy,count);
   if(!err)pedidos[gnomeBuy]=0;
   showToast(err||(Lockstep.ativo?"Pedido enviado.":"Comprou "+count+" × "+ALQUIMIA.materiais[gnomeBuy].nome+"."));
  }
  updateInterface();
 });
 function refresh(){if(panel.hidden)return;const g=village.gnomes;if(!g){uiWrite(panel,"hidden",true);return;}
  uiWrite(byId("gnome-relation"),"textContent",g.lost?"Vila perdida":g.relation==="aliados"?"Comércio aliado":"Comércio fechado");
  uiWrite(byId("gnome-town-pop"),"textContent",g.workers.length+" moradores");uiWrite(byId("gnome-town-level"),"textContent","Nível "+g.hall.level);uiWrite(byId("gnome-your-gold"),"textContent",Math.floor(village.stock.ouro));
  for(const [k,item] of Object.entries(GNOME_GOODS)){
   const stock=g.available(k), count=pedidos[k], cost=count*item.price;
   uiWrite(byId("gnome-stock-"+k),"textContent",stock);
   uiWrite(byId("gnome-qty-"+k),"textContent",count);
   uiWrite(byId("gnome-total-"+k),"textContent",cost);
   const buy=panel.querySelector('[data-gnome-buy="'+k+'"]');
   const locked=g.lost||g.relation!=="aliados";
   const warning=count>stock?"Estoque insuficiente.":!village.canPay({ouro:cost})?"Ouro insuficiente.":"";
   const note=byId("gnome-warning-"+k);
   uiWrite(note,"textContent",warning);
   uiWrite(note,"hidden",locked||!warning);
   uiWrite(buy,"disabled",locked||!count||Boolean(warning));
   for(const button of panel.querySelectorAll('[data-gnome-material="'+k+'"]'))uiWrite(button,"disabled",locked||count+Number(button.dataset.gnomeAdd)>1000000);
   uiWrite(panel.querySelector('[data-gnome-clear="'+k+'"]'),"disabled",!count);
  }
  uiWrite(byId("gnome-trade-note"),"textContent",g.lost?"Você perdeu esse fornecedor nesta partida.":g.relation!=="aliados"?"A relação depende de aceitar o pedido da senhora e curar o mensageiro do Comandante.":"Só está à venda o que os coletores do Comandante já trouxeram. Proteja a vila e o Centro dele.");
 }
 function open(){abrirPainelUnico("gnomeMarket");if(typeof setSelection==="function")setSelection({kind:"none"},false);uiWrite(panel,"hidden",false);refresh();}
 Ganchos.camada(globalThis,"updateInterface","gnomos:mercado",base=>function(...args){const out=base(...args);refresh();return out;});
 Ganchos.camada(VillageMap.prototype,"selectAt","gnomos:selecao",base=>function(x,y,...args){
  const hit=base.call(this,x,y,...args),g=this.village.gnomes;if(!g||g.lost)return hit;
  const e=hit.worker||hit.building||hit.enemyTarget;if(e?.owner===g)return {enemyTarget:e,gnomeHall:e===g.hall,gnomeEntity:true};
  const [wx,wy]=unproject(...this.worldAt(x,y));if(g.inHall(Math.floor(wx),Math.floor(wy)))return {enemyTarget:g.hall,gnomeHall:true,gnomeEntity:true};return hit;
 });
 Ganchos.camada(globalThis,"useMap","gnomos:comercio",base=>function(x,y,modifier,touch){
  if(!placing&&!Pocoes.armed){const hit=view.selectAt(x,y,false,touch);if(hit.gnomeEntity){
   if(village.gnomes.relation==="hostil"&&["squad","unit"].includes(selection.kind))return base(x,y,modifier,touch);
   if(hit.gnomeHall)open();else showToast("Vila do Comandante. Negocie no Centro dele.");return;
  }}if(!panel.hidden)uiWrite(panel,"hidden",true);return base(x,y,modifier,touch);
 });

 let saved=null;try{saved=localStorage.getItem("aldeia-gnomos-relacao");}catch(_){}
 // V193: na partida online o mundo nasce só da semente da sala. A relação guardada do jogo solo
 // (aliados/hostil) criava a vila do Comandante antes da partida e cada celular nascia diferente.
 const online=typeof Lockstep!=="undefined"&&Lockstep.ativo;
 if(!online&&!village.jornada&&["aliados","hostil"].includes(saved))VilaGnoma.ensure(village,null,saved);
 return {open,refresh};
})();

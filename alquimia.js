"use strict";
// Coleta física: o coletor do Comandante anda até a fonte, recolhe a carga e volta ao posto.
(() => {
 const P=Village.prototype;
 Object.assign(P,{alchemyStock:function(){return this.ingredients||(this.ingredients={casca:0,ervas:0,poOuro:0,fungo:0});}});
 Object.assign(P,{alchemyPostAlive:function(b){return Boolean(b&&ALQUIMIA.postos[b.kind]&&b.done&&!b.dead&&this.buildings.includes(b));}});
 Object.assign(P,{alchemyWorkers:function(b){return this.workers.filter(w=>!w.dead&&w.alchemyJob?.post===b);}});
 Object.assign(P,{potionCraftProblem:function(kind){
  const recipe=ALQUIMIA.receitas[kind];if(!recipe)return "Poção desconhecida.";
  if(!this.hasSanctuary())return "Construa o Santuário Arcano para preparar poções.";
  const stock=this.alchemyStock(),missing=Object.entries(recipe).filter(([k,n])=>stock[k]+1e-6<n);
  return missing.length?"Faltam ingredientes: "+missing.map(([k,n])=>(n-Math.floor(stock[k]))+" "+ALQUIMIA.materiais[k].nome).join(" · ")+".":null;
 }});
 Ganchos.camada(P,"buildRequirement","alquimia:desbloqueio",base=>function(kind){
  if(ALQUIMIA.postos[kind]&&!this.isGnomeFaction)return "Compre ingredientes no Centro da vila do Comandante.";
  return base.call(this,kind);
 });
 const remaining=(n,k)=>n.alchemyRemaining?.[k]??ALQUIMIA.materiais[k].reserva;
 function seek(v,w){
  const j=w.alchemyJob;if(!j)return false;
  const b=j.post,k=j.material,m=ALQUIMIA.materiais[k];
  const occupied=new Set(v.workers.filter(a=>a!==w&&!a.dead).flatMap(a=>a.alchemyJob?.slot?[a.alchemyJob.slot.join(",")]:a.workSlot&&a.task==="coletar"?[a.workSlot.join(",")]:!a.route.length?[[Math.floor(a.x),Math.floor(a.y)].join(",")]:[]));
  const nodes=[...v.nodes.values()].filter(n=>n.type===m.fonte&&n.amount>0&&remaining(n,k)>.0001&&distanceSq(n.x,n.y,b.x+1,b.y+1)<=ALQUIMIA.raio**2).sort((a,c)=>distanceSq(w.x,w.y,a.x,a.y)-distanceSq(w.x,w.y,c.x,c.y));
  if(j.preferred){const i=nodes.indexOf(j.preferred);if(i>=0)nodes.unshift(nodes.splice(i,1)[0]);j.preferred=null;}
  for(const n of nodes){const slots=v.around(n.x,n.y).filter(p=>!occupied.has(p.join(",")));if(!slots.length)continue;
   slots.sort((a,c)=>distanceSq(w.x,w.y,...a)-distanceSq(w.x,w.y,...c));
   if(v.walk(w,[slots[0]],"alquimia-fonte")){j.node=n;j.slot=slots[0];w.task="alquimia";return true;}
  }
  j.node=null;j.slot=null;j.retry=v.time+3;w.state="alquimia_esperando";w.task="alquimia";return false;
 }
 function deliver(v,w){
  const j=w.alchemyJob;if(!j||!v.alchemyPostAlive(j.post))return false;
  j.slot=null;
  if(v.walk(w,v.around(j.post.x,j.post.y,2),"alquimia-entrega")){w.task="alquimia";return true;}
  w.state="alquimia_esperando";j.retry=v.time+3;return false;
 }
 Object.assign(P,{assignAlchemy:function(w,b,node=null){
  if(!this.isGnomeFaction)return "A coleta de ingredientes pertence à vila do Comandante.";
  if(!alquimiaLiberada(this))return "Conheça o Comandante na Jornada.";
  if(!w||w.dead||!this.workers.includes(w)||!w.gnomo)return "Somente os coletores do Comandante coletam ingredientes.";
  if(!this.alchemyPostAlive(b))return "Conclua um posto de ingredientes primeiro.";
  if(this.alchemyWorkers(b).filter(a=>a!==w).length>=ALQUIMIA.slots)return "Este posto já tem três coletores.";
  if(w.cargo>0)return "Entregue a carga de recursos antes de trocar de trabalho.";
  if(w.refugeDanger)return "O coletor precisa se abrigar do perigo.";
  if(w.refuge){w.refuge=false;w.refugeSlot=null;}
  this.clear(w);w.profession=null;w.alchemyJob={post:b,material:ALQUIMIA.postos[b.kind].material,preferred:node};w.task="alquimia";
  if(w.alchemyBag?.amount>0)deliver(this,w);else seek(this,w);
  return null;
 }});
 Ganchos.camada(P,"gather","alquimia:fonte-gnoma",base=>function(w,node){
  if(this.isGnomeFaction||!w.gnomo||!["madeira","ouro","pedra"].includes(node?.type))return base.call(this,w,node);
  if(!alquimiaLiberada(this)){this.gatherNote="Conheça o Comandante na Jornada.";return false;}
  const posts=this.buildings.filter(b=>this.alchemyPostAlive(b)&&ALQUIMIA.materiais[ALQUIMIA.postos[b.kind].material].fonte===node.type&&distanceSq(b.x+1,b.y+1,node.x,node.y)<=ALQUIMIA.raio**2&&this.alchemyWorkers(b).filter(a=>a!==w).length<ALQUIMIA.slots);
  posts.sort((a,b)=>(a===w.alchemyJob?.post?-1:b===w.alchemyJob?.post?1:distanceSq(a.x,a.y,node.x,node.y)-distanceSq(b.x,b.y,node.x,node.y)));
  if(!posts.length){this.gatherNote="Construa um posto de ingredientes com vaga perto desta fonte.";this.onMessage?.(this.gatherNote);return false;}
  const err=this.assignAlchemy(w,posts[0],node);if(err)this.gatherNote=err;return !err;
 });
 Ganchos.camada(P,"clear","alquimia:cancelar",base=>function(w){w.alchemyJob=null;return base.call(this,w);});
 Ganchos.camada(P,"walk","alquimia:ordem",base=>function(w,targets,arrival){
  const result=base.call(this,w,targets,arrival);
  if(result&&w.alchemyJob&&!String(arrival).startsWith("alquimia-"))w.alchemyJob=null;
  return result;
 });
 Ganchos.camada(P,"arriveCustom","alquimia:chegadas",base=>function(w,action){
  if(!String(action).startsWith("alquimia-"))return base.call(this,w,action);
  const j=w.alchemyJob;if(!j||!this.alchemyPostAlive(j.post)){this.clear(w);return true;}
  if(action==="alquimia-fonte"){
   if(j.node&&Math.hypot(w.x-j.node.x,w.y-j.node.y)<=2.2)w.state="alquimia_coletando";else seek(this,w);
  }else if(action==="alquimia-entrega"){
   if(this.around(j.post.x,j.post.y,2).some(([x,y])=>Math.hypot(w.x-x-.5,w.y-y-.5)<1.1)){
    const bag=w.alchemyBag;if(bag?.amount>0){this.alchemyStock()[bag.material]+=bag.amount;this.effect(w.x,w.y,"+"+format(bag.amount)+" "+ALQUIMIA.materiais[bag.material].nome,ALQUIMIA.materiais[bag.material].cor,40);this.sound?.("deposit",w.x,w.y);w.alchemyBag=null;}
    if(j.stop){this.clear(w);return true;}seek(this,w);
   }else deliver(this,w);
  }
  return true;
 });
 Ganchos.camada(P,"updateWorker","alquimia:coleta",base=>function(w,dt){
  const out=base.call(this,w,dt),j=w.alchemyJob;
  if(!j||w.dead||w.refuge)return out;
  if(!this.alchemyPostAlive(j.post)){this.clear(w);return out;}
  if(w._navigationPending||w.route.length)return out;
  if(w.state==="alquimia_coletando"){
   const n=j.node,k=j.material;
   if(!n||n.amount<=0||this.nodes.get(indexOfTile(n.x,n.y))!==n||remaining(n,k)<=.0001){if(w.alchemyBag?.amount>0)deliver(this,w);else seek(this,w);return out;}
   const bag=w.alchemyBag||(w.alchemyBag={material:k,amount:0});
   if(bag.material!==k){deliver(this,w);return out;}
   const amount=Math.min(ALQUIMIA.ritmo*dt,ALQUIMIA.carga-bag.amount,remaining(n,k));
   (n.alchemyRemaining||(n.alchemyRemaining={}))[k]=remaining(n,k)-amount;bag.amount+=amount;
   if(bag.amount>=ALQUIMIA.carga-1e-6||remaining(n,k)<=.0001)deliver(this,w);
  }else if(w.state==="alquimia_esperando"&&this.time>=(j.retry||0)){if(w.alchemyBag?.amount>0)deliver(this,w);else seek(this,w);}
  return out;
 });
 Object.assign(P,{removeAlchemyWorker:function(b){
  const w=this.alchemyWorkers(b).at(-1);if(!w)return;
  if(w.alchemyBag?.amount>0){w.alchemyJob.stop=true;deliver(this,w);}else this.clear(w);
 }});
 // Artes existentes preservadas; emblema do ingrediente identifica cada novo posto.
 for(const [kind,s] of Object.entries(ALQUIMIA.postos))Ganchos.tipo(globalThis,"drawStructure","alquimia:posto-"+kind,kind,(ctx,b,ghost)=>{
  const shape=PostosV111.draw(ctx,Object.assign({},b,{kind:s.arte}),ghost);
  const [x,y]=project(b.x+1,b.y+1,35);ctx.save();ctx.fillStyle="#202824";ctx.fillRect(x-13,y-10,26,14);ctx.fillStyle=ALQUIMIA.materiais[s.material].cor;ctx.font="bold 10px monospace";ctx.textAlign="center";ctx.fillText({casca:"C",ervas:"E",poOuro:"Au",fungo:"F"}[s.material],x,y+1);ctx.restore();return shape;
 });
})();

const AlquimiaUI=(()=>{
 const stockMarkup=()=>'<div class="alchemy-wallet" role="group" aria-label="Ingredientes">'+Object.entries(ALQUIMIA.materiais).map(([k,m])=>'<span title="'+m.nome+'">'+iconIn(m.icone)+'<small>'+m.nome+'</small><strong id="ingredient-'+k+'">'+format(Math.floor(village.alchemyStock()[k]))+'</strong></span>').join("")+'</div>';
 const recipeMarkup=k=>Object.entries(ALQUIMIA.receitas[k]).map(([m,n])=>'<span class="ingredient-price">'+iconIn(ALQUIMIA.materiais[m].icone)+n+' '+ALQUIMIA.materiais[m].nome+'</span>').join(" · ");
 Ganchos.camada(globalThis,"buildingMarkup","alquimia:painel",markup=>function(b){
  if(b.kind==="santuario"&&b.done)return subject("Santuário Arcano","","sanctuary")+stockMarkup()+'<details class="arcano-grupo" open><summary>'+iconIn("ingErvas")+' Poções</summary>'+pocoesPreparaveis().map(([k,t])=>'<section class="panel-group"><div class="alchemy-potion"><img src="'+pocaoURL(k)+'" width="48" height="48" alt=""><strong>'+t.nome+'</strong><span id="pc-n-'+k+'"></span></div><p class="alchemy-recipe">'+recipeMarkup(k)+'</p>'+action("pot-buy-"+k,"Preparar 1","sanctuary")+'</section>').join("")+'</details>'+action("demolish","Demolir santuário","trash","action-sub");
  const spec=ALQUIMIA.postos[b.kind];if(!spec||!b.done)return markup(b);
  return subject(spec.nome,"",spec.icone)+stockMarkup()+'<section class="panel-group"><h3>Coletores <span id="alchemy-assigned"></span></h3>'+action("alchemy-add","Designar coletor","person")+action("alchemy-remove","Retirar coletor","stop")+'<p id="alchemy-note" class="note"></p></section>'+action("demolish","Demolir posto","trash","action-sub");
 });
 Ganchos.camada(globalThis,"updateBuildingPanel","alquimia:atualizar-painel",update=>function(b){
  const spec=ALQUIMIA.postos[b.kind];if(!(b.done&&(spec||b.kind==="santuario")))return update(b);
  for(const k of Object.keys(ALQUIMIA.materiais))uiWrite(byId("ingredient-"+k),"textContent",format(Math.floor(village.alchemyStock()[k]+.0001)));
  if(b.kind==="santuario")for(const [k,t] of pocoesPreparaveis()){
   const err=village.potionCraftProblem(k),button=byId("action-pot-buy-"+k);uiWrite(byId("pc-n-"+k),"textContent","×"+village.potionStock()[k]);uiAttr(button,"aria-disabled",String(Boolean(err)));uiWrite(button,"title",err||"Preparar uma poção de "+t.nome);
  }else{
   const ws=village.alchemyWorkers(b);uiWrite(byId("alchemy-assigned"),"textContent",ws.length+"/"+ALQUIMIA.slots);
   uiWrite(byId("action-alchemy-add"),"disabled",!available(b)||ws.length>=ALQUIMIA.slots||!alquimiaLiberada(village));uiWrite(byId("action-alchemy-remove"),"disabled",!ws.length);
   uiWrite(byId("alchemy-note"),"textContent",!alquimiaLiberada(village)?"Conheça o Comandante na Jornada.":ws.some(w=>w.state==="alquimia_esperando")?"Aguardando fonte ou caminho livre.":!village.workers.some(w=>w.gnomo&&!w.dead)?"Recrute coletores no Centro da Vila.":"");
  }
 });
 function available(b){return village.workers.find(w=>w.gnomo&&!w.dead&&w.state==="ocioso"&&!w.task&&!w.transport&&!(w.cargo>0)&&!w.refugeDanger&&!w.alchemyJob);}
 panelActions["alchemy-add"]=()=>{const b=selection.building,w=available(b);const err=w?village.assignAlchemy(w,b):"Nenhum coletor ocioso disponível.";if(err)showToast(err);updateInterface();};
 panelActions["alchemy-remove"]=()=>{village.removeAlchemyWorker(selection.building);updateInterface();};
 for(const [k] of pocoesPreparaveis())panelActions["pot-buy-"+k]=()=>{const err=village.buyPotion(k);showToast(err||"+1 "+POCOES.tipos[k].nome);Pocoes.render?.();updateInterface();};
 // Seleção de coletores + toque num posto também emite a ordem diretamente.
 Ganchos.camada(globalThis,"useMap","alquimia:designar",base=>function(x,y,modifier,touch){
  if(!Pocoes.armed&&!placing&&selection.kind==="workers"){
   const hit=view.selectAt(x,y,false,touch),b=hit.building;
   if(village.alchemyPostAlive(b)){
    let count=0,error="Selecione um coletor.";for(const w of selection.workers){const e=village.assignAlchemy(w,b);if(!e)count++;else error=e;}
    showToast(count?count+" coletor(es) designado(s).":error);setSelection({kind:"none"},false);updateInterface();return;
   }
  }
  return base(x,y,modifier,touch);
 });
 Ganchos.camada(globalThis,"selectedUIInputs","alquimia:dependencias-ui",inputs=>function(layout){const a=inputs(layout);if(selection.kind==="building"||selection.kind==="workers"||selection.kind==="hall"){
  a.push(alquimiaLiberada(village));for(const n of Object.values(village.alchemyStock()))a.push(n);
  for(const n of Object.values(village.potionStock()))a.push(n);
  for(const w of village.workers)a.push(w.gnomo,w.state,w.alchemyJob?.post);
 }return a;});
 function badge(id,value,label){
  const btn=byId(id);if(!btn)return;let el=byId(id+"-notice");if(!el){el=document.createElement("span");el.id=id+"-notice";el.className="shortcut-notice";el.setAttribute("aria-hidden","true");btn.appendChild(el);}
  uiWrite(el,"hidden",!value);uiWrite(el,"textContent",value?String(value):"");uiWrite(btn,"title",label+(value?" · "+value:""));uiAttr(btn,"aria-label",label);
 }
 function refresh(){
  const idle=village.workers.filter(w=>!w.dead&&w.state==="ocioso"&&!w.task).length;
  badge("workers-toggle",idle,"Trabalhadores: "+idle+" ociosos");
  const journey=village.jornada,pending=Boolean(journey?.objetivo&&!journey.fim&&!journey.capituloConcluido);
  badge("idle",pending?"?":null,pending?"Objetivo da Jornada: "+journey.objetivo:"Selecionar ocioso");
  const can=pocoesPreparaveis().map(([k])=>k).some(k=>!village.potionStock()[k]&&!village.potionCraftProblem(k));
  badge("potion-shop",can?"?":null,can?"Poções: ingredientes disponíveis para preparar":"Poções");
  if(selection.kind==="building"&&selection.building.done&&(ALQUIMIA.postos[selection.building.kind]||selection.building.kind==="santuario"))updateBuildingPanel(selection.building);
 }
 Ganchos.camada(globalThis,"updateInterface","alquimia:avisos",ui=>function(...args){const out=ui(...args);refresh();return out;});
 byId("idle")?.addEventListener("click",()=>{const j=village.jornada;if(j?.objetivo&&!j.fim)showToast(j.objetivo);});
 const css=document.createElement("style");css.textContent=`
 .tela-limpa .shortcuts button,.tela-limpa .clean-shortcuts-left button{position:relative;overflow:visible}
 .tela-limpa .shortcuts .map-button>span.shortcut-notice{position:absolute;right:-3px;top:-4px;min-width:17px;height:17px;padding:0 3px;box-sizing:border-box;border:1px solid #d3c89c;border-radius:10px;background:#754335;color:#fff6dc;display:grid;place-items:center;font:bold 11px system-ui;pointer-events:none;z-index:2}
 .tela-limpa .shortcuts .map-button>span.shortcut-notice[hidden]{display:none}.alchemy-wallet{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin:8px 0}.alchemy-wallet>span{display:flex;align-items:center;gap:5px;padding:5px;background:#252e28;border:1px solid #465345;border-radius:4px}.alchemy-wallet small{font-size:11px;flex:1}.alchemy-wallet .panel-png,.ingredient-price .panel-png{width:18px;height:18px}.alchemy-potion{display:flex;align-items:center;gap:9px}.alchemy-potion img{image-rendering:pixelated}.alchemy-recipe{font-size:12px;color:#cbd2bf}.ingredient-price{display:inline-flex;align-items:center;gap:4px}
 `;(document.head||document.body).appendChild(css);
 refresh();return {refresh,badge,stockMarkup,recipeMarkup};
})();

"use strict";

function groupTroopMarkup(group){
  return subject("Tropas selecionadas","Grupo de unidades","sword","#b9d4ff")+
    '<dl class="stats">'+stat("Unidades","group-count")+'</dl><p id="group-types" class="note"></p><p id="group-state" class="note"></p>'+
    '<section class="panel-group"><h3>Ordens</h3>'+action("stop","Parar grupo","stop","action-primary")+'<p class="note">Toque no chão para marchar ou em um inimigo para atacar com todas as unidades marcadas.</p></section>';
}
function updateGroupTroopPanel(group){
  uiWrite(byId("group-count"),"textContent",group.members.length);
  const types=new Map();for(const u of group.members)types.set(UNIT_TYPES[u.type].name,(types.get(UNIT_TYPES[u.type].name)||0)+1);
  uiWrite(byId("group-types"),"textContent",[...types].map(([name,n])=>n+" "+name).join(" · "));
  uiWrite(byId("group-state"),"textContent",troopMovementSummary(group.members));
}
function fishingBoatMarkup(boat){
  return subject("Barco pesqueiro","Pesca com rede","boat","#a5d7da")+'<dl class="stats">'+stat("Carga de peixe","boat-cargo")+stat("Estado","boat-state")+'</dl>'+
    '<progress id="net-progress" max="8" aria-label="Lançamento e recolhimento da rede"></progress><p class="note">Toque em um cardume para pescar ou na água para navegar. Ao encher, o barco retorna ao cais e entrega a comida.</p>'+
    '<section class="panel-group"><h3>Ordens</h3>'+action("boat-auto","Pescar automaticamente","fish","action-primary")+action("boat-return","Voltar ao cais","flag","action-sub")+action("boat-stop","Parar barco","stop","action-sub")+'</section>';
}
function updateFishingBoatPanel(boat){
  const labels={indo_pescar:"Indo ao cardume",pescando:"Lançando e recolhendo a rede",voltando:"Voltando para entregar",armazem_cheio:"Aguardando espaço no armazém",aguardando_cardume:"Sem cardume disponível",parado:"Parado",indo:"Navegando"};
  uiWrite(byId("boat-cargo"),"textContent",boat.cargo+"/"+FISHING_BOAT.capacity);
  uiWrite(byId("boat-state"),"textContent",labels[boat.state]||boat.state);
  const progress=byId("net-progress");uiWrite(progress,"hidden",boat.state!=="pescando");uiWrite(progress,"value",boat.castTime);
}
function fishSchoolMarkup(fish){
  return subject("Cardume largo","Peixes para barcos pesqueiros","fish","#addeda")+'<dl class="stats">'+stat("Peixes restantes","fish-remaining")+stat("Barcos pescando","fish-boats")+'</dl><p class="note">Selecione um barco e toque nesta área para lançar as redes.</p>';
}
function updateFishSchoolPanel(fish){
  uiWrite(byId("fish-remaining"),"textContent",Math.ceil(fish.amount));
  uiWrite(byId("fish-boats"),"textContent",village.boats.filter(b=>b.school===fish&&b.auto).length);
}
function setMarkMode(mode){
  view.markMode=mode;canvas.classList.toggle("marking",Boolean(mode));
  uiWrite(byId("mark-label"),"textContent",mode==="workers"?"Marcar NPCs":mode==="troops"?"Marcar tropas":"Marcar");
  byId("mark-toggle").classList.toggle("active",Boolean(mode));
  byId("mark-panel").hidden=true;byId("mark-toggle").setAttribute("aria-expanded","false");
}
function finishRectangleSelection(rect,mode,add=false){
  let list=entitiesInSelectionRectangle(village,rect,mode,e=>{
    const [x,y]=project(e.x,e.y,mode==="workers"?16:14);
    return [view.rect.x+(x-view.camera.x)*view.scale,view.rect.y+(y-view.camera.y)*view.scale];
  });
  if(add&&mode==="workers"&&selection.kind==="workers")list=[...new Set([...selection.workers,...list])];
  if(add&&mode==="troops"&&selection.kind==="squad")list=[...new Set([...selection.squad.members,...list])];
  if(!list.length){setSelection({kind:"none"},false);showToast(mode==="troops"?"Nenhuma tropa amiga nessa área.":"Nenhum trabalhador nessa área.");}
  else if(mode==="workers")setSelection({kind:"workers",workers:list});
  else setSelection({kind:"squad",squad:selectedTroopGroup(list)});
  updateInterface();return list;
}

(() => {
  panelActions["train-boat"]=()=>{const problem=village.trainFishingBoat(selection.kind==="building"?selection.building:null);if(problem)showToast(problem);};
  panelActions["cancel-boat"]=()=>village.cancelFishingBoat(selection.kind==="building"?selection.building:null);
  let boatFocusIndex=-1;
  const meuBarco = barco => barco.team === (village.team || "jogador") && !barco.dead;
  panelActions["select-boat"]=()=>{
    const barcos=village.boats.filter(meuBarco);
    if(!barcos.length){showToast("Nenhum barco construído ainda.");return;}
    boatFocusIndex=(boatFocusIndex+1)%barcos.length;
    const boat=barcos[boatFocusIndex];setSelection({kind:"boat",boat});view.centerOn(boat.x,boat.y);
  };
  panelActions["boat-stop"]=()=>{if(selection.kind==="boat")village.stopFishingBoat(selection.boat);};
  panelActions["boat-return"]=()=>{if(selection.kind==="boat")village.returnFishingBoat(selection.boat);};
  panelActions["boat-auto"]=()=>{if(selection.kind==="boat")village.autoFish(selection.boat);};
  Ganchos.camada(globalThis, "useMap", "pescaria-ui:barcos", previousMap => function (x,y,modifier,touch=false) {
    if(placing)return previousMap(x,y,modifier,touch);
    const hit=view.selectAt(x,y,false,touch),[wx,wy]=unproject(...view.worldAt(x,y));
    if(hit.boat&&meuBarco(hit.boat)){setSelection({kind:"boat",boat:hit.boat});updateInterface();return;}
    const fish=village.fishSchools.find(s=>s.amount>0&&fishContains(s,wx,wy));
    if(selection.kind==="boat"){
      const boat=selection.boat;
      if(fish){if(!village.orderFishing(boat,fish))showToast("Esse cardume não é alcançável por este barco.");else{view.showDestination(fish.x,fish.y);sound.ui("ack");}updateInterface();return;}
      if(hit.hall){village.returnFishingBoat(boat);updateInterface();return;}
      if(!hit.worker&&!hit.unit&&!hit.building&&inside(Math.floor(wx),Math.floor(wy))&&village.water.waterAt(Math.floor(wx),Math.floor(wy))){
        if(village.routeBoat(boat,wx,wy,"indo")){view.showDestination(wx,wy);sound.ui("ack");}else showToast("Não há caminho pela água até esse ponto.");updateInterface();return;
      }
    }
    if(fish&&!hit.worker&&!hit.unit&&!hit.building){setSelection({kind:"fish",fish});updateInterface();return;}
    if(modifier&&hit.unit?.team==="jogador"&&selection.kind==="squad"){
      const members=[...selection.squad.members,...(hit.unit.squad?.members||[hit.unit])];setSelection({kind:"squad",squad:selectedTroopGroup(members)});updateInterface();return;
    }
    return previousMap(x,y,modifier,touch);
  });
  const toggle=byId("mark-toggle"),panel=byId("mark-panel");
  toggle.addEventListener("click",()=>{if(view.markMode){setMarkMode(null);return;}if(panel.hidden)abrirPainelUnico("mark");panel.hidden=!panel.hidden;toggle.setAttribute("aria-expanded",String(!panel.hidden));});
  panel.addEventListener("click",event=>{const button=event.target.closest("button[data-mark-mode]");if(button)setMarkMode(button.dataset.markMode);});
  document.addEventListener("keydown",event=>{if(event.key==="Escape"){setMarkMode(null);view.markBox=null;}});
  Ganchos.camada(VillageMap.prototype, "draw", "pescaria-ui:caixa-marcacao", draw => function (current) {
    draw.call(this,current);if(!this.markBox)return;
    const b=this.markBox,ctx=this.ctx;ctx.save();ctx.setTransform(this.dpr,0,0,this.dpr,0,0);ctx.fillStyle="#bcdca42b";ctx.strokeStyle="#e4e9b2";ctx.lineWidth=1.5;ctx.setLineDash([6,4]);
    ctx.fillRect(Math.min(b.x0,b.x1),Math.min(b.y0,b.y1),Math.abs(b.x1-b.x0),Math.abs(b.y1-b.y0));ctx.strokeRect(Math.min(b.x0,b.x1),Math.min(b.y0,b.y1),Math.abs(b.x1-b.x0),Math.abs(b.y1-b.y0));ctx.restore();
  });
  selectionPanel.dataset.layout="";setMarkMode(null);updateInterface();
})();

// Abrange painel principal e extensões numa única fase de escritas de interface.
(() => {
  const render=updateInterface;
  updateInterface=function(...args){uiBeginBatch();try{return render.apply(this,args);}finally{uiEndBatch();}};
})();

function dockMarkup(dock){
  return subject("Cais","Barraca e píer de construção naval","boat","#a5d7da")+
    '<dl class="stats">'+stat("Vida","dock-hp")+stat("Barcos","dock-boats")+'</dl>'+
    '<section class="panel-group"><h3>Construir barcos</h3>'+action("train-boat","Barco pesqueiro","boat","action-primary",iconIn("madeira")+"75")+
    '<p id="boat-training-note" class="note"></p><progress id="boat-training-progress" max="40" aria-label="Construção do barco pesqueiro"></progress>'+action("cancel-boat","Cancelar último barco da fila","close","action-sub")+action("select-boat","Localizar barco","boat","action-sub")+'</section>'+
    '<p class="note">Os barcos saem deste píer, lançam redes e entregam a comida no cais. Cada barco usa 1 população.</p>'+
    action("demolish","Demolir cais","trash","action-sub");
}
function updateDockPanel(dock){
  uiWrite(byId("dock-hp"),"textContent",format(dock.hp)+"/"+format(dock.maxHp));
  uiWrite(byId("dock-boats"),"textContent",village.boats.filter(b=>b.team===(village.team||"jogador")&&b.dockId===dock.id&&!b.dead).length);
  uiWrite(byId("boat-training-progress"),"hidden",!dock.boatQueue);uiWrite(byId("boat-training-progress"),"value",dock.boatTraining||0);
  uiWrite(byId("boat-training-note"),"textContent",dock.boatQueue?(uiSummary.population>=uiSummary.popCap?"Fila aguardando população livre":"Fila: "+dock.boatQueue+" · "+Math.ceil(FISHING_BOAT.time-(dock.boatTraining||0))+" s para o próximo"):"75 madeira · 40 s · 1 população");
  uiWrite(byId("action-train-boat"),"disabled",village.hall.level<2||!village.canPay(FISHING_BOAT.cost)||(dock.boatQueue||0)>=FISHING_BOAT.queueLimit);
  uiWrite(byId("action-cancel-boat"),"disabled",!dock.boatQueue);
}
// O toque vazio mantém a ordem emitida, mas fecha todos os comandos laterais.
(() => {
  Ganchos.camada(globalThis, "useMap", "pescaria-ui:toque-vazio", use => function (x,y,modifier,touch=false) {
    if(placing)return use(x,y,modifier,touch);
    const hit=view.selectAt(x,y,false,touch),[wx,wy]=unproject(...view.worldAt(x,y));
    const empty=!hit.hall&&!hit.building&&!hit.worker&&!hit.unit&&!hit.node&&!hit.sheep&&!hit.boat&&!hit.enemyTarget&&!village.fishSchools.some(f=>f.amount>0&&fishContains(f,wx,wy));
    const result=use(x,y,modifier,touch);
    if(empty){economyOpen=false;setSelection({kind:"none"},false);setEconomy(false);}
    return result;
  });
})();

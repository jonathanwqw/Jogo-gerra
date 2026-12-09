"use strict";
const troopPicks=new Set();let troopListMode="groups",troopCommand=null;
view.troopCardMembers=troopPicks;
function troopCandidates(){const type=byId("troops-type").value;return village.units.filter(u=>u.team===(globalThis.EQUIPE_LOCAL || "jogador")&&!u.dead&&(type==="all"||type===u.type));}
function pickedTroops(){return [...troopPicks].filter(u=>!u.dead&&village.units.includes(u)&&u.team===(globalThis.EQUIPE_LOCAL || "jogador"));}
function setTroopsOpen(open){
  if(open)abrirPainelUnico("troops");
  view.troopCardsOpen=open;
  uiWrite(byId("troops-panel"),"hidden",!open);uiAttr(byId("troops-toggle"),"aria-expanded",String(open));uiClass(byId("troops-toggle"),"active",open);
  if(open){troopCommand=null;uiWrite(byId("troops-order-cancel"),"hidden",true);byId("workers-close").click();uiInvalidate("troops-list");refreshTroops();}
}
function refreshTroops(){
  if(byId("troops-panel").hidden)return;
  for(const u of troopPicks)if(u.dead||!village.units.includes(u))troopPicks.delete(u);
  const units=troopCandidates(),inputs=[troopListMode,byId("troops-type").value];
  for(const u of units)inputs.push(u,u.type,u.squad);if(uiChanged("troops-list",inputs)){
    const rows=[];
    if(troopListMode==="units")for(const u of units)rows.push({members:[u],name:UNIT_TYPES[u.type].name+" #"+u.id});
    else {
      const groups=new Map();for(const u of units){const key=u.squad||u;let row=groups.get(key);if(!row){row={members:[],name:u.squad?.name||UNIT_TYPES[u.type].name};groups.set(key,row);rows.push(row);}row.members.push(u);}
    }
    const list=byId("troops-list");list.troopRows=rows;
    uiWrite(list,"innerHTML",rows.length?rows.map((r,i)=>'<label class="troop-row"><input type="checkbox" data-troop-row="'+i+'"><span>'+r.name+'</span><strong>'+r.members.length+'</strong></label>').join(""):'<p class="note">Nenhuma tropa disponível neste filtro.</p>');
  }
  const list=byId("troops-list");for(const input of list.querySelectorAll("[data-troop-row]")){
    const members=list.troopRows[Number(input.dataset.troopRow)].members,count=members.filter(u=>troopPicks.has(u)).length;
    uiWrite(input,"checked",count===members.length);uiWrite(input,"indeterminate",count>0&&count<members.length);
  }
  const count=pickedTroops().length;uiWrite(byId("troops-summary"),"textContent",count+" marcadas · "+village.units.filter(u=>u.team===(globalThis.EQUIPE_LOCAL || "jogador")&&!u.dead).length+" tropas no total");
  for(const key of ["troops-select","troops-center","troops-move","troops-attack"])uiWrite(byId(key),"disabled",!count||Boolean(village.result));
}
function selectPickedTroops(center=false){
  const members=pickedTroops();if(!members.length){showToast("Marque pelo menos uma tropa.");return false;}
  setSelection({kind:"squad",squad:selectedTroopGroup(members),fromTroopsPanel:true});
  if(center)view.centerOn(members.reduce((s,u)=>s+u.x,0)/members.length,members.reduce((s,u)=>s+u.y,0)/members.length);
  setTroopsOpen(false);updateInterface();return true;
}
function armTroopOrder(kind){
  if(!selectPickedTroops())return;
  troopCommand={kind,members:pickedTroops()};uiWrite(byId("troops-order-cancel"),"hidden",false);showToast(kind==="attack"?"Toque no inimigo que estas tropas devem atacar. Esc cancela.":"Toque no local de chegada das tropas. Esc cancela.");
}
(() => {
  const types=byId("troops-type");uiWrite(types,"innerHTML",'<option value="all">Todos os tipos</option>'+Object.entries(UNIT_TYPES).filter(([key,s])=>!s.beast&&!["bandido","saqueador"].includes(key)).map(([key,s])=>'<option value="'+key+'">'+s.name+'</option>').join(""));types.value="all";
  byId("troops-toggle").addEventListener("click",()=>setTroopsOpen(byId("troops-panel").hidden));
  byId("troops-order-cancel").addEventListener("click",()=>{troopCommand=null;uiWrite(byId("troops-order-cancel"),"hidden",true);setSelection({kind:"none"});updateInterface();});
  byId("troops-close").addEventListener("click",()=>setTroopsOpen(false));
  byId("workers-toggle").addEventListener("click",()=>{troopCommand=null;uiWrite(byId("troops-order-cancel"),"hidden",true);setTroopsOpen(false);});
  byId("troops-groups").addEventListener("click",()=>{troopListMode="groups";uiAttr(byId("troops-groups"),"aria-pressed","true");uiAttr(byId("troops-units"),"aria-pressed","false");refreshTroops();});
  byId("troops-units").addEventListener("click",()=>{troopListMode="units";uiAttr(byId("troops-groups"),"aria-pressed","false");uiAttr(byId("troops-units"),"aria-pressed","true");refreshTroops();});
  types.addEventListener("change",refreshTroops);
  byId("troops-list").addEventListener("change",event=>{const input=event.target.closest("[data-troop-row]");if(!input)return;const row=byId("troops-list").troopRows[Number(input.dataset.troopRow)];for(const u of row.members)if(input.checked)troopPicks.add(u);else troopPicks.delete(u);refreshTroops();});
  byId("troops-all").addEventListener("click",()=>{for(const u of troopCandidates())troopPicks.add(u);refreshTroops();});
  byId("troops-clear").addEventListener("click",()=>{troopPicks.clear();refreshTroops();});
  byId("troops-select").addEventListener("click",()=>selectPickedTroops());byId("troops-center").addEventListener("click",()=>selectPickedTroops(true));
  byId("troops-move").addEventListener("click",()=>armTroopOrder("move"));byId("troops-attack").addEventListener("click",()=>armTroopOrder("attack"));
  byId("troops-panel").addEventListener("pointerdown",event=>event.stopPropagation());
  document.addEventListener("pointerdown",event=>{if(!byId("troops-panel").hidden&&!byId("troops-panel").contains(event.target)&&!byId("troops-toggle").contains(event.target))setTroopsOpen(false);});
  document.addEventListener("keydown",event=>{if(event.key==="Escape"){troopCommand=null;uiWrite(byId("troops-order-cancel"),"hidden",true);setTroopsOpen(false);}});
  const update=updateInterface;updateInterface=function(...args){const result=update.apply(this,args);refreshTroops();return result;};
  panelActions["building-rally-clear"]=()=>{if(selection.kind==="building")village.definirEncontro(selection.building,null);};
  Ganchos.camada(globalThis, "useMap", "tropas-ui:ordens", map => function (x,y,modifier,touch=false) {
    if(placing)return map(x,y,modifier,touch);
    const hit=view.selectAt(x,y,false,touch),[wx,wy]=unproject(...view.worldAt(x,y));
    const outro=x=>x&&(x.team||"jogador")!==(globalThis.EQUIPE_LOCAL || "jogador")?x:null;const enemy=hit.enemyTarget||outro(hit.unit)||outro(hit.worker)||outro(hit.building)||(hit.hall&&village.hall!==hit.hall?hit.hall:null);
    if(troopCommand){
      const members=troopCommand.members.filter(u=>!u.dead&&village.units.includes(u));
      if(!members.length){troopCommand=null;uiWrite(byId("troops-order-cancel"),"hidden",true);showToast("As tropas marcadas não estão mais disponíveis.");return;}
      const group=selectedTroopGroup(members);
      if(troopCommand.kind==="attack"){
        if(!enemy||!village.isAlive(enemy)){showToast("Toque em uma tropa ou construção inimiga.");return;}
        village.attackWith(group,enemy);view.showDestination(enemy.x,enemy.y);sound.ui("attackAck");
      }else {
        const tx=Math.floor(wx),ty=Math.floor(wy);
        if(!inside(tx,ty)||village.blocked(tx,ty)){showToast("Escolha um local livre em terra firme.");return;}
        if(!village.moveSquad(group,wx,wy)){showToast("Não foi possível encaminhar essas tropas.");return;}
        view.showDestination(wx,wy);sound.ui("ack");
      }
      troopCommand=null;uiWrite(byId("troops-order-cancel"),"hidden",true);setSelection({kind:"none"});updateInterface();return;
    }
    if(selection.kind==="building"&&selection.building.done&&BUILDINGS[selection.building.kind].trains){
      const b=selection.building;
      if(enemy&&village.isAlive(enemy)){village.definirEncontro(b,{x:Math.floor(enemy.x),y:Math.floor(enemy.y),target:enemy});showToast("As próximas tropas atacarão o alvo marcado.");updateInterface();return;}
      if(!hit.worker&&!hit.unit&&!hit.building&&!hit.hall&&!hit.node&&!hit.sheep&&!hit.boat){
        const tx=Math.floor(wx),ty=Math.floor(wy);if(!inside(tx,ty)||village.blocked(tx,ty)){showToast("Escolha um ponto de encontro livre em terra firme.");return;}
        village.definirEncontro(b,{x:tx,y:ty,target:null});view.showDestination(tx+.5,ty+.5);sound.ui("ack");showToast("Ponto de encontro definido para "+BUILDINGS[b.kind].name+".");setSelection({kind:"none"});updateInterface();return;
      }
    }
    return map(x,y,modifier,touch);
  });
  setTroopsOpen(false);
})();

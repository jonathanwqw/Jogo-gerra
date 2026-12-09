"use strict";
// V120 — UI recolhida. Nenhuma regra econômica ou de simulação é alterada.
var LimpaTela = (() => {
  const chave="aldeia-tela-limpa",duracao=2000,saida=240;
  const timers=new Map(),cards=new Map();let aberto=false,jaTocou=false,fecharTimer=null;
  const dock=byId("clean-control-dock"),seta=byId("clean-controls-toggle"),carrossel=byId("clean-carousel"),minimap=byId("minimap"),opcao=byId("clean-minimap");
  const preferencias={minimap:false};
  try { Object.assign(preferencias,JSON.parse(localStorage.getItem(chave)||"{}")); } catch (_) {}
  function salvar(){try{localStorage.setItem(chave,JSON.stringify(preferencias));}catch(_) {}}
  // Reutiliza os contadores existentes: uma linha por recurso, sem criar elementos por entrega.
  for(let i=0;i<inventory.length;i++){const row=inventory[i],tipo=TYPES[i]||"pop";cards.set(tipo,row);row.item.hidden=true;}
  byId("inventory").setAttribute("role","status");
  byId("inventory").setAttribute("aria-live","polite");
  function mostrar(tipo){
    const row=cards.get(tipo);if(!row)return;
    const old=timers.get(tipo);if(old){clearTimeout(old.esconder);clearTimeout(old.terminar);}
    const amount=tipo==="pop"?village.population:Math.floor(village.stock[tipo]+.0001),max=tipo==="pop"?village.popCap:village.level.storage;
    uiWrite(row.value,"textContent",format(amount));uiWrite(row.cap,"textContent","/"+format(max));
    row.item.hidden=false;row.item.classList.add("resource-visible");
    const token={esconder:null,terminar:null};
    token.esconder=setTimeout(()=>{if(timers.get(tipo)!==token)return;row.item.classList.remove("resource-visible");token.terminar=setTimeout(()=>{if(timers.get(tipo)!==token)return;row.item.hidden=true;timers.delete(tipo);},saida);},duracao);
    timers.set(tipo,token);
  }
  function receber(tipo){if(TYPES.includes(tipo))mostrar(tipo);}
  function controles(on){
    aberto=Boolean(on);jaTocou=true;clearTimeout(fecharTimer);seta.classList.add("touched");
    seta.setAttribute("aria-expanded",String(aberto));seta.setAttribute("aria-label",aberto?"Recolher controles":"Abrir controles");
    document.body.classList.toggle("controles-abertos",aberto);
    if(aberto){carrossel.hidden=false;dock.classList.add("open");}
    else {dock.classList.remove("open");fecharTimer=setTimeout(()=>{if(!aberto)carrossel.hidden=true;},saida);}
  }
  function setMinimap(on){preferencias.minimap=Boolean(on);minimap.hidden=!preferencias.minimap;opcao.checked=preferencias.minimap;salvar();if(typeof view!=="undefined")view.resize();}
  // O painel fica fora da faixa recolhível para continuar acessível quando ela fecha.
  const settings=byId("sound-panel");document.body.appendChild(settings);
  const zoom=document.querySelector(".zoom");if(zoom)carrossel.querySelector(".time-controls").appendChild(zoom);
  const audit=byId("audit-toggle");if(audit){audit.style.cssText="";audit.classList.add("clean-audit");settings.appendChild(audit);}
  const shortcuts=document.querySelector(".shortcuts");
  for(const id of ["workers-toggle","troops-toggle"]){const b=byId(id);if(b)shortcuts.appendChild(b);}
  const labels={"rival-base":"Ver rival","potion-shop":"Poções",hall:"Centro da Cidade",idle:"Selecionar ocioso",all:"Selecionar aldeões","mark-toggle":"Marcar área","workers-toggle":"Trabalhadores","troops-toggle":"Tropas"};
  for(const [id,label] of Object.entries(labels)){const b=byId(id);if(b)b.setAttribute("aria-label",label);}
  // Uma imagem PNG com nove células; o navegador compartilha a mesma imagem em todos os atalhos.
  const atlas="sprites/ui/icones-v138.png";
  const celulas={"potion-shop":1,hall:2,idle:3,all:4,"mark-toggle":5,"workers-toggle":6,"troops-toggle":7};
  function png(alvo,celula){
    alvo.classList.add("sidebar-png");alvo.setAttribute("data-icon","png");alvo.setAttribute("aria-hidden","true");
    alvo.dataset.cell=String(celula);
    alvo.innerHTML='<img src="'+atlas+'" alt="" draggable="false" decoding="async" style="left:-'+(celula%3)*100+'%;top:-'+Math.floor(celula/3)*100+'%">';
  }
  for(const [id,celula] of Object.entries(celulas)){
    const b=byId(id);if(!b)continue;
    let s=b.querySelector("[data-icon]");
    if(!s){s=document.createElement("span");b.appendChild(s);}
    png(s,celula);
  }
  const coroa=byId("rival-base");if(coroa){coroa.hidden=true;coroa.disabled=true;coroa.setAttribute("aria-hidden","true");coroa.setAttribute("tabindex","-1");}
  const esquerda=byId("clean-shortcuts-left");
  for(const id of ["hall","idle","all","mark-toggle"])esquerda.appendChild(byId(id));
  const antigaPocao=byId("potion-shop-img");if(antigaPocao){antigaPocao.hidden=true;antigaPocao.style.display="none";}
  seta.innerHTML="";const abertura=document.createElement("span");png(abertura,8);seta.appendChild(abertura);
  seta.addEventListener("click",e=>{e.stopPropagation();controles(!aberto);});
  opcao.addEventListener("change",()=>setMinimap(opcao.checked));
  document.addEventListener("click",e=>{if(aberto&&!dock.contains(e.target)&&!settings.contains(e.target))controles(false);});
  addEventListener("keydown",e=>{if(e.key==="Escape"&&aberto)controles(false);});
  minimap.hidden=!preferencias.minimap;opcao.checked=preferencias.minimap;
  if(preferencias.minimap&&typeof view!=="undefined")view.resize();
  // Captura as entregas reais, inclusive se uma compra ocorrer antes do próximo refresh da UI.
  if(typeof architectureOf==="function")for(const evento of ["recurso.entregue","recurso.recebido-no-posto"])architectureOf(village).bus.subscribe(evento,e=>{if((e.team||"jogador")===(globalThis.EQUIPE_LOCAL || "jogador")&&e.amount>0)receber(e.type);},"limpa-tela");
  return {receber,mostrar,controles,setMinimap,get aberto(){return aberto;},get jaTocou(){return jaTocou;},get minimapa(){return preferencias.minimap;}};
})();

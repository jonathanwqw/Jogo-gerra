"use strict";

const uiElements=new Map(),uiSelectionObjects=new WeakMap();let uiElementRevision=-1,uiSelectionSerial=0;
const uiObjectKey=object=>{if(!object)return "none";let key=uiSelectionObjects.get(object);if(!key){key=++uiSelectionSerial;uiSelectionObjects.set(object,key);}return key;};
const byId=id=>{if(uiElementRevision!==uiDOMRevision){uiElements.clear();uiElementRevision=uiDOMRevision;}const found=uiElements.get(id);if(found)return found;const element=document.getElementById(id);if(element)uiElements.set(id,element);return element;};
const uiNumberFormats=new Map();
const format=(value,digits=0)=>{let formatter=uiNumberFormats.get(digits);if(!formatter){formatter=new Intl.NumberFormat("pt-BR",{minimumFractionDigits:digits,maximumFractionDigits:digits});uiNumberFormats.set(digits,formatter);}return formatter.format(value);};
const percent = progress => format(Math.floor(clamp(progress, 0, 1) * 100)) + "%";
const timeLabel = (time) => [Math.floor(time / 60), Math.floor(time % 60)].map(n => String(n).padStart(2, "0")).join(":");

let toastTimer;
// Mensagens que pedem um som de interface (erros, fila de treino).
const TOAST_SOUNDS = [
  [/insuficiente|Não é possível|bloquead|primeiro|cheia|não treina|Nenhum aldeão|Selecione um aldeão|Fora do mapa|Há aldeões|Há tropas|Sem acesso|precisa construir|esgotada/i, "error"],
  [/na fila|adicionado à fila/i, "queue"]
];
function showToast(text) {
  const match = TOAST_SOUNDS.find(([re]) => re.test(text));
  if (match) sound.ui(match[1]);
  uiWrite(byId("toast"), "textContent", text);
  uiWrite(byId("toast"), "hidden", false);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { uiWrite(byId("toast"), "hidden", true); }, 2800);
}

let village = Lockstep.mundo(() => new Village(showToast)); // multiplayer: mesmo mapa com a mesma semente
// V92: o rei começa com +200 de cada recurso (o Rival continua igual)
const START_BONUS = 200;
for (const k of Object.keys(RESOURCE)) village.stock[k] += START_BONUS;
// V113: a JORNADA é o jogo principal (começa na névoa; o Caldrogo chega depois, pela história).
// ?modo=classico abre a partida antiga, direto contra o Caldrogo (testes e comparação).
const MODO_JORNADA = !(typeof Lockstep !== "undefined" && Lockstep.ativo) && typeof location !== "undefined" && typeof location.search === "string" && !/[?&]modo=classico\b/.test(location.search);
if (!MODO_JORNADA) Lockstep.mundo(() => village.startRival());
const canvas = byId("map");
let view = new VillageMap(canvas, byId("minimap"), village);
view.centerOn(village.hall.x + 2, village.hall.y + 2);
const selectionPanel = byId("selection-panel");
const economyPanel = byId("economy-panel");
let selection = { kind: "none" };
architectureOf(village).bus.subscribe("entidade.removida",()=>{ selectionDirtyV49=true; });
let selectionDirtyV49=false;
let economyOpen = false;
let selectionPanelOpen = false, mapSelectionOnly = false;
let paused = false;
let speed = 1;
let idleIndex = -1;
let placing = null;
const lastStock = {};

document.querySelectorAll("[data-icon]").forEach(el => { uiWrite(el, "innerHTML", icon(el.dataset.icon)); });

const inventoryItem = (id, label, symbol, color) =>
  '<div class="stock" id="stock-' + id + '"><span class="stock-icon" data-icon="' + symbol + '" aria-hidden="true" style="--res:' + color + '">' +
  icon(symbol) + '</span><div><span class="stock-label">' + label +
  '</span><strong class="stock-count"><span></span><small></small></strong></div></div>';

uiWrite(byId("inventory"), "innerHTML", TYPES.map(type => inventoryItem(type, RESOURCE[type].name, type, RESOURCE[type].color)).join("") +
  inventoryItem("pop", "População", "people", "#efc67c"));
function currentHousePop() { return typeof housePopulationForLevel === "function" ? housePopulationForLevel(village.hall.level) : HOUSE.pop; }
function currentTowerAttack() { return TOWER_ATTACK.attack + Math.max(0, (village.hall.level || 1) - 1) * 15; }
const inventory = [...TYPES, "pop"].map(id => {
  const item = byId("stock-" + id);
  const count = item.querySelector(".stock-count");
  return { item, count, value: count.querySelector("span"), cap: count.querySelector("small") };
});

const cardPadlock = '<span class="card-padlock" aria-hidden="true"><img src="sprites/ui/cadeado-v138.png" alt="" draggable="false" decoding="async"></span>';
const clearButton = '<button class="icon-button subject-clear" type="button" data-action="deselect" title="Limpar seleção" aria-label="Limpar seleção">' + icon("close") + '</button>';
const subject = (title, detail, symbol, color = "", clear = true) =>
  '<div class="subject"><span class="subject-icon" data-icon="' + symbol + '" aria-hidden="true" style="--res:' + (color || "var(--gold)") + '">' +
  icon(symbol) + '</span><div><h2>' + title + '</h2>' + (detail ? '<p>' + detail + '</p>' : "") + '</div>' + (clear ? clearButton : "") + '</div>';

const STAT_ICONS = {
  Vida: "heart", "População": "people", "Armazém": "chest", Carga: "sack", Velocidade: "boot", Restante: "chest",
  Coletores: "people", Fontes: "pointer", Pilha: "sack", Progresso: "hourglass", Comida: "comida", Estado: "pointer", Construtores: "hammer", Total: "people"
};
const stat = (name, id, value = "") => '<div><dt>' + (STAT_ICONS[name] ? iconIn(STAT_ICONS[name]) : "") + name +
  '</dt><dd id="' + id + '">' + value + '</dd></div>';
const levelPips = level => '<span class="pips" aria-label="Nível ' + level + ' de 5">' +
  [1, 2, 3, 4, 5].map(n => '<i class="' + (n <= level ? "on" : "") + '"></i>').join("") + '</span>';
const action = (id, title, symbol, extra = "", right = "") =>
  '<button type="button" class="action ' + extra + '" data-action="' + id + '" id="action-' + id + '">' +
  iconIn(symbol) + cardPadlock + '<span>' + title + '</span>' + (right ? '<span class="right">' + right + '</span>' : "") + '</button>';
const costLabel = cost => Object.entries(cost).map(([type, amount]) =>
  '<span style="--res:' + RESOURCE[type].color + '">' + iconIn(type) + amount + " " + RESOURCE[type].name.toLowerCase() + '</span>').join("");

function hallPanel() {
  // V176: só o essencial na Seleção — dois cartões grandes (treinar / melhorar) e o ponto de encontro.
  // Bônus, abrigo e moradia foram para a aba Informações; a bandeira tem aba própria.
  const hall = village.hall;
  const upgrade = village.nextLevel;
  const treino = hall.upgrading ? "" :
    '<section class="centro-card" aria-label="Treinamento">' +
      action("train", "Treinar aldeão", "person", "centro-big action-primary", costChips(village.trainingCost())) +
      '<div id="train-slots" class="centro-slots" aria-hidden="true"></div>' +
      '<progress id="training-progress" aria-label="Progresso do treino" max="25"></progress>' +
      '<p id="training-note" class="note"></p>' +
      action("cancel-train", "Cancelar último", "close", "action-sub centro-mini") +
    '</section>';
  let melhoria;
  if (hall.upgrading) {
    melhoria = '<section class="centro-card centro-obra" aria-label="Melhoria">' +
      '<div class="centro-head">' + iconIn("hammer") + '<span>Subindo ao nível ' + (hall.level + 1) + '</span></div>' +
      '<progress id="building-progress" aria-label="Progresso da melhoria" max="1"></progress><p id="building-note" class="note"></p>' +
      action("builders", "Enviar ociosos à obra", "people", "action-primary") + action("cancel-upgrade", "Cancelar melhoria", "close", "action-sub centro-mini") +
    '</section>';
  } else if (upgrade) {
    melhoria = '<section class="centro-card" aria-label="Melhoria">' +
      action("upgrade", "Melhorar · Nv " + (hall.level + 1), "hammer", "centro-big centro-up", costChips(upgrade.cost)) +
      '<p id="upgrade-note" class="note"></p></section>';
  } else {
    melhoria = '<section class="centro-card" aria-label="Melhoria"><div class="centro-head">' + iconIn("hall") + '<span>Nível máximo</span></div><p class="note">O Centro está no topo.</p></section>';
  }
  return subject("Centro da Cidade", "Nível " + hall.level + " " + levelPips(hall.level), "hall") +
    '<dl class="stats">' + stat("Vida", "hall-hp") + stat("População", "hall-pop") + stat("Armazém", "hall-storage") + '</dl>' +
    '<div class="centro-cards' + (treino ? "" : " so-um") + '">' + treino + melhoria + '</div>' +
    '<section class="panel-group centro-rally"><h3>' + iconIn("flag") + ' Ponto de encontro</h3><p id="rally-note" class="note"></p>' +
    action("rally", "Remover ponto", "close", "action-sub centro-mini") + '</section>' +
    '<p class="centro-dica">' + iconIn("scroll") + ' Bônus, abrigo e moradia ficam na aba <b>Informações</b>.</p>';
}

function updateHallPanel() {
  const hall = village.hall;
  const upgrade = village.nextLevel;
  uiWrite(byId("hall-hp"), "textContent", format(hall.hp) + "/" + format(village.level.hp));
  uiWrite(byId("hall-pop"), "textContent", uiSummary.population + "/" + uiSummary.popCap);
  uiWrite(byId("hall-storage"), "textContent", format(village.level.storage));

  if (hall.upgrading) {
    const count = village.buildersOf(hall);
    const note = byId("building-note");
    uiWrite(note, "textContent", count
      ? percent(hall.progress) + " · " + count + (count === 1 ? " construtor" : " construtores") + " · " + Math.ceil(village.remainingUpgrade()) + " s"
      : "Aguardando aldeões. Envie os ociosos ou selecione um aldeão e toque no Centro.");
    uiWrite(byId("building-progress"),"value",hall.progress);
    uiWrite(byId("action-builders"), "disabled", !village.workers.some(worker => worker.state === "ocioso"));
  } else {
    uiWrite(byId("action-train"), "disabled", !village.canPay(village.trainingCost()) || hall.queue >= QUEUE_LIMIT);
    uiWrite(byId("action-cancel-train"), "hidden", !hall.queue);
    const progress = byId("training-progress");
    uiWrite(progress, "hidden", !hall.queue);
    uiWrite(byId("train-slots"), "innerHTML", Array.from({ length: 5 }, (_, i) =>
      '<i class="' + (i < hall.queue ? (i === 0 ? "on now" : "on") : "") + '">' + (i < hall.queue ? icon("person") : "") + '</i>').join("") +
      (hall.queue > 5 ? '<b>+' + (hall.queue - 5) + '</b>' : ""));
    uiWrite(progress,"value",hall.training);
    const note = byId("training-note");
    uiClass(note,"warning",uiSummary.populationBlocked);
    if (uiSummary.populationBlocked) uiWrite(note, "textContent", "Fila: " + hall.queue + " · População cheia — construa casas");
    else if (hall.queue) uiWrite(note, "textContent", "Fila: " + hall.queue + " · " + Math.ceil(WORKER.time - hall.training) + " s para o próximo");
    else uiWrite(note, "textContent", village.canPay(village.trainingCost()) ? "25 s por aldeão" : "Comida insuficiente para treinar");

    if (upgrade) {
      const affordable = village.canPay(upgrade.cost);
      uiWrite(byId("action-upgrade"), "disabled", !affordable || Boolean(hall.queue));
      uiWrite(byId("upgrade-note"), "textContent", hall.queue ? "Esvazie a fila de treino para melhorar." :
        affordable ? upgrade.time + " s com 1 construtor" : "Reúna os recursos indicados para melhorar.");
    }
  }

  const rally = hall.rally;
  uiWrite(byId("rally-note"), "textContent", rally
    ? (rally.node ? RESOURCE[rally.node.type].node : "Terreno (" + (rally.x + 1) + ", " + (rally.y + 1) + ")")
    : "Toque no chão ou em um recurso para indicar o destino dos novos aldeões.");
  uiWrite(byId("action-rally"), "hidden", !rally);
}

function workerWalletMarkup(){
  return '<div id="worker-wallet" class="worker-wallet" role="group" aria-label="Seus recursos">'+TYPES.map(t=>'<span class="wallet-resource" title="'+RESOURCE[t].name+'">'+iconIn(t)+'<strong id="worker-money-'+t+'">'+format(Math.floor(village.stock[t]+.0001))+'</strong></span>').join('')+'</div>';
}
function workersMarkup(workers) {
  // V177: ficha curta em quadradinhos com ícone, como no Centro
  const um = workers.length === 1;
  const ficha = um
    ? '<div class="info-tiles aldeao-ficha"><div class="info-tile">' + iconIn("heart") + '<b id="ald-vida"></b><small>vida</small></div>' +
      '<div class="info-tile">' + iconIn("sack") + '<b id="ald-carga"></b><small>carga</small></div>' +
      '<div class="info-tile info-tile-largo">' + iconIn("pointer") + '<b id="ald-estado"></b><small>fazendo agora</small></div></div>'
    : '<div class="info-tiles aldeao-ficha"><div class="info-tile">' + iconIn("people") + '<b>' + workers.length + '</b><small>aldeões</small></div>' +
      '<div class="info-tile">' + iconIn("hourglass") + '<b id="ald-ociosos"></b><small>ociosos</small></div>' +
      '<div class="info-tile">' + iconIn("hammer") + '<b id="ald-trabalhando"></b><small>trabalhando</small></div></div>';
  return subject(um?"Aldeão "+workers[0].id:workers.length+" aldeões","",um?"person":"people")+workerWalletMarkup()+ficha;
}

const BUILD_MENU = [
  {id:"curral",group:"eco",name:"Curral",symbol:"sheep",hotkey:"",cost:BUILDINGS.curral.cost,time:30,text:"Abriga ovelhas para produção de comida."},
  { id: "casa", group: "eco", name: "Casa", symbol: "house", hotkey: "Q", cost: HOUSE.cost, time: HOUSE.time,
    text: "+população máxima; o valor sobe com o Centro da Vila. 550 de vida. Ocupa 2×2. Vários aldeões constroem mais rápido." },
  { id: "moinho", group: "eco", name: "Moinho", symbol: "windmill", hotkey: "A", cost: BUILDINGS.moinho.cost, time: BUILDINGS.moinho.time,
    text: "Cata-vento que gira e ponto de entrega de comida: fazendeiros entregam aqui. Libera as fazendas. 1.000 de vida. Ocupa 2×2." },
  { id: "fazenda", group: "eco", name: "Fazenda", symbol: "wheat", hotkey: "F", cost: BUILDINGS.fazenda.cost, time: BUILDINGS.fazenda.time,
    text: "Plantação de trigo: cresce em 20 s com o fazendeiro cuidando e depois rende 175 de comida (0,33/s). Requer um Moinho. Ocupa 3×3; dá para andar por cima." },
  { id: "cais", group: "eco", name: "Cais", symbol: "boat", hotkey: "", cost: BUILDINGS.cais.cost, time: BUILDINGS.cais.time,
    text: "Libera no Centro nível 2. Barraca e píer para construir barcos pesqueiros. 150 madeira, 40 s, 1.400 de vida. Coloque em terra firme, encostado na água. Ocupa 2×2." },
  { id: "madeireira", group: "eco", name: "Madeireira", symbol: "lumbercamp", hotkey: "C", cost: BUILDINGS.madeireira.cost, time: BUILDINGS.madeireira.time,
    text: "Obrigatória para coletar madeira. Até 5 lenhadores, que entregam aqui. Guarda até 150; cheia, 3 aldeões levam tudo ao Centro. 90 de madeira. 1.000 de vida. Ocupa 2×2." },
  { id: "pedreira", group: "eco", name: "Pedreira", symbol: "quarry", hotkey: "P", cost: BUILDINGS.pedreira.cost, time: BUILDINGS.pedreira.time,
    text: "Obrigatória para coletar pedra. Até 5 pedreiros, que entregam aqui. Guarda até 150; cheia, 3 aldeões levam tudo ao Centro. 90 de madeira + 20 de ouro. 1.000 de vida. Ocupa 2×2." },
  { id: "mina", group: "eco", name: "Mina", symbol: "mine", hotkey: "", cost: BUILDINGS.mina.cost, time: BUILDINGS.mina.time,
    text: "Obrigatória para coletar ouro. Até 5 mineiros, que entregam aqui. Guarda até 150; cheia, 3 aldeões levam tudo ao Centro. 90 de madeira + 20 de ouro. 1.000 de vida. Ocupa 2×2." },
  { id: "santuario", group: "mil", name: "Santuário Arcano", symbol: "sanctuary", hotkey: "", cost: BUILDINGS.santuario.cost, time: BUILDINGS.santuario.time,
    text: "Prepara poções e treina tropas encantadas com ingredientes. Libera no Centro nível 2. 1.200 de vida. Ocupa 2×2." },
  { id: "quartel", group: "mil", name: "Quartel", symbol: "barracks", hotkey: "W", cost: BARRACKS.cost, time: BARRACKS.time,
    text: "Treina infantaria e arqueiros: espadachins, lanceiros, arqueiros (Centro nível 2) e dardeiros. 1.200 de vida. Ocupa 3×3." },
  { id: "torre", group: "mil", name: "Atalaia", symbol: "tower", hotkey: "E", cost: BUILDINGS.torre.cost, time: BUILDINGS.torre.time,
    text: "Base de arqueiros com guarda: atira sozinha em inimigos a até 8 quadrados (ataque 5, visão 10). 1.020 de vida. Ocupa 5×5." },
  { id: "cavalarica", group: "mil", name: "Cavalariça", symbol: "stable", hotkey: "R", cost: BUILDINGS.cavalarica.cost, time: BUILDINGS.cavalarica.time,
    text: "Treina cavalaria: patrulha de 3 batedores e dupla de cavaleiros de ferro. 1.500 de vida. Ocupa 3×3." },
  { id: "fundicao", group: "mil", name: "Fundição", symbol: "foundry", hotkey: "T", cost: BUILDINGS.fundicao.cost, time: BUILDINGS.fundicao.time,
    text: "Libera no Centro nível 3. Monta armas de cerco: Bombarda (canhão) e Catapulta. 2.100 de vida. Ocupa 3×3." },
  { id: "palicada", group: "def", name: "Paliçada", symbol: "palisade", hotkey: "Z", cost: BUILDINGS.palicada.cost, time: BUILDINGS.palicada.time, wall: true,
    text: "Cerca de troncos pontudos: 3 de madeira por trecho, 250 de vida. Clique no início e no fim; os trechos se ligam sozinhos." },
  { id: "muralha", group: "def", name: "Muralha", symbol: "wall", hotkey: "X", cost: BUILDINGS.muralha.cost, time: BUILDINGS.muralha.time, wall: true,
    text: "Muralha de pedra com ameias: 5 de pedra por trecho, 1.800 de vida. Pilares aparecem sozinhos nas pontas, curvas e cruzamentos." }
];
const BUILDING_ICONS = { curral:"sheep", cais: "boat", casa: "house", quartel: "barracks", torre: "tower", cavalarica: "stable", fundicao: "foundry",
  moinho: "windmill", fazenda: "wheat", palicada: "palisade", muralha: "wall", madeireira: "lumbercamp", pedreira: "quarry", mina: "mine", santuario: "sanctuary" };
const BUILD_GROUPS = [["eco", "Economia"], ["mil", "Militar"], ["def", "Defesa"]];
const buildLocked = item => item.locked || Boolean(village.buildRequirement(item.id));
const TRAIN_KEYS = ["Q", "W", "E", "R", "T", "Y"]; // V163: o Santuário treina 6 tropas mágicas
const costChips = cost => Object.entries(cost).map(([type, amount]) =>
  '<span class="cmd-cost" style="--res:' + RESOURCE[type].color + '">' + iconIn(type) + amount + '</span>').join("");
// V177: construções divididas em categorias (estilo Age of Empires) — toca na categoria e abre só ela.
const BUILD_CATS = [
  { id: "casa", nome: "Moradia", icone: "house", itens: ["casa"] },
  { id: "comida", nome: "Comida", icone: "wheat", itens: ["moinho", "fazenda", "curral"] },
  { id: "coleta", nome: "Coleta", icone: "lumbercamp", itens: ["madeireira", "pedreira", "mina"] },
  { id: "naval", nome: "Naval", icone: "boat", itens: ["cais"] },
  { id: "mil", nome: "Militar", icone: "barracks", itens: ["quartel", "cavalarica", "fundicao"] },
  { id: "def", nome: "Defesa", icone: "tower", itens: ["torre", "palicada", "muralha"] },
  { id: "arcano", nome: "Alquimia", icone: "sanctuary", itens: ["santuario", ...Object.keys(ALQUIMIA.postos)] }
];
const outrasObras = BUILD_MENU.filter(item => !BUILD_CATS.some(c => c.itens.includes(item.id)));
if (outrasObras.length) BUILD_CATS.push({ id: "outras", nome: "Outras", icone: "hammer", itens: outrasObras.map(item => item.id) });
let buildCatAberta = "casa";
const buildButton = item =>
  '<button type="button" class="cmd' + (item.locked ? " locked" : "") + '" data-action="build" data-build="' + item.id + '" id="build-' + item.id +
  '"' + (item.locked ? " disabled" : "") + ' aria-label="' + item.name + (item.locked ? " (bloqueado)" : "") + '">' +
  (item.hotkey ? '<kbd>' + item.hotkey + '</kbd>' : '') + iconIn(item.symbol) + cardPadlock +
  '<span class="cmd-name">' + item.name + '</span>' + (item.cost ? '<span class="cmd-costs">' + costChips(village.buildingCost(item.id)) + '</span>' : "") +
  '</button>';
const commandCard = () =>
  '<section class="panel-group build-cats-box"><h3>' + iconIn("hammer") + ' Construir</h3>' +
  '<div class="build-cats" role="tablist" aria-label="Categorias de construção">' +
  BUILD_CATS.map(c => '<button type="button" class="build-cat" role="tab" data-action="build-cat" data-cat="' + c.id + '" aria-selected="false" title="' + c.nome + '">' +
    iconIn(c.icone) + '<span>' + c.nome + '</span></button>').join("") + '</div>' +
  BUILD_CATS.map(c => '<div class="command-grid cols-4 build-cat-grid" role="tabpanel" data-grid="' + c.id + '" aria-label="' + c.nome + '" hidden>' +
    c.itens.map(id => BUILD_MENU.find(i => i.id === id)).filter(Boolean).map(buildButton).join("") + '</div>').join("") +
  '<div id="cmd-info" class="cmd-info" aria-live="polite"></div></section>' +
  '<section class="panel-group build-ordens"><div class="command-grid cols-4" role="group" aria-label="Ordens">' +
  '<button type="button" class="cmd" data-action="stop" id="cmd-stop" aria-label="Parar"><kbd>S</kbd>' + iconIn("stop") + '<span class="cmd-name">Parar</span></button>' +
  '</div></section>';
function abrirCategoriaObra(cat) {
  if (cat) buildCatAberta = cat;
  for (const g of selectionPanel.querySelectorAll?.("[data-grid]") || []) g.hidden = g.dataset.grid !== buildCatAberta;
  for (const t of selectionPanel.querySelectorAll?.(".build-cat") || []) { const on = t.dataset.cat === buildCatAberta; t.setAttribute("aria-selected", String(on)); t.classList.toggle("on", on); }
}

function commandInfo(id) {
  const box=byId("cmd-info");if(!box)return;
  const item=BUILD_MENU.find(entry=>entry.id===id),sq=id&&id.startsWith("sq-")?SQUADS[id.slice(3)]:null;
  if(sq){const requirement=village.squadRequirement(id.slice(3));uiWrite(box,"innerHTML",requirement?'<p class="warning">'+requirement+'</p>':"");}
  else if(item){const requirement=item.locked?"Bloqueado nesta versão.":village.buildRequirement(item.id);uiWrite(box,"innerHTML",requirement?'<p class="warning">'+requirement+'</p>':"");}
  else uiWrite(box,"innerHTML","");
}

Object.assign(BUILDING_ICONS,Object.fromEntries(Object.entries(ALQUIMIA.postos).map(([k,s])=>[k,s.icone])));
const workerHelp = commandCard();

function updateWorkersPanel(workers) {
  for (const item of BUILD_MENU) {
    const button = byId("build-" + item.id);
    if (!button) continue;
    if(item.locked){uiAttr(button,"aria-disabled","true");uiWrite(button,"title","Bloqueado nesta versão.");continue;}
    const requirement=village.buildRequirement(item.id),paid=village.canPay(village.buildingCost(item.id));
    if(item.id==="torre")uiWrite(button.querySelector(".cmd-costs"),"innerHTML",costChips(village.buildingCost(item.id)));
    const affordable = paid && !requirement;
    uiWrite(button,"title",requirement||(!paid?"Recursos insuficientes para "+item.name.toLowerCase()+".":item.name));
    uiClass(button,"short",!affordable);
    uiAttr(button,"aria-disabled",String(!affordable));
    uiClass(button,"active",placing?.kind === item.id);
  }
  for(const t of TYPES)uiWrite(byId("worker-money-"+t),"textContent",format(Math.floor(village.stock[t]+.0001)));
  if (workers?.length === 1) { const w = workers[0];
    uiWrite(byId("ald-vida"), "textContent", Math.ceil(w.hp) + "/" + WORKER.hp);
    uiWrite(byId("ald-carga"), "textContent", (w.cargo || 0) ? Math.floor(w.cargo) + " " + (RESOURCE[w.cargoType]?.name.toLowerCase() || "") : "vazio");
    uiWrite(byId("ald-estado"), "textContent", typeof stateLabel === "function" ? stateLabel(w) : w.state);
  } else if (workers?.length) {
    const ociosos = workers.filter(w => w.state === "ocioso").length;
    uiWrite(byId("ald-ociosos"), "textContent", ociosos); uiWrite(byId("ald-trabalhando"), "textContent", workers.length - ociosos);
  }
}

function squadButtons(building) {
  const keys = BUILDINGS[building.kind].trains;
  return '<div class="command-grid" role="group" aria-label="Tropas">' + keys.map((key, i) => {
    const sq = SQUADS[key];
    return '<button type="button" class="cmd" data-action="train-squad" data-squad="' + key + '" id="sq-' + key + '" aria-label="Treinar ' + sq.name + '">' +
      '<kbd>' + TRAIN_KEYS[i] + '</kbd>' + iconIn(sq.symbol) + cardPadlock + '<span class="cmd-badge">×' + sq.count + '</span><span class="cmd-name">' + sq.short + '</span>' +
      '<span class="cmd-costs">' + costChips(sq.cost) + '</span></button>';
  }).join("") + '</div><div id="cmd-info" class="cmd-info" aria-live="polite"></div>';
}

const MILITARY_INFO = {
  quartel: ["Treinamento militar", "Infantaria e arqueiros"],
  cavalarica: ["Cavalaria", "Cavalos e cavaleiros"],
  fundicao: ["Armas de cerco", "Canhões"]
};

function barracksMarkup(building) {
  const spec = BUILDINGS[building.kind];
  const [subtitle, group] = MILITARY_INFO[building.kind];
  return subject(spec.name, subtitle, BUILDING_ICONS[building.kind]) +
    '<dl class="stats">' + stat("Vida", "house-hp") + stat("Fila", "bk-queue") + stat("População", "bk-pop") + '</dl>' +
    '<section class="panel-group"><h3>Tropas <small>' + group + '</small></h3>' + squadButtons(building) +
    '<div id="bk-training"><ul class="queue" id="bk-list"></ul><progress id="bk-progress" aria-label="Progresso do treino" max="1"></progress>' +
    '<p id="bk-note" class="note"></p>' + action("cancel-squad", "Cancelar último da fila", "close", "action-sub") + '</div></section>' +
    '<section class="panel-group"><h3>Ponto de encontro</h3><p id="bk-rally" class="note"></p>' + action("building-rally-clear", "Remover ponto de encontro", "flag", "action-sub") + '</section>' +
    '<section class="panel-group"><h3>Comandos</h3>' + action("demolish", "Demolir " + spec.name.toLowerCase(), "trash", "action-sub") + '</section>';
}

function updateBarracksPanel(building) {
  const rally=building.rally;
  uiWrite(byId("bk-rally"),"textContent",rally?(rally.target&&!rally.target.dead?"Atacar alvo marcado quando as tropas ficarem prontas.":"Enviar para ("+(Math.floor(rally.x??rally[0])+1)+", "+(Math.floor(rally.y??rally[1])+1)+") ao terminar o treino."):"Toque no chão para marcar a chegada ou em um inimigo para marcar o ataque das próximas tropas.");
  uiWrite(byId("action-building-rally-clear"),"hidden",!rally);
  uiWrite(byId("house-hp"), "textContent", format(building.hp) + "/" + format(building.maxHp));
  uiWrite(byId("bk-queue"), "textContent", building.queue.length + "/" + SQUAD_QUEUE);
  uiWrite(byId("bk-pop"), "textContent", uiSummary.population + "/" + uiSummary.popCap);
  for (const key of BUILDINGS[building.kind].trains) {
    const sq = SQUADS[key];
    const button = byId("sq-" + key);
    const requirement=village.squadRequirement(key),paid=village.canPay(sq.cost),full=building.queue.length>=SQUAD_QUEUE;
    const ok = !requirement && paid && !full;
    uiClass(button,"short",!ok);
    uiAttr(button,"aria-disabled",String(!ok));
    uiWrite(button,"title",requirement||(!paid?"Recursos insuficientes.":full?"Fila cheia.":sq.name));
  }
  const has = building.queue.length > 0;
  uiWrite(byId("bk-training"), "hidden", !has);
  if (!has) return;
  const current = SQUADS[squadOrderKey(building.queue[0])];
  const list=byId("bk-list"),queueKey=building.queue.map(squadOrderKey).join(",");
  if(list.dataset.queue!==queueKey){
    uiWrite(list,"innerHTML",building.queue.map(squadOrderKey).map((key,i)=>'<li class="'+(i===0?"now":"")+'" title="'+SQUADS[key].name+'">'+iconIn(SQUADS[key].symbol)+'<b>'+SQUADS[key].count+'</b></li>').join(""));list.dataset.queue=queueKey;
  }
  uiWrite(byId("bk-progress"),"value",building.training / current.time);
  const note = byId("bk-note");
  const blocked = village.barracksBlocked(building);
  uiClass(note,"warning",blocked);
  uiWrite(note, "textContent", blocked ? "População cheia: a tropa precisa de " + current.count + (current.count === 1 ? " vaga" : " vagas") + " — construa casas."
    : current.name + " · " + Math.ceil(current.time - building.training) + " s");
}

function towerMarkup(building) {
  return subject("Atalaia", "Base de arqueiros", "tower") +
    '<dl class="stats">' + stat("Vida", "house-hp") + stat("Ataque", "tw-atk", currentTowerAttack() + " · alc. " + TOWER_ATTACK.range) + stat("Visão", "tw-los", TOWER_ATTACK.los + " quadr.") + '</dl>' +
    '<p id="tw-state" class="note"></p><p class="note">O arqueiro de guarda atira sozinho em lobos e bandidos dentro do anel vermelho. O círculo tracejado é a área de visão.</p>' +
    '<section class="panel-group"><h3>Comandos</h3>' + action("demolish", "Demolir atalaia", "trash", "action-sub") + '</section>';
}

function farmMarkup(b) {
  return subject("Fazenda", "Plantação de trigo", "wheat", "#e9c35a") +
    '<dl class="stats">' + stat("Comida", "fm-food") + stat("Crescimento", "fm-growth") + stat("Fazendeiro", "fm-farmer") + '</dl>' +
    '<progress id="fm-progress" aria-label="Plantação" max="1"></progress><p id="fm-note" class="note"></p>' +
    '<section class="panel-group"><h3>Comandos</h3>' + action("farm-assign", "Enviar aldeão ocioso", "person", "action-primary") +
    action("farm-reseed", "Replantar", "wheat", "action-primary", costChips(FARM.reseed)) + action("demolish", "Demolir fazenda", "trash", "action-sub") + '</section>';
}

function updateFarmPanel(b) {
  const farmer = b.farmer && village.workers.includes(b.farmer) && b.farmer.target === b ? b.farmer : null;
  uiWrite(byId("fm-food"), "textContent", format(b.food) + "/" + BUILDINGS.fazenda.food);
  uiWrite(byId("fm-growth"), "textContent", b.exhausted ? "—" : percent(b.growth));
  uiWrite(byId("fm-farmer"), "textContent", farmer ? "Aldeão " + farmer.id : "Nenhum");
  const progress = byId("fm-progress");
  uiWrite(progress,"value",b.growth < 1 && !b.exhausted ? b.growth : b.food / BUILDINGS.fazenda.food);
  uiWrite(byId("fm-note"), "innerHTML", b.exhausted ? "<strong>Esgotada.</strong> Replante para cultivar de novo."
    : b.growth < 1 ? (farmer ? "O trigo está crescendo enquanto o fazendeiro cuida da terra." : "Sem fazendeiro, a plantação não cresce.")
    : (farmer ? "Trigo maduro: colhendo e levando ao moinho mais próximo." : "Trigo maduro esperando um fazendeiro."));
  uiWrite(byId("action-farm-assign"), "hidden", Boolean(farmer) || b.exhausted);
  uiWrite(byId("action-farm-assign"), "disabled", !village.workers.some(w => w.state === "ocioso"));
  uiWrite(byId("action-farm-reseed"), "hidden", !b.exhausted);
  uiWrite(byId("action-farm-reseed"), "disabled", !village.canPay(FARM.reseed));
}

// Madeireira e Pedreira: bônus e ponto de entrega do seu recurso.
function campMarkup(b) {
  const spec = BUILDINGS[b.kind], type = spec.post || spec.boosts, who = type === "madeira" ? "Lenhadores" : type === "pedra" ? "Pedreiros" : "Mineiros";
  return subject(spec.name, "Posto de coleta de " + RESOURCE[type].name.toLowerCase(), BUILDING_ICONS[b.kind], RESOURCE[type].color) +
    '<dl class="stats">' + stat("Vida", "house-hp") + stat("Estoque", "cp-stock") + stat(who, "cp-workers") + stat("Transporte", "cp-transport") + '</dl>' +
    '<label class="slider">Aldeões para trabalhar aqui <input id="cp-count" type="number" min="1" max="' + POSTO.slots + '" value="' + POSTO.slots + '"></label>' +
    action("post-assign", "Mandar aldeões", "people", "action-primary") + action("post-select", "Selecionar quem trabalha aqui", "people", "", '<span id="cp-select-count"></span>') +
    '<p class="note" id="cp-note"></p>' +
    '<section class="panel-group"><h3>Comandos</h3>' + action("demolish", "Demolir " + spec.name.toLowerCase(), "trash", "action-sub") + '</section>';
}

function updateCampPanel(b) {
  const type = BUILDINGS[b.kind].post || BUILDINGS[b.kind].boosts, ws = postWorkers(village, b);
  uiWrite(byId("house-hp"), "textContent", format(b.hp) + "/" + format(b.maxHp));
  uiWrite(byId("cp-stock"), "textContent", format(b.stored || 0, 0) + " / " + POSTO.cap);
  uiWrite(byId("cp-workers"), "textContent", ws.length + " / " + POSTO.slots);
  uiWrite(byId("cp-transport"), "textContent", b.transport ? "a caminho do Centro" : b.paused ? "parado: faltam 3 aldeões" : (b.stored || 0) >= POSTO.cap - .5 ? "chamando aldeões" : "—");
  uiWrite(byId("cp-select-count"), "textContent", ws.length ? "(" + ws.length + ")" : "");
  uiAttr(byId("action-post-select"), "aria-disabled", String(!ws.length));
  uiWrite(byId("cp-note"), "textContent", "Até " + POSTO.slots + " aldeões. Eles coletam " + RESOURCE[type].name.toLowerCase() + " perto do posto e entregam aqui. Com " + POSTO.cap + ", 3 aldeões levam a carga ao Centro (ociosos primeiro)." + (b.paused ? " Sem 3 aldeões livres, a produção fica parada." : ""));
}

function millMarkup() {
  return subject("Moinho", "Ponto de entrega de comida", "windmill") +
    '<dl class="stats">' + stat("Vida", "house-hp") + stat("Fazendas", "ml-farms") + stat("Fazendeiros", "ml-farmers") + '</dl>' +
    '<p class="note">Fazendeiros e coletores de comida entregam no moinho ou no Centro, o que estiver mais perto. Com o moinho pronto, as fazendas ficam liberadas.</p>' +
    '<section class="panel-group"><h3>Comandos</h3>' + action("demolish", "Demolir moinho", "trash", "action-sub") + '</section>';
}

function wallMarkup(b) {
  const spec = BUILDINGS[b.kind];
  const count = village.buildings.filter(o => o.kind === b.kind).length;
  return subject(spec.name, count + (count === 1 ? " trecho" : " trechos") + " no total", BUILDING_ICONS[b.kind]) +
    '<dl class="stats">' + stat("Vida", "house-hp") + stat("Ligações", "wl-links") + stat("Custo", "wl-cost", Object.entries(spec.cost).map(([t, n]) => n + " " + RESOURCE[t].name.toLowerCase()).join(" + ")) + '</dl>' +
    '<p class="note">Cada trecho detecta os vizinhos e muda de forma sozinho: ponta, reta, curva, T, cruz ou diagonal. Muros bloqueiam a passagem de inimigos e de aldeões.</p>' +
    '<section class="panel-group"><h3>Comandos</h3>' + action("demolish", "Demolir trecho", "trash", "action-sub") + '</section>';
}

function buildingMarkup(building) {
  if(building.kind==="curral"&&building.done)return subject("Curral","Pecuária","sheep")+'<p id="pec-info"></p><label>Quantidade para abater <input id="pec-count" type="number" min="1" max="10" value="1"></label>'+action("pec-abate","Abater","sheep")+action("pec-upgrade","Evoluir curral (60 madeira × nível)","hammer")+action("demolish","Demolir curral","trash");
  const spec = BUILDINGS[building.kind];
  if (building.kind === "cais" && building.done) return dockMarkup(building);
  if (building.kind === "fazenda" && building.done) return farmMarkup(building);
  if (building.kind === "moinho" && building.done) return millMarkup(building);
  if (BUILDINGS[building.kind].boosts && building.done) return campMarkup(building);
  if (spec.wall && building.done) return wallMarkup(building);
  if (spec.trains && building.done) return barracksMarkup(building);
  if (spec.tower && building.done) return towerMarkup(building);
  if (building.kind !== "casa") {
    return subject(spec.name + " (fundação)", "Em construção", BUILDING_ICONS[building.kind]) +
      '<dl class="stats">' + stat("Vida", "house-hp") + stat("Progresso", "house-progress-label") + stat("Construtores", "house-builders") + '</dl>' +
      '<progress id="house-progress" aria-label="Progresso da construção" max="1"></progress><p id="house-note" class="note"></p>' +
      '<section class="panel-group"><h3>Comandos</h3>' + action("house-builders", "Enviar ociosos à obra", "hammer", "action-primary") +
      action("demolish", "Cancelar fundação", "close", "", '<span id="refund-label"></span>') + '</section>';
  }
  if (building.done) {
    return subject("Casa", "+" + currentHousePop() + " de população", "house") +
      '<dl class="stats">' + stat("Vida", "house-hp") + stat("População", "house-pop", "+" + currentHousePop()) + stat("Total", "house-total") + '</dl>' +
      '<p class="note">Cada casa abriga 5 aldeões. O limite de população é ' + POP_MAX + '.</p>' +
      '<section class="panel-group"><h3>Comandos</h3>' + action("demolish", "Demolir casa", "trash", "action-sub") + '</section>';
  }
  return subject("Casa (fundação)", "Em construção", "house") +
    '<dl class="stats">' + stat("Vida", "house-hp") + stat("Progresso", "house-progress-label") + stat("Construtores", "house-builders") + '</dl>' +
    '<progress id="house-progress" aria-label="Progresso da construção" max="1"></progress><p id="house-note" class="note"></p>' +
    '<section class="panel-group"><h3>Comandos</h3>' + action("house-builders", "Enviar ociosos à obra", "hammer", "action-primary") +
    action("demolish", "Cancelar fundação", "close", "", '<span id="refund-label"></span>') + '</section>';
}

function updateBuildingPanel(building) {
  if(building.kind==="curral"&&building.done){uiWrite(byId("pec-info"),"textContent",`Nível ${curralLevel(building)} | Ovelhas ${curralCount(building)}/${CAP_CURRAL[curralLevel(building)]} | Reservadas ${building.reserved||0} | Fila de abate ${building.pecSlaughter||0} | ${Math.ceil(building.pecTimer||0)} s | ${building.pecUpgrade?"Evolução: "+Math.ceil(building.pecUpgrade)+" s":""}`);return;}
  if(building.kind === "cais" && building.done){updateDockPanel(building);return;}
  if (BUILDINGS[building.kind].trains && building.done) { updateBarracksPanel(building); return; }
  if (building.kind === "fazenda" && building.done) { updateFarmPanel(building); return; }
  if (BUILDINGS[building.kind].boosts && building.done) { updateCampPanel(building); return; }
  if ((building.kind === "moinho" || BUILDINGS[building.kind].wall) && building.done) {
    uiWrite(byId("house-hp"), "textContent", format(building.hp) + "/" + format(building.maxHp));
    if (building.kind === "moinho") {
      const farms = village.buildings.filter(b => b.kind === "fazenda" && b.done);
      uiWrite(byId("ml-farms"), "textContent", farms.filter(f => !f.exhausted).length + "/" + farms.length);
      uiWrite(byId("ml-farmers"), "textContent", village.workers.filter(w => w.task === "cultivar").length);
    } else {
      uiWrite(byId("wl-links"), "textContent", wallLinks(building.kind, building.x, building.y).length);
    }
    return;
  }
  if (BUILDINGS[building.kind].tower && building.done) {
    uiWrite(byId("house-hp"), "textContent", format(building.hp) + "/" + format(building.maxHp));
    uiWrite(byId("tw-state"), "innerHTML", building.target ? "<strong>Atirando em " + UNIT_TYPES[building.target.type]?.name.toLowerCase() + "!</strong>" : "De guarda — nenhum inimigo à vista.");
    return;
  }
  uiWrite(byId("house-hp"), "textContent", format(building.hp) + "/" + format(building.maxHp));
  if (building.done) {
    uiWrite(byId("house-total"), "textContent", uiSummary.population + "/" + uiSummary.popCap);
    return;
  }
  const n = village.buildersOf(building);
  uiWrite(byId("house-progress-label"), "textContent", percent(building.progress));
  uiWrite(byId("house-builders"), "textContent", n);
  uiWrite(byId("house-progress"),"value",building.progress);
  uiWrite(byId("house-note"), "textContent", n
    ? Math.ceil(village.remainingBuild(building)) + " s restantes (fórmula do AoE: 3 × " + BUILDINGS[building.kind].time + " s ÷ (construtores + 2))"
    : "Aguardando aldeões. Selecione aldeões e toque na fundação.");
  uiWrite(byId("action-house-builders"), "disabled", !village.workers.some(worker => worker.state === "ocioso"));
  uiWrite(byId("refund-label"), "innerHTML", building.started ? "sem reembolso" :
    Object.entries(building.paidCost || BUILDINGS[building.kind].cost).map(([t, n]) => iconIn(t) + "+" + n).join(" "));
}

function squadMarkup(squad) {
  if (squad.selectionOnly) return groupTroopMarkup(squad);
  const spec = SQUADS[squad.key];
  const unit = UNIT_TYPES[spec.unit];
  return subject(squad.name, '<span id="sq-count"></span>', spec.symbol, "#b9d4ff") +
    '<dl class="stats">' + stat("Visão", "sq-los", unit.los + " quadr.") + '</dl>' +
    (spec.unit === 'lanceiro' ? '<p class="note">Especialista contra cavalaria.</p>' : '') +
    (unit.minRange ? '<p class="note">Alcance mínimo de ' + unit.minRange + ' quadrados: proteja a ' + unit.name.toLowerCase() + ' com outras tropas.</p>' : '') +
    '<p id="sq-state" class="note"></p>' +
    '<section class="panel-group"><h3>Ordens</h3><div class="command-grid" role="group" aria-label="Ordens">' +
    '<button type="button" class="cmd" data-action="stop" id="cmd-stop" aria-label="Parar"><kbd>S</kbd>' + iconIn("stop") + '<span class="cmd-name">Parar</span></button>' +
    '</div><p class="note">Toque no chão para mover em formação ou num inimigo para atacar. Dentro do círculo de visão, a tropa ataca sozinha.</p></section>';
}

function updateSquadPanel(squad) {
  if (squad.selectionOnly) { updateGroupTroopPanel(squad); return; }
  const spec = SQUADS[squad.key];
  uiWrite(byId("sq-count"), "textContent", squad.members.length + " de " + spec.count + " homens");
  const fighting = squad.members.some(u => u.target);
  const moving = squad.members.some(u => u.route.length || u.goal);
  uiWrite(byId("sq-state"), "textContent", troopMovementSummary(squad.members));
}

function enemyMarkup(unit) {
  const spec = UNIT_TYPES[unit.type];
  return subject(spec.name, unit.team === "fera" ? "Fera selvagem" : "Inimigo", unit.type === "lobo" ? "wolf" : spec.mounted ? "horse" : "sword", "#ff9c88") +
    '<dl class="stats">' + stat("Visão", "en-los", spec.los + " quadr.") + '</dl>' +
    '<p class="note">' + (unit.team === "fera" ? "Lobos atacam aldeões e tropas que entram no seu território."
      : "Bandidos guardam o acampamento. Derrote todos para saquear 100 de ouro.") + ' Selecione uma tropa e toque no inimigo para atacar.</p>';
}

// V176: aba Informações — o que antes enchia o painel do Centro (bônus, abrigo, moradia), com ícones.
const infoTile=(simbolo,id,rotulo)=>'<div class="info-tile">'+iconIn(simbolo)+'<b id="'+id+'"></b><small>'+rotulo+'</small></div>';
function infoCentroMarkup(){
  return '<h2 class="economy-title">'+iconIn("hall")+' Centro</h2>'+
    '<section class="panel-group info-bloco"><h3>'+iconIn("shield")+' Bônus do Centro</h3><div class="info-tiles">'+
      infoTile("sword","info-bonus-tropas","ataque das tropas")+infoTile("sack","info-bonus-carga","carga dos aldeões")+infoTile("tower","info-bonus-torre","ataque das torres")+'</div></section>'+
    '<section class="panel-group info-bloco"><h3>'+iconIn("hall")+' Abrigo</h3><div class="info-tiles">'+
      infoTile("people","info-abrigo-dentro","dentro do Centro")+infoTile("boot","info-abrigo-chegando","correndo para cá")+'</div>'+
      '<p id="abrigo-note" class="note"></p>'+action("retirar-aldeoes","Retirar aldeões","people","action-primary")+'</section>'+
    '<section class="panel-group info-bloco"><h3>'+iconIn("house")+' Moradia</h3><div class="info-tiles">'+
      infoTile("hall","info-mora-centro","vagas do Centro")+infoTile("house","info-mora-casas","casas prontas")+infoTile("hammer","info-mora-obras","casas em obra")+'</div>'+
      '<p id="housing-note" class="note"></p></section>';
}
function updateInfoCentro(){
  const hall=village.hall,ab=village.abrigados?village.abrigados():[],dentro=ab.filter(w=>w.noCentro).length;
  uiWrite(byId("info-bonus-tropas"),"textContent","+"+((hall.level-1)*10)+"%");
  uiWrite(byId("info-bonus-carga"),"textContent","+"+((hall.level-1)*5)+"%");
  uiWrite(byId("info-bonus-torre"),"textContent","+"+Math.max(0,(hall.level-1)*15));
  uiWrite(byId("info-abrigo-dentro"),"textContent",dentro);
  uiWrite(byId("info-abrigo-chegando"),"textContent",ab.length-dentro);
  uiWrite(byId("abrigo-note"),"textContent",ab.length?"Tire-os quando o perigo passar: cada um volta ao que fazia.":"Quando um aldeão vê inimigo, ele corre e entra no Centro.");
  uiWrite(byId("action-retirar-aldeoes"),"disabled",!ab.length);
  const casas=village.buildings.filter(b=>b.kind==="casa"),prontas=casas.filter(b=>b.done).length;
  uiWrite(byId("info-mora-centro"),"textContent",village.level.pop);
  uiWrite(byId("info-mora-casas"),"textContent",prontas+" (+"+prontas*currentHousePop()+")");
  uiWrite(byId("info-mora-obras"),"textContent",casas.length-prontas);
  uiWrite(byId("housing-note"),"innerHTML","Selecione um aldeão e use <strong>Construir › Casa</strong> (Q).");
}

// V176: aba Bandeira — a da sua vila em destaque e as dos vizinhos.
function updateFlagPanel(){
  const painel=byId("flag-panel");if(!painel||typeof Bandeiras==="undefined")return;
  const vizinhos=[[village.rival,"Caldrogo"],[village.gnomes,"Comandante"]].filter(([v])=>v);
  const chave=JSON.stringify(Bandeiras.daVila(village))+"|"+vizinhos.map(([v,n])=>n).join(",");
  if(painel.dataset.chave===chave)return;painel.dataset.chave=chave;
  const rc=Bandeiras.daVila(village);
  uiWrite(painel,"innerHTML",'<h2 class="economy-title">'+iconIn("flag")+' Bandeira da vila</h2>'+
    '<div class="flag-vitrine">'+Bandeiras.svg(rc,{largura:260,altura:174})+'</div>'+
    '<p class="note flag-legenda">'+[Bandeiras.RECORTES[rc.recorte]?.nome,Bandeiras.PADROES[rc.padrao]?.nome,Bandeiras.SIMBOLOS[rc.simbolo]?.nome].filter(Boolean).join(" · ")+'</p>'+
    '<div class="flag-botoes">'+action("bandeira","Editar bandeira","flag","action-primary")+action("bandeira-sortear","Sortear outra","hourglass","action-sub")+'</div>'+
    (vizinhos.length?'<section class="panel-group"><h3>'+iconIn("sword")+' Vizinhos</h3><div class="flag-vizinhos">'+vizinhos.map(([v,n])=>'<figure>'+Bandeiras.svg(Bandeiras.daVila(v),{largura:96,altura:64})+'<figcaption>'+n+'</figcaption></figure>').join("")+'</div></section>':""));
}

function updateEconomy(){
  if(!economyPanel.dataset.built){
    uiWrite(economyPanel,"innerHTML",infoCentroMarkup()+'<h2 class="economy-title">'+iconIn("chart")+' Economia</h2><p class="note">Entregas por minuto nos últimos 60 s de jogo.</p>'+ 
      '<table class="economy-grid"><thead><tr><th scope="col">Recurso</th><th scope="col">Aldeões</th><th scope="col">Real</th><th scope="col">Teórico</th></tr></thead>'+ 
      '<tbody id="resources-table">'+TYPES.map(type=>'<tr style="--res:'+RESOURCE[type].color+'"><td>'+RESOURCE[type].name+'</td><td id="eco-workers-'+type+'"></td><td id="eco-income-'+type+'"></td><td id="eco-ideal-'+type+'"></td></tr>').join('')+'</tbody></table><p class="note">O valor teórico supõe coleta contínua.</p>'+ 
      '<div class="panel-group"><h3>Aldeões</h3><p class="note" id="economy-workers"></p></div>');
    economyPanel.dataset.built="true";uiInvalidate("economy");
  }
  updateInfoCentro();
  const rows=village.economy(),inputs=[uiSummary.idle,uiSummary.builders];
  for(const r of rows)inputs.push(r.workers,r.income,r.ideal);
  if(!uiChanged("economy",inputs)){interfaceStats.economySkips++;return;}interfaceStats.economyUpdates++;
  for(const {type,workers,income,ideal}of rows){uiWrite(byId("eco-workers-"+type),"textContent",workers);uiWrite(byId("eco-income-"+type),"textContent",format(income,1));uiWrite(byId("eco-ideal-"+type),"textContent",format(ideal,1));}
  uiWrite(byId("economy-workers"),"textContent",uiSummary.idle+" ociosos · "+uiSummary.builders+" construindo");
}
let uiSummary=null,lastUIClock=-1,lastUIResult=null;
function captureUISummary(){
  const summary={idle:0,builders:0,houses:0,sites:0,farmers:0,farms:0,activeFarms:0,buildersByTarget:new Map(),collectors:new Map(),structures:[]};
  for(const a of village.workers){if(a.state==="ocioso")summary.idle++;if(a.state==="construindo"){summary.builders++;summary.buildersByTarget.set(a.target,(summary.buildersByTarget.get(a.target)||0)+1);}if(a.task==="cultivar")summary.farmers++;if(a.state==="coletando")summary.collectors.set(a.target,(summary.collectors.get(a.target)||0)+1);}
  for(const b of village.buildings){if(!b.done)summary.sites++;if(b.kind==="casa"&&b.done)summary.houses++;if(b.kind==="fazenda"&&b.done){summary.farms++;if(!b.exhausted)summary.activeFarms++;}summary.structures.push(b,b.kind,b.done,b.exhausted,b.x,b.y);}
  const equipe = globalThis.EQUIPE_LOCAL || "jogador";
  summary.population = village.workers.length;
  for (const u of village.units) if (u.team === equipe) summary.population++;
  for (const b of village.boats || []) if (!b.dead && (b.team ?? "jogador") === equipe) summary.population++;
  summary.popCap=Math.min(POP_MAX,village.level.pop+summary.houses*currentHousePop());summary.populationBlocked=village.hall.queue>0&&summary.population>=summary.popCap;
  return summary;
}
function selectedUIInputs(layout){
  const s=selection,a=[layout,s.kind,hoveredCommand],money=()=>{for(const t of TYPES)a.push(village.stock[t]);};
  const population=()=>a.push(uiSummary.population,uiSummary.popCap,uiSummary.idle);
  if(s.kind==="hall"){
    const h=village.hall;money();population();a.push(h,h.hp,h.level,h.upgrading,h.progress,h.training,h.queue,h.rally,h.rally?.x,h.rally?.y,h.rally?.node?.type,uiSummary.houses,uiSummary.sites,uiSummary.buildersByTarget.get(h)||0,village.boatQueue,village.boatTraining);
  }else if(s.kind==="workers"){
    money();a.push(village.hall.level,placing?.kind,...uiSummary.structures);
    for(const w of s.workers)a.push(w);
  }else if(s.kind==="building"){
    const b=s.building;money();population();a.push(village.hall.level,b,b.hp,b.maxHp,b.done,b.progress,b.started,b.training,b.rally,b.rally?.x,b.rally?.y,b.rally?.target?.dead,b.boatQueue,b.boatTraining,...(b.queue||[]),b.target,b.target?.type,b.food,b.growth,b.exhausted,b.farmer,village.workers.includes(b.farmer),b.farmer?.target===b,uiSummary.buildersByTarget.get(b)||0,uiSummary.farms,uiSummary.activeFarms,uiSummary.farmers,...uiSummary.structures);
  }else if(s.kind==="squad"){
    a.push(s.squad);for(const u of s.squad.members)a.push(u,u.type,Boolean(u.target),Boolean(u.route.length||u.goal),u.moveIntent?.status,u.motionStatus,Boolean(u._navigationPending));
  }else if(s.kind==="unit")a.push(s.unit);
  else if(s.kind==="boat")a.push(s.boat,s.boat.state,s.boat.cargo,s.boat.castTime);
  else if(s.kind==="fish")a.push(s.fish,s.fish.amount,village.boats.filter(b=>b.school===s.fish&&b.auto).length);
  else if(s.kind==="node"){a.push(s.node,s.node.amount,uiSummary.collectors.get(s.node)||0);const jz=village.jazidaInfo?.(s.node);if(jz)a.push(Math.round(jz.remaining),jz.members.length,jz.slots,jz.sources,jazidaRivalCount(s.node));}
  else if(s.kind==="sheep")a.push(s.sheep,s.sheep.state,s.sheep.vx,s.sheep.vy);
  return a;
}
function pollInterface(){if(village.time===lastUIClock&&village.result===lastUIResult){interfaceStats.pollSkips++;return;}updateInterface();}

function updateInterface() {
  interfaceStats.refreshes++;lastUIClock=village.time;lastUIResult=village.result;uiSummary=captureUISummary();
  const hall = village.hall,idle=uiSummary.idle;
  inventory.forEach(({ count, item, value, cap }, i) => {
    const type = TYPES[i];
    const amount = type ? Math.floor(village.stock[type] + .0001) : uiSummary.population;
    const max = type ? village.level.storage : uiSummary.popCap;
    const label = type ? RESOURCE[type].name : "População";
    const key = type || "pop";
    if(!uiChanged("stock-"+key,[amount,max,!type?uiSummary.houses:0,!type?uiSummary.populationBlocked:false]))return;
    if (lastStock[key] !== undefined && lastStock[key] !== amount) {
      const diff = amount - lastStock[key];
      if (diff > 0 && type && typeof LimpaTela !== "undefined") LimpaTela.receber(type);
    }
    if (!type && lastStock.popCap !== undefined && lastStock.popCap !== max) {
      uiPulse(item);
    }
    lastStock[key] = amount;
    if (!type) lastStock.popCap = max;
    uiWrite(value, "textContent", format(amount));
    uiWrite(cap, "textContent", "/" + format(max));
    uiClass(count,"full",amount >= max);
    uiClass(item,"alert",!type && uiSummary.populationBlocked);
    uiWrite(item, "title", label + ": " + format(amount) + " de " + format(max) +
      (!type ? " · " + uiSummary.houses + (uiSummary.houses === 1 ? " casa" : " casas") + " (+" + currentHousePop() + " cada, máx. " + POP_MAX + ")" : ""));
  });
  updatePlacementBanner();
  uiWrite(byId("rival-label"),"textContent","Rival · N"+(village.ai?.attackLevel||1));
  uiWrite(byId("rival-base"),"title","Caldrogo: "+(village.ai?.mode||"")+" — clique para ver a Fortaleza");
  uiWrite(byId("idle-count"), "textContent", idle);
  uiWrite(byId("idle"), "disabled", idle === 0 && !(village.jornada?.objetivo && !village.jornada.fim && !village.jornada.capituloConcluido));
  if(uiChanged("clock",[Math.floor(village.time)]))uiWrite(byId("clock"), "textContent", timeLabel(village.time));
  if (selection.kind === "node" && selection.node.amount <= 0) setSelection({ kind: "none" }, false);
  if (selection.kind === "building" && !village.buildings.includes(selection.building)) setSelection({ kind: "none" }, false);
  if (selection.kind === "squad" && selection.squad.selectionOnly) {
    selection.squad.members = selection.squad.members.filter(u => village.units.includes(u) && !u.dead);
    if (!selection.squad.members.length) setSelection({ kind: "none" }, false);
  }
  if (selection.kind === "squad" && !selection.squad.selectionOnly && !village.squads.includes(selection.squad)) setSelection({ kind: "none" }, false);
  if (selection.kind === "boat" && (!village.boats.includes(selection.boat) || selection.boat.dead)) setSelection({ kind: "none" }, false);
  if (selection.kind === "unit" && !village.units.includes(selection.unit)) setSelection({ kind: "none" }, false);
  if (selection.kind === "workers" && selection.workers.some(w => !village.workers.includes(w))) {
    const alive = selection.workers.filter(w => village.workers.includes(w));
    setSelection(alive.length ? { kind: "workers", workers: alive } : { kind: "none" }, false);
  }
  if (selection.kind === "sheep" && !village.sheep.includes(selection.sheep)) {
    const carcass = selection.sheep.carcass;
    setSelection(carcass && carcass.amount > 0 ? { kind: "node", node: carcass } : { kind: "none" }, false);
  }
  syncSidebar();
  if (economyOpen) { if (abaLateral === "flag") updateFlagPanel(); else updateEconomy(); return; }

  const { kind, workers, node, building, sheep, squad, unit, boat, fish } = selection;
  const layoutBase = kind === "hall" ? "hall-" + hall.level + "-" + hall.upgrading + "-" + alquimiaLiberada(village) :
    kind === "building" ? "building-" + building.id + "-" + building.kind + "-" + building.done :
    kind === "sheep" ? "sheep-" + sheep.id :
    kind === "squad" ? "squad-" + squad.id + "-" + squad.key :
    kind === "boat" ? "boat-" + boat.id : kind === "fish" ? "fish-" + fish.id :
    kind === "unit" ? "unit-" + unit.id + "-" + unit.type :
    kind === "workers" ? workers.map(worker => worker.id).join("-") :
    kind === "node" ? (village.jazidaInfo?.(node) ? "jazida-" + village.jazidaInfo(node).dep.id : "node-" + node.x + "-" + node.y + "-" + node.type + "-" + node.kind + "-" + node.porte) : "none";
  const target=kind==="hall"?hall:building||squad||unit||boat||fish||node||sheep;
  const layout=layoutBase+"-"+(kind==="workers"?workers.map(uiObjectKey).join(","):uiObjectKey(target));

  const layoutChanged=selectionPanel.dataset.layout!==layout;
  if (layoutChanged) {
    selectionPanel.dataset.layout = layout;
    if (kind === "hall") uiWrite(selectionPanel, "innerHTML", hallPanel());
    else if (kind === "building") { uiWrite(selectionPanel, "innerHTML", buildingMarkup(building)); commandInfo(hoveredCommand); }
    else if (kind === "squad") uiWrite(selectionPanel, "innerHTML", squadMarkup(squad));
    else if (kind === "unit") uiWrite(selectionPanel, "innerHTML", enemyMarkup(unit));
    else if (kind === "boat") uiWrite(selectionPanel, "innerHTML", fishingBoatMarkup(boat));
    else if (kind === "fish") uiWrite(selectionPanel, "innerHTML", fishSchoolMarkup(fish));
    else if (kind === "sheep") {
      uiWrite(selectionPanel, "innerHTML", subject("Ovelha", "Rebanho de " + village.sheep.filter(s => s.herd === sheep.herd).length, "sheep", "#f3ecd9") +
        '<dl class="stats">' + stat("Comida", "sheep-food", "100") + stat("Estado", "sheep-state") + stat("Velocidade", "sheep-speed") + '</dl>' +
        '<label>Aldeões para ordenhar <input id="pec-workers" type="number" min="1" max="200" value="1"></label>'+action("pec-order","Ordenhar (5 madeira + 25 comida por ovelha)","sheep")+'<p class="note">Ovelhas pastam em grupo e fogem quando um aldeão chega perto. Selecione aldeões e toque na ovelha para abatê-la: ela para, e a carcaça rende <strong>100 de comida</strong> (coleta de 0,33/s, como no AoE).</p>');
    }
    else if (kind === "workers") { uiWrite(selectionPanel, "innerHTML", workersMarkup(workers) + workerHelp); abrirCategoriaObra(); commandInfo(hoveredCommand); }
    else if (kind === "node" && village.jazidaInfo?.(node)) uiWrite(selectionPanel, "innerHTML", jazidaMarkup(node));
    else if (kind === "node") {
      uiWrite(selectionPanel, "innerHTML", subject(resourceNodeTitle(node), RESOURCE[node.type].name,
        node.kind === "ovelha" ? "sheep" : node.type, node.kind === "ovelha" ? "#f3ecd9" : RESOURCE[node.type].color) +
        '<dl class="stats">' + stat("Restante", "node-amount") + stat("Coletores", "node-workers") + '</dl>' +
        '');
    } else {
      uiWrite(selectionPanel, "innerHTML", subject("Selecione no mapa", "", "pointer", "", false) +
        '<p class="note">Selecione o Centro da Cidade para ver as melhorias, um recurso para consultar a reserva ou um aldeão para dar ordens.</p>');
    }
  }
  const panelChanged=uiChanged("selection",selectedUIInputs(layout));
  if(!layoutChanged&&!panelChanged){interfaceStats.panelSkips++;return;}interfaceStats.panelUpdates++;
  if (kind === "hall") updateHallPanel();
  else if (kind === "building") { updateBuildingPanel(building); if (hoveredCommand) commandInfo(hoveredCommand); }
  else if (kind === "squad") updateSquadPanel(squad);
  else if (kind === "unit") { /* V62: sem estatísticas de vida/dano. */ }
  else if (kind === "boat") updateFishingBoatPanel(boat);
  else if (kind === "fish") updateFishSchoolPanel(fish);
  else if (kind === "sheep") {
    uiWrite(byId("sheep-state"), "textContent", { pastando: "Pastando", andando: "Andando", alerta: "Em alerta", fugindo: "Fugindo!", capturada: "Capturada" }[sheep.state]);
    uiWrite(byId("sheep-speed"), "textContent", format(Math.hypot(sheep.vx, sheep.vy), 1) + " q/s");
  }
  else if (kind === "workers") { updateWorkersPanel(workers); if (hoveredCommand) commandInfo(hoveredCommand); }
  else if (kind === "node" && village.jazidaInfo?.(node)) updateJazidaPanel(node);
  else if (kind === "node") {
    uiWrite(byId("node-amount"), "textContent", format(node.amount, 1));
    uiWrite(byId("node-workers"), "textContent", village.workers.filter(worker => worker.target === node && worker.state === "coletando").length);
  }
}

function syncSidebar(){
  const visible=(selection.kind!=="none"&&selectionPanelOpen)||economyOpen;
  uiWrite(document.querySelector(".sidebar"),"hidden",!visible);
  uiWrite(byId("sidebar-fundo"),"hidden",!visible); // V180: no celular a caixa fica no meio; tocar fora fecha
}

// V123: todo painel de configuração passa por este ponto antes de abrir.
function abrirPainelUnico(tipo){
  if(tipo!=="gnomeMarket"&&byId("gnome-market"))uiWrite(byId("gnome-market"),"hidden",true);
  for(const [key,id]of [["help","instructions"],["audit","audit-panel"]]){const p=byId(id);if(tipo!==key&&p?.open&&typeof p.close==="function")p.close();}
  const fechar=(painel,botao)=>{const p=byId(painel);if(p)uiWrite(p,"hidden",true);const b=byId(botao);if(b){uiAttr(b,"aria-expanded","false");uiClass(b,"active",false);}};
  if(tipo!=="workers")fechar("workers-panel","workers-toggle");
  if(tipo!=="troops"){
    if(!byId("troops-panel")?.hidden)setTroopsOpen(false);
    if(!byId("troops-order-cancel")?.hidden){troopCommand=null;uiWrite(byId("troops-order-cancel"),"hidden",true);}
  }
  if(tipo!=="potion"){
    fechar("potion-fan","potion-shop");
    if(document.body.classList.contains("potion-aim")){Pocoes.armed=null;view.potionAim=null;document.body.classList.remove("potion-aim");}
  }
  if(tipo!=="mark"){if(view.markMode)setMarkMode(null);fechar("mark-panel","mark-toggle");}
  if(tipo!=="settings")uiWrite(byId("sound-panel"),"hidden",true);
  if(tipo!=="selection"){
    selectionPanelOpen=false;economyOpen=false;abaLateral="selection";uiWrite(economyPanel,"hidden",true);uiWrite(byId("flag-panel"),"hidden",true);uiWrite(selectionPanel,"hidden",false);
    uiAttr(byId("selection-tab"),"aria-pressed","true");uiAttr(byId("economy-tab"),"aria-pressed","false");uiAttr(byId("flag-tab"),"aria-pressed","false");syncSidebar();
  }
}

// V176: três abas — Seleção, Informações (antiga Economia) e Bandeira.
let abaLateral = "selection";
function setSideTab(aba) {
  if(aba!=="selection")abrirPainelUnico("selection");
  abaLateral = aba; economyOpen = aba !== "selection";
  uiWrite(selectionPanel, "hidden", aba !== "selection");
  uiWrite(economyPanel, "hidden", aba !== "info");
  uiWrite(byId("flag-panel"), "hidden", aba !== "flag");
  uiAttr(byId("selection-tab"),"aria-pressed",String(aba === "selection"));
  uiAttr(byId("economy-tab"),"aria-pressed",String(aba === "info"));
  uiAttr(byId("flag-tab"),"aria-pressed",String(aba === "flag"));
  updateInterface();
}
function setEconomy(open) { setSideTab(open ? "info" : "selection"); }

let hoveredCommand = null;

function startPlacement(kind = "casa") {
  if (selection.kind !== "workers") { showToast("Selecione um aldeão para construir."); return; }
  { const cat = BUILD_CATS.find(c => c.itens.includes(kind)); if (cat && cat.id !== buildCatAberta) abrirCategoriaObra(cat.id); } // V177
  const spec = BUILDINGS[kind];
  const requirement = village.buildRequirement(kind);
  if (requirement) { showToast(requirement); return; }
  if (!village.canPay(village.buildingCost(kind))) { showToast("Recursos insuficientes para " + spec.name.toLowerCase() + "."); return; }
  placing = { kind };
  view.placement = null;
  canvas.classList.add("placing");
  // V180: no celular a caixa sai da frente para escolher o lugar da obra
  if (typeof matchMedia === "function" && matchMedia("(max-width: 720px), (max-height: 500px)").matches) { selectionPanelOpen = false; syncSidebar(); }
  updateInterface();
}

let tutorialColetaMostrado = false;
function mostrarTutorialColeta() {
  if (tutorialColetaMostrado || typeof innerWidth !== "number") return;
  tutorialColetaMostrado = true;
  const mensagem = "Meu rei, sem uma base de coleta, seus aldeões carregam só 50% por viagem ao coletar madeira, pedra ou ouro. Construa a base perto de onde eles coletam para encurtar o caminho. Eles entregam ali, e quando o estoque da base enche, os recursos são levados ao Centro da Cidade para seu uso.";
  const painel = document.createElement("section");
  painel.className = "tutorial-coleta";
  painel.setAttribute("aria-labelledby", "tutorial-coleta-titulo");
  painel.innerHTML = `<header><b aria-hidden="true">!</b><h2 id="tutorial-coleta-titulo">Atenção, meu rei</h2></header>
    <p class="tutorial-coleta-leitor">${mensagem}</p>
    <p class="tutorial-coleta-digitacao" aria-hidden="true"><span>${mensagem}</span><span></span></p>
    <div class="tutorial-coleta-acoes"><button type="button" data-sugerir>${icon(BUILDING_ICONS.madeireira)}<span>Construir Madeireira<small>Planta grátis</small></span></button>
    <button type="button" data-fechar>Fechar dica</button></div>`;
  const texto = painel.querySelector(".tutorial-coleta-digitacao span:last-child");
  const reduzir = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let letras = reduzir ? mensagem.length : 0;
  texto.textContent = mensagem.slice(0, letras);
  const digitar = setInterval(() => {
    texto.textContent = mensagem.slice(0, letras += 3);
    if (letras >= mensagem.length) clearInterval(digitar);
  }, 24);
  const fechar = () => { clearInterval(digitar); painel.remove(); };
  painel.querySelector("[data-fechar]").onclick = fechar;
  painel.querySelector("[data-sugerir]").onclick = () => {
    if (!village.podeUsarMadeireiraTutorial()) { fechar(); showToast("A planta grátis da Madeireira já não está disponível."); return; }
    const local = sugerirMadeireira();
    if (!local) { showToast("Precisa de um aldeão e de um espaço livre perto da madeira."); return; }
    const { x, y, aldeao } = local;
    setSelection({ kind: "workers", workers: [aldeao] }, false);
    placing = { kind: "madeireira", tutorial: true };
    view.placement = { x, y, kind: placing.kind, valid: true };
    canvas.classList.add("placing");
    view.centerOn(x + 1, y + 1);
    fechar();
    updateInterface();
    byId("placement-confirmar-tutorial").focus();
  };
  document.body.appendChild(painel);
}

function sugerirMadeireira() {
  const { x: cx, y: cy } = village.hall;
  const perto = (a, x, y) => distanceSq(a.x, a.y, x, y);
  const fontes = [...village.nodes.values()].filter(n => n.type === "madeira" && n.amount > 0)
    .sort((a, b) => perto(a, cx, cy) - perto(b, cx, cy)).slice(0, 16);
  const aldeoes = village.workers.filter(w => !w.dead && !w.embarked);
  if (!aldeoes.length) return null;
  const tamanho = BUILDINGS.madeireira.size;
  for (const fonte of fontes) {
    const locais = [];
    for (let y = fonte.y - 4; y <= fonte.y + 3; y++) for (let x = fonte.x - 4; x <= fonte.x + 3; x++) {
      if (!village.placementProblem(x, y, tamanho, "madeireira")) locais.push({ x, y });
    }
    locais.sort((a, b) => perto(a, fonte.x - 1, fonte.y - 1) - perto(b, fonte.x - 1, fonte.y - 1));
    for (const local of locais) {
      const acessos = village.around(local.x, local.y, tamanho);
      aldeoes.sort((a, b) => Number(a.state !== "ocioso") - Number(b.state !== "ocioso") || perto(a, local.x, local.y) - perto(b, local.x, local.y));
      const aldeao = aldeoes.find(w => village.path(Math.floor(w.x), Math.floor(w.y), acessos));
      if (aldeao) return { ...local, aldeao };
    }
  }
  return null;
}

function confirmarMadeireiraTutorial() {
  if (!placing?.tutorial || !view.placement) return;
  const { x, y } = view.placement;
  const aldeoes = selection.kind === "workers" ? selection.workers.filter(w => !w.dead && village.workers.includes(w)) : [];
  const problema = village.placementProblem(x, y, BUILDINGS.madeireira.size, "madeireira");
  if (problema) { showToast(problema); return; }
  if (!aldeoes.length) { stopPlacement(); showToast("Selecione um aldeão para construir."); return; }
  const resultado = village.placeBuilding("madeireira", x, y, aldeoes, false, true);
  if (typeof resultado === "string") { showToast(resultado); return; }
  view.showDestination(x + 1, y + 1);
  stopPlacement();
}

function iniciarCasaCampeonato() {
  if (!globalThis.salaAtual?.info.casasCampeonato) return;
  placing = { kind: "casa", campeonato: true };
  view.placement = null;
  canvas.classList.add("placing");
  updateInterface();
}

function localCasaCampeonato(x, y) {
  return distanceSq(x, y, village.hall.x, village.hall.y) <= 12 ** 2 &&
    !village.placementProblem(x, y, BUILDINGS.casa.size, "casa");
}

function stopPlacement() {
  placing = null;
  view.placement = null;
  canvas.classList.remove("placing");
  updateInterface();
}

function updatePlacementBanner() {
  const banner = byId("placement");
  uiWrite(banner, "hidden", !placing);
  uiWrite(byId("placement-confirmar-tutorial"), "hidden", !placing?.tutorial);
  if (!placing) return;
  const spec = BUILDINGS[placing.kind];
  const affordable = placing.tutorial || placing.campeonato || village.canPay(village.buildingCost(placing.kind));
  if(!uiChanged("placement",[placing.kind,village.hall.level,Boolean(placing.start),coarse,affordable,Boolean(placing.tutorial),Boolean(placing.campeonato)]))return;
  uiWrite(byId("placement").querySelector(".placement-icon"), "innerHTML", icon(BUILDING_ICONS[placing.kind]));
  if (placing.campeonato) {
    uiWrite(byId("placement-text"), "innerHTML", "<strong>Casa do Campeonato · grátis</strong><small>Escolha um terreno livre perto do seu Centro.</small>");
    return;
  }
  if (placing.tutorial) {
    uiWrite(byId("placement-text"), "innerHTML", "<strong>Madeireira · planta grátis</strong><small>Confirme o local sugerido ou escolha outro no mapa.</small>");
    return;
  }
  uiWrite(byId("placement-text"), "innerHTML", '<strong>Construir ' + spec.name + '</strong> <span class="cost">' + costLabel(village.buildingCost(placing.kind)) + '</span>' +
    (affordable ? '<small>' + (spec.wall ? (placing.start ? (coarse ? "Toque no fim do muro" : "Clique no fim do muro · Esc cancela") : (coarse ? "Toque no início do muro" : "Clique no início do muro · Shift mantém o modo"))
      : coarse ? "Toque para posicionar e toque de novo para confirmar" : "Clique para colocar · Shift mantém o modo · Esc cancela") + '</small>'
      : '<small class="warning">Recursos insuficientes</small>'));
}

// Som ao selecionar, como no AoE: cada coisa tem sua "voz".
const BUILDING_SELECT = { quartel: "clash", casa: "hammer", moinho: "creak", fazenda: "scythe", torre: "bow", cavalarica: "whinny",
  fundicao: "anvil", palicada: "place", muralha: "place", madeireira: "chop", pedreira: "pickStone", mina: "pickStone", santuario: "creak" };
function selectionSound(next) {
  if (next.kind === "boat") return sound.ui("creak");
  if (next.kind === "fish") return sound.ui("select");
  if (next.kind === "workers") {const w=next.workers[0];if(w)return sound.play("workerSelect",w.x,w.y,"w"+w.id);return;}
  if (next.kind === "hall") return sound.ui("queue");
  if (next.kind === "sheep") return sound.ui("bleat", { gain: .7 });
  if (next.kind === "building") return sound.ui(BUILDING_SELECT[next.building.kind] || "place", { gain: .7 });
  if (next.kind === "node") return sound.ui(next.node.type === "madeira" ? "chop" : next.node.type === "comida" ? "forage" : "mine", { gain: .6, gold: next.node.type === "ouro" });
  const unit = next.kind === "squad" ? next.squad.members[0] : next.kind === "unit" ? next.unit : null;
  if (!unit) return;
  const spec = UNIT_TYPES[unit.type];
  sound.ui(spec.beast ? "growl" : spec.mounted ? "whinny" : spec.cls === "cerco" ? "wheels" : spec.melee ? "clash" : "bow", { gain: .7, quiet: .6 });
}

function setSelection(next, show = true) {
  if(show&&!mapSelectionOnly&&next.kind!=="none")abrirPainelUnico("selection");
  if (placing && next.kind !== "workers") stopPlacement();
  const changed = next.kind !== selection.kind || next.squad !== selection.squad || next.building !== selection.building ||
    next.boat !== selection.boat || next.fish !== selection.fish || next.unit !== selection.unit || next.node !== selection.node || next.sheep !== selection.sheep ||
    (next.workers || []).length !== (selection.workers || []).length || (next.workers || []).some((w,i)=>w!==(selection.workers || [])[i]);
  if (show && changed && next.kind !== "none") selectionSound(next);
  selection = next;
  uiClass(canvas,"commanding",next.kind === "workers");
  if (next.kind === "none") selectionPanelOpen = false;
  else if (show) selectionPanelOpen = !mapSelectionOnly;
  if (show) setEconomy(false);
}

function centerHall() {
  setSelection({ kind: "hall" });
  view.centerOn(village.hall.x + 2, village.hall.y + 2);
}

function changePause() {
  paused = !paused;
  gameClock.reset(performance.now());
  uiWrite(byId("paused"), "hidden", !paused);
  const label = paused ? "Retomar" : "Pausar";
  const button = byId("pause");
  uiAttr(button,"aria-label",label);
  uiWrite(button, "title", label + " (Espaço)");
  uiWrite(button, "innerHTML", icon(paused ? "play" : "pause"));
}

function changeSpeed(value) {
  speed = value;
  gameClock.reset(performance.now());
  uiWrite(byId("speed"), "textContent", speed + "×");
  uiAttr(byId("speed"),"aria-label","Velocidade " + speed + " vezes");
}

// V73: painel da jazida (mata, pedreira, veio de ouro)
function jazidaRivalCount(node) {
  const dep = jazidaVisivel(village, node);
  return dep && village.rival ? jzMembersVisiveis(dep, village.rival).length : 0;
}
function jazidaMarkup(node) {
  const jz = village.jazidaInfo(node), type = jz.type;
  return subject(jz.name, "Jazida de " + RESOURCE[type].name.toLowerCase(), type, RESOURCE[type].color) +
    '<dl class="stats">' + stat("Restante", "jz-remaining") + stat("Fontes", "jz-sources") + stat("Coletores", "jz-slots") + '</dl>' +
    action("jz-select", "Selecionar aldeões desta jazida", "people", "", '<span id="jz-select-count"></span>') +
    '<p class="note" id="jz-note"></p>';
}
function updateJazidaPanel(node) {
  const jz = village.jazidaInfo(node); if (!jz) return;
  uiWrite(byId("jz-remaining"), "textContent", format(jz.remaining, 0));
  uiWrite(byId("jz-sources"), "textContent", String(jz.sources));
  uiWrite(byId("jz-slots"), "textContent", Number.isFinite(jz.slots) ? jz.members.length + " / " + jz.slots : String(jz.members.length));
  uiWrite(byId("jz-select-count"), "textContent", jz.members.length ? "(" + jz.members.length + ")" : "");
  uiAttr(byId("action-jz-select"), "aria-disabled", String(!jz.members.length));
  const rival = jazidaRivalCount(node);
  uiWrite(byId("jz-note"), "textContent", "Sem posto, o aldeão coleta com metade da carga. Com um posto (" + (type => type === "madeira" ? "madeireira" : type === "pedra" ? "pedreira" : "mina")(jz.type) + ") por perto, carga cheia: até 5 aldeões por posto." + (rival ? " Oponente aqui: " + rival + "." : ""));
}

// V89: manda N aldeões para o posto (ociosos primeiro, depois os mais perto que não estão em obra)
function postAssign(b, n) {
  const type = BUILDINGS[b.kind].post, cx = b.x + 1, cy = b.y + 1, have = postWorkers(village, b);
  const want = Math.max(0, Math.min(n, POSTO.slots) - have.length);
  if (!want) return showToast("Este posto já tem " + have.length + " de " + POSTO.slots + ".");
  const free = village.workers.filter(w => !w.dead && !have.includes(w) && !w.transport && w.task !== "construir" && postEnforced(village, w));
  const d = w => distanceSq(w.x, w.y, cx, cy);
  free.sort((a, c) => (a.state === "ocioso" ? 0 : 1) - (c.state === "ocioso" ? 0 : 1) || d(a) - d(c));
  let sent = 0;
  for (const w of free) {
    if (sent >= want) break;
    const node = village.nearestResource(type, cx, cy, 14);
    if (!node) { showToast("Não há " + RESOURCE[type].name.toLowerCase() + " perto deste posto."); return; }
    if (village.coletarNoPosto(w, b)) sent++;
  }
  const nome = BUILDINGS[b.kind].name.toLowerCase();
  showToast(sent ? Lockstep.ativo ? "Ordem enviada para a " + nome + "."
    : sent + (sent === 1 ? " aldeão foi" : " aldeões foram") + " para a " + nome + "." : "Nenhum aldeão disponível.");
}
function quantidadeDaOrdem(id) {
  return Math.min(POP_MAX, Math.max(1, Math.floor(Number(byId(id).value) || 1)));
}
const panelActions = {
  "post-assign": () => postAssign(selection.building, Math.max(1, Math.floor(Number(byId("cp-count").value) || 1))),
  "post-select": () => { const ws = postWorkers(village, selection.building); if (ws.length) setSelection({ kind: "workers", workers: ws }); },
  "jz-select":()=>{const jz=village.jazidaInfo?.(selection.node);if(jz&&jz.members.length)setSelection({kind:"workers",workers:jz.members.filter(w=>village.workers.includes(w))});},
  "pec-order": () => village.capturarParaCurral(selection.sheep, quantidadeDaOrdem("pec-workers")),
  "pec-abate": () => {
    const b = selection.building;
    if (curralCount(b) <= (b.pecSlaughter || 0)) return showToast("Sem ovelhas disponíveis.");
    village.abaterNoCurral(b, quantidadeDaOrdem("pec-count"));
  },
  "pec-upgrade":()=>{const b=selection.building,l=curralLevel(b),cost={madeira:60*l};if(l>=4||b.pecUpgrade||!village.canPay(cost))return showToast("Evolução indisponível.");village.evoluirCurral(b,cost,30*l);},
  bandeira: () => { if (typeof EditorBandeira !== "undefined") EditorBandeira.abrir(); }, // V175
  "bandeira-sortear": () => { if (typeof Bandeiras === "undefined") return; village.bandeira = Bandeiras.sortear(); try { localStorage.setItem("aldeia-bandeira", JSON.stringify(village.bandeira)); } catch (e) { /* sem armazenamento */ } globalThis.dispatchEvent?.(new Event("bandeira-atualizada")); showToast("Nova bandeira hasteada!"); }, // V176
  "retirar-aldeoes": () => { const n = village.retirarAldeoes ? village.retirarAldeoes() : 0; showToast(n ? n + (n === 1 ? " aldeão saiu" : " aldeões saíram") + " do Centro e voltaram ao trabalho." : "Ninguém está abrigado no Centro."); }, // V171
  train: () => village.train(),
  "cancel-train": () => village.cancelTrain(),
  upgrade: () => village.upgrade(),
  "cancel-upgrade": () => village.cancelUpgrade(),
  builders: () => {
    for (const worker of village.workers) {
      if (worker.state === "ocioso") village.sendToBuild(worker, village.hall);
    }
  },
  rally: () => { village.definirEncontro(village.hall, null); },
  build: button => {
    const kind = button?.dataset.build || "casa";
    if (placing && placing.kind === kind) stopPlacement(); else startPlacement(kind);
  },
  stop: () => {
    if (selection.kind === "squad") { village.stopSquad(selection.squad); return; }
    if (selection.kind !== "workers") return;
    for (const worker of selection.workers) village.clear(worker);
  },
  "train-squad": button => {
    const problem = village.trainSquad(selection.building, button.dataset.squad);
    if (problem) showToast(problem);
  },
  "cancel-squad": () => village.cancelSquad(selection.building),
  "farm-assign": () => { if (!village.idleFarmerFor(selection.building)) showToast("Nenhum aldeão ocioso disponível."); },
  "farm-reseed": () => { const problem = village.reseedFarm(selection.building); if (problem) showToast(problem); },
  "house-builders": () => {
    for (const worker of village.workers) {
      if (worker.state === "ocioso") village.sendToBuild(worker, selection.building);
    }
  },
  "build-cat": button => abrirCategoriaObra(button.dataset.cat), // V177
  demolish: () => { village.removeBuilding(selection.building); setSelection({ kind: "none" }); },
  deselect: () => setSelection({ kind: "none" })
};

selectionPanel.addEventListener("click", event => {
  const actionButton = event.target.closest("button[data-action]");
  if (!actionButton) return;
  if (actionButton.getAttribute("aria-disabled") === "true" && actionButton.dataset.action === "train-squad") {
    showToast(actionButton.title || "Recursos insuficientes ou fila cheia.");
    return;
  }
  panelActions[actionButton.dataset.action](actionButton);
  updateInterface();
});
const commandHover = event => {
  const button = event.target.closest(".cmd");
  const id = button ? (button.dataset.squad ? "sq-" + button.dataset.squad : button.dataset.build || button.dataset.action) : null;
  if (id === hoveredCommand) return;
  hoveredCommand = id;
  commandInfo(id);
};
selectionPanel.addEventListener("pointerover", commandHover);
selectionPanel.addEventListener("focusin", commandHover);
selectionPanel.addEventListener("pointerleave", () => { hoveredCommand = null; commandInfo(null); });
byId("placement-cancel").addEventListener("click", stopPlacement);
byId("placement-confirmar-tutorial")?.addEventListener("click", confirmarMadeireiraTutorial);
byId("selection-tab").addEventListener("click", () => setEconomy(false));
byId("economy-tab").addEventListener("click", () => setEconomy(true));
byId("flag-tab")?.addEventListener("click", () => setSideTab("flag"));
// V180: tocar fora da caixa (no celular) fecha a caixa; a seleção continua para a próxima ordem
byId("sidebar-fundo")?.addEventListener("click", () => { if (economyOpen) setSideTab("selection"); selectionPanelOpen = false; syncSidebar(); });
// V176: botões das abas Informações e Bandeira usam as mesmas ações do painel
for (const painel of [economyPanel, byId("flag-panel")]) painel?.addEventListener("click", event => {
  const botao = event.target.closest("button[data-action]");
  if (!botao || !panelActions[botao.dataset.action]) return;
  panelActions[botao.dataset.action](botao); updateInterface();
});
byId("hall").addEventListener("click", centerHall);
byId("all").addEventListener("click", () => setSelection({ kind: "workers", workers: [...village.workers] }));
byId("idle").addEventListener("click", () => {
  const idle = village.workers.filter(worker => worker.state === "ocioso");
  if (!idle.length) return;
  const worker = idle.find(worker => worker.id > idleIndex) || idle[0];
  idleIndex = worker.id;
  setSelection({ kind: "workers", workers: [worker] });
  view.centerOn(worker.x, worker.y);
});
uiWrite(byId("pause"), "innerHTML", icon("pause"));
byId("pause").addEventListener("click", changePause);
byId("speed").addEventListener("click", () => changeSpeed(speed < 8 ? speed * 2 : 1));
byId("help").addEventListener("click", () => {abrirPainelUnico("help");byId("instructions").showModal();});
byId("zoom-out").addEventListener("click", () => view.zoom(1 / 1.24));
byId("zoom-in").addEventListener("click", () => view.zoom(1.24));
byId("minimap").addEventListener("pointerdown", event => view.centerFromMinimap(event));

const coarse = matchMedia("(pointer: coarse)").matches;

function wallPreview(tx, ty) {
  const start = placing.start || [tx, ty];
  const kind = placing.kind;
  const tiles = village.wallLine(start[0], start[1], tx, ty).map(([x, y]) => {
    const existing = village.buildingAt(x, y);
    return { x, y, valid: (existing && existing.kind === kind) || !village.placementProblem(x, y, 1) };
  });
  view.placement = { kind, tiles };
}

// No toque não há clique direito para desmarcar: depois que uma ordem é dada,
// a seleção se desfaz sozinha. Para dar outra ordem, toque de novo no aldeão/tropa.
function orderDone(touch) {
  if (touch) setSelection({ kind: "none" }, false);
}

function placeAt(x, y, modifier, confirmTouch) {
  const spec = BUILDINGS[placing.kind];
  if (spec.wall) {
    const [tx, ty] = view.footprintAt(x, y, 1);
    if (!placing.start) { placing.start = [tx, ty]; wallPreview(tx, ty); updateInterface(); return; }
    const result = village.placeWall(placing.kind, placing.start[0], placing.start[1], tx, ty, selection.kind === "workers" ? selection.workers : []);
    if (typeof result === "string") { showToast(result); return; }
    view.showDestination(tx + .5, ty + .5);
    if (modifier && village.canPay(village.buildingCost(placing.kind))) { placing.start = null; view.placement = null; } else stopPlacement();
    orderDone(confirmTouch);
    updateInterface();
    return;
  }
  const [tx, ty] = view.footprintAt(x, y, spec.size);
  if (placing.tutorial) {
    view.placement = { x: tx, y: ty, kind: placing.kind, valid: !village.placementProblem(tx, ty, spec.size, placing.kind) };
    return;
  }
  const previous = view.placement;
  if (placing.campeonato) {
    if (confirmTouch && !(previous?.x === tx && previous?.y === ty)) {
      view.placement = { x: tx, y: ty, kind: "casa", valid: localCasaCampeonato(tx, ty) };
      return;
    }
    if (!localCasaCampeonato(tx, ty)) { showToast("Escolha um terreno livre perto do seu Centro."); return; }
    if (!globalThis.salaAtual?.casaCampeonato(tx, ty)) { showToast("Reconectando à sala. Tente novamente."); return; }
    stopPlacement();
    return;
  }
  if (confirmTouch && !(previous && previous.x === tx && previous.y === ty)) {
    // Toque: o primeiro toque posiciona, o segundo no mesmo lugar confirma.
    view.placement = { x: tx, y: ty, kind: placing.kind, valid: !village.placementProblem(tx, ty, spec.size, placing.kind) };
    return;
  }
  const result = village.placeBuilding(placing.kind, tx, ty, selection.kind === "workers" ? selection.workers : []);
  if (typeof result === "string") { showToast(result); return; }
  view.showDestination(tx + spec.size / 2, ty + spec.size / 2);
  if (modifier && village.canPay(village.buildingCost(placing.kind))) view.placement = null;
  else stopPlacement();
  orderDone(confirmTouch);
  updateInterface();
}

function useMap(x, y, modifier, touch = false) {
  if (placing) { placeAt(x, y, modifier, touch); return; }
  let target = view.selectAt(x, y, false, touch);
  if (target.worker && selection.kind === "workers" && selection.workers.length > 1 && !modifier && selection.workers.includes(target.worker)) {
    const underneath = view.selectAt(x, y, true, touch);
    if (underneath.hall || underneath.node || underneath.building || underneath.sheep) target = underneath;
  }
  const ehInimigo = x => x && (x.team || "jogador") !== (globalThis.EQUIPE_LOCAL || "jogador") && village.hostileTo({ team: (globalThis.EQUIPE_LOCAL || "jogador") }, x) ? x : null; // V182: inimigo = o time que não é o meu
  const enemyTarget = target.enemyTarget || ehInimigo(target.worker) || ehInimigo(target.building);
  if (enemyTarget) {
    if (selection.kind === "squad") {
      village.attackWith(selection.squad, enemyTarget);
      sound.ui("attackAck");
      view.showDestination(enemyTarget.x, enemyTarget.y);
      orderDone(touch);
    } else showToast("Aldeia rival — " + (enemyTarget.isWorker ? "aldeão" : enemyTarget.isHall ? "Centro da Cidade" : BUILDINGS[enemyTarget.kind].name) + (enemyTarget.isWorker ? "." : ": " + Math.ceil(enemyTarget.hp) + " de vida."));
    return;
  }
  if (target.unit) {
    const u = target.unit;
    if (u.team === (globalThis.EQUIPE_LOCAL || "jogador")) {
      setSelection({ kind: "squad", squad: u.squad || selectedTroopGroup([u]) });
      return;
    }
    if (selection.kind === "squad") {
      village.attackWith(selection.squad, u);
      sound.ui("attackAck");
      view.showDestination(u.x, u.y);
      showToast("Atacar " + UNIT_TYPES[u.type].name.toLowerCase() + "!");
      orderDone(touch);
      updateInterface();
      return;
    }
    setSelection({ kind: "unit", unit: u });
    return;
  }
  if (selection.kind === "squad" && !target.worker) {
    let point = null;
    if (target.tile) point = [target.tile[0] + .5, target.tile[1] + .5];
    else if (target.node) point = [target.node.x + .5, target.node.y + .5];
    else if (target.sheep) point = [target.sheep.x, target.sheep.y];
    else if (target.building) point = [target.building.x + target.building.size + .5, target.building.y + target.building.size + .5];
    else if (target.hall) point = [village.hall.x + 2, village.hall.y + 4.5];
    if (point) {
      if (village.moveSquad(selection.squad, ...point)) { view.showDestination(...point); sound.ui("ack"); orderDone(touch); }
      else showToast("O destino está bloqueado.");
      updateInterface();
      return;
    }
  }
  if (target.worker) {
    let workers = [target.worker];
    if (modifier && selection.kind === "workers") {
      workers = selection.workers.includes(target.worker)
        ? selection.workers.filter(worker => worker !== target.worker) : [...selection.workers, target.worker];
    }
    setSelection(workers.length ? { kind: "workers", workers } : { kind: "none" });
    return;
  }

  if (selection.kind === "workers") {
    let success = false; village.gatherProblem = null; village.gatherNote = null;
    // V91: aldeões selecionados + toque numa madeireira/pedreira/mina pronta = vão trabalhar nela (até 5)
    const postTarget = target.building?.done && BUILDINGS[target.building.kind]?.post && (target.building.team || "jogador") === (globalThis.EQUIPE_LOCAL || "jogador") ? target.building : null;
    if (postTarget) {
      const type = BUILDINGS[postTarget.kind].post, have = postWorkers(village, postTarget), cx = postTarget.x + 1, cy = postTarget.y + 1;
      let sent = 0, novas = 0, full = false, none = false;
      for (const worker of selection.workers) {
        if (have.includes(worker)) { sent++; continue; }
        if ((Lockstep.ativo ? have.length + novas : postWorkers(village, postTarget).length) >= POSTO.slots) { full = true; break; }
        const node = village.nearestResource(type, cx, cy, 14);
        if (!node) { none = true; break; }
        if (village.coletarNoPosto(worker, postTarget)) { sent++; novas++; }
      }
      const name = BUILDINGS[postTarget.kind].name.toLowerCase(), n = postWorkers(village, postTarget).length;
      if (sent) { sound.ui("ack"); view.showDestination(cx, cy); orderDone(touch); }
      showToast(none ? "Não há " + RESOURCE[type].name.toLowerCase() + " perto desta " + name + "."
        : Lockstep.ativo && novas ? "Ordem enviada para a " + name + "."
        : full ? (sent ? sent + " foram para a " + name + ". " : "") + "A " + name + " está cheia (" + n + "/" + POSTO.slots + "). Construa outra."
        : sent + (sent === 1 ? " aldeão trabalhando" : " aldeões trabalhando") + " na " + name + " (" + n + "/" + POSTO.slots + ").");
      updateInterface();
      return;
    }
    for (const worker of selection.workers) {
      if (target.sheep) success = village.hunt(worker, target.sheep) || success;
      else if (target.hall) success = (village.hall.upgrading ? village.sendToBuild(worker, village.hall) : village.sendToHall(worker, "entregar")) || success;
      else if (target.building) {
        const b = target.building;
        if (!b.done) success = village.sendToBuild(worker, b) || success;
        else if (b.kind === "fazenda") {
          if (b.exhausted) showToast("Fazenda esgotada — selecione-a para replantar.");
          else if (village.assignFarm(worker, b)) success = true;
          else success = village.move(worker, b.x + b.size, b.y + b.size) || success;
        } else if (BUILDINGS[b.kind].dropsite && worker.cargo > 0 && BUILDINGS[b.kind].dropsite.includes(worker.cargoType)) {
          success = village.sendToHall(worker, "entregar") || success;
        } else success = village.move(worker, b.x + b.size, b.y + b.size) || success;
      }
      else if (target.node) success = village.gather(worker, target.node) || success;
      else if (target.tile) success = village.move(worker, ...target.tile) || success;
    }
    if (success) {
      sound.ui("ack");
      if (target.node && village.gatherNote) showToast(village.gatherNote);
      if (target.tile) view.showDestination(target.tile[0] + .5, target.tile[1] + .5);
      if (target.node) view.showDestination(target.node.x + .5, target.node.y + .5);
      if (target.building) view.showDestination(target.building.x + 1, target.building.y + 1);
      if (target.sheep) view.showDestination(target.sheep.x, target.sheep.y);
      orderDone(touch);
    } else if (target.tile || target.node || target.hall || target.building || target.sheep) {
      showToast(target.node && village.gatherProblem ? village.gatherProblem : "O destino está bloqueado.");
    }
    updateInterface();
    return;
  }
  if (target.hall) { setSelection({ kind: "hall" }); return; }
  if (target.building) { setSelection({ kind: "building", building: target.building }); return; }
  if (target.sheep) { setSelection({ kind: "sheep", sheep: target.sheep }); return; }
  if (selection.kind === "hall" && (target.node || target.tile)) {
    const [tx, ty] = target.node ? [target.node.x, target.node.y] : target.tile;
    village.definirEncontro(village.hall, { x: tx, y: ty, node: target.node });
    showToast("Ponto de encontro definido.");
    view.showDestination(tx + .5, ty + .5);
    updateInterface();
  } else if (target.node) setSelection({ kind: "node", node: target.node });
  else setSelection({ kind: "none" });
}

let gesture = null;
// Toque/clique duplo sobre uma tropa: o segundo toque, arrastado, desenha a caixa de seleção.
let lastTap = null;
const DOUBLE_TAP = { time: 350, distance: 32 };
// V68: identidade do objeto, não apenas proximidade entre dois toques.
function mapTapTarget(event) {
  const bounds = canvas.getBoundingClientRect(), x=event.clientX-bounds.left, y=event.clientY-bounds.top;
  const hit=view.selectAt(x,y,false,event.pointerType!=="mouse");
  if(hit.enemyTarget) return null;
  if(hit.worker) return (hit.worker.team||"jogador")!==(globalThis.EQUIPE_LOCAL || "jogador")?null:hit.worker; // V182: só o que é meu
  if(hit.unit) return hit.unit;
  if(hit.boat) return hit.boat;
  if(hit.hall) return village.hall;
  if(hit.building) return (hit.building.team||"jogador")!==(globalThis.EQUIPE_LOCAL || "jogador")?null:hit.building;
  if(hit.sheep) return hit.sheep;
  const [wx,wy]=unproject(...view.worldAt(x,y));
  const fish=village.fishSchools.find(f=>f.amount>0&&fishContains(f,wx,wy));
  return fish||hit.node||null;
}
function selectionContainsTarget(target){
  if(!target)return false;
  switch(selection.kind){
    case "hall":return target===village.hall;
    case "workers":return selection.workers.includes(target);
    case "squad":return selection.squad.members.includes(target);
    default:return selection[selection.kind]===target;
  }
}
function mapCommandActive(){return Boolean(placing||view.markMode|| (typeof patrolSetup!=="undefined"&&patrolSetup)||(typeof troopCommand!=="undefined"&&troopCommand));}
function doubleTapTarget(event){
  if(mapCommandActive()||!lastTap||!lastTap.target)return null;
  if(performance.now()-lastTap.time>DOUBLE_TAP.time||Math.hypot(event.clientX-lastTap.x,event.clientY-lastTap.y)>DOUBLE_TAP.distance)return null;
  const hit=mapTapTarget(event);
  return hit===lastTap.target&&selectionContainsTarget(hit)?hit:null;
}
canvas.addEventListener("pointerdown", event => {
  if (event.button !== 0 || gesture) return;
  canvas.setPointerCapture(event.pointerId);
  const doubleTarget = doubleTapTarget(event);
  const doubleUnit = doubleTarget && selection.kind === "squad" && doubleTarget.team === (globalThis.EQUIPE_LOCAL || "jogador") && !doubleTarget.dead ? doubleTarget : null;
  const markMode = !placing && (view.markMode || (doubleUnit ? "troops" : null));
  const bounds = canvas.getBoundingClientRect();
  if (markMode) view.markBox = { x0: clamp(event.clientX - bounds.left, 0, view.width), y0: clamp(event.clientY - bounds.top, 0, view.height), x1: clamp(event.clientX - bounds.left, 0, view.width), y1: clamp(event.clientY - bounds.top, 0, view.height) };
  gesture = { markMode, doubleUnit, doubleTarget, id: event.pointerId, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, moved: false };
  lastTap = null;
});
canvas.addEventListener("pointermove", event => {
  if (placing && !placing.tutorial && event.pointerType === "mouse") {
    const rect = canvas.getBoundingClientRect();
    const spec = BUILDINGS[placing.kind];
    const [fx, fy] = view.footprintAt(event.clientX - rect.left, event.clientY - rect.top, spec.size);
    if (spec.wall) wallPreview(fx, fy);
    else view.placement = { x: fx, y: fy, kind: placing.kind, valid: placing.campeonato ? localCasaCampeonato(fx, fy) : !village.placementProblem(fx, fy, spec.size, placing.kind) && village.canPay(village.buildingCost(placing.kind)) };
  }
  if (!gesture || event.pointerId !== gesture.id) return;
  if (!gesture.moved && Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) < 7) return;
  if (gesture.markMode) {
    const bounds = canvas.getBoundingClientRect();
    view.markBox.x1 = clamp(event.clientX - bounds.left, 0, view.width);
    view.markBox.y1 = clamp(event.clientY - bounds.top, 0, view.height);
    gesture.moved = true; return;
  }
  canvas.classList.add("dragging");
  view.pan(event.clientX - gesture.x, event.clientY - gesture.y);
  gesture.moved = true;
  gesture.x = event.clientX;
  gesture.y = event.clientY;
});
function endGesture(event) {
  if (!gesture || event.pointerId !== gesture.id) return;
  if (gesture.markMode && gesture.moved && event.type === "pointerup") {
    finishRectangleSelection(view.markBox, gesture.markMode, event.shiftKey);
  }
  if (gesture.doubleUnit && !gesture.moved && event.type === "pointerup") {
    // Toque duplo sem arrastar: todas as tropas do mesmo tipo visíveis na tela (como no AoE).
    selectSameTypeOnScreen(gesture.doubleUnit);
  } else if (gesture.doubleTarget && !gesture.moved && event.type === "pointerup" && selectionContainsTarget(gesture.doubleTarget)) {
    abrirPainelUnico("selection");selectionPanelOpen = true;
    setEconomy(false);
  } else if (!gesture.moved && event.type === "pointerup") {
    const rect = canvas.getBoundingClientRect();
    const target = mapCommandActive() ? null : mapTapTarget(event);
    mapSelectionOnly = true;
    try { useMap(event.clientX - rect.left, event.clientY - rect.top, event.shiftKey, event.pointerType !== "mouse"); } finally { mapSelectionOnly = false; }
    if (selectionContainsTarget(target)) lastTap = { time: performance.now(), x: event.clientX, y: event.clientY, target };
    updateInterface();
  }
  canvas.classList.remove("dragging");
  if (gesture.markMode) { view.markBox = null; if (view.markMode) setMarkMode(null); }
  gesture = null;
}
canvas.addEventListener("pointerleave", event => { if (placing && !placing.tutorial && event.pointerType === "mouse") view.placement = null; });
canvas.addEventListener("pointerup", endGesture);
canvas.addEventListener("pointercancel", endGesture);
canvas.addEventListener("lostpointercapture", endGesture);
canvas.addEventListener("contextmenu", event => {
  event.preventDefault();
  if (placing) stopPlacement();
  else setSelection({ kind: "none" });
});
canvas.addEventListener("wheel", event => {
  event.preventDefault();
  const rect = canvas.getBoundingClientRect();
  view.zoom(event.deltaY < 0 ? 1.09 : 1 / 1.09, event.clientX - rect.left, event.clientY - rect.top);
}, { passive: false });
document.addEventListener("keydown", event => {
  if (event.target?.closest?.("input, textarea, [contenteditable=true]") || byId("instructions").open || event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
  const key = event.key.toLowerCase();
  if (key === " " && event.target.tagName !== "BUTTON") {
    event.preventDefault();
    changePause();
  } else if (selection.kind === "squad" && window.stanceHotkey && ["a", "g", "r"].includes(key) && window.stanceHotkey(key)) {
    // A/G/R com tropas selecionadas: posturas de ataque, defesa e ronda.
  } else if (key === "d") setEconomy(abaLateral !== "info");
  else if (key === "m") toggleMute();
  else if (key === "escape") { if (placing) stopPlacement(); else setSelection({ kind: "none" }); }
  else if (selection.kind === "workers" && BUILD_MENU.some(item => !item.locked && item.hotkey.toLowerCase() === key)) {
    const kind = BUILD_MENU.find(item => !item.locked && item.hotkey.toLowerCase() === key).id;
    if (placing && placing.kind === kind) stopPlacement(); else startPlacement(kind);
  }
  else if (selection.kind === "building" && selection.building.done && BUILDINGS[selection.building.kind].trains &&
    BUILDINGS[selection.building.kind].trains[TRAIN_KEYS.indexOf(key.toUpperCase())]) {
    const problem = village.trainSquad(selection.building, BUILDINGS[selection.building.kind].trains[TRAIN_KEYS.indexOf(key.toUpperCase())]);
    if (problem) showToast(problem);
    updateInterface();
  }
  else if (key === "s" && (selection.kind === "workers" || selection.kind === "squad")) { panelActions.stop(); updateInterface(); }
  else if (/^[1-4]$/.test(key)) changeSpeed(2 ** (Number(key) - 1));
  else if (event.target === canvas) {
    const directions = { arrowleft: [65, 0], arrowright: [-65, 0], arrowup: [0, 65], arrowdown: [0, -65] };
    if (directions[key]) {
      event.preventDefault();
      view.pan(...directions[key]);
    }
  }
});

const sizeObserver = new ResizeObserver(() => view.resize());
sizeObserver.observe(canvas);
view.resize();
updateInterface();
let lastFrame = performance.now();
const gameClock = GameClock.create(lastFrame);
document.addEventListener("visibilitychange",()=>{gameClock.reset(performance.now());lastFrame=performance.now();});
let lastPanel = lastFrame;
let lastSim = 0;
AuditBot.configure(()=>({gameTime:village.time,paused,speed,result:village.result||null,workers:village.workers.length,rivalWorkers:village.rival?.workers.length||0,units:village.units.length,buildings:village.buildings.length,rivalBuildings:village.rival?.buildings.length||0,projectiles:village.projectiles.length,resources:sharedResources.entries.size,parallel:ParallelScheduler.stats(),coast:CoastParallel.stats(),sprites:SpriteParallel.stats(),warmup:ResourceWarmup.stats(),media:MediaMonitor.snapshot(),clock:gameClock.stats(),draw:typeof AuditFases!=="undefined"?AuditFases.state():null}));
// V72: uma exceção num quadro não congela mais o jogo; o próximo quadro é
// sempre agendado e o erro aparece no console (e uma vez na tela).
let frameErrors = 0, frameErrorAt = -Infinity;
function frame(now) {
  try { frameBody(now); }
  catch (err) {
    frameErrors++;
    if (now - frameErrorAt > 5000) {
      frameErrorAt = now;
      console.error("Erro no quadro (" + frameErrors + "):", err);
      try { if (typeof showToast === "function") showToast("Erro interno contornado; o jogo continua."); } catch (e) { /* ok */ }
    }
    lastFrame = now;
  }
  requestAnimationFrame(frame);
}
let ultimoDesenhoMP = -Infinity;
function frameBody(now) {
  const audit=AuditBot.active, auditStart=audit?performance.now():0;
  if(!paused&&document.visibilityState!=="hidden")view.observeRenderFrame((now-lastFrame)/1000);
  const hidden=document.visibilityState==="hidden";
  const realDt = Math.min(Math.max((now - lastFrame) / 1000, 0), .25);
  let carregandoMP = false;
  if (typeof Lockstep !== "undefined" && Lockstep.ativo) { carregandoMP = Lockstep.partidaAtual && Lockstep.avancarNaTela ? Lockstep.avancarNaTela(Lockstep.partidaAtual) : true; } // multiplayer: só o servidor dita o ritmo (nada anda antes da sala)
  else {
    if (village.navigationQueue) village.navigationQueue().beginFrame();
    if (village.ai) village.ai.beginFrame();
    gameClock.tick(now, speed, paused || hidden, step=>village.update(step));
  }
  if (Lockstep.ativo && !tutorialColetaMostrado && !carregandoMP) {
    if (village.time < 3) mostrarTutorialColeta();
    else tutorialColetaMostrado = true;
  }
  const resultadoLocal = Lockstep.ativo ? Multijogador.resultadoLocal() : village.result;
  if (typeof Rede !== "undefined") {
    const modoAtivo = !paused && !hidden && !resultadoLocal && !carregandoMP && (!Lockstep.ativo || !Multijogador.recuperando) ? (Lockstep.ativo ? "online" : "solo") : null;
    Rede.atividadeJogo(modoAtivo, realDt, now);
  }
  const auditUpdate=audit?performance.now()-auditStart:0;
  lastFrame = now;
  if(selectionDirtyV49){selectionDirtyV49=false;updateInterface();}
  const auditDrawStart=audit?performance.now():0;
  // Durante a recuperação online, reserva tempo para a simulação mantendo o último quadro visível.
  if (!carregandoMP && (!Lockstep.ativo || !Multijogador.recuperando || now - ultimoDesenhoMP >= 50)) {
    view.draw(selection);
    if (Lockstep.ativo) ultimoDesenhoMP = now;
  }
  const auditDraw=audit?performance.now()-auditDrawStart:0;
  if (resultadoLocal && !byId("battle-result")) {
    const result = document.createElement("div");
    result.id = "battle-result";
    result.style.cssText = "position:fixed;inset:0;z-index:1000;display:grid;place-content:center;gap:24px;text-align:center;background:#160f08e8;color:#f6d797;padding:24px;font:700 26px system-ui";
    const text = document.createElement("p"); uiWrite(text, "textContent", resultadoLocal);
    const replay = document.createElement("button"); uiWrite(replay, "textContent", "Jogar novamente");
    replay.onclick = () => location.reload();
    result.append(text, replay); document.body.append(result);
  }
  // Sons: eventos da simulação, atividades contínuas (no ritmo do jogo) e ambiente.
  const simDt = village.time - lastSim;
  lastSim = village.time;
  const auditAudioStart=audit?performance.now():0;
  playEvents(village);
  scanActivity(village, paused ? 0 : simDt);
  sound.tickAmbient(hidden ? 0 : realDt);
  if(audit)AuditBot.measure("audio",performance.now()-auditAudioStart);
  if (now - lastPanel > 180) { const auditUIStart=audit?performance.now():0; pollInterface(); lastPanel = now; if(audit)AuditBot.measure("ui",performance.now()-auditUIStart); }
  if(audit)AuditBot.frame(now,auditUpdate,auditDraw,performance.now()-auditStart,paused);
}
// Begin only after the approved hall sprites are available.
function startWithHall(){lastFrame=performance.now();gameClock.reset(lastFrame);requestAnimationFrame(frame);}
if(typeof Image!=="function")startWithHall();
else HallV67.load().then(startWithHall,err=>{console.error(err);showToast("Não foi possível carregar o novo Centro. Recarregue a página.");});

// ---------- Som: liberação, cliques e painel ----------
const unlockAudio = () => sound.unlock();
document.addEventListener("pointerdown", unlockAudio, { capture: true });
document.addEventListener("keydown", unlockAudio, { capture: true });
document.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (button && !button.disabled && !button.closest(".sound-panel")) sound.ui("click");
}, { capture: true });

function updateSoundButton() {
  const muted = sound.settings.muted;
  const button = byId("sound");
  // só redesenha quando o estado muda (redesenhar no meio de um clique faria o navegador perdê-lo)
  if (button.dataset.state !== String(muted)) { uiWrite(button, "innerHTML", icon(muted ? "mute" : "speaker")); button.dataset.state = String(muted); }
  uiAttr(button,"aria-label","Configurações de som e tela");
  uiWrite(button, "title", "Configurações de som e tela (M: silenciar)");
  uiClass(button,"off",muted);
  byId("snd-muted").checked = muted;
}

function toggleMute() {
  sound.settings.muted = !sound.settings.muted;
  sound.unlock(); sound.apply(); sound.save();
  updateSoundButton();
  showToast(sound.settings.muted ? "Som desligado." : "Som ligado.");
}

for (const key of ["master", "sfx", "amb"]) {
  const input = byId("snd-" + key);
  input.value = Math.round(sound.settings[key] * 100);
  input.addEventListener("input", () => {
    sound.settings[key] = input.value / 100;
    byId("snd-" + key + "-val").textContent = input.value + "%";
    sound.apply(); sound.save();
    if (key === "sfx") sound.ui("chop", { gain: .8 });
  });
  byId("snd-" + key + "-val").textContent = input.value + "%";
}
byId("snd-muted").addEventListener("change", event => {
  if (event.target.checked !== sound.settings.muted) toggleMute();
});
byId("sound").addEventListener("click", event => {
  event.stopPropagation();
  const panel = byId("sound-panel");
  if(panel.hidden)abrirPainelUnico("settings");
  uiWrite(panel, "hidden", !panel.hidden);
});
document.addEventListener("click", event => {
  const panel = byId("sound-panel");
  if (!panel.hidden && !panel.contains(event.target) && event.target !== byId("sound")) uiWrite(panel, "hidden", true);
});
updateSoundButton();

byId("rival-base").addEventListener("click", () => {
  if (!village.rival) { showToast("O Caldrogo ainda não apareceu."); return; }
  const h = village.rival.hall;
  view.centerOn(h.x + 2, h.y + 2);
  showToast("Aldeia rival — nível " + h.level + ". Destrua o Centro da Cidade para vencer.");
});

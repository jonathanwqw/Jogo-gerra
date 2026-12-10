"use strict";
// Multijogador PvP (V179): um rei contra o outro. O jogador 1 (quem convidou) fica com a vila
// de cá; o jogador 2 (quem aceitou) assume a vila de lá — a do Caldrogo, com a IA desligada.
// Os dois computadores rodam o MESMO mundo; o jogador 2 só enxerga pelo lado de lá.
// Numa partida online, toda ação do jogador (coletar, construir, treinar, mover, atacar,
// poções, ponto de encontro...) NÃO acontece na hora: vira uma ORDEM que vai ao servidor e
// volta no turno seguinte para os dois computadores, que a executam no mesmo passo.
// Os objetos do jogo viajam como referências (id do aldeão, coordenada do recurso, id do prédio...).
const Multijogador = (() => {
  // ações do jogador que mexem no mundo
  const METODOS = ["train", "cancelTrain", "upgrade", "cancelUpgrade", "move", "walk", "gather", "hunt", "sendToBuild", "sendToHall", "clear",
    "placeBuilding", "placeWall", "removeBuilding", "reseedFarm", "assignFarm", "addProfession", "removeProfession",
    "trainSquad", "cancelSquad", "moveSquad", "attackWith", "stopSquad", "setStance", "orderMove", "startPatrol", "leavePatrol", "addPatrolPoint",
    "buyPotion", "throwPotion", "assignAlchemy", "removeAlchemyWorker", "retirarAldeoes",
    "trainFishingBoat", "cancelFishingBoat", "orderFishing", "returnFishingBoat", "stopFishingBoat", "routeBoat", "autoFish",
    "definirEncontro", "evoluirCurral", "comprarIngrediente"];
  const DEVOLVE_ERRO = new Set(["trainSquad", "buyPotion", "placeBuilding", "placeWall", "trainFishingBoat", "comprarIngrediente"]); // a tela mostra o texto se vier string
  // ações sobre tropas rodam no mundo (é lá que vivem tropas e esquadrões); as de economia, na vila de quem mandou
  const NO_MUNDO = new Set(["moveSquad", "attackWith", "stopSquad", "orderMove"]); // posturas e rondas rodam na vila de quem mandou (time certo)
  let aplicando = false, MUNDO = null, EU = 1, ordemDe = 0;

  // ------------------------------------------------------------------ referências
  function ref(v, x) {
    if (x === null || x === undefined || typeof x === "number" || typeof x === "string" || typeof x === "boolean") return x;
    if (Array.isArray(x)) return { $l: x.map(y => ref(v, y)) };
    if (x === v.hall) return { $h: "J" };
    if (v.rival && x === v.rival.hall) return { $h: "R" };
    if (v.gnomes && x === v.gnomes.hall) return { $h: "G" };
    if (v.gnomes2 && x === v.gnomes2.hall) return { $h: "G2" };
    if (v.gnomes2 && v.gnomes2.buildings.includes(x)) return { $gb2: x.id };
    if (v.workers.includes(x)) return { $w: x.id };
    if (v.rival && v.rival.workers.includes(x)) return { $rw: x.id };
    if (v.buildings.includes(x)) return { $b: x.id };
    if (v.rival && v.rival.buildings.includes(x)) return { $rb: x.id };
    if (v.gnomes && v.gnomes.buildings.includes(x)) return { $gb: x.id };
    if ((v.squads || []).includes(x)) return { $s: x.id };
    if ((v.patrols || []).includes(x)) return { $p: x.id, lado: "J" };
    if ((v.rival?.patrols || []).includes(x)) return { $p: x.id, lado: "R" };
    if ((v.fishSchools || []).includes(x)) return { $f: [x.x, x.y] };
    if (x.members && Array.isArray(x.members)) return { $sm: x.members.map(u => u.id) }; // grupo marcado na tela
    if (v.units.includes(x)) return { $u: x.id };
    if ((v.sheep || []).includes(x)) return { $o: x.id };
    if ((v.boats || []).includes(x)) return { $bt: x.id };
    if (typeof x.x === "number" && typeof x.y === "number" && x.type && v.nodes.get(indexOfTile(x.x, x.y)) === x) return { $n: [x.x, x.y] };
    if (Object.getPrototypeOf(x) === Object.prototype) { const o = {}; for (const k of Object.keys(x)) o[k] = ref(v, x[k]); return { $o2: o }; }
    throw new Error("objeto sem referência de rede");
  }
  function desref(v, r) {
    if (r === null || typeof r !== "object") return r;
    if (r.$l) return r.$l.map(y => desref(v, y));
    if (r.$h) return r.$h === "J" ? v.hall : r.$h === "R" ? v.rival?.hall : r.$h === "G2" ? v.gnomes2?.hall : v.gnomes?.hall;
    if ("$gb2" in r) return v.gnomes2?.buildings.find(b => b.id === r.$gb2);
    if ("$w" in r) return v.workers.find(w => w.id === r.$w);
    if ("$rw" in r) return v.rival?.workers.find(w => w.id === r.$rw);
    if ("$b" in r) return v.buildings.find(b => b.id === r.$b);
    if ("$rb" in r) return v.rival?.buildings.find(b => b.id === r.$rb);
    if ("$gb" in r) return v.gnomes?.buildings.find(b => b.id === r.$gb);
    if ("$s" in r) return (v.squads || []).find(s => s.id === r.$s);
    if (r.$sm) return { members: r.$sm.map(id => v.units.find(u => u.id === id)), selectionOnly: true };
    if ("$p" in r) return (r.lado === "R" ? v.rival?.patrols : v.patrols)?.find(p => p.id === r.$p);
    if (r.$f) return (v.fishSchools || []).find(f => f.x === r.$f[0] && f.y === r.$f[1]);
    if ("$u" in r) return v.units.find(u => u.id === r.$u);
    if ("$o" in r) return (v.sheep || []).find(s => s.id === r.$o);
    if ("$bt" in r) return (v.boats || []).find(b => b.id === r.$bt);
    if (r.$n) return v.nodes.get(indexOfTile(r.$n[0], r.$n[1])) || null;
    if (r.$o2) { const o = {}; for (const k of Object.keys(r.$o2)) o[k] = desref(v, r.$o2[k]); return o; }
    return r;
  }

  // ------------------------------------------------------------------ ações novas (antes eram escritas direto pela tela)
  Object.assign(Village.prototype, {
    // ponto de encontro do Centro (predio = hall) ou de um quartel; null apaga
    definirEncontro(predio, encontro) { if (predio) predio.rally = encontro || null; return true; },
    // evolução do curral
    // compra no Comandante desta vila (no PvP cada jogador tem o seu)
    comprarIngrediente(material, n = 1) { const g = this.gnomes; if (!g) return "Não há vila do Comandante por perto."; return g.buy(this, material, n); },
    evoluirCurral(b, custo, tempo) {
      // Os parâmetros antigos continuam aceitos no solo, mas o preço oficial vem do nível.
      if (!b || !this.buildings.includes(b) || b.kind !== "curral" || !b.done || b.dead || b.pecUpgrade) return false;
      const nivel = curralLevel(b); if (!Number.isInteger(nivel) || nivel >= 4 || nivel < 1) return false;
      const oficial = { madeira: 60 * nivel }; if (!this.canPay(oficial)) return false;
      this.pay(oficial); b.pecUpgrade = 30 * nivel; return true;
    }
  });

  // ------------------------------------------------------------------ interceptar
  const online = v => typeof Lockstep !== "undefined" && Lockstep.ativo && Lockstep.partidaAtual && !Lockstep.dentro && !aplicando && MUNDO && (v === MUNDO || v === MUNDO.rival) && globalThis.salaAtual;
  // cada ação vira ordem; instalado só nas duas vilas da partida online (o jogo solo nem passa aqui)
  function interceptar(vila) {
    for (const m of METODOS) {
      const propria = Object.prototype.hasOwnProperty.call(vila, m) ? vila[m] : null;
      if (typeof (propria || vila[m]) !== "function") continue;
      vila[m] = function (...a) {
        const base = propria || Object.getPrototypeOf(this)[m];
        if (!online(this)) return base.apply(this, a);
        let args; try { args = a.map(x => ref(MUNDO, x)); } catch (e) { console.warn("ação sem rede:", m, e.message); return DEVOLVE_ERRO.has(m) ? "Ação indisponível no multijogador." : false; }
        const enviada = salaAtual.ordem({ t: "chamar", m, a: args });
        if (!enviada) return DEVOLVE_ERRO.has(m) ? "Reconectando à sala. Tente a ação novamente quando voltar." : false;
        return DEVOLVE_ERRO.has(m) ? (m === "placeBuilding" ? true : null) : true;
      };
    }
  }
  // O contrato filtra formas e argumentos; aqui a identidade e a propriedade são conferidas
  // novamente no mundo atual. Alvos inimigos são permitidos, sujeitos inimigos não.
  if (typeof Lockstep !== "undefined") Lockstep.ORDENS.chamar = (v, o) => {
    if (![1, 2].includes(o?.j) || !ProtocoloRede.validar(o)) return false;
    const lado = NO_MUNDO.has(o.m) ? v : (o.j === 2 ? v.rival : v);
    if (!lado || typeof lado[o.m] !== "function") return false;
    const args = o.a.map(x => desref(v, x));
    if (!validarExecucao(v, o.j, o.m, args)) return false;
    if (o.m === "placeBuilding") args[3] = args[3] || [];
    if (o.m === "placeWall") args[5] = args[5] || [];
    if (o.m === "trainSquad") args[2] = null; // financiamento externo é exclusivo da simulação
    if (o.m === "evoluirCurral") args.length = 1; // custo e duração são do motor
    aplicando = true; ordemDe = o.j;
    try { lado[o.m](...args); return true; }
    finally { aplicando = false; ordemDe = 0; }
  };
  function validarExecucao(v, j, m, a) {
    const mine = j === 2 ? v.rival : v, team = j === 2 ? "rival" : "jogador";
    if (!mine) return false;
    const alive = x => !!x && !x.dead && (typeof x.hp !== "number" || x.hp > 0);
    const worker = x => alive(x) && mine.workers.includes(x);
    const building = x => alive(x) && (mine.buildings.includes(x) || x === mine.hall);
    const unit = x => alive(x) && v.units.includes(x) && x.team === team;
    const list = (xs, check, empty = false) => Array.isArray(xs) && (empty || xs.length > 0) && new Set(xs).size === xs.length && xs.every(check);
    const group = x => !!x && list(x.members, unit) && ((v.squads || []).includes(x) || x.selectionOnly === true);
    const boat = x => alive(x) && (v.boats || []).includes(x) && (x.owner ? x.owner === mine : x.team === team);
    const node = x => !!x && (typeof indexOfTile === "function" ? v.nodes.get(indexOfTile(x.x, x.y)) === x : [...v.nodes.values()].includes(x));
    const known = x => alive(x) && (v.units.includes(x) || [v,v.rival,v.gnomes,v.gnomes2].filter(Boolean).some(w => x === w.hall || (w.workers || []).includes(x) || (w.buildings || []).includes(x)) || (v.sheep || []).includes(x));
    const coord = n => Number.isFinite(n) && n >= 0 && n < (typeof SIZE === "number" ? SIZE : 128);
    const point = p => Array.isArray(p) && p.length === 2 && p.every(coord);
    const has = (table,key) => !!table && Object.prototype.hasOwnProperty.call(table,key);
    switch(m) {
      case "train": case "cancelTrain": case "upgrade": case "cancelUpgrade": case "retirarAldeoes": return true;
      case "clear": return worker(a[0]);
      case "move": return worker(a[0]) && coord(a[1]) && coord(a[2]);
      case "walk": return worker(a[0]) && a[1].every(point);
      case "gather": return worker(a[0]) && node(a[1]);
      case "hunt": return worker(a[0]) && alive(a[1]) && (v.sheep || []).includes(a[1]);
      case "sendToBuild": return worker(a[0]) && building(a[1]);
      case "assignFarm": return worker(a[0]) && building(a[1]) && a[1].kind === "fazenda";
      case "sendToHall": return worker(a[0]);
      case "assignAlchemy": return worker(a[0]) && building(a[1]) && (a[2] == null || node(a[2]));
      case "placeBuilding": return has(BUILDINGS,a[0]) && coord(a[1]) && coord(a[2]) && (a[3] == null || list(a[3],worker,true));
      case "placeWall": return has(BUILDINGS,a[0]) && !!BUILDINGS[a[0]].wall && a.slice(1,5).every(coord) && (a[5] == null || list(a[5],worker,true));
      case "removeBuilding": case "reseedFarm": case "cancelSquad": case "removeAlchemyWorker": return building(a[0]) && a[0] !== mine.hall;
      case "evoluirCurral": return building(a[0]) && a[0].kind === "curral";
      case "trainSquad": return building(a[0]) && a[0] !== mine.hall && has(SQUADS,a[1]) && (BUILDINGS[a[0].kind]?.trains || []).includes(a[1]);
      case "moveSquad": return group(a[0]) && coord(a[1]) && coord(a[2]);
      case "stopSquad": return group(a[0]);
      case "attackWith": return group(a[0]) && known(a[1]) && (typeof v.hostileTo === "function" ? v.hostileTo({team},a[1]) : a[1].team !== team);
      case "orderMove": return unit(a[0]) && coord(a[1]) && coord(a[2]);
      case "leavePatrol": return unit(a[0]);
      case "setStance": return list(a[0],unit);
      case "startPatrol": return list(a[0],unit) && a[1].every(point);
      case "addPatrolPoint": return (mine.patrols || []).includes(a[0]) && list([...a[0].members],unit) && point(a[1]);
      case "addProfession": case "removeProfession": return has(PROFESSIONS,a[0]);
      case "buyPotion": return has(POCOES.tipos,a[0]);
      case "throwPotion": return has(POCOES.tipos,a[0]) && coord(a[1]) && coord(a[2]);
      case "trainFishingBoat": case "cancelFishingBoat": return a[0] == null || (building(a[0]) && a[0].kind === "cais");
      case "orderFishing": return boat(a[0]) && (v.fishSchools || []).includes(a[1]);
      case "returnFishingBoat": case "stopFishingBoat": case "autoFish": return boat(a[0]);
      case "routeBoat": return boat(a[0]) && coord(a[1]) && coord(a[2]);
      case "definirEncontro": return building(a[0]) && (a[1] == null || (coord(a[1].x) && coord(a[1].y) && (a[1].node == null || node(a[1].node)) && (a[1].target == null || known(a[1].target))));
      case "comprarIngrediente": return has(ALQUIMIA.materiais,a[0]);
      default: return false;
    }
  }

  // ------------------------------------------------------------------ partida PvP: cada um do seu lado
  function preparar(mundo, eu) {
    MUNDO = mundo; EU = eu === 2 ? 2 : 1;
    if (typeof LOCKSTEP_DEPURAR !== "undefined" && LOCKSTEP_DEPURAR) { const up = mundo.update; mundo.update = function (dt) { if (!Lockstep.dentro) (globalThis.__updFora || (globalThis.__updFora = [])).push(dt + " " + new Error().stack.split("\n").slice(2, 8).map(l => l.trim().replace(/\(?https?:\/\/[^/]+\/aldeia\.js:(\d+):\d+\)?/, "@$1")).join(" < ")); return up.call(this, dt); }; }
    if (mundo.ai) mundo.ai.update = () => {}; // sem IA: a vila de lá é de gente
    // V186: cada aviso do topo vai só para o dono — a vila de cá é do jogador 1, a de lá do 2;
    // um aviso que nasce de uma ordem vai para quem deu a ordem
    if (typeof showToast === "function") {
      mundo.onMessage = msg => { if ((ordemDe || 1) === EU) showToast(msg); };
      if (mundo.rival) mundo.rival.onMessage = msg => { if (EU === 2) showToast(msg); };
    }
    interceptar(mundo); if (mundo.rival) { interceptar(mundo.rival); mundo.rival.humano = true; } // a vila de lá segue as regras de jogador
    // V181: cada jogador ganha a sua vila do Comandante, simples (6 aldeões coletando, casinhas, sem IA),
    // a do jogador 1 perto da vila de cá e a do 2 na posição espelhada, perto da vila de lá
    if (mundo.rival && !mundo.gnomes && typeof VilaGnoma !== "undefined" && VilaGnoma.simples) Lockstep.executar(() => {
      const h = mundo.hall, r = mundo.rival.hall;
      mundo.gnomes = VilaGnoma.simples(mundo, h, [h.x + 32, h.y + 12], "gnomos");
      mundo.gnomes2 = VilaGnoma.simples(mundo, r, [r.x - 32, r.y - 12], "gnomos2");
      mundo.rival.gnomes = mundo.gnomes2; // a vila de lá compra no Comandante dela
      if (mundo.gnomes) mundo.gnomes.dono = mundo; if (mundo.gnomes2) mundo.gnomes2.dono = mundo.rival; // avisos do Comandante vão para o dono
      mundo.alquimiaPvP = mundo.rival.alquimiaPvP = true; // poções e tropas mágicas liberadas desde o começo
      // missões para os dois, sorteadas e premiadas dentro da simulação (iguais nos dois computadores)
      if (typeof Missoes !== "undefined") { Missoes.iniciar(mundo); Missoes.iniciar(mundo.rival); Lockstep.aoPasso = W => { Missoes.passo(W); if (W.rival) Missoes.passo(W.rival); }; }
    });
    // começo igual para os dois: a vila de cá ganhou o bônus inicial do jogo solo; a de lá ganha o mesmo
    if (mundo.rival && !mundo.rival._bonusPvP) { mundo.rival._bonusPvP = true; for (const k of Object.keys(mundo.rival.stock)) mundo.rival.stock[k] = mundo.stock[k]; }
    globalThis.EQUIPE_LOCAL = EU === 2 ? "rival" : "jogador";
    // V182: ovelhas e rebanhos são do mapa: as duas vilas enxergam e caçam as mesmas (só o mundo as move)
    if (mundo.rival) { mundo.rival.sheep = mundo.sheep; mundo.rival.herds = mundo.herds; }
    if (EU === 2 && mundo.rival) {
      const lá = mundo.rival;
      // fora da simulação, a vila de lá enxerga a de cá como "rival" (para a tela); dentro, nada muda
      Object.defineProperty(lá, "rival", { configurable: true, get: () => (Lockstep.dentro ? undefined : mundo), set: () => {} });
      // V182: o que só existe no mundo (cardumes, barcos, minas, gaivotas...) a tela do jogador 2 lê do mundo;
      // dentro da simulação continua como antes (ausente), igual no computador do jogador 1
      for (const k of ["fishSchools", "boats", "mines", "jazidas", "seagulls", "tileLooks", "aquatic", "strategicSites", "waterSeed", "navigationRevision", "boatRoutes", "boatTerrain"]) {
        if (k in lá) continue;
        Object.defineProperty(lá, k, { configurable: true, enumerable: false,
          get: () => (Lockstep.dentro ? undefined : mundo[k]),
          set(valor) { Object.defineProperty(lá, k, { value: valor, writable: true, configurable: true, enumerable: true }); } });
      }
      village = lá;
      if (typeof view !== "undefined") { if ("village" in view) view.village = lá; try { view.centerOn(lá.hall.x + 2, lá.hall.y + 2); } catch (e) { /* ok */ } }
    }
  }
  const minhaVila = () => (EU === 2 ? MUNDO?.rival : MUNDO);

  // ------------------------------------------------------------------ saguão no menu: quem está online, desafiar, aceitar
  let conexao = null, sala = null, aviso = "", estadoTela = "inicio", painel = null;
  let quemOnline = [], historicoPresenca = null, recebidos = [], enviados = new Map(), meuNome = "";
  try { meuNome = localStorage.getItem("aldeia-nome") || ""; } catch (e) { /* sem armazenamento */ }
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const btn = (id, t, extra = "") => `<button type="button" class="mi-b" data-mi="${id}" ${extra}>${t}</button>`;
  const mini = (id, t, cls = "") => `<button type="button" class="mp-mini ${cls}" data-mi="${id}">${t}</button>`;
  function tempoTexto(segundos) {
    const n = Math.max(0, Math.floor(Number(segundos) || 0));
    return [
      [Math.floor(n / 86400), "d"], [Math.floor(n / 3600) % 24, "h"],
      [Math.floor(n / 60) % 60, "min"], [n % 60, "s"]
    ].filter(([valor, unidade]) => valor || unidade === "s")
      .map(([valor, unidade]) => valor + " " + unidade).join(" ");
  }
  function caixasTempo(t = Rede.temposDeJogo()) {
    return `<dl class="mp-tempos" aria-label="Tempo acumulado de jogo">
      <div><dt>Solo</dt><dd>${tempoTexto(t?.solo)}</dd></div>
      <div><dt>Multiplayer</dt><dd>${tempoTexto(t?.online)}</dd></div>
    </dl>`;
  }
  function sinalPresenca(online) {
    return `<small class="mp-presenca ${online ? "ligado" : "desligado"}"><i aria-hidden="true"></i>${online ? "Online" : "Offline"}</small>`;
  }
  function iconeBandeira(receita) {
    if (typeof Bandeiras === "undefined") return "";
    const svg = Bandeiras.svg(receita || Bandeiras.sortear(7), { largura: 30, altura: 20 });
    return `<b class="mp-bandeira" aria-hidden="true">${svg}</b>`;
  }
  const dataHoraPresenca = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit"
  });
  function historicoMarkup() {
    if (!historicoPresenca) return '<p class="mp-vazio">Buscando os registros do servidor…</p>';
    function periodo(titulo, periodo) {
      const registros = periodo.jogadores.length ? periodo.jogadores.map(j => `<li><div class="mp-jogador">
        <div class="mp-identidade">${iconeBandeira(j.bandeira)}<b>${esc(j.nome)}</b></div>${sinalPresenca(j.online)}
        <small>Tempo online: ${tempoTexto(j.tempo)}</small>
        <ul class="mp-acessos">${j.acessos.map(a => `<li>${dataHoraPresenca.format(a.entrada)} – ${a.saida === null ? "ainda online" : dataHoraPresenca.format(a.saida)}</li>`).join("")}</ul>
      </div></li>`).join("") : '<li class="mp-vazio">Nenhum acesso registrado neste período.</li>';
      return `<h4>${titulo}</h4><small>${dataHoraPresenca.format(periodo.inicio)} – ${dataHoraPresenca.format(periodo.fim)} · Brasília</small><ul class="mp-lista">${registros}</ul>`;
    }
    return periodo("Período atual", historicoPresenca.atual) + periodo("Últimas 24 h fechadas", historicoPresenca.anterior);
  }
  function listaOnline() {
    if (!quemOnline.length) return '<li class="mp-vazio">Ninguém online agora. Chame um amigo para abrir o jogo e entrar em Multijogador.</li>';
    return quemOnline.map(j => {
      const estado = j.solo ? "Jogando solo" : j.jogando ? "Jogando" : null;
      const botao = estado ? '<button type="button" class="mp-mini" disabled>Desafiar</button>'
        : [...enviados.values()].includes(j.id) ? "<i>convite enviado…</i>" : mini("mp-convidar:" + j.id, "Desafiar", "ok");
      return `<li><div class="mp-jogador"><div class="mp-identidade">${iconeBandeira(j.bandeira)}<b>${esc(j.nome)}</b></div>${sinalPresenca(j.online !== false)}${estado ? `<small>${estado}</small>` : ""}${j.tempos ? caixasTempo(j.tempos) : ""}</div><span>${botao}</span></li>`;
    }).join("");
  }
  function tela(estado) {
    estadoTela = estado || estadoTela; const p = painel; if (!p || !p.isConnected) return;
    if (estadoTela === "nome") {
      p.innerHTML = `<p class="mi-texto"><b>⚔️ Multijogador</b> · um rei contra o outro</p>` +
        `<label class="mp-campo">Seu nome de rei<input id="mp-nome" maxlength="18" value="${esc(meuNome)}" placeholder="Ex.: Jonathan" autocomplete="off"></label>` +
        (aviso ? `<p class="mi-aviso">${esc(aviso)}</p>` : "") + btn("mp-entrar-saguao", "Entrar no saguão", "autofocus") + btn("principal", "Voltar");
      return;
    }
    if (estadoTela === "conectando") { p.innerHTML = `<p class="mi-texto">Conectando ao servidor…</p>` + btn("mp-cancelar", "Cancelar"); return; }
    if (estadoTela === "saguao") {
      const conv = recebidos.map(c => `<li class="mp-convite">⚔️ <b>${esc(c.de.nome)}</b> te desafiou!<span>${mini("mp-aceitar:" + c.cid, "Aceitar", "ok")}${mini("mp-recusar:" + c.cid, "Recusar")}</span></li>`).join("");
      p.innerHTML = `<p class="mi-texto">Você está online como <b>${esc(meuNome)}</b></p>${caixasTempo()}` +
        (aviso ? `<p class="mi-aviso">${esc(aviso)}</p>` : "") +
        (conv ? `<ul class="mp-lista">${conv}</ul>` : "") +
        `<p class="mp-titulo">Online agora</p><ul id="mp-online" class="mp-lista">${listaOnline()}</ul>` +
        `<details class="mp-codigo-box"><summary>Jogar com código de sala</summary>${btn("mp-criar", "Criar sala")}<div class="mp-entrar"><input id="mp-codigo" maxlength="4" placeholder="CÓDIGO" autocomplete="off" spellcheck="false" aria-label="Código da sala">${btn("mp-entrar", "Entrar")}</div></details>` +
        `<details class="mp-codigo-box"><summary>Histórico online</summary><div id="mp-historico">${historicoMarkup()}</div></details>` +
        btn("mp-cancelar", "Sair do saguão");
      return;
    }
    if (estadoTela === "sala") {
      const js = sala.jogadores || [], eu = js.find(j => j.numero === sala.voce);
      p.innerHTML = `<p class="mi-texto">Sala</p><p class="mp-codigo">${esc(sala.codigo)}</p>` +
        `<p class="mi-texto"><small>Mande este código para o seu adversário.</small></p>` +
        `<ul class="mp-lista">${[1, 2].map(n => { const j = js.find(x => x.numero === n); return `<li>${n === sala.voce ? "👑 Você" : j ? "⚔️ " + esc(j.nome) : "… esperando adversário"}${j?.pronto ? " · <b>pronto</b>" : ""}</li>`; }).join("")}</ul>` +
        (eu?.pronto ? btn("mp-pronto-nao", "Cancelar pronto") : btn("mp-pronto", "Estou pronto", js.length === 2 ? "autofocus" : "")) + btn("mp-voltar-saguao", "Voltar ao saguão");
    }
  }
  globalThis.addEventListener?.("bandeira-atualizada", () => conexao?.atividade(Rede.temposDeJogo()));
  function conectar() {
    if (conexao) return conexao;
    tela("conectando");
    try {
      conexao = Rede.conectar(undefined, {
        "bem-vindo": m => { meuNome = m.nome; aviso = ""; conexao?.atividade(Rede.temposDeJogo()); tela("saguao"); },
        "historico-presenca": m => {
          historicoPresenca = m.historico;
          const registro = estadoTela === "saguao" && painel?.querySelector("#mp-historico");
          if (registro) registro.innerHTML = historicoMarkup();
        },
        online: m => {
          quemOnline = m.jogadores || [];
          const lista = estadoTela === "saguao" && painel?.querySelector("#mp-online");
          if (lista) lista.innerHTML = listaOnline();
        },
        convite: m => { recebidos = recebidos.filter(c => c.de.id !== m.de.id).concat(m); try { typeof sound !== "undefined" && sound.ui?.("ack"); } catch (e) { /* ok */ } tela(); },
        "convite-enviado": m => { enviados.set(m.cid, m.para.id); tela(); },
        "convite-cancelado": m => { recebidos = recebidos.filter(c => c.cid !== m.cid); enviados.delete(m.cid); tela(); },
        recusado: m => { enviados.delete(m.cid); aviso = m.por + " recusou o desafio."; tela(); },
        sala: (m, info) => { sala = { ...info }; tela("sala"); },
        jogadores: (m, info) => { if (sala) { sala.jogadores = info.jogadores; tela(); } },
        erro: m => { aviso = m.motivo; tela(); },
        falha: () => { conexao = null; aviso = "Não deu para falar com o servidor. O multijogador funciona em aldeia-cc.onrender.com."; tela("nome"); },
        fechada: () => { conexao = null; },
        comecar: (m, info) => { location.href = location.pathname + Rede.urlDaPartida(info.semente, info.codigo, info.chave) + "&eu=" + info.voce + "&modo=classico"; }
      });
    } catch (e) { conexao = null; aviso = "Este endereço não tem servidor de salas. Abra o jogo em aldeia-cc.onrender.com."; tela("nome"); return null; }
    return conexao;
  }
  function acao(id, p) {
    painel = p;
    const [nome, arg] = id.split(":");
    if (nome === "mp") { aviso = ""; return conexao ? tela("saguao") : tela("nome"); }
    if (nome === "mp-entrar-saguao") {
      meuNome = (document.getElementById("mp-nome")?.value || "").trim().slice(0, 18);
      if (!meuNome) { aviso = "Escolha um nome para os outros te acharem."; return tela("nome"); }
      try { localStorage.setItem("aldeia-nome", meuNome); } catch (e) { /* ok */ }
      const r = conectar(); r?.ola(meuNome); return;
    }
    if (nome === "mp-cancelar") { conexao?.fechar(); conexao = null; sala = null; quemOnline = []; historicoPresenca = null; recebidos = []; enviados.clear(); aviso = ""; return tela("nome"); }
    if (nome === "mp-convidar") { conexao?.convidar(arg); return; }
    if (nome === "mp-aceitar" || nome === "mp-recusar") { conexao?.responder(arg, nome === "mp-aceitar"); recebidos = recebidos.filter(c => c.cid !== arg); return tela(); }
    if (nome === "mp-pronto" || nome === "mp-pronto-nao") { conexao?.pronto(nome === "mp-pronto"); return; }
    if (nome === "mp-voltar-saguao") { conexao?.fechar(); conexao = null; sala = null; const r = conectar(); r?.ola(meuNome); return; }
    if (nome === "mp-criar" || nome === "mp-entrar") {
      const codigo = (document.getElementById("mp-codigo")?.value || "").trim().toUpperCase();
      if (nome === "mp-entrar" && codigo.length !== 4) { aviso = "Digite o código de 4 letras da sala."; return tela(); }
      const r = conectar(); if (!r) return;
      if (nome === "mp-criar") r.criar(meuNome || "Rei"); else r.entrar(codigo, meuNome || "Rei");
    }
  }

  // ------------------------------------------------------------------ V182: "Carregando…" em vez de mostrar a partida acelerada
  // Ao entrar (ou voltar) a partida pode estar adiantada: a simulação alcança por baixo de uma tela de
  // carregamento, sem desenhar o mapa, e só devolve o controle quando estiver em dia.
  const ATRASO_CARREGAR = 60, ORCAMENTO_MS = 30;
  let carga = null;
  function telaCarga() {
    let el = document.getElementById("mp-carga");
    if (!el) {
      el = document.createElement("div"); el.id = "mp-carga"; el.className = "mp-carga";
      el.innerHTML = '<div class="mp-carga-caixa"><p class="mp-carga-titulo">Carregando a partida…</p><div class="mp-carga-barra"><i></i></div><p class="mp-carga-nota"></p><ul class="mp-carga-status"></ul></div>';
      document.body.appendChild(el);
    }
    return el;
  }
  // A presença dos dois lados vem da sala confirmada pelo servidor.
  function conexoes() {
    const r = globalThis.salaAtual, info = r?.info || {};
    const eu = Boolean(r?.aberta && info.retomada);
    const outro = eu ? info.jogadores.find(j => j.numero !== info.voce) : null;
    return { eu, outro: Boolean(outro?.naPartida), conectandoOutro: Boolean(outro?.conectado && !outro.naPartida),
      outroConhecido: Boolean(outro), outroAlinhado: Boolean(outro?.alinhado),
      versaoIncompativel: Boolean(outro?.versaoIncompativel), caiuEm: info.caiuEm, esperaMs: info.esperaMs };
  }
  function mostrarCarga(fracao, nota, titulo = "Carregando a partida…") {
    if (typeof document === "undefined") return;
    const el = telaCarga(); el.hidden = false; el.dataset.motivo = titulo === "Esperando o adversário ficar online…" ? "espera" : "carga";
    el.querySelector("i").style.width = Math.round(Math.max(0, Math.min(1, fracao)) * 100) + "%";
    el.querySelector(".mp-carga-titulo").textContent = titulo;
    el.querySelector(".mp-carga-nota").textContent = nota;
    const on = conexoes(), linha = (nome, ok, txt) => '<li class="' + (ok ? "on" : "off") + '"><i></i>' + nome + ' <b>' + txt + '</b></li>';
    const estadoOutro = on.versaoIncompativel ? "versão incompatível" : !on.outroConhecido ? "estado não recebido" : on.conectandoOutro ? "entrando na partida" : !on.outro ? "sem conexão com a sala" : on.outroAlinhado ? "na partida" : "na sala · preparando";
    const html = linha("Você", on.eu, on.eu ? "na sala" : "confirmando ligação") + linha("Adversário", on.outro, estadoOutro);
    const st = el.querySelector(".mp-carga-status"); if (st.innerHTML !== html) st.innerHTML = html;
  }
  let recentrar = true; // depois que VOCÊ carregar (entrada ou volta), a câmera vai para a sua vila
  function esconderCarga() {
    const el = typeof document !== "undefined" && document.getElementById("mp-carga"); if (!el || el.hidden) return;
    el.hidden = true;
    if (!recentrar) return; // o adversário só voltou: a sua câmera e a sua seleção ficam como estavam
    recentrar = false;
    try { setSelection({ kind: "none" }); const h = village.hall; view.centerOn(h.x + 2, h.y + 2); updateInterface(); } catch (e) { /* ok */ }
  }
  // V183: o que a tela de espera mostra quando não é você que está carregando
  function telaDeEspera(p) {
    const on = conexoes(), info = globalThis.salaAtual?.info || {};
    if (info.adotando || (info.copiando && info.esperandoSeguir)) { // V193: 3º nível da sincronia
      mostrarCarga(.99, "As duas partidas tinham ficado diferentes. Copiando o estado do jogador 1 para as duas voltarem iguais…", "Corrigindo a partida…");
      return true;
    }
    if (!on.eu) {
      if (globalThis.salaAtual?.aberta) mostrarCarga(.1, "Aguardando confirmação do servidor…", "Entrando na sala…");
      else if (info.jaConectou) mostrarCarga(.99, "A conexão com a sala está sendo restabelecida.", "Reconectando…");
      else mostrarCarga(.05, "Conectando à sala…", "Carregando a partida…");
      return true;
    }
    if (!on.outro) {
      if (on.versaoIncompativel || info.motivoDesconexao === "versao") {
        const esperada = info.versaoEsperada || (typeof VERSAO_JOGO !== "undefined" ? VERSAO_JOGO : "mais recente");
        mostrarCarga(.99, "O adversário precisa atualizar para a versão " + esperada + ". A partida só começa quando os dois usam a mesma versão.", "Atualização necessária");
        return true;
      }
      if (on.conectandoOutro) { mostrarCarga(.99, "A partida começa assim que o adversário terminar de abrir a sala.", "Adversário entrando…"); return true; }
      if (!on.outroConhecido) { mostrarCarga(.99, "A sala ainda não confirmou o estado do adversário. A aguardar resposta do servidor…", "A confirmar a ligação…"); return true; }
      const resta = on.caiuEm && on.esperaMs ? Math.max(0, Math.ceil((on.caiuEm + on.esperaMs - Date.now()) / 1000)) : null;
      mostrarCarga(.99, resta !== null ? "Se ele não voltar em " + resta + " s, você vence por abandono." : "A partida começa assim que ele entrar.", "Esperando o adversário ficar online…");
      return true;
    }
    if (info.esperandoSeguir) {
      const po = info.progressoOutro;
      if (po !== null && po !== undefined && po < 1) mostrarCarga(.99, "Ele está em " + Math.round(po * 100) + "% — vocês voltam juntos, no mesmo ponto.", "Esperando o adversário terminar de carregar…");
      else mostrarCarga(.99, "Conferindo se as duas partidas estão iguais…", "Conferindo a partida…");
      return true;
    }
    if (p.turnoRecebido < 0) { mostrarCarga(.05, "Conectando à sala…", "Carregando a partida…"); return true; }
    return false;
  }
  // devolve true enquanto a tela de carregamento estiver na frente (o mapa não é desenhado)
  function avancarNaTela(p) {
    const r = globalThis.salaAtual;
    if (r?.info?.encerrada) {
      p.interromper();
      mostrarCarga(1, r.info.motivoFim || "A partida foi interrompida.", "Partida encerrada");
      if (typeof document !== "undefined") {
        const el = telaCarga();
        if (!el.querySelector("[data-mp-fim]")) {
          const b = document.createElement("button"); b.type = "button"; b.className = "mi-b"; b.dataset.mpFim = "1"; b.textContent = "Voltar ao menu";
          b.onclick = () => { r.fechar(); location.href = location.pathname; };
          el.querySelector(".mp-carga-caixa").appendChild(b);
        }
      }
      return true;
    }
    const falta = p.passosDisponiveis;
    if (!carga && falta > ATRASO_CARREGAR) { carga = { total: falta, feitos: 0 }; recentrar = true; }
    if (carga) {
      const fim = performance.now() + ORCAMENTO_MS;
      while (p.passosDisponiveis > 0 && performance.now() < fim) { const f = p.avancar(8); if (!f) break; carga.feitos += f; }
      carga.total = Math.max(carga.total, carga.feitos + p.passosDisponiveis);
      const fracao = carga.total ? carga.feitos / carga.total : 1;
      r?.progresso?.(fracao); // o adversário vê a sua porcentagem
      if (p.passosDisponiveis > 0) { mostrarCarga(fracao, "Alcançando o que aconteceu: " + Math.round(Lockstep.numeroPasso * Lockstep.PASSO) + " s de jogo"); return true; }
      carga = null; r?.progresso?.(1); r?.verificarAlinhamento?.();
    }
    if (telaDeEspera(p)) { if (p.passosDisponiveis > 0) p.avancar(6); r?.verificarAlinhamento?.(); return true; }
    esconderCarga();
    const antes = village.time;
    p.avancar(6);
    // V185: a Mão do Rei também aconselha o jogador 2 (só na tela dele; não mexe na simulação)
    if (EU === 2 && typeof MaoDoReiConselhos === "function" && village.time > antes) { try { MaoDoReiConselhos(village, village.time - antes); } catch (e) { /* conselho nunca atrapalha */ } }
    return false;
  }
  if (typeof Lockstep !== "undefined") Lockstep.avancarNaTela = avancarNaTela;

  // ------------------------------------------------------------------ selo da partida online
  function selo() {
    if (typeof document === "undefined" || typeof innerWidth !== "number" || !Lockstep.ativo) return;
    const s = Rede.salaDaURL(); if (!s) return;
    const el = document.createElement("div"); el.id = "mp-selo"; el.className = "mp-selo"; el.setAttribute("aria-live", "polite");
    document.body.appendChild(el);
    const atualizar = () => {
      // fim de partida visto do lado de lá: a vitória de um é a derrota do outro
      if (MUNDO?.result) { try { localStorage.removeItem("aldeia-partida-online"); } catch (e) { /* ok */ } } // V185: acabou, não há para onde voltar
      if (EU === 2 && MUNDO?.result && !village.result) village.result = /^Vitória/.test(MUNDO.result) ? "Derrota. Seu Centro da Cidade foi destruído." : "Vitória! Você destruiu o Centro da Cidade do adversário.";
      const on = conexoes();
      const atras = Lockstep.partidaAtual ? Lockstep.partidaAtual.passosDisponiveis : 0;
      el.innerHTML = `🌐 Sala <b>${esc(s.codigo)}</b> · ${Multijogador.eu === 2 ? "vila de lá" : "vila de cá"} · ${on.eu && on.outro ? "⚔️ 1 contra 1" : "esperando o adversário"}${atras > 40 ? " · alcançando…" : ""}${Multijogador.dessinc ? ' · <span class="mp-erro">fora de sincronia</span>' : ""}`;
    };
    setInterval(atualizar, 500); atualizar();
  }
  if (typeof document !== "undefined" && typeof innerWidth === "number") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", selo); else setTimeout(selo, 0);
    const css = document.createElement("style");
    css.textContent = `.mp-entrar{display:flex;gap:6px;align-items:stretch}.mp-entrar input{flex:1;min-width:0;padding:8px 10px;border:3px solid #0c0704;border-radius:4px;background:#f4e8c8;color:#2a1808;font:700 20px/1 var(--font-display,monospace);letter-spacing:.3em;text-transform:uppercase;text-align:center}.mp-entrar .mi-b{flex:0 0 auto;width:auto;padding-inline:18px}
.mp-codigo{margin:2px 0 4px;text-align:center;font:700 44px/1 var(--font-display,monospace);letter-spacing:.25em;color:#f2d08a;text-shadow:3px 3px 0 #0c0704}
.mp-lista{list-style:none;margin:8px 0;padding:0;display:grid;gap:4px}.mp-lista li{padding:6px 10px;border:2px solid #0c0704;border-radius:4px;background:#00000040;color:#f4e8c8;font-size:14px}
.mp-campo{display:grid;gap:4px;margin:6px 0;color:#f4e8c8;font-size:14px}.mp-campo input{padding:9px 10px;border:3px solid #0c0704;border-radius:4px;background:#f4e8c8;color:#2a1808;font:700 18px/1 system-ui,sans-serif}
.mp-titulo{margin:10px 0 0;color:#f2d08a;font-size:13px;letter-spacing:.08em;text-transform:uppercase}
.mp-lista li{display:flex;align-items:center;justify-content:space-between;gap:8px}.mp-lista li span{display:flex;gap:6px;flex:none}.mp-jogador{min-width:0;overflow-wrap:anywhere}.mp-jogador small{display:block}.mp-identidade{display:flex;align-items:center;gap:6px}.mp-bandeira{flex:none;display:inline-flex}
.mp-presenca i{display:inline-block;width:8px;height:8px;border-radius:100%;margin-right:5px;vertical-align:1px}
.mp-presenca.ligado i{background:#71ec95;box-shadow:0 0 6px #43d96c}
.mp-presenca.desligado i{background:#ff7f83;box-shadow:0 0 6px #f8575b}
.mp-acessos{list-style:none;padding:0;margin:3px 0}.mp-lista .mp-acessos li{padding:1px 0;border:0;background:none;font-size:11px}
.mp-jogador small{color:#c2ad86;font-size:12px}
.mp-tempos{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin:5px 0;padding:0;color:#f4e8c8;font-size:12px}
.mp-tempos div{min-width:0;padding:4px 6px;border:1px solid #806443;border-radius:4px;background:#36281b;overflow-wrap:anywhere}
.mp-tempos dt{color:#c2ad86}.mp-tempos dd{margin:0;font-weight:700;font-variant-numeric:tabular-nums}.mp-lista i{color:#c2ad86;font-size:12px}
.mp-convite{background:#5a2a1a99!important;border-color:#f2d08a!important;animation:mp-pisca 1s ease-in-out 3}@keyframes mp-pisca{50%{filter:brightness(1.5)}}
.mp-vazio{color:#c2ad86!important;font-size:13px!important;justify-content:center!important;text-align:center}
.mp-mini{padding:5px 10px;border:2px solid #0c0704;border-radius:4px;background:#6b5539;color:#fff;font:700 13px/1 system-ui,sans-serif;cursor:pointer}.mp-mini:disabled{background:#525257;color:#ddd;cursor:default}.mp-mini.ok{background:linear-gradient(#e9c66f,#b9832f);color:#2a1808}
.mp-codigo-box{margin:8px 0;color:#f4e8c8;font-size:13px}.mp-codigo-box summary{cursor:pointer;color:#c2ad86;margin-bottom:6px}
.mp-carga{position:fixed;inset:0;z-index:400;display:grid;place-items:center;background:radial-gradient(#2a1d11f0,#0c0704fa);touch-action:none}.mp-carga[hidden]{display:none}
.mp-carga-caixa{width:min(360px,86vw);padding:22px 20px;border:3px solid #0c0704;border-radius:10px;background:#3a2a18;box-shadow:inset 0 0 0 2px #e8c27a44,0 10px 30px #000c;text-align:center;color:#f4e8c8}
.mp-carga-titulo{margin:0 0 14px;font:700 20px/1.2 var(--font-display,serif);color:#f2d08a;text-shadow:2px 2px 0 #0c0704}
.mp-carga-barra{height:14px;border:2px solid #0c0704;border-radius:7px;background:#1a120b;overflow:hidden}.mp-carga-barra i{display:block;height:100%;width:0;background:linear-gradient(90deg,#9ee07a,#e6f59a);transition:width .15s}
.mp-carga-nota{margin:10px 0 0;font-size:13px;color:#c2ad86}
.mp-carga-status{list-style:none;margin:14px 0 0;padding:0;display:grid;gap:6px;text-align:left}.mp-carga-status li{display:flex;align-items:center;gap:8px;padding:6px 10px;border:2px solid #0c0704;border-radius:6px;background:#00000040;font-size:14px}.mp-carga-status li b{margin-left:auto;font-weight:700}
.mp-carga-status li i{width:10px;height:10px;border-radius:50%;flex:none}.mp-carga-status li.on i{background:#7ee07a;box-shadow:0 0 6px #7ee07a}.mp-carga-status li.off i{background:#ff7a5a;box-shadow:0 0 6px #ff7a5a;animation:mp-pisca 1s ease-in-out infinite}.mp-carga-status li.on b{color:#b9e58c}.mp-carga-status li.off b{color:#ff9f88}
.mp-volta .mi-b{margin-top:14px;width:100%}.mp-volta .mp-mini{margin-top:10px;background:transparent;border-color:#6b5539;color:#c2ad86}
.mp-selo{position:fixed;top:calc(10px + env(safe-area-inset-top,0px));left:50%;transform:translateX(-50%);z-index:60;padding:5px 12px;border:2px solid #0c0704;border-radius:8px;background:#2a1d11e6;color:#f4e8c8;font:600 13px/1.2 system-ui,sans-serif;pointer-events:none;white-space:nowrap}.mp-selo b{color:#f2d08a;letter-spacing:.1em}.mp-erro{color:#ff9f88}`;
    document.head.appendChild(css);
  }

  // ------------------------------------------------------------------ V185: voltar para a partida pelo link
  // Abriu o jogo sem estar na partida (botão voltar, outra aba, o link de novo…) e há uma partida guardada
  // neste celular que ainda vale no servidor: avisa e leva de volta para ela, na mesma vila.
  async function procurarPartidaGuardada() {
    if (typeof document === "undefined" || typeof innerWidth !== "number" || typeof location === "undefined") return;
    if (Rede.salaDaURL()) return; // já está dentro de uma partida
    let g = null; try { g = JSON.parse(localStorage.getItem("aldeia-partida-online") || "null"); } catch (e) { g = null; }
    if (!g || !g.busca || !g.codigo || Date.now() - (g.quando || 0) > 6 * 3600_000) return;
    let ativa = false;
    try { const r = await fetch("sala-ativa?codigo=" + encodeURIComponent(g.codigo) + "&chave=" + encodeURIComponent(g.chave), { cache: "no-store" }); ativa = r.ok && (await r.json()).ativa; } catch (e) { return; } // sem servidor: não decide nada
    if (!ativa) { try { localStorage.removeItem("aldeia-partida-online"); } catch (e) { /* ok */ } return; }
    const el = document.createElement("div"); el.className = "mp-carga mp-volta"; el.id = "mp-volta";
    el.innerHTML = '<div class="mp-carga-caixa"><p class="mp-carga-titulo">Você está numa partida online</p><p class="mp-carga-nota">Sala <b>' + esc(g.codigo) + '</b> · ' + (g.eu === 2 ? "vila de lá" : "vila de cá") + '</p><p class="mp-carga-nota mp-volta-conta">Voltando em 3…</p>' +
      '<button type="button" class="mi-b" data-volta="ir">⚔️ Voltar para a partida agora</button><button type="button" class="mp-mini" data-volta="ficar">Ficar no menu</button></div>';
    document.body.appendChild(el);
    const ir = () => { location.href = location.pathname + g.busca; };
    let n = 3; const t = setInterval(() => { n--; const c = el.querySelector(".mp-volta-conta"); if (c) c.textContent = n > 0 ? "Voltando em " + n + "…" : "Voltando…"; if (n <= 0) { clearInterval(t); ir(); } }, 1000);
    el.addEventListener("click", e => { const b = e.target.closest("[data-volta]"); if (!b) return; clearInterval(t); if (b.dataset.volta === "ir") ir(); else el.remove(); });
  }
  if (typeof document !== "undefined" && typeof innerWidth === "number") { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", procurarPartidaGuardada); else setTimeout(procurarPartidaGuardada, 0); }

  return { acao, caixasTempo, ref, desref, METODOS, preparar, minhaVila, get mundo() { return MUNDO; }, get eu() { return EU; }, dessinc: false };
})();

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
  let aplicando = false, MUNDO = null, EU = 1;
  let ultimoAviso = null;
  function avisarDoJogador(numero, mensagem, som) {
    if (numero === EU) ultimoAviso = { mensagem, som };
  }
  function avisarEntidade(entidade, mensagem, som) {
    const equipe = entidade.owner?.dono?.team || entidade.team;
    if (equipe === "jogador" || equipe === "rival") avisarDoJogador(equipe === "rival" ? 2 : 1, mensagem, som);
  }
  function resultadoLocal() {
    const resultado = MUNDO?.result;
    if (!resultado || EU === 1) return resultado;
    return /^Vitória/.test(resultado) ? "Derrota. Seu Centro da Cidade foi destruído." : "Vitória! Você destruiu o Centro da Cidade do adversário.";
  }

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
    aplicando = true;
    try { lado[o.m](...args); return true; }
    finally { aplicando = false; }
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
    // O dono do aviso é a vila que emite o evento, inclusive em tarefas que terminam depois da ordem.
    mundo.onMessage = (mensagem, som) => avisarDoJogador(1, mensagem, som);
    if (mundo.rival) mundo.rival.onMessage = (mensagem, som) => avisarDoJogador(2, mensagem, som);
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
  let tabelaRanking = null, prazoSaguao = null, repeticaoSaguao = null, tentativasSaguao = 0;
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
  function iconeMP(simbolo) {
    return `<span class="mp-icone" aria-hidden="true">${simbolo}︎</span>`;
  }
  function tempoOffline(saida) {
    const minutos = Math.max(0, Math.floor((Date.now() - saida) / 60000));
    if (!minutos) return "há menos de 1 min";
    return "há " + [
      [Math.floor(minutos / 1440), "d"], [Math.floor(minutos / 60) % 24, "h"], [minutos % 60, "min"]
    ].filter(([valor]) => valor).map(([valor, unidade]) => valor + " " + unidade).join(" ");
  }
  function caixasTempo(t = Rede.temposDeJogo()) {
    return `<dl class="mp-tempos" aria-label="Tempo acumulado de jogo">
      <div><dt>${iconeMP("⚑")}Solo</dt><dd>${tempoTexto(t?.solo)}</dd></div>
      <div><dt>${iconeMP("⚔")}Multiplayer</dt><dd>${tempoTexto(t?.online)}</dd></div>
    </dl>`;
  }
  function sinalPresenca(online, ultimaSaida) {
    const duracao = !online && Number.isFinite(ultimaSaida)
      ? ` <span data-mp-saida="${ultimaSaida}">${tempoOffline(ultimaSaida)}</span>` : "";
    return `<small class="mp-presenca ${online ? "ligado" : "desligado"}"><i aria-hidden="true"></i>${online ? "Online" : "Offline"}${duracao}</small>`;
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
        <div class="mp-identidade">${iconeBandeira(j.bandeira)}<b>${esc(j.nome)}</b></div>${sinalPresenca(j.online, j.ultimaSaida)}
        <small>${iconeMP("◷")}Tempo online: ${tempoTexto(j.tempo)}</small>
        <ul class="mp-acessos">${j.acessos.map(a => `<li>${dataHoraPresenca.format(a.entrada)} – ${a.saida === null ? "ainda online" : dataHoraPresenca.format(a.saida)}</li>`).join("")}</ul>
      </div></li>`).join("") : '<li class="mp-vazio">Nenhum acesso registrado neste período.</li>';
      return `<section class="mp-periodo"><h3>${titulo}</h3><small>${dataHoraPresenca.format(periodo.inicio)} – ${dataHoraPresenca.format(periodo.fim)} · Brasília</small><ul class="mp-lista">${registros}</ul></section>`;
    }
    return periodo("Período atual", historicoPresenca.atual) + periodo("Últimas 24 h fechadas", historicoPresenca.anterior);
  }
  function rankingMarkup() {
    if (!tabelaRanking) return '<p class="mp-vazio">Carregando o ranking…</p>';
    if (!tabelaRanking.habilitado) return '<p class="mp-vazio">O ranking aguarda a configuração do servidor.</p>';
    const pessoal = tabelaRanking.entrada
      ? `<p class="mp-ranking-eu">Sua posição <b>${tabelaRanking.entrada.posicao}º</b> · ${tabelaRanking.entrada.trofeus} troféu(s)</p>`
      : tabelaRanking.vinculado ? '<p class="mp-ranking-eu">Você tem 0 troféus.</p>'
        : '<p class="mp-ranking-eu">Entre com Google no menu para disputar troféus.</p>';
    const jogadores = tabelaRanking.jogadores.map((j, i) =>
      `<li><div><strong>${i + 1}º</strong> ${esc(j.nome)}</div><b>${j.trofeus} 🏆</b></li>`).join("");
    return pessoal + '<p class="mp-ranking-regra">+1 por vitória confirmada em batalha entre duas contas Google.</p>' +
      '<ol class="mp-lista">' + (jogadores || '<li class="mp-vazio">Ainda não há vitórias no ranking.</li>') + '</ol>';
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
  function topoMP(titulo, subtitulo) {
    return `<header class="mp-topo"><div class="mp-emblema" aria-hidden="true">⚔</div><div><h1>${titulo}</h1><p>${subtitulo}</p></div></header>`;
  }
  function tela(estado) {
    const anterior = estadoTela;
    estadoTela = estado || estadoTela;
    const p = painel; if (!p || !p.isConnected) return;
    const mesmaTela = anterior === estadoTela;
    const codigoDigitado = mesmaTela ? p.querySelector("#mp-codigo")?.value || "" : "";
    p.classList.add("mp-painel");
    p.closest("#menu-inicial")?.classList.add("mi-multijogador");
    p.dataset.mpTela = estadoTela;
    const alerta = aviso ? `<p class="mi-aviso" role="status">${esc(aviso)}</p>` : "";
    if (estadoTela === "nome") {
      p.innerHTML = topoMP("Multiplayer", "Escolha o nome que aparece no saguão.") +
        `<section class="mp-cartao mp-entrada">
        <label class="mp-campo" for="mp-nome">Seu nome de rei</label>
        <input class="mp-input" id="mp-nome" maxlength="18" value="${esc(meuNome)}" autocomplete="off">
        ${alerta}<div class="mp-acoes">${btn("mp-entrar-saguao", "Entrar no saguão", "autofocus")}${btn("principal", "Voltar")}</div>
        </section>`;
      return;
    }
    if (estadoTela === "conectando") {
      p.innerHTML = topoMP(tentativasSaguao ? "Restabelecendo saguão" : "Conectando", "Aguardando resposta do servidor.") +
        `<div class="mp-conectando" role="status" aria-label="Conectando ao servidor"><i></i><i></i><i></i></div>` + btn("mp-cancelar", "Cancelar");
      return;
    }
    if (estadoTela === "saguao") {
      const conv = recebidos.map(c => `<li class="mp-convite"><div><strong>${esc(c.de.nome)}</strong> te desafiou</div><span>${mini("mp-aceitar:" + c.cid, "Aceitar", "ok")}${mini("mp-recusar:" + c.cid, "Recusar")}</span></li>`).join("");
      p.innerHTML = topoMP("Saguão", "Conectado como " + esc(meuNome)) + alerta +
        (conv ? `<ul class="mp-lista mp-convites" aria-label="Convites recebidos">${conv}</ul>` : "") +
        `<div class="mp-colunas">
          <div class="mp-principal">
            <section class="mp-cartao mp-online"><h2 class="mp-titulo"><i aria-hidden="true"></i>Online agora</h2><ul id="mp-online" class="mp-lista">${listaOnline()}</ul></section>
            <section class="mp-cartao"><h2 class="mp-titulo">${iconeMP("▦")}Jogar com código de sala</h2>
              <div class="mp-sala-acoes"><div class="mp-entrar"><input class="mp-input" id="mp-codigo" maxlength="4" value="${esc(codigoDigitado)}" placeholder="CÓDIGO" autocomplete="off" spellcheck="false" aria-label="Código da sala">${btn("mp-entrar", "Entrar")}</div>${btn("mp-criar", "Criar sala")}</div>
            </section>
            <section class="mp-cartao"><h2 class="mp-titulo">${iconeMP("◷")}Seu tempo de jogo</h2>${caixasTempo()}</section>
            <section class="mp-cartao"><h2 class="mp-titulo">${iconeMP("🏆")}Ranking multiplayer</h2><div id="mp-ranking">${rankingMarkup()}</div></section>
          </div>
          <section class="mp-cartao"><h2 class="mp-titulo">${iconeMP("≡")}Histórico de presença</h2><div id="mp-historico">${historicoMarkup()}</div></section>
        </div><div class="mp-rodape">${btn("mp-cancelar", "Sair do saguão")}</div>`;
      return;
    }
    if (estadoTela === "sala" && sala) {
      const js = sala.jogadores || [], eu = js.find(j => j.numero === sala.voce);
      p.innerHTML = topoMP("Sala de partida", "Envie o código ao seu adversário.") +
        `<div class="mp-colunas"><section class="mp-cartao mp-sala-codigo"><h2 class="mp-titulo">${iconeMP("▦")}Código da sala</h2><p class="mp-codigo">${esc(sala.codigo)}</p></section>
         <section class="mp-cartao"><h2 class="mp-titulo">${iconeMP("♟")}Jogadores</h2><ul class="mp-lista">${[1, 2].map(n => {
          const j = js.find(x => x.numero === n);
          return `<li><b>${n === sala.voce ? "Você" : j ? esc(j.nome) : "Aguardando adversário"}</b>${j ? `<small class="mp-pronto ${j.pronto ? "ok" : ""}">${j.pronto ? "Pronto" : "Aguardando"}</small>` : ""}</li>`;
        }).join("")}</ul></section></div>` + alerta +
        `<div class="mp-acoes">${eu?.pronto ? btn("mp-pronto-nao", "Cancelar pronto") : btn("mp-pronto", "Estou pronto", js.length === 2 ? "autofocus" : "")}${btn("mp-voltar-saguao", "Voltar ao saguão")}</div>`;
    }
  }
  globalThis.addEventListener?.("aldeia-ranking-vinculado", () => conexao?.atividade(Rede.temposDeJogo()));
  globalThis.addEventListener?.("bandeira-atualizada", () => conexao?.atividade(Rede.temposDeJogo()));
  function fecharSaguao() {
    clearTimeout(prazoSaguao); clearTimeout(repeticaoSaguao);
    tentativasSaguao = 0;
    const anterior = conexao;
    conexao = null;
    anterior?.fechar();
  }
  function recuperarSaguao(atual) {
    if (conexao !== atual) return;
    clearTimeout(prazoSaguao);
    conexao = null;
    atual.fechar();
    if (!painel?.classList.contains("mp-painel")) return;
    if (estadoTela === "sala") {
      aviso = "A ligação caiu enquanto a sala aguardava. Entre pelo código novamente ou crie uma sala.";
    }
    sala = null; quemOnline = []; recebidos = []; enviados.clear();
    if (tentativasSaguao === 0 && typeof fetch === "function") {
      fetch("/saude", { cache: "no-store", signal: globalThis.AbortSignal?.timeout?.(12000) }).catch(() => {});
    }
    if (tentativasSaguao >= 4) {
      aviso = "A sala não respondeu. Toque em Entrar no saguão para tentar de novo.";
      tela("nome");
      return;
    }
    const espera = 700 * 2 ** tentativasSaguao++;
    tela("conectando");
    repeticaoSaguao = setTimeout(() => conectar()?.ola(meuNome), espera);
  }
  function conectar() {
    if (conexao) return conexao;
    tela("conectando");
    try {
      const atual = Rede.conectar(undefined, {
        "bem-vindo": m => {
          if (conexao !== atual) return;
          clearTimeout(prazoSaguao); tentativasSaguao = 0;
          meuNome = m.nome; conexao.atividade(Rede.temposDeJogo()); tela("saguao"); aviso = "";
        },
        ranking: m => {
          tabelaRanking = m;
          const bloco = estadoTela === "saguao" && painel?.querySelector("#mp-ranking");
          if (bloco) bloco.innerHTML = rankingMarkup();
        },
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
        fechada: () => recuperarSaguao(atual),
        comecar: (m, info) => { location.href = location.pathname + Rede.urlDaPartida(info.semente, info.codigo, info.chave) + "&eu=" + info.voce + "&modo=classico"; }
      });
      conexao = atual;
      prazoSaguao = setTimeout(() => recuperarSaguao(atual), 12_000);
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
      fecharSaguao();
      const r = conectar(); r?.ola(meuNome); return;
    }
    if (nome === "mp-cancelar") { fecharSaguao(); sala = null; tabelaRanking = null; quemOnline = []; historicoPresenca = null; recebidos = []; enviados.clear(); aviso = ""; return tela("nome"); }
    if (nome === "mp-convidar") { conexao?.convidar(arg); return; }
    if (nome === "mp-aceitar" || nome === "mp-recusar") { conexao?.responder(arg, nome === "mp-aceitar"); recebidos = recebidos.filter(c => c.cid !== arg); return tela(); }
    if (nome === "mp-pronto" || nome === "mp-pronto-nao") { conexao?.pronto(nome === "mp-pronto"); return; }
    if (nome === "mp-voltar-saguao") { fecharSaguao(); sala = null; const r = conectar(); r?.ola(meuNome); return; }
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
  const ATRASO_CARREGAR = 60, ORCAMENTO_MS = 30, JANELA_DISCRETA_MS = 3000;
  let carga = null, interrupcaoEm = null, estadoSincronia = "ajustando";
  function alcancar(p, orcamento, maximo) {
    const limite = performance.now() + orcamento;
    let feitos = 0;
    while (p.passosDisponiveis > 0 && feitos < maximo && performance.now() < limite) {
      const n = p.avancar(Math.min(8, maximo - feitos));
      if (!n) break;
      feitos += n;
    }
    return feitos;
  }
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
      if (info.jaConectou && !recentrar) {
        mostrarCarga(.99, "A conexão com a sala está sendo restabelecida.", "Reconectando…");
        return true;
      }
      if (globalThis.salaAtual?.aberta) mostrarCarga(.1, "Aguardando confirmação do servidor…", "Entrando na sala…");
      else if (info.jaConectou) mostrarCarga(.99, "A conexão com a sala está sendo restabelecida.", "Reconectando…");
      else mostrarCarga(.05, "Conectando à sala…", "Carregando a partida…");
      return true;
    }
    if (!on.outro) {
      if (info.recuperandoSala && !on.versaoIncompativel) {
        mostrarCarga(.99, "A sala foi recuperada do registro. A partida continua quando os dois voltarem.", "Retomando a partida…");
        return true;
      }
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
    if (p.pedindoFalta) {
      mostrarCarga(.99, "Buscando no servidor os turnos que faltam.", "Recuperando a sincronia…");
      return true;
    }
    if (p.turnoRecebido < 0) { mostrarCarga(.05, "Conectando à sala…", "Carregando a partida…"); return true; }
    return false;
  }
  // devolve true enquanto a tela de carregamento estiver na frente (o mapa não é desenhado)
  function avancarNaTela(p) {
    const r = globalThis.salaAtual;
    if (r?.info?.encerrada) {
      estadoSincronia = "pausada";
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
    const on = conexoes(), info = r?.info;
    const falta = p.passosDisponiveis;
    const ajustando = !on.eu || !on.outro || info?.esperandoSeguir || info?.adotando || p.pedindoFalta ||
      falta > 12 || Multijogador.dessinc;
    if (ajustando) interrupcaoEm ??= performance.now();
    else interrupcaoEm = null;
    const breve = !recentrar && ajustando && !on.versaoIncompativel && performance.now() - interrupcaoEm < JANELA_DISCRETA_MS;
    estadoSincronia = !ajustando ? "estavel" : breve || on.eu && on.outro ? "ajustando" : "pausada";
    if (breve) {
      // Só executa turnos contíguos já recebidos. O mapa permanece visível mesmo se não houver turnos.
      alcancar(p, 8, 32);
      r?.verificarAlinhamento?.();
      esconderCarga();
      return false;
    }
    if (!carga && falta > ATRASO_CARREGAR) carga = { total: falta, feitos: 0 };
    if (carga) {
      carga.feitos += alcancar(p, ORCAMENTO_MS, 160);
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
  function painelDaPartida() {
    const el = document.createElement("aside");
    el.className = "mp-social";
    el.innerHTML = `<div class="mp-social-acoes">
      <button type="button" data-bau hidden></button>
      <button type="button" data-kits aria-controls="mp-kits" aria-expanded="false" hidden>Kits do baú</button>
      <button type="button" data-chat aria-controls="mp-chat" aria-expanded="false">Chat da partida</button>
    </div>
    <section id="mp-kits" aria-label="Kits do campeonato" hidden></section>
    <section id="mp-chat" hidden aria-label="Chat entre jogadores">
      <ol data-mensagens role="log" aria-live="polite"></ol>
      <form><input aria-label="Mensagem para o adversário" maxlength="240" autocomplete="off" placeholder="Mensagem"><button>Enviar</button></form>
      <small data-chat-status role="status"></small>
    </section>`;
    document.body.appendChild(el);
    const caixa = el.querySelector("#mp-chat"), lista = el.querySelector("[data-mensagens]");
    const abrir = el.querySelector("[data-chat]"), bau = el.querySelector("[data-bau]");
    const abrirKits = el.querySelector("[data-kits]"), listaKits = el.querySelector("#mp-kits");
    const campo = el.querySelector("input"), status = el.querySelector("[data-chat-status]");
    let ultimo = null, ultimosKits = null, naoLidas = 0, enviouEm = 0;
    abrir.onclick = () => {
      caixa.hidden = !caixa.hidden;
      abrir.setAttribute("aria-expanded", String(!caixa.hidden));
      if (!caixa.hidden) { listaKits.hidden = true; abrirKits.setAttribute("aria-expanded", "false"); naoLidas = 0; abrir.textContent = "Chat da partida"; campo.focus(); }
    };
    bau.onclick = () => iniciarCasaCampeonato();
    abrirKits.onclick = () => {
      listaKits.hidden = !listaKits.hidden;
      abrirKits.setAttribute("aria-expanded", String(!listaKits.hidden));
      if (!listaKits.hidden) { caixa.hidden = true; abrir.setAttribute("aria-expanded", "false"); }
    };
    listaKits.addEventListener("click", e => {
      const botao = e.target.closest("[data-kit]");
      if (!botao) return;
      if (!globalThis.salaAtual?.kitCampeonato(botao.dataset.kit)) showToast("Reconectando à sala. Tente novamente.");
    });
    el.querySelector("form").addEventListener("submit", e => {
      e.preventDefault();
      const texto = campo.value.trim(), agora = Date.now();
      if (!texto) return;
      if (agora - enviouEm < 850) { status.textContent = "Aguarde um instante antes de enviar."; return; }
      if (!globalThis.salaAtual?.chat(texto)) { status.textContent = "Aguarde a reconexão para enviar."; return; }
      enviouEm = agora; campo.value = ""; status.textContent = ""; campo.focus();
    });
    return () => {
      const r = globalThis.salaAtual;
      el.hidden = !r?.info.retomada || r.info.encerrada;
      const casas = r?.info.casasCampeonato || 0;
      bau.hidden = !(casas > 0 && Lockstep.numeroPasso < 2400);
      bau.textContent = "▦ Baú · " + casas;
      const saldoKits = r?.info.kitsCampeonato, catalogo = r?.info.catalogoCampeonato || {};
      const temKits = saldoKits && Object.values(saldoKits).some(n => n > 0);
      abrirKits.hidden = !(temKits && Lockstep.numeroPasso < 2400 && !r.info.kitUsado);
      if (abrirKits.hidden) { listaKits.hidden = true; abrirKits.setAttribute("aria-expanded", "false"); }
      if (saldoKits && saldoKits !== ultimosKits) {
        listaKits.innerHTML = '<h3>Baús do campeonato</h3>' + Object.entries(saldoKits).filter(([id, n]) => n > 0 && catalogo[id])
          .map(([id, n]) => `<button type="button" data-kit="${esc(id)}"><b>${esc(catalogo[id].nome)} ×${n}</b><small>${esc(catalogo[id].texto)}</small></button>`).join("");
        ultimosKits = saldoKits;
      }
      const mensagens = r?.info.chat;
      if (!mensagens || mensagens === ultimo) return;
      const visto = ultimo?.at(-1)?.id || 0;
      if (caixa.hidden) {
        naoLidas += mensagens.filter(m => m.id > visto && m.numero !== r.info.voce).length;
        abrir.textContent = naoLidas ? "Chat (" + naoLidas + ")" : "Chat da partida";
      }
      lista.replaceChildren(...mensagens.map(m => {
        const item = document.createElement("li"), nome = document.createElement("strong");
        nome.textContent = m.numero === r.info.voce ? "Você" : m.nome;
        item.append(nome, document.createTextNode(" " + m.texto));
        return item;
      }));
      lista.scrollTop = lista.scrollHeight;
      ultimo = mensagens;
    };
  }

  function selo() {
    if (typeof document === "undefined" || typeof innerWidth !== "number" || !Lockstep.ativo) return;
    const s = Rede.salaDaURL(); if (!s) return;
    const el = document.createElement("div"); el.id = "mp-selo"; el.className = "mp-selo"; el.setAttribute("aria-live", "polite");
    document.body.appendChild(el);
    const wifi = document.createElement("div");
    wifi.id = "mp-sincronia"; wifi.setAttribute("role", "status");
    wifi.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 8a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8 16a6 6 0 0 1 8 0"/><circle cx="12" cy="20" r="1" fill="currentColor" stroke="none"/></svg>';
    const descricoes = { estavel: "Partida em sincronia", ajustando: "Ajustando sincronia", pausada: "Sincronia interrompida" };
    document.body.appendChild(wifi);
    el.innerHTML = `🌐 Sala <b>${esc(s.codigo)}</b> · ${EU === 2 ? "vila de lá" : "vila de cá"}`;
    const atualizarSocial = painelDaPartida();
    const atualizar = () => {
      atualizarSocial();
      // fim de partida visto do lado de lá: a vitória de um é a derrota do outro
      if (MUNDO?.result) { try { localStorage.removeItem("aldeia-partida-online"); } catch (e) { /* ok */ } } // V185: acabou, não há para onde voltar
      if (ultimoAviso && estadoSincronia === "estavel" && typeof showToast === "function") {
        const { mensagem, som } = ultimoAviso;
        ultimoAviso = null;
        showToast(mensagem);
        if (som && typeof sound !== "undefined") sound.ui(som);
      }
      const resultado = document.getElementById("battle-result");
      if (resultado && globalThis.salaAtual?.info.ganhouTrofeu && !resultado.querySelector(".mp-trofeu")) {
        const trofeu = document.createElement("p");
        trofeu.className = "mp-trofeu";
        const { casasGanhas, kitsGanhos } = globalThis.salaAtual.info;
        trofeu.textContent = ["🏆 +1 troféu", casasGanhas ? "+" + casasGanhas + " casas" : "", ...(kitsGanhos || [])].filter(Boolean).join(" · ");
        resultado.insertBefore(trofeu, resultado.querySelector("button"));
      }
      if (wifi.dataset.estado !== estadoSincronia) {
        wifi.dataset.estado = estadoSincronia;
        wifi.title = descricoes[estadoSincronia];
        wifi.setAttribute("aria-label", wifi.title);
      }
    };
    setInterval(atualizar, 200); atualizar();
  }
  if (typeof document !== "undefined" && typeof innerWidth === "number") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", selo); else setTimeout(selo, 0);
    const css = document.createElement("style");
    css.textContent = `
#menu-inicial.mi-multijogador{
  background:radial-gradient(ellipse at 78% 0%,#2f2f2f 0%,transparent 50%),radial-gradient(ellipse at 2% 80%,#2f2f2f 0%,transparent 55%),linear-gradient(145deg,#141414,#0e0e0e 66%);
}
#menu-inicial.mi-multijogador .mi-cena,#menu-inicial.mi-multijogador .mi-logo{display:none}
#menu-inicial.mi-multijogador::before{
  content:"";position:absolute;inset:0;pointer-events:none;opacity:.33;
  background:radial-gradient(circle at 1px 1px,#c7c7c730 1px,transparent 1.5px) 0 0/20px 20px,repeating-linear-gradient(126deg,transparent 0 10px,#bfbfbf08 10px 11px);
  mask-image:linear-gradient(135deg,#000,transparent 85%);
}
#menu-inicial.mi-multijogador .mi-conteudo{gap:16px;padding-top:clamp(14px,4vh,38px)}
#menu-inicial.mi-multijogador .mi-rodape{color:#c1c1c1}
.mp-painel{
  --mp-text:#f2f2f2;--mp-muted:#bdbdbd;--mp-line:#606060;
  width:min(960px,100%);gap:16px;color:var(--mp-text);min-width:0;
  animation:mp-entrada .32s ease-out both;
}
.mp-painel[data-mp-tela="saguao"]{animation:mp-chegada .42s ease-out both}
.mp-painel[data-mp-tela="nome"],.mp-painel[data-mp-tela="conectando"]{max-width:460px}
.mp-topo,.mp-cartao{
  min-width:0;border:1px solid var(--mp-line);border-radius:12px;
  background:radial-gradient(ellipse at 100% 0%,#3b3b3b75,transparent 63%),linear-gradient(145deg,#242424cf,#181818);
  box-shadow:0 15px 35px #09090965,inset 0 1px #d1d1d118;
}
.mp-topo{display:flex;align-items:center;gap:14px;padding:16px 18px}
.mp-topo h1{margin:0;font:700 clamp(23px,4.2vw,34px)/1.08 var(--font-display,serif);color:var(--mp-text)}
.mp-topo p{margin:5px 0 0;font-size:14px;color:var(--mp-muted);overflow-wrap:anywhere}
.mp-emblema{display:grid;place-items:center;flex:none;width:45px;height:45px;border-radius:12px;border:1px solid #b6b6b652;background:linear-gradient(135deg,#5d5d5d,#343434);color:#f4f4f4;font:25px system-ui}
.mp-cartao{padding:16px;background:linear-gradient(155deg,#292929,#1d1d1d 68%);box-shadow:0 8px 20px #0004,inset 0 1px #ffffff12}
.mp-principal,#mp-historico{display:grid;min-width:0;gap:12px}
.mp-sala-acoes{display:flex;gap:8px;flex-wrap:wrap}
.mp-sala-acoes .mp-entrar{flex:1 1 180px}
.mp-periodo{min-width:0;padding:12px;border:1px solid #494949;border-radius:8px;background:#171717}
.mp-periodo h3{margin:0 0 4px;font:700 14px/1.2 system-ui,sans-serif}
.mp-periodo small{color:var(--mp-muted);overflow-wrap:anywhere}
.mp-periodo .mp-lista{margin-top:8px}
.mp-colunas{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:12px;align-items:start}
.mp-campo{display:block;margin:0 0 8px;color:var(--mp-muted);font-size:14px}
.mp-input{box-sizing:border-box;width:100%;min-width:0;min-height:44px;padding:8px 10px;border:1px solid #6b6b6b;border-radius:9px;background:#181818;color:var(--mp-text);font:600 16px/1 system-ui,sans-serif}
.mp-input::placeholder{color:#a9a9a9}
.mp-acoes,.mp-entrar,.mp-rodape{display:flex;gap:8px;align-items:stretch}
.mp-acoes>*{flex:1}.mp-entrada .mp-acoes{margin-top:12px}.mp-rodape{justify-content:flex-end}
.mp-entrar .mp-input{text-align:center;text-transform:uppercase;letter-spacing:.14em}
#menu-inicial .mp-painel .mi-b,.mp-mini,.mp-carga .mi-b{
  min-width:0;border:1px solid #92929267;border-radius:9px;padding:8px 12px;
  background:linear-gradient(135deg,#3f3f3f,#313131);color:#f3f3f3;box-shadow:inset 0 1px #d5d5d520;
  font:700 13px/1.2 system-ui,sans-serif;letter-spacing:0;text-shadow:none;cursor:pointer;
  transition:filter .16s ease,transform .16s ease;
}
.mp-painel .mi-b,.mp-carga .mi-b{min-height:44px}
#menu-inicial .mp-painel .mi-b:hover,.mp-mini:not(:disabled):hover,.mp-carga .mi-b:hover{filter:brightness(1.18);transform:translateY(-1px)}
.mp-painel .mi-b:focus-visible,.mp-mini:focus-visible,.mp-input:focus-visible{outline:2px solid #bebebe;outline-offset:2px}
#menu-inicial .mp-painel [data-mi="mp-entrar-saguao"],#menu-inicial .mp-painel [data-mi="mp-pronto"],#menu-inicial .mp-painel [data-mi="mp-entrar"],.mp-mini.ok{background:linear-gradient(120deg,#c2c2c2,#a7a7a7);color:#1b1b1b}
.mp-mini:disabled{background:#393939;color:#c7c7c7;border-color:#7e7e7e3d;cursor:default}
.mp-titulo{margin:0 0 8px;color:var(--mp-text);font:700 16px/1.25 system-ui,sans-serif}
.mp-icone{display:inline-grid;place-items:center;min-width:1.35em;margin-right:.35em;color:#dedede;font-family:system-ui,sans-serif}
.mp-titulo .mp-icone{height:1.55em;padding:0 .14em;border:1px solid #5a5a5a;border-radius:5px;background:#303030}
.mp-titulo i{display:inline-block;width:8px;height:8px;margin-right:7px;border-radius:50%;background:#77edab;box-shadow:0 0 9px #77edab80}
.mp-lista{list-style:none;margin:0;padding:0;display:grid;gap:6px}
.mp-lista li{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px;border:1px solid var(--mp-line);border-radius:9px;background:#1a1a1a9c;color:var(--mp-text);font-size:14px;overflow-wrap:anywhere}
.mp-lista li span{display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end}
.mp-jogador{flex:1;min-width:0;overflow-wrap:anywhere}.mp-jogador small{display:block;color:var(--mp-muted);font-size:12px}
.mp-identidade{display:flex;align-items:center;gap:6px}.mp-bandeira{flex:none;display:inline-flex}
.mp-ranking-eu,.mp-ranking-regra{margin:0 0 9px;color:var(--mp-muted);font-size:13px;line-height:1.4}
.mp-ranking-eu b{color:var(--mp-text)}
.mp-presenca i{display:inline-block;width:7px;height:7px;border-radius:100%;margin-right:5px;vertical-align:1px}
.mp-presenca.ligado i{background:#79ecaa;box-shadow:0 0 6px #43d96c}
.mp-presenca.desligado i{background:#ff8791;box-shadow:0 0 6px #f8575b}
.mp-acessos{list-style:none;padding:0;margin:3px 0}.mp-lista .mp-acessos li{padding:1px 0;border:0;background:none;font-size:11px}
.mp-tempos{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin:5px 0;padding:0;color:var(--mp-text,#f2f2f2);font-size:12px}
.mp-tempos div{min-width:0;padding:5px 7px;border:1px solid var(--mp-line,#a8a8a832);border-radius:7px;background:#2b2b2b;overflow-wrap:anywhere}
.mp-tempos dt{color:var(--mp-muted,#bdbdbd)}.mp-tempos dd{margin:0;font-weight:700;font-variant-numeric:tabular-nums}
.mp-convites .mp-convite{background:#333333;border-color:#b9b9b975;animation:mp-entrada .22s ease-out}
.mp-vazio{color:var(--mp-muted)!important;line-height:1.4}
.mp-sala-codigo{text-align:center}
.mp-codigo{margin:4px 0 0;color:#d6d6d6;font:700 clamp(30px,8vw,52px)/1.15 var(--font-display,monospace);letter-spacing:.18em}
.mp-pronto{color:var(--mp-muted);font-size:12px}.mp-pronto.ok{color:#9feac0}
.mp-painel .mi-aviso{margin:0;padding:10px;border:1px solid #f8a9be63;background:#50233c;color:#ffe5ee;border-radius:8px}
.mp-conectando{display:flex;justify-content:center;gap:8px;padding:12px}
.mp-conectando i{width:8px;height:8px;border-radius:50%;background:#c4c4c4;animation:mp-pulso .65s ease-in-out 1}
.mp-conectando i:nth-child(2){animation-delay:.13s}.mp-conectando i:nth-child(3){animation-delay:.26s}
.mp-carga{position:fixed;inset:0;z-index:400;display:grid;place-items:center;background:radial-gradient(ellipse at 68% 10%,#2b2b2bf5,#181818fb 58%,#0d0d0d);touch-action:none}
.mp-carga[hidden]{display:none}
.mp-carga-caixa{box-sizing:border-box;width:min(420px,calc(100% - 28px));padding:22px;border:1px solid #a8a8a857;border-radius:16px;background:linear-gradient(135deg,#313131,#1c1c1c);box-shadow:0 17px 55px #0008;text-align:center;color:#f2f2f2;animation:mp-entrada .3s ease-out}
.mp-carga-titulo{margin:0 0 14px;font:700 22px/1.15 var(--font-display,serif);color:#e5e5e5}
.mp-carga-barra{height:10px;border-radius:8px;background:#141414;overflow:hidden}.mp-carga-barra i{display:block;height:100%;width:0;background:linear-gradient(90deg,#aaaaaa,#ababab,#d0d0d0);transition:width .18s}
.mp-carga-nota{margin:10px 0 0;font-size:13px;color:#c7c7c7}
.mp-carga-status{list-style:none;margin:14px 0 0;padding:0;display:grid;gap:6px;text-align:left}.mp-carga-status li{display:flex;align-items:center;gap:8px;padding:7px 9px;border:1px solid #9a9a9a39;border-radius:7px;background:#191919;color:#f2f2f2;font-size:13px}.mp-carga-status li b{margin-left:auto;text-align:right}
.mp-carga-status li i{width:8px;height:8px;border-radius:50%;flex:none}.mp-carga-status li.on i{background:#79ecaa}.mp-carga-status li.off i{background:#ff8791}.mp-carga-status li.on b{color:#a8ecc9}.mp-carga-status li.off b{color:#ffacb4}
.mp-volta .mi-b{margin-top:14px;width:100%}.mp-volta .mp-mini{margin-top:10px}
.mp-selo{position:fixed;top:calc(10px + env(safe-area-inset-top,0px));left:50%;transform:translateX(-50%);z-index:60;padding:5px 12px;border:1px solid #a8a8a855;border-radius:8px;background:#232323e8;color:#f2f2f2;font:600 13px/1.2 system-ui,sans-serif;pointer-events:none;white-space:nowrap}.mp-selo b{color:#d6d6d6;letter-spacing:.1em}
#mp-sincronia{position:fixed;top:calc(9px + env(safe-area-inset-top,0px));right:calc(10px + env(safe-area-inset-right,0px));z-index:61;display:grid;place-items:center;width:29px;height:29px;border:1px solid #8184818a;border-radius:8px;background:#171917ee;color:#ffc66d;pointer-events:none}
#mp-sincronia svg{width:19px;height:19px}
#mp-sincronia[data-estado="estavel"]{color:#7af2a6}
#mp-sincronia[data-estado="pausada"]{color:#ff9090}
.mp-erro{color:#ff9fa8}
@keyframes mp-entrada{from{opacity:0;transform:translateY(7px)}to{opacity:1;transform:translateY(0)}}
@keyframes mp-chegada{from{opacity:.45;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}
@keyframes mp-pulso{50%{opacity:.45;transform:translateY(-5px)}}
@media(max-width:600px){.mp-colunas{grid-template-columns:minmax(0,1fr)}.mp-topo{padding:12px}.mp-cartao{padding:11px}.mp-rodape .mi-b{width:100%}}
@media(prefers-reduced-motion:reduce){.mp-painel,.mp-convite,.mp-carga-caixa,.mp-conectando i{animation:none!important}.mp-painel *, .mp-carga *{transition:none!important}}`;
    document.head.appendChild(css);
    setInterval(() => {
      for (const item of painel?.querySelectorAll("[data-mp-saida]") || []) {
        const texto = tempoOffline(Number(item.dataset.mpSaida));
        if (item.textContent !== texto) item.textContent = texto;
      }
    }, 15000);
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
    try { const r = await fetch("sala-ativa?codigo=" + encodeURIComponent(g.codigo) + "&chave=" + encodeURIComponent(g.chave), { cache: "no-store" }); if (!r.ok) return; ativa = (await r.json()).ativa; } catch (e) { return; } // sem servidor: não decide nada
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

  return { acao, caixasTempo, ref, desref, METODOS, preparar, minhaVila, avisarEntidade, resultadoLocal, get recuperando() { return estadoSincronia !== "estavel"; }, get mundo() { return MUNDO; }, get eu() { return EU; }, dessinc: false };
})();

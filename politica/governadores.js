"use strict";
// =========================================================
// V27 — Motor político de Caldrogo · 6 · PROVÍNCIAS COMO VILAS DE VERDADE
// Uma província não é um posto de lenha. É uma VILA longe da Fortaleza,
// com um governador (segunda IA) que a constrói e a governa:
//   • núcleo da vila perto da riqueza que justificou a conquista;
//   • colonos: os primeiros aldeões saem da capital; depois a província
//     paga a comida de cada novo colono (a capital treina, ele caminha);
//   • obras, nesta ordem, pagas SÓ pelo banco da província: posto de coleta
//     (Madeireira/Pedreira; a Pedreira recebe pedra e ouro), madeireira de
//     apoio, casas (3 ou mais, conforme a gente), moinho, 4 fazendas,
//     quartel, atalaia;
//   • metas da vila completa: 30–40 aldeões, 3+ casas, moinho com 4
//     fazendas, quartel e mais de 15 soldados;
//   • banco: só o que os aldeões DA PROVÍNCIA entregam. Nada é inventado.
// Recursos viajam em CARAVANAS de verdade (um aldeão carregando a carga pelo
// mapa, com escolta quando há tropa livre): tributo, subsídio e troca entre
// províncias. Se o carregador morre, a carga se perde — o rei pode atacar
// as estradas de Caldrogo.
// =========================================================
const GOVERNORS = {
  tick: 1, think: 5, tributeEvery: 60, tributeShare: .45, load: 150, caravanTimeout: 300,
  reserve: { madeira: 150, pedra: 100, ouro: 80, comida: 120 },
  firstColonists: 5, workersMin: 30, workersMax: 40, armyGoal: 16, farms: 4, housesMin: 3,
  helpGap: 60, interceptGap: 150, colonistGap: 8
};
const GOVERNOR_NAMES = ["Sir Edrico Varn", "Dama Ilse Corva", "Capitão Brann de Ferro", "Mestre Odran", "Senhora Maela Fen", "Barão Tibério Lasc", "Castelã Rhea Mordo", "Sir Gaspar Holt"];
const CAMP_FOR = { madeira: "madeireira", pedra: "pedreira", ouro: "mina" };

// ---------- Correio (mensagens entre as IAs) ----------
class ProvincePost {
  constructor(office) { this.office = office; this.log = []; this.lastIntercept = -999; }
  send(from, to, type, payload = {}) {
    const w = this.office.world, msg = { time: w.time, from, to, type, ...payload };
    this.log.push(msg);
    if (this.log.length > 150) this.log.shift();
    this.office.deliver(msg);
    this.maybeIntercept(msg);
    return msg;
  }
  maybeIntercept(msg) {
    const w = this.office.world, t = w.time;
    if (!["PEDIDO_REFORCO", "TRIBUTO", "TROCA", "PEDIDO_COLONOS", "SUBSIDIO", "CARAVANA", "RELATORIO_ECONOMICO", "ALERTA", "PEDIDO_TROPAS", "RESPOSTA_ORCAMENTO"].includes(msg.type) || t - this.lastIntercept < GOVERNORS.interceptGap) return;
    const where = msg.at || null;
    const watched = where && (w.units.some(u => u.team === "jogador" && !u.dead && distanceSq(u.x, u.y, where[0], where[1]) < 16 * 16) || w.workers.some(a => distanceSq(a.x, a.y, where[0], where[1]) < 14 * 14));
    if (!watched && Math.random() > .1) return;
    this.lastIntercept = t;
    msg.intercepted = true;
    rivalEmit(w, "MENSAGEM_INTERCEPTADA", { mensagem: this.text(msg), tipo: msg.type, provincia: msg.provincia, governador: msg.governador, x: where?.[0], y: where?.[1] });
  }
  text(m) {
    const g = m.governador || "o governador", p = m.provincia || "a província";
    const list = r => Object.entries(r || {}).filter(([, v]) => v > 0).map(([k, v]) => Math.round(v) + " de " + RESOURCE[k].name.toLowerCase()).join(", ") || "um carregamento";
    switch (m.type) {
      case "TRIBUTO": return "De " + g + ", de " + p + ", ao Lorde Caldrogo: uma carroça segue para a Fortaleza com " + list(m.recursos) + ". A estrada é longa; mande olhos.";
      case "SUBSIDIO": return "Do Lorde Caldrogo a " + g + ": envio " + list(m.recursos) + " por carroça. Quero casas, moinho e quartel em " + p + " antes que o rei perceba.";
      case "PEDIDO_REFORCO": return "De " + g + " ao Lorde Caldrogo: os homens do rei rondam " + p + ". Preciso de reforços, ou perderemos a vila.";
      case "PEDIDO_COLONOS": return "De " + g + " ao Lorde Caldrogo: pago a comida de mais colonos para " + p + ". As casas estão prontas; faltam braços.";
      case "TROCA": return "De " + g + " para " + (m.para || "outro governador") + ": uma carroça leva " + list(m.recursos) + ". Devolva o favor quando " + p + " precisar.";
      case "CARAVANA": return "Aviso de " + g + ": carroça com " + list(m.recursos) + " sai de " + p + ". Escolta pequena. Rezem.";
      case "RELATORIO_ECONOMICO": {
        const pl = m.plano || {}, names = { madeira: "na madeira", pedra: "na pedra", ouro: "no ouro", comida: "na comida" };
        const alvo = Object.entries(pl.alvos || {}).filter(([, v]) => v > 0).map(([k, v]) => v + " " + names[k]).join(", ") || "o mesmo de sempre";
        const falta = Object.entries(pl.falta || {}).filter(([, v]) => v > 40).map(([k, v]) => Math.round(v) + " de " + RESOURCE[k].name.toLowerCase()).join(", ");
        return "Relatório de " + g + " ao Lorde Caldrogo: " + p + " tem " + (pl.aldeoes ?? "?") + " aldeões e precisa de " + (pl.precisa ?? "?") + ". Quero " + alvo + "." + (falta ? " Faltam " + falta + " para as próximas obras." : " O celeiro está em ordem.");
      }
      case "ALERTA": return "Do Marechal ao Tesoureiro: os homens do rei atacam " + (m.lugar || "uma das nossas terras") + ". Mandei " + (m.enviados || "os") + " esquadrões. Prepare a reposição das perdas.";
      case "PEDIDO_TROPAS": return "Do Marechal ao Tesoureiro: para o " + (m.plano || "próximo ataque") + " preciso de mais " + (m.tropas ?? "?") + " soldados; tenho " + (m.tenho ?? "?") + " reunidos. Pague o quartel e mande as vilas exportarem.";
      case "RESPOSTA_ORCAMENTO": return "Do Tesoureiro ao Marechal: aprovo " + (m.aprovado ?? 0) + " de " + (m.pedido ?? "?") + " esquadrões para o " + (m.plano || "plano") + ". O resto, quando as carroças das vilas chegarem.";
      default: return "Mensagem selada de " + g + ".";
    }
  }
}

// ---------- O governador: a segunda IA de cada vila ----------
class ProvincialGovernor {
  constructor(office, territory, name) {
    this.office = office; this.t = territory; this.name = name;
    this.bank = { madeira: 0, pedra: 0, ouro: 0, comida: 0 };
    this.earned = { madeira: 0, pedra: 0, ouro: 0, comida: 0 };
    this.clock = 1; this.tributeAt = office.world.time; this.helpAt = -999; this.colonistAt = -999; this.job = null;
    this.stats = { tribute: 0, spent: 0, squads: 0, requests: 0, helped: 0, built: {}, colonists: 0, lostCaravans: 0 };
    this.appointed = office.world.time;
    this.core = this.findCore();
  }
  get world() { return this.office.world; }
  get base() { return this.office.base; }
  get eco() { return this.office.engine.commander.strategy; }
  get province() { return this.t.province; }
  get army() { const g = this.t.garrison; return g && !g.dead ? g : null; }
  credit(type, amount) { if (amount > 0) { this.bank[type] += amount; this.earned[type] += amount; } }
  canAfford(cost) { return Object.entries(cost).every(([k, v]) => this.bank[k] >= v); }
  bankTotal() { return TYPES.reduce((s, k) => s + this.bank[k], 0); }
  surplus() { const out = {}; for (const k of TYPES) out[k] = Math.max(0, this.bank[k] - GOVERNORS.reserve[k]); return out; }
  surplusTotal() { const s = this.surplus(); return TYPES.reduce((n, k) => n + s[k], 0); }

  // Núcleo da vila: chão aberto perto da riqueza, do lado da Fortaleza (mais seguro).
  findCore() {
    const b = this.base, t = this.t, A = this.office.engine.commander.armies;
    const [hx, hy] = [b.hall.x + 2, b.hall.y + 2], d = Math.hypot(hx - t.x, hy - t.y) || 1;
    for (const r of [6, 8, 5, 10, 4, 12]) {
      const p = A.passable(t.x + (hx - t.x) / d * r, t.y + (hy - t.y) / d * r);
      if (p && this.eco.siteNear(p[0], p[1], 3, 0, 4)) return p;
    }
    return A.passable(t.x, t.y) || [t.x, t.y];
  }

  // Compra com o banco da província: o valor entra no estoque só durante a compra
  // e o que não foi usado volta. A Fortaleza nunca paga pela vila.
  spend(cost, fn) {
    if (!this.canAfford(cost)) return false;
    const b = this.base, before = { ...b.stock };
    for (const [k, v] of Object.entries(cost)) b.stock[k] += v;
    let ok = false;
    try { ok = Boolean(fn()); } finally {
      for (const [k, v] of Object.entries(cost)) {
        const charge = Math.min(v, Math.max(0, before[k] + v - b.stock[k]));
        this.bank[k] -= charge; this.stats.spent += charge;
        b.stock[k] -= v - charge;
      }
    }
    return ok;
  }

  workers() { return this.base.workers.filter(a => a.province === this.t && !a.dead); }
  buildings(kind) { return this.base.buildings.filter(s => s.province === this.t && !s.dead && (!kind || s.kind === kind)); }
  squads() { return this.world.squads.filter(s => s.province === this.t && s.members.some(u => !u.dead)); }
  soldiers() { return this.squads().reduce((n, s) => n + s.members.filter(u => !u.dead).length, 0); }
  intruders() { const [cx, cy] = this.core, t = this.t; return this.world.units.filter(u => u.team === "jogador" && !u.dead && (Math.hypot(u.x - cx, u.y - cy) < 14 || Math.hypot(u.x - t.x, u.y - t.y) < EXPANSION.radius + 4)); }
  armyGoal() { return GOVERNORS.armyGoal + (this.extraSoldiers || 0); } // + cota pedida pelo Tesoureiro
  workerGoal() { return this.office.engine.focus ? GOVERNORS.workersMax : GOVERNORS.workersMin; }
  housesNeeded() { return Math.max(GOVERNORS.housesMin, Math.ceil((this.workers().length + this.soldiers() + 5) / HOUSE.pop) - 2); }

  // A vila está completa? (critérios do reino de Caldrogo)
  milestones() {
    const done = k => this.buildings(k).filter(s => s.done).length;
    return {
      posto: done(CAMP_FOR[this.t.type] || "madeireira") > 0 || this.t.type === "comida",
      casas: done("casa") >= GOVERNORS.housesMin,
      moinho: done("moinho") > 0,
      fazendas: done("fazenda") >= GOVERNORS.farms,
      quartel: done("quartel") > 0,
      exercito: this.soldiers() >= Math.min(GOVERNORS.armyGoal, this.armyGoal()), // V44: meta da vocação
      aldeoes: this.workers().length >= GOVERNORS.workersMin
    };
  }
  complete() { return Object.values(this.milestones()).every(Boolean); }

  update(dt) {
    this.clock -= dt;
    this.manageWorkers();
    if (this.clock <= 0 && !this.job) { this.clock = GOVERNORS.think; this.job = this.think(); }
    if (this.job && this.job.next().done) this.job = null;
  }

  // ---------- Trabalho dos aldeões da vila ----------
  manageWorkers() {
    const b = this.base, list = this.workers(), [cx, cy] = this.core;
    const unfinished = this.buildings().filter(s => !s.done);
    for (const a of list) {
      if (a.caravan || a.trip || a.state === "construindo" || a.task === "construir") continue;
      if (a.state !== "ocioso" && a.state !== "armazem_cheio") continue;
      if (a.cargo) { b.sendToHall(a, "entregar"); continue; }
      // Colono que ainda não chegou à vila: caminha até o núcleo.
      if (Math.hypot(a.x - cx, a.y - cy) > 16) { this.office.travel(a, cx, cy); continue; }
      const site = unfinished.find(s => b.buildersOf(s) < 2);
      if (site && b.sendToBuild(a, site)) continue;
      const farm = this.buildings("fazenda").find(f => f.done && !f.exhausted && (!f.farmer || f.farmer.dead || !b.workers.includes(f.farmer)));
      if (farm && b.assignFarm(a, farm)) continue;
      // Só coleta o que pode entregar perto da vila (posto, moinho); nada de levar carga até a Fortaleza.
      const type = [this.wantedType(), this.t.type, "madeira", "comida", "pedra", "ouro"].find(k => this.canDeliver(k));
      if (!type) continue;
      const node = this.sourceOf(type);
      if (node) b.gather(a, node);
    }
    for (const f of this.buildings("fazenda")) if (f.done && f.exhausted && this.canAfford(FARM.reseed)) this.spend(FARM.reseed, () => { b.reseedFarm(f); return true; });
  }

  // A jazida que fundou a vila acabou: a vila continua, explorando o que houver em volta.
  refreshNodes() {
    const b = this.base, [cx, cy] = this.core, t = this.t;
    const near = type => [...b.nodes.values()].filter(n => n.type === type && n.amount > 0 && Math.hypot(n.x - cx, n.y - cy) < 22);
    let nodes = near(t.type);
    if (!nodes.length) for (const type of ["madeira", "pedra", "ouro"]) { nodes = near(type); if (nodes.length) { t.type = type; break; } }
    t.nodes = nodes;
    return nodes.length > 0;
  }

  // Fonte do recurso que tem um ponto de entrega DA VILA por perto (ou null).
  sourceOf(type) {
    const b = this.office.base, [cx, cy] = this.core;
    const drops = this.buildings().filter(s => s.done && BUILDINGS[s.kind].dropsite?.includes(type));
    if (!drops.length) return null;
    if (type === this.t.type) { const n = this.t.nodes.find(n => n.amount > 0 && b.nodes.get(indexOfTile(n.x, n.y)) === n); if (n && drops.some(s => Math.hypot(s.x + 1 - n.x, s.y + 1 - n.y) < 14)) return n; }
    for (const s of drops) { const n = b.nearestResource(type, s.x + 1, s.y + 1, 13); if (n && Math.hypot(n.x - cx, n.y - cy) < 28) return n; }
    return null;
  }
  canDeliver(type) { return Boolean(this.sourceOf(type)); }

  // O recurso que a próxima obra pede (e o da riqueza da província nos demais casos).
  wantedType() {
    const next = this.nextBuild();
    if (next) for (const [k, v] of Object.entries(this.base.buildingCost(next))) if (this.bank[k] < v && this.office.base.nearestResource(k, this.core[0], this.core[1], 16)) return k;
    if (this.bank.comida < 200 && !this.buildings("fazenda").some(f => f.done)) {
      if (this.office.base.nearestResource("comida", this.core[0], this.core[1], 16)) return "comida";
    }
    return this.t.type;
  }

  nextBuild() {
    const done = (k, n = 1) => this.buildings(k).length >= n;
    const camp = CAMP_FOR[this.t.type];
    const lvl = this.base.hall.level >= CAMP_BONUS.minLevel;
    if (camp && lvl && !done(camp)) return camp;
    if (this.t.type !== "madeira" && lvl && !done("madeireira") && this.office.base.nearestResource("madeira", this.core[0], this.core[1], 14)) return "madeireira";
    if (!done("casa")) return "casa";
    if (!done("moinho")) return "moinho";
    // 4 fazendas na fundação; mais campos quando a comida trava o crescimento da vila.
    const hungry = this.bank.comida < 120 && this.workers().length > 14 ? Math.min(4, Math.floor((this.workers().length - 10) / 5)) : 0;
    if (this.buildings("moinho").some(s => s.done) && !done("fazenda", GOVERNORS.farms + hungry)) return "fazenda";
    if (!done("casa", this.housesNeeded())) return "casa";
    if (!done("quartel")) return "quartel";
    if (!done("torre")) return "torre";
    return null;
  }

  place(kind) {
    const b = this.base, eco = this.eco, [cx, cy] = this.core, size = BUILDINGS[kind].size;
    const builders = this.workers().filter(a => !a.caravan && !a.cargo && a.task !== "construir").sort((p, q) => (typeof jzBusyRank==="function"?jzBusyRank(p)-jzBusyRank(q):0) || Math.hypot(p.x - cx, p.y - cy) - Math.hypot(q.x - cx, q.y - cy)).slice(0, 2);
    if (!builders.length) return null;
    let spot = null;
    if (kind === CAMP_FOR[this.t.type]) spot = eco.siteNear(this.t.x, this.t.y, size, 1, STRATEGY.campRadius + 4) || eco.siteNear(cx, cy, size, 1, 8);
    else if (kind === "madeireira") { const n = b.nearestResource("madeira", cx, cy, 14); spot = n && eco.siteNear(n.x, n.y, size, 1, 5); }
    else if (kind === "fazenda") { const mill = this.buildings("moinho").find(s => s.done); spot = mill && eco.siteNear(mill.x + 1, mill.y + 1, 3, 2, 8); }
    else if (kind === "torre") { const [hx, hy] = [this.world.hall.x + 2, this.world.hall.y + 2], d = Math.hypot(hx - cx, hy - cy) || 1; spot = eco.siteNear(cx + (hx - cx) / d * 5, cy + (hy - cy) / d * 5, size, 1, 6); }
    else spot = eco.siteNear(cx, cy, size, 2, 10);
    if (!spot || b.buildRequirement(kind)) return null;
    const site = b.placeBuilding(kind, spot[0], spot[1], builders, true);
    if (typeof site !== "object") return null;
    site.province = this.t;
    if (kind === "quartel") site.rally = [...this.core];
    this.stats.built[kind] = (this.stats.built[kind] || 0) + 1;
    return site;
  }

  // ---------- A cabeça do governador ----------
  *think() {
    const w = this.world, b = this.base, t = this.t, eng = this.office.engine;
    const intruders = this.intruders();
    // Socorro: a conta de Lanchester diz que a guarda da vila não aguenta.
    if (intruders.length && lanchesterRatio(this.squads().flatMap(s => s.members.filter(u => !u.dead)), intruders) < 1.1 && w.time - this.helpAt > GOVERNORS.helpGap) {
      this.helpAt = w.time; this.stats.requests++;
      this.office.post.send(this.name, "capital", "PEDIDO_REFORCO", { governador: this.name, provincia: this.province.name, at: [...this.core], inimigos: intruders.length });
    }
    yield;
    // Uma obra por vez (no máximo duas em andamento na vila).
    const next = this.nextBuild();
    if (next && this.buildings().filter(s => !s.done).length < 2 && this.canAfford(this.base.buildingCost(next))) this.spend(this.base.buildingCost(next), () => this.place(next));
    yield;
    // Colonos: a vila paga a comida; a capital treina; o colono caminha.
    const pop = b.popCap - b.population;
    const workers = this.workers().length + this.office.pendingColonists(this);
    // Vila jovem com o Foco: a capital paga o colono se a vila ainda não pode (comida real da Fortaleza).
    const capitalPays = eng.focus && b.stock.comida >= 150 && !eng.war?.armyFirst();
    if (workers < this.workerGoal() && pop >= 1 && this.buildings("casa").some(s => s.done) && w.time - this.colonistAt > GOVERNORS.colonistGap && (this.canAfford({ comida: this.base.trainingCost().comida }) || capitalPays)) {
      this.colonistAt = w.time;
      this.office.post.send(this.name, "capital", "PEDIDO_COLONOS", { governador: this.name, provincia: this.province.name, at: [...this.core], recursos: { comida: this.base.trainingCost().comida } });
    }
    yield;
    // Sem quartel ainda: pede à capital um esquadrão livre para a guarnição.
    if (!this.buildings("quartel").some(s => s.done) && this.soldiers() < GOVERNORS.armyGoal && w.time - (this.garrisonAskAt || -999) > 150) {
      this.garrisonAskAt = w.time;
      this.office.post.send(this.name, "capital", "PEDIDO_GUARNICAO", { governador: this.name, provincia: this.province.name, at: [...this.core] });
    }
    // Exército da vila: quartel próprio até passar de 15 soldados.
    const quartel = this.buildings("quartel").find(s => s.done && !s.queue.length);
    if (quartel && this.soldiers() < this.armyGoal() && pop >= 5) {
      // A tropa que o banco da vila consegue pagar: ouro vira arqueiro, madeira vira dardeiro.
      const order = this.bank.ouro >= 180 ? ["arqueiros", "espadachins", eng.commander.plan, "lanceiros", "dardeiros"] : this.bank.madeira >= 250 ? ["dardeiros", "lanceiros", eng.commander.plan, "arqueiros", "espadachins"] : [eng.commander.plan, "lanceiros", "espadachins", "arqueiros", "dardeiros"];
      const key = order.find(k => SQUADS[k] && !b.squadRequirement(k) && BUILDINGS.quartel.trains.includes(k) && this.canAfford(SQUADS[k].cost));
      if (key && b.trainSquad(quartel, key, { account: this.bank }) === null) {
        this.stats.spent += Object.values(SQUADS[key].cost).reduce((sum, amount) => sum + amount, 0);
      }
    }
    yield;
    // Pedido de recursos à capital (via caravana) quando a obra empaca.
    if (next && !this.canAfford(this.base.buildingCost(next)) && w.time - (this.askAt || -999) > 120) {
      this.askAt = w.time;
      const lack = {};
      for (const [k, v] of Object.entries(this.base.buildingCost(next))) if (this.bank[k] < v) lack[k] = v - this.bank[k];
      this.office.post.send(this.name, "capital", "PEDIDO_RECURSOS", { governador: this.name, provincia: this.province.name, at: [...this.core], recursos: lack, para: next });
    }
    // Tributo: só depois que a vila está de pé (ou se o banco transbordar).
    // Ou troca com a capital: manda a sobra e pede o que falta para a próxima obra.
    const stuck = next && !this.canAfford(this.base.buildingCost(next)) && this.surplusTotal() > 300;
    if (w.time - this.tributeAt >= GOVERNORS.tributeEvery && ((this.complete() || this.bankTotal() > 900) && this.surplusTotal() > 100 || stuck)) this.payTribute();
    // Marco: vila completa.
    if (!this.announced && this.complete()) { this.announced = true; rivalEmit(w, "RIVAL_PROVINCIA_COMPLETA", { provincia: this.province.name, governador: this.name, aldeoes: this.workers().length, soldados: this.soldiers(), x: this.core[0], y: this.core[1] }); }
    const m = this.milestones(), n = Object.values(m).filter(Boolean).length;
    this.province.dev = 1 + Math.floor(n * 4 / 7);
  }

  payTribute() {
    const s = this.surplus(), load = {};
    let total = 0;
    for (const k of TYPES) { const v = Math.min(GOVERNORS.load - total, Math.floor(s[k] * GOVERNORS.tributeShare)); if (v > 0) { load[k] = v; total += v; } }
    this.tributeAt = this.world.time;
    if (total < 40) return;
    const caravan = this.office.caravans.send(this, "capital", load, "TRIBUTO");
    if (caravan) this.stats.tribute += total;
    if (caravan) this.office.post.send(this.name, "capital", "TRIBUTO", { governador: this.name, provincia: this.province.name, at: [...this.core], recursos: load, total });
  }
}

// ---------- Caravanas: recursos viajam pelo mapa, carregados por aldeões ----------
class CaravanService {
  constructor(office) { this.office = office; this.list = []; this.stats = { sent: 0, arrived: 0, lost: 0, carried: 0 }; }
  get base() { return this.office.base; }
  get world() { return this.office.world; }
  where(end) { const b = this.base; return end === "capital" ? [b.hall.x + 2, b.hall.y + HALL_SIZE + .6] : [...end.core]; }

  // from/to: governador ou "capital". A carga sai do banco/tesouro na partida.
  send(from, to, load, kind, onFinish = null) {
    const b = this.base;
    const ledger = from === "capital" ? b.stock : from.bank;
    const entries = Object.entries(load);
    if (!entries.length || entries.some(([k, v]) => !TYPES.includes(k) || !Number.isFinite(v) || v <= 0 || !Number.isFinite(ledger[k]) || ledger[k] < v)) return null;
    const candidates = from === "capital" ? b.workers.filter(a => !a.province && !a.caravan && !a.campaign && !a.prospecting && !a.trip && a.task !== "construir" && !a.dead) : from.workers().filter(a => !a.caravan && a.task !== "construir");
    // De preferência quem está de mãos vazias (quem leva carga a guarda e entrega depois).
    const empty = candidates.filter(a => !a.cargo), pool = empty.length ? empty : candidates;
    if (!pool.length) return null;
    const [sx, sy] = this.where(from);
    const carrier = pool.sort((p, q) => (typeof jzBusyRank==="function"?jzBusyRank(p)-jzBusyRank(q):0) || Math.hypot(p.x - sx, p.y - sy) - Math.hypot(q.x - sx, q.y - sy))[0];
    const [tx, ty] = this.where(to);
    const c = { carrier, from, to, load: { ...load }, kind, start: this.world.time, orderAt: this.world.time, escort: null, onFinish };
    for (const [k, v] of entries) ledger[k] -= v;
    b.clear(carrier);
    carrier.caravan = c;
    this.office.travel(carrier, tx, ty);
    // Escolta: um esquadrão livre da origem acompanha a carroça.
    if (from !== "capital") c.escort = from.squads().find(s => !s.escorting && from.squads().length >= 2) || null;
    if (c.escort) c.escort.escorting = c;
    this.list.push(c);
    this.stats.sent++;
    if (Object.values(c.load).reduce((s, v) => s + v, 0) >= 100) rivalEmit(this.world, "RIVAL_CARAVANA", { provincia: from === "capital" ? to.province?.name : from.province.name, governador: from === "capital" ? to.name : from.name, valor: Object.values(c.load).reduce((s, v) => s + v, 0), x: sx, y: sy, tipo: kind });
    return c;
  }

  update() {
    const b = this.base, w = this.world;
    for (const c of [...this.list]) {
      const a = c.carrier;
      if (a.dead || !b.workers.includes(a)) {
        // Carregador morto: a carga se perde na estrada.
        this.finish(c, false);
        rivalEmit(w, "RIVAL_CARAVANA_PERDIDA", { valor: Object.values(c.load).reduce((s, v) => s + v, 0), provincia: c.from === "capital" ? c.to.province?.name : c.from.province?.name, x: a.x, y: a.y });
        continue;
      }
      if (!c.returning && c.to !== "capital" && !this.office.list.includes(c.to)) {
        this.returnShipment(c);
      }
      const [tx, ty] = this.where(c.returning ? c.from : c.to);
      if (Math.hypot(a.x - tx, a.y - ty) < 3 && this.arrive(c)) continue;
      if (c.escort) {
        const live = c.escort.members.filter(u => !u.dead);
        if (live.length) { const [ex, ey] = w.squadCenter({ members: live }); if (Math.hypot(ex - a.x, ey - a.y) > 4) w.moveSquad(c.escort, a.x, a.y); }
      }
      if (!a.trip && (a.state === "ocioso" || a.motionStatus === "sem_caminho") && w.time - c.orderAt > 6) { c.orderAt = w.time; this.office.travel(a, tx, ty); }
      if (w.time - c.start > GOVERNORS.caravanTimeout) {
        if (!c.returning) this.returnShipment(c);
        else if (Math.hypot(a.x - tx, a.y - ty) >= 3) this.finish(c, false);
      }
    }
  }

  returnShipment(c) {
    c.returning = true;
    c.start = this.world.time;
    this.office.travel(c.carrier, ...this.where(c.from));
  }

  arrive(c) {
    if (!this.list.includes(c)) return false;
    const b = this.base, end = c.returning ? c.from : c.to;
    if (end === "capital" && Object.entries(c.load).some(([k, v]) => b.stock[k] + v > b.level.storage)) return false;
    if (end !== "capital" && !this.office.list.includes(end)) { this.finish(c, false); return true; }
    for (const [k, v] of Object.entries(c.load)) {
      if (end === "capital") b.stock[k] += v;
      else if (c.returning) end.bank[k] += v;
      else end.credit(k, v);
      if (!c.returning) this.stats.carried += v;
    }
    if (!c.returning) this.stats.arrived++;
    this.finish(c, !c.returning, c.returning);
    if (!c.returning && c.from === "capital" && c.to !== "capital" && c.kind === "SUBSIDIO") {
      c.carrier.province = c.to.t;
      c.to.stats.colonists++;
    } else if (!c.returning) this.office.travel(c.carrier, ...this.where(c.from));
    return true;
  }

  finish(c, ok, returned = false) {
    if (!this.list.includes(c)) return;
    this.list = this.list.filter(x => x !== c);
    c.carrier.caravan = null;
    if (c.escort) { c.escort.escorting = null; c.escort.armyGoal = null; }
    if (!ok && !returned) { this.stats.lost++; if (c.from !== "capital") c.from.stats.lostCaravans++; }
    c.onFinish?.(ok);
  }
}

// ---------- O gabinete dos governadores ----------
class GovernorOffice {
  constructor(engine) {
    this.engine = engine; this.world = engine.world; this.base = engine.base;
    this.list = []; this.post = new ProvincePost(this); this.caravans = new CaravanService(this);
    this.clock = 0; this.names = 0;
    this.stats = { appointed: 0, subsidies: 0, reinforcements: 0, trades: 0, workers: 0, credited: 0 };
  }
  of(t) { return this.list.find(g => g.t === t) || null; }
  ofWorker(a) { return a.province ? this.of(a.province) : null; }
  pendingColonists(g) { return (this.base.hall.workerOrders || []).filter(order => order?.governor === g).length; }

  // Viagem longa: a rota é calculada uma vez (A* direto) e percorrida em trechos
  // curtos — o caminho incremental de um trecho curto não recomeça para sempre.
  travel(a, x, y) {
    const b = this.base, A = this.engine.commander.armies;
    const goal = A.passable(x, y) || [x, y];
    const route = b.path(Math.floor(a.x), Math.floor(a.y), [[Math.floor(goal[0]), Math.floor(goal[1])]]);
    a.trip = { goal, route: route ? route.map(p => [p[0] + .5, p[1] + .5]) : null, i: 0, at: this.world.time };
    if (!route) { b.move(a, goal[0], goal[1]); return false; }
    this.leg(a);
    return true;
  }
  leg(a) {
    const tr = a.trip, b = this.base;
    if (!tr?.route) return;
    let i = tr.i;
    while (i < tr.route.length - 1 && Math.hypot(tr.route[i][0] - a.x, tr.route[i][1] - a.y) < 10) i++;
    tr.i = i; tr.legAt = this.world.time;
    b.move(a, tr.route[i][0], tr.route[i][1]);
  }
  updateTravel() {
    for (const a of this.base.workers) {
      const tr = a.trip;
      if (!tr) continue;
      if (Math.hypot(a.x - tr.goal[0], a.y - tr.goal[1]) < 2.5 || this.world.time - tr.at > 400) { a.trip = null; if (a.task === "mover") this.base.clear(a); continue; }
      const wp = tr.route?.[tr.i];
      const near = wp && Math.hypot(a.x - wp[0], a.y - wp[1]) < 2.5;
      if (near || a.state === "ocioso" || (a.motionStatus === "calculando" && this.world.time - tr.legAt > 6)) this.leg(a);
    }
  }

  update(dt) {
    this.clock -= dt;
    if (this.clock > 0) return;
    this.clock = GOVERNORS.tick;
    // Só nomeia quando a capital pode mandar a madeira do primeiro posto e de uma casa.
    for (const t of this.engine.provinces.list()) if (t.state === "held" && !this.of(t) && this.base.stock.madeira >= 190) this.appoint(t);
    for (const g of [...this.list]) if (g.t.state !== "held" && g.t.state !== "reivindicando") this.dismiss(g);
    for (const g of this.list) { g.update(GOVERNORS.tick); this.adopt(g); }
    this.updateTravel();
    this.caravans.update();
    this.trade();
  }

  appoint(t) {
    const name = GOVERNOR_NAMES[this.names++ % GOVERNOR_NAMES.length];
    const g = new ProvincialGovernor(this, t, name);
    t.province.governor = name;
    for (const s of t.garrison && !t.garrison.dead ? t.garrison.squads : []) s.province = t;
    if (t.garrison && !t.garrison.dead) t.garrison.station = [...g.core];
    this.list.push(g); this.stats.appointed++;
    rivalEmit(this.world, "RIVAL_GOVERNADOR_NOMEADO", { governador: name, provincia: t.province.name, lugar: RESOURCE_PLACE[t.type], x: g.core[0], y: g.core[1] });
    // Primeiros colonos: aldeões da capital partem para a vila (a capital treina outros).
    const b = this.base, k = this.engine.focus ? 1.25 : 1;
    const home = b.workers.filter(a => !a.province && !a.caravan && !a.cargo && a.task !== "construir" && !a.dead);
    // A capital não se esvazia: só cede colonos acima de 14 aldeões próprios.
    const movers = (typeof jzSpareFirst==="function"?jzSpareFirst:l=>l)(home).slice(0, Math.max(2, Math.min(GOVERNORS.firstColonists + (this.engine.focus ? 3 : 0), home.length - 12)));
    for (const a of movers) { a.province = t; b.clear(a); this.travel(a, ...g.core); g.stats.colonists++; }
    // Subsídio de fundação: vai de carroça (o carregador fica como colono).
    const load = {};
    const want = { madeira: 250, comida: 100 };
    for (const [type, v] of Object.entries(want)) { const can = Math.min(Math.round(v * k), Math.max(0, b.stock[type] - (type === "madeira" ? 40 : 150))); if (can > 0) load[type] = can; }
    if (Object.keys(load).length && this.caravans.send("capital", g, load, "SUBSIDIO")) { this.stats.subsidies++; this.post.send("Lorde Caldrogo", name, "SUBSIDIO", { governador: name, provincia: t.province.name, at: [b.hall.x + 2, b.hall.y + 2], recursos: load }); }
    return g;
  }

  dismiss(g) {
    this.list = this.list.filter(x => x !== g);
    // Província esgotada: o banco volta em carroça; perdida: o rei saqueia o que estava nela.
    if (g.t.state === "esgotado" && g.bankTotal() > 0) this.caravans.send(g, "capital", { ...g.bank }, "TRIBUTO");
    for (const a of this.base.workers) if (a.province === g.t && !a.caravan) a.province = null;
    for (const s of this.world.squads) if (s.province === g.t) s.province = null;
    for (const s of this.base.buildings) if (s.province === g.t) s.province = null;
  }

  // Esquadrões da vila entram no exército dela.
  adopt(g) {
    const A = this.engine.commander.armies, t = g.t;
    for (const s of g.squads()) {
      if (s.escorting) continue;
      if (g.army && g.army.squads.has(s)) continue;
      if (g.army) { const old = A.armyOf(s); if (old && old !== g.army) old.squads.delete(s); g.army.squads.add(s); }
      else t.garrison = A.form([s], "guarnicao", { station: [...g.core], territory: t });
      g.stats.squads++;
      if (g.soldiers() >= 10 && !g.armyAnnounced) { g.armyAnnounced = true; rivalEmit(this.world, "RIVAL_PROVINCIA_EXERCITO", { provincia: g.province.name, governador: g.name, x: g.core[0], y: g.core[1] }); }
    }
  }

  // Correio: o que cada mensagem faz.
  deliver(msg) {
    const b = this.base, A = this.engine.commander.armies;
    const g = this.list.find(x => x.name === msg.governador);
    if (msg.type === "PEDIDO_COLONOS") {
      if (!g || b.hall.queue >= 2 || b.population >= b.popCap) return;
      const order = { governor: g, account: g.bank, onSpawn: worker => {
        if (!this.list.includes(g)) return;
        worker.province = g.t;
        g.stats.colonists++;
        this.travel(worker, ...g.core);
      } };
      const capitalPays = this.engine.focus && b.stock.comida >= 150 && !this.engine.war?.armyFirst();
      if (b.train(order) || (capitalPays && b.train({ ...order, account: null }))) this.stats.workers++;
    } else if (msg.type === "PEDIDO_GUARNICAO") {
      // A capital cede um esquadrão se ainda fica com pelo menos dois em casa.
      const free = A.freeSquads();
      if (!g || free.length < 3) return;
      const s = free[free.length - 1];
      s.province = g.t; s.armyGoal = null;
      this.stats.reinforcements++;
      this.post.send("Lorde Caldrogo", g.name, "REFORCO", { governador: g.name, provincia: g.province.name, at: [...g.core] });
    } else if (msg.type === "PEDIDO_RECURSOS") {
      if (!g) return;
      // Vila sem ponto de entrega não produz nada: o primeiro posto tem prioridade no tesouro.
      const starting = !g.buildings().some(s => s.done && BUILDINGS[s.kind].dropsite);
      const keep = starting ? 40 : this.engine.focus ? 200 : 350, load = {};
      for (const [k, v] of Object.entries(msg.recursos || {})) { const can = Math.min(v, Math.max(0, b.stock[k] - keep)); if (can > 0) load[k] = can; }
      if (Object.keys(load).length && this.caravans.send("capital", g, load, "SUBSIDIO")) { this.stats.subsidies++; this.post.send("Lorde Caldrogo", g.name, "SUBSIDIO", { governador: g.name, provincia: g.province.name, at: [b.hall.x + 2, b.hall.y + 2], recursos: load }); }
    } else if (msg.type === "PEDIDO_REFORCO") {
      if (!g) return;
      const free = A.freeSquads();
      let sent = null, from = "Lorde Caldrogo";
      if (free.length >= 2) sent = free[free.length - 1];
      else {
        const helper = this.list.filter(o => o !== g && !o.intruders().length && o.squads().length >= 2).sort((p, q) => Math.hypot(p.core[0] - g.core[0], p.core[1] - g.core[1]) - Math.hypot(q.core[0] - g.core[0], q.core[1] - g.core[1]))[0];
        if (helper) { sent = helper.squads().find(s => !s.escorting); from = helper.name; if (sent) { const old = A.armyOf(sent); if (old) old.squads.delete(sent); helper.stats.helped++; } }
      }
      if (!sent) return;
      sent.province = g.t; sent.armyGoal = null;
      this.stats.reinforcements++;
      this.post.send(from, g.name, "REFORCO", { governador: g.name, provincia: g.province.name, at: [...g.core] });
      rivalEmit(this.world, "RIVAL_REFORCO_PROVINCIAL", { provincia: g.province.name, governador: g.name, de: from, x: g.core[0], y: g.core[1] });
    }
  }

  // Trocas: um governador com sobra manda uma carroça para outro que precisa.
  trade() {
    if (this.list.length < 2) return;
    const t = this.world.time;
    if (t - (this.tradeAt || 0) < 40) return;
    this.tradeAt = t;
    for (const g of this.list) {
      const next = g.nextBuild();
      if (!next || g.canAfford(this.base.buildingCost(next))) continue;
      for (const [k, v] of Object.entries(this.base.buildingCost(next))) {
        const lack = v - g.bank[k];
        if (lack <= 0) continue;
        const donor = this.list.find(o => o !== g && o.surplus()[k] >= lack);
        if (!donor) continue;
        if (!this.caravans.send(donor, g, { [k]: lack }, "TROCA")) continue;
        this.stats.trades++;
        this.post.send(donor.name, g.name, "TROCA", { governador: donor.name, provincia: donor.province.name, para: g.name, at: [...donor.core], recursos: { [k]: lack } });
        return;
      }
    }
  }

  summary() {
    return this.list.map(g => ({ governador: g.name, provincia: g.province.name, aldeoes: g.workers().length, soldados: g.soldiers(), casas: g.buildings("casa").filter(s => s.done).length, fazendas: g.buildings("fazenda").filter(s => s.done).length, completa: g.complete(), banco: Object.fromEntries(TYPES.map(k => [k, Math.round(g.bank[k])])), tributo: g.stats.tribute }));
  }
}

// ---------- Ligações com a simulação ----------
(() => {
  // Entrega de aldeão da vila vai para o banco dela (o recurso existe: foi coletado).
  const creditDelivery = Village.prototype.creditDelivery;
  Village.prototype.creditDelivery = function (worker, type, cargo = worker.cargo) {
    const office = this.team === "rival" ? this.world?.ai?.politics?.governors : null;
    const governor = office?.ofWorker(worker);
    if (!governor) return creditDelivery.call(this, worker, type, cargo);
    governor.credit(type, cargo);
    office.stats.credited += cargo;
    return cargo;
  };
  // Tropa nascida no quartel da vila pertence à vila.
  const spawnSquad = Village.prototype.spawnSquad;
  Village.prototype.spawnSquad = function (building, key) {
    const squad = spawnSquad.call(this, building, key);
    if (squad && building?.province) squad.province = building.province;
    return squad;
  };
  const start = Village.prototype.startRival;
  Village.prototype.startRival = function (...args) {
    const rival = start.apply(this, args);
    const P = this.ai.politics;
    P.governors = new GovernorOffice(P);
    const update = P.update.bind(P);
    P.update = dt => { update(dt); P.governors.update(dt); };
    return rival;
  };
})();

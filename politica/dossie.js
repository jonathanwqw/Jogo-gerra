"use strict";
// =========================================================
// V36 — Motor político de Caldrogo · 12 · O DOSSIÊ
// Um caderno de planos que Caldrogo abre, executa e fecha ao longo da partida.
//
// PLANOS DE GUERRA (campanhas) — cada um tem:
//   • um OBJETIVO que enfraquece o rei (ouro, avanços, tropas, crescimento,
//     ou CAPTURAR aldeões);
//   • uma META de soldados de certos tipos;
//   • uma PARTE DO MAPA para dominar (a região de cada recurso que paga a
//     campanha), com guarda própria;
//   • um CAIXA DE CAMPANHA: só o que os aldeões da campanha coletam NAQUELA
//     região entra nele, e só ele paga os soldados da campanha.
//   (Adaptação do jogo: aldeão com "campanha" entrega no caixa, não no
//    tesouro; quartel treina pagando com o caixa; esquadrão nasce marcado;
//    soldados da campanha de captura rendem aldeões em vez de matá-los.)
//
// PLANOS DE POLÍTICA:
//   • POUPANÇA      — dobra o cofre enquanto junta para um investimento;
//   • INVESTIMENTO  — nível do Centro, quartel/cavalariça/fundição a mais;
//   • EMPRÉSTIMO    — pede às vilas (carroça de verdade) o que falta para o
//                     investimento e devolve depois, com 15% de juros;
//   • GRANDE EXÉRCITO — convoca vilas e tesouro para uma massa cada vez maior.
//
// SEM TETO: vilas, exército e população de Caldrogo continuam crescendo enquanto
// o rei viver (só há um freio de desempenho: DOSSIE.unitGuard unidades).
// =========================================================
const DOSSIE = {
  tick: 2, policyEvery: 10, warEvery: 30, firstWar: 600, gapWar: 150,
  workersPerSource: 3, guardWait: 480, guardOrderGap: 20, guardSquads: ["lanceiros", "espadachins", "dardeiros"], campTrip: 12, guardUnits: 4, collectTimeout: 600, recruitTimeout: 240, campaignTime: 320,
  loanInterest: .15, loanAfter: 240, loanLoad: 150,
  popMax: 400, unitGuard: 320, maxMassNoCap: 160, workersMaxVila: 60,
  captureTime: 2.4, capturePerCampaign: 6, captureReach: 1.7, captureSafe: 6
};

// ---------- O caderno de guerra ----------
const DOSSIE_GUERRA = {
  garra_ouro: { nome: "Garra no Ouro", objetivo: "ouro", fontes: ["ouro", "madeira"], tropas: ["arqueiros", "bombarda"], meta: 10,
    texto: "Arqueiros e bombardas pagos com ouro e madeira de uma mina e de uma mata dominadas. Alvo: quem coleta ouro para o rei, os postos dele perto do ouro e, por fim, ocupar a mina dele." },
  corte_progresso: { nome: "Corte do Progresso", objetivo: "avancos", fontes: ["madeira", "ouro"], tropas: ["bombarda", "arqueiros"], meta: 8,
    texto: "Bombardas para derrubar o que faz o rei avançar: o Centro em melhoria, quartéis, cavalariça, fundição, postos e atalaias em obra." },
  moedor: { nome: "Moedor de Tropas", objetivo: "tropas", fontes: ["comida", "madeira"], tropas: ["lanceiros", "dardeiros"], meta: 15,
    texto: "Lanceiros e dardeiros pagos com comida e madeira. Caça os grupos de soldados do rei que estão sozinhos — só briga quando a conta de Lanchester fecha." },
  fome: { nome: "Fome do Rei", objetivo: "crescimento", fontes: ["comida"], tropas: ["batedores"], meta: 9,
    texto: "Batedores pagos só com comida de um pomar dominado. Queimam casas, fazendas e moinho e matam aldeões: o rei para de crescer." },
  correntes: { nome: "Correntes de Caldrogo", objetivo: "captura", fontes: ["comida", "ouro"], tropas: ["cavaleiros", "espadachins"], meta: 10,
    texto: "Cavaleiros e espadachins pagos com comida e ouro. Não matam: cercam aldeões sem escolta e os levam para trabalhar na Fortaleza." }
};
const DOSSIE_POLITICA = {
  poupanca: { nome: "Poupança", texto: "O cofre e o celeiro dobram enquanto Caldrogo junta para um investimento grande." },
  investimento: { nome: "Investimento", texto: "Próximo nível do Centro; quartel, cavalariça ou fundição a mais quando a produção não acompanha a meta do exército." },
  emprestimo: { nome: "Empréstimo", texto: "O que falta para o investimento é pedido às vilas, que mandam carroça com a sobra do banco. Caldrogo devolve com 15% de juros." },
  grande_exercito: { nome: "Grande Exército", texto: "Convoca as vilas (soldados e carroças), solta o teto do exército e aumenta a massa do grande ataque a cada campanha." }
};
const CAMP_OF = { madeira: "madeireira", ouro: "mina", pedra: "pedreira", comida: "moinho" };

class Dossier {
  constructor(engine) {
    this.engine = engine; this.world = engine.world; this.base = engine.base; this.commander = engine.commander;
    this.clock = 1; this.policyAt = 0; this.warAt = 0;
    this.campaigns = []; this.done = []; this.completed = 0; this.nextId = 1;
    this.returns = qty();
    this.policy = { active: null, investment: null, since: 0, history: [] };
    this.loans = []; this.levy = null;
    this.stats = { campaigns: 0, launched: 0, captured: 0, kills: 0, razed: 0, loans: 0, repaid: 0, investments: 0, funded: 0 };
  }
  get A() { return this.commander.armies; }
  get S() { return this.engine.state; }
  get G() { return this.engine.governors; }
  get eco() { return this.commander.strategy; }
  villages() { return this.G?.list.length || 0; }
  home() { return [this.base.hall.x + 2, this.base.hall.y + 2]; }
  live(s) { return s.members.filter(u => !u.dead); }

  // =====================================================
  //  GUERRA
  // =====================================================
  maxCampaigns() { return 1 + Math.floor(this.villages() / 2) + (this.base.hall.level >= 4 ? 1 : 0); }
  // Qual plano abrir: o que mais enfraquece o rei agora (pelo que Caldrogo viu).
  choosePlan() {
    const w = this.world, est = this.engine.model.estimate || {}, used = new Set(this.campaigns.map(c => c.key));
    const seen = this.engine.influence.seen;
    const fresh = [...seen.values()].filter(s => w.time - s.time <= 60);
    const workers = fresh.filter(s => s.kind === "aldeao");
    const playerGold = workers.filter(s => s.resource === "ouro").length;
    const upgrading = fresh.some(s => s.upgrading || (s.kind === "obra" && !s.done && ["quartel", "cavalarica", "fundicao", "torre"].includes(s.building)));
    const soldiers = fresh.filter(s => s.kind === "tropa").length;
    const houses = fresh.filter(s => s.building === "casa" || s.building === "fazenda").length;
    const lone = workers.filter(s => !s.escorted).length;
    const lastKey = this.done.length ? this.done[this.done.length - 1].key : null;
    const options = Object.entries(DOSSIE_GUERRA).filter(([k]) => !used.has(k)).map(([key, p]) => {
      const why = { ouro: playerGold / 4, avancos: (upgrading ? .8 : .2) + (est.hall || 1) * .1, tropas: soldiers / 20 + (est.armyPower ? .2 : 0), crescimento: houses / 12 + workers.length / 40, captura: lone / 10 }[p.objetivo];
      return { id: key, considerations: [clamp(why, .05, 1), key === lastKey ? .4 : 1, this.canSource(p) ? 1 : 0] };
    });
    return utilityPick(options);
  }
  // Região de cada recurso: conhecida pelos agrimensores, sem o rei por perto, com o bastante.
  regionFor(type, quota, avoid = []) {
    const w = this.world, [hx, hy] = this.home(), [px, py] = [w.hall.x + 2, w.hall.y + 2];
    const T = this.engine.treasurer, exp = this.commander.expansion;
    const live = c => c.nodes.filter(n => n.amount > 0 && w.nodes.get(indexOfTile(n.x, n.y)) === n).reduce((s, n) => s + n.amount, 0);
    let best = null, score = -Infinity;
    for (const c of this.eco?.clusters || []) {
      if (c.type !== type || (T && !T.knows(c.x, c.y))) continue;
      if (Math.hypot(c.x - px, c.y - py) < 26) continue;                                   // não é do rei
      if (avoid.some(r => Math.hypot(r.x - c.x, r.y - c.y) < 8)) continue;
      if (this.campaigns.some(p => p.fontes.some(f => Math.hypot(f.region.x - c.x, f.region.y - c.y) < 8))) continue;
      if ((exp?.territories || []).some(t => t.province && (t.state === "held" || t.state === "reivindicando") && Math.hypot(t.x - c.x, t.y - c.y) < 9)) continue; // é de uma vila
      const amount = live(c);
      if (amount < Math.min(quota, type === "comida" ? 300 : 500)) continue;
      const enemy = this.engine.influence?.at(this.engine.influence.enemy, c.x, c.y) || 0;
      const s = Math.min(1, amount / quota) * 2 - Math.hypot(c.x - hx, c.y - hy) / 60 - enemy * .5;
      if (s > score) { score = s; best = { type, x: c.x, y: c.y, nodes: c.nodes, amount }; }
    }
    return best;
  }
  canSource(p) { return p.fontes.every(t => this.regionFor(t, 300)); }
  // Composição: alterna os tipos de tropa até a meta.
  composition(p, meta) {
    const out = [];
    let units = 0, i = 0;
    while (units < meta && out.length < 40) { const k = p.tropas[i++ % p.tropas.length]; out.push(k); units += SQUADS[k].count; }
    return out;
  }
  open(key) {
    const p = DOSSIE_GUERRA[key], w = this.world;
    const meta = p.meta + this.completed * 2 + this.villages() * 2;     // sem teto: cresce a cada campanha
    const order = this.composition(p, meta);
    const quota = {};
    for (const k of order) for (const [t, v] of Object.entries(SQUADS[k].cost)) quota[t] = (quota[t] || 0) + v;
    const fontes = [];
    for (const t of p.fontes) {
      const region = this.regionFor(t, quota[t] || 0, fontes.map(f => f.region));
      if (!region) return null;
      fontes.push({ type: t, region, quota: Math.min(Math.round(quota[t] || 0), Math.round(region.amount * .9)), camp: null });
    }
    const c = { id: this.nextId++, key, nome: p.nome, objetivo: p.objetivo, tropas: p.tropas, order, meta, fontes, fund: { comida: 0, madeira: 0, ouro: 0, pedra: 0 },
      state: "dominar", since: w.time, opened: w.time, captureLimit: DOSSIE.capturePerCampaign + this.completed, squads: new Set(), guard: null, army: null, results: { mortos: 0, capturados: 0, derrubados: 0, ouroNegado: 0 }, spent: 0 };
    this.campaigns.push(c); this.stats.campaigns++;
    const f0 = fontes[0];
    rivalEmit(w, "RIVAL_DOSSIE_GUERRA", { plano: p.nome, objetivo: p.objetivo, lugar: RESOURCE_PLACE[f0.type], recurso: REGION_WORDS[f0.type], quantidade: fontes.reduce((s, f) => s + f.quota, 0), tropas: meta, x: f0.region.x, y: f0.region.y });
    return c;
  }

  tendWar() {
    const w = this.world, t = w.time;
    for (const c of [...this.campaigns]) this.tendCampaign(c);
    if (t < DOSSIE.firstWar || t - this.warAt < DOSSIE.gapWar || this.base.hall.level < 2) return;
    // Bases primeiro: a primeira campanha espera a primeira vila (ou 25 min).
    if (!this.villages() && t < 1500) return;
    if (this.S?.contingency.active === "cerco") return;
    if (this.campaigns.length >= this.maxCampaigns()) return;
    if (!this.base.buildings.some(s => s.kind === "quartel" && s.done && !s.dead && !s.province)) return;
    // V41: só abre com tropa para a guarda (livre ou já reservada); se faltar, encomenda.
    if (this.guardAvailable() < DOSSIE.guardUnits) { this.commissionGuard(); return; }
    this.warAt = t;
    const pick = this.choosePlan();
    if (pick && pick.score > .05) this.open(pick.id);
  }

  tendCampaign(c) {
    const w = this.world, t = w.time;
    const since = t - c.since;
    if (c.state === "dominar") {
      // Guarda da parte do mapa que paga a campanha.
      if (!c.guard || c.guard.dead) {
        const free = this.guardPool();
        const pick = []; let n = 0;
        for (const s of free) { pick.push(s); n += this.live(s).length; if (n >= DOSSIE.guardUnits) break; }
        if (n < DOSSIE.guardUnits) this.commissionGuard();
        const r = c.fontes[0].region;
        if (n >= DOSSIE.guardUnits) { const station = this.A.passable(r.x, r.y) || [r.x, r.y]; c.guard = this.A.form(pick, "guarnicao", { station, campaignGuard: c.id, territory: null }); if (c.guard) { c.guard.name = "Guarda de " + c.nome; for (const s of pick) s.campaignGuard = c.id; } }
      }
      const g = c.guard && !c.guard.dead ? c.guard : null;
      const there = g && Math.hypot(...this.A.center(g).map((v, i) => v - g.station[i])) < 7;
      // V41: sem guarda, espera a tropa encomendada (até guardWait); com guarda andando, espera chegar.
      if (!g && since > DOSSIE.guardWait) { this.close(c, "sem guarnição"); return; }
      if (g && !there && t - (c.guardSince ?? t) > DOSSIE.guardWait) { this.close(c, "guarda não chegou"); return; }
      if (g && c.guardSince === undefined) c.guardSince = t;
      if (!g) c.guardSince = undefined;
      if (there) { c.state = "coletar"; c.since = t; rivalEmit(w, "RIVAL_DOSSIE_DOMINA", { plano: c.nome, lugar: RESOURCE_PLACE[c.fontes[0].type], recurso: REGION_WORDS[c.fontes[0].type], tropas: g ? this.A.members(g).length : 0, x: c.fontes[0].region.x, y: c.fontes[0].region.y }); }
      return;
    }
    if (c.state === "coletar") {
      if (!c.guard || c.guard.dead) {
        this.releaseWorkers(c);
        c.state = "dominar";
        c.since = t;
        return;
      }
      for (const f of c.fontes) this.staffSource(c, f);
      this.balanceSources(c);
      this.recruit(c);
      const full = c.fontes.every(f => c.fund[f.type] + this.spentOn(c, f.type) >= f.quota || this.left(f.region) < 100);
      if (full || since > DOSSIE.collectTimeout) { this.releaseWorkers(c); c.state = "recrutar"; c.since = t; }
      return;
    }
    if (c.state === "recrutar") {
      this.recruit(c);
      const units = this.campaignUnits(c);
      const canMore = c.order.some(k => this.affords(c, SQUADS[k].cost));
      if (units >= c.meta || (!canMore && !this.queued(c)) || since > DOSSIE.recruitTimeout) {
        if (units >= Math.min(c.meta, Math.max(3, c.meta * .25))) this.launch(c);
        else this.close(c, "sem tropas");
      }
      return;
    }
    if (c.state === "marchar") this.tendArmy(c);
  }

  // ---------- Guarda das campanhas: livre ou encomendada (V41) ----------
  // Reserva: esquadrões encomendados pelo dossiê para guardar a próxima campanha.
  // Ficam marcados desde a fila (campaignGuard = "reserva"), então a guarda da
  // Fortaleza, a expansão e o Marechal não os pegam.
  reserveSquads() { return this.world.squads.filter(s => s.campaignGuard === "reserva" && this.live(s).length); }
  guardOrders() { return this.base.buildings.flatMap(s => (s.queue || []).filter(o => o?.funding?.guardReserve)); }
  guardPool() {
    const free = (this.A?.freeSquads() || []).filter(s => !s.prospecting && !s.expansionReserve && !s.massing && !s.containment && !s.campaign && !s.campaignGuard);
    return [...this.reserveSquads(), ...free];
  }
  guardAvailable() { return this.guardPool().reduce((n, s) => n + this.live(s).length, 0); }
  guardIncoming() { return this.guardOrders().reduce((n, o) => n + SQUADS[o.key].count, 0); }
  // Encomenda um esquadrão para a guarda, pago pela Fortaleza (respeita o cofre).
  commissionGuard() {
    const b = this.base, t = this.world.time;
    if (this.guardAvailable() + this.guardIncoming() >= DOSSIE.guardUnits) return false;
    if (t - (this.guardOrderAt ?? -999) < DOSSIE.guardOrderGap) return false;
    this.guardOrderAt = t;
    const why = [];
    for (const key of DOSSIE.guardSquads) {
      const spec = SQUADS[key];
      // A guarda é despesa de guerra planejada: pode usar o estoque real (inclusive o cofre).
      if (!Object.entries(spec.cost).every(([k, v]) => b.stock[k] >= v)) { why.push(key + ": falta " + Object.entries(spec.cost).filter(([k, v]) => b.stock[k] - (this.S?.locked(k) || 0) < v).map(([k, v]) => k + " " + Math.round(b.stock[k]) + " (livre " + Math.round(b.stock[k] - (this.S?.locked(k) || 0)) + ")/" + v).join(", ")); continue; }
      const site = b.buildings.filter(s => s.done && !s.dead && !s.province && (BUILDINGS[s.kind].trains || []).includes(key) && s.queue.length < SQUAD_QUEUE).sort((p, q) => p.queue.length - q.queue.length)[0];
      if (!site) { why.push(key + ": quartel cheio"); continue; }
      const funding = { account: b.stock, guardReserve: true, onSpawn: squad => { squad.campaignGuard = "reserva"; squad.mustered = false; } };
      if (b.trainSquad(site, key, funding)) continue;
      this.stats.guardOrders = (this.stats.guardOrders || 0) + 1;
      return true;
    }
    this.guardOrderFail = t; this.guardOrderWhy = why.join("; ");
    return false;
  }

  // ---------- Caixa de campanha (coleta só na região dominada) ----------
  left(r) { const w = this.world; return r.nodes.filter(n => n.amount > 0 && w.nodes.get(indexOfTile(n.x, n.y)) === n).reduce((s, n) => s + n.amount, 0); }
  spentOn(c, type) { return c.paid?.[type] || 0; }
  staffSource(c, f) {
    const b = this.base, w = this.world;
    if (c.fund[f.type] + this.spentOn(c, f.type) >= f.quota) { this.releaseWorkers(c, f.type); return; }
    const mine = b.workers.filter(a => a.campaign === c && a.campaignType === f.type && !a.dead);
    const want = DOSSIE.workersPerSource + Math.floor(f.quota / 300) + (c.extraWorkers || 0);
    if (mine.length < want) {
      const capital = b.workers.filter(a => !a.dead && !a.province && !a.caravan && !a.prospecting && !a.campaign);
      const pool = capital.filter(a => !a.cargo && a.task !== "construir" && a.task !== "cultivar" && !(a.target?.kind === "fazenda"));
      const home = capital.length;
      pool.sort((p, q) => (typeof jzBusyRank==="function"?jzBusyRank(p)-jzBusyRank(q):0) || Math.hypot(p.x - f.region.x, p.y - f.region.y) - Math.hypot(q.x - f.region.x, q.y - f.region.y));
      const busy = b.workers.filter(a => a.campaign && !a.dead).length;
      const share = Math.max(0, Math.floor((home + busy) * (.35 + (c.shareBoost || 0))) - busy);
      for (const a of pool.slice(0, Math.min(want - mine.length, Math.max(0, home - 10), share))) { a.campaign = c; a.campaignType = f.type; a.campaignAt = w.time; mine.push(a); }
    }
    // Cada um coleta DENTRO da região (fora dela não conta para o caixa).
    for (const a of mine) {
      if (a.task === "construir" || (a.cargo && (a.state === "armazem_cheio" || a.cargoType !== f.type))) continue;
      const inside = a.task === "coletar" && a.target?.amount > 0 && f.region.nodes.includes(a.target);
      if (inside) continue;
      const node = f.region.nodes.filter(n => n.amount > 0 && w.nodes.get(indexOfTile(n.x, n.y)) === n).sort((p, q) => distanceSq(p.x, p.y, a.x, a.y) - distanceSq(q.x, q.y, a.x, a.y))[0];
      if (node) b.gather(a, node);
    }
    // Ponto de entrega perto da região (investimento da Fortaleza).
    if (f.camp?.dead) f.camp = null;
    if (!f.camp && mine.length) {
      const drop = b.dropSiteFor({ x: f.region.x, y: f.region.y, cargoType: f.type });
      if (Math.hypot(drop.x + drop.size / 2 - f.region.x, drop.y + drop.size / 2 - f.region.y) > DOSSIE.campTrip) {
        const kind = CAMP_OF[f.type];
        if (!b.buildRequirement(kind) && w.time - (f.campTry || -999) > 30) {
          f.campTry = w.time;
          const spot = this.eco.siteNear(f.region.x, f.region.y, BUILDINGS[kind].size, 1, STRATEGY.campRadius + 3);
          const was = b._villageSpending; b._villageSpending = true;
          try { if (spot && b.canPay(BUILDINGS[kind].cost)) { const site = this.eco.place(kind, ...spot); if (site) { f.camp = site === true ? spot : site; this.stats.funded++; } } } finally { b._villageSpending = was; }
        }
      } else f.camp = drop;
    }
  }
  // Fonte adiantada cede aldeão para a atrasada (o caixa precisa dos dois recursos juntos).
  balanceSources(c) {
    if (c.fontes.length < 2 || this.world.time - (c.balanceAt || 0) < 10) return;
    c.balanceAt = this.world.time;
    const frac = f => (c.fund[f.type] + this.spentOn(c, f.type)) / Math.max(1, f.quota);
    const sorted = c.fontes.slice().sort((p, q) => frac(p) - frac(q)), low = sorted[0], high = sorted[sorted.length - 1];
    if (frac(high) - frac(low) < .15) return;
    // V42: quem acabou de ser enviado ganha um ciclo de entrega antes de ser remanejado.
    const t = this.world.time;
    const a = this.base.workers.find(x => x.campaign === c && x.campaignType === high.type && x.task !== "construir" && !x.cargo && !x.dead && t - (x.campaignAt ?? -999) >= 45);
    if (a) { a.campaignType = low.type; a.campaignAt = t; this.base.clear(a); }
  }
  releaseWorkers(c, type = null) {
    for (const a of this.base.workers) if (a.campaign === c && (!type || a.campaignType === type)) { a.campaign = null; a.campaignType = null; if (!a.cargo) this.base.clear(a); }
  }
  affords(c, cost) { return Object.entries(cost).every(([k, v]) => c.fund[k] >= v); }
  orders(c) {
    return this.base.buildings.flatMap(s => (s.queue || []).filter(order => order?.funding?.campaign === c));
  }
  queued(c) { return this.orders(c).length > 0; }
  campaignUnits(c) {
    return [...c.squads].reduce((n, s) => n + this.live(s).length, 0);
  }

  recruit(c) {
    const b = this.base;
    const planned = this.orders(c).reduce((n, order) => n + SQUADS[order.key].count, 0);
    if (this.campaignUnits(c) + planned >= c.meta) return;
    const queuedPopulation = b.hall.queue + b.buildings.reduce((n, s) =>
      n + (s.queue || []).reduce((sum, order) => sum + (SQUADS[squadOrderKey(order)]?.count || 0), 0), 0);
    for (const key of c.order) {
      const spec = SQUADS[key];
      if (!this.affords(c, spec.cost) || b.population + queuedPopulation + spec.count > b.popCap) continue;
      const site = b.buildings.filter(s => s.done && !s.dead && !s.province && (BUILDINGS[s.kind].trains || []).includes(key) && s.queue.length < SQUAD_QUEUE).sort((p, q) => p.queue.length - q.queue.length)[0];
      if (!site) continue;
      const adjust = (cost, direction) => {
        c.paid ||= {};
        for (const [k, v] of Object.entries(cost)) {
          c.paid[k] = (c.paid[k] || 0) + direction * v;
          c.spent += direction * v;
        }
      };
      const funding = {
        campaign: c,
        account: c.fund,
        onRefund: cost => adjust(cost, -1),
        onSpawn: squad => {
          squad.campaign = c;
          squad.mustered = true;
          c.squads.add(squad);
          const station = c.guard && !c.guard.dead ? c.guard.station : null;
          if (station) this.world.moveSquad(squad, ...station);
        }
      };
      if (b.trainSquad(site, key, funding)) continue;
      adjust(spec.cost, 1);
      return;
    }
  }

  cancelOrders(c) {
    for (const site of this.base.buildings) {
      if (!site.queue?.length) continue;
      const keep = [];
      for (const order of site.queue) {
        if (order?.funding?.campaign === c) this.base.refundSquadOrder(order);
        else keep.push(order);
      }
      if (site.queue[0] !== keep[0]) site.training = 0;
      site.queue = keep;
    }
  }

  launch(c) {
    this.cancelOrders(c);
    const w = this.world, squads = [...c.squads].filter(s => this.live(s).length);
    for (const s of squads) { const old = this.A.armyOf(s); if (old) old.squads.delete(s); s.mustered = true; }
    c.army = this.A.form(squads, "campanha", { kind: "campanha", campaign: c, objective: null });
    if (!c.army) { this.close(c, "sem tropas"); return; }
    c.army.name = c.nome; c.state = "marchar"; c.since = w.time; this.stats.launched++;
    const [cx, cy] = this.A.center(c.army);
    rivalEmit(w, "RIVAL_CAMPANHA_MARCHA", { plano: c.nome, objetivo: c.objetivo, tropas: this.A.members(c.army).length, x: cx, y: cy });
  }
  // Alvos de cada objetivo — o que mais enfraquece o rei naquele ponto.
  targetFor(c, cx, cy) {
    const w = this.world, t = w.time;
    const eyes = this.engine.influence.eyes();
    const visible = (x, y) => eyes.some(e => distanceSq(e.x, e.y, x, y) < (e.range || INFLUENCE.sightRange) ** 2);
    const observed = [...this.engine.influence.seen].filter(([entity, s]) =>
      !entity.dead && entity.team !== "rival" && t - s.time <= 30 &&
      visible(...this.A.pointOf(entity)));
    const nearest = list => list.reduce((best, entry) =>
      !best || distanceSq(...this.A.pointOf(entry[0]), cx, cy) < distanceSq(...this.A.pointOf(best[0]), cx, cy) ? entry : best, null)?.[0] || null;
    const select = fn => nearest(observed.filter(([, s]) => fn(s)));
    const buildings = kinds => select(s => s.kind === "obra" && kinds.includes(s.building));
    switch (c.objetivo) {
      case "ouro": return select(s => s.kind === "aldeao" && s.resource === "ouro") || buildings(["pedreira"]);
      case "avancos": return select(s => s.upgrading || (s.kind === "obra" && !s.done && ["quartel", "cavalarica", "fundicao", "madeireira", "pedreira", "torre"].includes(s.building)));
      case "tropas": {
        const troops = observed.filter(([, s]) => s.kind === "tropa");
        let best = null, bestScore = Infinity;
        for (const [unit, s] of troops) {
          const neighbors = troops.filter(([, other]) => distanceSq(s.x, s.y, other.x, other.y) < 64).length;
          const score = neighbors * 10 + Math.hypot(s.x - cx, s.y - cy) / 4;
          if (score < bestScore) { best = unit; bestScore = score; }
        }
        return best;
      }
      case "crescimento": return buildings(["casa", "fazenda", "moinho"]) || select(s => s.kind === "aldeao");
      case "captura": return select(s => s.kind === "aldeao" && !s.escorted);
    }
    return null;
  }
  tendArmy(c) {
    const w = this.world, t = w.time, A = this.A, a = c.army;
    if (!a || a.dead || !a.squads.size) { this.close(c, "derrotada"); return; }
    if (t - c.since > DOSSIE.campaignTime + c.meta * 6) {
      const result = c.results;
      this.close(c, result.mortos || result.derrubados || result.capturados || result.ouroNegado ? "cumprida" : "sem contato");
      return;
    }
    const [cx, cy] = A.center(a);
    a.objective = this.targetFor(c, cx, cy);
    if (a.state === "reunindo") { A.expedition(a); return; }
    if (!a.objective) {
      // Nada mais a enfraquecer por aqui: ocupa a mina do rei (ouro) ou volta.
      const site = c.objetivo === "ouro" ? c.reconGold : null;
      if (site && w.nodes.get(indexOfTile(site.x, site.y)) === site) {
        A.march(a, site.x, site.y);
        const holding = distanceSq(cx, cy, site.x, site.y) <= 16;
        if (holding && c.heldAt !== undefined) c.results.ouroNegado += t - c.heldAt;
        c.heldAt = holding ? t : undefined;
        return;
      }
      c.heldAt = undefined;
      const reported = [...this.engine.influence.seen.values()].reverse().find(s => t - s.time <= 120 && (s.kind === "aldeao" || s.kind === "obra"));
      const point = A.passable(reported?.x ?? w.hall.x + 2, reported?.y ?? w.hall.y + 2);
      if (point) A.march(a, ...point);
      return;
    }
    c.heldAt = undefined;
    const gold = c.objetivo === "ouro" && a.objective.isWorker && a.objective.target;
    if (gold?.type === "ouro") c.reconGold = gold;
    if (c.objetivo === "captura" && c.results.capturados >= (c.captureLimit ?? DOSSIE.capturePerCampaign)) { this.close(c, "cumprida"); return; }
    if (c.objetivo === "captura") {
      // Soldados de captura: brigam com tropa, mas aldeão eles CERCAM (não matam).
      const foes = A.enemiesNear(cx, cy, ARMY.contact).filter(e => !e.isWorker);
      if (foes.length) { A.fight(a, foes, cx, cy); return; }
      const [ox, oy] = A.pointOf(a.objective);
      if (Math.hypot(ox - cx, oy - cy) > 7) { a.state = "marchando"; A.march(a, ox, oy); return; }
      for (const s of a.squads) { for (const u of s.members) if (u.target?.isWorker) u.target = null; if (!s.captureAt || t - s.captureAt > 1.5) { w.moveSquad(s, ox, oy); s.captureAt = t; } }
      return;
    }
    A.expedition(a);
  }
  close(c, how) {
    const w = this.world;
    this.releaseWorkers(c);
    if (c.guard) {
      for (const s of c.guard.squads) if (s.campaignGuard === c.id) s.campaignGuard = null;
      if (!c.guard.dead) this.A.dissolve(c.guard);
    }
    if (c.army && !c.army.dead) this.A.dissolve(c.army);
    for (const s of c.squads) { s.campaign = null; s.mustered = false; }
    this.cancelOrders(c);
    for (const k of TYPES) { this.returns[k] += c.fund[k]; c.fund[k] = 0; }
    this.creditReturns();
    c.state = "fechada"; c.how = how; c.closed = w.time;
    this.campaigns = this.campaigns.filter(x => x !== c);
    if (how === "cumprida") this.completed++;
    this.done.push(c); if (this.done.length > 20) this.done.shift();
    if (c.army || how === "cumprida") rivalEmit(w, "RIVAL_CAMPANHA_FIM", { plano: c.nome, objetivo: c.objetivo, resultado: how, n: c.results.capturados, valor: c.results.mortos + c.results.derrubados, x: this.home()[0], y: this.home()[1] });
  }

  creditReturns() {
    for (const k of TYPES) {
      const amount = Math.min(this.returns[k], Math.max(0, this.base.level.storage - this.base.stock[k]));
      this.base.stock[k] += amount;
      this.returns[k] -= amount;
    }
  }

  // ---------- Captura: aldeão cercado e sem escolta vira servo de Caldrogo ----------
  tendCapture(dt) {
    const w = this.world, b = this.base;
    const capturers = w.units.filter(u => u.team === "rival" && !u.dead && u.squad?.campaign?.objetivo === "captura");
    if (!capturers.length) {
      for (const a of this.activeCaptures || []) { a.captureT = 0; a.captorCampaign = null; }
      this.activeCaptures?.clear();
      return;
    }
    this.activeCaptures = new Set();
    const workers = w.workers.slice();
    for (const a of workers) {
      if (a.dead) { this.activeCaptures.delete(a); continue; }
      const counts = new Map();
      for (const u of capturers) {
        if (distanceSq(u.x, u.y, a.x, a.y) >= DOSSIE.captureReach ** 2) continue;
        const c = u.squad.campaign;
        if (c.results.capturados >= (c.captureLimit ?? DOSSIE.capturePerCampaign)) continue;
        counts.set(c, (counts.get(c) || 0) + 1);
      }
      const guarded = counts.size && w.units.some(u => u.team === "jogador" && !u.dead && distanceSq(u.x, u.y, a.x, a.y) < DOSSIE.captureSafe ** 2);
      const continuing = a.captorCampaign && (counts.get(a.captorCampaign) || 0) >= 2;
      const campaign = guarded ? null : continuing ? a.captorCampaign : [...counts].find(([, count]) => count >= 2)?.[0];
      a.captureT = campaign ? (campaign === a.captorCampaign ? a.captureT : 0) + dt : 0;
      a.captorCampaign = campaign || null;
      if (campaign && a.captureT < DOSSIE.captureTime) this.activeCaptures.add(a);
      else this.activeCaptures.delete(a);
      if (campaign && a.captureT >= DOSSIE.captureTime) this.capture(a, campaign);
    }
  }
  capture(a, c) {
    const w = this.world, b = this.base;
    const i = w.workers.indexOf(a); if (i < 0) return;
    w.workers.splice(i, 1);
    // A carga que ele levava vai junto (ouro do rei vira ouro de Caldrogo quando ele entregar).
    a.team = "rival"; a.owner = b; a.task = null; a.target = null; a.route = []; a.state = "ocioso"; a.captureT = 0; a.captorCampaign = null; a.captured = true; a.trip = null;
    b.workers.push(a);
    try { if (typeof selection !== "undefined" && selection.kind === "workers") selection.workers = selection.workers.filter(x => x !== a); } catch (e) { void e; }
    for (const u of w.units) if (u.target === a) u.target = null;
    b.move(a, b.hall.x + 2, b.hall.y + HALL_SIZE + 1);
    this.stats.captured++;
    if (c) c.results.capturados++;
    if (c) c.army && (c.army.objective = null);
    if (!this.captureSaid || w.time - this.captureSaid > 60) { this.captureSaid = w.time; rivalEmit(w, "RIVAL_CAPTURA", { n: this.stats.captured, x: a.x, y: a.y }); }
  }

  // =====================================================
  //  POLÍTICA
  // =====================================================
  // Investimento grande da vez (o que o Estado mais precisa).
  chooseInvestment() {
    const b = this.base, ai = this.commander, w = this.world;
    const list = [];
    // Bases primeiro: do nível 3 para cima, só investe no Centro depois de 2 vilas.
    const basesFirst = b.hall.level >= CAMP_BONUS.minLevel && this.villages() < 2;
    if (b.nextLevel && !b.hall.upgrading && !basesFirst) list.push({ id: "nivel", nome: "Centro nível " + (b.hall.level + 1), level: b.hall.level, cost: { ...b.nextLevel.cost }, score: .6 + (b.hall.level < 4 ? .3 : 0) });
    const count = k => b.buildings.filter(s => s.kind === k && !s.dead && !s.province).length;
    const prod = count("quartel") + count("cavalarica");
    const want = 1 + Math.floor((this.villages() + b.hall.level) / 2);
    if (prod < want + 1) {
      const kind = count("quartel") <= count("cavalarica") ? "quartel" : "cavalarica";
      list.push({ id: kind, nome: (kind === "quartel" ? "Quartel" : "Cavalariça") + " a mais", cost: { ...BUILDINGS[kind].cost }, score: .5 + (ai.attackProfile ? .1 : 0) });
    }
    if (!count("fundicao") && b.hall.level >= 3) list.push({ id: "fundicao", nome: "Fundição", cost: { ...BUILDINGS.fundicao.cost }, score: .45 });
    void w;
    return list.sort((p, q) => q.score - p.score)[0] || null;
  }
  shortfall(cost) { const b = this.base, out = {}; for (const [k, v] of Object.entries(cost)) if (b.stock[k] < v) out[k] = Math.ceil(v - b.stock[k]); return out; }

  tendPolicy() {
    const w = this.world, t = w.time, b = this.base, P = this.policy;
    this.repayLoans();
    this.tendLevy();
    if (t < 420) return;
    if (!P.investment) {
      const inv = this.chooseInvestment();
      if (!inv) return;
      P.investment = { ...inv, since: t, asked: false };
      this.setPolicy("poupanca", { plano: inv.nome, valor: Object.values(inv.cost).reduce((s, v) => s + v, 0) });
      return;
    }
    const inv = P.investment;
    if (inv.id === "nivel" && (b.hall.upgrading || inv.level !== b.hall.level)) {
      P.investment = null;
      P.active = null;
      return;
    }
    const lack = this.shortfall(inv.cost);
    if (!Object.keys(lack).length) {
      // Executa: o investimento pode usar o cofre (é para isso que ele existe).
      let ok = false;
      const was = b._villageSpending; b._villageSpending = true;
      try {
        if (inv.id === "nivel") { const before = b.hall.upgrading; while (b.hall.queue) b.cancelTrain(); b.upgrade(); ok = !before && b.hall.upgrading; }
        else ok = Boolean(this.commander.build(inv.id));
      } finally { b._villageSpending = was; }
      if (ok) {
        this.stats.investments++;
        this.setPolicy("investimento", { plano: inv.nome, valor: Object.values(inv.cost).reduce((s, v) => s + v, 0) });
        P.history.push({ inv: inv.nome, at: Math.round(t) }); P.investment = null; P.active = null;
      } else if (t - inv.since > 300) { P.investment = null; P.active = null; }
      return;
    }
    // Falta: aldeões da capital vão para o recurso que mais falta (um por vez).
    if (!this.engine.staff) this.steerWorkers(lack, inv.cost);
    // Falta: pede empréstimo às vilas (uma vez por minuto).
    const open = this.loans.filter(L => !L.paid && !L.failed).length;
    const creditNeed = this.engine.staff?.treasury.creditNeed(lack) || lack;
    if (Object.keys(creditNeed).length && t - (inv.loanAt || -999) > 60 && this.villages() && open < 3) { inv.loanAt = t; if (this.borrow(creditNeed, inv.nome)) this.setPolicy("emprestimo", { plano: inv.nome }); }
    if (t - inv.since > 600) { P.investment = null; P.active = null; }
  }
  steerWorkers(lack, cost) {
    const b = this.base;
    const worst = Object.keys(lack).sort((p, q) => lack[q] / cost[q] - lack[p] / cost[p])[0];
    if (!worst || worst === "comida") return;
    const cap = b.workers.filter(a => !a.dead && !a.province && !a.caravan && !a.prospecting && !a.campaign && a.task === "coletar" && !a.cargo);
    if (cap.filter(a => a.target?.type === worst).length >= 8) return;
    const donors = cap.filter(a => a.target && a.target.type !== worst && !lack[a.target.type] && (a.target.type !== "comida" || b.stock.comida > 300)).sort((p, q) => (typeof jzBusyRank==="function"?jzBusyRank(p)-jzBusyRank(q):0) || b.stock[q.target.type] - b.stock[p.target.type]).slice(0, 2);
    for (const donor of donors) {
      const node = b.nearestResource(worst, donor.x, donor.y, 60);
      if (node && b.gather(donor, node)) this.stats.steered = (this.stats.steered || 0) + 1;
    }
  }
  setPolicy(kind, data) {
    const P = this.policy;
    if (P.active === kind) return;
    P.active = kind; P.since = this.world.time;
    const ev = { poupanca: "RIVAL_POUPANCA", investimento: "RIVAL_INVESTIMENTO", emprestimo: "RIVAL_EMPRESTIMO" }[kind];
    if (ev) rivalEmit(this.world, ev, { ...data, x: this.home()[0], y: this.home()[1] });
  }
  // Empréstimo: carroças de verdade das vilas que têm sobra.
  borrow(lack, motivo) {
    const G = this.G;
    if (!G) return false;
    let slots = 3 - this.loans.filter(L => !L.paid && !L.failed).length;
    let any = false;
    for (const [k, v] of Object.entries(lack)) {
      if (slots <= 0) break;
      const pending = this.loans.filter(L => L.type === k && !L.failed && L.receivedAt === undefined).reduce((sum, L) => sum + L.amount, 0);
      const donor = G.list.filter(g => g.surplus()[k] > 40).sort((p, q) => q.surplus()[k] - p.surplus()[k])[0];
      if (!donor) continue;
      const amount = Math.floor(Math.min(DOSSIE.loanLoad, donor.surplus()[k], v - pending));
      if (!Number.isFinite(amount) || amount <= 0) continue;
      const L = { g: donor, type: k, amount, due: Math.round(amount * (1 + DOSSIE.loanInterest)), at: this.world.time, paid: false, motivo };
      if (!G.caravans.send(donor, "capital", { [k]: amount }, "EMPRESTIMO", ok => {
        if (ok) L.receivedAt = this.world.time;
        else L.failed = true;
      })) continue;
      this.loans.push(L);
      this.stats.loans++;
      slots--;
      any = true;
      G.post.send("Lorde Caldrogo", donor.name, "EMPRESTIMO", { governador: donor.name, provincia: donor.province.name, at: [...donor.core], recursos: { [k]: amount }, motivo, devolve: L.due });
    }
    return any;
  }
  repayLoans() {
    const b = this.base, t = this.world.time, G = this.G;
    for (const L of this.loans) {
      if (L.paid || L.failed || L.repaying || L.receivedAt === undefined || t - L.receivedAt < DOSSIE.loanAfter) continue;
      if (!G?.list.includes(L.g)) { L.failed = true; continue; }
      const free = b.stock[L.type] - (this.S?.locked(L.type) || 0);
      if (free < L.due + 80) continue;
      const payment = G.caravans.send("capital", L.g, { [L.type]: L.due }, "PAGAMENTO", ok => {
        L.repaying = false;
        if (ok) { L.paid = true; this.stats.repaid++; }
      });
      if (!payment) continue;
      L.repaying = true;
      G.post.send("Lorde Caldrogo", L.g.name, "PAGAMENTO", { governador: L.g.name, provincia: L.g.province.name, at: [b.hall.x + 2, b.hall.y + 2], recursos: { [L.type]: L.due } });
    }
    this.loans = this.loans.filter(L => (!L.paid && !L.failed) || t - L.at < 900);
  }
  // Grande exército: depois das primeiras vilas, a massa cresce sem teto.
  tendLevy() {
    const w = this.world, t = w.time, M = this.engine.marshal;
    if (!M || this.villages() < 2 || t < 1500) return;
    if (!this.levy || (this.levy.launches !== M.huge.launches && M.huge.state === "juntar")) {
      const n = (this.levy?.n || 0) + 1;
      this.levy = { n, launches: M.huge.launches, at: t, boost: 1 + n * .25 };
      for (const g of this.G?.list || []) g.extraSoldiers = Math.max(g.extraSoldiers || 0, 6 + n * 2);
      this.commander.politicsArmyBoost = Math.max(this.commander.politicsArmyBoost || 0, 10 + n * 5);
      rivalEmit(w, "RIVAL_GRANDE_EXERCITO", { n, tropas: M.massNeeded(), x: this.home()[0], y: this.home()[1] });
    }
  }

  // =====================================================
  update(dt) {
    this.tendCapture(dt);
    this.clock -= dt;
    if (this.clock > 0 || this.world.result) return;
    this.clock = DOSSIE.tick;
    this.creditReturns();
    this.tendWar();
    if (this.world.time - this.policyAt >= DOSSIE.policyEvery) { this.policyAt = this.world.time; this.tendPolicy(); }
  }

  summary() {
    return {
      guerra: this.campaigns.map(c => ({ plano: c.nome, estado: c.state, meta: c.meta, tropas: this.campaignUnits(c), caixa: Object.fromEntries(Object.entries(c.fund).filter(([, v]) => v > 0).map(([k, v]) => [k, Math.round(v)])), fontes: c.fontes.map(f => f.type + "@" + Math.round(f.region.x) + "," + Math.round(f.region.y) + " " + Math.round(c.fund[f.type] + this.spentOn(c, f.type)) + "/" + f.quota) })),
      feitas: this.done.slice(-5).map(c => c.nome + ":" + c.how + (c.results.capturados ? " cap" + c.results.capturados : "")),
      politica: { ativa: this.policy.active, investimento: this.policy.investment?.nome || null, dividas: this.loans.filter(L => !L.paid && !L.failed).length },
      assistentes: this.engine.staff?.summary(),
      stats: this.stats
    };
  }
}

// ---------- Ligações (adaptações do jogo) ----------
(() => {
  // 1. Aldeão de campanha entrega no CAIXA da campanha (só o que veio da região dominada).
  const creditDelivery = Village.prototype.creditDelivery;
  Village.prototype.creditDelivery = function (worker, type, amount = worker.cargo) {
    const cargo = worker.campaignCargo, campaign = cargo?.campaign;
    if (this.team !== "rival" || !campaign || campaign.state === "fechada") {
      return creditDelivery.call(this, worker, type, amount);
    }
    const tagged = Math.min(amount, cargo.amount);
    campaign.fund[type] += tagged;
    campaign.received ||= qty();
    campaign.received[type] += tagged;
    worker.campaignCargo = null;
    return tagged + creditDelivery.call(this, worker, type, amount - tagged);
  };
  // 3. Exército de campanha escolhe o alvo pelo objetivo do plano.
  const objectiveOf = RivalArmies.prototype.objectiveOf;
  RivalArmies.prototype.objectiveOf = function (a) {
    if (a.campaign) { const D = this.commander.politics?.dossier; if (!a.objective || !this.world.isAlive(a.objective)) { const [cx, cy] = this.center(a); a.objective = D?.targetFor(a.campaign, cx, cy) || null; } return a.objective; }
    return objectiveOf.call(this, a);
  };
  // Soldado da campanha ou da guarda dela não entra em incursão, massa ou guarda de casa.
  const owns = RivalArmies.prototype.owns;
  RivalArmies.prototype.owns = function (squad) { return Boolean(squad.campaign || squad.campaignGuard) || owns.call(this, squad); };
  // Mortes e prédios derrubados contam no resultado da campanha.
  const hostileTo = Village.prototype.hostileTo;
  Village.prototype.hostileTo = function (unit, target) {
    const capture = unit.squad?.campaign?.objetivo === "captura";
    return !(capture && target.isWorker) && hostileTo.call(this, unit, target);
  };
  const damage = Village.prototype.damage;
  Village.prototype.damage = function (target, amount, from, angle) {
    if (target?.isWorker && from?.squad?.campaign?.objetivo === "captura") return;
    const alive = target && this.isAlive(target), team = target?.team;
    const result = damage.call(this, target, amount, from, angle);
    const c = from?.squad?.campaign;
    if (c && alive && target.dead && team !== "rival") {
      if (target.isBuilding) c.results.derrubados++;
      else c.results.mortos++;
    }
    return result;
  };
  // 4. Poupança: o cofre dobra e o valor do investimento fica guardado até ser gasto nele.
  const target = StatePlan.prototype.savingsTarget;
  StatePlan.prototype.savingsTarget = function (k) { return target.call(this, k) * (this.engine.dossier?.policy.investment ? 2 : 1); };
  const locked = StatePlan.prototype.locked;
  StatePlan.prototype.locked = function (k) {
    const base = locked.call(this, k), D = this.engine.dossier, inv = D?.policy.investment;
    // Nos primeiros 3 min a poupança não trava o treino; depois, o investimento tem prioridade.
    if (!inv || this.contingency.active || (this._troops && this.world.time - inv.since < 180)) return base;
    return Math.max(base, Math.min(this.base.stock[k] * .95, inv.cost[k] || 0));
  };
  const reserve = WarCouncil.prototype.reserve;
  WarCouncil.prototype.reserve = function () {
    const S = this.base.statePlan;
    if (S) S._troops = true;
    try { return reserve.call(this); } finally { if (S) S._troops = false; }
  };
  Ganchos.camada(Village.prototype, "trainSquad", "dossie:tropas-do-estado", trainSquad => function (building, key, funding) { // V163: virou gancho
    const S = this.statePlan;
    if (S) S._troops = true;
    try { return trainSquad.call(this, building, key, funding); } finally { if (S) S._troops = false; }
  });
  // 5. Correio: textos das cartas de empréstimo interceptadas.
  const text = ProvincePost.prototype.text;
  ProvincePost.prototype.text = function (m) {
    const list = r => Object.entries(r || {}).filter(([, v]) => v > 0).map(([k, v]) => Math.round(v) + " de " + RESOURCE[k].name.toLowerCase()).join(", ");
    if (m.type === "EMPRESTIMO") return "Do Lorde Caldrogo a " + (m.governador || "o governador") + ": mande " + list(m.recursos) + " para a Fortaleza. É para " + (m.motivo || "a guerra") + ". Devolvo " + (m.devolve || "com juros") + " quando o cofre encher.";
    if (m.type === "PAGAMENTO") return "Do Lorde Caldrogo a " + (m.governador || "o governador") + ": pagamento enviado — " + list(m.recursos) + " seguem de carroça. Ninguém diz que Caldrogo não paga.";
    return text.call(this, m);
  };
  const intercept = ProvincePost.prototype.maybeIntercept;
  ProvincePost.prototype.maybeIntercept = function (msg) {
    if (msg.type === "EMPRESTIMO" || msg.type === "PAGAMENTO") { const saved = msg.type; msg.type = "TRIBUTO"; const t = this.text; this.text = m => t.call(this, { ...m, type: saved }); try { return intercept.call(this, msg); } finally { msg.type = saved; delete this.text; } }
    return intercept.call(this, msg);
  };

  // 6. SEM TETO: vilas, exército, massa e população crescem enquanto o rei viver.
  MARSHAL.maxMass = DOSSIE.maxMassNoCap;
  GOVERNORS.workersMax = DOSSIE.workersMaxVila;
  const maxP = ProvinceOffice.prototype.maxProvinces;
  ProvinceOffice.prototype.maxProvinces = function () {
    const n = maxP.call(this);
    if (!n) return 0;
    const held = this.engine.governors?.list.filter(g => g.complete?.()).length || 0;
    return n + Math.max(0, Math.floor((this.world.time - 1800) / 600)) + held;
  };
  const applyWar = PoliticalEngine.prototype.applyWar;
  PoliticalEngine.prototype.applyWar = function () {
    applyWar.call(this);
    const p = this.commander.attackProfile;
    if (!p) return;
    const D = this.dossier, v = D ? D.villages() : 0, t = this.world.time;
    const grow = 30 + v * 10 + Math.floor(t / 120) + (D?.levy ? D.levy.n * 10 : 0);
    p.armyCap = Math.min(DOSSIE.unitGuard, Math.max(p.armyCap, grow));
  };
  const massNeeded = Marshal.prototype.massNeeded;
  Marshal.prototype.massNeeded = function () {
    const D = this.engine.dossier, base = massNeeded.call(this);
    return Math.min(DOSSIE.maxMassNoCap, Math.round(base * (D?.levy?.boost || 1)));
  };
  const popCap = Object.getOwnPropertyDescriptor(Village.prototype, "popCap").get;
  Object.defineProperty(Village.prototype, "popCap", { configurable: true, get() {
    if (this.team !== "rival") return popCap.call(this);
    return Math.min(DOSSIE.popMax, this.level.pop + this.houses * HOUSE.pop);
  } });

  // O exército de campanha anda sozinho (papel próprio: o comandante não o desfaz).
  const start = Village.prototype.startRival;
  Village.prototype.startRival = function (...args) {
    const rival = start.apply(this, args);
    const P = this.ai.politics;
    P.dossier = new Dossier(P);
    this.ai.dossier = P.dossier;
    const update = P.update.bind(P);
    P.update = dt => { update(dt); P.dossier.update(dt); };
    return rival;
  };
})();

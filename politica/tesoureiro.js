"use strict";
// =========================================================
// V30 — BOT DA ECONOMIA: o TESOUREIRO de Caldrogo
// Conversa com o Marechal (bot de guerra) pelo correio interno:
//   • ORÇAMENTO — parte da renda vai para a guerra (mais quando há plano de
//     ataque ou defesa em curso); pedidos do Marechal são aprovados se o
//     tesouro REAL cobre agora ou em breve (nada é criado).
//   • EXPORTAÇÃO — quando a guerra pede, vilas com sobra mandam carroças
//     para a Fortaleza; vilas com quartel recebem cota extra de tropas.
//   • DETECÇÃO DE FALHAS — a cada 15 s confere: aldeão parado, obra sem
//     construtor, unidade presa na mata/sem caminho, carroça travada, vila
//     sem comida, Centro parado por falta de casa — e corrige.
//   • PROSPECÇÃO — Caldrogo não sabe onde está cada jazida do mapa: começa
//     conhecendo o entorno da Fortaleza; batedores (ou um aldeão) exploram
//     e registram minas de ouro, pedra e matas. Só o que foi visto entra nos
//     planos dos agrimensores.
// =========================================================
const TREASURY = { tick: 3, diagEvery: 15, prospectEvery: 4, cell: 8, knownStart: 40, sight: 11, warShare: .35, warShareHot: .6, idleFix: 2 };

class Treasurer {
  constructor(engine) {
    this.engine = engine; this.world = engine.world; this.base = engine.base;
    this.n = Math.ceil(SIZE / TREASURY.cell);
    this.known = new Uint8Array(this.n * this.n);
    this.clock = 2; this.diagAt = 0; this.prospectAt = 0;
    this.requests = []; this.prospector = null; this.found = new Set();
    this.share = TREASURY.warShare;
    this.stats = { approved: 0, denied: 0, exported: 0, fixes: {}, explored: 0, finds: 0 };
    const [hx, hy] = [this.base.hall.x + 2, this.base.hall.y + 2];
    this.reveal(hx, hy, TREASURY.knownStart);
  }
  get marshal() { return this.engine.marshal; }
  get governors() { return this.engine.governors; }
  fix(kind, n = 1) { this.stats.fixes[kind] = (this.stats.fixes[kind] || 0) + n; }

  // ---------- Conhecimento do mapa (prospecção) ----------
  cellOf(x, y) { const c = TREASURY.cell; return clamp(Math.floor(y / c), 0, this.n - 1) * this.n + clamp(Math.floor(x / c), 0, this.n - 1); }
  knows(x, y) { return this.known[this.cellOf(x, y)] === 1; }
  reveal(x, y, r) {
    const c = TREASURY.cell;
    for (let cy = Math.floor((y - r) / c); cy <= Math.floor((y + r) / c); cy++) for (let cx = Math.floor((x - r) / c); cx <= Math.floor((x + r) / c); cx++) {
      if (cx < 0 || cy < 0 || cx >= this.n || cy >= this.n) continue;
      if (Math.hypot((cx + .5) * c - x, (cy + .5) * c - y) > r + c * .7) continue;
      const i = cy * this.n + cx;
      if (!this.known[i]) { this.known[i] = 1; this.stats.explored++; }
    }
  }
  explored() { return this.known.reduce((s, v) => s + v, 0) / this.known.length; }

  // Tudo o que é de Caldrogo enxerga em volta; o prospector vai aonde ninguém foi.
  prospect() {
    const w = this.world, b = this.base, A = this.engine.commander.armies;
    for (const u of w.units) if (u.team === "rival" && !u.dead) this.reveal(u.x, u.y, TREASURY.sight);
    for (const a of b.workers) if (!a.dead) this.reveal(a.x, a.y, 7);
    // Achados grandes: Caldrogo conta por carta (o que ele REALMENTE descobriu).
    for (const c of this.engine.commander.strategy?.clusters || []) {
      if (c.type === "comida" || c.type === "madeira" || c.amount < 1500) continue;
      const key = c.type + ":" + Math.round(c.x / 8) + ":" + Math.round(c.y / 8);
      if (this.found.has(key)) continue;
      this.found.add(key);
      if (c.dHome > TREASURY.knownStart + 6 && this.world.time > 120) { this.stats.finds++; rivalEmit(w, "RIVAL_PROSPECCAO", { type: c.type, recurso: REGION_WORDS[c.type], quantidade: Math.round(c.amount), x: c.x, y: c.y, lugar: RESOURCE_PLACE[c.type] }); }
    }
    if (this.explored() > .85) return;
    // Escolhe o prospector: um batedor/cavaleiro da capital; sem cavalaria, um aldeão (se sobrar).
    let p = this.prospector;
    if (!p || p.dead || p.hp <= 0) {
      p = w.units.find(u => u.team === "rival" && !u.dead && UNIT_TYPES[u.type]?.mounted && !u.squad?.province && !A?.armyOf(u.squad));
      if (!p) { const home = b.workers.filter(a => !a.province && !a.caravan && !a.cargo && a.task !== "construir").sort((p, q) => (typeof jzBusyRank==="function"?jzBusyRank(q)-jzBusyRank(p):0)); p = home.length >= 16 ? home[home.length - 1] : null; if (p) p.prospecting = true; }
      this.prospector = p; if (p) { p.prospectTarget = null; if (p.squad) p.squad.prospecting = true; }
    }
    if (!p) return;
    const tgt = p.prospectTarget;
    const arrived = tgt && Math.hypot(p.x - tgt[0], p.y - tgt[1]) < 3;
    const stuck = p.motionStatus === "sem_caminho" || (p.isWorker ? p.state === "ocioso" : !p.order && !p.target);
    if (!tgt || arrived || this.knows(tgt[0], tgt[1]) || (stuck && w.time - (p.prospectAt || 0) > 6)) {
      const next = this.frontier(p);
      if (!next) return;
      p.prospectTarget = next; p.prospectAt = w.time;
      if (p.isWorker) { if (this.governors) this.governors.travel(p, next[0], next[1]); else b.move(p, next[0], next[1]); }
      else w.moveSquad(p.squad || { members: [p] }, next[0], next[1]);
    }
  }
  // Célula desconhecida mais perto do prospector (preferindo o centro do mapa, onde há disputa).
  frontier(p) {
    const c = TREASURY.cell, mid = SIZE / 2;
    let best = null, bestScore = Infinity;
    for (let i = 0; i < this.known.length; i++) {
      if (this.known[i]) continue;
      const x = (i % this.n + .5) * c, y = (Math.floor(i / this.n) + .5) * c;
      if (this.world.water?.wet?.[indexOfTile(Math.floor(x), Math.floor(y))]) { this.known[i] = 1; continue; }
      const score = Math.hypot(x - p.x, y - p.y) + Math.hypot(x - mid, y - mid) * .35;
      if (score < bestScore) { bestScore = score; best = [x, y]; }
    }
    return best && (this.engine.commander.armies?.passable(best[0], best[1]) || best);
  }

  // ---------- Orçamento e pedidos do Marechal ----------
  warShare() { return this.marshal?.hot() ? TREASURY.warShareHot : TREASURY.warShare; }
  spendable() { const b = this.base, keep = this.engine.war?.reserve() || {}; const out = {}; for (const k of TYPES) out[k] = Math.max(0, b.stock[k] - (keep[k] || 0)); return out; }

  // Pedido de tropas: "preciso de N soldados até tal hora". Responde com o que dá para pagar.
  request(plan, units) {
    const w = this.world, b = this.base, ai = this.engine.commander;
    const cost = SQUADS[ai.plan]?.cost || SQUADS.lanceiros.cost, per = SQUADS[ai.plan]?.count || 5;
    const squads = Math.ceil(units / per), total = {};
    for (const [k, v] of Object.entries(cost)) total[k] = v * squads;
    const can = this.spendable();
    const ratio = Math.min(1, ...Object.entries(total).map(([k, v]) => v ? can[k] / v : 1));
    const approved = Math.floor(squads * ratio);
    const msg = { plan, units, squads, approved, at: w.time };
    this.requests.push(msg);
    if (this.requests.length > 30) this.requests.shift();
    if (approved > 0) {
      this.stats.approved++;
      // Libera a Fortaleza para treinar acima do perfil e pede às vilas a parte delas.
      ai.politicsArmyBoost = Math.max(ai.politicsArmyBoost || 0, approved * per);
      for (const g of this.governors?.list || []) g.extraSoldiers = Math.max(g.extraSoldiers || 0, Math.min(10, Math.ceil(units / 4)));
    } else this.stats.denied++;
    // Exportação de guerra: vilas com sobra mandam carroça à Fortaleza.
    if (ratio < 1) this.export(total, can);
    this.governors?.post.send("Tesoureiro", "Marechal", "RESPOSTA_ORCAMENTO", { governador: "o Tesoureiro", provincia: "a Fortaleza", at: [b.hall.x + 2, b.hall.y + 2], plano: plan, aprovado: approved, pedido: squads });
    return approved;
  }

  export(total, can) {
    const G = this.governors;
    if (!G || this.world.time - (this.exportAt || -999) < 40) return;
    for (const [k, v] of Object.entries(total)) {
      const lack = v - can[k];
      if (lack <= 0) continue;
      const donor = G.list.filter(g => g.surplus()[k] > 80).sort((p, q) => q.surplus()[k] - p.surplus()[k])[0];
      if (!donor) continue;
      const amount = Math.round(Math.min(GOVERNORS.load, donor.surplus()[k], lack));
      if (G.caravans.send(donor, "capital", { [k]: amount }, "EXPORTACAO")) {
        this.exportAt = this.world.time; this.stats.exported += amount;
        G.post.send(donor.name, "capital", "TRIBUTO", { governador: donor.name, provincia: donor.province.name, at: [...donor.core], recursos: { [k]: amount }, total: amount });
        return;
      }
    }
  }

  // ---------- Detecção de falhas ----------
  diagnose() {
    const w = this.world, b = this.base, t = w.time, A = this.engine.commander.armies, G = this.governors;
    // 1. Unidades presas dentro da mata ou "sem caminho" há tempo demais.
    for (const u of w.units) {
      if (u.team !== "rival" || u.dead) continue;
      if (A?.rescue && w.blocked(Math.floor(u.x), Math.floor(u.y)) && A.rescue(u)) this.fix("unidade presa");
      else if (u.motionStatus === "sem_caminho" && !u.target) { u.order = null; u.motionStatus = "parado"; if (u.squad) u.squad.armyGoal = null; this.fix("sem caminho"); }
    }
    // 2. Obras sem construtor (capital e vilas).
    for (const s of b.buildings) {
      if (s.done || s.dead || b.buildersOf(s) > 0 || t - (s.placedAt ?? t) < 25) continue;
      const pool = s.province ? (G?.of(s.province)?.workers() || []) : b.workers.filter(a => !a.province && !a.caravan);
      const a = pool.filter(x => !x.cargo && x.task !== "construir").sort((p, q) => Math.hypot(p.x - s.x, p.y - s.y) - Math.hypot(q.x - s.x, q.y - s.y))[0];
      if (a && b.sendToBuild(a, s)) this.fix("obra parada");
    }
    // 3. Aldeões parados (o comandante e os governadores cuidam; aqui só o que escapou).
    const idle = b.workers.filter(a => a.state === "ocioso" && !a.trip && !a.caravan && !a.prospecting && t - (a.idleSince ?? (a.idleSince = t)) > 20);
    for (const a of b.workers) if (a.state !== "ocioso") a.idleSince = undefined;
    for (const a of idle.slice(0, 4)) {
      const node = b.nearestResource(["madeira", "comida", "pedra", "ouro"][Math.floor(Math.random() * 4)], a.x, a.y, 24) || b.nearestResource("madeira", a.x, a.y, 40);
      if (node && b.gather(a, node)) { a.idleSince = undefined; this.fix("aldeão parado"); }
    }
    // 4. Carroças travadas: reroteia.
    for (const c of G?.caravans.list || []) if (t - c.start > 150 && !c.rerouted) { c.rerouted = true; const [tx, ty] = G.caravans.where(c.to); G.travel(c.carrier, tx, ty); this.fix("carroça travada"); }
    // 5. Centro parado por falta de casa.
    if (b.hall.queue && b.populationBlocked && !b.buildings.some(s => s.kind === "casa" && !s.done && !s.province)) { if (this.engine.commander.build("casa")) this.fix("falta de casa"); }
    // 6. Vila sem comida e sem fazenda pronta: pede carroça de comida.
    for (const g of G?.list || []) {
      if (g.bank.comida < 30 && !g.buildings("fazenda").some(f => f.done) && b.stock.comida > 300 && t - (g.foodAskAt || -999) > 120) {
        g.foodAskAt = t;
        if (G.caravans.send("capital", g, { comida: 120 }, "SUBSIDIO")) this.fix("vila sem comida");
      }
    }
  }

  update(dt) {
    this.clock -= dt;
    if (this.clock > 0 || this.world.result) return;
    this.clock = TREASURY.tick;
    const t = this.world.time;
    if (t - this.prospectAt >= TREASURY.prospectEvery) { this.prospectAt = t; this.prospect(); }
    if (t - this.diagAt >= TREASURY.diagEvery) { this.diagAt = t; this.diagnose(); }
    this.share = this.warShare();
  }

  summary() { return { guerra: this.share, conhecido: +this.explored().toFixed(2), achados: this.stats.finds, falhas: this.stats.fixes, pedidos: this.requests.slice(-5) }; }
}

// ---------- Ligações ----------
(() => {
  // Os agrimensores só enxergam jazidas em terra já explorada.
  const survey = RivalStrategist.prototype.surveySteps;
  RivalStrategist.prototype.surveySteps = function* () {
    yield* survey.call(this);
    const T = this.world.ai?.politics?.treasurer;
    if (T) this.clusters = this.clusters.filter(c => T.knows(c.x, c.y));
  };
  // Cota extra de soldados pedida pelo Tesoureiro (guerra).
  const start = Village.prototype.startRival;
  Village.prototype.startRival = function (...args) {
    const rival = start.apply(this, args);
    const P = this.ai.politics;
    P.treasurer = new Treasurer(P);
    this.ai.treasurer = P.treasurer;
    const update = P.update.bind(P);
    P.update = dt => { update(dt); P.treasurer.update(dt); };
    return rival;
  };
})();

"use strict";
// =========================================================
// V28 — Motor político de Caldrogo · 7 · PLANEJADOR ECONÔMICO
// Cada base (a Fortaleza e cada vila) faz as próprias contas:
//   1. QUANTO precisa — de cada recurso, no horizonte de 5 minutos:
//      Fortaleza: próximo nível, exército de contenção, casas, compromissos
//      com as vilas (fundação, colonos) e uma reserva.
//      Vila: as obras que faltam, os soldados que faltam, os colonos que
//      faltam e a manutenção das fazendas.
//   2. ONDE buscar — as fontes de cada recurso perto dos pontos de entrega
//      DAQUELA base, e quanto ainda há nelas.
//   3. QUANTOS aldeões manter em cada recurso — renda por aldeão =
//      carga ÷ (tempo coletando + ida e volta até o ponto de entrega).
// Com as contas, o planejador:
//   • distribui os aldeões de cada base pelos recursos (alvos);
//   • MIGRA aldeões da Fortaleza para a vila cuja demanda subiu;
//   • manda CARAVANAS de quem sobra para quem falta (inclusive recurso que
//     uma base não tem como coletar);
//   • faz PROPOSTAS de vila: os agrimensores de Caldrogo somam as jazidas de cada
//     região do mapa, comparam com a demanda futura de todas as bases e
//     indicam onde fundar a próxima vila e quanta guarda ela precisa.
// Nada é inventado: são contas sobre recursos que existem no mapa e no tesouro.
// =========================================================
const PLAN = { every: 10, horizon: 300, reach: 22, migrateGap: 45, caravanGap: 40, reportEvery: 180, regionJoin: 12 };
const REGION_WORDS = { madeira: "de madeira", pedra: "de pedra", ouro: "de ouro", comida: "de comida" };

class BaseEconomy {
  constructor(planner, gov = null) { this.planner = planner; this.gov = gov; this.kind = gov ? "vila" : "capital"; this.last = null; }
  get base() { return this.planner.base; }
  get name() { return this.gov ? this.gov.province.name : "Fortaleza de Ferro"; }
  center() { const b = this.base; return this.gov ? this.gov.core : [b.hall.x + 2, b.hall.y + 2]; }
  workers() { const b = this.base; return this.gov ? this.gov.workers() : b.workers.filter(a => !a.province && !a.caravan && !a.dead && !a.campaign); }
  stock() { return this.gov ? this.gov.bank : this.base.stock; }
  drops(type) {
    const b = this.base;
    if (this.gov) return this.gov.buildings().filter(s => s.done && BUILDINGS[s.kind].dropsite?.includes(type)).map(s => [s.x + s.size / 2, s.y + s.size / 2]);
    const out = [[b.hall.x + 2, b.hall.y + 2]];
    for (const s of b.buildings) if (s.done && !s.dead && !s.province && BUILDINGS[s.kind].dropsite?.includes(type)) out.push([s.x + s.size / 2, s.y + s.size / 2]);
    return out;
  }

  // ---------- 1. Quanto precisa ----------
  needs() {
    const b = this.base, need = { madeira: 0, pedra: 0, ouro: 0, comida: 0 }, add = (cost, k = 1) => { for (const [t, v] of Object.entries(cost)) need[t] += v * k; };
    if (this.gov) {
      const g = this.gov, have = kind => g.buildings(kind).length;
      const camp = CAMP_FOR[g.t.type];
      if (camp && !have(camp)) add(BUILDINGS[camp].cost);
      if (g.t.type !== "madeira" && !have("madeireira")) add(BUILDINGS.madeireira.cost);
      add(HOUSE.cost, Math.max(0, g.housesNeeded() - have("casa")));
      if (!have("moinho")) add(BUILDINGS.moinho.cost);
      add(BUILDINGS.fazenda.cost, Math.max(0, GOVERNORS.farms - have("fazenda")));
      if (!have("quartel")) add(BUILDINGS.quartel.cost);
      if (!have("torre")) add(b.buildingCost("torre"));
      add(SQUADS.lanceiros.cost, Math.ceil(Math.max(0, (g.armyGoal ? g.armyGoal() : GOVERNORS.armyGoal) - g.soldiers()) / 5)); // V44: vocação
      need.comida += b.trainingCost().comida * Math.max(0, g.workerGoal() - g.workers().length);
      need.madeira += FARM.reseed.madeira * have("fazenda") * .5;
    } else {
      const P = this.planner.engine, ai = P.commander;
      if (b.nextLevel) add(b.nextLevel.cost);
      const mix = SQUADS[ai.plan]?.cost || { comida: 120, madeira: 80, ouro: 60 }, mixTotal = Object.values(mix).reduce((s, v) => s + v, 0) || 1;
      for (const [k, v] of Object.entries(mix)) need[k] += (P.plan?.cost || 600) * v / mixTotal;
      if (b.population + 6 >= b.popCap) add(HOUSE.cost, 2);
      add({ comida: 200, madeira: 200, ouro: 100, pedra: 100 }); // reserva
      // Compromissos com as vilas: fundação da próxima e colonos pagos pela Fortaleza.
      const proposal = this.planner.proposals[0];
      if (proposal) add({ madeira: 250, comida: 100 });
      if (P.focus) need.comida += b.trainingCost().comida * 4;
    }
    return need;
  }

  // ---------- 2. Onde buscar ----------
  sources(type) {
    const b = this.base, drops = this.drops(type), [cx, cy] = this.center();
    if (!drops.length) return { amount: 0, trip: Infinity, nodes: [] };
    if (type === "comida") {
      const farms = this.gov ? this.gov.buildings("fazenda").filter(f => f.done) : this.base.buildings.filter(f => f.kind === "fazenda" && f.done && !f.dead && !f.province);
      if (farms.length) return { amount: farms.length * BUILDINGS.fazenda.food, trip: 3, nodes: [], farms: farms.length };
    }
    const nodes = [];
    for (const [dx, dy] of drops) for (const n of b.nodes.inTiles ? b.nodes.inTiles(dx - PLAN.reach, dy - PLAN.reach, dx + PLAN.reach, dy + PLAN.reach) : b.nodes.values()) {
      if (n.type !== type || n.amount <= 0 || Math.hypot(n.x - cx, n.y - cy) > PLAN.reach * 1.6) continue;
      const d = Math.hypot(n.x - dx, n.y - dy);
      if (d < PLAN.reach) nodes.push({ n, d });
    }
    if (!nodes.length) return { amount: 0, trip: Infinity, nodes: [] };
    nodes.sort((p, q) => p.d - q.d);
    const near = nodes.slice(0, 8);
    const amount = nodes.reduce((s, x) => s + x.n.amount, 0);
    return { amount, trip: near.reduce((s, x) => s + x.d, 0) / near.length, nodes: near.map(x => x.n) };
  }

  // ---------- 3. Renda por aldeão e quantos manter ----------
  perWorker(type, src) {
    if (!src.amount) return 0;
    const rate = type === "comida" && src.farms ? FARM.rate : RESOURCE[type].rate;
    const cap = this.base.carryCapacity(type);
    return cap / (cap / rate + 2 * src.trip / WORKER.speed);
  }

  plan() {
    const H = PLAN.horizon, stock = this.stock(), need = this.needs(), out = { need, deficit: {}, perWorker: {}, targets: {}, unmet: {}, sources: {} };
    const ws = this.workers(), current = { madeira: 0, pedra: 0, ouro: 0, comida: 0 };
    for (const a of ws) { const t = a.task === "cultivar" ? "comida" : a.task === "coletar" ? a.target?.type : null; if (t) current[t]++; }
    let required = 0;
    for (const t of TYPES) {
      const src = this.sources(t), pw = this.perWorker(t, src);
      const deficit = Math.max(0, need[t] - stock[t]);
      out.deficit[t] = Math.round(deficit); out.perWorker[t] = +pw.toFixed(3); out.sources[t] = Math.round(src.amount);
      let n = pw > 0 ? Math.ceil(Math.min(deficit, src.amount) / H / pw) : 0;
      if (type_isFarm(t, src)) n = Math.min(n, src.farms);
      out.targets[t] = n; required += n;
      out.unmet[t] = pw > 0 ? Math.max(0, Math.round(deficit - src.amount)) : Math.round(deficit);
    }
    // Sem demanda declarada, os aldeões seguem a riqueza da base (ninguém fica parado).
    if (!required && ws.length) { const main = this.gov ? this.gov.t.type : "madeira"; out.targets[main] = ws.length; required = ws.length; }
    out.current = current; out.required = required; out.workers = ws.length;
    this.last = out;
    return out;
  }

  // Recurso com maior falta de aldeões (para quem está ocioso).
  pick(deliverable = () => true) {
    const p = this.last;
    if (!p) return null;
    return TYPES.filter(t => deliverable(t)).sort((a, b) => (p.targets[b] - p.current[b]) - (p.targets[a] - p.current[a]))[0] || null;
  }
}
const type_isFarm = (t, src) => t === "comida" && Boolean(src.farms);

class EconomicPlanner {
  constructor(engine) {
    this.engine = engine; this.world = engine.world; this.base = engine.base;
    this.capital = new BaseEconomy(this); this.villages = new Map();
    this.proposals = []; this.clock = 3; this.migrateAt = -999; this.caravanAt = -999; this.reportAt = 0;
    this.stats = { plans: 0, migrated: 0, caravans: 0, proposals: 0, reports: 0 };
  }
  get governors() { return this.engine.governors; }
  economies() {
    const G = this.governors, list = [this.capital];
    for (const g of G?.list || []) { if (!this.villages.has(g)) this.villages.set(g, new BaseEconomy(this, g)); list.push(this.villages.get(g)); }
    for (const g of [...this.villages.keys()]) if (!G?.list.includes(g)) this.villages.delete(g);
    return list;
  }
  of(g) { return g ? this.villages.get(g) : this.capital; }

  update(dt) {
    this.clock -= dt;
    if (this.clock > 0 || this.world.result) return;
    this.clock = PLAN.every;
    this.stats.plans++;
    for (const e of this.economies()) e.plan();
    this.propose();
    this.migrate();
    this.ship();
    this.report();
  }

  // ---------- Migração: aldeões da Fortaleza para a vila cuja demanda subiu ----------
  migrate() {
    const w = this.world, G = this.governors, b = this.base;
    if (!G || w.time - this.migrateAt < PLAN.migrateGap) return;
    const cap = this.capital.last;
    if (!cap) return;
    const spare = cap.workers - Math.max(cap.required, 12);
    if (spare < 2) return;
    let best = null, bestShort = 1;
    for (const [g, e] of this.villages) {
      const p = e.last;
      if (!p) continue;
      const pending = G.pendingColonists(g) + b.workers.filter(a => a.province === g.t && a.trip).length;
      const short = Math.min(g.workerGoal(), p.required + 2) - p.workers - pending;
      if (short > bestShort) { bestShort = short; best = g; }
    }
    if (!best) return;
    const n = Math.min(bestShort, spare - 1, 4);
    const movers = this.capital.workers().filter(a => !a.cargo && a.task !== "construir").sort((p, q) => typeof jzBusyRank === "function" ? jzBusyRank(q) - jzBusyRank(p) : 0).slice(-n);
    if (!movers.length) return;
    for (const a of movers) { a.province = best.t; b.clear(a); G.travel(a, ...best.core); best.stats.colonists++; }
    this.migrateAt = w.time; this.stats.migrated += movers.length;
    rivalEmit(w, "RIVAL_MIGRACAO", { provincia: best.province.name, governador: best.name, n: movers.length, x: best.core[0], y: best.core[1] });
  }

  // ---------- Caravanas: de quem sobra para quem falta ----------
  ship() {
    const w = this.world, G = this.governors;
    if (!G || w.time - this.caravanAt < PLAN.caravanGap) return;
    const ends = this.economies();
    for (const t of TYPES) {
      const pending = new Map();
      for (const c of G.caravans.list) if (!c.returning) pending.set(c.to, (pending.get(c.to) || 0) + (c.load[t] || 0));
      const receivers = ends.filter(e => e.last && (e.last.unmet[t] > 0 || e.last.perWorker[t] === 0))
        .map(e => ({ e, deficit: e.last.deficit[t] - (pending.get(e.gov || "capital") || 0) }))
        .filter(entry => entry.deficit > 80).sort((a, b) => b.deficit - a.deficit);
      if (!receivers.length) continue;
      const { e: to, deficit } = receivers[0];
      const donor = ends.filter(e => e !== to && e.last)
        .map(e => ({ e, spare: e.stock()[t] - Math.max(e.last.need[t], e.gov ? 0 : this.engine.state?.locked(t) || 0) }))
        .filter(x => x.spare > 150).sort((a, b) => b.spare - a.spare)[0];
      if (!donor) continue;
      const amount = Math.round(Math.min(GOVERNORS.load, donor.spare - 50, deficit));
      const from = donor.e.gov || "capital", dest = to.gov || "capital";
      if (amount < 40 || !G.caravans.send(from, dest, { [t]: amount }, "PLANO")) continue;
      this.caravanAt = w.time; this.stats.caravans++;
      G.post.send(donor.e.gov ? donor.e.gov.name : "Lorde Caldrogo", to.gov ? to.gov.name : "Lorde Caldrogo", "TROCA", { governador: donor.e.gov ? donor.e.gov.name : "Lorde Caldrogo", provincia: donor.e.name, para: to.name, at: donor.e.center(), recursos: { [t]: amount } });
      return;
    }
  }

  // ---------- Propostas de vila: agrimensores somam as jazidas por região ----------
  regions() {
    const eco = this.engine.commander.strategy, out = [];
    for (const c of eco?.clusters || []) {
      if (c.type === "comida") continue;
      const r = out.find(r => r.type === c.type && Math.hypot(r.x - c.x, r.y - c.y) < PLAN.regionJoin);
      if (r) { const k = r.amount + c.amount; r.x = (r.x * r.amount + c.x * c.amount) / k; r.y = (r.y * r.amount + c.y * c.amount) / k; r.amount = k; r.nodes = r.nodes.concat(c.nodes); r.dHome = Math.min(r.dHome, c.dHome); r.dPlayer = Math.min(r.dPlayer, c.dPlayer); }
      else out.push({ type: c.type, x: c.x, y: c.y, amount: c.amount, nodes: [...c.nodes], dHome: c.dHome, dPlayer: c.dPlayer });
    }
    return out;
  }

  propose() {
    const w = this.world, E = this.engine, inf = E.influence, exp = E.commander.expansion;
    // Demanda futura total de cada recurso (todas as bases) — o que as vilas vão precisar.
    const demand = { madeira: 0, pedra: 0, ouro: 0, comida: 0 };
    for (const e of this.economies()) if (e.last) for (const t of TYPES) demand[t] += e.last.deficit[t] + e.last.unmet[t];
    const maxDemand = Math.max(1, ...Object.values(demand));
    const taken = r => (exp?.territories || []).some(t => (t.state === "held" || t.state === "reivindicando" || w.time - (t.closedAt || 0) < 300) && Math.hypot(t.x - r.x, t.y - r.y) < 18);
    const list = [];
    for (const r of this.regions()) {
      if (taken(r) || r.dHome < STRATEGY.nearHome || r.dHome > 85 || r.amount < 1200) continue;
      const enemy = inf.at(inf.enemy, r.x, r.y), control = inf.at(inf.control, r.x, r.y);
      const guard = Math.max(5, Math.ceil(enemy * 1.3 / 1.2));
      const considerations = [
        CURVES.linear(r.amount / 4000, 1, .1),                // o quanto há para tirar
        CURVES.linear(demand[r.type] / maxDemand, .8, .2),    // o quanto as bases vão precisar disso
        CURVES.inverse(r.dHome / 100),                        // longe, mas não demais
        CURVES.logistic(control, -5, .45),                    // dá para proteger?
        CURVES.inverse(guard / 30)                            // guarda que custa
      ];
      list.push({ ...r, guard, demand: Math.round(demand[r.type]), score: utilityScore(considerations), considerations });
    }
    list.sort((p, q) => q.score - p.score);
    this.proposals = list.slice(0, 4);
    this.stats.proposals = this.proposals.length;
  }

  // ---------- Relatório dos governadores à Fortaleza (pode ser interceptado) ----------
  report() {
    const w = this.world, G = this.governors;
    if (!G || w.time - this.reportAt < PLAN.reportEvery) return;
    this.reportAt = w.time;
    for (const [g, e] of this.villages) {
      const p = e.last;
      if (!p) continue;
      this.stats.reports++;
      G.post.send(g.name, "capital", "RELATORIO_ECONOMICO", { governador: g.name, provincia: g.province.name, at: [...g.core], plano: { aldeoes: p.workers, precisa: p.required, alvos: p.targets, falta: p.deficit } });
    }
  }

  summary() {
    return this.economies().map(e => ({ base: e.name, aldeoes: e.last?.workers, precisa: e.last?.required, alvos: e.last?.targets, atuais: e.last?.current, falta: e.last?.deficit, renda: e.last?.perWorker }));
  }
}

// ---------- Ligações ----------
(() => {
  // A vila distribui os ociosos e rebalanceia pelos alvos do planejador.
  const manage = ProvincialGovernor.prototype.manageWorkers;
  ProvincialGovernor.prototype.wantedType = function () {
    const e = this.office.engine.planner?.of(this);
    const t = e?.pick(type => this.canDeliver(type));
    return t || this.t.type;
  };
  ProvincialGovernor.prototype.manageWorkers = function () {
    manage.call(this);
    const e = this.office.engine.planner?.of(this), p = e?.last, b = this.base;
    if (!p || this.office.world.time - (this.rebalanceAt || 0) < 8) return;
    this.rebalanceAt = this.office.world.time;
    // Um por vez: de onde sobra (atual > alvo+1) para onde falta.
    const over = TYPES.find(t => t !== "comida" && p.current[t] > p.targets[t] + 1);
    const under = TYPES.filter(t => p.targets[t] > p.current[t] && this.canDeliver(t)).sort((a, c) => (p.targets[c] - p.current[c]) - (p.targets[a] - p.current[a]))[0];
    if (!over || !under || over === under) return;
    const a = this.workers().find(x => x.task === "coletar" && x.target?.type === over && !x.cargo && !x.caravan);
    const node = this.sourceOf(under);
    if (a && node && b.gather(a, node)) { p.current[over]--; p.current[under]++; }
  };
  // A escolha da próxima província usa as propostas dos agrimensores.
  const options = ProvinceOffice.prototype.options;
  ProvinceOffice.prototype.options = function (exp) {
    const base = options.call(this, exp), planner = this.engine.planner;
    if (!planner?.proposals.length) return base;
    for (const o of base) {
      const prop = planner.proposals.find(p => p.type === o.cluster.type && Math.hypot(p.x - o.cluster.x, p.y - o.cluster.y) < PLAN.regionJoin);
      if (prop) { o.considerations.push(.6 + prop.score * .8); o.proposal = prop; }
      else o.considerations.push(.35);
    }
    return base;
  };
  const start = Village.prototype.startRival;
  Village.prototype.startRival = function (...args) {
    const rival = start.apply(this, args);
    const P = this.ai.politics;
    P.planner = new EconomicPlanner(P);
    const update = P.update.bind(P);
    P.update = dt => { update(dt); P.planner.update(dt); };
    return rival;
  };
})();

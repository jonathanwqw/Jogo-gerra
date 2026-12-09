"use strict";
// =========================================================
// V35 — Motor político de Caldrogo · 11 · PLANO DE ESTADO
// O que faltava para Caldrogo pensar como um Estado de verdade:
//   1. RESERVA DE CONTENÇÃO — um exército fixo na Fortaleza (5 → 15 soldados,
//      conforme o nível do Centro). Não sai em ataque, não vira guarda de vila,
//      não entra no grande exército. Só defende a capital.
//   2. PLANO DE CONTINGÊNCIA — planos B escritos de antemão, com gatilho:
//        CERCO       — o rei chega na Fortaleza com mais força que a guarda:
//                      cancela a marcha, chama tropas e vilas, abre o cofre;
//        COLAPSO     — poucos aldeões na capital: abre o celeiro e treina;
//        RECONSTRUÇÃO— o exército morreu numa campanha: abre o cofre e recruta.
//   3. DINHEIRO GUARDADO (cofre de ouro) e 4. RECURSO GUARDADO (celeiro de
//      comida, madeira e pedra) — uma parte do tesouro REAL fica trancada.
//      Só os planos de contingência abrem. A melhoria do Centro, as casas e o
//      replantio das fazendas não esbarram no cofre (senão a economia trava).
//   5. PLANO DE EXPANSÃO — fila de onde fundar as próximas vilas, com prazo;
//      a Fortaleza corre até o nível 3 (quando vilas são possíveis) e, até ter
//      2 vilas, a fundação vem antes do grande ataque.
// Bônus de partida: Caldrogo começa com +250 de cada recurso (o rei, com o normal).
// Nada é inventado depois disso: tudo sai do que os aldeões coletam.
// =========================================================
const STATE_PLAN = {
  tick: 3, startBonus: 500, // V37: Caldrogo começa com +500 de cada recurso
  contain: { size: [0, 5, 5, 10, 12, 15], radius: 18, front: 7 },
  vault: { ouro: [0, 120, 160, 250, 350, 500] },
  granary: { comida: [0, 120, 150, 250, 300, 400], madeira: [0, 100, 150, 200, 300, 400], pedra: [0, 60, 100, 150, 200, 300] },
  lockShare: .75, storageShare: .3,
  expansion: { firstAt: 240, gap: 75, holdWarUntil: 1800, villagesFirst: 2, refresh: 30, landFactor: 1.5 },
  contingency: { range: 20, ratio: 1.1, hallHp: .7, calm: 25, collapseWorkers: 6, armyLost: 6, cooldown: 240 }
};

class StatePlan {
  constructor(engine) {
    this.engine = engine; this.world = engine.world; this.base = engine.base; this.commander = engine.commander;
    this.clock = 1;
    this.containment = { army: null, target: 0, announced: false };
    this.contingency = { active: null, since: 0, calmAt: 0, last: {}, history: [] };
    this.expansion = { queue: [], refreshedAt: -999, announced: false };
    this.vaultAnnounced = 0;
    this.lastLaunches = 0;
    this.stats = { contained: 0, released: 0, contingencies: {}, recalls: 0, lockedPeak: 0 };
  }
  get A() { return this.commander.armies; }
  get marshal() { return this.engine.marshal; }
  get level() { return this.base.hall.level; }

  // ---------- 3 e 4: cofre e celeiro ----------
  savingsTarget(k) {
    const l = Math.min(5, this.level), b = this.base;
    const table = k === "ouro" ? STATE_PLAN.vault.ouro : STATE_PLAN.granary[k];
    return table ? Math.min(table[l], b.level.storage * STATE_PLAN.storageShare) : 0;
  }
  // Quanto está trancado agora (contingência aberta: nada).
  locked(k) {
    if (this.contingency.active) return 0;
    return Math.min(this.savingsTarget(k), this.base.stock[k] * STATE_PLAN.lockShare);
  }
  lockedAll() { const out = {}; for (const k of TYPES) out[k] = Math.round(this.locked(k)); return out; }
  exempt(cost) {
    const b = this.base;
    return cost === b.nextLevel?.cost || cost === HOUSE.cost || (typeof FARM !== "undefined" && cost === FARM.reseed);
  }

  // ---------- 1: reserva de contenção ----------
  station() {
    const w = this.world, b = this.base, [hx, hy] = [b.hall.x + 2, b.hall.y + 2], [px, py] = [w.hall.x + 2, w.hall.y + 2];
    const d = Math.hypot(px - hx, py - hy) || 1, f = STATE_PLAN.contain.front;
    return this.A?.passable(hx + (px - hx) / d * f, hy + (py - hy) / d * f) || [hx, hy];
  }
  containTarget() {
    const b = this.base;
    if (!b.buildings.some(s => s.kind === "quartel" && s.done && !s.dead && !s.province)) return 0;
    const size = STATE_PLAN.contain.size[Math.min(5, this.level)];
    // Até as primeiras vilas nascerem, a guarda de casa fica no mínimo (as tropas vão fundar vilas).
    return this.villages() < STATE_PLAN.expansion.villagesFirst ? Math.min(5, size) : size;
  }
  containSize() { const a = this.containment.army; return a && !a.dead ? this.A.members(a).length : 0; }
  tendContainment() {
    const A = this.A, C = this.containment;
    if (!A) return;
    if (C.army && (C.army.dead || !A.armies.includes(C.army))) C.army = null;
    C.target = this.containTarget();
    let have = this.containSize();
    if (have < C.target) {
      // Tropas livres de casa (nunca as que estão juntando a massa, guardando vila ou explorando).
      const [hx, hy] = [this.base.hall.x + 2, this.base.hall.y + 2];
      const pool = A.freeSquads().filter(s => !s.prospecting && !s.expansionReserve && !s.massing && !s.escorting && Math.hypot(...this.world.squadCenter(s).map((v, i) => v - [hx, hy][i])) < 40);
      for (const s of pool) {
        if (have >= C.target) break;
        if (!C.army) { C.army = A.form([s], "guarnicao", { station: this.station(), containment: true, guardRadius: STATE_PLAN.contain.radius, chase: STATE_PLAN.contain.radius + 6 }); if (C.army) C.army.name = "Guarda da Fortaleza"; }
        else C.army.squads.add(s);
        s.mustered = false; s.containment = true;
        have += s.members.filter(u => !u.dead).length; this.stats.contained++;
      }
      if (C.army && !C.announced && have >= Math.min(5, C.target)) { C.announced = true; rivalEmit(this.world, "RIVAL_RESERVA_CONTENCAO", { tropas: have, meta: C.target, x: C.army.station[0], y: C.army.station[1] }); }
    } else if (C.army && have > C.target + 6) {
      // Sobra (o nível caiu ou a reserva inchou): devolve o menor esquadrão.
      const s = [...C.army.squads].sort((p, q) => p.members.length - q.members.length)[0];
      if (s) { C.army.squads.delete(s); s.containment = false; this.stats.released++; }
    }
    if (C.army) C.army.station = this.station();
  }

  // ---------- 2: plano de contingência ----------
  homeThreat() {
    const w = this.world, b = this.base, [hx, hy] = [b.hall.x + 2, b.hall.y + 2], R = STATE_PLAN.contingency.range;
    const enemies = w.units.filter(u => u.team === "jogador" && !u.dead && !u.isWorker && Math.hypot(u.x - hx, u.y - hy) < R);
    const mine = w.units.filter(u => u.team === "rival" && !u.dead && Math.hypot(u.x - hx, u.y - hy) < R + 6);
    const power = this.A?.power || (l => l.length * 10);
    return { enemies, mine, enemyPower: power.call(this.A, enemies), myPower: power.call(this.A, mine) };
  }
  start(kind, data = {}) {
    const C = this.contingency, t = this.world.time;
    if (C.active === kind) return;
    if (!C.active && t - (C.last[kind] ?? -999) < STATE_PLAN.contingency.cooldown && kind !== "cerco") return;
    C.active = kind; C.since = t; C.calmAt = t; C.last[kind] = t;
    C.history.push({ kind, at: Math.round(t) });
    this.stats.contingencies[kind] = (this.stats.contingencies[kind] || 0) + 1;
    const b = this.base;
    rivalEmit(this.world, { cerco: "RIVAL_CONTINGENCIA_CERCO", colapso: "RIVAL_CONTINGENCIA_COLAPSO", reconstrucao: "RIVAL_CONTINGENCIA_EXERCITO" }[kind], { x: b.hall.x + 2, y: b.hall.y + 2, ...data });
  }
  stop() { this.contingency.active = null; }

  tendContingency() {
    const w = this.world, t = w.time, C = this.contingency, b = this.base, K = STATE_PLAN.contingency;
    const th = this.homeThreat();
    const hallHurt = b.hall.hp < b.hall.maxHp * K.hallHp;
    const siege = th.enemies.length >= 3 && (th.enemyPower > th.myPower * K.ratio || (hallHurt && th.enemies.length));
    const workers = b.workers.filter(a => !a.dead && !a.province && !a.caravan).length;
    const soldiers = w.units.filter(u => u.team === "rival" && !u.dead).length;
    const M = this.marshal, launches = M?.huge?.launches || 0;
    const campaignOver = launches > this.lastLaunches && M?.huge?.state === "juntar";
    if (campaignOver) this.lastLaunches = launches;

    // Prioridade: cerco > colapso > reconstrução.
    if (siege) this.start("cerco", { inimigos: th.enemies.length, tropas: th.mine.length });
    else if (!C.active && t > 300 && workers < K.collapseWorkers) this.start("colapso", { aldeoes: workers });
    else if (!C.active && campaignOver && soldiers < K.armyLost) this.start("reconstrucao", { tropas: soldiers });

    if (C.active === "cerco") {
      if (th.enemies.length) C.calmAt = t;
      this.recall(th);
      if (t - C.calmAt > K.calm) this.stop();
    } else if (C.active === "colapso") {
      // Celeiro aberto: comida vira aldeão.
      while (b.hall.queue < 3 && b.canPay(b.trainingCost()) && b.population < b.popCap && !b.hall.upgrading) { const q = b.hall.queue; b.train(); if (b.hall.queue === q) break; }
      if (workers >= K.collapseWorkers + 4 || t - C.since > 240) this.stop();
    } else if (C.active === "reconstrucao") {
      const ai = this.commander;
      ai.politicsArmyBoost = Math.max(ai.politicsArmyBoost || 0, 10);
      if (soldiers >= 12 || t - C.since > 300) this.stop();
    }
  }
  // Cerco: cancela a marcha, chama as tropas da capital e o excedente das vilas.
  recall(th) {
    const w = this.world, t = w.time, A = this.A, M = this.marshal;
    if (!th.enemies.length) return;
    const [hx, hy] = [this.base.hall.x + 2, this.base.hall.y + 2];
    const target = th.enemies.slice().sort((p, q) => Math.hypot(p.x - hx, p.y - hy) - Math.hypot(q.x - hx, q.y - hy))[0];
    if (M?.huge && (M.huge.state === "reunir" || M.huge.state === "marchar")) {
      const a = M.huge.army;
      if (a && !a.dead) A.dissolve(a);
      for (const s of w.squads) if (s.massing) { s.massing = false; s.mustered = false; }
      M.huge.state = "juntar"; M.huge.since = t; M.huge.army = null;
      this.engine.war?.setPhase("recompor", { campanha: M.huge.launches });
      this.stats.recalls++;
    }
    const spare = M?.villageSpare ? M.villageSpare() : [];
    const free = A ? A.freeSquads() : [];
    for (const s of [...free, ...spare]) {
      if (s.recallAt && t - s.recallAt < 8) continue;
      const old = A?.armyOf(s); if (old && !old.containment) old.squads.delete(s);
      s.province = null; s.recallAt = t;
      w.attackWith(s, target);
    }
  }

  // ---------- 5: plano de expansão ----------
  villages() { return this.engine.governors?.list.length || 0; }
  holdsWar() {
    const E = STATE_PLAN.expansion;
    return this.world.time < E.holdWarUntil && this.level >= CAMP_BONUS.minLevel && this.villages() < E.villagesFirst && this.expansion.queue.length > 0;
  }
  // Corrida ao nível 3: com o custo na mão, o Centro para de treinar aldeões e melhora.
  rushUpgrade() {
    const b = this.base;
    if (!b.nextLevel || b.hall.upgrading || b.hall.level >= CAMP_BONUS.minLevel) return false;
    const home = b.workers.filter(a => !a.dead && !a.province && !a.caravan).length;
    return home >= 6 && b.canPay(b.nextLevel.cost);
  }
  upgradeAt(level) { return level < CAMP_BONUS.minLevel ? level * 110 : level * 360; }
  tendExpansion() {
    const w = this.world, t = w.time, X = this.expansion, P = this.engine.planner;
    if (t - X.refreshedAt < STATE_PLAN.expansion.refresh) return;
    X.refreshedAt = t;
    const taken = r => (this.commander.expansion?.territories || []).some(tt => (tt.state === "held" || tt.state === "reivindicando") && Math.hypot(tt.x - r.x, tt.y - r.y) < EXPANSION.radius * 1.6);
    const list = (P?.proposals || []).filter(r => !taken(r));
    const gap = STATE_PLAN.expansion.gap, next = Math.max(t, this.commander.expansion?.nextAt || 0, PROVINCE.firstAt);
    const ready = this.level >= CAMP_BONUS.minLevel;
    X.queue = list.slice(0, 3).map((r, i) => ({ type: r.type, x: Math.round(r.x), y: Math.round(r.y), quantidade: Math.round(r.amount), guarda: r.guard, prazo: ready ? Math.round(next + i * gap) : "nv" + CAMP_BONUS.minLevel }));
    if (!X.announced && X.queue.length && this.level >= 2) {
      X.announced = true;
      const q = X.queue[0];
      rivalEmit(w, "RIVAL_PLANO_EXPANSAO", { n: X.queue.length, lugar: RESOURCE_PLACE[q.type], recurso: REGION_WORDS[q.type], quantidade: q.quantidade, x: q.x, y: q.y });
    }
  }

  update(dt) {
    this.clock -= dt;
    if (this.clock > 0 || this.world.result) return;
    this.clock = STATE_PLAN.tick;
    this.tendContainment();
    this.tendContingency();
    this.tendExpansion();
    this.balanceGranary();
    // Cofre cheio no nível atual: Caldrogo avisa (uma vez por nível).
    const gold = this.savingsTarget("ouro");
    if (gold > 0 && this.locked("ouro") >= gold && this.vaultAnnounced < this.level && this.world.time > 200) {
      this.vaultAnnounced = this.level;
      rivalEmit(this.world, "RIVAL_COFRE", { valor: Math.round(gold), quantidade: Math.round(Object.values(this.lockedAll()).reduce((s, v) => s + v, 0)) });
    }
    const sum = Object.values(this.lockedAll()).reduce((s, v) => s + v, 0);
    this.stats.lockedPeak = Math.max(this.stats.lockedPeak, sum);
  }

  // Celeiro vazio com madeira sobrando: madeira vira fazenda (comida que se renova).
  balanceGranary() {
    const b = this.base, t = this.world.time;
    this.staffFarms();
    if (t - (this.farmAt || -999) < 20 || b.stock.comida > 200 || b.stock.madeira < 300) return;
    if (!b.buildings.some(s => s.kind === "moinho" && s.done && !s.province)) return;
    const home = b.workers.filter(a => !a.dead && !a.province && !a.caravan).length;
    const farms = b.buildings.filter(s => s.kind === "fazenda" && !s.dead && !s.province).length;
    if (farms >= Math.ceil(home / 2.5)) return;
    this.farmAt = t;
    if (this.commander.build?.("fazenda")) this.stats.farms = (this.stats.farms || 0) + 1;
  }

  // Fazenda pronta sem lavrador: tira um aldeão do recurso que mais sobra (só pegava ocioso, e nunca havia).
  staffFarms() {
    const b = this.base;
    if (b.stock.comida > 600) return;
    const cap = b.workers.filter(a => !a.dead && !a.province && !a.caravan && !a.prospecting && !a.campaign);
    const gatherers = t => cap.filter(a => a.task === "coletar" && a.target?.type === t && !a.cargo);
    let moved = 0;
    for (const farm of b.buildings) {
      if (moved >= 2) break;
      if (farm.kind !== "fazenda" || !farm.done || farm.dead || farm.province || farm.exhausted || (farm.farmer && !farm.farmer.dead && farm.farmer.target === farm)) continue;
      const donor = ["ouro", "pedra", "madeira"].filter(t => gatherers(t).length > (t === "madeira" ? 4 : 1)).sort((p, q) => b.stock[q] - b.stock[p])[0];
      if (!donor) break;
      const a = gatherers(donor).sort((p, q) => (typeof jzBusyRank==="function"?jzBusyRank(p)-jzBusyRank(q):0) || distanceSq(p.x, p.y, farm.x + 1.5, farm.y + 1.5) - distanceSq(q.x, q.y, farm.x + 1.5, farm.y + 1.5))[0];
      if (a && b.assignFarm(a, farm)) { moved++; this.stats.farmers = (this.stats.farmers || 0) + 1; }
    }
  }

  summary() {
    return {
      contencao: { tropas: this.containSize(), meta: this.containment.target },
      contingencia: this.contingency.active || "nenhuma", planosB: ["cerco", "colapso", "reconstrucao"],
      historico: this.contingency.history.slice(-4).map(h => h.kind + "@" + h.at),
      guardado: this.lockedAll(),
      expansao: this.expansion.queue.map(q => q.type + "@" + q.x + "," + q.y + " t" + q.prazo), vilas: this.villages()
    };
  }
}

// ---------- Ligações ----------
(() => {
  // Ritmo de expansão: primeiras vilas mais cedo, uma atrás da outra.
  PROVINCE.firstAt = STATE_PLAN.expansion.firstAt;
  PROVINCE.gap = STATE_PLAN.expansion.gap;
  EXPANSION.firstAt = STATE_PLAN.expansion.firstAt;
  LAND.factor = STATE_PLAN.expansion.landFactor;

  // Mais vagas de vila: nível 3 → 2 vilas, 4 → 3, 5 → 4 (+ doutrina/foco), até 5.
  const maxP = ProvinceOffice.prototype.maxProvinces;
  ProvinceOffice.prototype.maxProvinces = function () {
    const base = maxP.call(this);
    if (!base) return 0;
    return Math.min(5, base + 1);
  };

  // Cofre e celeiro: o rival não gasta o que está trancado (exceto melhoria, casa e replantio).
  const canPay = Village.prototype.canPay;
  Village.prototype.canPay = function (cost) {
    const S = this.statePlan;
    if (!S || this.team !== "rival" || this._villageSpending || S.exempt(cost)) return canPay.call(this, cost);
    return Object.entries(cost).every(([k, v]) => this.stock[k] - S.locked(k) >= v);
  };
  // Obra de vila é paga pelo banco da vila: o cofre da capital não entra na conta.
  const spend = ProvincialGovernor.prototype.spend;
  ProvincialGovernor.prototype.spend = function (cost, fn) {
    const b = this.base, was = b._villageSpending;
    b._villageSpending = true;
    try { return spend.call(this, cost, fn); } finally { b._villageSpending = was; }
  };
  // O treino de tropas respeita o tesouro de guerra + o cofre; contingência abre tudo.
  const reserve = WarCouncil.prototype.reserve;
  WarCouncil.prototype.reserve = function () {
    const S = this.base.statePlan;
    if (S?.contingency.active) return {};
    const out = { ...reserve.call(this) };
    if (S) for (const k of TYPES) out[k] = (out[k] || 0) + S.locked(k);
    return out;
  };
  // Até ter as primeiras vilas, a fundação vem antes do grande ataque.
  const tendHuge = Marshal.prototype.tendHuge;
  Marshal.prototype.tendHuge = function () {
    const S = this.base.statePlan;
    if (S && this.huge.state === "juntar" && S.holdsWar()) { this.huge.held = (this.huge.held || 0) + 1; return; }
    return tendHuge.call(this);
  };
  // Antes do nível 3 a melhoria do Centro vem antes do exército.
  const armyFirst = PoliticalEngine.prototype.armyFirst;
  PoliticalEngine.prototype.armyFirst = function () {
    if (this.base.hall.level < CAMP_BONUS.minLevel) return false;
    return armyFirst.call(this);
  };
  // O teto do exército inclui a reserva de contenção.
  const applyWar = PoliticalEngine.prototype.applyWar;
  PoliticalEngine.prototype.applyWar = function () {
    applyWar.call(this);
    const p = this.commander.attackProfile, S = this.state;
    if (p && S) p.armyCap = Math.min(65, p.armyCap + S.containment.target);
  };

  // Guarda de fundação: com a reserva de contenção em casa, a vila nova pode levar
  // todos os esquadrões livres (antes sempre sobrava um para defender a Fortaleza).
  const raise = RivalExpansion.prototype.raise;
  RivalExpansion.prototype.raise = function (t) {
    const S = this.base.statePlan, armies = this.armies;
    if (!S || !armies || S.containSize() < 3) return raise.call(this, t);
    const free = armies.freeSquads().filter(s => !s.prospecting);
    const want = Math.max(EXPANSION.minGarrison, t.guardNeed || 0), pick = [];
    let n = 0;
    for (const s of free.slice().reverse()) { pick.push(s); n += s.members.filter(u => !u.dead).length; if (n >= want || pick.length >= 3) break; }
    if (n < 3) return null;
    const [hx, hy] = [this.world.hall.x + 2, this.world.hall.y + 2], d = Math.hypot(hx - t.x, hy - t.y) || 1;
    const station = armies.passable(t.x + (hx - t.x) / d * 3, t.y + (hy - t.y) / d * 3) || [t.x, t.y];
    return armies.form(pick, "guarnicao", { station, territory: t });
  };

  const start = Village.prototype.startRival;
  Village.prototype.startRival = function (...args) {
    const rival = start.apply(this, args);
    // Bônus de partida de Caldrogo: +250 de cada recurso.
    for (const k of TYPES) rival.stock[k] = Math.min(rival.level.storage, rival.stock[k] + STATE_PLAN.startBonus);
    const P = this.ai.politics;
    P.state = new StatePlan(P);
    rival.statePlan = P.state;
    this.ai.statePlan = P.state;
    const update = P.update.bind(P);
    P.update = dt => { update(dt); P.state.update(dt); };
    return rival;
  };
})();

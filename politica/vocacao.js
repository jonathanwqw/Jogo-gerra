"use strict";
// =========================================================
// V44 — VOCAÇÃO DAS VILAS (entrega 5 do plano: vilas especializadas)
// Cada vila recebe uma prioridade pela riqueza local e pela posição no mapa:
//   MINEIRA     (ouro/pedra) — posto primeiro, mais aldeões, guarnição menor;
//                exporta cedo e mais do seu recurso.
//   MADEIREIRA  (mata)       — idem, com madeira.
//   FRONTEIRA   (perto do rei, ou invadida) — quartel e atalaia antes do
//                moinho, segunda atalaia, guarnição maior; só exporta com a
//                guarnição completa (a sobra vira defesa).
// O governador revê a vocação a cada 30 s: vila atacada entra em ALERTA
// (fronteira por 5 min); jazida esgotada → vocação pelo novo recurso.
// A vocação entra em: obras (nextBuild), aldeões (workerGoal), exército
// (armyGoal, needs do planejador), tributo (payTribute) e no que a vila
// pode ceder em trocas (ship lê a necessidade militar maior da fronteira).
// =========================================================
const VOCACAO = {
  every: 30, alertFor: 300, frontierForward: .52, frontierPlayer: 42,
  roles: {
    mineira:    { nome: "mineira",    army: -6, workers: 6, share: .65, early: true },
    madeireira: { nome: "madeireira", army: -6, workers: 6, share: .6,  early: true },
    fronteira:  { nome: "fronteira",  army: 8,  workers: 0, share: .2,  early: false, towers: 2 }
  }
};

(() => {
  const PG = ProvincialGovernor.prototype;
  const role = g => VOCACAO.roles[g.role] || null;

  // Avaliação: posição (avanço para o lado do rei), pressão recente e recurso da região.
  PG.assessRole = function () {
    const w = this.world, t = w.time, [cx, cy] = this.core;
    const [px, py] = [w.hall.x + 2, w.hall.y + 2], [hx, hy] = [this.base.hall.x + 2, this.base.hall.y + 2];
    const dPlayer = Math.hypot(cx - px, cy - py), dHome = Math.hypot(cx - hx, cy - hy);
    const forward = dHome / Math.max(1, dHome + dPlayer);
    const pressed = this.intruders().length > 0 || t - (this.t.invadedAt ?? -999) < VOCACAO.alertFor || (this.alertUntil || 0) > t;
    if (pressed) { if (!this.alertUntil || this.alertUntil < t) this.alertUntil = t + VOCACAO.alertFor; return { role: "fronteira", why: "em alerta: invadida há pouco" }; }
    if (forward >= VOCACAO.frontierForward || dPlayer < VOCACAO.frontierPlayer) return { role: "fronteira", why: "posição avançada (" + Math.round(dPlayer) + " ladrilhos do rei)" };
    if (this.t.type === "madeira") return { role: "madeireira", why: "região de mata" };
    return { role: "mineira", why: "região de " + this.t.type };
  };
  PG.reviewRole = function () {
    const t = this.world.time;
    if (t - (this.roleAt ?? -999) < VOCACAO.every) return;
    this.roleAt = t;
    const r = this.assessRole();
    if (r.role === this.role) { this.roleWhy = r.why; return; }
    const from = this.role;
    this.role = r.role; this.roleWhy = r.why;
    (this.roleLog || (this.roleLog = [])).push({ at: Math.round(t), de: from || "—", para: r.role, motivo: r.why });
    if (this.roleLog.length > 12) this.roleLog.shift();
    this.office.stats.roleChanges = (this.office.stats.roleChanges || 0) + 1;
  };

  // ---------- Exército, aldeões ----------
  const armyGoal = PG.armyGoal;
  PG.armyGoal = function () { return Math.max(6, armyGoal.call(this) + (role(this)?.army || 0)); };
  const workerGoal = PG.workerGoal;
  PG.workerGoal = function () { return workerGoal.call(this) + (role(this)?.workers || 0); };

  // ---------- Obras ----------
  const nextBuild = PG.nextBuild;
  PG.nextBuild = function () {
    const base = nextBuild.call(this);
    if (this.role !== "fronteira") return base;
    const done = (k, n = 1) => this.buildings(k).length >= n;
    const camp = CAMP_FOR[this.t.type];
    if (base === camp || base === "madeireira") return base;          // o posto continua primeiro (sem ele a vila não entrega)
    if (!done("casa")) return "casa";
    if (!done("quartel")) return "quartel";
    if (!done("torre")) return "torre";
    if (base) return base;
    if (!done("torre", VOCACAO.roles.fronteira.towers)) return "torre";
    return null;
  };

  // ---------- Tributo ----------
  PG.payTribute = function () {
    const R = role(this), s = this.surplus(), load = {};
    this.tributeAt = this.world.time;
    // Fronteira: a sobra fica para a defesa até a guarnição estar completa.
    if (this.role === "fronteira" && this.soldiers() < this.armyGoal()) { this.stats.tributeHeld = (this.stats.tributeHeld || 0) + 1; return; }
    const share = R?.share ?? GOVERNORS.tributeShare;
    const order = [this.t.type, ...TYPES.filter(k => k !== this.t.type)];   // o recurso da vocação vai primeiro
    let total = 0;
    for (const k of order) { const v = Math.min(GOVERNORS.load - total, Math.floor(s[k] * share)); if (v > 0) { load[k] = v; total += v; } }
    if (total < 40) return;
    const caravan = this.office.caravans.send(this, "capital", load, "TRIBUTO");
    if (caravan) { this.stats.tribute += total; for (const [k, v] of Object.entries(load)) (this.stats.tributeBy || (this.stats.tributeBy = qty()))[k] += v; }
    if (caravan) this.office.post.send(this.name, "capital", "TRIBUTO", { governador: this.name, provincia: this.province.name, at: [...this.core], recursos: load, total });
  };

  // ---------- Revisão e exportação cedo ----------
  const update = PG.update;
  PG.update = function (dt) {
    this.reviewRole();
    // Vila mineira/madeireira exporta assim que o posto está pronto (não espera a vila completa).
    const R = role(this);
    if (R?.early && this.world.time - (this.tributeAt ?? 0) >= GOVERNORS.tributeEvery && !this.complete() && this.bankTotal() <= 900) {
      const camp = CAMP_FOR[this.t.type];
      const next = this.nextBuild();
      const reserved = next ? this.base.buildingCost(next)[this.t.type] || 0 : 0;
      if ((!camp || this.buildings(camp).some(s => s.done)) && this.surplus()[this.t.type] - reserved > 120) this.payTribute();
    }
    return update.call(this, dt);
  };

  // ---------- Cartas ----------
  if (typeof CARTAS_ROTEIRO !== "undefined") {
    const R = CARTAS_ROTEIRO, V = (id, when, t) => ({ id, c: "N58", o: "E", g: "RIVAL_VILA_VOCACAO", when, t, p: 70, d: [4, 10], v: 160, cd: 200 });
    R.classesRival.N58 = "As vilas de Caldrogo";
    R.rival.push(
      V("N58_01", "mineira", "{provincia} vai cavar até o osso da terra. Ouro e pedra pra mim, Jonathan. Pra ti, buraco."),
      V("N58_02", "madeireira", "{provincia} corta mata dia e noite. Cada tronco vira lança apontada pra tua cara."),
      V("N58_03", "fronteira", "{provincia} é minha fronteira. Torre, quartel e gente com raiva. Chega perto, otário.")
    );
    R.mao.push({ id: "M36_01", c: "M33", g: "LIDA_RIVAL_VILA_VOCACAO", t: "Vila mineira manda carroça cheia pra Fortaleza; vila de fronteira guarda soldado. Bate na estrada da mineira, Majestade.", r: "", p: 80, v: 120, it: 0, sob: false });
  }

  // ---------- Nomeação ----------
  const appoint = GovernorOffice.prototype.appoint;
  GovernorOffice.prototype.appoint = function (t) {
    const g = appoint.call(this, t);
    if (g) { g.roleAt = -999; g.reviewRole(); rivalEmit(this.world, "RIVAL_VILA_VOCACAO", { provincia: g.province.name, governador: g.name, vocacao: g.role, when: g.role, x: g.core[0], y: g.core[1] }); }
    return g;
  };

  const summary = GovernorOffice.prototype.summary;
  GovernorOffice.prototype.summary = function () {
    const s = summary.call(this);
    return s.map((x, i) => { const g = this.list[i]; return g ? { ...x, vocacao: g.role, motivo: g.roleWhy, metaExercito: g.armyGoal(), metaAldeoes: g.workerGoal(), tributoPorRecurso: g.stats.tributeBy || null, tributoRetido: g.stats.tributeHeld || 0, mudancas: g.roleLog || [] } : x; });
  };
})();

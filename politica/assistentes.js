"use strict";

// Os assistentes usam o relógio, as ordens e a economia existentes da partida.
class RivalAuditor {
  constructor(engine) {
    this.engine = engine;
    this.issues = [];
    this.checks = 0;
  }

  check() {
    const { base, dossier, governors, state, world } = this.engine;
    const issues = [];
    const balance = (name, account) => {
      for (const k of TYPES) if (!Number.isFinite(account[k]) || account[k] < -1e-7) issues.push(name + ": " + k);
    };
    balance("capital", base.stock);
    balance("retornos", dossier.returns);
    for (const k of TYPES) {
      const stock = base.stock[k], locked = state.locked(k);
      if (stock > base.level.storage + 1e-7) issues.push("armazenamento: " + k);
      if (!Number.isFinite(locked) || locked < 0 || locked > stock + 1e-7) issues.push("reserva: " + k);
    }
    for (const g of governors.list) balance("vila " + g.name, g.bank);
    for (const c of dossier.campaigns) {
      balance("campanha " + c.id, c.fund);
      for (const k of TYPES) {
        const paid = c.paid?.[k] || 0;
        const received = c.received?.[k] || 0;
        if (!Number.isFinite(paid) || paid < 0 || Math.abs(c.fund[k] + paid - received) > 1e-6) issues.push("caixa " + c.id + ": " + k);
      }
    }
    for (const c of governors.caravans.list) {
      const load = Object.entries(c.load);
      if (c.carrier.caravan !== c || !load.length || load.some(([k, v]) => !TYPES.includes(k) || v <= 0 || !Number.isFinite(v))) issues.push("carroça: " + c.kind);
    }
    const budget = Object.values(this.engine.treasury);
    if (budget.some(v => !Number.isFinite(v) || v < 0)) issues.push("orçamento político");
    if (dossier.loans.filter(l => !l.paid && !l.failed).length > 3) issues.push("limite de dívidas");
    this.checks++;
    this.issues = issues.slice(0, 20);
    if (issues.length) this.lastWarning = { at: Math.round(world.time), issues: this.issues };
    return this.issues;
  }
}

class RivalTreasuryAssistant {
  constructor(engine) {
    this.engine = engine;
    this.deposited = qty();
    this.previous = qty();
    this.income = qty();
    this.free = qty();
    this.lack = {};
    this.time = engine.world.time;
  }

  creditNeed(lack) {
    return Object.fromEntries(Object.entries(lack).filter(([k, v]) => this.income[k] * 45 < v));
  }

  review() {
    const { world, state, base, dossier } = this.engine;
    const dt = Math.max(1, world.time - this.time);
    for (const k of TYPES) {
      this.income[k] = this.income[k] * .6 + (this.deposited[k] - this.previous[k]) / dt * .4;
      this.previous[k] = this.deposited[k];
      this.free[k] = Math.max(0, base.stock[k] - state.locked(k));
    }
    const cost = dossier.policy.investment?.cost;
    this.lack = cost ? dossier.shortfall(cost) : {};
    this.time = world.time;
  }
}

class RivalEconomyAssistant {
  constructor(engine) {
    this.engine = engine;
    this.assigned = 0;
  }

  help(treasury) {
    const { base, dossier, state, world } = this.engine;
    if (world.time < 180 || state.contingency.active) return;
    const inv = dossier.policy.investment;
    const candidates = base.workers.filter(a => !a.dead && !a.province && !a.caravan && !a.prospecting && !a.campaign && !a.trip && !a.cargo);
    const idle = candidates.find(a => a.state === "ocioso");
    const cost = inv?.cost;
    const shortages = Object.keys(treasury.lack).sort((a, b) =>
      (treasury.lack[b] / cost[b]) / (1 + treasury.income[b]) - (treasury.lack[a] / cost[a]) / (1 + treasury.income[a]));
    for (const k of shortages) {
      if (candidates.filter(a => a.task === "coletar" && a.target?.type === k).length >= 8) continue;
      const donor = idle || candidates.find(a => a.task === "coletar" && a.target?.type !== k &&
        TYPES.includes(a.target?.type) && !treasury.lack[a.target.type] && treasury.free[a.target.type] > (a.target.type === "comida" ? 300 : 100));
      if (!donor) continue;
      const node = base.nearestResource(k, donor.x, donor.y, 34);
      if (node && base.gather(donor, node)) { this.assigned++; return; }
    }
    if (idle) {
      const kind = [...TYPES].sort((a, b) => treasury.free[a] - treasury.free[b])[0];
      const node = base.nearestResource(kind, idle.x, idle.y, 24);
      if (node && base.gather(idle, node)) this.assigned++;
    }
  }
}

class RivalStaff {
  constructor(engine) {
    this.engine = engine;
    this.auditor = new RivalAuditor(engine);
    this.treasury = new RivalTreasuryAssistant(engine);
    this.economy = new RivalEconomyAssistant(engine);
    this.next = 20;
  }

  update() {
    const { world } = this.engine;
    if (world.result || world.time < this.next) return;
    this.next = world.time + 20;
    this.treasury.review();
    if (!this.auditor.check().length) this.economy.help(this.treasury);
  }

  summary() {
    return { conferencias: this.auditor.checks, ultimoAlerta: this.auditor.lastWarning,
      saldoLivre: { ...this.treasury.free }, rendaPorSegundo: { ...this.treasury.income },
      faltaInvestimento: { ...this.treasury.lack }, ordensDeColeta: this.economy.assigned };
  }
}

(() => {
  const start = Village.prototype.startRival;
  const creditDelivery = Village.prototype.creditDelivery;
  Village.prototype.startRival = function (...args) {
    const result = start.apply(this, args);
    const politics = this.ai.politics;
    if (!politics || politics.staff) return result;
    politics.staff = new RivalStaff(politics);
    const update = politics.update.bind(politics);
    politics.update = dt => { update(dt); politics.staff.update(); };
    return result;
  };
  Village.prototype.creditDelivery = function (worker, type, cargo = worker.cargo) {
    const before = this.stock[type];
    const amount = creditDelivery.call(this, worker, type, cargo);
    const treasury = this.team === "rival" && this.world?.ai?.politics?.staff?.treasury;
    if (treasury) treasury.deposited[type] += Math.max(0, this.stock[type] - before);
    return amount;
  };
})();

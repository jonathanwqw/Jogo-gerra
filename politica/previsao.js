"use strict";
// =========================================================
// V25 — Motor político de Caldrogo · 2/5 · MODELO DO ADVERSÁRIO E PREVISÃO
// Caldrogo estima o reino de Jonathan pelo que viu (mapa de influência) e pelo
// ritmo natural do jogo, e PROJETA o crescimento: quantos aldeões, quanta
// renda e quanto exército o rei terá daqui a alguns minutos — e quanto ele
// mesmo precisa ter para detê-lo.
// Combate: leis de Lanchester (quadrática) — força = vida total × dano/s
// total; o lado com força maior vence e sobra √(F1 − F2)/… do exército.
// =========================================================
const FORECAST = { horizon: 480, margin: 1.25, baseWorkerRate: 1 / 32, maxWorkers: 60 };

// Força de combate de uma lista de unidades (vida × dano por segundo).
function lanchesterParts(list) {
  let hp = 0, dps = 0;
  for (const u of list) {
    const spec = UNIT_TYPES[u.type] || (u.isWorker ? { attack: 1, reload: 2 } : { attack: 2, reload: 2 });
    hp += Math.max(1, u.hp ?? spec.hp ?? 25);
    dps += (spec.attack || 1) / (spec.reload || 2) * (spec.range > 2 ? 1.15 : 1);
  }
  return { hp, dps, n: list.length };
}
// > 1: "a" vence; < 1: "b" vence. Lei quadrática de Lanchester.
function lanchesterRatio(a, b) {
  const A = lanchesterParts(a), B = lanchesterParts(b);
  if (!B.n) return Infinity;
  if (!A.n) return 0;
  return (A.hp * A.dps) / (B.hp * B.dps);
}

class OpponentModel {
  constructor(world, base, influence) {
    this.world = world; this.base = base; this.influence = influence;
    this.history = []; // [{t, workers, army, buildings}]
    this.estimate = null; this.forecast = null;
  }

  // Estimativa honesta: o que foi visto + o mínimo plausível pelo tempo de jogo.
  update() {
    const w = this.world, t = w.time, seen = [...this.influence.seen.values()];
    const troops = seen.filter(s => s.kind === "tropa"), workersSeen = seen.filter(s => s.kind === "aldeao").length;
    const buildings = seen.filter(s => s.kind === "obra");
    const baseline = Math.min(FORECAST.maxWorkers, 3 + t * FORECAST.baseWorkerRate * .8);
    const workers = Math.max(workersSeen, baseline * (buildings.length > 4 ? 1.15 : 1));
    const armyPower = troops.reduce((s, x) => s + x.w, 0);
    const towers = buildings.filter(b => b.building === "torre").length;
    const military = buildings.filter(b => ["quartel", "cavalarica", "fundicao"].includes(b.building)).length;
    const hall = this.influence.seen.get(w.hall)?.level || Math.min(5, 1 + Math.floor(t / 420));
    this.estimate = { t, workers: Math.round(workers), armyPower: Math.round(armyPower), troops: troops.length, towers, military, buildings: buildings.length, hall };
    this.history.push({ t, workers, armyPower });
    if (this.history.length > 40) this.history.shift();
    this.forecast = this.project(FORECAST.horizon);
    return this.estimate;
  }

  // Projeção: crescimento linear recente dos aldeões; o exército acompanha
  // a renda (≈ 0,35 recurso/s por aldeão, um terço vira tropa).
  project(H) {
    const e = this.estimate, h = this.history;
    const old = h.find(x => e.t - x.t >= 120) || h[0];
    const dt = Math.max(1, e.t - old.t);
    const rate = Math.max(FORECAST.baseWorkerRate * .5, (e.workers - old.workers) / dt);
    const workers = Math.min(FORECAST.maxWorkers, e.workers + rate * H * .8);
    const income = (e.workers + workers) / 2 * .35;
    const armyGain = income * H / 3 / 55;           // ~55 recursos por ponto de força
    const armyPower = e.armyPower * .9 + armyGain + e.military * 4;
    return { horizon: H, workers: Math.round(workers), armyPower: Math.round(armyPower), income: +(workers * .35).toFixed(1) };
  }

  // Quanto Caldrogo precisa ter para deter o rei no horizonte da previsão.
  containment() {
    const f = this.forecast || this.project(FORECAST.horizon);
    const mine = this.world.units.filter(u => u.team === "rival" && !u.dead);
    const myPower = mine.reduce((s, u) => s + (UNIT_TYPES[u.type]?.attack || 2) + u.hp / 20, 0);
    const need = f.armyPower * FORECAST.margin;
    const gap = Math.max(0, need - myPower);
    // Cada ponto de força custa ~55 recursos na mistura de tropas de Caldrogo.
    const cost = gap * 55;
    return { need: Math.round(need), mine: Math.round(myPower), gap: Math.round(gap), cost: Math.round(cost),
      perMinute: Math.round(cost / (f.horizon / 60)), units: Math.ceil(gap / 4.5) };
  }
}

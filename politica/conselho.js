"use strict";
// =========================================================
// V25 — Motor político de Caldrogo · 5/5 · O CONSELHO DA FORTALEZA
// Um governo de verdade, em camadas (como as estratégias Administrativa,
// Política e Diplomática da Paradox):
//   • Tesouro — divide o estoque em envelopes (economia, exército,
//     território, defesa) conforme a doutrina; obras só saem se o envelope
//     cobrir.
//   • Guerra — usa a PREVISÃO do crescimento do rei para fixar quanto
//     exército Caldrogo precisa ter (contenção) e o ritmo das expedições.
//   • Território — províncias (politica/provincias.js) com cotas de aldeões.
//   • Chancelaria — doutrina, éditos, ameaças com números, os anos do reinado.
// Doutrinas (escolhidas por utilidade, mínimo de 3 min cada):
//   crescimento · expansao · contencao · guerra · engano
// =========================================================
const POLITICS = { think: 8, doctrineMin: 180, forecastEvery: 330, yearEvery: 720, horizon: 480 };
const DOCTRINES = {
  crescimento: { name: "Crescimento", edict: "Édito do Arado", envelopes: { economia: .5, exercito: .2, territorio: .15, defesa: .15 }, raid: 1.4, army: .8 },
  expansao: { name: "Expansão", edict: "Édito das Fronteiras Novas", envelopes: { economia: .25, exercito: .25, territorio: .35, defesa: .15 }, raid: 1.15, army: 1 },
  contencao: { name: "Contenção", edict: "Lei da Muralha", envelopes: { economia: .2, exercito: .4, territorio: .15, defesa: .25 }, raid: 1.2, army: 1.3 },
  guerra: { name: "Guerra", edict: "Mobilização de Ferro", envelopes: { economia: .15, exercito: .6, territorio: .1, defesa: .15 }, raid: .7, army: 1.4 },
  engano: { name: "Engano", edict: "Édito do Silêncio", envelopes: { economia: .3, exercito: .35, territorio: .2, defesa: .15 }, raid: 1.6, army: 1.1 }
};

class PoliticalEngine {
  constructor(world, base, commander) {
    this.world = world; this.base = base; this.commander = commander;
    this.influence = new InfluenceMap(world, base);
    this.model = new OpponentModel(world, base, this.influence);
    this.provinces = new ProvinceOffice(this);
    this.doctrine = "crescimento"; this.doctrineAt = 0; this.history = [];
    this.focus = false; this.focusAt = -999; // camada "Foco em Formar Províncias"
    this.treasury = { economia: 0, exercito: 0, territorio: 0, defesa: 0 };
    this.deficit = { madeira: .3, pedra: .3, ouro: .3, comida: .3 };
    this.income = { madeira: 0, pedra: 0, ouro: 0, comida: 0 };
    this.plan = null; this.clock = 2; this.job = null;
    this.forecastAt = 0; this.year = 1; this.yearAt = 0; this.lastForecast = null;
    this.stats = { thinks: 0, doctrines: {}, edicts: 0, forecasts: 0 };
  }
  say(kind, data = {}) { rivalEmit(this.world, kind, data); }

  update(dt) {
    if (this.world.result) return;
    this.provinces.update(dt);
    this.clock -= dt;
    if (this.clock <= 0 && !this.job) { this.clock = POLITICS.think; this.job = this.think(); this.stats.thinks++; }
    // Fatiado: o conselho nunca pesa num quadro só.
    for (let i = 0; i < 2 && this.job; i++) if (this.job.next().done) this.job = null;
  }

  *think() {
    this.influence.update(); yield;
    this.model.update(); yield;
    this.budget(); yield;
    this.chooseDoctrine(); yield;
    this.chooseFocus(); yield;
    this.applyWar();
    this.chancellery();
  }

  // ---------- Tesouro ----------
  budget() {
    const b = this.base, H = POLITICS.horizon;
    const gatherers = { madeira: 0, pedra: 0, ouro: 0, comida: 0 };
    for (const a of b.workers) {
      if (a.dead || a.province || a.caravan || a.campaign) continue;
      if (a.task === "coletar" && a.target?.type in gatherers) gatherers[a.target.type]++;
      if (a.task === "cultivar") gatherers.comida++;
    }
    for (const k of TYPES) this.income[k] = +(gatherers[k] * (RESOURCE[k].rate || .35) * .7).toFixed(2); // ~70% do tempo coletando
    // Necessidade no horizonte: contenção (exército) + próximo nível + manutenção das províncias.
    const plan = this.plan = this.model.containment();
    const mix = SQUADS[this.commander.plan]?.cost || { comida: 120, madeira: 80, ouro: 60 };
    const mixTotal = Object.values(mix).reduce((s, v) => s + v, 0) || 1;
    const need = { madeira: 400, pedra: 150, ouro: 100, comida: 500 };
    for (const [k, v] of Object.entries(mix)) need[k] += plan.cost * v / mixTotal;
    if (b.nextLevel) for (const [k, v] of Object.entries(b.nextLevel.cost)) need[k] += v;
    need.pedra += 125 * Math.max(0, this.provinces.maxProvinces() - 1);
    for (const k of TYPES) {
      const perSec = need[k] / H, have = this.income[k] + b.stock[k] / H;
      this.deficit[k] = +clamp((perSec - have) / (perSec + .01), 0, 1).toFixed(2);
    }
    const env = { ...DOCTRINES[this.doctrine].envelopes }, total = TYPES.reduce((s, k) => s + b.stock[k], 0);
    if (this.focus) { env.territorio += .15; env.economia -= .1; env.defesa -= .05; }
    const allocations = Object.keys(this.treasury).map(k => {
      const exact = total * env[k], amount = Math.floor(exact);
      return { k, amount, remainder: exact - amount };
    }).sort((a, b) => b.remainder - a.remainder);
    const left = Math.floor(total) - allocations.reduce((n, part) => n + part.amount, 0);
    for (const [i, part] of allocations.entries()) this.treasury[part.k] = part.amount + (i < left ? 1 : 0);
  }
  // O envelope cobre a obra? (o estoque real também precisa cobrir)
  canSpend(envelope, cost) {
    const sum = Object.values(cost).reduce((s, v) => s + v, 0);
    return this.base.canPay(cost) && this.treasury[envelope] >= sum * .8;
  }

  // ---------- Doutrina por utilidade ----------
  chooseDoctrine() {
    const w = this.world, t = w.time, plan = this.plan, est = this.model.estimate, b = this.base;
    if (t - this.doctrineAt < POLITICS.doctrineMin && this.history.length) return;
    const ratio = plan.need ? plan.mine / plan.need : 1;          // < 1: o rei vai passar Caldrogo
    const provinces = this.provinces.list().length, maxP = this.provinces.maxProvinces();
    const deficitAvg = TYPES.reduce((s, k) => s + this.deficit[k], 0) / TYPES.length;
    const tr = this.commander.governor?.truce;
    const options = [
      { id: "crescimento", considerations: [CURVES.inverse(t / 900), CURVES.linear(1 - b.hall.level / 5, 1, .2), CURVES.linear(ratio, .6, .4)] },
      { id: "expansao", considerations: [CURVES.linear(deficitAvg, 1, .2), CURVES.linear((maxP - provinces) / Math.max(1, maxP), 1, .1), CURVES.logistic(ratio, .7, 8), CURVES.linear(t / 600, 1, 0)] },
      { id: "contencao", considerations: [CURVES.inverse(ratio), CURVES.linear(est.armyPower / 40 + est.towers / 4, 1, .15), CURVES.linear(t / 500, 1, 0)] },
      { id: "guerra", considerations: [CURVES.logistic(ratio, 1.15, 7), CURVES.linear(t / 700, 1, 0), CURVES.linear(b.hall.level / 4, 1, 0)] },
      { id: "engano", considerations: [CURVES.bell(ratio, .85, .2), CURVES.linear((t - 700) / 600, 1, 0), tr ? .1 : 1], weight: .8 }
    ];
    const best = utilityPick(options);
    if (!best || best.id === this.doctrine) { if (!this.history.length) this.history.push({ id: this.doctrine, t }); return; }
    const old = this.doctrine;
    this.doctrine = best.id; this.doctrineAt = t;
    this.history.push({ id: best.id, t, from: old });
    this.stats.doctrines[best.id] = (this.stats.doctrines[best.id] || 0) + 1;
    this.stats.edicts++;
    const D = DOCTRINES[best.id];
    this.say("RIVAL_DOUTRINA", { doutrina: D.name, edito: D.edict, antiga: DOCTRINES[old].name, id: best.id });
    if (best.id === "engano") this.commander.governor && (this.commander.governor.ambushAt = -999); // abre espaço para emboscada/trégua
  }

  // ---------- Camada: Foco em Formar Províncias ----------
  // Liga quando há terra rica livre, o tesouro precisa dela e a Fortaleza aguenta
  // manter guarnições; desliga sob ameaça grave ou sem nada a conquistar.
  chooseFocus() {
    const w = this.world, t = w.time, b = this.base;
    if (t - this.focusAt < 240) return;
    const options = this.provinces.options(this.commander.expansion || { territories: [] });
    const rich = options.filter(o => o.cluster.amount > 900).length;
    const deficitAvg = TYPES.reduce((s, k) => s + this.deficit[k], 0) / TYPES.length;
    const ratio = this.plan?.need ? this.plan.mine / this.plan.need : 1;
    const score = utilityScore([CURVES.linear(rich / 4, 1, 0), CURVES.linear(deficitAvg, .8, .25), CURVES.logistic(ratio, .55, 8), CURVES.linear((t - 480) / 600, 1, 0), b.hall.level >= 2 ? 1 : 0]);
    const on = this.focus ? score > .12 : score > .3;
    if (on === this.focus) return;
    this.focus = on; this.focusAt = t;
    if (on) { this.treasury.territorio += 100; rivalEmit(w, "RIVAL_FOCO_PROVINCIAS", { provincias: this.provinces.list().length, max: this.provinces.maxProvinces() }); }
  }

  // ---------- Guerra: contenção pelo futuro do rei ----------
  applyWar() {
    const ai = this.commander, D = DOCTRINES[this.doctrine], p = ai.attackProfile;
    if (!p) return;
    p._baseRaid ??= p.raidInterval; p._baseCap ??= p.armyCap;
    // Exército alvo: o necessário para deter a previsão (até o teto do jogo).
    const target = Math.round((this.plan?.mine || 0) / 4.5 + (this.plan?.units || 0));
    // + reforço aprovado pelo Tesoureiro para os planos do Marechal.
    p.armyCap = Math.min(55, Math.max(p._baseCap, Math.round(p._baseCap * D.army), Math.min(target, p._baseCap + 12)) + (ai.politicsArmyBoost || 0));
    p.raidInterval = Math.max(30, Math.round(p._baseRaid * D.raid));
  }

  // Prioridade do exército sobre a melhoria do Centro.
  armyFirst() {
    // Marechal abaixo da massa necessária (depois do nível 3): tropa antes da melhoria.
    const M = this.marshal;
    if (M && this.base.hall.level >= 3 && (M.huge.have || 0) < M.massNeeded() && this.base.workers.length >= 14) return true;
    const d = this.doctrine, gap = this.plan?.units || 0;
    return (d === "guerra" || d === "contencao") && gap >= 2 && this.base.workers.length >= 12;
  }

  // ---------- Chancelaria: previsões, anos do reinado ----------
  chancellery() {
    const w = this.world, t = w.time;
    if (t - this.forecastAt >= POLITICS.forecastEvery && t > 300) {
      this.forecastAt = t; this.stats.forecasts++;
      const f = this.model.forecast, plan = this.plan, e = this.model.estimate;
      const minutes = Math.round(f.horizon / 60);
      const data = { aldeoes: f.workers, aldeoesHoje: e.workers, forca: f.armyPower, minha: plan.mine, faltam: plan.units, minutos: minutes, ratio: plan.need ? +(plan.mine / plan.need).toFixed(2) : 1 };
      this.lastForecast = data;
      this.say("RIVAL_PREVISAO", data);
    }
    if (t - this.yearAt >= POLITICS.yearEvery) {
      this.yearAt = t;
      if (t > 60) { this.year++; this.say("ANO_NOVO", { ano: this.year, doutrina: DOCTRINES[this.doctrine].name, provincias: this.provinces.list().length }); }
    }
  }

  // Resumo do governo (diagnóstico e testes).
  summary() {
    return { doutrina: DOCTRINES[this.doctrine].name, foco: this.focus ? "Formar Províncias" : null, governadores: this.governors?.summary() || [], ano: this.year, tesouro: this.treasury, deficit: this.deficit, previsao: this.model.forecast, contencao: this.plan,
      provincias: this.provinces.list().map(t => ({ nome: t.province.name, tipo: t.type, nivel: t.province.dev, cota: t.province.quota, aldeoes: t.province.workers || 0, estado: t.state })) };
  }
}

(() => {
  const start = Village.prototype.startRival;
  Village.prototype.startRival = function (...args) {
    const rival = start.apply(this, args);
    const ai = this.ai;
    ai.politics = new PoliticalEngine(this, rival, ai);
    ai.blocks.politica = ai.politics;
    const update = ai.update.bind(ai);
    ai.update = dt => { update(dt); ai.politics.update(dt); };
    // O perfil de ataque passa pelo conselho (contenção e ritmo da doutrina).
    const level = ai.updateAttackLevel.bind(ai);
    ai.updateAttackLevel = () => { const before = ai.attackProfile; const p = level(); if (p !== before) ai.politics.applyWar(); return p; };
    return rival;
  };
})();

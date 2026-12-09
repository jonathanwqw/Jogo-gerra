"use strict";
// =========================================================
// V29 — Motor político de Caldrogo · 8 · TERRA E GUERRA
// 1. ONDE CONQUISTAR — o que está perto da Fortaleza (até 26 ladrilhos) e
//    o que as tropas do rei não alcançam por terra (ilhado por água ou mata)
//    JÁ É de Caldrogo: não precisa de vila nem de guarda. As vilas nascem a pelo
//    menos o DOBRO dessa distância (52+), do lado do rei, nas terras que ele
//    alcança e vai disputar — sem encostar na base dele.
// 2. PENSAMENTO MILITAR — o Estado-Maior de Caldrogo não ataca aos pingos:
//      POUPAR    — junta um tesouro de guerra (para repor perdas na campanha);
//      RECRUTAR  — produz tropas aos poucos, sem gastar o tesouro;
//      CONCENTRAR— as vilas mandam o excedente das guarnições para um ponto
//                  de reunião (a vila mais avançada); o grande exército se junta;
//      ATACAR    — só quando a conta de Lanchester diz que a massa vence o
//                  que se viu do rei (com folga). Ataque único, em bloco.
//      RECOMPOR  — depois da campanha, volta a poupar.
// =========================================================
// Distâncias proporcionais ao tamanho do mapa (eram 26 e 30 no mapa de 160).
const LAND = { home: Math.round(26 * SIZE / 160), factor: 2, minPlayer: Math.round(30 * SIZE / 160), every: 120 };
const WAR = {
  think: 6, minMass: 16, margin: 1.6, villageKeep: 8,
  chest: { comida: 400, madeira: 300, ouro: 250, pedra: 0 }, chestCap: .5,
  assemble: 70, campaign: 360, recompose: 120
};

// Onde as tropas do rei chegam por terra (inundação a partir do Centro dele).
// V110: a cada LAND.every s o mapa é refeito AOS POUCOS (tick, ~0,6 ms por quadro); enquanto
// isso vale o mapa anterior (o alcance muda devagar). Antes: o mapa inteiro num quadro (~9 ms).
class PlayerReach {
  constructor(world) { this.world = world; this.map = null; this.at = -999; this.job = null; this.jobAt = 0; }
  update(force = false) {
    const w = this.world;
    if (force || !this.map) {
      const f = new SlicedFlood(w, w.around(w.hall.x, w.hall.y, HALL_SIZE)); f.step(Infinity);
      this.map = f.map; this.at = w.time; this.job = null; return this.map;
    }
    if (!this.job && w.time - this.at >= LAND.every) { this.job = new SlicedFlood(w, w.around(w.hall.x, w.hall.y, HALL_SIZE)); this.jobAt = w.time; }
    return this.map;
  }
  tick() {
    if (this.job && this.job.step()) { this.map = this.job.map; this.at = this.jobAt; this.job = null; }
  }
  // Uma jazida é alcançável se algum ladrilho vizinho dela é.
  reaches(x, y) {
    const map = this.update();
    for (let yy = Math.floor(y) - 2; yy <= Math.floor(y) + 2; yy++) for (let xx = Math.floor(x) - 2; xx <= Math.floor(x) + 2; xx++) if (inside(xx, yy) && map[indexOfTile(xx, yy)]) return true;
    return false;
  }
  regionReachable(r) { return (r.nodes || []).slice(0, 12).some(n => this.reaches(n.x, n.y)) || this.reaches(r.x, r.y); }
}

class WarCouncil {
  constructor(engine) {
    this.engine = engine; this.world = engine.world; this.base = engine.base; this.commander = engine.commander;
    this.reach = new PlayerReach(this.world);
    try { this.reach.update(true); } catch (e) { /* V110: primeiro mapa no carregamento; se falhar, sai no primeiro uso */ }
    this.phase = "poupar"; this.phaseAt = 0; this.clock = 4; this.campaigns = 0; this.muster = null;
    this.safeAnnounced = false;
    this.stats = { phases: {}, mustered: 0, launches: 0, held: 0 };
  }
  setPhase(p, data = {}) {
    if (p === this.phase) return;
    this.phase = p; this.phaseAt = this.world.time;
    this.stats.phases[p] = (this.stats.phases[p] || 0) + 1;
    if (p === "recompor" || p === "poupar") {
      const prof = this.commander.attackProfile; if (prof?._baseWave) prof.waveUnits = prof._baseWave;
      for (const s of this.world.squads) s.mustered = false;
    }
    const map = { poupar: "RIVAL_TESOURO_GUERRA", concentrar: "RIVAL_CONCENTRA", atacar: "RIVAL_GRANDE_ATAQUE", recompor: "RIVAL_RECOMPOE" };
    if (map[p]) rivalEmit(this.world, map[p], data);
  }

  // Reserva que o comandante não pode gastar (tesouro de guerra).
  reserve() {
    // Primeiro a Fortaleza se desenvolve (até o nível 3); depois junta o tesouro de guerra.
    if (this.phase === "atacar" || this.base.hall.level < 3) return {};
    // Poupar: o tesouro inteiro; recrutar: 30% (o resto vira tropa); concentrar/recompor: 60%.
    const share = this.phase === "poupar" ? 1 : this.phase === "recrutar" ? .3 : .6;
    const b = this.base, out = {};
    for (const [k, v] of Object.entries(WAR.chest)) out[k] = Math.min(v * share, b.level.storage * WAR.chestCap);
    return out;
  }
  chestFull() { const b = this.base; return Object.entries(WAR.chest).every(([k, v]) => b.stock[k] >= Math.min(v, b.level.storage * WAR.chestCap)); }

  // Tropas que Caldrogo pode juntar: as da capital + o excedente das guarnições das vilas.
  forces() {
    const w = this.world, A = this.commander.armies, G = this.engine.governors;
    // A reserva separada para guardar a próxima vila não entra na concentração.
    const capital = w.squads.filter(s => s.members[0]?.team === "rival" && !s.province && !s.escorting && !s.expansionReserve && s.members.some(u => !u.dead) && (!A?.armyOf(s) || A.armyOf(s).role === "expedicao"));
    const spare = [];
    for (const g of G?.list || []) {
      let keep = WAR.villageKeep;
      for (const s of g.squads().filter(s => !s.escorting).sort((p, q) => q.members.length - p.members.length)) {
        const n = s.members.filter(u => !u.dead).length;
        if (keep > 0) { keep -= n; continue; }
        spare.push({ s, g });
      }
    }
    const units = capital.reduce((n, s) => n + s.members.filter(u => !u.dead).length, 0) + spare.reduce((n, x) => n + x.s.members.filter(u => !u.dead).length, 0);
    return { capital, spare, units };
  }

  // Enquanto a massa não chega à meta, a comida da Fortaleza vai para soldados, não para colonos.
  armyFirst() { return (this.phase === "recrutar" || this.phase === "concentrar") && this.forces().units < this.massNeeded(); }

  // Quanto juntar: o que foi visto do rei, com folga, nunca menos que WAR.minMass.
  massNeeded() {
    const est = this.engine.model.estimate || { armyPower: 0, towers: 0 };
    const units = Math.ceil(est.armyPower / 4.5 * WAR.margin) + (est.towers || 0) * 3;
    return Math.max(WAR.minMass, Math.min(50, units));
  }
  // Ponto de reunião: a vila mais avançada para o lado do rei; senão, a frente da Fortaleza.
  musterPoint() {
    const w = this.world, G = this.engine.governors, [px, py] = [w.hall.x + 2, w.hall.y + 2];
    const v = (G?.list || []).filter(g => g.t.state === "held").sort((p, q) => Math.hypot(p.core[0] - px, p.core[1] - py) - Math.hypot(q.core[0] - px, q.core[1] - py))[0];
    if (v) return [...v.core];
    const b = this.base, [hx, hy] = [b.hall.x + 2, b.hall.y + 2], d = Math.hypot(px - hx, py - hy) || 1;
    return this.commander.armies?.passable(hx + (px - hx) / d * 12, hy + (py - hy) / d * 12) || [hx, hy];
  }

  update(dt) {
    this.reach.tick(); // V110: alcance refeito aos poucos
    this.clock -= dt;
    if (this.clock > 0 || this.world.result) return;
    this.clock = WAR.think;
    this.announceSafeLand();
    this.think();
  }

  think() {
    const w = this.world, t = w.time, ai = this.commander, f = this.forces(), need = this.massNeeded();
    const since = t - this.phaseAt;
    // Enquanto não for hora do grande ataque, o comandante não sai em expedições pequenas.
    if (this.phase !== "atacar") { if (ai.nextRaidAt < t + 30 && !ai.attacking) { ai.nextRaidAt = t + 30; this.stats.held++; } }
    if (this.phase === "poupar") {
      if (this.chestFull() || since > 240) this.setPhase("recrutar", { tropas: f.units, meta: need });
    } else if (this.phase === "recrutar") {
      if (f.units >= need * .8) { this.muster = this.musterPoint(); this.setPhase("concentrar", { tropas: f.units, meta: need, x: this.muster[0], y: this.muster[1] }); }
    } else if (this.phase === "concentrar") {
      this.assemble(f);
      const ready = this.readyAtMuster();
      const ratio = this.odds(f);
      // Só marcha com a massa reunida de fato (e a conta fechando); demorou demais, volta a recrutar.
      if (f.units >= need * .75 && ready >= need * .75 && ratio >= 1.3) this.launch(f, need, ratio);
      else if (since > WAR.assemble * 3) { if (f.units >= need * .75) this.launch(f, need, ratio); else this.setPhase("recrutar", { tropas: f.units, meta: need }); }
    } else if (this.phase === "atacar") {
      if (!ai.attacking && since > 20 || since > WAR.campaign) this.setPhase("recompor", { campanha: this.campaigns });
    } else if (this.phase === "recompor") {
      if (since > WAR.recompose) this.setPhase("poupar", {});
    }
  }

  // Excedente das vilas e tropas da capital marcham para o ponto de reunião.
  assemble(f) {
    const w = this.world, A = this.commander.armies, [mx, my] = this.muster;
    for (const { s } of f.spare) {
      const old = A?.armyOf(s); if (old) old.squads.delete(s);
      s.province = null; s.armyGoal = null; s.mustered = true; this.stats.mustered++;
    }
    for (const s of [...f.capital, ...f.spare.map(x => x.s)]) {
      s.mustered = true;
      if ((s.defendUntil || 0) > w.time || A?.armyOf(s)) continue;
      const live = s.members.filter(u => !u.dead);
      if (!live.length) continue;
      const [cx, cy] = w.squadCenter({ members: live });
      if (Math.hypot(cx - mx, cy - my) > 5 && (!s.musterOrderAt || w.time - s.musterOrderAt > 15)) { w.moveSquad(s, mx + (Math.random() - .5) * 4, my + (Math.random() - .5) * 4); s.musterOrderAt = w.time; }
    }
  }
  readyAtMuster() {
    const w = this.world, [mx, my] = this.muster || [0, 0];
    return w.units.filter(u => u.team === "rival" && !u.dead && !u.squad?.province && Math.hypot(u.x - mx, u.y - my) < 10).length;
  }
  // Conta de Lanchester: a massa reunida contra o que Caldrogo viu do rei.
  odds(f) {
    const seen = [...this.engine.influence.seen.values()].filter(s => s.kind === "tropa").map(s => ({ type: s.type, hp: UNIT_TYPES[s.type]?.hp || 40 }));
    const mine = [...f.capital, ...f.spare.map(x => x.s)].flatMap(s => s.members.filter(u => !u.dead));
    return seen.length ? lanchesterRatio(mine, seen) : 9;
  }

  launch(f, need, ratio) {
    const ai = this.commander, w = this.world, p = ai.attackProfile;
    this.campaigns++; this.stats.launches++;
    // O grande ataque leva todo mundo que está no ponto de reunião (o perfil deixa passar a massa toda).
    if (p) { p._baseWave ??= p.waveUnits; p.waveUnits = Math.max(p._baseWave, f.units); }
    ai.nextRaidAt = w.time; ai.counterReadyAt = Infinity;
    this.setPhase("atacar", { tropas: f.units, meta: need, razao: +Math.min(ratio, 9).toFixed(1), x: this.muster?.[0], y: this.muster?.[1] });
  }

  // As terras que o rei não alcança, ou que ficam na sombra da Fortaleza, já são de Caldrogo.
  announceSafeLand() {
    if (this.safeAnnounced || this.world.time < 400) return;
    const regions = this.engine.planner?.regions() || [];
    const safe = regions.filter(r => r.amount >= 800 && !this.reach.regionReachable(r) && r.dHome < 90);
    if (!safe.length) { this.safeAnnounced = true; return; }
    this.safeAnnounced = true;
    const total = Math.round(safe.reduce((s, r) => s + r.amount, 0));
    rivalEmit(this.world, "RIVAL_TERRAS_SEGURAS", { quantidade: total, regioes: safe.length, x: safe[0].x, y: safe[0].y });
  }
}

// ---------- Ligações ----------
(() => {
  // Propostas de vila: só onde vale conquistar (longe da Fortaleza, alcançável pelo rei, do lado dele).
  const propose = EconomicPlanner.prototype.propose;
  EconomicPlanner.prototype.propose = function () {
    propose.call(this);
    const war = this.engine.war, w = this.world;
    if (!war) return;
    const all = this.regions(), list = [];
    const [px, py] = [w.hall.x + 2, w.hall.y + 2];
    for (const p of [...this.proposals, ...all.filter(r => !this.proposals.some(q => q.type === r.type && Math.hypot(q.x - r.x, q.y - r.y) < 2))]) {
      const r = p.score != null ? p : { ...p, score: .3, guard: 5, demand: 0 };
      r.dPlayer = Math.hypot(r.x - px, r.y - py);
      if (r.amount < 1200) continue;
      if (r.dHome < LAND.home * LAND.factor) { r.why = "perto: já é de Caldrogo"; continue; }
      if (r.dPlayer < LAND.minPlayer) continue;
      if (!war.reach.regionReachable(r)) { r.why = "o rei não alcança: já é de Caldrogo"; continue; }
      // Para o lado do rei: quanto mais avançada (sem encostar), melhor; e guarda à altura da disputa.
      const forward = r.dHome / (r.dHome + r.dPlayer);
      r.forward = +forward.toFixed(2);
      // Guarda de fundação: até 10 (a vila completa o próprio exército com o quartel dela).
      r.guard = Math.min(10, Math.max(r.guard || 5, 6 + Math.round(forward * 6)));
      r.score = (r.score || .3) * (.5 + CURVES.bell(forward, .55, .18));
      list.push(r);
    }
    list.sort((p, q) => q.score - p.score);
    this.proposals = list.slice(0, 4);
    this.stats.proposals = this.proposals.length;
  };
  // Só as regiões propostas viram vila (com o planejador ativo).
  const options = ProvinceOffice.prototype.options;
  ProvinceOffice.prototype.options = function (exp) {
    const base = options.call(this, exp), planner = this.engine.planner;
    if (!this.engine.war || !planner) return base;
    // A nota vem da proposta (a conta antiga punia a distância; aqui longe é o objetivo).
    return base.filter(o => o.proposal).map(o => ({ ...o, considerations: [clamp(.25 + o.proposal.score * 1.5, 0, 1), clamp(o.cluster.amount / 1500, .4, 1)] }));
  };
  const start = Village.prototype.startRival;
  Village.prototype.startRival = function (...args) {
    const rival = start.apply(this, args);
    const P = this.ai.politics;
    P.war = new WarCouncil(P);
    this.ai.war = P.war;
    const update = P.update.bind(P);
    P.update = dt => { update(dt); P.war.update(dt); };
    return rival;
  };
})();

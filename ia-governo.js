"use strict";
// =========================================================
// V24 — BLOCO 4 · GOVERNO da Fortaleza de Ferro (a cabeça de Caldrogo).
// Fica por cima dos outros três blocos e decide o rumo:
//  • Postura: crescer, expandir, fortificar, pressionar, emboscar, defender.
//  • Muros com intenção: paliçada/muralha da Fortaleza e BLOQUEIO das
//    passagens que as tropas do jogador mais usam perto do que é de Caldrogo.
//  • Responde ao jogador: obra perto da fronteira vira alvo e ameaça;
//    invasão de território chama a guarnição; ataque à Fortaleza gera
//    contra-ataque; muitas atalaias do jogador → fundição para cerco.
//  • Reviravoltas: emboscada na mata, retirada fingida, ataque duplo
//    (isca no Centro + flanco na economia) e a FALSA TRÉGUA.
// Tudo o que decide vira acontecimento: Caldrogo conta, ameaça e se gaba.
// =========================================================
const GOVERN = {
  think: 6, heatCell: 5, heatEvery: 2, heatDecay: .72, blockHeat: 10, maxBlocks: 3,
  ambushFirst: 540, ambushGap: 300, flankLevel: 3, flankChance: .5,
  truceAt: 780, truceLate: 1150, truceWait: 120, truceHonor: 240, betrayChance: .65,
  frontierGap: 240
};

class RivalGovernor {
  constructor(world, base, commander) {
    this.world = world; this.base = base; this.commander = commander;
    this.posture = "crescer"; this.postureSince = 0; this.clock = 4; this.heatClock = 0;
    this.heat = new Map(); this.blocks = []; this.frontierSeen = new WeakSet(); this.frontierAt = -999;
    this.ambushAt = -999; this.aggressedAt = -999; this.priorityTarget = null; this.truce = null;
    this.declared = new Set();
    this.stats = { postures: {}, blocks: 0, ambushes: 0, flanks: 0, threats: 0, truces: 0, betrayals: 0, counter: 0 };
  }
  get eco() { return this.commander.strategy; }
  get armies() { return this.commander.armies; }
  get expansion() { return this.commander.expansion; }
  say(kind, data = {}) { rivalEmit(this.world, kind, data); }

  update(dt) {
    const w = this.world;
    if (w.result) return;
    this.heatClock -= dt;
    if (this.heatClock <= 0) { this.heatClock = GOVERN.heatEvery; this.sampleHeat(); }
    this.truceTick();
    this.clock -= dt;
    if (this.clock > 0) return;
    this.clock = GOVERN.think;
    this.think();
  }

  // ---------- Postura geral ----------
  think() {
    const w = this.world, b = this.base, t = w.time, ai = this.commander;
    const mine = w.units.filter(u => u.team === "rival" && !u.dead);
    const near = w.units.filter(u => u.team === "jogador" && !u.dead && Math.hypot(u.x - b.hall.x - 2, u.y - b.hall.y - 2) < 26);
    const seen = [...ai.memory.values()].length;
    let posture = "crescer";
    if (near.length >= 3) posture = "defender";
    else if (this.truce && this.truce.state !== "fim") posture = "tregua";
    else if (ai.attacking) posture = "pressionar";
    else if (mine.length >= 8 && t >= GOVERN.ambushFirst && t - this.ambushAt > GOVERN.ambushGap) posture = "emboscar";
    else if (this.expansion && this.expansion.active().length < this.expansion.limit() && mine.length >= 6) posture = "expandir";
    else if (b.hall.level >= 2 && t >= 360) posture = "fortificar";
    if (posture !== this.posture) { this.posture = posture; this.postureSince = t; this.stats.postures[posture] = (this.stats.postures[posture] || 0) + 1; }
    void seen;
    // Fortificação acontece em qualquer postura calma; a "fortificar" só tem prioridade.
    if (posture !== "defender") { this.eco?.planTowers(); this.eco?.planWalls(); this.blockPassage(); }
    if (posture === "emboscar") this.planAmbush();
    this.frontier();
    this.siege();
    this.truceStart();
    ai.mode = ({ crescer: "Crescendo", expandir: "Expandindo território", fortificar: "Fortificando", pressionar: "Atacando em bloco", emboscar: "Armando emboscada", defender: "Defendendo a Fortaleza", tregua: "Trégua (?)" })[posture] + " · ataque nível " + ai.attackLevel;
  }

  // ---------- Expedições: alvo e reviravolta do ataque duplo ----------
  expeditionPlan(squads) {
    const w = this.world, t = w.time, eco = this.eco;
    const [hx, hy] = [this.base.hall.x + 2, this.base.hall.y + 2];
    const econ = eco?.raidTarget(hx, hy) || null;
    const counter = t - this.aggressedAt < 90;
    if (counter) this.stats.counter++;
    if (this.betrayRaid) { this.betrayRaid = false; return { main: econ || w.hall, kind: "traicao", label: "trégua quebrada" }; }
    if (this.priorityTarget && w.isAlive(this.priorityTarget)) {
      const target = this.priorityTarget; this.priorityTarget = null;
      return { main: target, kind: counter ? "contra" : "fronteira", label: BUILDINGS[target.kind]?.name || "fronteira" };
    }
    if (!counter && squads.length >= 3 && this.commander.attackLevel >= GOVERN.flankLevel && econ && Math.random() < GOVERN.flankChance) {
      this.stats.flanks++;
      return { main: w.hall, flank: econ, kind: "dupla" };
    }
    return { main: econ || w.hall, kind: counter ? "contra" : econ ? "economia" : "centro", label: econ ? (econ.isWorker ? "aldeões" : BUILDINGS[econ.kind]?.name) : "Centro" };
  }

  // ---------- Território: declarar, defender, vingar ----------
  declare(t) {
    if (this.declared.has(t)) return;
    this.declared.add(t);
    this.say("RIVAL_DECLARA_TERRITORIO", { type: t.type, x: t.x, y: t.y, lugar: RESOURCE_PLACE[t.type] });
  }
  invaded(t, units, workers) {
    // Aldeão do jogador em terra de Caldrogo vira alvo da próxima expedição.
    if (workers.length && !units.length) this.priorityTarget = workers[0];
    if (units.length >= 3 && this.commander.nextRaidAt > this.world.time + 40) this.commander.nextRaidAt = this.world.time + 40;
  }
  lost(t) { this.commander.nextRaidAt = Math.min(this.commander.nextRaidAt, this.world.time + 60); void t; }

  // Obras do jogador encostadas no que é de Caldrogo: ameaça e marca como alvo.
  frontier() {
    const w = this.world, exp = this.expansion;
    if (!exp || w.time - this.frontierAt < GOVERN.frontierGap) return;
    for (const s of w.buildings) {
      if (s.dead || this.frontierSeen.has(s) || BUILDINGS[s.kind]?.wall) continue;
      const claim = exp.owns(s.x + 1, s.y + 1, 8);
      if (!claim) continue;
      this.frontierSeen.add(s);
      this.frontierAt = w.time; this.stats.threats++;
      this.priorityTarget = s;
      this.say("RIVAL_AMEACA_FRONTEIRA", { x: s.x, y: s.y, obra: BUILDINGS[s.kind]?.name || "obra", lugar: claim.kind === "fortaleza" ? "Fortaleza" : RESOURCE_PLACE[claim.type] });
      return;
    }
  }

  siege() {
    const eco = this.eco;
    if (!eco || eco.playerTowers < 2 || this.base.buildings.some(s => s.kind === "fundicao" && !s.dead) || !this.base.canPay(BUILDINGS.fundicao.cost)) return;
    if (this.commander.build("fundicao")) this.say("RIVAL_PREPARA_CERCO", { towers: eco.playerTowers });
  }

  // ---------- Bloqueio das passagens que o jogador usa ----------
  sampleHeat() {
    const w = this.world, C = GOVERN.heatCell, exp = this.expansion;
    for (const u of w.units) {
      if (u.team !== "jogador" || u.dead) continue;
      const last = u.govLast; u.govLast = [u.x, u.y];
      if (!last) continue;
      const vx = u.x - last[0], vy = u.y - last[1];
      if (vx * vx + vy * vy < .25) continue; // só quem está passando
      if (!exp?.owns(u.x, u.y, 18)) continue;
      const key = Math.floor(u.x / C) + ":" + Math.floor(u.y / C);
      const h = this.heat.get(key) || { n: 0, vx: 0, vy: 0, x: (Math.floor(u.x / C) + .5) * C, y: (Math.floor(u.y / C) + .5) * C };
      h.n++; h.vx += vx; h.vy += vy;
      this.heat.set(key, h);
    }
  }

  blockPassage() {
    const w = this.world, b = this.base, eco = this.eco;
    const hot = [...this.heat.values()].sort((p, q) => q.n - p.n)[0];
    for (const h of this.heat.values()) h.n *= GOVERN.heatDecay;
    if (!hot || hot.n < GOVERN.blockHeat || this.blocks.length >= GOVERN.maxBlocks || !eco) return;
    const [hx, hy] = [b.hall.x + 2, b.hall.y + 2], [px, py] = [w.hall.x + 2, w.hall.y + 2];
    if (Math.hypot(hot.x - hx, hot.y - hy) < 11 || Math.hypot(hot.x - px, hot.y - py) < 26) return;
    if (this.blocks.some(k => Math.hypot(k.x - hot.x, k.y - hot.y) < 8)) return;
    const kind = b.hall.level >= 3 && b.stock.pedra >= 120 ? "muralha" : "palicada";
    if (kind === "palicada" && b.stock.madeira < 40) return;
    const d = Math.hypot(hot.vx, hot.vy) || 1, dx = hot.vx / d, dy = hot.vy / d;
    // Linha atravessada na direção em que as tropas do jogador passam.
    const a = [Math.round(hot.x + dy * 4), Math.round(hot.y - dx * 4)], e = [Math.round(hot.x - dy * 4), Math.round(hot.y + dx * 4)];
    const crew = eco.builders(hot.x, hot.y, 2);
    if (!crew.length) return;
    const placed = b.placeWall(kind, a[0], a[1], e[0], e[1], crew);
    if (!Array.isArray(placed) || !placed.length) return;
    // O caminho entre as duas aldeias precisa continuar existindo (o desvio fica por conta do jogador).
    const exits = b.around(b.hall.x, b.hall.y, HALL_SIZE);
    const route = exits.length && b.path(exits[0][0], exits[0][1], w.around(w.hall.x, w.hall.y, HALL_SIZE));
    if (!route) { for (const s of placed) b.removeBuilding(s); hot.n = 0; return; }
    hot.n = 0;
    this.blocks.push({ x: hot.x, y: hot.y, kind, at: w.time });
    this.stats.blocks++;
    // Atalaia junto do bloqueio quando há pedra.
    if (b.stock.pedra >= b.buildingCost("torre").pedra + 20) { const spot = eco.siteNear(hot.x - dx * 3, hot.y - dy * 3, BUILDINGS.torre.size, 1, 5); if (spot) eco.place("torre", ...spot); }
    this.say("RIVAL_BLOQUEIA_PASSAGEM", { x: hot.x, y: hot.y, building: kind, trechos: placed.length });
  }

  // ---------- Emboscada ----------
  forestSpot(tx, ty, min = 5, max = 11) {
    const w = this.world, [px, py] = [w.hall.x + 2, w.hall.y + 2];
    const towers = w.buildings.filter(s => s.kind === "torre" && !s.dead);
    let best = null, bestScore = 0;
    for (let r = min; r <= max; r += 2) for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2 + r, x = Math.floor(tx + Math.cos(a) * r), y = Math.floor(ty + Math.sin(a) * r);
      if (!inside(x, y) || w.blocked(x, y) || w.water?.wet?.[indexOfTile(x, y)]) continue;
      if (Math.hypot(x - px, y - py) < 16 || towers.some(s => Math.hypot(s.x + s.size / 2 - x, s.y + s.size / 2 - y) < 11)) continue;
      let trees = 0;
      for (let yy = y - 3; yy <= y + 3; yy++) for (let xx = x - 3; xx <= x + 3; xx++) if (inside(xx, yy) && w.nodes.get(indexOfTile(xx, yy))?.type === "madeira") trees++;
      const score = trees + (w.forest?.[indexOfTile(x, y)] || 0) * 4;
      if (score > bestScore) { bestScore = score; best = [x + .5, y + .5]; }
    }
    return bestScore >= 3 ? best : null;
  }

  planAmbush(opts = {}) {
    const w = this.world, armies = this.armies, eco = this.eco;
    if (!armies || armies.armies.some(a => a.role === "emboscada")) return null;
    const free = armies.freeSquads();
    if (free.length < 2 && !opts.force) return null;
    const [hx, hy] = [this.base.hall.x + 2, this.base.hall.y + 2];
    // Onde o jogador trabalha longe de casa; senão, a passagem mais usada.
    const prey = opts.target || eco?.raidTarget(hx, hy) || null;
    const hot = [...this.heat.values()].sort((p, q) => q.n - p.n)[0];
    // Sem presa nem passagem conhecida: a estrada entre as duas aldeias, mais perto do jogador.
    const [px, py] = [w.hall.x + 2, w.hall.y + 2];
    const road = [px + (hx - px) * .4, py + (hy - py) * .4];
    const at = prey ? (prey.isBuilding ? [prey.x + 1, prey.y + 1] : [prey.x, prey.y]) : hot && hot.n >= 3 ? [hot.x, hot.y] : road;
    if (!at) return null;
    const spot = this.forestSpot(at[0], at[1]) || (at === road ? this.forestSpot(at[0], at[1], 3, 15) : null);
    if (!spot) { this.ambushAt = w.time - GOVERN.ambushGap + 60; return null; }
    const squads = free.slice(-Math.min(2, Math.max(1, free.length - 1)));
    const a = armies.form(squads, "emboscada", { spot, strike: opts.strike || null, betrayal: Boolean(opts.betrayal), timeout: opts.timeout, reason: prey ? "economia" : at === road ? "estrada" : "passagem" });
    if (!a) return null;
    this.ambushAt = w.time; this.stats.ambushes++;
    return a;
  }

  // ---------- Falsa trégua ----------
  truceStart() {
    const w = this.world, t = w.time;
    if (this.truce || t < GOVERN.truceAt) return;
    const exp = this.expansion;
    const hurt = exp?.stats.lost > 0 || this.commander.raids >= 2;
    if (!hurt && t < GOVERN.truceLate) return;
    this.truce = { state: "proposta", at: t };
    this.stats.truces++;
    this.commander.nextRaidAt = Math.max(this.commander.nextRaidAt, t + GOVERN.truceWait + 60);
    this.say("RIVAL_PROPOE_TREGUA", {});
  }

  // A resposta do rei chega pela carta (cartas.js chama answerTruce).
  answerTruce(kind) {
    const tr = this.truce;
    if (!tr || tr.state !== "proposta") return;
    const w = this.world, t = w.time;
    tr.answer = kind || "RESERVA"; tr.answeredAt = t;
    if (tr.answer === "ACEITAR") {
      if (Math.random() < GOVERN.betrayChance) {
        tr.state = "traicao"; tr.strikeAt = t + 90 + Math.random() * 60;
        const [hx, hy] = [this.base.hall.x + 2, this.base.hall.y + 2];
        const target = this.eco?.raidTarget(hx, hy) || null;
        tr.army = this.planAmbush({ force: true, betrayal: true, target, strike: target, timeout: 400 });
        this.commander.nextRaidAt = Math.max(this.commander.nextRaidAt, tr.strikeAt + 40);
      } else {
        tr.state = "honrada"; tr.until = t + GOVERN.truceHonor;
        this.commander.nextRaidAt = Math.max(this.commander.nextRaidAt, tr.until);
      }
    } else {
      // Recusou ou desconversou: expedição punitiva logo em seguida.
      tr.state = "fim"; tr.end = t;
      this.commander.nextRaidAt = Math.min(this.commander.nextRaidAt, t + 35);
      this.aggressedAt = t; // a próxima expedição é tratada como resposta
      this.say("RIVAL_TREGUA_RECUSADA", { resposta: tr.answer });
    }
  }

  truceTick() {
    const tr = this.truce, w = this.world, t = w.time;
    if (!tr) return;
    if (tr.state === "proposta" && t - tr.at > GOVERN.truceWait + 30) this.answerTruce("RESERVA");
    if (tr.state === "traicao" && t >= tr.strikeAt) {
      const a = tr.army && !tr.army.dead ? tr.army : null;
      if (a) { a.springNow = true; if (a.state === "emboscado") this.armies.spring(a, []); else a.springNow = true; }
      else { this.betrayRaid = true; this.commander.nextRaidAt = t; } // sem emboscada: a traição vem como expedição
      this.stats.betrayals++;
      tr.state = "fim"; tr.end = t;
      this.commander.nextRaidAt = Math.min(this.commander.nextRaidAt, t + 20);
    }
    if (tr.state === "honrada" && t >= tr.until) { tr.state = "fim"; tr.end = t; this.say("RIVAL_TREGUA_FIM", {}); this.commander.nextRaidAt = t + 10; }
  }

  // Resumo para os relatórios de Lourenço (só o que o rei pode saber).
  report() {
    const w = this.world;
    const army = w.units.filter(u => u.team === "rival" && !u.dead);
    return { soldados: army.length, territorios: this.expansion?.active().filter(t => t.state === "held").length || 0, muros: this.blocks.length, postura: this.posture, nivel: this.base.hall.level };
  }
}

(() => {
  const start = Village.prototype.startRival;
  Village.prototype.startRival = function (...args) {
    const rival = start.apply(this, args);
    const ai = this.ai;
    ai.governor = new RivalGovernor(this, rival, ai);
    const update = ai.update.bind(ai);
    ai.update = dt => { update(dt); ai.governor.update(dt); };
    // Ataques à Fortaleza ficam na memória do governo (contra-ataque).
    const note = ai.noteAggression.bind(ai);
    ai.noteAggression = (target, from) => { if (from?.team === "jogador") ai.governor.aggressedAt = this.time; return note(target, from); };
    ai.blocks = { economia: ai.strategy, exercitos: ai.armies, expansao: ai.expansion, governo: ai.governor };
    return rival;
  };
})();

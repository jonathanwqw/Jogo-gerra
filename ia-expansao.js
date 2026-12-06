"use strict";
// =========================================================
// V24 — BLOCO 3 · EXPANSÃO da Fortaleza de Ferro.
// Amplia a área de Caldrogo no mapa para proteger os mantimentos futuros do
// trono: escolhe regiões de recurso, manda uma GUARNIÇÃO (exército do
// bloco 2), declara o território como dele, ergue posto e atalaia (bloco 1
// e governo), expulsa quem entra e abandona o que ficou caro demais.
// Território: { type, x, y, nodes, state: reivindicando → held →
//               perdido | esgotado, garrison, claimedAt, heldAt }
// =========================================================
const EXPANSION = { think: 5, radius: 10, firstAt: 420, gap: 150, holdUnits: 3, invasionCooldown: 150, minGarrison: 4 };
const RESOURCE_PLACE = { madeira: "mata", pedra: "pedreira", ouro: "mina de ouro", comida: "campo de frutos" };

class RivalExpansion {
  constructor(world, base, commander) {
    this.world = world; this.base = base; this.commander = commander;
    this.territories = []; this.clock = 3; this.nextAt = EXPANSION.firstAt;
    this.stats = { claims: 0, held: 0, lost: 0, exhausted: 0, invasions: 0 };
  }
  get eco() { return this.commander.strategy; }
  get armies() { return this.commander.armies; }
  active() { return this.territories.filter(t => t.state === "reivindicando" || t.state === "held"); }
  primary() { const a = this.active(); return a.find(t => t.state === "held") || a[0] || null; }
  limit() { const l = this.base.hall.level; return l >= 5 ? 3 : l >= 4 ? 2 : l >= 2 ? 1 : 0; }
  // O que pertence a Caldrogo: perto da Fortaleza ou dentro de um território.
  owns(x, y, margin = 0) {
    const h = this.base.hall;
    if (Math.hypot(x - h.x - 2, y - h.y - 2) < 24 + margin) return { kind: "fortaleza" };
    return this.active().find(t => Math.hypot(x - t.x, y - t.y) < EXPANSION.radius + margin) || null;
  }

  update(dt) {
    this.clock -= dt;
    if (this.clock > 0 || this.world.result) return;
    this.clock = EXPANSION.think;
    for (const t of this.active()) this.tend(t);
    this.claim();
  }

  left(t) { const w = this.world; return t.nodes.filter(n => n.amount > 0 && w.nodes.get(indexOfTile(n.x, n.y)) === n).length; }

  tend(t) {
    const w = this.world, time = w.time;
    if (!this.left(t)) {
      // Vila com governador não morre com a jazida: passa a explorar o entorno.
      const gov = this.commander.politics?.governors?.of(t);
      if (!gov || !gov.refreshNodes()) { this.close(t, "esgotado", "RIVAL_REGIAO_ESGOTADA"); return; }
    }
    const g = t.garrison && !t.garrison.dead ? t.garrison : null;
    const guards = w.units.filter(u => u.team === "rival" && !u.dead && Math.hypot(u.x - t.x, u.y - t.y) < EXPANSION.radius);
    const intruders = w.units.filter(u => u.team === "jogador" && !u.dead && Math.hypot(u.x - t.x, u.y - t.y) < EXPANSION.radius + 2);
    const workers = w.workers.filter(a => !a.dead && Math.hypot(a.x - t.x, a.y - t.y) < EXPANSION.radius);
    if (t.state === "reivindicando") {
      if (!g) { t.garrison = this.raise(t); if (!t.garrison && time - t.claimedAt > 240) this.close(t, "perdido", null); return; }
      if (guards.length >= EXPANSION.holdUnits) {
        t.state = "held"; t.heldAt = time; this.stats.held++;
        rivalEmit(w, "RIVAL_DOMINA_REGIAO", { type: t.type, x: t.x, y: t.y, army: guards.length, lugar: RESOURCE_PLACE[t.type] });
        this.commander.governor?.declare(t);
      }
      return;
    }
    // Invasão: o jogador entrou no que Caldrogo chama de seu.
    if ((intruders.length || workers.length) && time - (t.invadedAt || -999) > EXPANSION.invasionCooldown) {
      t.invadedAt = time; this.stats.invasions++;
      rivalEmit(w, "RIVAL_TERRITORIO_INVADIDO", { type: t.type, x: t.x, y: t.y, tropas: intruders.length, aldeoes: workers.length, lugar: RESOURCE_PLACE[t.type] });
      this.commander.governor?.invaded(t, intruders, workers);
    }
    if (!g && !guards.length) {
      if (intruders.length >= 2) { this.close(t, "perdido", "RIVAL_ABANDONA_REGIAO"); this.commander.governor?.lost(t); return; }
      t.garrison = this.raise(t);
    }
  }

  close(t, state, event) {
    t.state = state; t.closedAt = this.world.time;
    if (state === "perdido") this.stats.lost++;
    if (state === "esgotado") this.stats.exhausted++;
    if (t.garrison && !t.garrison.dead) this.armies?.dissolve(t.garrison);
    t.garrison = null;
    if (event) rivalEmit(this.world, event, { type: t.type, x: t.x, y: t.y, lugar: RESOURCE_PLACE[t.type] });
    this.nextAt = Math.max(this.nextAt, this.world.time + (state === "perdido" ? 180 : 90));
  }

  // Guarnição: 1–2 esquadrões livres (sem desfalcar a defesa de casa).
  raise(t) {
    const armies = this.armies;
    if (!armies) return null;
    const free = armies.freeSquads();
    if (free.length < 2) return null; // sempre deixa ao menos um esquadrão em casa
    const pick = [];
    let n = 0;
    const want = Math.max(EXPANSION.minGarrison, t.guardNeed || 0);
    for (const s of free.slice().reverse()) { if (free.length - pick.length <= 1) break; pick.push(s); n += s.members.filter(u => !u.dead).length; if (n >= want || pick.length >= 3) break; }
    if (n < 3) return null;
    const [hx, hy] = [this.world.hall.x + 2, this.world.hall.y + 2], d = Math.hypot(hx - t.x, hy - t.y) || 1;
    // A guarnição fica entre a região e o jogador.
    const station = armies.passable(t.x + (hx - t.x) / d * 3, t.y + (hy - t.y) / d * 3) || [t.x, t.y];
    return armies.form(pick, "guarnicao", { station, territory: t });
  }

  claim() {
    const w = this.world, b = this.base, eco = this.eco;
    if (!eco || w.time < this.nextAt || this.active().length >= this.limit()) return;
    if (this.commander.governor?.posture === "defender") return;
    if (!eco.clusters.length) return;
    let type = eco.neededType();
    if (!type && b.hall.level >= 2) {
      // Ambição: o recurso com menor estoque relativo ao custo do próximo nível.
      const goal = b.nextLevel?.cost || { pedra: 400, ouro: 300, madeira: 800 };
      type = ["pedra", "ouro", "madeira"].sort((p, q) => b.stock[p] / (goal[p] || 200) - b.stock[q] / (goal[q] || 200))[0];
    }
    if (!type) return;
    const campable = type !== "ouro" && b.hall.level >= CAMP_BONUS.minLevel;
    const maxD = campable ? STRATEGY.zoneMaxDistance : 34;
    const taken = c => this.territories.some(t => (t.state !== "perdido" || w.time - t.closedAt < 300) && Math.hypot(t.x - c.x, t.y - c.y) < EXPANSION.radius * 1.6);
    const candidates = eco.clusters.filter(c => c.type === type && c.dHome > STRATEGY.nearHome && c.dHome < maxD && c.amount >= (type === "madeira" ? 400 : 500) && !taken(c));
    if (!candidates.length) { this.nextAt = w.time + 30; return; }
    const [px, py] = [w.hall.x + 2, w.hall.y + 2];
    const score = c => c.amount / (c.dHome + 8) * (c.dPlayer < 20 ? .35 : 1) * (Math.hypot(c.x - px, c.y - py) < c.dHome ? .75 : 1);
    const best = candidates.reduce((a, c) => score(c) > score(a) ? c : a);
    const t = { type, x: best.x, y: best.y, nodes: best.nodes, amount: best.amount, dHome: best.dHome, dPlayer: best.dPlayer, state: "reivindicando", claimedAt: w.time, id: this.territories.length + 1 };
    t.garrison = this.raise(t);
    if (!t.garrison) { this.nextAt = w.time + 25; return; }
    this.territories.push(t);
    this.stats.claims++;
    this.nextAt = w.time + EXPANSION.gap;
    rivalEmit(w, "RIVAL_MARCHA_REGIAO", { type, x: t.x, y: t.y, contested: best.dPlayer < best.dHome, lugar: RESOURCE_PLACE[type], army: t.garrison.name });
  }
}

(() => {
  const start = Village.prototype.startRival;
  Village.prototype.startRival = function (...args) {
    const rival = start.apply(this, args);
    const ai = this.ai;
    ai.expansion = new RivalExpansion(this, rival, ai);
    const update = ai.update.bind(ai);
    ai.update = dt => { update(dt); ai.expansion.update(dt); };
    return rival;
  };
})();

"use strict";
// =========================================================
// V22/V24 — BLOCO 1 · ECONOMIA da Fortaleza de Ferro (Lorde Dário Caldrogo).
// A IA rival agora tem quatro blocos:
//   1. Economia (ia.js + este arquivo): aldeões, prédios, postos, comida.
//   2. Exércitos (ia-exercitos.js): tropas em blocos, marchas e emboscadas.
//   3. Expansão (ia-expansao.js): territórios de recurso com guarnição.
//   4. Governo (ia-governo.js): postura geral, muros, ameaças e reviravoltas.
// Este bloco pensa em RECURSOS:
//  1. Lê o mapa: agrupa as jazidas por região e mede a viagem dos aldeões.
//  2. Postos: com o Centro nível 3, ergue Madeireira/Pedreira junto da jazida
//     que os aldeões exploram longe da base (viagens curtas).
//  3. Regiões: quando o recurso perto da base acaba, escolhe uma região rica,
//     manda o exército guardá-la, depois leva aldeões, Atalaia e posto.
//  4. Atalaias: cobre jazidas exploradas, postos e o caminho vindo do jogador.
//  5. Muros: paliçada (e depois muralha) voltada para o jogador, sempre com
//     passagem — conferida por caminho real antes de manter os trechos.
//  6. Ataques econômicos: prefere aldeões em jazidas distantes, postos,
//     moinhos e fazendas; evita alvos cobertos por Atalaias do jogador.
// Cada decisão relevante gera um acontecimento narrativo (cartas.js).
// =========================================================
const STRATEGY = {
  think: 4, survey: 20, cell: 8,
  tripForCamp: 12, campRadius: 5,
  nearHome: 22, zoneMaxDistance: 70, zoneHold: 6, zoneArmy: 4,
  towerGap: 8, towerStoneReserve: 50, wallRadius: 13, wallHalf: 6, wallGap: 1,
  raidTowerAvoid: 9
};

// Acontecimentos da IA viram cartas de Caldrogo e conselhos de Lourenço (cartas.js).
function rivalEmit(world, kind, data = {}) {
  const q = world.narrativeQueue || (world.narrativeQueue = []);
  q.push({ kind, time: world.time, ...data });
  if (q.length > 80) q.splice(0, q.length - 80);
}

class RivalStrategist {
  constructor(world, base, commander) {
    this.world = world; this.base = base; this.commander = commander;
    this.thinkIn = 8; this.surveyIn = 0; this.job = null;
    this.clusters = []; this.zone = null; this.walls = 0; this.wallPlan = null;
    this.playerTowers = 0; this.stats = { thinks: 0, camps: 0, towers: 0, walls: 0, zones: 0, raidsEconomic: 0 };
    this.log = [];
  }

  emit(kind, data = {}) { rivalEmit(this.world, kind, data); this.log.push(kind); }

  // A região de recurso atual vem do bloco de expansão (território mais recente).
  get zone() { if(this.base.isGnomeFaction)return this._zone||null;return this.world.ai?.expansion?.primary() || this._zone || null; }
  set zone(value) { this._zone = value; }

  update(dt) {
    this.tickWallCheck(); // V110
    this.thinkIn -= dt; this.surveyIn -= dt;
    if (this.thinkIn <= 0 && !this.job) { this.thinkIn = STRATEGY.think; this.job = this.think(); this.stats.thinks++; }
    for (let i = 0; i < 4 && this.job; i++) if (this.job.next().done) this.job = null;
  }

  hallCenter(v = this.base) { return [v.hall.x + 2, v.hall.y + 2]; }
  towardPlayer() {
    const [rx, ry] = this.hallCenter(), [px, py] = this.hallCenter(this.world);
    const d = Math.hypot(px - rx, py - ry) || 1;
    return [(px - rx) / d, (py - ry) / d];
  }

  // ---------- 1. Leitura do mapa ----------
  *surveySteps() {
    const cells = new Map(), C = STRATEGY.cell;
    let i = 0;
    for (const n of this.world.nodes.values()) {
      if (++i % 600 === 0) yield;
      if (n.amount <= 0) continue;
      const key = n.type + ":" + Math.floor(n.x / C) + ":" + Math.floor(n.y / C);
      let c = cells.get(key);
      if (!c) { c = { type: n.type, x: 0, y: 0, amount: 0, count: 0, nodes: [] }; cells.set(key, c); }
      c.x += n.x; c.y += n.y; c.amount += n.amount; c.count++; c.nodes.push(n);
    }
    const [rx, ry] = this.hallCenter(), [px, py] = this.hallCenter(this.world);
    this.clusters = [...cells.values()].filter(c => c.count >= 2).map(c => {
      c.x /= c.count; c.y /= c.count;
      c.dHome = Math.hypot(c.x - rx, c.y - ry); c.dPlayer = Math.hypot(c.x - px, c.y - py);
      return c;
    });
    this.playerTowers = this.world.buildings.filter(b => b.kind === "torre" && b.done && !b.dead).length;
  }

  clusterNear(x, y, type, radius = 6) {
    let best = null, bd = radius * radius;
    for (const c of this.clusters) if (c.type === type) { const d = (c.x - x) ** 2 + (c.y - y) ** 2; if (d < bd) { bd = d; best = c; } }
    return best;
  }

  // Lugar livre e alcançável para uma construção perto de um ponto.
  siteNear(x, y, size, minR = 1, maxR = STRATEGY.campRadius, avoid = null) {
    const b = this.base;
    for (let r = minR; r <= maxR; r++) {
      for (let k = 0; k < 16; k++) {
        const a = k / 16 * Math.PI * 2 + r * .37;
        const sx = Math.round(x + Math.cos(a) * r - size / 2), sy = Math.round(y + Math.sin(a) * r - size / 2);
        if (sx < 3 || sy < 3 || sx + size >= SIZE - 3 || sy + size >= SIZE - 3) continue;
        if (avoid && avoid(sx, sy)) continue;
        if (b.placementProblem(sx, sy, size)) continue;
        if (b.around(sx, sy, size).length < size * 3) continue;
        return [sx, sy];
      }
    }
    return null;
  }

  builders(x, y, n = 2) {
    const b = this.base;
    return b.workers.filter(a => !a.dead && !a.province && !a.caravan && !a.campaign && !a.prospecting && !a.trip && a.task !== "construir" && !a.cargo)
      .sort((a, c) => (typeof jzBusyRank === "function" ? jzBusyRank(a) - jzBusyRank(c) : 0) || distanceSq(a.x, a.y, x, y) - distanceSq(c.x, c.y, x, y)).slice(0, n);
  }

  place(kind, x, y, n = 2) {
    const b = this.base, spec = BUILDINGS[kind];
    if (!b.canPay(b.buildingCost(kind)) || b.buildRequirement(kind)) return null;
    const crew = this.builders(x + spec.size / 2, y + spec.size / 2, n);
    if (!crew.length) return null;
    const site = b.placeBuilding(kind, x, y, crew, true);
    return typeof site === "object" ? site : null;
  }

  // ---------- 2. Postos junto das jazidas exploradas ----------
  planCamps() {
    const b = this.base;
    if (b.hall.level < CAMP_BONUS.minLevel || b.buildings.filter(s => !s.done && !s.province).length >= 2) return;
    // Região dominada de madeira/pedra: o Posto vai junto com a guarda.
    for (const z of (this.base.isGnomeFaction?[]:this.world.ai?.expansion?.territories) || (this.zone ? [this.zone] : [])) {
      if (z.state !== "held" || z.type === "comida") continue;
      const kind = z.type === "madeira" ? "madeireira" : z.type === "ouro" ? "mina" : "pedreira";
      if (!b.buildings.some(s => s.kind === kind && !s.dead && Math.hypot(s.x + 1 - z.x, s.y + 1 - z.y) < 8)) {
        const spot = this.siteNear(z.x, z.y, 2, 1, STRATEGY.campRadius + 2);
        if (spot && this.place(kind, ...spot)) { this.stats.camps++; this.emit("RIVAL_POSTO", { building: kind, x: spot[0] + 1, y: spot[1] + 1, regiao: true }); return; }
      }
    }
    for (const [type, kind] of [["madeira", "madeireira"], ["pedra", "pedreira"], ["ouro", "mina"]]) {
      const gatherers = b.workers.filter(a => a.task === "coletar" && a.target?.type === type && !a.dead && !a.province);
      if (gatherers.length < 2) continue;
      // Viagem média até o ponto de entrega mais próximo que aceita esse recurso.
      let total = 0;
      for (const a of gatherers) {
        const drop = b.dropSiteFor({ x: a.target.x, y: a.target.y, cargoType: type });
        total += Math.hypot(a.target.x - (drop.x + drop.size / 2), a.target.y - (drop.y + drop.size / 2));
      }
      const trip = total / gatherers.length;
      if (trip < STRATEGY.tripForCamp) continue;
      // Centro de gravidade dos coletores: o posto vai para onde o trabalho está.
      const tx = gatherers.reduce((s, a) => s + a.target.x, 0) / gatherers.length, ty = gatherers.reduce((s, a) => s + a.target.y, 0) / gatherers.length;
      if (b.buildings.some(s => s.kind === kind && !s.dead && Math.hypot(s.x + 1 - tx, s.y + 1 - ty) < 8)) continue;
      const spot = this.siteNear(tx, ty, 2, 1, STRATEGY.campRadius);
      if (!spot) continue;
      const camp = this.place(kind, ...spot);
      if (camp) { this.stats.camps++; this.emit("RIVAL_POSTO", { building: kind, x: spot[0] + 1, y: spot[1] + 1, trip: Math.round(trip) }); return; }
    }
  }

  // ---------- 3. Região a ocupar quando o recurso de casa acaba ----------
  neededType() {
    const b = this.base, [hx, hy] = this.hallCenter();
    // O que falta perto de casa e é necessário (pedra/ouro para níveis e cerco; madeira sempre).
    const order = ["ouro", "pedra", "madeira"].filter(t => !b.nearestResource(t, hx, hy, STRATEGY.nearHome));
    return order.sort((a, c) => b.stock[a] - b.stock[c])[0] || null;
  }

  planZone() {
    const b = this.base, w = this.world;
    if (this.zone) {
      const c = this.zone;
      const left = c.nodes.filter(n => n.amount > 0 && w.nodes.get(indexOfTile(n.x, n.y)) === n).length;
      const army = w.units.filter(u => u.team === "rival" && !u.dead && Math.hypot(u.x - c.x, u.y - c.y) < STRATEGY.zoneHold + 2).length;
      if (!left) { this.emit("RIVAL_REGIAO_ESGOTADA", { type: c.type, x: c.x, y: c.y }); this.zone = null; this.nextZoneAt = w.time + 120; return; }
      if (c.state === "securing" && army >= STRATEGY.zoneArmy) {
        c.state = "held"; c.heldAt = w.time;
        this.emit("RIVAL_DOMINA_REGIAO", { type: c.type, x: c.x, y: c.y, army });
      } else if (c.state === "held" && army === 0 && w.time - c.heldAt > 30 && c.lostCheck !== true) {
        // Perdeu a guarda e o jogador está por perto: recua e repensa.
        const players = w.units.filter(u => u.team === "jogador" && !u.dead && Math.hypot(u.x - c.x, u.y - c.y) < 12).length;
        if (players >= 2) { this.emit("RIVAL_ABANDONA_REGIAO", { type: c.type, x: c.x, y: c.y }); this.zone = null; this.nextZoneAt = w.time + 180; }
      }
      return;
    }
    if (w.time < (this.nextZoneAt || 0)) return;
    // Necessidade (o recurso de casa acabou) ou ambição (nível 2+: cobiça uma jazida rica de ouro/pedra).
    let type = this.neededType();
    // Ambição só quando dá para sustentar: com Posto (nível 3) para madeira/pedra.
    if (!type && b.hall.level >= CAMP_BONUS.minLevel && w.time >= 540) type = "pedra";
    if (!type) return;
    const campable = type !== "ouro" && b.hall.level >= CAMP_BONUS.minLevel;
    const [px, py] = this.hallCenter(w);
    // Sem Posto possível (ouro, ou antes do nível 3), só regiões não muito longe: a viagem até o Centro precisa compensar.
    const maxD = campable ? STRATEGY.zoneMaxDistance : 30;
    const candidates = this.clusters.filter(c => c.type === type && c.dHome > STRATEGY.nearHome && c.dHome < maxD && c.amount >= (type === "madeira" ? 400 : 500));
    if (!candidates.length) return;
    // Rico, perto de casa e longe do jogador: dominar sem começar a guerra no portão dele.
    const score = c => c.amount / (c.dHome + 8) * (c.dPlayer < 20 ? .4 : 1) * (Math.hypot(c.x - px, c.y - py) < c.dHome ? .7 : 1);
    const best = candidates.reduce((a, c) => score(c) > score(a) ? c : a);
    this.zone = { type, x: best.x, y: best.y, nodes: best.nodes, amount: best.amount, state: "securing", since: w.time, dHome: best.dHome };
    this.stats.zones++;
    this.emit("RIVAL_MARCHA_REGIAO", { type, x: best.x, y: best.y, contested: best.dPlayer < best.dHome });
  }

  // Guarnições e emboscadas agora são do bloco de exércitos.
  guardSquad() { return null; }
  guardPost() { return null; }

  // Coletores do recurso da região passam a trabalhar nela depois que a guarda chega.
  directWorkers() {
    const z = this.zone, b = this.base;
    if (!z || z.state !== "held" || z.province?.governor) return; // província com governador cuida dos próprios aldeões
    // Só leva aldeões se houver onde entregar perto (Posto pronto) ou se a região for próxima.
    const drop = b.dropSiteFor({ x: z.x, y: z.y, cargoType: z.type });
    if (Math.hypot(drop.x + drop.size / 2 - z.x, drop.y + drop.size / 2 - z.y) > 10 && z.dHome > 30) return;
    let moved = 0;
    for (const a of b.workers) {
      if (moved >= 2) break;
      if (a.dead || a.cargo || a.task === "construir" || a.province || a.caravan) continue;
      const wrongType = a.task !== "coletar" || a.target?.type !== z.type;
      const far = a.target && Math.hypot(a.target.x - z.x, a.target.y - z.y) > 8;
      if (!wrongType && !far) continue;
      if (wrongType && b.workers.filter(v => v.task === "coletar" && v.target?.type === z.type).length >= Math.max(3, b.workers.length / 3)) continue;
      const node = z.nodes.find(n => n.amount > 0 && b.nodes.get(indexOfTile(n.x, n.y)) === n);
      if (node && b.gather(a, node)) moved++;
    }
  }

  // ---------- 4. Atalaias com propósito ----------
  planTowers() {
    const b = this.base, w = this.world;
    const towers = b.buildings.filter(s => s.kind === "torre" && !s.dead);
    if (w.time < 240) return; // V35: nem com o Centro nível 2 cedo; no começo, pedra vai para o Centro, não para torres
    const limit = Math.min(5, b.hall.level + (this.zone ? 1 : 0));
    if (towers.length >= limit || b.buildings.filter(s => !s.done && !s.province).length >= 2) return;
    if (b.stock.pedra < b.buildingCost("torre").pedra + STRATEGY.towerStoneReserve || b.stock.madeira < 60) return;
    if (this.commander.savingUpgrade) return;
    const covered = (x, y) => towers.some(t => Math.hypot(t.x + t.size / 2 - x, t.y + t.size / 2 - y) < STRATEGY.towerGap);
    const sites = [];
    for (const t of this.world.ai?.expansion?.territories || (this.zone ? [this.zone] : [])) if (t.state === "held") sites.push(["regiao", t.x, t.y]);
    for (const s of b.buildings) if ((s.kind === "madeireira" || s.kind === "pedreira") && s.done) sites.push(["posto", s.x + 1, s.y + 1]);
    const gold = b.workers.filter(a => a.task === "coletar" && a.target?.type === "ouro");
    if (gold.length >= 2) sites.push(["ouro", gold[0].target.x, gold[0].target.y]);
    const [rx, ry] = this.hallCenter(), [dx, dy] = this.towardPlayer();
    sites.push(["caminho", rx + dx * 12, ry + dy * 12]);
    for (const [why, x, y] of sites) {
      if (covered(x, y)) continue;
      const spot = this.siteNear(x, y, BUILDINGS.torre.size, 2, 6);
      if (!spot) continue;
      if (this.place("torre", ...spot)) { this.stats.towers++; this.emit("RIVAL_TORRE", { why, x: spot[0] + BUILDINGS.torre.size / 2, y: spot[1] + BUILDINGS.torre.size / 2 }); return; }
    }
  }

  // ---------- 5. Muros voltados para o jogador, sempre com passagem ----------
  planWalls() {
    const b = this.base, w = this.world;
    const stone = b.hall.level >= 3 && b.stock.pedra >= 260;
    const kind = this.walls === 0 ? "palicada" : stone ? "muralha" : null;
    if (!kind || this.walls >= 2 || w.time < 420 || b.hall.level < 2) return;
    // A paliçada é barata (3 de madeira por trecho): não espera a poupança da melhoria.
    if (kind === "palicada" && b.stock.madeira < 90) return;
    if (kind === "muralha" && this.commander.savingUpgrade) return;
    const [rx, ry] = this.hallCenter(), [dx, dy] = this.towardPlayer();
    const R = STRATEGY.wallRadius + this.walls * 4, cx = rx + dx * R, cy = ry + dy * R, H = STRATEGY.wallHalf + this.walls * 2;
    const placed = [];
    // Dois lances, deixando um portão aberto no meio (sem portões construíveis no jogo).
    for (const side of [-1, 1]) {
      const a = [Math.round(cx - dy * side * (STRATEGY.wallGap + 1)), Math.round(cy + dx * side * (STRATEGY.wallGap + 1))];
      const e = [Math.round(cx - dy * side * H), Math.round(cy + dx * side * H)];
      const crew = this.builders(a[0], a[1], 2);
      const result = b.placeWall(kind, a[0], a[1], e[0], e[1], crew);
      if (Array.isArray(result)) placed.push(...result);
    }
    if (!placed.length) return;
    // Confere que o próprio Centro ainda alcança o jogador; se não, desfaz.
    // V110: a conferência é uma inundação fatiada nos quadros seguintes (mesma regra do caminho);
    // antes era um caminho inteiro calculado num quadro só (~15 ms = travadinha).
    const exits = b.around(b.hall.x, b.hall.y, HALL_SIZE);
    if (!exits.length) { for (const s of placed) b.removeBuilding(s); return; }
    this.wallCheck = { placed, job: new SlicedFlood(b, [exits[0]], true), goals: w.around(w.hall.x, w.hall.y, HALL_SIZE) };
    this.walls++; this.stats.walls++;
    this.emit("RIVAL_MURO", { building: kind, x: Math.round(cx), y: Math.round(cy), trechos: placed.length });
  }
  // V110: termina a conferência da muralha aos poucos; se fechou o caminho até o rei, desfaz
  tickWallCheck() {
    const c = this.wallCheck; if (!c || !c.job.step()) return;
    this.wallCheck = null;
    if (c.goals.some(([x, y]) => c.job.has(x, y))) return;
    for (const s of c.placed) if (this.base.buildings.includes(s)) this.base.removeBuilding(s);
    this.walls = Math.max(0, this.walls - 1); this.stats.walls = Math.max(0, this.stats.walls - 1); this.stats.wallsUndone = (this.stats.wallsUndone || 0) + 1;
  }

  // ---------- 6. Alvo econômico para as expedições ----------
  raidTarget(cx, cy) {
    const w = this.world;
    const towers = w.buildings.filter(b => b.kind === "torre" && b.done && !b.dead);
    const exposed = (x, y) => !towers.some(t => Math.hypot(t.x + t.size / 2 - x, t.y + t.size / 2 - y) < STRATEGY.raidTowerAvoid);
    const [hx, hy] = this.hallCenter(w);
    const options = [];
    for (const a of w.workers) if (!a.dead && Math.hypot(a.x - hx, a.y - hy) > 14 && exposed(a.x, a.y)) options.push([a, 3]);
    for (const s of w.buildings) if (!s.dead && ["madeireira", "pedreira", "moinho", "fazenda", "cais"].includes(s.kind) && exposed(s.x + 1, s.y + 1)) options.push([s, s.kind === "fazenda" ? 1 : 2]);
    if (!options.length) return null;
    const value = ([t, weight]) => weight / (Math.hypot((t.x + (t.size || 0) / 2) - cx, (t.y + (t.size || 0) / 2) - cy) + 6);
    const best = options.reduce((a, o) => value(o) > value(a) ? o : a)[0];
    this.stats.raidsEconomic++;
    return best;
  }

  // Comida sustenta aldeões e tropas: Moinho cedo e campos quando o estoque cai.
  planFood() {
    const b = this.base;
    const mill = b.buildings.find(s => s.kind === "moinho" && !s.dead && !s.province);
    if (!mill) { if (b.workers.length >= 6 && b.canPay(BUILDINGS.moinho.cost)) this.commander.build("moinho"); return; }
    if (!mill.done || b.buildings.filter(s => !s.done && !s.province).length >= 2) return;
    const farms = b.buildings.filter(s => s.kind === "fazenda" && !s.dead && !s.province).length;
    const saving = this.commander.savingUpgrade;
    if (b.stock.comida < (saving ? 90 : 180) && b.stock.madeira >= (saving ? 60 : 120) && farms < Math.max(2, Math.floor(b.workers.length / 3)) && b.canPay(BUILDINGS.fazenda.cost)) {
      const spot = this.siteNear(mill.x + 1, mill.y + 1, 3, 2, 7);
      if (spot) this.place("fazenda", ...spot, 1);
    }
  }

  *think() {
    if (this.surveyIn <= 0) { this.surveyIn = STRATEGY.survey; yield* this.surveySteps(); }
    yield; this.planFood();
    yield; this.planCamps();
    yield; this.directWorkers();
    // Regiões, atalaias, muros e cerco: decididos pelos blocos de expansão e de governo.
    if (!this.world.ai?.governor) { yield; this.planZone(); yield; this.planTowers(); yield; this.planWalls(); }
  }
}

(() => {
  const start = Village.prototype.startRival;
  Village.prototype.startRival = function (...args) {
    const rival = start.apply(this, args);
    const ai = this.ai;
    ai.strategy = new RivalStrategist(this, rival, ai);
    const update = ai.update.bind(ai);
    ai.update = dt => { update(dt); ai.strategy.update(dt); };
    return rival;
  };
})();

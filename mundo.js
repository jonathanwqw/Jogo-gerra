"use strict";

let SIZE = 128; // V34: mapa 36% menor em área (era 160×160)
// Deslocamento para manter a aldeia original no centro do mapa ampliado.
let OFF = (SIZE - 40) / 2;
const HALL_SIZE = 4;
const WORKER = { cost: 50, time: 25, hp: 25, speed: 0.8, capacity: 10, search: 8, los: 5 };
const QUEUE_LIMIT = 15;
const POP_MAX = 200;
// Valores da Casa no Age of Empires II: 25 madeira, 25 s, 550 de vida, +5 de população, 2×2.
const HOUSE = { name: "Casa", cost: { madeira: 25 }, time: 25, hp: 550, pop: 5, size: 2, hotkey: "Q" };
function housePopulationForLevel(level) { return HOUSE.pop + Math.max(0, (level || 1) - 1) * 2; }
// Quartel do AoE2: 175 madeira, 50 s, 1200 de vida, 3×3.
const BARRACKS = { name: "Quartel", cost: { madeira: 175 }, time: 50, hp: 1200, pop: 0, size: 3, hotkey: "W" };
const BUILDINGS = { casa: HOUSE, quartel: BARRACKS };
const RESOURCE = {
  comida: { name: "Comida", node: "Arbusto de frutos", rate: 0.31, initial: 200, amount: 125, color: "#ed8c70" },
  madeira: { name: "Madeira", node: "Pinheiro", rate: 0.39, initial: 200, amount: 100, color: "#b9c886" },
  ouro: { name: "Ouro", node: "Mina de ouro", rate: 0.38, initial: 100, amount: 800, color: "#f0c166" },
  pedra: { name: "Pedra", node: "Mina de pedra", rate: 0.36, initial: 200, amount: 350, color: "#c0c7d6" }
};
const TYPES = Object.keys(RESOURCE);
// Ovelhas (valores do AoE2: 100 de comida, pastor coleta 0,33/s).
const SHEEP = { food: 100, rate: 0.33, walk: 0.42, run: 1.75, alert: 4.2, flee: 2.6, hp: 7 };
const LEVELS = [
  null,
  { cost: {}, time: 0, hp: 2400, pop: 5, storage: 1000 },
  { cost: { madeira: 200, pedra: 100 }, time: 60, hp: 2700, pop: 10, storage: 2500 },
  { cost: { madeira: 400, pedra: 200, ouro: 100 }, time: 120, hp: 3000, pop: 15, storage: 5000 },
  { cost: { madeira: 800, pedra: 400, ouro: 300 }, time: 240, hp: 3300, pop: 20, storage: 10000 },
  { cost: { madeira: 1500, pedra: 800, ouro: 600 }, time: 480, hp: 3600, pop: 25, storage: 20000 }
];
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const qty = (obj, property) => Object.fromEntries(TYPES.map(type => [type, property ? obj[type][property] : 0]));
const indexOfTile = (x, y) => y * SIZE + x;
const inside = (x, y) => x >= 0 && y >= 0 && x < SIZE && y < SIZE;
const distanceSq = (x, y, xx, yy) => (x - xx) ** 2 + (y - yy) ** 2;
// V79: percorre, casa por casa, as casas que o segmento atravessa (DDA). Passar exatamente
// pela quina entre duas casas na diagonal exige as duas casas laterais livres: assim nada
// escapa pela fresta de muro na diagonal. A casa de partida não é testada; a de chegada só
// quando checkEnd é verdadeiro.
function segmentFree(v, x0, y0, x1, y1, checkEnd = true) {
  let tx = Math.floor(x0), ty = Math.floor(y0);
  const ex = Math.floor(x1), ey = Math.floor(y1);
  if (tx === ex && ty === ey) return true;
  const dx = x1 - x0, dy = y1 - y0, sx = Math.sign(dx), sy = Math.sign(dy);
  const ddx = dx ? 1 / Math.abs(dx) : Infinity, ddy = dy ? 1 / Math.abs(dy) : Infinity;
  let mx = dx ? (sx > 0 ? tx + 1 - x0 : x0 - tx) * ddx : Infinity, my = dy ? (sy > 0 ? ty + 1 - y0 : y0 - ty) * ddy : Infinity;
  for (let guard = 0; guard < 4 * SIZE; guard++) {
    if (Math.abs(mx - my) < 1e-7) {
      if (v.blocked(tx + sx, ty) || v.blocked(tx, ty + sy)) return false;
      tx += sx; ty += sy; mx += ddx; my += ddy;
    } else if (mx < my) { tx += sx; mx += ddx; } else { ty += sy; my += ddy; }
    const end = tx === ex && ty === ey;
    if ((!end || checkEnd) && v.blocked(tx, ty)) return false;
    if (end || (mx > 1 && my > 1)) return true;
  }
  return true;
}
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const hash = (x, y) => {
  const n = Math.imul(x + 19, 374761393) + Math.imul(y + 61, 668265263);
  return ((Math.imul(n ^ (n >>> 13), 1274126177) >>> 0) % 10000) / 10000;
};
// Ruído de valor suave (fbm) para gerar florestas orgânicas.
const smooth = t => t * t * (3 - 2 * t);
const valueNoise = (x, y, seed) => {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = smooth(x - ix), fy = smooth(y - iy);
  const h = (a, b) => hash(a + seed * 131, b - seed * 71);
  const top = h(ix, iy) + (h(ix + 1, iy) - h(ix, iy)) * fx;
  const bottom = h(ix, iy + 1) + (h(ix + 1, iy + 1) - h(ix, iy + 1)) * fx;
  return top + (bottom - top) * fy;
};
const fbm = (x, y, seed = 1) =>
  valueNoise(x, y, seed) * .55 + valueNoise(x * 2.1, y * 2.1, seed + 3) * .3 + valueNoise(x * 4.3, y * 4.3, seed + 7) * .15;

class Village {
  constructor(onMessage = () => {}, options = {}) {
    this.onMessage = onMessage;
    this.time = 0;
    this.hall = { x: 18 + OFF, y: 18 + OFF, level: 1, hp: LEVELS[1].hp, queue: 0, training: 0, upgrading: false, progress: 0, rally: null };
    this.stock = qty(RESOURCE, "initial");
    this.nodes = new TerrainNodes();
    this.workers = [];
    this.deliveries = [];
    this.buildings = [];
    this.occ = new Map();
    this.sfx = [];
    this.effects = [];
    this.nextBuildingId = 1;
    this.sheep = [];
    this.herds = [];
    this.removed = [];
    this.forest = new Float32Array(SIZE * SIZE);
    this.units = [];
    this.squads = [];
    this.projectiles = [];
    this.corpses = [];
    this.fx = [];
    this.nextUnitId = 1;
    this.housingWarned = false;
    this.total = qty();
    if (!options.empty) {
      this.placeResources();
      this.placeSheep();
      this.placeEnemies();
      for (let i = 0; i < 3; i++) this.spawn([23 + OFF, 19.5 + OFF + i]);
    }
  }

  get level() { return LEVELS[this.hall.level]; }
  get nextLevel() { return LEVELS[this.hall.level + 1]; }
  get houses() { return this.buildings.filter(building => building.done && building.kind === "casa").length; }
  get popCap() { return Math.min(POP_MAX, this.level.pop + this.houses * housePopulationForLevel(this.hall.level)); }
  get soldiers() { return this.units.filter(unit => unit.team === "jogador" && !unit.fantasma).length; } // V153: fantasmas não ocupam população
  get population() { return this.workers.length + this.soldiers + (this.jornada?.refugiadosAbrigados || 0); }
  get populationBlocked() { return this.hall.queue > 0 && this.population >= this.popCap; }
  get builders() { return this.workers.filter(worker => worker.state === "construindo").length; }
  buildersOf(site) { return this.workers.filter(worker => worker.state === "construindo" && worker.target === site).length; }

  // V127: custo por proprietário, sem modificar as definições compartilhadas.
  levelCost(base, growth) {
    const factor = (1 + growth) ** Math.max(0, this.hall.level - 1);
    return Object.fromEntries(Object.entries(base).map(([t,n]) => [t, Math.ceil(n * factor - 1e-9)]));
  }
  buildingCost(kind) { return kind === "torre" ? this.levelCost(BUILDINGS[kind].cost, .25) : BUILDINGS[kind].cost; }
  trainingCost(kind = "aldeao") { return kind === "gnomo" ? this.levelCost({ouro:100}, .05) : this.levelCost({comida:WORKER.cost}, .10); }

  // Versões básicas (sem bônus); acampamentos.js as substitui quando carregado.
  buildRequirement(kind) {
    const spec = BUILDINGS[kind];
    if (!spec) return null;
    if (spec.minLevel && this.hall.level < spec.minLevel) return "Requer o Centro da Cidade no nível " + spec.minLevel + ".";
    if (spec.needs && !this.buildings.some(b => b.kind === spec.needs && b.done && !b.dead)) return "Construa um " + BUILDINGS[spec.needs].name + " primeiro.";
    return null;
  }
  gatherMultiplier() { return 1; }
  carryCapacity() { return WORKER.capacity * (1 + .05 * (this.hall.level-1)); }

  // Mapa de ocupação: acesso rápido ao que está em cada quadrado (importante com muitos muros).
  buildingAt(x, y) { return this.occ.get(indexOfTile(x, y)) || null; }

  occupy(b, on = true) {
    for (let yy = b.y; yy < b.y + b.size; yy++) {
      for (let xx = b.x; xx < b.x + b.size; xx++) {
        if (on) this.occ.set(indexOfTile(xx, yy), b); else if (this.occ.get(indexOfTile(xx, yy)) === b) this.occ.delete(indexOfTile(xx, yy));
      }
    }
  }

  placementProblem(x, y, size = HOUSE.size) {
    for (let xx = x; xx < x + size; xx++) {
      for (let yy = y; yy < y + size; yy++) {
        if (!inside(xx, yy)) return "Fora do mapa.";
        if (this.blocked(xx, yy) || this.buildingAt(xx, yy)) return "Não é possível construir aqui.";
      }
    }
    if (this.workers.some(w => w.x >= x && w.x < x + size && w.y >= y && w.y < y + size && !w.route.length))
      return "Há aldeões parados no local.";
    if (this.units.some(u => u.x >= x && u.x < x + size && u.y >= y && u.y < y + size))
      return "Há tropas no local.";
    if (!this.around(x, y, size).length) return "Sem acesso para os construtores.";
    return null;
  }

  placeHouse(x, y, workers = []) { return this.placeBuilding("casa", x, y, workers); }

  podeUsarMadeireiraTutorial() {
    return !this.usouMadeireiraTutorial && !this.buildings.some(b => b.kind === "madeireira" && !b.dead);
  }

  placeBuilding(kind, x, y, workers = [], quiet = false, tutorial = false, premioCasa = false) {
    const spec = BUILDINGS[kind];
    if (tutorial && (kind !== "madeireira" || !this.podeUsarMadeireiraTutorial())) return "A planta grátis da Madeireira já não está disponível.";
    const cost = tutorial || premioCasa && kind === "casa" ? {} : this.buildingCost(kind);
    if (!this.canPay(cost)) return "Recursos insuficientes: " + Object.entries(cost).map(([t, n]) => n + " de " + RESOURCE[t].name.toLowerCase()).join(" + ") + ".";
    const requirement = this.buildRequirement(kind);
    if (requirement) return requirement;
    const problem = this.placementProblem(x, y, spec.size, kind);
    if (problem) return problem;
    this.pay(cost,false,{x:x+spec.size/2,y:y+spec.size/2});
    if (tutorial) this.usouMadeireiraTutorial = true;
    const house = {
      id: this.nextBuildingId++, kind, x, y, size: spec.size, paidCost: {...cost},
      hp: 1, maxHp: spec.hp, progress: 0, done: false, started: false, queue: [], training: 0
    };
    if (spec.food) Object.assign(house, { food: spec.food, growth: 0, farmer: null, exhausted: false });
    this.buildings.push(house);
    this.occupy(house);
    this.sound("constructionPlace",x+spec.size/2,y+spec.size/2,"b"+house.id);
    if (quiet) return house;
    for (const [i, [t, n]] of Object.entries(cost).entries()) this.effect(x + spec.size / 2, y + spec.size / 2, "−" + n, RESOURCE[t].color, 95 - i * 18);
    let sent = 0;
    for (const worker of workers) if (this.sendToBuild(worker, house)) sent++;
    this.onMessage(sent ? "Fundação colocada. " + sent + (sent === 1 ? " aldeão a caminho." : " aldeões a caminho.")
      : "Fundação colocada. Envie aldeões para construir.");
    return house;
  }

  removeBuilding(building) {
    const index = this.buildings.indexOf(building);
    if (index < 0) return;
    this.buildings.splice(index, 1);
    this.occupy(building, false);
    for (const worker of this.workers) if (worker.target === building) this.clear(worker);
    // V173: demolido/destruído = MORTO para todo mundo. Antes o prédio demolido saía do mapa mas
    // continuava "vivo", e os inimigos seguiam batendo no lugar vazio onde ele ficava.
    building.dead = true; building.hp = 0;
    const root = this.world || this;
    for (const u of root.units || []) if (u.target === building) { u.target = null; u.pending = false; u.pendingThrow = null; if (u.order?.kind === "attack") u.order = null; }
    const spec = BUILDINGS[building.kind];
    for (const order of building.queue || []) this.refundSquadOrder(order);
    if (!building.done && !building.started) {
      this.pay(building.paidCost || spec.cost, true);
      this.onMessage("Fundação removida. Recursos devolvidos.");
    } else if (building.kind === "casa") {
      this.onMessage(building.done ? "Casa demolida. −5 de população." : "Obra cancelada.");
    } else {
      this.onMessage(building.done ? spec.name + " demolida(o)." : "Obra cancelada.");
    }
  }

  sendToBuild(worker, site) {
    const size = site === this.hall ? HALL_SIZE : site.size;
    if (!this.walk(worker, this.around(site.x, site.y, size), "construir")) return false;
    worker.task = "construir";
    worker.target = site;
    return true;
  }

  remainingBuild(site) {
    const n = this.buildersOf(site);
    return n ? (1 - site.progress) * (3 * BUILDINGS[site.kind].time / (n + 2)) : Infinity;
  }

  effect(x, y, text, color, z) {
    this.effects.push({ x, y, text, color, time: this.time, z });
  }

  placeResources() {
    let seed = 7;
    const rand = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296;
    const cx = this.hall.x + 2, cy = this.hall.y + 2;
    const free = (x, y) => inside(x, y) && !this.nodes.has(indexOfTile(x, y)) &&
      !(x >= 15 + OFF && x <= 24 + OFF && y >= 15 + OFF && y <= 24 + OFF);
    const blob = (type, ox, oy, count) => {
      const frontier = [[ox, oy]];
      const seen = new Set();
      let placed = 0;
      while (frontier.length && placed < count) {
        const [x, y] = frontier.shift();
        const key = indexOfTile(x, y);
        if (seen.has(key) || !free(x, y)) continue;
        seen.add(key);
        this.nodes.set(key, { type, x, y, amount: RESOURCE[type].amount });
        placed++;
        const offset = Math.floor(hash(x, y) * 4);
        for (let j = 0; j < 4; j++) {
          const [dx, dy] = STEPS[(j + offset) % 4];
          frontier.push([x + dx, y + dy]);
        }
      }
    };

    // V31 — MAPA DISPUTADO: menos ouro, pedra e mata, em ÁREAS ESTRATÉGICAS.
    // As bases ficam em (20,20) e (SIZE-20,SIZE-20); a diagonal x+y=SIZE é a linha
    // equidistante das duas. Cada base recebe o básico perto de casa (ia.js);
    // o resto fica em pontos simétricos, quase todos na linha de disputa.
    const P = [20, 20], V = [SIZE - 20, SIZE - 20], k = SIZE / 160, at = (x, y) => [Math.round(x * k), Math.round(y * k)];
    const mirror = ([x, y]) => [SIZE - y, SIZE - x];
    const sites = [];
    const site = (type, at, size, name) => { blob(type, at[0], at[1], size); sites.push({ type, x: at[0], y: at[1], name }); };
    // Ouro (V32): 6 minas espalhadas sem ordem pelo mapa, diferentes a cada partida.
    // Regras mínimas: longe das duas bases, longe umas das outras e no máximo
    // 4 do mesmo lado da linha de disputa (para ninguém nascer rico demais).
    let gseed = (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0 || 1;
    const grand = () => (gseed = (Math.imul(gseed, 1103515245) + 12345) >>> 0) / 4294967296;
    const gold = [];
    for (let tries = 0; gold.length < 6 && tries < 4000; tries++) {
      const x = 16 + Math.floor(grand() * (SIZE - 32)), y = 16 + Math.floor(grand() * (SIZE - 32));
      if (Math.hypot(x - P[0], y - P[1]) < 30 || Math.hypot(x - V[0], y - V[1]) < 30) continue;
      if (x >= 13 + OFF && x <= 26 + OFF && y >= 13 + OFF && y <= 26 + OFF) continue;
      if (gold.some(([gx, gy]) => Math.hypot(gx - x, gy - y) < 18)) continue;
      const side = x + y < SIZE ? 0 : 1;
      if (gold.filter(([gx, gy]) => (gx + gy < SIZE ? 0 : 1) === side).length >= 4) continue;
      gold.push([x, y]);
    }
    gold.forEach((at, i) => site("ouro", at, 4 + Math.floor(grand() * 3), "Mina de Ouro " + (i + 1)));
    // Pedra: uma "de cada lado" (mais perto de cada um) e duas na linha de disputa.
    for (const p of [at(52, 40)]) { site("pedra", p, 4, "Pedreira do Rei"); site("pedra", mirror(p), 4, "Pedreira de Caldrogo"); }
    site("pedra", at(64, 96), 4, "Pedreira do Vau");
    site("pedra", at(96, 64), 4, "Pedreira da Garganta");
    // Comida (arbustos): um campo de cada lado e dois disputados.
    for (const p of [at(38, 60)]) { site("comida", p, 6, "Pomar do Rei"); site("comida", mirror(p), 6, "Pomar de Caldrogo"); }
    site("comida", at(100, 60), 5, "Pomar do Meio");
    site("comida", at(73, 87), 5, "Pomar do Meio");
    this.mines = sites.map(s => [s.x, s.y]);
    this.strategicSites = sites;
    globalThis.STRATEGIC_SITES = sites;
    void P; void V; void cx; void cy; void rand;

    // 3) V35 — MATAS EM GRUPOS: −25% de árvores, juntas em bosques espalhados
    // com estratégia. Cada base tem 2 matas perto de casa (iguais e espelhadas);
    // o resto fica em bosques no meio, na linha de disputa e nos cantos neutros.
    // Coordenadas de referência no mapa de 160 (escalam com SIZE).
    const groveAt = ([x, y, r]) => [x * k, y * k, r * k * .745];
    const home = [[50, 30, 7.2], [30, 50, 6.4]];
    const groves = [
      ...home.map(groveAt), ...home.map(groveAt).map(([x, y, r]) => [SIZE - y, SIZE - x, r]),
      ...[[22, 138, 8.2], [138, 22, 8.2], [50, 110, 7], [110, 50, 7], [70, 92, 5.6], [92, 70, 5.6],
        [74, 44, 4.6], [44, 74, 4.6], [116, 86, 4.6], [86, 116, 4.6]].map(groveAt)
    ];
    for (const g of groves) g.push(hash(g[0] * 5 + 3, g[1] * 9 + 1) * Math.PI, .78 + hash(g[0] + 11, g[1] + 4) * .3);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const wob = (fbm(x / 6, y / 6, 31) - .5) * .75;
        let d = Infinity;
        for (const [gx, gy, r, a, e] of groves) {
          const dx = x + .5 - gx, dy = y + .5 - gy, c = Math.cos(a), sn = Math.sin(a);
          d = Math.min(d, Math.hypot(dx * c + dy * sn, (-dx * sn + dy * c) / e) / r);
        }
        d += wob;
        this.forest[indexOfTile(x, y)] = .5 + .35 * clamp(1.35 - d, 0, 1);
        if (!free(x, y) || this.mines.some(([mx, my]) => distanceSq(x, y, mx, my) < 4.5 ** 2)) continue;
        const r = hash(x * 3 + 1, y * 7 + 2);
        const dense = d < 1 && r > .07;
        const ragged = d >= 1 && d < 1.3 && r < (1.3 - d) * 2.2;
        const lone = d >= 1.3 && r < .0035;
        if (dense || ragged || lone) this.nodes.set(indexOfTile(x, y), { type: "madeira", x, y, amount: RESOURCE.madeira.amount });
      }
    }
    this.carveTrails();
  }

  // Garante que toda área aberta (pastos, minas, rebanhos) seja alcançável a partir do Centro,
  // abrindo trilhas pelas florestas que isolam bolsões.
  carveTrails() {
    const cx = this.hall.x + 2, cy = this.hall.y + 2;
    const open = (x, y) => inside(x, y) && !this.blocked(x, y);
    const flood = (sx, sy, mark, id) => {
      const stack = [[sx, sy]];
      const cells = [];
      mark[indexOfTile(sx, sy)] = id;
      while (stack.length) {
        const [x, y] = stack.pop();
        cells.push([x, y]);
        for (let j = 0; j < 4; j++) {
          const nx = x + STEPS[j][0], ny = y + STEPS[j][1];
          if (!open(nx, ny) || mark[indexOfTile(nx, ny)]) continue;
          mark[indexOfTile(nx, ny)] = id;
          stack.push([nx, ny]);
        }
      }
      return cells;
    };
    const cut = (x, y) => {
      const node = this.nodes.get(indexOfTile(x, y));
      if (node && node.type === "madeira") this.nodes.delete(indexOfTile(x, y));
    };
    for (let round = 0; round < 200; round++) {
      const mark = new Int32Array(SIZE * SIZE);
      const [hx, hy] = this.around(this.hall.x, this.hall.y, HALL_SIZE)[0];
      flood(hx, hy, mark, 1);
      // Encontra o maior bolsão isolado e liga-o à área principal.
      let best = null, id = 2;
      for (let y = 0; y < SIZE && !best; y++) {
        for (let x = 0; x < SIZE; x++) {
          if (!open(x, y) || mark[indexOfTile(x, y)]) continue;
          const cells = flood(x, y, mark, id++);
          if (cells.length >= 5) { best = cells; break; }
        }
      }
      if (!best) return;
      // Ponto do bolsão mais próximo do Centro; a trilha serpenteia levemente até a área principal.
      let [px, py] = best.reduce((a, c) => distanceSq(c[0], c[1], cx, cy) < distanceSq(a[0], a[1], cx, cy) ? c : a);
      for (let steps = 0; steps < SIZE * 2; steps++) {
        if (mark[indexOfTile(px, py)] === 1) break;
        cut(px, py);
        const wobble = hash(px * 5 + round, py * 3) < .3;
        const dx = Math.sign(cx - px), dy = Math.sign(cy - py);
        const horizontal = Math.abs(cx - px) > Math.abs(cy - py) ? !wobble : wobble;
        if ((horizontal && dx) || !dy) px += dx; else py += dy;
        if (hash(px, py * 11) < .5) cut(px + (horizontal ? 0 : 1), py + (horizontal ? 1 : 0));
        if (inside(px, py) && mark[indexOfTile(px, py)] === 1) break;
      }
    }
  }

  placeSheep() {
    let seed = 99;
    const rand = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296;
    const cx = this.hall.x + 2, cy = this.hall.y + 2;
    const open = (x, y, r = 2) => {
      for (let yy = y - r; yy <= y + r; yy++) for (let xx = x - r; xx <= x + r; xx++) if (this.blocked(xx, yy)) return false;
      return true;
    };
    const spots = [];
    const add = (minD, maxD, room = 2) => {
      for (let tries = 0; tries < 900; tries++) {
        const a = rand() * Math.PI * 2, d = minD + rand() * (maxD - minD);
        const x = Math.floor(cx + Math.cos(a) * d), y = Math.floor(cy + Math.sin(a) * d);
        if (!open(x, y, tries > 450 ? 1 : room) || spots.some(([sx, sy]) => distanceSq(x, y, sx, sy) < 10 ** 2)) continue;
        spots.push([x, y]);
        return [x, y];
      }
      return null;
    };
    // Dois rebanhos perto do Centro, como no início de uma partida, e o resto espalhado.
    const herds = [add(8, 14), add(9, 17)];
    for (let i = 0; i < 12; i++) herds.push(add(22, SIZE * .62));
    let id = 1;
    for (const spot of herds.filter(Boolean)) {
      const herd = { id: this.herds.length + 1, x: spot[0] + .5, y: spot[1] + .5, timer: 10 + rand() * 20 };
      this.herds.push(herd);
      const size = 3 + Math.floor(rand() * 4);
      for (let i = 0; i < size; i++) {
        const a = rand() * Math.PI * 2, d = .4 + rand() * 1.6;
        this.sheep.push({
          id: id++, herd, x: herd.x + Math.cos(a) * d, y: herd.y + Math.sin(a) * d, vx: 0, vy: 0,
          heading: rand() * Math.PI * 2, face: rand() < .5 ? -1 : 1, state: "pastando", timer: rand() * 6,
          tx: herd.x, ty: herd.y, step: rand() * 10, look: 0, startle: -1, threat: null, hunter: null, bleat: 0
        });
      }
    }
  }

  sheepAt(x, y) { return this.sheep.find(s => distanceSq(s.x, s.y, x, y) < .5); }

  hunt(worker, sheep) {
    if (!this.sheep.includes(sheep)) return false;
    const tx = Math.floor(sheep.x), ty = Math.floor(sheep.y);
    if (!this.walk(worker, this.around(tx, ty).concat(this.blocked(tx, ty) ? [] : [[tx, ty]]), "abater")) return false;
    worker.task = "abater";
    worker.target = sheep;
    sheep.hunter = worker;
    return true;
  }

  slaughter(sheep) {
    const index = this.sheep.indexOf(sheep);
    if (index < 0) return sheep.carcass || null;
    this.sheep.splice(index, 1);
    let [x, y] = [Math.floor(sheep.x), Math.floor(sheep.y)];
    if (this.blocked(x, y)) {
      const near = this.around(x, y);
      if (!near.length) return null;
      [x, y] = near[0];
    }
    const node = { type: "comida", kind: "ovelha", x, y, amount: SHEEP.food, rate: SHEEP.rate, face: sheep.face };
    this.sound("butcher", x + .5, y + .5);
    this.sound("bleat", x + .5, y + .5, null, { pitch: .8 });
    this.nodes.set(indexOfTile(x, y), node);
    sheep.carcass = node;
    return node;
  }

  updateHerds(dt) {
    for (const herd of this.herds) {
      herd.timer -= dt;
      if (herd.timer > 0) continue;
      herd.timer = 14 + hash(Math.floor(this.time), herd.id) * 22;
      for (let tries = 0; tries < 12; tries++) {
        const a = hash(herd.id * 7 + tries, Math.floor(this.time * 3)) * Math.PI * 2;
        const d = 2 + hash(tries, herd.id * 13 + Math.floor(this.time)) * 4;
        const x = herd.x + Math.cos(a) * d, y = herd.y + Math.sin(a) * d;
        if (!this.blocked(Math.floor(x), Math.floor(y)) && x > 3 && y > 3 && x < SIZE - 3 && y < SIZE - 3) {
          herd.x = x; herd.y = y;
          break;
        }
      }
    }
    for (const sheep of this.sheep) this.updateSheep(sheep, dt);
  }

  updateSheep(sheep, dt) {
    // V101 (item 5): sorteio sem criar função a cada chamada (mesmos números de antes)
    const sid = sheep.id * 31, st = Math.floor(this.time * 10);
    if (sheep.hunter && !(sheep.hunter.task === "abater" && sheep.hunter.target === sheep)) sheep.hunter = null;

    // Ameaça mais próxima: aldeões que não estão vindo abater esta ovelha.
    let threat = null, best = SHEEP.alert ** 2;
    for (let i = 0, ws = this.workers; i < ws.length; i++) {
      const w = ws[i]; if (w === sheep.hunter) continue;
      const d = distanceSq(w.x, w.y, sheep.x, sheep.y);
      if (d < best) { best = d; threat = w; }
    }
    const threatDist = Math.sqrt(best);
    if (sheep.bleat > 0) sheep.bleat -= dt;

    if (sheep.hunter) {
      // Capturada: para e olha para o aldeão que se aproxima.
      sheep.state = "capturada";
      sheep.look = Math.atan2(sheep.hunter.y - sheep.y, sheep.hunter.x - sheep.x);
      this.steerSheep(sheep, 0, 0, 0, dt);
      return;
    }

    if (sheep.startle >= 0) {
      sheep.startle -= dt;
      if (sheep.startle < 0 && sheep.state !== "fugindo") this.fleeSheep(sheep, sheep.threat, false);
    }

    if (threat && sheep.state !== "fugindo") {
      if (threatDist < SHEEP.flee) this.fleeSheep(sheep, threat, true);
      else if (sheep.state === "pastando" || sheep.state === "andando") {
        sheep.state = "alerta";
        sheep.timer = .7 + hash(sid + 1, st + 1 * 7) * .9;
        sheep.threat = threat;
        sheep.bleat = .8;
      }
    }

    let desiredX = 0, desiredY = 0, speed = 0;
    switch (sheep.state) {
      case "pastando": {
        sheep.timer -= dt;
        if (sheep.timer <= 0) {
          // Escolhe outro tufo de grama perto do rebanho.
          const a = hash(sid + 2, st + 2 * 7) * Math.PI * 2, d = hash(sid + 3, st + 3 * 7) * 2.4;
          sheep.tx = sheep.herd.x + Math.cos(a) * d;
          sheep.ty = sheep.herd.y + Math.sin(a) * d;
          sheep.state = "andando";
          sheep.timer = 8;
        }
        break;
      }
      case "andando": {
        sheep.timer -= dt;
        const dx = sheep.tx - sheep.x, dy = sheep.ty - sheep.y;
        const dist = Math.hypot(dx, dy);
        if (dist < .25 || sheep.timer <= 0) {
          sheep.state = "pastando";
          sheep.timer = 3 + hash(sid + 4, st + 4 * 7) * 6;
        } else {
          desiredX = dx / dist; desiredY = dy / dist;
          speed = SHEEP.walk * Math.min(1, dist + .35);
        }
        break;
      }
      case "alerta": {
        sheep.timer -= dt;
        if (sheep.threat) sheep.look = Math.atan2(sheep.threat.y - sheep.y, sheep.threat.x - sheep.x);
        if (sheep.timer <= 0) {
          if (threat && threatDist < SHEEP.alert - .3) this.fleeSheep(sheep, threat, true);
          else { sheep.state = "pastando"; sheep.timer = 1.5 + hash(sid + 5, st + 5 * 7) * 3; }
        }
        break;
      }
      case "fugindo": {
        sheep.timer -= dt;
        const from = sheep.threat || threat;
        let ax = sheep.fleeX, ay = sheep.fleeY;
        if (from) {
          const dx = sheep.x - from.x, dy = sheep.y - from.y;
          const d = Math.hypot(dx, dy) || 1;
          ax = ax * .6 + dx / d * .4; ay = ay * .6 + dy / d * .4;
        }
        const len = Math.hypot(ax, ay) || 1;
        desiredX = ax / len; desiredY = ay / len;
        sheep.fleeX = desiredX; sheep.fleeY = desiredY;
        const t = clamp(sheep.timer / sheep.fleeTime, 0, 1);
        speed = SHEEP.walk + (SHEEP.run - SHEEP.walk) * Math.min(1, t * 1.6);
        if (sheep.timer <= 0) {
          if (threat && threatDist < SHEEP.flee + .6) this.fleeSheep(sheep, threat, false);
          else {
            sheep.state = "alerta";
            sheep.timer = 1 + hash(sid + 6, st + 6 * 7) * 1.5;
          }
        }
        break;
      }
    }

    // Coesão leve com o rebanho e separação entre ovelhas.
    let sepX = 0, sepY = 0;
    for (let oi = 0, all = this.sheep; oi < all.length; oi++) { const other = all[oi];
      if (other === sheep || other.herd !== sheep.herd) continue;
      const dx = sheep.x - other.x, dy = sheep.y - other.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < .55 && d2 > 1e-6) { const d = Math.sqrt(d2); sepX += dx / d * (.75 - d); sepY += dy / d * (.75 - d); }
    }
    if (sheep.state !== "fugindo") {
      const hx = sheep.herd.x - sheep.x, hy = sheep.herd.y - sheep.y;
      const hd = Math.hypot(hx, hy);
      if (hd > 3.5) { desiredX += hx / hd * .5; desiredY += hy / hd * .5; speed = Math.max(speed, SHEEP.walk); }
    }
    this.steerSheep(sheep, desiredX + sepX * 1.6, desiredY + sepY * 1.6, speed, dt);
  }

  fleeSheep(sheep, threat, spread) {
    const from = threat || sheep.threat;
    let dx = 1, dy = 0;
    if (from) { dx = sheep.x - from.x; dy = sheep.y - from.y; }
    const d = Math.hypot(dx, dy) || 1;
    const jitter = (hash(sheep.id, Math.floor(this.time * 7)) - .5) * 1.1;
    const c = Math.cos(jitter), s = Math.sin(jitter);
    sheep.fleeX = (dx * c - dy * s) / d;
    sheep.fleeY = (dx * s + dy * c) / d;
    sheep.state = "fugindo";
    sheep.fleeTime = sheep.timer = 1.4 + hash(sheep.id * 3, Math.floor(this.time)) * 1.3;
    sheep.threat = from;
    sheep.bleat = 1.1;
    if (spread) {
      // O susto se espalha pelo rebanho, com um pequeno atraso por ovelha.
      for (const other of this.sheep) {
        if (other === sheep || other.herd !== sheep.herd || other.state === "fugindo" || other.hunter) continue;
        if (distanceSq(other.x, other.y, sheep.x, sheep.y) < 5 ** 2 && other.startle < 0) {
          other.startle = .12 + hash(other.id, sheep.id) * .35;
          other.threat = from;
        }
      }
      // O rebanho se reagrupa longe do perigo.
      const herd = sheep.herd;
      const nx = herd.x + sheep.fleeX * 4.5, ny = herd.y + sheep.fleeY * 4.5;
      if (!this.blocked(Math.floor(nx), Math.floor(ny)) && nx > 3 && ny > 3 && nx < SIZE - 3 && ny < SIZE - 3) {
        herd.x = nx; herd.y = ny; herd.timer = Math.max(herd.timer, 12);
      }
    }
  }

  steerSheep(sheep, dx, dy, speed, dt) {
    // Muro (ou prédio) construído em cima da ovelha: ela é empurrada para a casa livre mais perto.
    if (this.blocked(Math.floor(sheep.x), Math.floor(sheep.y))) {
      const fx = Math.floor(sheep.x), fy = Math.floor(sheep.y);
      let best = null, bd = Infinity;
      for (let r = 1; r <= 3 && !best; r++) for (let y = fy - r; y <= fy + r; y++) for (let x = fx - r; x <= fx + r; x++) {
        if (this.blocked(x, y) || x < 1 || y < 1 || x > SIZE - 2 || y > SIZE - 2) continue;
        const d = distanceSq(x + .5, y + .5, sheep.x, sheep.y); if (d < bd) { bd = d; best = [x + .5, y + .5]; }
      }
      if (best) { sheep.x = best[0]; sheep.y = best[1]; }
      sheep.vx = sheep.vy = 0; return;
    }
    const len = Math.hypot(dx, dy);
    const tvx = len > 1e-6 ? dx / len * speed : 0;
    const tvy = len > 1e-6 ? dy / len * speed : 0;
    // Aceleração suave: arranca rápido ao fugir, freia devagar.
    const accel = sheep.state === "fugindo" ? 7 : 3.2;
    const k = 1 - Math.exp(-accel * dt);
    sheep.vx += (tvx - sheep.vx) * k;
    sheep.vy += (tvy - sheep.vy) * k;
    let vx = sheep.vx, vy = sheep.vy;
    const v = Math.hypot(vx, vy);
    if (v < 1e-4) { sheep.vx = sheep.vy = 0; return; }
    const tryMove = (mx, my) => {
      const nx = sheep.x + mx * dt, ny = sheep.y + my * dt;
      if (nx < .3 || ny < .3 || nx > SIZE - .3 || ny > SIZE - .3) return false;
      if (!segmentFree(this, sheep.x, sheep.y, nx, ny)) return false; // colide com muro, inclusive na diagonal
      sheep.x = nx; sheep.y = ny;
      return true;
    };
    if (!tryMove(vx, vy)) {
      // Contorna obstáculos girando a direção.
      let moved = false;
      for (const angle of [.7, -.7, 1.4, -1.4, 2.1, -2.1]) {
        const c = Math.cos(angle), s = Math.sin(angle);
        const rx = vx * c - vy * s, ry = vx * s + vy * c;
        if (tryMove(rx, ry)) {
          sheep.vx = rx; sheep.vy = ry; vx = rx; vy = ry; moved = true;
          if (sheep.state === "fugindo") { sheep.fleeX = rx / v; sheep.fleeY = ry / v; }
          break;
        }
      }
      if (!moved) {
        sheep.vx = sheep.vy = 0;
        if (sheep.state === "andando") { sheep.state = "pastando"; sheep.timer = 1 + Math.random() * 2; }
        return;
      }
    }
    sheep.step += v * dt * 9;
    sheep.heading = Math.atan2(vy, vx);
    const screenDx = vx - vy;
    if (Math.abs(screenDx) > .05) sheep.face = screenDx > 0 ? 1 : -1;
  }

  inHall(x, y) {
    const h = this.hall;
    return x >= h.x && x < h.x + HALL_SIZE && y >= h.y && y < h.y + HALL_SIZE;
  }

  blocked(x, y) {
    if (!inside(x, y) || this.inHall(x, y) || this.nodes.has(indexOfTile(x, y))) return true;
    const b = this.occ.get(indexOfTile(x, y));
    return Boolean(b) && !BUILDINGS[b.kind]?.walkable;
  }

  around(x, y, size = 1) {
    const targets = [];
    for (let xx = x - 1; xx <= x + size; xx++) {
      for (let yy = y - 1; yy <= y + size; yy++) {
        if (!this.blocked(xx, yy)) targets.push([xx, yy]);
      }
    }
    return targets;
  }

  path(startX, startY, targets) {
    if (!targets.length) return null;
    const start = indexOfTile(startX, startY);
    const goals = new Set(targets.map(([x, y]) => indexOfTile(x, y)));
    const cost = new Float64Array(SIZE * SIZE).fill(Infinity);
    const previous = new Int32Array(SIZE * SIZE).fill(-1);
    const heuristic = (x, y) => targets.reduce((min, [tx, ty]) => Math.min(min, Math.max(Math.abs(tx - x), Math.abs(ty - y))), Infinity);
    const heap = [[heuristic(startX, startY), start]];
    const push = item => {
      heap.push(item);
      for (let i = heap.length - 1; i > 0;) {
        const parent = (i - 1) >> 1;
        if (heap[parent][0] <= heap[i][0]) break;
        [heap[parent], heap[i]] = [heap[i], heap[parent]];
        i = parent;
      }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ;) {
          const l = 2 * i + 1, r = l + 1;
          let m = i;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === i) break;
          [heap[m], heap[i]] = [heap[i], heap[m]];
          i = m;
        }
      }
      return top;
    };
    const closed = new Uint8Array(SIZE * SIZE);
    cost[start] = 0;
    while (heap.length) {
      const [, current] = pop();
      if (closed[current]) continue;
      closed[current] = 1;
      if (goals.has(current)) {
        const path = [];
        for (let tile = current; tile !== -1; tile = previous[tile]) {
          path.push([tile % SIZE + 0.5, Math.floor(tile / SIZE) + 0.5]);
        }
        return path.reverse();
      }
      const x = current % SIZE;
      const y = Math.floor(current / SIZE);
      for (const [dx, dy] of STEPS) {
        const nx = x + dx;
        const ny = y + dy;
        if (this.blocked(nx, ny) || (dx && dy && (this.blocked(nx, y) || this.blocked(x, ny)))) continue;
        const next = indexOfTile(nx, ny);
        const distance = cost[current] + (dx && dy ? Math.SQRT2 : 1);
        if (distance >= cost[next]) continue;
        cost[next] = distance;
        previous[next] = current;
        push([distance + heuristic(nx, ny), next]);
      }
    }
    return null;
  }

  clear(worker) {
    worker.state = "ocioso";
    worker.task = null;
    worker.target = null;
    worker.route = [];
    worker.arrival = null;
  }

  walk(worker, targets, arrival) {
    const route = this.path(Math.floor(worker.x), Math.floor(worker.y), targets);
    if (!route) return false;
    worker.route = route;
    worker.arrival = arrival;
    worker.travel = 0;
    worker.state = arrival === "entregar" ? "entregando" : "andando";
    return true;
  }

  gather(worker, node) {
    if (!node || node.amount <= 0) return false;
    const requested=node, workers=this.workers;
    // V73: vários aldeões podem dividir a mesma árvore, pedra, fruta ou peixe.
    // Árvore, pedra e ouro são organizados por jazida (jazidas.js), com vagas.
    const used=new Set(), busy=new Set();
    for(const w of workers)if(w!==worker&&!w.dead){
      if(w.task==="coletar"&&w.target?.amount>0){busy.add(w.target);if(w.workSlot)used.add(w.workSlot[0]+","+w.workSlot[1]);}
      if(!w.route.length&&!w._navigationPending)used.add(Math.floor(w.x)+","+Math.floor(w.y));
    }
    const free=n=>this.around(n.x,n.y).filter(([x,y])=>!used.has(x+","+y));
    let targets=free(node);
    if(!targets.length){
      // Sem lado livre: o mais próximo do mesmo tipo com lado livre; senão divide o lugar.
      let best=null,bestD=WORKER.search**2;
      for(const n of this.nodes.values())if(n!==requested&&n.type===requested.type&&n.amount>0&&!(requested.kind!=="ovelha"&&n.kind==="ovelha")){
        const d=distanceSq(n.x,n.y,requested.x,requested.y);if(d<bestD&&free(n).length){best=n;bestD=d;}
      }
      if(best){node=best;targets=free(node);}else targets=this.around(node.x,node.y);
    }
    if(!targets.length)return false;
    targets.sort((a,b)=>distanceSq(worker.x,worker.y,a[0]+.5,a[1]+.5)-distanceSq(worker.x,worker.y,b[0]+.5,b[1]+.5));
    const slot=targets[0];
    if (!this.walk(worker, [slot], "coletar")) return false;
    worker.workSlot=slot;
    worker.task = "coletar";
    worker.target = node;
    if (worker.cargoType !== node.type) {
      worker.cargo = 0;
      worker.cargoType = null;
      worker.campaignCargo = null;
    }
    return true;
  }

  nearestResource(type, x, y, range = Infinity) {
    let best = null;
    let distance = range ** 2;
    for (const node of this.nodes.values()) {
      if (node.type !== type) continue;
      const d = distanceSq(node.x, node.y, x, y);
      if (d < distance && this.around(node.x, node.y).length) {
        best = node;
        distance = d;
      }
    }
    return best;
  }

  move(worker, x, y) {
    const targets = this.blocked(x, y) ? this.around(x, y) : [[x, y]];
    if (!this.walk(worker, targets, "parar")) return false;
    worker.task = "mover";
    worker.target = null;
    return true;
  }

  dropSiteFor(worker) {
    let best = { x: this.hall.x, y: this.hall.y, size: HALL_SIZE };
    let bestD = distanceSq(worker.x, worker.y, this.hall.x + 2, this.hall.y + 2);
    for (const b of this.buildings) {
      const drop = BUILDINGS[b.kind].dropsite;
      if (!b.done || b.dead || !drop || !drop.includes(worker.cargoType)) continue;
      const d = distanceSq(worker.x, worker.y, b.x + b.size / 2, b.y + b.size / 2);
      if (d < bestD) { bestD = d; best = b; }
    }
    return best;
  }

  sendToHall(worker, action, resume = false) {
    if (action === "construir") return this.sendToBuild(worker, this.hall);
    const site = action === "entregar" ? this.dropSiteFor(worker) : { x: this.hall.x, y: this.hall.y, size: HALL_SIZE };
    if (!this.walk(worker, this.around(site.x, site.y, site.size), action)) return false;
    if (!resume) {
      worker.task = null;
      worker.target = null;
    }
    return true;
  }

  spawn(point) {
    const rally = this.hall.rally;
    const reference = point || (rally ? [rally.x + 0.5, rally.y + 0.5] : [23 + OFF, 23 + OFF]);
    const tiles = this.around(this.hall.x, this.hall.y, HALL_SIZE);
    tiles.sort(([x, y], [xx, yy]) =>
      distanceSq(x + 0.5, y + 0.5, ...reference) - distanceSq(xx + 0.5, yy + 0.5, ...reference));
    const [x, y] = tiles[0];
    const worker = {
      id: this.workers.length + 1, x: x + 0.5, y: y + 0.5, hp: WORKER.hp, task: null, target: null,
      state: "ocioso", route: [], arrival: null, cargo: 0, cargoType: null, travel: 0, lastTrip: 0
    };
    this.workers.push(worker);
    if (rally?.node) {
      const node = rally.node.amount > 0 ? rally.node : this.nearestResource(rally.node.type, rally.x, rally.y, WORKER.search);
      if (node) this.gather(worker, node);
    } else if (rally) {
      this.move(worker, rally.x, rally.y);
    }
    return worker;
  }

  canPay(cost) { return Object.entries(cost).every(([type, amount]) => this.stock[type] >= amount); }

  pay(cost, refund = false, location = null) {
    for (const [type, amount] of Object.entries(cost)) {
      this.stock[type] = refund ? Math.min(this.level.storage, this.stock[type] + amount) : this.stock[type] - amount;
    }
    if(!refund&&Object.values(cost).some(n=>n>0)){const p=location||{x:this.hall.x+2,y:this.hall.y+2};this.sound("purchase",p.x,p.y);}
  }

  train(order = null) {
    if(order?.workerKind==="gnomo"&&!this.isGnomeFaction)return false;
    const account = order?.account || this.stock, kind = order?.workerKind || "aldeao", cost = this.trainingCost(kind);
    if (this.hall.upgrading || this.hall.queue >= QUEUE_LIMIT || Object.entries(cost).some(([t,n]) => !Number.isFinite(account[t]) || account[t] < n)) return false;
    for (const [t,n] of Object.entries(cost)) account[t] -= n;
    const orders = this.hall.workerOrders ||= [];
    orders[this.hall.queue] = { ...order, paidCost: {...cost}, account: order?.account || null };
    this.hall.queue++;
    this.sound("purchase",this.hall.x+2,this.hall.y+2);
    this.onMessage((kind === "gnomo" ? "Coletor" : "Aldeão") + " adicionado à fila.");
    return true;
  }

  cancelTrain() {
    if (!this.hall.queue) return;
    this.hall.queue--;
    if (!this.hall.queue) this.hall.training = 0;
    const order = this.hall.workerOrders?.pop(), cost = order?.paidCost || {comida:WORKER.cost};
    if (order?.account) for (const [t,n] of Object.entries(cost)) order.account[t] += n;
    else this.pay(cost, true);
    this.onMessage("Treino cancelado. Recursos devolvidos.");
  }

  upgrade() {
    if (!this.nextLevel || this.hall.upgrading || this.hall.queue || !this.canPay(this.nextLevel.cost)) return;
    this.pay(this.nextLevel.cost);
    this.hall.upgrading = true;
    this.hall.progress = 0;
    this.onMessage("Melhoria iniciada. Envie aldeões para construir.");
  }

  cancelUpgrade() {
    if (!this.hall.upgrading) return;
    this.pay(this.nextLevel.cost, true);
    this.finishConstruction();
    this.onMessage("Melhoria cancelada. Recursos devolvidos.");
  }

  finishConstruction() {
    this.hall.upgrading = false;
    this.hall.progress = 0;
    for (const worker of this.workers) {
      if (worker.task === "construir" && worker.target === this.hall) this.clear(worker);
    }
  }

  completeHouse(house) {
    if (!BUILDINGS[house.kind].wall) this.sound("complete");
    house.done = true;
    house.progress = 1;
    house.hp = Math.min(house.maxHp, house.hp);
    if (house.kind === "casa") {
      this.effect(house.x + 1, house.y + 1, "+" + housePopulationForLevel(this.hall.level) + " pop.", "#efc67c");
      this.onMessage("Casa concluída! População máxima: " + this.popCap + ".");
    } else {
      const spec = BUILDINGS[house.kind];
      if (!spec.wall) {
        this.effect(house.x + house.size / 2, house.y + house.size / 2, spec.name + " pronta(o)", "#efc67c");
        this.onMessage(spec.message || (spec.tower ? "Atalaia concluída! O arqueiro já está de guarda no topo." : spec.name + " concluída(o)! Selecione para treinar tropas."));
      }
    }
    let farmerSet = false;
    for (const worker of this.workers) {
      if (worker.task !== "construir" || worker.target !== house) continue;
      // Como no AoE: quem constrói a fazenda começa a cultivá-la.
      if (house.kind === "fazenda" && !farmerSet && this.assignFarm(worker, house)) { farmerSet = true; continue; }
      // Como no AoE: o construtor procura a próxima fundação próxima antes de ficar ocioso.
      const next = this.buildings
        .filter(b => !b.done && distanceSq(b.x, b.y, worker.x, worker.y) < 12 ** 2)
        .sort((a, b) => distanceSq(a.x, a.y, worker.x, worker.y) - distanceSq(b.x, b.y, worker.x, worker.y))[0];
      if (!next || !this.sendToBuild(worker, next)) this.clear(worker);
    }
  }

  remainingUpgrade() {
    const n = this.buildersOf(this.hall);
    return n ? (1 - this.hall.progress) * (3 * this.nextLevel.time / (n + 2)) : Infinity;
  }

  update(dt) {
    this.time += dt;
    const hall = this.hall;
    if (hall.queue && !this.populationBlocked && !hall.upgrading) {
      hall.training += dt;
      if (hall.training >= WORKER.time) {
        hall.queue--;
        hall.training = hall.queue ? hall.training - WORKER.time : 0;
        const worker = this.spawn();
        hall.workerOrders?.shift()?.onSpawn?.(worker);
        if (typeof Lockstep !== "undefined" && Lockstep.ativo) this.onMessage("Um novo aldeão chegou.", "villager");
        else {
          this.sound("villager");
          this.onMessage("Um novo aldeão chegou.");
        }
      }
    }
    if (this.populationBlocked && !hall.upgrading) {
      if (!this.housingWarned) {
        this.housingWarned = true;
        this.onMessage(this.popCap >= POP_MAX ? "Limite de população (200) atingido." : "Você precisa construir mais casas!");
      }
    } else this.housingWarned = false;
    for (const house of this.buildings) {
      if (house.done) continue;
      const n = this.buildersOf(house);
      if (!n) continue;
      house.started = true;
      const gain = dt * (n + 2) / (3 * BUILDINGS[house.kind].time);
      const previousProgress = house.progress;
      house.progress = Math.min(1, house.progress + gain);
      house.hp = Math.min(house.maxHp, house.hp + house.maxHp * (house.progress - previousProgress));
      if (house.progress >= 1) this.completeHouse(house);
    }
    if (hall.upgrading) {
      const n = this.buildersOf(hall);
      if (n) hall.progress += dt * (n + 2) / (3 * this.nextLevel.time);
      if (hall.progress >= 1) {
        const hpRatio = hall.hp / this.level.hp;
        hall.level++;
        for (const unit of this.units || []) if (!unit.dead && unit.team === (this.team || "jogador")) syncMilitaryHealth(unit,militarySpec(this,unit));
        hall.hp = Math.round(hpRatio * this.level.hp);
        this.finishConstruction();
        this.sound("complete");
        this.onMessage("Centro da Cidade chegou ao nível " + hall.level + "!");
      }
    }
    for (const worker of this.workers) this.updateWorker(worker, dt);
    this.updateHerds(dt);
    this.updateBarracks(dt);
    this.updateCombat(dt);
  }

  updateWorker(worker, dt) {
    if (worker.route.length) {
      worker.travel += dt;
      let movement = dt * WORKER.speed;
      while (worker.route.length && movement > 0) {
        const [x, y] = worker.route[0];
        const dx = x - worker.x;
        const dy = y - worker.y;
        const distance = Math.hypot(dx, dy);
        if (distance <= movement) {
          worker.x = x;
          worker.y = y;
          movement -= distance;
          worker.route.shift();
        } else {
          worker.x += dx / distance * movement;
          worker.y += dy / distance * movement;
          movement = 0;
        }
      }
      if (worker.route.length) return;
      const action = worker.arrival;
      worker.arrival = null;
      worker.lastTrip = worker.travel;
      if (action === "abater") { this.arriveHunt(worker); return; }
      if (action === "entregar") this.deposit(worker);
      else if (action === "coletar") worker.state = "coletando";
      else if (action === "cultivar" && this.buildings.includes(worker.target) && !worker.target.exhausted) { worker.state = "cultivando"; worker.fieldGoal = null; worker.fieldWait = 0; }
      else if (action === "construir" && worker.target === this.hall && this.hall.upgrading) worker.state = "construindo";
      else if (action === "construir" && worker.target && worker.target !== this.hall && !worker.target.done &&
        this.buildings.includes(worker.target)) worker.state = "construindo";
      else if (this.arriveCustom && this.arriveCustom(worker, action)) { /* V73: chegadas das jazidas */ }
      else this.clear(worker);
      return;
    }

    if (worker.state === "coletando") {
      const node = worker.target;
      if (node.amount > 0) {
        // Madeireira/Pedreira prontas: +5% de velocidade e +10% de carga para aquele recurso.
        const cap = worker.carryMax = this.carryCapacity(node.type);
        const collected = Math.min(node.amount, (node.rate || RESOURCE[node.type].rate) * this.gatherMultiplier(node.type) * dt, Math.max(0, cap - worker.cargo));
        node.amount -= collected;
        worker.cargo += collected;
        if (collected > 0 && worker.campaign) {
          const c = worker.campaign, source = c.fontes.find(f => f.type === node.type && f.region.nodes.includes(node));
          if (source) {
            if (worker.campaignCargo?.campaign !== c) worker.campaignCargo = { campaign: c, amount: 0 };
            worker.campaignCargo.amount += collected;
          }
        }
        worker.cargoType = node.type;
        if (node.amount <= 0.0001) {
          node.amount = 0;
          this.nodes.delete(indexOfTile(node.x, node.y));
          this.removed.push(node);
          if (node.type === "pedra") this.sound("stoneDepleted", node.x + .5, node.y + .5);
        }
      }
      if (worker.cargo >= (worker.carryMax || WORKER.capacity) - 0.000001 || node.amount <= 0) {
        const sent = worker.cargo > 0 && this.sendToHall(worker, "entregar", true);
        if (!sent && !this.gather(worker, this.nearestResource(node.type, node.x, node.y, WORKER.search))) this.clear(worker);
      }
    } else if (worker.state === "cultivando") {
      this.updateFarmer(worker, dt);
    } else if (worker.state === "armazem_cheio" && this.stock[worker.cargoType] < this.level.storage) {
      this.deposit(worker);
    }
  }

  arriveHunt(worker) {
    const sheep = worker.target;
    if (sheep.carcass || !this.sheep.includes(sheep)) {
      if (sheep.carcass && sheep.carcass.amount > 0 && this.gather(worker, sheep.carcass)) return;
      this.clear(worker);
      return;
    }
    if (distanceSq(worker.x, worker.y, sheep.x, sheep.y) > 1.8 ** 2) {
      if (!this.hunt(worker, sheep)) this.clear(worker);
      return;
    }
    const node = this.slaughter(sheep);
    if (node) {
      this.effect(node.x + .5, node.y + .5, "+100 comida", RESOURCE.comida.color);
      worker.task = null;
      if (this.gather(worker, node)) return;
    }
    this.clear(worker);
  }

  creditDelivery(worker, type, cargo = worker.cargo) {
    const amount = Math.min(cargo, Math.max(0, this.level.storage - this.stock[type]));
    this.stock[type] += amount;
    return amount;
  }

  deposit(worker) {
    if (worker.cargo > 0 && worker.cargoType) {
      const type = worker.cargoType;
      const amount = this.creditDelivery(worker, type);
      if (amount > 0) {
        this.total[type] += amount;
        this.deliveries.push({ time: this.time, type, amount });
        if(typeof architectureOf === "function") architectureOf(this).bus.emit("recurso.entregue",{id:worker.id,type,amount,team:worker.team??null});
        this.effect(worker.x, worker.y, "+" + Math.round(amount), RESOURCE[type].color, 48);
        this.sound(type === "madeira" ? "woodDeposit" : type === "ouro" ? "coin" : "deposit", worker.x, worker.y,"w"+worker.id);
      }
      worker.cargo -= amount;
      if (worker.cargo > 0.000001) {
        worker.state = "armazem_cheio";
        return;
      }
      worker.cargo = 0;
      worker.cargoType = null;
      worker.campaignCargo = null;
    }
    if (worker.task === "coletar") {
      const node = worker.target;
      const next = node.amount > 0 ? node : this.nearestResource(node.type, node.x, node.y, WORKER.search);
      if (this.gather(worker, next)) return;
    }
    if (worker.task === "cultivar" && this.buildings.includes(worker.target) && !worker.target.exhausted) {
      if (this.assignFarm(worker, worker.target)) return;
    }
    this.clear(worker);
  }

  economy() {
    while (this.deliveries.length && this.deliveries[0].time < this.time - 60) this.deliveries.shift();
    const income = qty();
    const workers = qty();
    for (const entry of this.deliveries) income[entry.type] += entry.amount;
    for (const worker of this.workers) {
      if (worker.task === "coletar") workers[worker.target.type]++;
      else if (worker.task === "cultivar") workers.comida++;
    }
    return TYPES.map(type => ({
      type, workers: workers[type], income: income[type] * 60 / clamp(this.time, 1, 60), ideal: workers[type] * RESOURCE[type].rate * 60
    }));
  }
}

const stateLabel = worker => {
  const type = worker.target?.type;
  if(worker.refuge)return worker.state==="refugiado"?"Refugiado no Centro":"Fugindo para o Centro";
  if (worker.task === "transportar") return worker.carrying ? "Levando a carga do posto ao Centro" : "Indo buscar a carga do posto";
  if (worker.task === "abater") return "Indo abater ovelha";
  if (worker.state === "cultivando") return worker.target && worker.target.growth < 1 ? "Cultivando (a plantação cresce)" : "Colhendo trigo";
  if (worker.task === "cultivar") return "Indo para a fazenda";
  if (worker.state === "coletando" && worker.target?.kind === "ovelha") return "Pastoreando (ovelha)";
  if (worker.state === "coletando") return "Coletando " + type;
  if (worker.state === "andando" && worker.task === "coletar") return "Indo coletar " + type;
  if (worker.state === "andando" && worker.task === "construir") return worker.target?.kind ? "Indo construir a casa" : "A caminho da obra";
  if (worker.state === "construindo") return worker.target?.kind ? "Construindo casa" : "Construindo o Centro";
  return {
    ocioso: "Ocioso", andando: "Em movimento", entregando: "Entregando ao centro",
    construindo: "Construindo", armazem_cheio: "Armazém cheio", posto_cheio: "Posto cheio — esperando o transporte"
  }[worker.state];
};

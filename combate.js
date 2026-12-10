"use strict";

// =========================================================
// Tropas, inimigos e combate (atributos baseados no AoE2).
// =========================================================
// armor: [corpo a corpo, perfuração]; bonus: dano extra por classe do alvo.
const UNIT_TYPES = {
  espadachim: { name: "Espadachim", hp: 40, attack: 4, armor: [0, 1], range: .75, reload: 2, speed: .9, los: 4, melee: true, cls: "infantaria" },
  lanceiro: { name: "Lanceiro", hp: 45, attack: 3, armor: [0, 0], range: .95, reload: 3, speed: 1, los: 4, melee: true, cls: "infantaria", bonus: { cavalaria: 15 } },
  arqueiro: { name: "Arqueiro", hp: 30, attack: 4, armor: [0, 0], range: 8, reload: 2, speed: .96, los: 8, accuracy: .8, cls: "arqueiro", projectile: "arrow" },
  dardeiro: { name: "Dardeiro", hp: 30, attack: 2, armor: [0, 3], range: 4, reload: 3, speed: .96, los: 6, accuracy: .9, cls: "arqueiro", projectile: "javelin", bonus: { arqueiro: 3 } },
  raiozeiro: { name: "Trovejante", hp: 45, attack: 5, armor: [0, 0], range: 5, reload: 2.6, speed: 1, los: 6, accuracy: 1, cls: "arqueiro", projectile: "raiozinho" }, // V154: raiozinho com choque em cadeia (raiozeiro.js)
  geleiro: { name: "Arauto do Gelo", hp: 35, attack: 3, armor: [0, 1], range: 6, reload: 5, speed: .95, los: 7, accuracy: 1, cls: "arqueiro", projectile: "bolaGelo" }, // V155: bolinha de gelo congela 2 s (tropas-magicas.js)
  druida: { name: "Völva", hp: 40, attack: 1, armor: [0, 1], range: 6, reload: 3, speed: .9, los: 7, accuracy: 1, cls: "arqueiro", projectile: "raizes" }, // V155: raízes seguram por 10 s; V160: 1 + até 4 em volta dele (60% do alcance da Bombarda)
  compressor: { name: "Tecelão do Vazio", hp: 45, attack: 1, armor: [0, 1], range: 6, reload: 14, speed: .9, los: 7, accuracy: 1, cls: "arqueiro", projectile: "cubo" }, // V161: o grupo de 5 lança um cubo só (compressao.js)
  aguadeiro: { name: "Filho de Ægir", hp: 40, attack: 5, armor: [0, 1], range: 6, reload: 7, speed: .95, los: 7, accuracy: 1, cls: "arqueiro", projectile: "onda" }, // V157: o grupo lança uma onda só (tropas-elementais.js)
  lancachamas: { name: "Filho de Muspel", hp: 55, attack: 6, armor: [1, 1], range: 6, reload: 14.5, speed: .85, los: 7, accuracy: 1, cls: "arqueiro", projectile: "chamas" }, // V157: jorra 4,5 s, descansa 10 s
  batedor: { name: "Batedor", hp: 45, attack: 3, armor: [0, 2], range: .85, reload: 2, speed: 1.55, los: 6, melee: true, cls: "cavalaria", mounted: true },
  cavaleiro: { name: "Cavaleiro de Ferro", hp: 100, attack: 10, armor: [2, 2], range: .9, reload: 1.8, speed: 1.35, los: 4, melee: true, cls: "cavalaria", mounted: true, heavy: true },
  bombarda: { name: "Bombarda", hp: 80, attack: 40, armor: [2, 5], range: 12, minRange: 5, reload: 6.5, speed: .7, los: 14, accuracy: .92, cls: "cerco", projectile: "ball", splash: .8 },
  lobo: { name: "Lobo", hp: 25, attack: 3, armor: [0, 0], range: .7, reload: 2, speed: 1.15, los: 5, melee: true, beast: true, cls: "fera" },
  bandido: { name: "Bandido", hp: 40, attack: 4, armor: [0, 1], range: .75, reload: 2, speed: .9, los: 5, melee: true, cls: "infantaria" },
  saqueador: { name: "Saqueador", hp: 45, attack: 3, armor: [0, 2], range: .85, reload: 2, speed: 1.45, los: 5, melee: true, cls: "cavalaria", mounted: true }
};
// V67: immutable, cached effective specifications by unit type and hall level.
const militaryBonusCache = new Map();
function hallBonusLevel(owner) { return Math.max(0, Math.min(LEVELS.length-2, (owner?.hall?.level || 1)-1)); }
function militarySpec(world, unit) {
  const base = UNIT_TYPES[unit.type];
  if (!base || (unit.team !== "jogador" && unit.team !== "rival")) return base;
  const root = world.world || world;
  const owner = unit.team === "rival" ? (root.team === "rival" ? root : root.rival) : root;
  const n = hallBonusLevel(owner);
  if (!n) return base;
  const key = unit.type + ':' + n;
  if (militaryBonusCache.has(key)) return militaryBonusCache.get(key);
  const f = 1 + n/10, spec = {...base};
  for (const k of ['hp','attack','range','speed','los','splash']) if (Number.isFinite(base[k])) spec[k] = base[k]*f;
  spec.armor = Object.freeze(base.armor.map(a=>a*f));
  spec.reload = base.reload/f;
  if (Number.isFinite(base.accuracy)) spec.accuracy = Math.min(1,base.accuracy*f);
  if (base.bonus) spec.bonus = Object.freeze(Object.fromEntries(Object.entries(base.bonus).map(([k,v])=>[k,v*f])));
  Object.freeze(spec); militaryBonusCache.set(key,spec); return spec;
}
function syncMilitaryHealth(unit,spec) {
  const max = spec.hp * (unit.hpScale ?? 1); // V153: fantasma da Rebelião tem metade da vida
  if (!unit.dead && unit.maxHp !== max) {
    const old = unit.maxHp || max;
    unit.hp = Math.min(max, unit.hp/old*max);
    unit.maxHp = max;
  }
}
// A Atalaia (Torre de Vigia do AoE2) atira com o arqueiro que fica no topo.
const TOWER_ATTACK = { attack: 5, range: 8, los: 10, reload: 2, accuracy: .8, projectile: "arrow", cls: "construcao" };
const towerSpecCache = new Map();
function towerBonusLevel(owner) { return Math.max(0, (owner?.hall?.level || 1) - 1); }
function towerAttackSpec(world, building) {
  const root = world.world || world;
  const owner = building?.team === 'rival' ? (root.team === 'rival' ? root : root.rival) : root;
  const n = towerBonusLevel(owner);
  const key = (building?.team || 'jogador') + ':' + n;
  if (towerSpecCache.has(key)) return towerSpecCache.get(key);
  const spec = Object.freeze({ ...TOWER_ATTACK, attack: TOWER_ATTACK.attack + n * 15 });
  towerSpecCache.set(key, spec);
  return spec;
}
// Tropas. Custo = soma dos homens com os valores do AoE2.
const SQUADS = {
  espadachins: { name: "Esquadrão de espadachins", short: "Espadachins", unit: "espadachim", count: 5, cost: { comida: 300, ouro: 100 }, time: 45, symbol: "sword" },
  lanceiros: { name: "Esquadrão de lanceiros", short: "Lanceiros", unit: "lanceiro", count: 5, cost: { comida: 175, madeira: 125 }, time: 50, symbol: "spear" },
  arqueiros: { minLevel: 2, name: "Dupla de arqueiros", short: "Arqueiros", unit: "arqueiro", count: 2, cost: { madeira: 50, ouro: 90 }, time: 40, symbol: "bow" },
  dardeiros: { name: "Trio de dardeiros", short: "Dardeiros", unit: "dardeiro", count: 3, cost: { comida: 75, madeira: 105 }, time: 45, symbol: "javelin" },
  raiozeiros: { name: "Fúria de Thor", short: "Thor", unit: "raiozeiro", count: 5, cost: { comida: 150, ouro: 150 }, time: 50, symbol: "trovao" }, // V154: por enquanto só nasce no começo (teste)
  geleiros: { name: "Guarda de Niflheim", short: "Niflheim", unit: "geleiro", count: 4, cost: { comida: 120, ouro: 160 }, time: 55, symbol: "geada" }, // V155 (teste)
  druidas: { name: "Völvas de Yggdrasil", short: "Yggdrasil", unit: "druida", count: 2, cost: { comida: 100, ouro: 180 }, time: 60, symbol: "arvore" }, // V155 (teste)
  compressores: { name: "Abismo de Ginnungagap", short: "Ginnungagap", unit: "compressor", count: 5, cost: { comida: 160, ouro: 220 }, time: 70, symbol: "cubo" }, // V161 · V163: treinado no Santuário (+ ingredientes)
  aguadeiros: { name: "Ondas de Ægir", short: "Ægir", unit: "aguadeiro", count: 4, cost: { comida: 140, ouro: 160 }, time: 60, symbol: "mare" }, // V157 (teste)
  lancachamas: { name: "Chamas de Surtr", short: "Surtr", unit: "lancachamas", count: 2, cost: { comida: 120, ouro: 200 }, time: 60, symbol: "chama" }, // V157 (teste)
  batedores: { name: "Patrulha de batedores", short: "Batedores", unit: "batedor", count: 3, cost: { comida: 240 }, time: 60, symbol: "horse" },
  cavaleiros: { name: "Dupla de cavaleiros de ferro", short: "Cavaleiros", unit: "cavaleiro", count: 2, cost: { comida: 120, ouro: 150 }, time: 55, symbol: "knight" },
  bombarda: { minLevel: 3, name: "Bombarda", short: "Bombarda", unit: "bombarda", count: 1, cost: { madeira: 225, ouro: 225 }, time: 56, symbol: "cannon" }
};
BARRACKS.trains = ["espadachins", "lanceiros", "arqueiros", "dardeiros"];
BUILDINGS.torre = { name: "Atalaia", cost: { madeira: 25, pedra: 125 }, time: 80, hp: 1020, pop: 0, size: 2, tower: true };
BUILDINGS.cavalarica = { name: "Cavalariça", cost: { madeira: 175 }, time: 50, hp: 1500, pop: 0, size: 3, trains: ["batedores", "cavaleiros"] };
BUILDINGS.fundicao = { minLevel: 3, name: "Fundição", cost: { madeira: 200 }, time: 40, hp: 2100, pop: 0, size: 3, trains: ["bombarda"] };
const SQUAD_QUEUE = 5;
const FORMATIONS = {
  5: [[.45, 0], [.45, -.95], [.45, .95], [-.5, -.48], [-.5, .48]],
  3: [[.45, 0], [-.45, -.75], [-.45, .75]],
  2: [[0, -.6], [0, .6]],
  1: [[0, 0]]
};
const LEASH = 11;
const ARROW_SPEED = 7.5;

// V70: ponto de guarda fixo e perseguição automática limitada.
function militaryLeash(unit,spec) {
  return spec.los * (spec.cls === "cerco" || ["besta","balista"].includes(unit.type) ? .5 : unit.stance === "defesa" ? 1 : 1.25);
}
function guardReset(world,u) {
  world.cancelNavigation?.(u); u.route=[];u.goal=null;u.pending=false;u.pendingThrow=null;u.vx=u.vy=0;
  u.repath=0;u._navFailure=null;u._navigationFailed=false;u.motionChaseBlocked=null;u.waterBlocked=false;
  u.moveIntent=null;
}
function guardReturn(world,u) {
  guardReset(world,u);u.target=null;u.order=null;u.guardReturning=true;u.guardRetry=0;
}
// V174: vai atrás de quem atacou, como uma ordem de ataque (sem a corrente do ponto de guarda).
// Quando esse alvo morre, o ponto de guarda passa a ser onde a tropa está.
function revidar(world,u,from) {
  if(!world.isAlive(from)||u.target===from&&u.order?.revide)return;
  guardReset(world,u);u.guardReturning=false;u.guardIgnored=null;u.returning=false;
  u.target=from;u.order={kind:"attack",explicit:true,revide:true};u.guardEngaged=true;u.guardPoint=[u.x,u.y];
}
function guardTargetAllowed(world,u,t,spec) {
  if(!world.isAlive(t)||!world.hostileTo(u,t))return false;
  const h=u.guardPoint, r=militaryLeash(u,spec), reach=spec.range+(spec.melee?.25:0);
  const d=world.targetDistanceSq(u.x,u.y,t), hd=world.targetDistanceSq(h[0],h[1],t);
  // Cerco pode atirar longe, mas só caminhar metade do campo de visão.
  if(spec.cls==="cerco" || ["besta","balista"].includes(u.type))return d<=spec.los**2 && hd<=(r+reach)**2;
  return hd<=r*r && d<=spec.los**2;
}
// Ordens antigas e comuns continuam aceitando a chave da tropa.
const squadOrderKey = order => typeof order === "string" ? order : order?.key;

Object.assign(Village.prototype, {
  // ---------- Treinamento ----------
  squadRequirement(key) {
    const level = SQUADS[key]?.minLevel || 1;
    return this.hall.level < level ? "Requer o Centro da Cidade no nível " + level + "." : null;
  },

  trainSquad(building, key, funding = null) {
    const spec = SQUADS[key];
    if (!building.done || !(BUILDINGS[building.kind].trains || []).includes(key)) return "Esta construção não treina essa tropa.";
    const requirement = this.squadRequirement(key);
    if (requirement) return requirement;
    if (building.queue.length >= SQUAD_QUEUE) return "Fila cheia.";
    if (funding) {
      if (!Object.entries(spec.cost).every(([k, v]) => Number.isFinite(funding.account[k]) && funding.account[k] >= v)) return "Recursos insuficientes.";
      for (const [k, v] of Object.entries(spec.cost)) funding.account[k] -= v;
    } else {
      if (!this.canPay(spec.cost)) return "Recursos insuficientes.";
      this.pay(spec.cost, false, { x: building.x + building.size / 2, y: building.y + building.size / 2 });
    }
    building.queue.push(funding ? { key, funding, cost: { ...spec.cost } } : key);
    this.onMessage(spec.name + " na fila.");
    return null;
  },

  cancelSquad(building) {
    const order = building.queue.pop();
    if (!order) return;
    if (!building.queue.length) building.training = 0;
    this.refundSquadOrder(order);
    this.onMessage("Treino cancelado. Recursos devolvidos.");
  },

  refundSquadOrder(order) {
    const funding = order?.funding;
    if (!funding) { this.pay(SQUADS[squadOrderKey(order)].cost, true); return; }
    for (const [k, v] of Object.entries(order.cost)) funding.account[k] += v;
    funding.onRefund?.(order.cost);
  },

  barracksBlocked(building) {
    const key = squadOrderKey(building.queue[0]);
    return Boolean(key) && this.population + SQUADS[key].count > this.popCap;
  },

  updateBarracks(dt) {
    for (const b of this.buildings) {
      if (!BUILDINGS[b.kind].trains || !b.done || !b.queue.length) continue;
      if (this.barracksBlocked(b)) {
        if (!b.warned) { b.warned = true; this.onMessage("População insuficiente para a tropa — construa casas!"); }
        continue;
      }
      b.warned = false;
      b.training += dt;
      const spec = SQUADS[squadOrderKey(b.queue[0])];
      if (b.training >= spec.time) {
        b.training = 0;
        const order = b.queue.shift();
        const squad = this.spawnSquad(b, squadOrderKey(order));
        order.funding?.onSpawn?.(squad);
      }
    }
  },

  spawnSquad(building, key) {
    const spec = SQUADS[key];
    const squad = { id: this.squads.length ? this.squads[this.squads.length - 1].id + 1 : 1, key, name: spec.name, members: [] };
    const front = [building.x + building.size / 2, building.y + building.size + .6];
    const tiles = this.around(building.x, building.y, building.size)
      .sort((a, b) => distanceSq(a[0] + .5, a[1] + .5, ...front) - distanceSq(b[0] + .5, b[1] + .5, ...front));
    for (let i = 0; i < spec.count; i++) {
      const [tx, ty] = tiles[i % tiles.length] || [building.x, building.y + building.size];
      const unit = this.makeUnit(spec.unit, this.team || "jogador", tx + .3 + (i % 3) * .2, ty + .3 + Math.floor(i / 3) * .3);
      unit.squad = squad;
      squad.members.push(unit);
    }
    this.squads.push(squad);
    const rally = building.rally || [front[0], front[1] + 1.6];
    if(rally.target&&this.isAlive(rally.target)&&this.hostileTo({team:this.team||"jogador"},rally.target))this.attackWith(squad,rally.target);
    else this.moveSquad(squad, Array.isArray(rally)?rally[0]:rally.x+.5, Array.isArray(rally)?rally[1]:rally.y+.5);
    this.sound("ready");
    this.onMessage(spec.name + " pronta para o combate!");
    return squad;
  },

  avisoDeCombate(alvo, mensagem, som) {
    if (typeof Lockstep !== "undefined" && Lockstep.ativo && typeof Multijogador !== "undefined" && Multijogador.mundo) {
      Multijogador.avisarEntidade(alvo, mensagem, som);
    } else {
      if (som) this.sound(som);
      this.onMessage(mensagem);
    }
  },

  makeUnit(type, team, x, y) {
    const spec = militarySpec(this,{type,team});
    const unit = {
      id: this.nextUnitId++, type, team, x, y, vx: 0, vy: 0, hp: spec.hp, maxHp: spec.hp,
      route: [], goal: null, target: null, order: null, cooldown: Math.random() * .6, anim: 9, pending: false,
      face: 1, step: Math.random() * 6, repath: 0, home: [x, y], returning: false, wander: 3 + Math.random() * 6, hitAt: -9
    };
    this.units.push(unit);
    return unit;
  },

  // ---------- Inimigos no mapa ----------
  placeEnemies() {
    let seed = 4242;
    const rand = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296;
    const cx = this.hall.x + 2, cy = this.hall.y + 2;
    const used = [];
    const open = (x, y) => {
      for (let yy = y - 1; yy <= y + 1; yy++) for (let xx = x - 1; xx <= x + 1; xx++) if (this.blocked(xx, yy)) return false;
      return true;
    };
    const find = (minD, maxD) => {
      for (let tries = 0; tries < 800; tries++) {
        const a = rand() * Math.PI * 2, d = minD + rand() * (maxD - minD);
        const x = Math.floor(cx + Math.cos(a) * d), y = Math.floor(cy + Math.sin(a) * d);
        if (x < 4 || y < 4 || x > SIZE - 5 || y > SIZE - 5 || !open(x, y)) continue;
        if (used.some(([ux, uy]) => distanceSq(x, y, ux, uy) < 16 ** 2)) continue;
        if (this.herds.some(h => distanceSq(x, y, h.x, h.y) < 8 ** 2)) continue;
        used.push([x, y]);
        return [x + .5, y + .5];
      }
      return null;
    };
    // Matilhas de lobos (2 a 3) longe da aldeia (fauna da noite). Bandidos: desativados (V28).
    for (let i = 0; i < 5; i++) {
      const spot = find(28, 64);
      if (!spot) continue;
      const n = 2 + Math.floor(rand() * 2);
      for (let k = 0; k < n; k++) this.makeUnit("lobo", "fera", spot[0] + (rand() - .5) * 1.6, spot[1] + (rand() - .5) * 1.6).home = spot;
    }
    // V28: os acampamentos de bandidos foram tirados do mapa (eram de teste e matavam as tropas da IA no caminho).
    for (let i = 0; i < (typeof BANDIT_CAMPS === "number" ? BANDIT_CAMPS : 0); i++) {
      const spot = find(38, 70);
      if (!spot) continue;
      const n = 3 + Math.floor(rand() * 2);
      const camp = { x: spot[0], y: spot[1] };
      this.camps = (this.camps || []).concat([camp]);
      for (let k = 0; k < n; k++) {
        const a = k / n * Math.PI * 2;
        const u = this.makeUnit("bandido", "inimigo", spot[0] + Math.cos(a) * 1.1, spot[1] + Math.sin(a) * 1.1);
        u.home = [u.x, u.y];
        u.camp = camp;
      }
      const rider = this.makeUnit("saqueador", "inimigo", spot[0] + 1.6, spot[1] - .4);
      rider.home = [rider.x, rider.y];
      rider.camp = camp;
    }
  },

  // ---------- Ordens ----------
  squadCenter(squad) {
    const m = squad.members;
    return [m.reduce((s, u) => s + u.x, 0) / m.length, m.reduce((s, u) => s + u.y, 0) / m.length];
  },

  moveSquad(squad, fx, fy) {
    const [cx, cy] = this.squadCenter(squad);
    let angle = Math.atan2(fy - cy, fx - cx);
    if (!isFinite(angle) || (fx === cx && fy === cy)) angle = 0;
    const forward = [Math.cos(angle), Math.sin(angle)];
    const right = [-forward[1], forward[0]];
    const slots = FORMATIONS[squad.members.length] || squad.members.map((_, i) => [-Math.floor(i / 3) * .9, (i % 3 - 1) * .9]);
    let moved = false;
    squad.members.forEach((unit, i) => {
      const [f, r] = slots[i] || [0, 0];
      let gx = fx + forward[0] * f + right[0] * r, gy = fy + forward[1] * f + right[1] * r;
      if (this.blocked(Math.floor(gx), Math.floor(gy))) { gx = fx; gy = fy; }
      if (this.orderMove(unit, gx, gy)) moved = true;
    });
    return moved;
  },

  orderMove(unit, gx, gy) {
    const tx = Math.floor(gx), ty = Math.floor(gy);
    const targets = this.blocked(tx, ty) ? this.around(tx, ty) : [[tx, ty]];
    const route = this.path(Math.floor(unit.x), Math.floor(unit.y), targets);
    unit.target = null;
    unit.pending = false; unit.pendingThrow = null;
    unit.returning = false;
    if (!route) { unit.order = null; unit.route = []; return false; }
    route.shift();
    unit.route = route;
    unit.goal = this.blocked(tx, ty) ? null : [gx, gy];
    unit.order = { kind: "move" };
    return true;
  },

  attackWith(squad, enemy) {
    for (const unit of squad.members) {
      unit.target = enemy;
      unit.order = { kind: "attack", explicit: true };
      unit.guardReturning=false;unit.guardEngaged=false;unit.guardPoint=[unit.x,unit.y];
      unit.route = [];
      unit.goal = null;
      unit.repath = 0;
      unit.returning = false;
    }
    return true;
  },

  stopSquad(squad) {
    for (const unit of squad.members) {
      unit.route = []; unit.goal = null; unit.target = null; unit.order = null; unit.pending = false; unit.pendingThrow = null;
    }
  },

  // ---------- Simulação ----------
  isAlive(t) { return Boolean(t) && !t.dead && !t.embarked && t.hp > 0; },

  hostileTo(unit, other) {
    if (unit.team === "jogador") return other.team === "fera" || other.team === "inimigo";
    return other.team === "jogador" || other.isWorker;
  },

  nearestHostile(unit, range) {
    let best = null, bestD = range * range;
    const consider = other => {
      if (!this.isAlive(other) || !this.hostileTo(unit, other)) return;
      const d = distanceSq(unit.x, unit.y, other.x, other.y);
      if (d < bestD) { bestD = d; best = other; }
    };
    for (const other of this.units) if (other !== unit) consider(other);
    if (unit.team !== "jogador") for (const w of this.workers) consider(w);
    return best;
  },

  // A busca exata é separada da cadência de vigilância implementada em desempenho.js.
  acquireHostile(unit, range, observer = unit, urgent = false) {
    return this.nearestHostile(unit, range);
  },

  updateCombat(dt) {
    for (const w of this.workers) w.isWorker = true;
    for (const unit of this.units.slice()) if (!unit.dead) this.updateUnit(unit, dt);
    this.separateUnits(dt);
    this.updateTowers(dt);
    for (const p of this.projectiles) {
      p.t += dt;
      if (p.t < p.dur) continue;
      p.done = true;
      const target = p.target;
      if (p.kind === "ball" || p.kind === "rock") {
        // Bala de canhão / pedra de catapulta: dano em área no ponto de impacto.
        this.fx.push({ kind: p.kind === "ball" ? "boom" : "dust", x: p.x1, y: p.y1 });
        this.sound(p.kind === "ball" ? "explode" : "rockHit", p.x1, p.y1);
        const probe = { team: p.team };
        for (const victim of [...this.units, ...this.workers, ...(this.rival?.workers || []), ...(this.gnomes?.workers || []), ...(this.gnomes2?.workers || []), ...this.combatBuildings()]) {
          if (!this.isAlive(victim) || !this.hostileTo(probe, victim)) continue;
          const d = Math.sqrt(this.targetDistanceSq(p.x1, p.y1, victim));
          if (d <= p.spec.splash) this.damage(victim, Math.round(this.calcDamage(p.spec, victim) * (d < .35 ? 1 : .5)), p.shooter, Math.atan2(victim.y - p.y1, victim.x - p.x1));
        }
        continue;
      }
      if (p.hit && this.isAlive(target) && this.targetDistanceSq(p.x1, p.y1, target) < 1.1 ** 2) {
        this.damage(target, p.damage, p.shooter, Math.atan2(p.y1 - p.y0, p.x1 - p.x0));
        if (p.kind === "raiozinho") { if (typeof Raiozeiro !== "undefined") Raiozeiro.acertou(this, p, target); continue; } // V154: choque em cadeia
        if (p.kind === "bolaGelo") { if (typeof Geleiro !== "undefined") Geleiro.acertou(this, p, target); continue; } // V155: congela 2 s
        this.fx.push({ kind: p.kind === "javelin" ? "javelinHit" : "arrowHit", x: target.x, y: target.y, angle: Math.atan2(p.y1 - p.y0, p.x1 - p.x0) });
        this.sound(p.fromTower?"towerArrowImpact":"arrowHit", target.x, target.y);
      } else if (p.kind === "raiozinho") { if (typeof Raiozeiro !== "undefined") Raiozeiro.errou(this, p);
      } else if (p.kind === "bolaGelo") { if (typeof Geleiro !== "undefined") Geleiro.errou(this, p);
      } else {
        this.sound(p.fromTower?"towerArrowImpact":"arrowLand", p.x1, p.y1);
        this.fx.push({ kind: p.kind === "javelin" ? "javelinLand" : "arrowLand", x: p.x1, y: p.y1, angle: Math.atan2(p.y1 - p.y0, p.x1 - p.x0), team: p.team });
      }
    }
    this.projectiles = this.projectiles.filter(p => !p.done);
    this.corpses = this.corpses.filter(c => this.time - c.time < 40);
  },

  updateUnit(unit, dt) {
    const spec = militarySpec(this,unit);
    syncMilitaryHealth(unit,spec);
    unit.cooldown = Math.max(0, unit.cooldown - dt);
    unit.anim += dt;

    // V145: o dardeiro embala o braço e só solta o dardo em .22 s.
    if (unit.pendingThrow && unit.anim >= .22) {
      const t = unit.pendingThrow; unit.pendingThrow = null;
      if (this.isAlive(t)) { this.shoot(unit, t, spec, 21); if (spec.projectile !== "raiozinho" && spec.projectile !== "bolaGelo") this.fx.push({ kind: "stamp", x: unit.x, y: unit.y, angle: Math.atan2(t.y - unit.y, t.x - unit.x) }); }
    }
    // Golpe corpo a corpo: o dano entra no meio da animação.
    if (unit.pending && unit.anim >= .3) {
      unit.pending = false;
      const t = unit.target;
      if (this.isAlive(t) && this.targetDistanceSq(unit.x, unit.y, t) < (spec.range + .7) ** 2) {
        // Metal contra metal entre soldados; golpe abafado em feras e aldeões.
        const armored = !t.isWorker && !t.isBuilding && !UNIT_TYPES[t.type]?.beast; // V193: alvo sem ficha (ex.: aldeão do Comandante) não derruba o passo
        this.sound(["espadachim","bandido","cavaleiro","saqueador"].includes(unit.type)?"swordHit":spec.beast ? "flesh" : armored && Math.random() < .7 ? "clash" : "flesh", t.x, t.y,"u"+unit.id);
        if (unit.type === "lanceiro") this.fx.push({ kind: "stab", x: t.x, y: t.y, ux: unit.x, uy: unit.y, angle: Math.atan2(t.y - unit.y, t.x - unit.x), building: Boolean(t.isBuilding) }); // V145
        this.damage(t, this.meleeHitDamage(unit, t), unit, Math.atan2(t.y - unit.y, t.x - unit.x));
      }
    }

    const lostTarget = Boolean(unit.target && !this.isAlive(unit.target));
    if (lostTarget) {
      unit.target = null;
      if (unit.order?.kind === "attack") { if(unit.order.explicit)unit.guardPoint=[unit.x,unit.y];unit.order = null; }
    }

    // Feras e bandidos não se afastam demais de casa.
    if (unit.team !== "jogador" && unit.team !== "rival") {
      const dHome = Math.sqrt(distanceSq(unit.x, unit.y, ...unit.home));
      if (!unit.returning && dHome > LEASH) {
        unit.returning = true;
        unit.target = null;
        const targets = this.around(Math.floor(unit.home[0]), Math.floor(unit.home[1])).concat([[Math.floor(unit.home[0]), Math.floor(unit.home[1])]]);
        if (this.queueReturnRoute) this.queueReturnRoute(unit, targets);
        else { const route = this.path(Math.floor(unit.x), Math.floor(unit.y), targets); unit.route = route ? route.slice(1) : []; }
        unit.goal = null;
      }
      if (unit.returning && !unit._navigationPending && (dHome < 1.5 || !unit.route.length)) {
        unit.returning = false;
        unit.hp = Math.min(unit.maxHp, unit.hp + 6);
      }
    }

    // Posturas: o ponto fixo limita a perseguição automática.
    // Ordens explícitas de ataque continuam sendo comandos manuais de marcha/combate.
    const managed = (unit.team === "jogador" || unit.team === "rival") && unit.stance !== "ronda";
    const manualAttack = unit.order?.kind === "attack" && unit.order.explicit === true;
    const bounded = managed && !manualAttack;
    const walking = unit.order?.kind === "move" && !unit.order.patrol;
    if (managed && !unit.guardPoint) unit.guardPoint=[unit.x,unit.y];
    if (managed && walking && !unit.target) unit.guardPoint=[unit.x,unit.y];
    if (bounded && unit.guardReturning) {
      const h=unit.guardPoint;
      if (distanceSq(unit.x,unit.y,...h)<.18**2) {guardReset(this,unit);unit.guardReturning=false;unit.guardRetry=0;}
      else {
        unit.guardRetry=(unit.guardRetry||0)-dt;
        if(!unit._navigationPending&&!unit.route.length&&!unit.goal&&unit.guardRetry<=0){
          unit.guardRetry=1;
          const tx=Math.floor(h[0]),ty=Math.floor(h[1]);
          if(this.clearLine(unit.x,unit.y,...h)&&!this.blocked(tx,ty))unit.goal=h.slice();
          else if(this.queueGuardRoute) this.queueGuardRoute(unit,[[tx,ty]]);
          else {const route=this.path(Math.floor(unit.x),Math.floor(unit.y),[[tx,ty]]);unit.route=route?route.slice(1):[];if(route)unit.goal=h.slice();}
        }
        this.moveUnit(unit,dt,spec.speed,0);return;
      }
    }
    if(bounded&&!walking&&unit.target&&!guardTargetAllowed(this,unit,unit.target,spec)){
      unit.guardIgnored=unit.target;unit.guardIgnoreUntil=this.time+2;guardReturn(this,unit);return;
    }
    // Se o alvo morrer, procura imediatamente outro inimigo visível antes de voltar.
    if(bounded&&!walking&&!unit.target&&lostTarget){
      const next=this.acquireHostile(unit,spec.los,unit,true);
      if(next&&guardTargetAllowed(this,unit,next,spec)) {guardReset(this,unit);unit.target=next;unit.guardEngaged=true;}
    }
    if(bounded&&!walking&&!unit.target&&unit.guardEngaged&&distanceSq(unit.x,unit.y,...unit.guardPoint)>.18**2){
      unit.guardEngaged=false;guardReturn(this,unit);return;
    }
    const reachRange = spec.range + (spec.melee ? .25 : 0);

    // Procura inimigos na visão em ambas as posturas.
    if (!unit.target && !unit.returning && (unit.order?.kind !== "move" || unit.order.patrol)) {
      unit.target = this.acquireHostile(unit, spec.los, unit, lostTarget);
      if (unit.target && bounded && (!guardTargetAllowed(this,unit,unit.target,spec) || (unit.guardIgnored===unit.target && this.time<unit.guardIgnoreUntil))) unit.target=null;
      if (unit.target) { unit.route = []; unit.repath = 0; if(bounded)unit.guardEngaged=true; }
    }

    const target = unit.target;
    if (target) {
      if(bounded)unit.guardEngaged=true;
      const aim = this.targetPoint(unit.x, unit.y, target);
      const d = Math.sqrt(distanceSq(unit.x, unit.y, aim.x, aim.y));
      const reach = reachRange;
      if (spec.minRange && d < spec.minRange) {
        // Canhão não atira de perto: recua para ganhar distância.
        const ax = (unit.x - aim.x) / (d || 1), ay = (unit.y - aim.y) / (d || 1);
        const gx = unit.x + ax * 1.5, gy = unit.y + ay * 1.5;
        if (!this.blocked(Math.floor(gx), Math.floor(gy))) { unit.goal = [gx, gy]; unit.route = []; this.moveUnit(unit, dt, spec.speed, 0); }
        else unit.target = null;
        return;
      }
      if (d > reach) {
        unit.repath -= dt;
        if (!unit._navigationPending && (!this.chaseRouteReady || this.chaseRouteReady(unit, target, aim)) && ((!unit.route.length && !unit.goal) || (unit.repath <= 0 && (!unit.lastAim || distanceSq(aim.x, aim.y, ...unit.lastAim) > 2.25)))) {
          unit.lastAim = [aim.x, aim.y];
          unit.repath = 2 + Math.random();
          const tx = Math.floor(aim.x), ty = Math.floor(aim.y);
          if (this.clearLine(unit.x, unit.y, aim.x, aim.y)) {
            unit.route = [];
            unit.goal = [aim.x, aim.y];
          } else {
            const targets = this.around(target.isBuilding ? target.x : tx, target.isBuilding ? target.y : ty, target.size || 1).concat(this.blocked(tx, ty) ? [] : [[tx, ty]]);
            if (this.queueChaseRoute) this.queueChaseRoute(unit, target, aim, targets);
            else {
              const route = this.path(Math.floor(unit.x), Math.floor(unit.y), targets);
              unit.route = route ? route.slice(1) : [];
              unit.goal = [aim.x, aim.y];
            }
          }
        }
        if (!unit.route.length && !unit._navigationPending && !unit._navigationFailed) unit.goal = [aim.x, aim.y];
        this.moveUnit(unit, dt, spec.speed, reach * .9);
      } else {
        unit.route = [];
        unit.goal = null;
        unit.vx *= .6; unit.vy *= .6;
        const dx = aim.x - unit.x, dy = aim.y - unit.y;
        if (Math.abs(dx - dy) > .02) unit.face = dx - dy > 0 ? 1 : -1;
        if (unit.cooldown <= 0 && (spec.projectile !== "bolaGelo" || typeof Geleiro === "undefined" || Geleiro.vez(this, unit))) { // V155: geleiros se revezam
          unit.cooldown = spec.reload;
          unit.anim = 0;
          if (spec.melee) { unit.pending = true; this.sound(spec.beast ? "bite" : "swing", unit.x, unit.y, "u" + unit.id); }
          else if (spec.projectile === "javelin" || spec.projectile === "raiozinho" || spec.projectile === "bolaGelo") unit.pendingThrow = target;
          else if (spec.projectile === "raizes") { if (typeof Druida !== "undefined") Druida.lancar(this, unit, target); } // V155: raízes por baixo da terra
          else if (spec.projectile === "cubo") { if (typeof Compressao !== "undefined") Compressao.lancar(this, unit, target); } // V161: cubo de compressão do grupo
          else if (spec.projectile === "onda") { if (typeof AguaFogo !== "undefined") AguaFogo.onda(this, unit, target); } // V157: ataque do grupo
          else if (spec.projectile === "chamas") { if (typeof AguaFogo !== "undefined") AguaFogo.jorrar(this, unit, target); } // V157: lança-chamas // V145: o dardo sai da mão no fim do embalo
          else this.shoot(unit, target, spec);
        }
      }
      return;
    }

    if (unit.route.length || unit.goal) {
      this.moveUnit(unit, dt, spec.speed, 0);
      if (!unit.route.length && !unit.goal && unit.order?.kind === "move") { unit.order = null; unit.guardPoint=[unit.x,unit.y];unit.guardEngaged=false; if(typeof architectureOf === "function") architectureOf(this).bus.emit("ordem.encerrada",{id:unit.id,kind:"move",reason:"completed"}); }
      return;
    }
    unit.vx *= .7; unit.vy *= .7;

    // Lobos ociosos perambulam perto da toca.
    if (spec.beast) {
      unit.wander -= dt;
      if (unit.wander <= 0) {
        unit.wander = 4 + Math.random() * 7;
        const a = Math.random() * Math.PI * 2, r = Math.random() * 3;
        const gx = unit.home[0] + Math.cos(a) * r, gy = unit.home[1] + Math.sin(a) * r;
        if (!this.blocked(Math.floor(gx), Math.floor(gy))) { unit.goal = [gx, gy]; unit.slow = true; }
      }
    }
  },

  clearLine(x0, y0, x1, y1) {
    // V79: casa por casa, sem passar pela fresta de muro na diagonal (a casa final é o alvo e pode ser prédio).
    if (!segmentFree(this, x0, y0, x1, y1, false)) return false;
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2.5);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (this.blocked(Math.floor(x0 + (x1 - x0) * t), Math.floor(y0 + (y1 - y0) * t))) return false;
    }
    return true;
  },

  moveUnit(unit, dt, speed, stopAt) {
    if (unit.slow && !unit.target) speed *= .45;
    let movement = dt * speed;
    const bounded=(unit.team==="jogador"||unit.team==="rival")&&unit.stance!=="ronda"&&unit.target&&unit.order?.explicit!==true&&unit.guardPoint;
    if(bounded){
      const r=militaryLeash(unit,militarySpec(this,unit));
      // Conservative remaining distance; never use a route to cross the boundary.
      movement=Math.min(movement,Math.max(0,r-Math.hypot(unit.x-unit.guardPoint[0],unit.y-unit.guardPoint[1])));
      if(movement<1e-6){unit.guardIgnored=unit.target;unit.guardIgnoreUntil=this.time+2;guardReturn(this,unit);return;}
    }
    while (movement > 0) {
      let point = unit.route[0] || unit.goal;
      if (!point) break;
      const dx = point[0] - unit.x, dy = point[1] - unit.y;
      const distance = Math.hypot(dx, dy);
      const final = !unit.route.length;
      const stop = final ? stopAt : 0;
      if (distance - stop <= movement) {
        const k = distance > 1e-6 ? Math.max(0, distance - stop) / distance : 0;
        unit.x += dx * k; unit.y += dy * k;
        movement -= Math.max(0, distance - stop);
        unit.step += Math.max(0, distance - stop) * 7;
        if (final) { unit.goal = null; unit.slow = false; break; }
        unit.route.shift();
      } else {
        unit.x += dx / distance * movement;
        unit.y += dy / distance * movement;
        unit.vx = dx / distance * speed; unit.vy = dy / distance * speed;
        unit.step += movement * 7;
        if (Math.abs(dx - dy) > .02) unit.face = dx - dy > 0 ? 1 : -1;
        movement = 0;
      }
    }
  },

  separateUnits(dt) {
    const list = this.units;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        const dx = a.x - b.x, dy = a.y - b.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > .2 || d2 < 1e-8) continue;
        const d = Math.sqrt(d2);
        const push = (.45 - d) * .5 * Math.min(1, dt * 8);
        const px = dx / d * push, py = dy / d * push;
        if (!this.blocked(Math.floor(a.x + px), Math.floor(a.y + py))) { a.x += px; a.y += py; }
        if (!this.blocked(Math.floor(b.x - px), Math.floor(b.y - py))) { b.x -= px; b.y -= py; }
      }
    }
  },

  meleeHitDamage(unit, target) {
    const base = this.calcDamage(militarySpec(this,unit), target);
    return unit.type === "lanceiro" && !target.isBuilding && !target.isWorker && UNIT_TYPES[target.type]?.mounted && Math.random() < .25 ? Math.round(base * 1.5) : base;
  },

  calcDamage(spec, target) {
    const t = target.isBuilding ? { armor: [2, 5], cls: "construcao" } : target.isWorker ? { armor: [0, 0], cls: "aldeao" } : militarySpec(this,target);
    const armor = t.armor[spec.melee ? 0 : 1] || 0;
    return Math.max(1, spec.attack - armor) + ((spec.bonus || {})[t.cls] || 0);
  },

  shoot(unit, target, spec, z0 = 14, team = unit.team) {
    const aim = this.targetPoint(unit.x, unit.y, target);
    const dist = Math.hypot(aim.x - unit.x, aim.y - unit.y);
    const kind = spec.projectile || "arrow";
    const speed = kind === "ball" ? 9 : kind === "rock" ? 5.5 : kind === "javelin" ? 6.5 : kind === "raiozinho" ? 16 : kind === "bolaGelo" ? 8 : ARROW_SPEED;
    // Mira um pouco à frente se o alvo estiver andando.
    const lead = dist / speed;
    const x1 = aim.x + (target.vx || 0) * lead * .5, y1 = aim.y + (target.vy || 0) * lead * .5;
    const hit = Math.random() < spec.accuracy;
    const miss = hit ? [0, 0] : [(Math.random() - .5) * 1.6, (Math.random() - .5) * 1.6];
    this.projectiles.push({
      kind, x0: unit.x, y0: unit.y, z0, x1: (hit ? aim.x : x1) + miss[0], y1: (hit ? aim.y : y1) + miss[1],
      t: 0, dur: Math.max(.25, dist / speed), arc: kind === "ball" ? 10 + dist * 3 : kind === "rock" ? 34 + dist * 10 : kind === "raiozinho" ? 4 + dist : kind === "bolaGelo" ? 16 + dist * 4 : 14 + dist * 7, target, hit,
      fromTower: Boolean(unit.isBuilding && (spec.projectile || 'arrow') === 'arrow'),
      damage: this.calcDamage(spec, target), spec, team, shooter: unit.sourceBuilding || unit
    });
    if (kind === "ball") this.fx.push({ kind: "muzzle", x: unit.x, y: unit.y, angle: Math.atan2(target.y - unit.y, target.x - unit.x) });
    this.sound({ ball: "cannon", rock: "catapult", javelin: "throw", raiozinho: "raiozinho", bolaGelo: "throw" }[kind] || (unit.isBuilding?"bow":"troopBow"), unit.x, unit.y, unit.isBuilding ? "torre" : "u" + unit.id);
  },

  updateTowers(dt) {
    for (const b of [...this.buildings, ...(this.rival?.buildings || [])]) {
      if (b.kind !== "torre" || !b.done) continue;
      const spec = towerAttackSpec(this, b);
      b.cooldown = Math.max(0, (b.cooldown || 0) - dt);
      b.anim = (b.anim ?? 9) + dt;
      const c = { x: b.x + b.size / 2, y: b.y + b.size / 2, team: b.team || "jogador", isBuilding: true, sourceBuilding:b };
      const lostTarget = Boolean(b.target && (!this.isAlive(b.target) || distanceSq(c.x, c.y, b.target.x, b.target.y) > spec.range ** 2));
      if (lostTarget) b.target = null;
      if (!b.target) b.target = this.acquireHostile(c, spec.range, b, lostTarget);
      if (!b.target) continue;
      const dx = b.target.x - c.x, dy = b.target.y - c.y;
      if (Math.abs(dx - dy) > .05) b.face = dx - dy > 0 ? 1 : -1;
      if (b.cooldown <= 0) {
        b.cooldown = spec.reload;
        b.anim = 0;
        this.shoot(c, b.target, spec, typeof ArcheryV64 !== "undefined" ? ArcheryV64.arrowHeight(b) : 66, c.team);
      }
    }
  },

  damage(target, amount, from, angle) {
    if (!this.isAlive(target)) return;
    if (typeof Druida !== "undefined") {   // V155: amarrado pelas raízes leva +10%; Druida que apanha solta os presos
      amount = Druida.bonus(target, amount, this.time);
      if (target._canalizando && amount > 0) Druida.interromper(this, target);
    }
    target.hp -= amount;
    target.hitAt = this.time;
    this.fx.push({ kind: "hit", x: target.x, y: target.y, angle, n: 5 + Math.floor(Math.random() * 4), beast: target.type === "lobo" });
    // V62: dano continua interno, sem números flutuantes.
    // Revida quem o atacou, se não tiver outro alvo.
    if (target.isWorker) {
      if (!target.alarmed) { target.alarmed = true; this.avisoDeCombate(target, "Um aldeão está sendo atacado!", "alarm"); }
      target.threatAt=this.time;
    } else if (from && amount>0 && this.isAlive(from) && this.hostileTo(target,from)) {
      const managed=(target.team==="jogador"||target.team==="rival")&&target.stance!=="ronda";
      const spec=militarySpec(this,target);
      if(managed && spec){
        target.lastDamageAt=this.time;
        target.lastDamageSource=from;
        const aim=this.targetPoint(target.x,target.y,from);
        if(!this.isAlive(target.target)&&Math.abs(aim.x-target.x-(aim.y-target.y))>.02)target.face=aim.x-target.x-(aim.y-target.y)>0?1:-1;
        if(!target.guardPoint||target.order?.kind==="move")target.guardPoint=[target.x,target.y];
        // V173: com ORDEM DE ATAQUE do jogador (ou do comandante) e o alvo dela vivo, a tropa não larga a
        // ordem por levar dano no caminho — antes ela trocava de alvo, perdia a ordem e voltava ao ponto
        // de partida (a "corrente" do ponto de guarda) no meio do caminho.
        const comOrdem=target.order?.kind==="attack"&&target.order.explicit===true&&this.isAlive(target.target);
        // V174: REVIDE. Quem leva um ataque sabe de onde ele veio, mesmo fora da sua visão (um arqueiro
        // de longe), e vai atrás de quem atacou — sem a "corrente" do ponto de guarda. Não larga:
        // uma ordem de ataque do jogador, um inimigo que já está no alcance dele, nem uma ordem de
        // andar (o jogador pode estar recuando a tropa). Os colegas PARADOS por perto vêm ajudar.
        const ocupado=this.isAlive(target.target)&&this.targetDistanceSq(target.x,target.y,target.target)<=(spec.range+.4)**2;
        const andando=target.order?.kind==="move"&&!target.order.patrol;
        if(!comOrdem&&!ocupado&&!andando)revidar(this,target,from);
        const raio=8;   // colegas a até 8 casas ouvem a luta e vêm ajudar
        for(const amigo of this.units){
          if(amigo===target||amigo.dead||amigo.team!==target.team||amigo.stance==="ronda"||amigo.order?.kind==="move"||amigo.order?.explicit)continue;
          if(this.isAlive(amigo.target)||amigo.guardReturning&&this.isAlive(amigo.guardIgnored))continue;
          if((amigo.x-target.x)**2+(amigo.y-target.y)**2>raio*raio)continue;
          const aspec=militarySpec(this,amigo);if(!aspec||aspec.cls==="cerco"||UNIT_TYPES[amigo.type]?.cls==="cerco")continue;
          revidar(this,amigo,from);
        }
      } else if(!target.target&&!target.returning&&target.order?.kind!=="move")target.target=from;
    }
    if (target.hp <= 0) this.kill(target, angle);
  },

  kill(target, angle) {
    target.hp = 0;
    target.dead = true;
    const kind = target.isWorker ? "aldeao" : target.type;
    const dspec = UNIT_TYPES[kind] || {};
    if (kind === "aldeao") this.sound("dieVillager", target.x, target.y);
    else if (dspec.beast) this.sound("yelp", target.x, target.y);
    else if (kind === "catapulta") this.sound("catapultBreak", target.x, target.y);
    else if (dspec.cls === "cerco") this.sound("warriorDie", target.x, target.y);
    else { this.sound("warriorDie", target.x, target.y, null, { pitch: .85 + Math.random() * .3 }); if (dspec.mounted) this.sound("whinny", target.x, target.y); }
    this.corpses.push({ x: target.x, y: target.y, kind, team: target.isWorker ? "jogador" : target.team, face: target.face || (Math.random() < .5 ? -1 : 1), time: this.time, angle });
    this.fx.push({ kind: "death", x: target.x, y: target.y, angle, n: 26 + Math.floor(Math.random() * 12), beast: kind === "lobo" });
    if (target.isWorker) {
      this.clear(target);
      const i = this.workers.indexOf(target);
      if (i >= 0) this.workers.splice(i, 1);
      this.avisoDeCombate(target, "Um aldeão foi morto!");
      return;
    }
    const i = this.units.indexOf(target);
    if (i >= 0) this.units.splice(i, 1);
    if (target.squad) {
      target.squad.members = target.squad.members.filter(u => u !== target);
      if (!target.squad.members.length) {
        this.squads = this.squads.filter(s => s !== target.squad);
        this.avisoDeCombate(target, target.squad.name + " foi derrotada.", "defeat");
      }
    }
    const atacante = { team: target.lastAttackerTeam };
    if (target.team === "fera") this.avisoDeCombate(atacante, "Lobo abatido.");
    if (target.team === "inimigo") {
      if (!target.ondaAtaque) this.avisoDeCombate(atacante, target.voss ? "Soldado do Caldrogo derrotado." : "Bandido derrotado."); // V158: nas ondas, só o aviso de onda derrotada
      if (target.camp && !this.units.some(u => u.camp === target.camp)) {
        this.stock.ouro = Math.min(this.level.storage, this.stock.ouro + 100);
        this.effect(target.camp.x, target.camp.y, "+100 ouro (saque)", RESOURCE.ouro.color);
        this.avisoDeCombate(atacante, "Acampamento de bandidos destruído! Saque: 100 de ouro.");
      }
    }
  }
});

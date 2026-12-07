"use strict";

// =========================================================
// Moinho, fazendas e muros (valores do AoE2).
// =========================================================
BUILDINGS.moinho = { name: "Moinho", cost: { madeira: 100 }, time: 35, hp: 1000, pop: 0, size: 2, dropsite: ["comida"],
  message: "Moinho concluído! Agora dá para construir fazendas perto dele." };
BUILDINGS.fazenda = { name: "Fazenda", cost: { madeira: 60 }, time: 15, hp: 480, pop: 0, size: 3, walkable: true, needs: "moinho", food: 175,
  message: "Fazenda pronta: a semente foi plantada." };
BUILDINGS.palicada = { name: "Paliçada", cost: { madeira: 3 }, time: 5, hp: 250, pop: 0, size: 1, wall: true };
BUILDINGS.muralha = { name: "Muralha de pedra", cost: { pedra: 5 }, time: 8, hp: 1800, pop: 0, size: 1, wall: true };
const FARM = { rate: .33, grow: 20, reseed: { madeira: 60 } };

Object.assign(Village.prototype, {
  // ---------- Fazendas ----------
  assignFarm(worker, farm) {
    if (!farm || !farm.done || farm.exhausted || !this.buildings.includes(farm)) return false;
    const f = farm.farmer;
    if (f && f !== worker && this.workers.includes(f) && f.task === "cultivar" && f.target === farm) return false;
    if (worker.cargoType && worker.cargoType !== "comida") { worker.cargo = 0; worker.cargoType = null; worker.campaignCargo = null; }
    const cx = farm.x + 1, cy = farm.y + 1;
    if (!this.walk(worker, [[cx, cy], [cx + 1, cy], [cx, cy + 1], [cx - 1, cy]], "cultivar")) return false;
    worker.task = "cultivar";
    worker.target = farm;
    farm.farmer = worker;
    return true;
  },

  idleFarmerFor(farm) {
    const idle = this.workers.filter(w => w.state === "ocioso")
      .sort((a, b) => distanceSq(a.x, a.y, farm.x + 1.5, farm.y + 1.5) - distanceSq(b.x, b.y, farm.x + 1.5, farm.y + 1.5));
    return idle.find(w => this.assignFarm(w, farm)) || null;
  },

  updateFarmer(worker, dt) {
    const farm = worker.target;
    if (!farm || !this.buildings.includes(farm) || farm.exhausted) {
      if (worker.cargo > 0) this.sendToHall(worker, "entregar"); else this.clear(worker);
      return;
    }
    farm.farmer = worker;
    // O fazendeiro anda devagar entre as fileiras e para para trabalhar a terra.
    if (worker.fieldGoal) {
      const [gx, gy] = worker.fieldGoal;
      const dx = gx - worker.x, dy = gy - worker.y, d = Math.hypot(dx, dy);
      const step = .32 * dt;
      if (d <= step) { worker.x = gx; worker.y = gy; worker.fieldGoal = null; worker.fieldWait = 1.6 + Math.random() * 2.4; }
      else { worker.x += dx / d * step; worker.y += dy / d * step; worker.fieldFace = dx - dy; }
    } else if ((worker.fieldWait -= dt) <= 0) {
      const row = Math.floor(Math.random() * 5);
      worker.fieldGoal = [farm.x + .35 + Math.random() * 2.3, farm.y + .4 + row * .55];
    }
    if (farm.growth < 1) {
      farm.growth = Math.min(1, farm.growth + dt / FARM.grow);
      return;
    }
    const cap = worker.carryMax = this.carryCapacity("comida");
    const amount = Math.min(farm.food, FARM.rate * dt, Math.max(0,cap - worker.cargo));
    farm.food -= amount;
    worker.cargo += amount;
    worker.cargoType = "comida";
    if (farm.food <= .0001) {
      farm.food = 0;
      farm.exhausted = true;
      farm.farmer = null;
      farm.lastFarmer = worker;
      this.onMessage("Fazenda esgotada — selecione-a para replantar (60 de madeira).");
    }
    if (worker.cargo >= cap - 1e-6 || farm.exhausted) {
      worker.fieldGoal = null;
      if (worker.cargo > 0) this.sendToHall(worker, "entregar", !farm.exhausted);
      else this.clear(worker);
    }
  },

  reseedFarm(farm) {
    if (!farm.exhausted) return "A fazenda ainda tem comida.";
    if (!this.canPay(FARM.reseed)) return "Madeira insuficiente para replantar (60).";
    this.pay(FARM.reseed,false,{x:farm.x+farm.size/2,y:farm.y+farm.size/2});
    Object.assign(farm, { food: BUILDINGS.fazenda.food, growth: 0, exhausted: false });
    this.effect(farm.x + 1.5, farm.y + 1.5, "−60", RESOURCE.madeira.color, 40);
    const last = farm.lastFarmer;
    if (!(last && this.workers.includes(last) && last.state === "ocioso" && this.assignFarm(last, farm))) this.idleFarmerFor(farm);
    this.onMessage("Fazenda replantada.");
    return null;
  },

  // ---------- Muros ----------
  wallLine(x0, y0, x1, y1) {
    // Bresenham: linha de quadrados conectada em 8 direções (permite muro na diagonal).
    const tiles = [];
    let dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy, x = x0, y = y0;
    for (let guard = 0; guard < 200; guard++) {
      tiles.push([x, y]);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x += sx; }
      if (e2 <= dx) { err += dx; y += sy; }
    }
    return tiles;
  },

  placeWall(kind, x0, y0, x1, y1, workers = []) {
    const spec = BUILDINGS[kind];
    const placed = [];
    let short = false;
    for (const [x, y] of this.wallLine(x0, y0, x1, y1)) {
      const existing = this.buildingAt(x, y);
      if (existing && existing.kind === kind) continue;
      if (this.placementProblem(x, y, 1)) continue;
      if (!this.canPay(spec.cost)) { short = true; break; }
      placed.push(this.placeBuilding(kind, x, y, [], true));
    }
    if (!placed.length) return short ? "Recursos insuficientes para o muro." : "Não é possível construir o muro aqui.";
    // Divide os aldeões ao longo do muro; cada um segue construindo o trecho vizinho.
    workers.forEach((w, i) => {
      const site = placed[Math.min(placed.length - 1, Math.floor(i * placed.length / workers.length))];
      this.sendToBuild(w, site);
    });
    const total = Object.entries(spec.cost).map(([t, n]) => n * placed.length + " de " + RESOURCE[t].name.toLowerCase()).join(" + ");
    this.effect(placed[0].x + .5, placed[0].y + .5, "−" + total.split(" ")[0], RESOURCE[Object.keys(spec.cost)[0]].color, 40);
    this.onMessage(placed.length + (placed.length === 1 ? " trecho de " : " trechos de ") + spec.name.toLowerCase() + " (" + total + ")" + (short ? " — faltaram recursos para o resto." : "."));
    return placed;
  }
});

// ---------- Catapulta (Mangonel do AoE2) ----------
UNIT_TYPES.catapulta = { name: "Catapulta", hp: 50, attack: 40, armor: [0, 6], range: 7, minRange: 3, reload: 6, speed: .6, los: 9,
  accuracy: .9, cls: "cerco", projectile: "rock", splash: 1 };
SQUADS.catapulta = { minLevel: 3, name: "Catapulta", short: "Catapulta", unit: "catapulta", count: 1, cost: { madeira: 160, ouro: 135 }, time: 46, symbol: "catapult" };
BUILDINGS.fundicao.trains.push("catapulta", "compressores"); // V162: Quinteto do Cubo na Fundição (tecla E)

"use strict";

const RESOURCE_PORTES = [
  { name: "Pequeno", scale: .72, madeira: 60, pedra: 175, ouro: 400 },
  { name: "Médio", scale: 1, madeira: 100, pedra: 350, ouro: 800 },
  { name: "Grande", scale: 1.3, madeira: 180, pedra: 700, ouro: 1400 }
];
function configureResourceNode(node) {
  if (!["madeira", "pedra", "ouro"].includes(node.type) || node.kind === "ovelha" || node.resourceConfigured) return;
  node.porte = Math.floor(hash(node.x * 11 + 9, node.y * 7 + 5) * 3);
  node.initialAmount = RESOURCE_PORTES[node.porte][node.type];
  node.amount = node.initialAmount;
  node.resourceConfigured = true;
}
function resourceNodeTitle(node) {
  if (node.kind === "ovelha") return "Carcaça de ovelha";
  const name = RESOURCE[node.type].node;
  return node.resourceConfigured ? name + " · " + RESOURCE_PORTES[node.porte].name.toLowerCase() : name;
}

const PROFESSIONS = {
  marceneiro: { name: "Marceneiro", description: "Busca madeira", type: "madeira", symbol: "madeira" },
  frutifero: { name: "Frutífero", description: "Coleta frutas", type: "comida", symbol: "comida" },
  fazendeiro: { name: "Fazendeiro", description: "Cuida de fazendas livres", symbol: "wheat" },
  pedreiro: { name: "Pedreiro", description: "Coleta pedra", type: "pedra", symbol: "pedra" },
  mineiro: { name: "Mineiro", description: "Extrai ouro", type: "ouro", symbol: "ouro" }
};
function workerProfession(worker) {
  if (worker.profession) return worker.profession;
  if (worker.task === "cultivar") return "fazendeiro";
  if (worker.task === "coletar" && worker.target && worker.target.kind !== "ovelha")
    return { madeira: "marceneiro", comida: "frutifero", pedra: "pedreiro", ouro: "mineiro" }[worker.target.type] || null;
  return null;
}
// V109: SEM NOITE. Antes, de 11h a 23h do relógio do jogo escurecia (luzes, lanternas, vaga-lumes,
// sons e falas noturnas). Agora é sempre dia; a contagem de dias continua.
function daylightState(time) {
  const period = 24 * 60;
  return { darkness: 0, day: Math.floor(time / period) + 1, label: "Dia" };
}

Object.assign(Village.prototype, {
  professionStats() {
    const counts = Object.fromEntries(Object.keys(PROFESSIONS).map(key => [key, 0]));
    const waiting = Object.fromEntries(Object.keys(PROFESSIONS).map(key => [key, 0]));
    let idle = 0, other = 0;
    for (const w of this.workers) {
      const role = workerProfession(w);
      if (role) { counts[role]++; if (w.state === "ocioso") waiting[role]++; }
      else if (w.state === "ocioso") idle++; else other++;
    }
    return { counts, waiting, idle, other, total: this.workers.length };
  },
  farmAvailable(farm, worker = null) {
    if (!this.buildings.includes(farm) || farm.dead || farm.kind !== "fazenda" || !farm.done || farm.exhausted) return false;
    const farmer = farm.farmer, reservation = farm.jobReservation;
    if (farmer && farmer !== worker && !farmer.dead && this.workers.includes(farmer) && farmer.task === "cultivar") return false;
    return !(reservation && reservation !== worker && !reservation.dead && this.workers.includes(reservation) && reservation.profession === "fazendeiro");
  },
  releaseProfession(worker) {
    const farm = worker.roleFarm || (worker.target?.kind === "fazenda" ? worker.target : null);
    if (farm?.jobReservation === worker) farm.jobReservation = null;
    if (farm?.farmer === worker) farm.farmer = null;
    worker.profession = null; worker.roleFarm = null;
  },
  roleResourceCandidates(worker, role) {
    const spec = PROFESSIONS[role];
    return [...this.nodes.values()].filter(n => n.type === spec.type && n.amount > 0 && (role !== "frutifero" || n.kind !== "ovelha"))
      .sort((a, b) => distanceSq(worker.x, worker.y, a.x, a.y) - distanceSq(worker.x, worker.y, b.x, b.y) || a.renderSerial - b.renderSerial);
  },
  startProfessionTask(worker, role) {
    if (!PROFESSIONS[role] || worker.dead || !this.workers.includes(worker)) return false;
    if (role === "fazendeiro") {
      const farms = this.buildings.filter(f => this.farmAvailable(f, worker)).sort((a, b) =>
        (a === worker.roleFarm ? -1 : b === worker.roleFarm ? 1 : distanceSq(worker.x, worker.y, a.x, a.y) - distanceSq(worker.x, worker.y, b.x, b.y)));
      for (const farm of farms) {
        if (worker.cargo) {
          if (!this.path(Math.floor(worker.x), Math.floor(worker.y), this.around(farm.x, farm.y, farm.size))) continue;
          if (!this.sendToHall(worker, "entregar")) return false;
        } else if (!this.assignFarm(worker, farm)) continue;
        if (worker.roleFarm && worker.roleFarm !== farm && worker.roleFarm.jobReservation === worker) worker.roleFarm.jobReservation = null;
        farm.jobReservation = worker; worker.roleFarm = farm;
        return true;
      }
      return false;
    }
    if (worker.cargo) return this.sendToHall(worker, "entregar");
    for (const node of this.roleResourceCandidates(worker, role)) {
      if (!this.around(node.x, node.y).length) continue;
      if (this.gather(worker, node)) return true;
    }
    return false;
  },
  addProfession(role) {
    if (!PROFESSIONS[role]) return "Função inválida.";
    const idle = this.workers.filter(w => w.state === "ocioso" && !workerProfession(w));
    if (!idle.length) return "Nenhum trabalhador ocioso disponível.";
    for (const worker of idle) {
      if (!this.startProfessionTask(worker, role)) continue;
      worker.profession = role;
      return null;
    }
    return role === "fazendeiro" ? "Nenhuma fazenda livre, pronta e alcançável." : "Nenhum recurso dessa função está alcançável.";
  },
  removeProfession(role) {
    const list = this.workers.filter(w => workerProfession(w) === role);
    if (!list.length) return "Não há trabalhadores nessa função.";
    // Primeiro libera quem já está esperando, depois o trabalhador com menos carga.
    list.sort((a, b) => Number(b.state === "ocioso") - Number(a.state === "ocioso") || a.cargo - b.cargo);
    const worker = list[0];
    this.releaseProfession(worker);
    if (worker.cargo > 0) {
      // Entrega a carga já coletada antes de ficar ocioso; não descarta recursos.
      if (!this.sendToHall(worker, "entregar")) this.clear(worker);
    } else this.clear(worker);
    return null;
  },
  updateProfessions(dt) {
    this.professionTick = (this.professionTick || 0) - dt;
    if (this.professionTick > 0) return;
    this.professionTick = .5;
    const waiting = this.workers.filter(w => w.profession && w.state === "ocioso" && (w.motionRetryAfter||0)<=this.time);
    if (!waiting.length) return;
    // Duas tarefas aguardando por tick; trabalhadores ativos não atrasam a fila.
    for (let i = 0; i < Math.min(2, waiting.length); i++) {
      this.professionCursor = ((this.professionCursor ?? -1) + 1) % waiting.length;
      const w = waiting[this.professionCursor];
      this.startProfessionTask(w, w.profession);
    }
  }
});

(() => {
  Ganchos.camada(Village.prototype, "update", "aldeia-nova:profissoes", update => function (dt) {
    const result = update.call(this, dt);
    if (!this.world && !this.result) this.updateProfessions(dt);
    return result;
  });
  const gather = Village.prototype.gather;
  Village.prototype.gather = function (worker, node) {
    if (!this.manualWorkOrder && worker.profession === "frutifero" && node && (node.kind === "ovelha" || !this.around(node.x, node.y).length)) {
      node = this.roleResourceCandidates(worker, "frutifero").find(n => this.around(n.x, n.y).length);
    }
    return gather.call(this, worker, node);
  };
  for (const method of ["gather", "move", "sendToBuild", "sendToHall", "hunt", "assignFarm", "clear"]) {
    const previous = Village.prototype[method];
    Village.prototype[method] = function (worker, ...args) {
      const result = previous.call(this, worker, ...args);
      if (this.manualWorkOrder && result !== false && typeof result !== "string") this.releaseProfession(worker);
      return result;
    };
  }
})();

"use strict";
// =========================================================
// V20 — Madeireira e Pedreira (Acampamento de Madeira e de Mineração do AoE2).
// - Liberadas a partir do Centro da Cidade no nível 3.
// - Custo do AoE2: 100 de madeira, 35 s, 1.000 de vida, 2×2.
// - Com pelo menos uma pronta, os aldeões daquele recurso coletam 5% mais
//   rápido e carregam 10% mais (11 em vez de 10).
// - Entrega: madeira vai para a Madeireira ou o Centro, o que estiver mais perto;
//   pedra vai para a Pedreira ou o Centro, o que estiver mais perto.
//   Cada recurso no seu canto: madeira nunca vai para a Pedreira, nem pedra para a Madeireira.
// =========================================================
const CAMP_BONUS = { speed: 1.05, carry: 1.1, minLevel: 3 };

BUILDINGS.madeireira = {
  name: "Madeireira", cost: { madeira: 100 }, time: 35, hp: 1000, pop: 0, size: 2,
  dropsite: ["madeira"], boosts: "madeira", minLevel: CAMP_BONUS.minLevel,
  message: "Madeireira pronta! Lenhadores coletam 5% mais rápido, carregam 10% mais e entregam aqui se estiver mais perto."
};
BUILDINGS.pedreira = {
  name: "Pedreira", cost: { madeira: 100 }, time: 35, hp: 1000, pop: 0, size: 2,
  // V27: como o Acampamento de Mineração do AoE2, recebe pedra E ouro (o bônus continua só da pedra).
  dropsite: ["pedra", "ouro"], boosts: "pedra", minLevel: CAMP_BONUS.minLevel,
  message: "Pedreira pronta! Pedreiros coletam 5% mais rápido e carregam 10% mais. Pedra e ouro podem ser entregues aqui se estiver mais perto."
};

Object.assign(Village.prototype, {
  // Motivo pelo qual uma construção ainda não pode ser feita (ou null se pode).
  buildRequirement(kind) {
    const spec = BUILDINGS[kind];
    if (!spec) return null;
    if (spec.minLevel && this.hall.level < spec.minLevel) return "Requer o Centro da Cidade no nível " + spec.minLevel + ".";
    if (spec.needs && !this.buildings.some(b => b.kind === spec.needs && b.done && !b.dead)) return "Construa um " + BUILDINGS[spec.needs].name + " primeiro.";
    return null;
  },

  // Há uma Madeireira/Pedreira pronta para este recurso? (calculado uma vez por passo da simulação)
  campActive(type) {
    if (this.campStamp !== this.time || !this.campCache) {
      this.campStamp = this.time;
      this.campCache = {};
      for (const b of this.buildings) {
        const boosts = BUILDINGS[b.kind]?.boosts;
        if (boosts && b.done && !b.dead) this.campCache[boosts] = true;
      }
    }
    return Boolean(this.campCache[type]);
  },

  gatherMultiplier(type) { return this.campActive(type) ? CAMP_BONUS.speed : 1; },
  carryCapacity(type) { return Math.round(WORKER.capacity * (1 + .05 * (this.hall.level-1)) * (this.campActive(type) ? CAMP_BONUS.carry : 1) * 100) / 100; }
});

// ---------- V89: postos de coleta obrigatórios (regras em postos.js) ----------
Object.assign(BUILDINGS.madeireira, { cost: { madeira: 90 }, post: "madeira", dropsite: ["madeira"], boosts: "madeira",
  message: "Madeireira pronta! Até 5 lenhadores. Eles entregam aqui; com 150, três aldeões levam tudo ao Centro." });
// (a Pedreira ainda recebe ouro só dos aldeões de província, que têm logística própria)
Object.assign(BUILDINGS.pedreira, { cost: { madeira: 90, ouro: 20 }, post: "pedra", dropsite: ["pedra", "ouro"], boosts: "pedra",
  message: "Pedreira pronta! Até 5 pedreiros. Eles entregam aqui; com 150, três aldeões levam tudo ao Centro." });
BUILDINGS.mina = { name: "Mina", cost: { madeira: 90, ouro: 20 }, time: 35, hp: 1000, pop: 0, size: 2, post: "ouro", dropsite: ["ouro"], boosts: "ouro",
  message: "Mina pronta! Até 5 mineiros. Eles entregam aqui; com 150, três aldeões levam tudo ao Centro." };
for (const k of ["madeireira", "pedreira", "mina"]) delete BUILDINGS[k].minLevel;


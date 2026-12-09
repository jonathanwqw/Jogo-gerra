"use strict";
// =========================================================
// Aldeia CC — V84: MUROS COM AS REGRAS DO AGE OF EMPIRES II
// - Tropas e torres NÃO escolhem muro como alvo sozinhas. Antes, o muro mais perto
//   virava "inimigo" e as tropas paravam para bater nele. Agora só atacam muro
//   quando o jogador manda (ou a IA manda), ou quando o muro fecha a passagem
//   (regra dos 10 trechos, muros-passagem.js).
// - Armadura dos muros como no AoE2 (corpo a corpo / flecha):
//     Paliçada          250 PV   2 / 5
//     Muralha de pedra 1800 PV   8 / 10
//   (os demais prédios continuam 2 / 5). Flecha em muralha faz o mínimo: 1.
// - Cerco (catapulta, bombarda) contra prédio usa a armadura corpo a corpo,
//   como o dano de cerco do AoE2.
// =========================================================
const WALL_ARMOR = { palicada: [2, 5], muralha: [8, 10] };
(() => {
  const P = Village.prototype, acquire = P.acquireHostile, hostile = P.hostileTo, calc = P.calcDamage;
  // durante a busca automática de alvo, muro não conta como inimigo
  P.acquireHostile = function (...args) {
    const world = this.world || this, was = world._autoTarget;
    world._autoTarget = true;
    try { return acquire.apply(this, args); } finally { world._autoTarget = was; }
  };
  P.hostileTo = function (unit, other) {
    if ((this.world || this)._autoTarget && other?.isBuilding && BUILDINGS[other.kind]?.wall) return false;
    // V150: escondido na Névoa — o inimigo não escolhe como alvo
    if ((this.world || this)._autoTarget && other?._hiddenUntil > (this.world || this).time && unit?.team !== "jogador") return false;
    return hostile.call(this, unit, other);
  };
  P.calcDamage = function (spec, target) {
    if (!target?.isBuilding) return calc.call(this, spec, target);
    const armor = WALL_ARMOR[target.kind] || [2, 5];
    const melee = spec.melee || spec.cls === "cerco";
    return Math.max(1, spec.attack - (armor[melee ? 0 : 1] || 0)) + ((spec.bonus || {}).construcao || 0);
  };
})();

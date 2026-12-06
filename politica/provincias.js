"use strict";
// =========================================================
// V25 — Motor político de Caldrogo · 4/5 · PROVÍNCIAS
// Cada território vira uma PROVÍNCIA com economia própria, como nos jogos
// de grande estratégia (o Estado investe e a província rende):
//   nível 1 — guarnição (bloco de exércitos)
//   nível 2 — posto de coleta (madeira/pedra) ou atalaia (ouro)
//   nível 3 — atalaia voltada para o rei
//   nível 4 — paliçada do lado do rei, com passagem
//   nível 5 — próspera: mais aldeões trabalhando nela
// A escolha da próxima província usa utilidade + mapa de influência e
// pensa no FUTURO do rei: regiões ricas no meio do caminho, que Jonathan
// vai precisar quando crescer, valem mais (negar recursos também é guerra).
// =========================================================
const PROVINCE = { firstAt: 360, gap: 120, minScore: .18, devEvery: 20, moveEvery: 2, quotaBase: 3 };
const PROVINCE_NAMES = {
  madeira: ["Mata Negra", "Bosque do Corvo", "Floresta dos Enforcados", "Mata do Lobo Velho", "Bosque Cinzento"],
  pedra: ["Pedreira do Corvo", "Rocha Fria", "Encosta de Ferro", "Pedreira da Viúva", "Penhasco Mudo"],
  ouro: ["Mina da Coroa", "Veio do Diabo", "Mina Funda", "Garganta Dourada", "Mina do Juramento"],
  comida: ["Campos do Sul", "Pomar Esquecido", "Várzea Mansa"]
};

class ProvinceOffice {
  constructor(engine) {
    this.engine = engine; this.world = engine.world; this.base = engine.base;
    this.used = new Set(); this.devClock = 5; this.moveClock = 0;
    this.stats = { founded: 0, developed: 0, workersMoved: 0, denial: 0 };
  }
  get expansion() { return this.engine.commander.expansion; }
  get eco() { return this.engine.commander.strategy; }
  list() { return (this.expansion?.territories || []).filter(t => t.province && (t.state === "held" || t.state === "reivindicando")); }

  maxProvinces() {
    const l = this.base.hall.level, d = this.engine.doctrine;
    // Foco em Formar Províncias: +1 província (+2 com o Centro nível 4).
    // V27: província é uma vila inteira (30–40 aldeões, casas, fazendas, quartel):
    // só a partir do Centro nível 3, quando já existem postos de coleta.
    if (l < CAMP_BONUS.minLevel) return 0;
    const focus = this.engine.focus ? 1 : 0;
    return Math.min(5, (l >= 5 ? 3 : l >= 4 ? 2 : 1) + (d === "expansao" ? 1 : 0) + focus);
  }

  name(type) {
    const pool = PROVINCE_NAMES[type] || ["Terra Nova"];
    const free = pool.filter(n => !this.used.has(n));
    const n = free[0] || pool[0] + " " + (this.used.size + 1);
    this.used.add(n);
    return n;
  }

  // Utilidade de cada região candidata.
  options(exp) {
    const w = this.world, eco = this.eco, E = this.engine, inf = E.influence;
    const [px, py] = [w.hall.x + 2, w.hall.y + 2];
    const taken = c => exp.territories.some(t => (t.state !== "perdido" || w.time - (t.closedAt || 0) < 300) && Math.hypot(t.x - c.x, t.y - c.y) < EXPANSION.radius * 1.6);
    const out = [];
    for (const c of eco.clusters) {
      if (taken(c) || c.dHome < STRATEGY.nearHome || c.type === "comida") continue;
      const campable = c.type !== "ouro" && this.base.hall.level >= CAMP_BONUS.minLevel;
      // V29: vilas podem nascer longe, do lado do rei (a guerra.js filtra o que vale conquistar).
      if (c.dHome > (campable ? 130 : 38)) continue;
      const control = inf.at(inf.control, c.x, c.y);
      const middle = c.dHome / (c.dHome + c.dPlayer);
      const deficit = E.deficit[c.type] ?? .3;
      const aggressive = E.doctrine === "contencao" || E.doctrine === "guerra";
      const considerations = [
        CURVES.linear(c.amount / 2200, 1, .15),                 // riqueza
        CURVES.linear(deficit, .8, .2),                          // o tesouro precisa disso
        CURVES.inverse(c.dHome / 95),                            // distância de casa
        CURVES.logistic(control, aggressive ? -6 : -2, .45),     // segurança (controle)
        aggressive ? CURVES.bell(middle, .5, .18) * .6 + .4 : CURVES.inverse(middle * .8) // negar o futuro do rei
      ];
      out.push({ id: c.type + ":" + Math.round(c.x) + ":" + Math.round(c.y), cluster: c, considerations, denial: aggressive && Math.abs(middle - .5) < .15 });
    }
    return out;
  }

  // Substitui a escolha simples do bloco de expansão.
  claimFor(exp) {
    const w = this.world;
    // Regiões só militares (domínio do Marechal) não ocupam vaga de vila.
    if (w.time < Math.max(exp.nextAt, PROVINCE.firstAt) || exp.active().filter(x => !x.military).length >= this.maxProvinces()) return;
    if (this.engine.commander.governor?.posture === "defender" || !this.eco?.clusters.length) return;
    const best = utilityPick(this.options(exp));
    if (!best || best.score < PROVINCE.minScore) { exp.nextAt = w.time + 30; return; }
    const c = best.cluster;
    const t = { type: c.type, x: c.x, y: c.y, nodes: c.nodes, amount: c.amount, dHome: c.dHome, dPlayer: c.dPlayer, state: "reivindicando", claimedAt: w.time, id: exp.territories.length + 1 };
    // Guarda do tamanho que os agrimensores calcularam para proteger a região.
    if (best.proposal) { t.guardNeed = best.proposal.guard; t.region = best.proposal; }
    // Durante a concentração e o grande ataque, nenhuma vila tira tropas da massa.
    const phase = this.engine.war?.phase;
    // V35: com o Plano de Estado a fundação continua durante a campanha (a massa não é "livre").
    if ((phase === "concentrar" || phase === "atacar") && !this.engine.state) { exp.nextAt = w.time + 30; return; }
    // Quem vai guardar a vila nova não sai mais nas expedições: reserva de expansão.
    for (const s of w.squads) if (s.expansionReserve && (!s.members.some(u => !u.dead))) s.expansionReserve = false;
    t.garrison = exp.raise(t);
    if (!t.garrison) {
      const ai = this.engine.commander, mark = w.squads.filter(s => s.members[0]?.team === "rival" && !s.province && !ai.raidSquads.has(s) && !ai.armies?.armyOf(s) && s.members.some(u => !u.dead));
      for (const s of mark) s.mustered = false;
      if (!w.squads.some(s => s.expansionReserve)) for (const s of mark.slice(0, 2)) s.expansionReserve = true;
      exp.nextAt = w.time + 25; return;
    }
    for (const s of t.garrison.squads) s.expansionReserve = false;
    t.province = { name: this.name(c.type), dev: 1, quota: PROVINCE.quotaBase, founded: w.time, denial: best.denial, score: +best.score.toFixed(2) };
    if (best.proposal) rivalEmit(w, "RIVAL_PROPOSTA_VILA", { type: c.type, lugar: RESOURCE_PLACE[c.type], quantidade: Math.round(best.proposal.amount), recurso: REGION_WORDS[c.type], guarda: best.proposal.guard, provincia: t.province.name, demanda: best.proposal.demand, x: best.proposal.x, y: best.proposal.y });
    exp.territories.push(t);
    exp.stats.claims++;
    exp.nextAt = w.time + (this.engine.focus ? PROVINCE.gap / 2 : PROVINCE.gap);
    this.stats.founded++;
    if (best.denial) this.stats.denial++;
    rivalEmit(w, "RIVAL_MARCHA_REGIAO", { type: c.type, x: t.x, y: t.y, contested: c.dPlayer < c.dHome, lugar: RESOURCE_PLACE[c.type], army: t.garrison.name, provincia: t.province.name });
  }

  update(dt) {
    this.devClock -= dt; this.moveClock -= dt;
    // Províncias com governador são construídas por ele (politica/governadores.js).
    const governed = t => this.engine.governors?.of(t);
    if (this.devClock <= 0) { this.devClock = PROVINCE.devEvery; for (const t of this.list()) if (t.state === "held" && !governed(t)) this.develop(t); }
    if (this.moveClock <= 0) { this.moveClock = PROVINCE.moveEvery; this.staff(); }
  }

  // Investimento do Estado: um passo de desenvolvimento por vez, se o tesouro deixar.
  develop(t) {
    const b = this.base, eco = this.eco, E = this.engine, p = t.province, w = this.world;
    const [hx, hy] = [w.hall.x + 2, w.hall.y + 2], d = Math.hypot(hx - t.x, hy - t.y) || 1, fx = (hx - t.x) / d, fy = (hy - t.y) / d;
    const near = kind => b.buildings.some(s => s.kind === kind && !s.dead && Math.hypot(s.x + 1 - t.x, s.y + 1 - t.y) < 9);
    if (b.buildings.filter(s => !s.done).length >= 2) return;
    // Com governador, a província paga as próprias obras com o banco dela.
    const gov = E.governors?.of(t);
    const buy = (env, cost, fn) => gov ? gov.spend(cost, fn) : (E.canSpend(env, cost) && Boolean(fn()));
    let did = false;
    if (p.dev === 1) {
      if (t.type === "comida" || b.hall.level < CAMP_BONUS.minLevel) did = true; // V89: ouro agora tem posto (Mina)
      else {
        const kind = t.type === "madeira" ? "madeireira" : t.type === "ouro" ? "mina" : "pedreira";
        if (near(kind)) did = true;
        else buy("territorio", BUILDINGS[kind].cost, () => { const spot = eco.siteNear(t.x, t.y, 2, 1, STRATEGY.campRadius + 2); if (spot && eco.place(kind, ...spot)) { did = true; rivalEmit(w, "RIVAL_POSTO", { building: kind, x: spot[0] + 1, y: spot[1] + 1, regiao: true, provincia: p.name }); } return did; });
      }
    } else if (p.dev === 2) {
      if (near("torre")) did = true;
      else buy("defesa", b.buildingCost("torre"), () => { const spot = eco.siteNear(t.x + fx * 4, t.y + fy * 4, BUILDINGS.torre.size, 1, 5); if (spot && eco.place("torre", ...spot)) { did = true; rivalEmit(w, "RIVAL_TORRE", { why: "provincia", x: spot[0] + BUILDINGS.torre.size / 2, y: spot[1] + BUILDINGS.torre.size / 2 }); } return did; });
    } else if (p.dev === 3) {
      if (gov ? gov.canAfford({ madeira: 40 }) : E.canSpend("defesa", { madeira: 40 })) {
        const cx = t.x + fx * 7, cy = t.y + fy * 7, placed = [];
        for (const side of [-1, 1]) {
          const a = [Math.round(cx - fy * side * 2), Math.round(cy + fx * side * 2)], e = [Math.round(cx - fy * side * 6), Math.round(cy + fx * side * 6)];
          const r = b.placeWall("palicada", a[0], a[1], e[0], e[1], eco.builders(a[0], a[1], 1));
          if (Array.isArray(r)) placed.push(...r);
        }
        const exits = b.around(b.hall.x, b.hall.y, HALL_SIZE);
        if (placed.length && !(exits.length && b.path(exits[0][0], exits[0][1], w.around(w.hall.x, w.hall.y, HALL_SIZE)))) for (const s of placed) b.removeBuilding(s);
        did = true;
      }
    } else if (p.dev === 4) did = E.treasury.territorio >= 50;
    if (!did) return;
    p.dev++; this.stats.developed++;
    p.quota = PROVINCE.quotaBase + p.dev - 1 + Math.round((E.deficit[t.type] || 0) * 3);
    if (p.dev === 3 || p.dev === 5) rivalEmit(w, "RIVAL_PROVINCIA_PROSPERA", { x: t.x, y: t.y, provincia: p.name, nivel: p.dev, lugar: RESOURCE_PLACE[t.type] });
  }

  // Leva aldeões até a cota de cada província (só onde dá para entregar perto).
  staff() {
    const b = this.base;
    for (const t of this.list()) {
      if (t.state !== "held" || this.engine.governors?.of(t)) continue;
      const drop = b.dropSiteFor({ x: t.x, y: t.y, cargoType: t.type });
      if (Math.hypot(drop.x + drop.size / 2 - t.x, drop.y + drop.size / 2 - t.y) > 11 && t.dHome > 30) continue;
      const inside = b.workers.filter(a => a.task === "coletar" && a.target && Math.hypot(a.target.x - t.x, a.target.y - t.y) < EXPANSION.radius).length;
      t.province.workers = inside;
      if (inside >= t.province.quota + (this.engine.focus ? 2 : 0)) continue;
      const pool = b.workers.filter(a => !a.dead && !a.cargo && a.task !== "construir" && !(a.task === "coletar" && a.target && Math.hypot(a.target.x - t.x, a.target.y - t.y) < EXPANSION.radius));
      // Prefere quem coleta o mesmo recurso longe; nunca esvazia a comida.
      const food = b.workers.filter(a => a.task === "coletar" && a.target?.type === "comida").length;
      const spare = (typeof jzSpareFirst==="function"?jzSpareFirst:l=>l)(pool), pick = spare.find(a => a.target?.type === t.type) || spare.find(a => a.target?.type !== "comida" || food > 4);
      const node = t.nodes.find(n => n.amount > 0 && b.nodes.get(indexOfTile(n.x, n.y)) === n);
      if (pick && node && b.gather(pick, node)) this.stats.workersMoved++;
    }
  }
}

(() => {
  const claim = RivalExpansion.prototype.claim, limit = RivalExpansion.prototype.limit;
  RivalExpansion.prototype.claim = function () {
    const office = this.commander.politics?.provinces;
    return office ? office.claimFor(this) : claim.call(this);
  };
  RivalExpansion.prototype.limit = function () {
    const office = this.commander.politics?.provinces;
    return office ? office.maxProvinces() : limit.call(this);
  };
})();

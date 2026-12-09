"use strict";
// =========================================================
// V30 — BOT DE GUERRA: o MARECHAL de Caldrogo
// Inspirado na estrutura dos bots de RTS de código aberto (0 A.D. "Petra":
// gerente de defesa + planos de ataque Rush/Raid/Attack/HugeAttack com fase
// de preparação e ponto de reunião; AoE2: grupos de ataque que juntam e
// soltam todos de uma vez; OpenRA: esquadrões de ataque, rush e proteção).
// O Marechal mantém PLANOS, cada um com objetivo, tropas e prazo:
//   DEFESA   (prioridade máxima) — qualquer base, vila, carroça ou aldeão de
//            Caldrogo atacado: calcula pela lei de Lanchester quanto precisa e
//            puxa os grupos mais próximos (reserva → massa → vilas vizinhas).
//   INCURSÃO — poucos e rápidos contra aldeões/postos expostos do rei, para
//            desgastar enquanto o grande exército se junta (a partir de ~10 min).
//   DOMÍNIO  — toma e SEGURA uma região rica do lado do rei, mesmo sem vila
//            (nega o recurso); a vila vem depois, se houver vaga.
//   GRANDE ATAQUE — junta tropas da capital e o excedente das vilas num ponto
//            de reunião avançado e só marcha com a massa reunida e a conta
//            fechando (alvo: a obra do rei mais exposta; depois o Centro).
// Todo soldado é pago pelo Tesoureiro com recurso real: o Marechal PEDE,
// o Tesoureiro aprova o que o tesouro cobre (e manda exportar das vilas).
// =========================================================
const MARSHAL = {
  tick: 2, think: 5, threatRange: 13, defenseMargin: 1.3, raidFrom: 600, raidEvery: 150, raidTime: 140,
  holdFrom: 900, holdMax: 2, hugeFrom: 900, hugeTarget: 1500, minMass: 12, maxMass: 50, hugeTime: 420
};

class Marshal {
  constructor(engine) {
    this.engine = engine; this.world = engine.world; this.base = engine.base; this.commander = engine.commander;
    this.plans = []; this.clock = 1; this.thinkAt = 0; this.raidAt = MARSHAL.raidFrom - 60; this.holdAt = 0; this.requestAt = -999;
    this.huge = { state: "juntar", since: 0, launches: 0 };
    this.stats = { defenses: 0, raids: 0, holds: 0, huge: 0, requests: 0, defenseWins: 0 };
  }
  get A() { return this.commander.armies; }
  get war() { return this.engine.war; }
  get treasurer() { return this.engine.treasurer; }
  hot() { return this.plans.some(p => p.kind === "defesa") || this.huge.state !== "juntar"; }
  say(kind, data) { rivalEmit(this.world, kind, data); }
  post(type, data) { const b = this.base; this.engine.governors?.post.send("Marechal", "Tesoureiro", type, { governador: "o Marechal", provincia: "a Fortaleza", at: [b.hall.x + 2, b.hall.y + 2], ...data }); }

  update(dt) {
    this.clock -= dt;
    if (this.clock > 0 || this.world.result) return;
    this.clock = MARSHAL.tick;
    // Ofensiva é do Marechal: o comandante só defende a Fortaleza de perto.
    const ai = this.commander;
    if (!ai.attacking) { ai.nextRaidAt = Infinity; ai.counterReadyAt = Infinity; }
    this.defend();
    this.tend();
    if (this.world.time - this.thinkAt >= MARSHAL.think) { this.thinkAt = this.world.time; this.think(); }
  }

  // ---------- Grupos disponíveis ----------
  units(s) { return s.members.filter(u => !u.dead); }
  free() {
    // Livres: da capital, fora de exércitos/planos/vilas/prospecção.
    return this.A ? this.A.freeSquads().filter(s => !s.prospecting && !s.expansionReserve) : [];
  }
  centerOf(list) { return [list.reduce((s, u) => s + u.x, 0) / list.length, list.reduce((s, u) => s + u.y, 0) / list.length]; }

  // ---------- DEFESA: tudo o que é de Caldrogo sob ataque ----------
  assets() {
    const w = this.world, b = this.base, out = [];
    out.push({ x: b.hall.x + 2, y: b.hall.y + 2, name: "a Fortaleza" });
    for (const g of this.engine.governors?.list || []) out.push({ x: g.core[0], y: g.core[1], name: g.province.name, gov: g });
    for (const c of this.engine.governors?.caravans.list || []) if (!c.carrier.dead) out.push({ x: c.carrier.x, y: c.carrier.y, name: "uma carroça", moving: true });
    for (const t of this.commander.expansion?.territories || []) if (t.state === "held" && !t.province) out.push({ x: t.x, y: t.y, name: "uma região guardada" });
    void w;
    return out;
  }
  defend() {
    const w = this.world, R = MARSHAL.threatRange;
    const enemies = w.units.filter(u => u.team === "jogador" && !u.dead);
    if (!enemies.length) return;
    for (const asset of this.assets()) {
      const near = enemies.filter(e => Math.hypot(e.x - asset.x, e.y - asset.y) < R);
      if (!near.length) continue;
      let plan = this.plans.find(p => p.kind === "defesa" && Math.hypot(p.x - asset.x, p.y - asset.y) < R);
      if (!plan) {
        plan = { kind: "defesa", x: asset.x, y: asset.y, name: asset.name, since: w.time, armies: [], calmSince: null };
        this.plans.push(plan); this.stats.defenses++;
        this.say("RIVAL_DEFESA", { lugar: asset.name, inimigos: near.length, x: asset.x, y: asset.y });
      }
      plan.enemies = near; plan.calmSince = null; plan.seenAt = w.time;
      // Quanto já defende ali (guarnição local + o que foi mandado).
      const defenders = w.units.filter(u => u.team === "rival" && !u.dead && Math.hypot(u.x - asset.x, u.y - asset.y) < R + 4);
      const ratio = lanchesterRatio(defenders, near);
      if (ratio >= MARSHAL.defenseMargin) continue;
      // Puxa os grupos mais próximos até a conta fechar: livres → massa do grande ataque → vila vizinha.
      const pool = [...this.free(), ...this.massSquads(), ...this.villageSpare(asset)]
        .filter(s => !plan.armies.some(a => a.squads.has(s)))
        .map(s => ({ s, d: Math.hypot(...this.centerOf(this.units(s)).map((v, i) => v - [asset.x, asset.y][i])) }))
        .filter(x => x.d < 90).sort((p, q) => p.d - q.d);
      const sent = [];
      let force = defenders.slice();
      for (const { s } of pool) {
        if (lanchesterRatio(force, near) >= MARSHAL.defenseMargin) break;
        sent.push(s); force = force.concat(this.units(s));
      }
      if (!sent.length) continue;
      for (const s of sent) { const old = this.A.armyOf(s); if (old) old.squads.delete(s); s.province = null; s.mustered = false; }
      const target = near.reduce((a, e) => Math.hypot(e.x - asset.x, e.y - asset.y) < Math.hypot(a.x - asset.x, a.y - asset.y) ? e : a);
      const army = this.A.form(sent, "expedicao", { objective: target, kind: "defesa", plan: "defesa" });
      if (army) { army.state = "marchando"; plan.armies.push(army); }
      this.post("ALERTA", { lugar: asset.name, inimigos: near.length, enviados: sent.length });
    }
  }

  // ---------- Manutenção dos planos ----------
  tend() {
    const w = this.world, t = w.time;
    for (const p of [...this.plans]) {
      p.armies = p.armies.filter(a => !a.dead && a.squads.size);
      if (p.kind === "defesa") {
        // Alvo morto: o exército de defesa mira o próximo intruso perto do ponto.
        // Quem recuou só um pouco e ficou rondando também é caçado (raio maior que o do alarme).
        const near = w.units.filter(u => u.team === "jogador" && !u.dead && Math.hypot(u.x - p.x, u.y - p.y) < MARSHAL.threatRange + 10)
          .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
        for (const a of p.armies) if (!a.objective || !w.isAlive(a.objective)) a.objective = near[0] || null;
        if (!near.length) { p.calmSince ??= t; if (t - p.calmSince > 10) { this.end(p); this.stats.defenseWins++; } }
      } else if (p.kind === "raid") {
        if (!p.armies.length || t - p.since > MARSHAL.raidTime) this.end(p);
      } else if (p.kind === "dominio") {
        if (!p.territory || p.territory.state !== "held" && p.territory.state !== "reivindicando") this.end(p);
      }
    }
    this.tendHuge();
  }
  end(p) {
    for (const a of p.armies) if (!a.dead && p.kind !== "dominio") this.A.dissolve(a);
    this.plans = this.plans.filter(x => x !== p);
  }

  // ---------- Decisões ----------
  think() {
    const w = this.world, t = w.time;
    this.raid(t);
    this.dominate(t);
    this.requestTroops(t);
  }

  // INCURSÃO: um grupo pequeno e rápido contra o que está exposto.
  raid(t) {
    if (t < MARSHAL.raidFrom || t - this.raidAt < MARSHAL.raidEvery || this.plans.some(p => p.kind === "raid")) return;
    const free = this.free();
    if (free.length < 2) return;
    const fast = free.find(s => UNIT_TYPES[this.units(s)[0]?.type]?.mounted) || free.sort((p, q) => this.units(p).length - this.units(q).length)[0];
    const [hx, hy] = [this.base.hall.x + 2, this.base.hall.y + 2];
    const target = this.commander.strategy?.raidTarget(hx, hy);
    if (!target) return;
    const army = this.A.form([fast], "expedicao", { objective: target, kind: "raid", plan: "raid" });
    if (!army) return;
    army.state = "marchando";
    this.raidAt = t; this.stats.raids++;
    this.plans.push({ kind: "raid", since: t, armies: [army], x: target.x, y: target.y });
    this.say("RIVAL_INCURSAO", { alvo: target.isWorker ? "aldeões" : (BUILDINGS[target.kind]?.name || "obra"), x: target.x, y: target.y, n: this.units(fast).length });
  }

  // DOMÍNIO: segura uma região rica do lado do rei, mesmo sem vila.
  dominate(t) {
    const exp = this.commander.expansion, planner = this.engine.planner;
    if (!exp || !planner || t < MARSHAL.holdFrom || t - this.holdAt < 120) return;
    if (this.plans.filter(p => p.kind === "dominio").length >= MARSHAL.holdMax) return;
    if (this.huge.state === "reunir" || this.huge.state === "marchar") return;
    // Só quando as vagas de vila estão cheias (senão, a expansão funda a vila ali mesmo).
    if (exp.active().filter(x => x.province).length < (this.engine.provinces?.maxProvinces() || 0)) return;
    const prop = planner.proposals.find(p => !exp.territories.some(x => (x.state === "held" || x.state === "reivindicando") && Math.hypot(x.x - p.x, x.y - p.y) < 18));
    if (!prop) return;
    const free = this.free();
    const pick = [];
    let n = 0;
    for (const s of free.slice().reverse()) { if (free.length - pick.length <= 1) break; pick.push(s); n += this.units(s).length; if (n >= prop.guard) break; }
    if (n < Math.min(prop.guard, 8)) return;
    const territory = { type: prop.type, x: prop.x, y: prop.y, nodes: prop.nodes, amount: prop.amount, dHome: prop.dHome, dPlayer: prop.dPlayer, state: "reivindicando", claimedAt: t, id: exp.territories.length + 1, military: true };
    territory.garrison = this.A.form(pick, "guarnicao", { station: this.A.passable(prop.x, prop.y) || [prop.x, prop.y], territory });
    exp.territories.push(territory);
    this.holdAt = t; this.stats.holds++;
    this.plans.push({ kind: "dominio", since: t, armies: [territory.garrison], territory, x: prop.x, y: prop.y });
    this.say("RIVAL_DOMINA_AREA", { lugar: RESOURCE_PLACE[prop.type], quantidade: Math.round(prop.amount), recurso: REGION_WORDS[prop.type], tropas: n, x: prop.x, y: prop.y });
  }

  // ---------- GRANDE ATAQUE ----------
  massNeeded() {
    const t = this.world.time, est = this.engine.model.estimate || { armyPower: 0, towers: 0 };
    const byTime = MARSHAL.minMass + Math.floor(Math.max(0, t - MARSHAL.hugeFrom) / 300) * 2;
    return clamp(Math.max(byTime, Math.ceil(est.armyPower / 4.5 * 1.5) + (est.towers || 0) * 3), MARSHAL.minMass, MARSHAL.maxMass);
  }
  massSquads() { return this.world.squads.filter(s => s.massing && s.members.some(u => !u.dead) && !this.A.armyOf(s)); }
  villageSpare(asset = null) {
    const out = [];
    for (const g of this.engine.governors?.list || []) {
      if (asset?.gov === g) continue;
      let keep = WAR.villageKeep;
      for (const s of g.squads().filter(s => !s.escorting).sort((p, q) => q.members.length - p.members.length)) {
        const n = this.units(s).length;
        if (keep > 0) { keep -= n; continue; }
        out.push(s);
      }
    }
    return out;
  }
  hugeTarget() {
    const w = this.world, b = this.base, [hx, hy] = [b.hall.x + 2, b.hall.y + 2];
    // A obra do rei mais exposta (mais longe das atalaias dele e mais perto de Caldrogo); senão o Centro.
    const towers = w.buildings.filter(s => s.kind === "torre" && s.done && !s.dead);
    const exposed = w.buildings.filter(s => !s.dead && !BUILDINGS[s.kind]?.wall && !towers.some(tw => Math.hypot(tw.x + tw.size / 2 - (s.x + s.size / 2), tw.y + tw.size / 2 - (s.y + s.size / 2)) < 9));
    const pick = exposed.sort((p, q) => Math.hypot(p.x - hx, p.y - hy) - Math.hypot(q.x - hx, q.y - hy))[0];
    return pick || w.hall;
  }
  tendHuge() {
    const w = this.world, t = w.time, H = this.huge, W = this.war;
    if (t < MARSHAL.hugeFrom) return;
    const need = this.massNeeded();
    // Depois de uma campanha: recompõe, enche o tesouro de guerra e volta a recrutar.
    if (W && H.state === "juntar") {
      if (W.phase === "recompor" && t - W.phaseAt > 90) W.setPhase("poupar", {});
      else if (W.phase === "poupar" && (W.chestFull() || t - W.phaseAt > 180)) W.setPhase("recrutar", { tropas: H.have || 0, meta: need });
    }
    if (H.state === "juntar") {
      // Marca a massa: tropas livres da capital + excedente das vilas.
      const pool = [...this.free(), ...this.villageSpare()];
      const units = pool.reduce((n, s) => n + this.units(s).length, 0) + this.massSquads().reduce((n, s) => n + this.units(s).length, 0);
      H.have = units;
      if (units >= need * .8 || (t >= MARSHAL.hugeTarget && units >= MARSHAL.minMass)) {
        H.state = "reunir"; H.since = t; H.muster = W?.musterPoint() || [this.base.hall.x + 2, this.base.hall.y + 2];
        if (W) { W.muster = H.muster; W.setPhase("concentrar", { tropas: units, meta: need, x: H.muster[0], y: H.muster[1] }); }
        this.post("PEDIDO_TROPAS", { plano: "grande ataque", tropas: need, tenho: units });
      }
      return;
    }
    if (H.state === "reunir") {
      const [mx, my] = H.muster;
      for (const s of [...this.free(), ...this.villageSpare()]) { const old = this.A.armyOf(s); if (old) old.squads.delete(s); s.province = null; s.massing = true; s.mustered = true; }
      const mass = this.massSquads();
      for (const s of mass) {
        const live = this.units(s), [cx, cy] = this.centerOf(live);
        if (Math.hypot(cx - mx, cy - my) > 5 && (!s.musterOrderAt || t - s.musterOrderAt > 15)) { w.moveSquad(s, mx + (Math.random() - .5) * 4, my + (Math.random() - .5) * 4); s.musterOrderAt = t; }
      }
      const units = mass.flatMap(s => this.units(s));
      const ready = units.filter(u => Math.hypot(u.x - mx, u.y - my) < 10).length;
      const seen = [...this.engine.influence.seen.values()].filter(s => s.kind === "tropa").map(s => ({ type: s.type, hp: UNIT_TYPES[s.type]?.hp || 40 }));
      const odds = seen.length ? lanchesterRatio(units, seen) : 9;
      H.have = units.length;
      if ((ready >= need * .75 && units.length >= need * .75 && odds >= 1.3) || (t - H.since > 240 && units.length >= MARSHAL.minMass)) {
        const target = this.hugeTarget();
        const army = this.A.form(mass, "expedicao", { objective: target, kind: "grande", plan: "grande", rally: [mx, my] });
        for (const s of mass) s.massing = false;
        if (army) { army.state = "marchando"; H.army = army; H.state = "marchar"; H.since = t; H.launches++; this.stats.huge++;
          if (W) W.setPhase("atacar", { tropas: units.length, meta: need, razao: +Math.min(odds, 9).toFixed(1), x: mx, y: my }); }
      } else if (t - H.since > 400) { for (const s of mass) { s.massing = false; s.mustered = false; } H.state = "juntar"; if (W) W.setPhase("recrutar", { tropas: units.length, meta: need }); }
      return;
    }
    if (H.state === "marchar") {
      const a = H.army;
      if (!a || a.dead || !a.squads.size || t - H.since > MARSHAL.hugeTime) {
        if (a && !a.dead) this.A.dissolve(a);
        H.state = "juntar"; H.since = t; H.army = null;
        if (W) W.setPhase("recompor", { campanha: H.launches });
      }
    }
  }

  // Pede ao Tesoureiro o que falta para a massa (a cada 90 s).
  requestTroops(t) {
    if (t < MARSHAL.hugeFrom - 180 || t - this.requestAt < 90 || !this.treasurer) return;
    const need = this.massNeeded(), have = this.huge.have || 0;
    if (have >= need) return;
    this.requestAt = t; this.stats.requests++;
    this.post("PEDIDO_TROPAS", { plano: "grande ataque", tropas: need - have, tenho: have });
    this.treasurer.request("grande ataque", need - have);
  }

  summary() { return { planos: this.plans.map(p => p.kind + (p.name ? "@" + p.name : "")), grande: { estado: this.huge.state, tropas: this.huge.have, meta: this.massNeeded(), ataques: this.huge.launches }, stats: this.stats }; }
}

// ---------- Ligações ----------
(() => {
  // Exércitos de plano do Marechal não são desfeitos quando o comandante não está "atacando".
  const sync = RivalArmies.prototype.syncExpedition;
  RivalArmies.prototype.syncExpedition = function () {
    const ai = this.commander;
    if (!ai.attacking) {
      for (const a of this.armies.filter(a => a.role === "expedicao" && !a.plan)) if (a.state !== "fingindo") this.dissolve(a);
      return;
    }
    return sync.call(this);
  };
  const owns = RivalArmies.prototype.owns;
  RivalArmies.prototype.owns = function (squad) { return Boolean(squad.massing || squad.prospecting) || owns.call(this, squad); };
  const reserved = RivalArmies.prototype.reserved;
  RivalArmies.prototype.reserved = function () { const set = reserved.call(this); for (const s of this.world.squads) if (s.massing || s.prospecting) set.add(s); return set; };
  // O Estado-Maior antigo vira o painel de fases do Marechal (mesmas cartas e ponto de reunião).
  const start = Village.prototype.startRival;
  Village.prototype.startRival = function (...args) {
    const rival = start.apply(this, args);
    const P = this.ai.politics;
    P.marshal = new Marshal(P);
    this.ai.marshal = P.marshal;
    if (P.war) { P.war.think = () => {}; P.war.phase = "recrutar"; }
    const update = P.update.bind(P);
    P.update = dt => { update(dt); P.marshal.update(dt); };
    return rival;
  };
})();

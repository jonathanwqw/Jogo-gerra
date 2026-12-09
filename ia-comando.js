"use strict";
// =========================================================
// V46 — COMANDO DE GUERRA de Caldrogo (ataque em turnos + fúria + defesa ativa)
//
// Revisão das camadas anteriores: o Marechal desligava o relógio de ataques
// do comandante, as incursões só começavam aos 10 min e o grande ataque aos
// 15 min, e só com uma "massa" reunida. O cofre, o celeiro e o tesouro de
// guerra trancavam recursos, e os soldados ficavam presos em guarnições,
// emboscadas e reservas. Numa partida simulada de 30 min, Caldrogo NÃO atacou.
//
// Este comando passa a decidir QUANDO, COM QUANTO e CONTRA O QUÊ atacar:
//   • TURNOS DE ATAQUE com nível crescente:
//       nível 1 — ataca aldeões expostos;  nível 2 — obras de economia;
//       nível 3 — quartéis e atalaias (com cerco, se houver);
//       nível 4+ — o Centro do rei.
//     Cada turno pede mais soldados que o anterior.
//   • FÚRIA (0–100): sobe quando o rei ataca, mata aldeões ou derruba obras
//     de Caldrogo e quando Caldrogo perde uma batalha; desce devagar com o tempo.
//     Fúria alta = turnos mais próximos, nível maior, sai com menos tropa,
//     não recua antes do choque e contra-ataca depois de defender.
//   • DEFESA ATIVA: aldeões atacados fogem para o Centro e o Marechal manda
//     tropas ao local; com fúria, ergue atalaias.
//   • Sem trapaça: tudo é treinado com o recurso real de Caldrogo. O cofre, o
//     celeiro e o tesouro de guerra deixam de trancar recursos — ele se vira
//     com o que tem, e a tropa vem antes da melhoria quando a guerra aperta.
// Também saem: a falsa trégua (era respondida pelas cartas, que não existem
// mais) e as emboscadas escondidas (prendiam soldados longe da luta).
// =========================================================
const COMANDO = {
  firstTurn: 270,          // primeiro turno: 4 min 30 s
  gap: 120, minGap: 45,    // intervalo entre turnos (encurta com a fúria)
  prep: 60,                // tempo extra para juntar a tropa antes de sair com menos
  forceAfter: 150,         // depois disso sai com o que tiver (mínimo 3)
  // Sem teto: cada nível pede mais soldados, para sempre (o limite real é a população).
  wave: lvl => [0, 5, 8, 12, 16, 20][lvl] ?? 20 + (lvl - 5) * 4,
  stall: 240,              // frente sem lutar e sem andar por 4 min volta para casa
  reinforceEvery: 25,      // reforço a frentes desfalcadas
  supplyEvery: 12,
  furyDecay: .1,           // por segundo
  retreatLoss: .7,         // perde 70% da força com inimigo mais forte → recua
  alarmTime: 20, fleeRadius: 9
};

class WarCommand {
  constructor(world, base, commander) {
    this.world = world; this.base = base; this.commander = commander;
    this.fury = 0; this.turn = 0; this.phase = "preparar"; this.nextAt = COMANDO.firstTurn;
    this.fronts = []; this.clock = 1; this.alarms = []; this.supplyAt = 0;
    this.towerAt = 0; this.lastWins = 0; this.lastHit = -99; this.history = [];
    this.stats = { turns: 0, wins: 0, losses: 0, retreats: 0, counters: 0, alarms: 0, flee: 0, towers: 0, furyPeak: 0, reinforcements: 0, stalls: 0, built: {}, trainedWorkers: 0 };
  }
  get phase() { return this.fronts.length ? "atacar" : "preparar"; }
  set phase(v) { /* compatibilidade: a fase agora vem das frentes em campo */ }
  get army() { return this.fronts[this.fronts.length - 1]?.army || null; }
  frontSquads() { return this.fronts.flatMap(f => f.squads); }
  get A() { return this.commander.armies; }
  get marshal() { return this.commander.marshal; }
  hall() { return [this.base.hall.x + 2, this.base.hall.y + 2]; }

  // ---------- Fúria ----------
  anger(v, why) {
    const before = this.fury;
    this.fury = clamp(this.fury + v, 0, 100);
    this.stats.furyPeak = Math.max(this.stats.furyPeak, this.fury);
    const stage = Math.floor(this.fury / 25);
    if (this.fury < (this.furyStage || 0) * 25 - 10) this.furyStage = stage;
    if (why && stage > (this.furyStage || 0)) { this.furyStage = stage; this.note("fúria " + Math.round(this.fury) + " (" + why + ")"); }
    void before;
    // Fúria alta antecipa o próximo turno.
    if (this.fury >= 60) this.nextAt = Math.min(this.nextAt, this.world.time + 20);
  }
  levelBonus() { return this.fury >= 70 ? 2 : this.fury >= 35 ? 1 : 0; }
  nextLevel() { return Math.max(this.turn + 1, 1 + Math.floor(this.world.time / 360)) + this.levelBonus(); }
  gap() { return Math.max(COMANDO.minGap, COMANDO.gap - this.fury * .9); }
  // Tropa antes da melhoria só quando a guerra aperta (fúria) ou o turno está perto e falta gente.
  urgent() {
    if (this.off) return false;
    if (this.fury >= 60) return true;
    if (this.world.time < this.nextAt - 60) return false;
    return this.count(this.pool()) < COMANDO.wave(this.nextLevel());
  }
  note(text) { this.history.push({ t: Math.round(this.world.time), text }); if (this.history.length > 40) this.history.shift(); }

  // ---------- Tropas ----------
  units(s) { return s.members.filter(u => !u.dead && u.hp > 0); }
  pool() {
    const A = this.A; if (!A) return [];
    return this.world.squads.filter(s => {
      if (!s.members.length || s.members[0].team !== "rival" || !this.units(s).length) return false;
      if (s.province || s.campaign || s.prospecting || s.escorting || s.containment) return false;
      if (s.campaignGuard && this.nextLevel() < 4) return false; // guarda parada de campanha reforça os turnos grandes
      const a = A.armyOf(s);
      if (!a) return true;
      if (a.plan === "turno") return false;
      return a.role === "emboscada" || (a.role === "expedicao" && !a.plan && a.kind !== "defesa");
    }).concat(this.garrisonSurplus(), this.villageSurplus());
  }
  // Vilas mandam a sobra da guarnição (cada uma fica com a sua guarda mínima).
  villageSurplus() {
    if (this.nextLevel() < 3 || !this.marshal?.villageSpare) return [];
    try { return this.marshal.villageSpare().filter(s => !s.campaign && !s.escorting && this.units(s).length); } catch (e) { return []; }
  }
  // Guarnição de território fica com pelo menos 3 soldados; o excedente pode ir ao turno.
  garrisonSurplus() {
    const out = [];
    for (const a of this.A?.armies || []) {
      if (a.role !== "guarnicao" || !a.territory || a.containment) continue;
      let keep = 3;
      for (const s of [...a.squads].sort((p, q) => this.units(q).length - this.units(p).length)) {
        if (keep > 0) { keep -= this.units(s).length; continue; }
        if (!s.province && !s.campaign && !s.campaignGuard) out.push(s);
      }
    }
    return out;
  }
  // Soldados de Caldrogo presos em outras funções (vila, guarda, campanha, guarnição mínima).
  tied() {
    let total = 0;
    for (const u of this.world.units) if (u.team === "rival" && !u.dead && !u.squad?.province) total++;
    return Math.max(0, total - this.count(this.pool()) - this.count(this.frontSquads()));
  }
  count(list) { return list.reduce((n, s) => n + this.units(s).length, 0); }

  // ---------- Alvos por nível (a base do rei é conhecida: começo simétrico) ----------
  target(level, cx, cy) {
    const w = this.world;
    const towers = w.buildings.filter(s => s.kind === "torre" && s.done && !s.dead);
    const covered = (x, y) => towers.some(t => Math.hypot(t.x + t.size / 2 - x, t.y + t.size / 2 - y) < 8);
    const center = t => t.isWorker ? [t.x, t.y] : [t.x + (t.size || HALL_SIZE) / 2, t.y + (t.size || HALL_SIZE) / 2];
    const nearest = list => list.reduce((best, t) => { const d = Math.hypot(center(t)[0] - cx, center(t)[1] - cy); return !best || d < best[1] ? [t, d] : best; }, null)?.[0] || null;
    const alive = list => list.filter(t => w.isAlive(t));
    const workers = alive(w.workers);
    const eco = alive(w.buildings.filter(s => ["fazenda", "casa", "moinho", "madeireira", "pedreira", "cais"].includes(s.kind)));
    const mil = alive(w.buildings.filter(s => ["quartel", "cavalarica", "fundicao", "torre"].includes(s.kind)));
    const hall = w.isAlive(w.hall) ? w.hall : null;
    if (level >= 4 && hall && (level >= 5 || this.fury >= 40)) return hall;
    if (level >= 3) { const m = nearest(mil); if (m) return m; }
    if (level >= 2) { const e = nearest(eco.filter(s => !covered(...center(s)))) || nearest(eco); if (e) return e; }
    const exposed = workers.filter(a => !covered(a.x, a.y));
    return nearest(exposed) || nearest(workers) || nearest(eco) || nearest(mil) || hall;
  }

  // ---------- Ciclo ----------
  update(dt) {
    const w = this.world;
    if (w.result || this.off) return;
    this.fury = Math.max(0, this.fury - COMANDO.furyDecay * dt);
    this.clock -= dt;
    if (this.clock > 0) return;
    this.clock = 1;
    const t = w.time;
    this.alarms = this.alarms.filter(a => t - a.t < COMANDO.alarmTime);
    this.watchDefense(t);
    this.tendFronts(t);
    this.prepare(t);
    this.fortify(t);
    if (t - this.supplyAt >= COMANDO.supplyEvery) { this.supplyAt = t; this.supply(t); }
  }

  // Uma onda nova sai no seu horário, mesmo com outras frentes em campo.
  // Casa sob ataque? Defende primeiro: nenhuma onda nova sai enquanto há alarme ou plano de defesa.
  // Só a ameaça perto do Centro segura as ondas; alarme longe fica com a guarda e o Marechal.
  homeThreat() {
    const [hx, hy] = this.hall(), near = p => Math.hypot(p.x - hx, p.y - hy) < 30;
    return this.alarms.some(near) || Boolean(this.marshal?.plans?.some(p => p.kind === "defesa" && near(p)));
  }
  // Guarda de casa: sempre fica alguém; mais gente se a economia foi atacada há pouco.
  homeGuard() {
    const lvl = this.base.hall.level, recent = this.world.time - (this.lastAlarmAt ?? -999) < 180;
    if (lvl < 2 && !recent) return 0;
    return recent ? 4 + lvl * 2 : 2 + lvl;
  }
  // Tropa que pode sair: a mais longe do Centro fica de guarda primeiro.
  available() {
    const [hx, hy] = this.hall(), dist = s => Math.hypot(...this.world.squadCenter(s).map((v, i) => v - [hx, hy][i]));
    const pool = this.pool().sort((p, q) => dist(p) - dist(q));
    let guard = this.homeGuard();
    const out = [];
    for (const s of pool) {
      if (guard > 0 && !s.province && !this.A.armyOf(s)) { guard -= this.units(s).length; continue; }
      out.push(s);
    }
    return out;
  }
  // O alvo se ajusta à força: com pouca gente, ataca aldeões em vez do Centro.
  fitLevel(have) {
    let level = this.nextLevel();
    while (level > 1 && have < COMANDO.wave(level) * .6) level--;
    return level;
  }
  prepare(t) {
    if (t < this.nextAt || this.homeThreat()) return;
    const pool = this.available(), have = this.count(pool);
    const need = COMANDO.wave(this.nextLevel());
    const late = t - this.nextAt;
    // Sai com a onda cheia; ou, passado o preparo, com o que tiver (o alvo se ajusta à força).
    // Depois de derrotas seguidas, o mínimo sobe: não manda em pingos.
    const minimum = 4 + 2 * Math.min(3, this.lossStreak || 0);
    const prep = Math.max(15, COMANDO.prep - this.fury * .45);
    const go = have >= need || (late >= prep && have >= minimum);
    if (!go) return;
    if (this.launch(pool, this.fitLevel(have), t)) this.nextAt = t + this.gap();
  }

  launch(pool, level, t, kind = "turno") {
    const A = this.A; if (!A || !pool.length) return false;
    const need = COMANDO.wave(level), chosen = [];
    let n = 0;
    const [hx, hy] = this.hall();
    const dist = s => Math.hypot(...this.world.squadCenter(s).map((v, i) => v - [hx, hy][i]));
    for (const s of pool.slice().sort((p, q) => dist(p) - dist(q))) {
      if (n >= need + 2) break;
      chosen.push(s); n += this.units(s).length;
    }
    for (const s of chosen) { s.mustered = false; s.massing = false; if (s.province) s.province = null; }
    const [cx, cy] = this.world.squadCenter(chosen[0]);
    const objective = this.target(level, cx, cy);
    if (!objective) return false;
    const army = A.form(chosen, "expedicao", { objective, kind, plan: "turno", turn: this.turn + 1, level });
    if (!army) return false;
    army.state = "reunindo";
    this.turn++; this.stats.turns++;
    this.fronts.push({ army, squads: chosen, power0: army.power0 || 1, level, turn: this.turn, since: t, moveAt: t, pos: [cx, cy], reinforcedAt: t });
    if (kind === "contra") this.stats.counters++;
    this.note("turno " + this.turn + " · nível " + level + " · " + n + " soldados → " + (objective.isWorker ? "aldeões" : objective.isHall ? "Centro" : BUILDINGS[objective.kind]?.name || "alvo") + (this.fronts.length > 1 ? " · " + this.fronts.length + " frentes" : ""));
    if (typeof showToast === "function" && this.world.isAlive?.(this.world.hall)) {
      try { showToast((kind === "contra" ? "Contra-ataque de Caldrogo" : "Caldrogo ataca") + " · onda " + this.turn + " (nível " + level + ", " + n + " soldados)"); } catch (e) { /* interface ausente */ }
    }
    return true;
  }

  // Cada frente luta até vencer, cair ou recuar. Não há prazo: só volta se parar de lutar e de andar.
  tendFronts(t) {
    const A = this.A;
    for (const f of [...this.fronts]) {
      const a = f.army, live = f.squads.flatMap(s => this.units(s));
      const lost = 1 - (live.length ? A.power(live) : 0) / f.power0;
      let end = null;
      if (!live.length) end = "derrota";
      else if (!a || a.dead) end = "recuo";
      else {
        const [cx, cy] = A.center(a);
        if (Math.hypot(cx - f.pos[0], cy - f.pos[1]) > 4) { f.pos = [cx, cy]; f.moveAt = t; }
        // Progresso = andar ou causar dano ao rei. Lutar sem ferir ninguém (alvo inalcançável) não conta.
        if (t - Math.max(f.hitAt || f.since, f.moveAt) > COMANDO.stall) { end = "parada"; this.stats.stalls++; }
        else if (lost >= COMANDO.retreatLoss) {
          const foes = this.world.units.filter(u => u.team === "jogador" && !u.dead && Math.hypot(u.x - cx, u.y - cy) < 14);
          if (lanchesterRatio(live, foes) < 1) end = "recuo";
        }
        // Frente que cresceu sobe de nível (e de alvo).
        if (!end) {
          const lvl = this.fitLevel(live.length);
          if (lvl > f.level) { f.level = lvl; a.level = lvl; a.objective = null; this.note("turno " + f.turn + " sobe para o nível " + lvl); }
        }
        // Frente desfalcada e ainda lutando: até 2 reforços de quem está em casa.
        if (!end && lost >= .4 && (f.reinforcements || 0) < 2 && t - f.reinforcedAt >= COMANDO.reinforceEvery) this.reinforce(f, t);
      }
      if (!end) continue;
      if (a && !a.dead) A.dissolve(a);
      const [hx, hy] = this.hall();
      for (const s of f.squads) if (this.units(s).length && !s.province) this.world.moveSquad?.(s, hx - 4 + Math.random() * 3, hy - 4 + Math.random() * 3);
      if (end === "derrota" || end === "recuo") { this.stats.losses++; this.lossStreak = (this.lossStreak || 0) + 1; if (end === "recuo") this.stats.retreats++; this.anger(20, "batalha perdida"); }
      else { this.stats.wins++; this.lossStreak = 0; }
      this.note("fim do turno " + f.turn + ": " + end + " (perdas " + Math.round(Math.min(1, lost) * 100) + "%)");
      this.fronts = this.fronts.filter(x => x !== f);
    }
  }
  reinforce(f, t) {
    if (this.homeThreat()) return;
    const pool = this.available(); if (this.count(pool) < 3) return;
    const want = Math.max(3, Math.ceil(COMANDO.wave(f.level) / 2)), added = [];
    for (const s of pool) {
      if (this.count(added) >= want) break;
      const old = this.A.armyOf(s); if (old) old.squads.delete(s);
      s.mustered = false; if (s.province) s.province = null;
      f.army.squads.add(s); f.squads.push(s); added.push(s);
    }
    if (!added.length) return;
    // A força de referência soma o reforço: "perdas" continua medindo o que foi comprometido.
    f.power0 += this.A.power(added.flatMap(s => this.units(s)));
    f.reinforcedAt = t; f.reinforcements = (f.reinforcements || 0) + 1; this.stats.reinforcements++;
    this.note("reforço de " + this.count(added) + " soldados para o turno " + f.turn);
  }

  // ---------- Intendência: a economia trabalha para a guerra ----------
  // Casas à frente da população, quartéis conforme a economia, aldeões
  // conforme o nível — tudo pago com recurso real (o construtor respeita canPay).
  supply(t) {
    const b = this.base, c = this.commander, w = this.world;
    const mine = b.workers.filter(a => !a.dead && !a.province).length;
    const own = kind => b.buildings.filter(s => s.kind === kind && !s.province && !s.dead).length;
    // Obra militar e casa não esperam o cofre nem a poupança da melhoria (a guerra não para).
    const build = kind => {
      const S = b.statePlan, saving = c.savingUpgrade, troops = S?._troops;
      if (S) S._troops = true; c.savingUpgrade = false;
      try { if (c.build(kind)) { this.stats.built[kind] = (this.stats.built[kind] || 0) + 1; return true; } return false; }
      finally { if (S) S._troops = troops; c.savingUpgrade = saving; }
    };
    const next = COMANDO.wave(this.nextLevel());
    // 1. Casas: espaço para a próxima onda.
    if (b.popCap - b.population < 5 + Math.ceil(next / 3) && b.buildings.filter(s => s.kind === "casa" && !s.done && !s.province).length < 2) build("casa");
    // 2. Produção militar cresce com a economia e com a fúria.
    const quarters = 1 + Math.floor(mine / 14) + (this.fury >= 50 ? 1 : 0);
    if (mine >= 5 && own("quartel") < quarters) build("quartel");
    else if (mine >= 12 && own("cavalarica") < 1 + Math.floor(mine / 28)) build("cavalarica");
    else if (b.hall.level >= 3 && own("fundicao") < 1 + Math.floor(this.nextLevel() / 6)) build("fundicao");
    // 3. Aldeões: a economia acompanha o tamanho da guerra.
    const goal = 16 + b.hall.level * 8 + (c.politics?.dossier?.villages?.() || 0) * 4 + Math.floor(this.nextLevel() * 1.5);
    if (mine < goal && !b.hall.queue && b.population < b.popCap && !b.hall.upgrading && b.stock.comida >= 50) { b.train(); this.stats.trainedWorkers++; }
    void w; void t;
  }

  // Defesa vencida + fúria → contra-ataque com quem defendeu.
  watchDefense(t) {
    const M = this.marshal;
    if (!M) return;
    const wins = M.stats.defenseWins || 0;
    if (wins > this.lastWins) {
      this.lastWins = wins;
      if (this.fury >= 35) {
        const pool = this.available(), have = this.count(pool);
        if (have >= 4) this.launch(pool, Math.max(1, this.fitLevel(have)), t, "contra");
        else this.nextAt = Math.min(this.nextAt, t + 30);
      }
    }
  }

  // Com fúria, Caldrogo ergue atalaias perto do Centro (pagas com pedra real).
  fortify(t) {
    if (this.fury < 40 || t - this.towerAt < 60) return;
    this.towerAt = t;
    const towers = this.base.buildings.filter(s => s.kind === "torre" && !s.province && !s.dead).length;
    if (towers < 1 + this.base.hall.level && this.commander.build("torre")) { this.stats.towers++; this.note("ergue atalaia"); }
  }

  // ---------- Eventos ----------
  attacked(target, from) {
    const w = this.world, t = w.time;
    if (this.off || !from || from.team !== "jogador") return;
    if (t - this.lastHit > .5) { this.lastHit = t; this.anger(target.isWorker ? 1.2 : target.isBuilding || target.isHall ? .8 : .4, "atacado"); }
    if (target.isWorker || target.isBuilding) {
      this.lastAlarmAt = t;
      const x = target.x + (target.size || 0) / 2, y = target.y + (target.size || 0) / 2;
      if (!this.alarms.some(a => Math.hypot(a.x - x, a.y - y) < 8)) { this.alarms.push({ x, y, t }); this.stats.alarms++; }
      else for (const a of this.alarms) if (Math.hypot(a.x - x, a.y - y) < 8) a.t = t;
      this.flee(from);
    }
  }
  flee(from) {
    // Aldeões perto do agressor largam o trabalho e correm para o Centro.
    for (const a of this.base.workers) {
      if (a.dead || a.province || Math.hypot(a.x - from.x, a.y - from.y) > COMANDO.fleeRadius) continue;
      if ((a.fleeUntil || 0) > this.world.time) continue;
      this.base.sendToHall(a, "entregar"); a.fleeUntil = this.world.time + 10; this.stats.flee++;
    }
  }
  // Golpe de um soldado de Caldrogo no rei: a frente dele está progredindo.
  struck(from) {
    const s = from?.squad; if (!s) return;
    for (const f of this.fronts) if (f.squads.includes(s)) { f.hitAt = this.world.time; return; }
  }
  died(target) {
    if (this.off) return;
    if (target.isWorker) this.anger(10, "aldeão morto");
    else if (target.isBuilding || target.isHall) this.anger(15, "obra derrubada");
    else this.anger(1.5, "soldado morto");
  }

  summary() {
    return { fase: this.phase, turno: this.turn, proximoNivel: this.nextLevel(), proximoEm: Math.max(0, Math.round(this.nextAt - this.world.time)),
      furia: Math.round(this.fury), frentes: this.fronts.map(f => ({ turno: f.turn, nivel: f.level, soldados: this.count(f.squads) })), disponivel: this.count(this.pool()), stats: this.stats, historico: this.history.slice(-8) };
  }
}

(() => {
  // Ofensiva do Marechal sai de cena: ele só DEFENDE (e mantém os planos de defesa).
  Marshal.prototype.raid = function () {};
  Marshal.prototype.tendHuge = function () {};
  Marshal.prototype.dominate = function () {};
  // Alarmes de aldeões/obras atacados viram pontos que o Marechal defende.
  const assets = Marshal.prototype.assets;
  Marshal.prototype.assets = function () {
    const out = assets.call(this);
    for (const a of this.commander.warCommand?.alarms || []) out.push({ x: a.x, y: a.y, name: "os aldeões" });
    return out;
  };
  // Sem trégua falsa (era respondida por carta) e sem emboscadas escondidas.
  GOVERN.truceAt = Infinity; GOVERN.truceLate = Infinity; GOVERN.ambushFirst = Infinity;
  // Nada de recurso trancado: Caldrogo se vira com o que tem.
  const locked = StatePlan.prototype.locked;
  const off = engine => Boolean(engine?.commander?.warCommand?.off);
  StatePlan.prototype.locked = function (k) { return this._troops && !off(this) ? 0 : locked.call(this, k); }; // tropa nunca espera o cofre
  const reserve = WarCouncil.prototype.reserve;
  WarCouncil.prototype.reserve = function () { return off(this) ? reserve.call(this) : {}; };
  // Reserva da capital menor (as tropas vão para os turnos; a defesa puxa quem estiver livre).
  const containTarget = StatePlan.prototype.containTarget;
  StatePlan.prototype.containTarget = function () {
    if (off(this)) return containTarget.call(this);
    const lvl = this.base.hall.level;
    return lvl >= 3 ? Math.min(containTarget.call(this), 2 + lvl) : 0;
  };
  // Guerra apertando: tropa antes da melhoria do Centro.
  const armyFirst = PoliticalEngine.prototype.armyFirst;
  PoliticalEngine.prototype.armyFirst = function () {
    return Boolean(this.commander.warCommand?.urgent()) || armyFirst.call(this);
  };
  // Turno não recua antes do choque quando a fúria está alta.
  const badOdds = RivalArmies.prototype.badOdds;
  RivalArmies.prototype.badOdds = function (a, list, cx, cy) {
    const C = this.commander.warCommand;
    if (a.plan === "turno" && C && (C.fury >= 50 || a.level >= 4)) { a.committed = true; return false; }
    return badOdds.call(this, a, list, cx, cy);
  };
  // Alvo morto: o turno segue para o próximo alvo do seu nível.
  const objectiveOf = RivalArmies.prototype.objectiveOf;
  RivalArmies.prototype.objectiveOf = function (a) {
    const C = this.commander.warCommand;
    if (a.plan === "turno" && C && (!a.objective || !this.world.isAlive(a.objective))) {
      const [cx, cy] = this.center(a);
      a.objective = C.target(a.level || 1, cx, cy);
      return a.objective;
    }
    return objectiveOf.call(this, a);
  };

  const start = Village.prototype.startRival;
  Village.prototype.startRival = function (...args) {
    const rival = start.apply(this, args);
    const ai = this.ai, P = ai.politics;
    ai.warCommand = new WarCommand(this, rival, ai);
    // O teto do exército acompanha o tamanho do próximo turno.
    const level = ai.updateAttackLevel.bind(ai);
    ai.updateAttackLevel = function () {
      const p = level(), C = this.warCommand;
      // Teto = presos em outras funções + quem está no turno + o próximo turno.
      if (C && !C.off) p.armyCap = C.tied() + C.count(C.frontSquads()) + COMANDO.wave(C.nextLevel()) + 4;
      return p;
    };
    const update = P.update.bind(P);
    P.update = dt => { update(dt); ai.warCommand.update(dt); };
    return rival;
  };

  // Eventos do combate alimentam a fúria e os alarmes.
  const damage = Village.prototype.damage;
  Village.prototype.damage = function (target, amount, from, angle) {
    const world = this.world || this;
    if (amount > 0 && target && (target.team === "rival") && world.isAlive?.(target)) world.ai?.warCommand?.attacked(target, from);
    else if (amount > 0 && from?.team === "rival" && target && (target.team || "jogador") === "jogador") world.ai?.warCommand?.struck(from);
    return damage.call(this, target, amount, from, angle);
  };
  const kill = Village.prototype.kill;
  Village.prototype.kill = function (target, angle) {
    const world = this.world || this;
    const was = target && !target.dead && target.team === "rival";
    const r = kill.call(this, target, angle);
    if (was) world.ai?.warCommand?.died(target);
    return r;
  };
})();

"use strict";
// =========================================================
// V24 — BLOCO 2 · EXÉRCITOS da Fortaleza de Ferro.
// As tropas continuam com a mecânica de sempre (cada esquadrão anda com
// a sua formação). Este bloco só ORGANIZA: junta esquadrões em exércitos
// e comanda o bloco inteiro.
//  • Formação em blocos: corpo a corpo na frente (cavalaria nas pontas),
//    atiradores e cerco atrás, todos virados para o objetivo.
//  • Marcha por etapas: o exército avança um trecho e ESPERA os atrasados
//    antes do próximo — ninguém chega em fila, um atrás do outro.
//  • Combate em conjunto: cada esquadrão escolhe o alvo que lhe convém
//    (lanceiro em cavalaria, cavalaria em atirador/cerco...).
//  • Papéis: expedição (ataque), guarnição (território), emboscada
//    (escondida na mata), e retirada fingida que puxa o perseguidor
//    para a emboscada.
// =========================================================
const ARMY = {
  tick: .8, leg: 9, slotGap: 2.5, rowGap: 3.3, arrive: 3.6, quorum: .72, legTimeout: 22,
  gatherTimeout: 30, contact: 9, engage: 12, calm: 5, retreatAt: .35,
  garrisonChase: 14, ambushTrigger: 7, ambushTimeout: 420
};
const ARMY_NAMES = ["Coluna de Ferro", "Punho da Fortaleza", "Lâminas Negras", "Guarda Cinzenta", "Lobos de Caldrogo", "Martelo do Norte", "Sombra da Mata"];

class RivalArmies {
  constructor(world, base, commander) {
    this.world = world; this.base = base; this.commander = commander;
    this.armies = []; this.nextId = 1; this.clock = 0;
    this.stats = { formed: 0, expeditions: 0, garrisons: 0, ambushes: 0, ambushHits: 0, feints: 0, legs: 0, regroups: 0 };
  }

  // ---------- Consultas para os outros blocos ----------
  armyOf(squad) { return this.armies.find(a => a.squads.has(squad)) || null; }
  owns(squad) { return Boolean(squad.province) || Boolean(squad.mustered && !squad.expansionReserve && !this.commander.raidSquads.has(squad)) || Boolean(this.armyOf(squad)); } // esquadrões de província obedecem ao governador
  reserved() { const set = new Set(); for (const a of this.armies) if (a.role !== "expedicao") for (const s of a.squads) set.add(s); for (const s of this.world.squads) if (s.province || s.expansionReserve) set.add(s); return set; }
  alive(squad) { return squad.members.some(u => !u.dead && u.hp > 0); }
  members(a) { const out = []; for (const s of a.squads) for (const u of s.members) if (!u.dead && u.hp > 0) out.push(u); return out; }
  center(a) { const m = this.members(a); return m.length ? [m.reduce((s, u) => s + u.x, 0) / m.length, m.reduce((s, u) => s + u.y, 0) / m.length] : [0, 0]; }
  power(list) { return list.reduce((s, u) => s + u.hp * ((UNIT_TYPES[u.type]?.attack || 2) + 3) / 10, 0); }
  // Esquadrões livres (fora de exércitos e de expedições), perto de casa primeiro.
  freeSquads() {
    const w = this.world, hx = this.base.hall.x + 2, hy = this.base.hall.y + 2;
    return w.squads.filter(s => s.members[0]?.team === "rival" && !s.province && this.alive(s) && !this.owns(s) && !this.commander.raidSquads.has(s))
      .sort((a, b) => { const [ax, ay] = w.squadCenter(a), [bx, by] = w.squadCenter(b); return distanceSq(ax, ay, hx, hy) - distanceSq(bx, by, hx, hy); });
  }

  form(squads, role, opts = {}) {
    const list = squads.filter(s => this.alive(s));
    if (!list.length) return null;
    for (const s of list) { const old = this.armyOf(s); if (old) old.squads.delete(s); }
    const a = { id: this.nextId++, name: ARMY_NAMES[(this.nextId - 2) % ARMY_NAMES.length], role, squads: new Set(list), state: "reunindo", since: this.world.time, ...opts };
    a.power0 = this.power(this.members(a));
    this.armies.push(a);
    this.stats.formed++;
    if (role === "expedicao") this.stats.expeditions++;
    if (role === "guarnicao") this.stats.garrisons++;
    if (role === "emboscada") this.stats.ambushes++;
    return a;
  }
  dissolve(a) { this.armies = this.armies.filter(x => x !== a); for (const s of a.squads) s.armyGoal = null; a.squads.clear(); a.dead = true; }

  // ---------- Formação em blocos ----------
  slots(a, cx, cy, dx, dy) {
    const list = [...a.squads].filter(s => this.alive(s));
    const cls = s => UNIT_TYPES[s.members.find(u => !u.dead)?.type]?.cls;
    const front = list.filter(s => ["infantaria", "cavalaria"].includes(cls(s)));
    const back = list.filter(s => !front.includes(s));
    // Cavalaria nas pontas da linha da frente.
    front.sort((p, q) => (cls(p) === "cavalaria") - (cls(q) === "cavalaria"));
    const ordered = [];
    front.forEach((s, i) => { if (cls(s) === "cavalaria") (i % 2 ? ordered.push(s) : ordered.unshift(s)); else ordered.splice(Math.floor(ordered.length / 2), 0, s); });
    const px = -dy, py = dx, out = new Map(), used = new Set();
    // Campo aberto: bloco largo. Trilha estreita: o bloco se afina em coluna curta.
    let depthShift = 0;
    const place = (lat, depth) => {
      for (const f of [1, .5, 0]) for (let back = 0; back < 4; back++) {
        const x = cx + px * lat * f + dx * (depth - depthShift - back * 1.6), y = cy + py * lat * f + dy * (depth - depthShift - back * 1.6);
        const tx = Math.floor(x), ty = Math.floor(y), key = tx + ":" + ty;
        if (used.has(key) || !this.open(tx, ty)) continue;
        used.add(key);
        if (f < 1) depthShift += back * .4;
        return [tx + .5, ty + .5];
      }
      return this.passable(cx, cy) || [cx, cy];
    };
    const row = (arr, depth) => arr.forEach((s, i) => out.set(s, place((i - (arr.length - 1) / 2) * ARMY.slotGap, depth)));
    row(ordered, 0);
    row(back, back.length && ordered.length ? -ARMY.rowGap : 0);
    return out;
  }
  // Ladrilho livre e não encurralado (pelo menos 4 vizinhos livres).
  open(tx, ty) {
    const w = this.world;
    if (!inside(tx, ty) || w.blocked(tx, ty)) return false;
    let free = 0;
    for (const [dx, dy] of STEPS) if (inside(tx + dx, ty + dy) && !w.blocked(tx + dx, ty + dy)) free++;
    return free >= 4;
  }
  passable(x, y) {
    for (let r = 0; r <= 6; r++) for (let k = 0; k < (r ? 8 + r * 4 : 1); k++) {
      const a = k / (8 + r * 4) * Math.PI * 2, tx = Math.floor(x + Math.cos(a) * r), ty = Math.floor(y + Math.sin(a) * r);
      if (this.open(tx, ty)) return [tx + .5, ty + .5];
    }
    return null;
  }
  // Unidade empurrada para dentro da mata: volta para o ladrilho livre mais próximo.
  rescue(u) {
    if (!this.world.blocked(Math.floor(u.x), Math.floor(u.y))) return false;
    const p = this.passable(u.x, u.y);
    if (!p || Math.hypot(p[0] - u.x, p[1] - u.y) > 2.5) return false;
    u.x = p[0]; u.y = p[1]; u.vx = u.vy = 0; u.motionStatus = "parado";
    this.stats.rescues = (this.stats.rescues || 0) + 1;
    return true;
  }
  // Manda cada esquadrão para o seu lugar no bloco, sem repetir ordens iguais.
  // Lugar inalcançável (sem caminho): o esquadrão encosta em quem já chegou
  // e deixa de segurar a marcha do bloco.
  hold(a, cx, cy, dx, dy) {
    const w = this.world, t = w.time, places = this.slots(a, cx, cy, dx, dy);
    let ready = 0, total = 0;
    const arrived = [];
    for (const [s, [gx, gy]] of places) {
      const live = s.members.filter(u => !u.dead);
      if (live.some(u => Math.hypot(u.x - gx, u.y - gy) < ARMY.arrive)) arrived.push(live);
    }
    for (const [s, slot] of places) {
      if ((s.defendUntil || 0) > t) continue;
      const live = s.members.filter(u => !u.dead);
      let [gx, gy] = slot;
      const key = Math.round(gx) + ":" + Math.round(gy);
      if (s.slotKey !== key) { s.slotKey = key; s.slotFails = 0; }
      for (const u of live) if (u.motionStatus === "sem_caminho" && this.rescue(u)) s.armyGoal = null;
      const stuck = live.filter(u => u.motionStatus === "sem_caminho" || (!u.order && !u.target && Math.hypot(u.x - gx, u.y - gy) > ARMY.arrive)).length > live.length / 2;
      if (stuck && t - (s.armyOrderAt || 0) > 3) s.slotFails++;
      if (s.slotFails >= 2) {
        // Alternativa: perto de um esquadrão que já chegou; senão, o centro do bloco.
        const ref = arrived.find(m => m !== live && m.length);
        [gx, gy] = ref ? w.squadCenter({ members: ref }) : [cx, cy];
      }
      total += live.length;
      const near = live.filter(u => Math.hypot(u.x - gx, u.y - gy) < ARMY.arrive).length;
      ready += s.slotFails >= 4 ? live.length : near;
      const g = s.armyGoal;
      const idleFar = live.some(u => !u.order && !u.target && Math.hypot(u.x - gx, u.y - gy) > ARMY.arrive);
      if (!g || Math.hypot(g[0] - gx, g[1] - gy) > 1.2 || idleFar && t - (s.armyOrderAt || 0) > 4) {
        w.moveSquad(s, gx, gy); s.armyGoal = [gx, gy]; s.armyOrderAt = t;
      }
    }
    return total ? ready / total : 1;
  }

  // ---------- Ciclo ----------
  update(dt) {
    this.clock -= dt;
    if (this.clock > 0) return;
    this.clock = ARMY.tick;
    const w = this.world;
    if (w.result) return;
    this.syncExpedition();
    for (const a of [...this.armies]) {
      for (const s of [...a.squads]) if (!this.alive(s) || !w.squads.includes(s)) a.squads.delete(s);
      if (!a.squads.size) { this.dissolve(a); continue; }
      if (a.role === "expedicao") this.expedition(a);
      else if (a.role === "guarnicao") this.garrison(a);
      else if (a.role === "emboscada") this.ambush(a);
    }
  }

  // O comandante decide QUANDO atacar; este bloco decide COMO a força anda e luta.
  syncExpedition() {
    const ai = this.commander, w = this.world;
    const exp = this.armies.filter(a => a.role === "expedicao");
    if (!ai.attacking) {
      for (const a of exp) if (a.state !== "fingindo") this.dissolve(a);
      return;
    }
    const loose = [...ai.raidSquads].filter(s => this.alive(s) && !this.owns(s));
    if (!loose.length) return;
    const current = exp.find(a => a.state !== "fingindo");
    if (current) { for (const s of loose) current.squads.add(s); return; }
    const gov = ai.governor;
    const plan = gov ? gov.expeditionPlan(loose) : null;
    if (plan?.flank && loose.length >= 3) {
      // Reviravolta: uma coluna faz barulho no Centro, a outra pega a economia.
      const n = Math.max(1, Math.floor(loose.length / 3));
      const flank = this.form(loose.slice(-n), "expedicao", { objective: plan.flank, kind: "flanco", feintFor: null });
      const main = this.form(loose.slice(0, -n), "expedicao", { objective: plan.main, kind: "isca" });
      if (flank && main) { flank.partner = main; main.partner = flank; }
      this.stats.feints++;
      rivalEmit(w, "RIVAL_EXPEDICAO", { x: this.center(main)[0], y: this.center(main)[1], squads: loose.length, tipo: "dupla", army: main?.name });
      return;
    }
    const a = this.form(loose, "expedicao", { objective: plan?.main || null, kind: plan?.kind || "ataque" });
    if (a) rivalEmit(w, plan?.kind === "contra" ? "RIVAL_CONTRA_ATAQUE" : plan?.kind === "traicao" ? "RIVAL_TRAICAO" : "RIVAL_EXPEDICAO", { x: this.center(a)[0], y: this.center(a)[1], squads: loose.length, tipo: a.kind, army: a.name, alvo: plan?.label });
  }

  objectiveOf(a) {
    const w = this.world;
    // Defesa sem intruso à vista: segura a posição (não sai atacando a aldeia do rei).
    if (a.kind === "defesa") return a.objective && w.isAlive(a.objective) ? a.objective : null;
    if (a.objective && w.isAlive(a.objective)) return a.objective;
    const [cx, cy] = this.center(a);
    a.objective = this.commander.strategy?.raidTarget(cx, cy) || (w.isAlive(w.hall) ? w.hall : null);
    return a.objective;
  }
  pointOf(t) { return t.isBuilding || t.isHall ? [t.x + (t.size || HALL_SIZE) / 2, t.y + (t.size || HALL_SIZE) / 2] : [t.x, t.y]; }

  // Inimigos do jogador (tropas e aldeões) perto de um ponto.
  enemiesNear(x, y, r) {
    const w = this.world, out = [];
    // Qualquer hostil no caminho: tropas do rei e também feras/bandidos do mapa.
    for (const u of w.units) if ((u.team === "jogador" || u.team === "fera" || u.team === "inimigo") && !u.dead && distanceSq(u.x, u.y, x, y) < r * r) out.push(u);
    for (const u of w.workers) if (!u.dead && distanceSq(u.x, u.y, x, y) < r * r) out.push(u);
    return out;
  }

  // Cada esquadrão pega o inimigo que ele vence melhor.
  fight(a, enemies, cx, cy) {
    const w = this.world, t = w.time;
    for (const s of a.squads) {
      if ((s.defendUntil || 0) > t) continue;
      const live = s.members.filter(u => !u.dead);
      if (!live.length) continue;
      const [sx, sy] = w.squadCenter({ members: live });
      const spec = UNIT_TYPES[live[0].type] || {};
      const value = e => {
        const ec = UNIT_TYPES[e.type]?.cls || (e.isWorker ? "aldeao" : "");
        let v = 1 / (Math.hypot(e.x - sx, e.y - sy) + 2);
        if (spec.bonus?.[ec]) v *= 3;
        if (spec.cls === "cavalaria" && (ec === "arqueiro" || ec === "cerco")) v *= 2.5;
        if (spec.cls === "arqueiro" && ec === "infantaria") v *= 1.3;
        if (e.isWorker) v *= spec.cls === "cavalaria" ? 1.4 : .6;
        return v;
      };
      const target = enemies.reduce((best, e) => value(e) > value(best) ? e : best, enemies[0]);
      if (live.some(u => u.target !== target)) { w.attackWith(s, target); s.armyGoal = null; }
    }
    a.lastFight = t;
    void cx; void cy;
  }

  // Marcha pelo caminho real (A*), em etapas: o bloco espera os atrasados.
  march(a, tx, ty) {
    const w = this.world, [cx, cy] = this.center(a);
    const d = Math.hypot(tx - cx, ty - cy) || 1;
    const key = Math.round(tx) + ":" + Math.round(ty);
    const due = !a.leg || a.legReached || w.time - (a.legStart || 0) > ARMY.legTimeout || a.legTarget !== key;
    if (due) {
      if (a.pathKey !== key || !a.path || w.time - (a.pathAt || 0) > 25 || (a.leg && !a.legReached)) {
        const start = this.passable(cx, cy) || [cx, cy], goal = this.passable(tx, ty) || [tx, ty];
        const route = w.path(Math.floor(start[0]), Math.floor(start[1]), [[Math.floor(goal[0]), Math.floor(goal[1])]]);
        a.path = route ? route.map(p => [p[0] + .5, p[1] + .5]) : null; a.pathKey = key; a.pathAt = w.time;
        this.stats.paths = (this.stats.paths || 0) + 1;
      }
      let next = null, dir = [(tx - cx) / d, (ty - cy) / d];
      if (a.path && a.path.length) {
        // Próximo ponto do caminho a ~ARMY.leg do centro do bloco.
        let i = 0;
        while (i < a.path.length - 1 && Math.hypot(a.path[i][0] - cx, a.path[i][1] - cy) < ARMY.leg) i++;
        next = a.path[i];
        a.path = a.path.slice(Math.max(0, i - 2));
        const ahead = a.path[Math.min(a.path.length - 1, 4)] || next;
        const dl = Math.hypot(ahead[0] - next[0], ahead[1] - next[1]);
        if (dl > .5) dir = [(ahead[0] - next[0]) / dl, (ahead[1] - next[1]) / dl];
        else { const dn = Math.hypot(next[0] - cx, next[1] - cy) || 1; dir = [(next[0] - cx) / dn, (next[1] - cy) / dn]; }
      } else next = this.passable(cx + dir[0] * Math.min(ARMY.leg, d), cy + dir[1] * Math.min(ARMY.leg, d)) || [tx, ty];
      a.leg = next; a.dir = dir; a.legStart = w.time; a.legReached = false; a.legTarget = key;
      this.stats.legs++;
    }
    const ready = this.hold(a, a.leg[0], a.leg[1], a.dir[0], a.dir[1]);
    // Só segue quando a maior parte do bloco chegou: quem estava atrás alcança.
    if (ready >= ARMY.quorum) a.legReached = true; else if (w.time - a.legStart > 6) this.stats.regroups++;
    return d;
  }

  expedition(a) {
    const w = this.world, t = w.time, [cx, cy] = this.center(a), list = this.members(a);
    const enemies = this.enemiesNear(cx, cy, a.state === "combate" ? ARMY.engage : ARMY.contact).filter(e => !e.isWorker || a.kind !== "isca" || Math.hypot(e.x - cx, e.y - cy) < 6);
    // Retirada: força muito reduzida. Se há emboscada no caminho de casa, é retirada FINGIDA.
    if (a.state !== "fingindo" && a.power0 > 0 && this.power(list) < a.power0 * ARMY.retreatAt && enemies.length) {
      const trap = this.armies.find(b => b.role === "emboscada" && b.state === "emboscado");
      if (trap) {
        a.state = "fingindo"; a.trap = trap; a.since = t; this.stats.feints++;
        trap.bait = a;
        rivalEmit(w, "RIVAL_RETIRADA_PLANEJADA", { x: cx, y: cy, army: a.name });
      }
    }
    if (a.state === "fingindo") {
      const [tx, ty] = a.trap && !a.trap.dead ? a.trap.spot : [this.base.hall.x + 2, this.base.hall.y + 2];
      const d = this.march(a, tx, ty);
      if (d < 4 || t - a.since > 90) this.dissolve(a);
      return;
    }
    if (a.state === "reunindo") {
      const [hx, hy] = [this.base.hall.x + 2, this.base.hall.y + 2];
      const obj = this.objectiveOf(a);
      const [ox, oy] = obj ? this.pointOf(obj) : [w.hall.x + 2, w.hall.y + 2];
      const d = Math.hypot(ox - hx, oy - hy) || 1;
      // Grande ataque: o exército se forma no ponto de reunião do Estado-Maior.
      const muster = this.commander.war?.phase === "atacar" ? this.commander.war.muster : null;
      a.rally = a.rally || muster || this.passable(hx + (ox - hx) / d * 9, hy + (oy - hy) / d * 9) || [hx, hy + 5];
      const ready = this.hold(a, a.rally[0], a.rally[1], (ox - hx) / d, (oy - hy) / d);
      if (ready >= ARMY.quorum || t - a.since > ARMY.gatherTimeout) { a.state = "marchando"; a.since = t; a.leg = null; }
      return;
    }
    if (enemies.length && a.state !== "combate" && !a.committed && this.commander.politics && this.badOdds(a, list, cx, cy)) return;
    if (enemies.length) { a.state = "combate"; a.committed = true; this.fight(a, enemies, cx, cy); return; }
    if (a.state === "combate" && t - (a.lastFight || 0) < ARMY.calm) return;
    const obj = this.objectiveOf(a);
    if (!obj) return;
    const [ox, oy] = this.pointOf(obj);
    if (Math.hypot(ox - cx, oy - cy) < 6) {
      // Assalto: o bloco inteiro bate no mesmo objetivo.
      if (a.state !== "assalto") {
        a.state = "assalto";
        if (a.kind === "flanco") rivalEmit(w, "RIVAL_DIVERSAO", { x: ox, y: oy, army: a.name, alvo: obj.kind || (obj.isWorker ? "aldeoes" : "centro") });
      }
      for (const s of a.squads) if ((s.defendUntil || 0) <= t && s.members.some(u => !u.dead && u.target !== obj)) w.attackWith(s, obj);
      return;
    }
    a.state = "marchando";
    this.march(a, ox, oy);
  }

  // Antes do choque, Caldrogo faz a conta (lei de Lanchester): tropas, aldeões e
  // atalaias do rei por perto contra o bloco dele. Se a conta não fecha, recua.
  badOdds(a, list, cx, cy) {
    const w = this.world, t = w.time;
    const foes = w.units.filter(u => u.team === "jogador" && !u.dead && distanceSq(u.x, u.y, cx, cy) < 15 * 15);
    for (const s of w.buildings) if (s.kind === "torre" && s.done && !s.dead && distanceSq(s.x + s.size / 2, s.y + s.size / 2, cx, cy) < 12 * 12) foes.push({ type: "arqueiro", hp: s.hp * .6 }, { type: "arqueiro", hp: 1 });
    const ratio = lanchesterRatio(list, foes);
    a.odds = +ratio.toFixed(2);
    if (ratio >= .6) { a.committed = ratio >= 1; return false; }
    const trap = this.armies.find(b => b.role === "emboscada" && b.state === "emboscado");
    if (trap) { a.state = "fingindo"; a.trap = trap; a.since = t; trap.bait = a; this.stats.feints++; rivalEmit(w, "RIVAL_RETIRADA_PLANEJADA", { x: cx, y: cy, army: a.name }); return true; }
    this.stats.retreats = (this.stats.retreats || 0) + 1;
    rivalEmit(w, "RIVAL_RECUO_CALCULADO", { x: cx, y: cy, army: a.name, razao: +ratio.toFixed(2), tropas: foes.length });
    this.dissolve(a);
    const ai = this.commander;
    ai.attacking = false; ai.raidSquads.clear(); ai.nextRaidAt = t + 90; ai.raidEngagedAt = null;
    return true;
  }

  // Guarnição: fica no território em bloco; expulsa quem entra, sem perseguir longe.
  garrison(a) {
    const w = this.world, [sx, sy] = a.station, [cx, cy] = this.center(a);
    // V35: a reserva de contenção da Fortaleza guarda um raio maior.
    const intruders = this.enemiesNear(sx, sy, a.guardRadius || 10);
    if (intruders.length && Math.hypot(cx - sx, cy - sy) < (a.chase || ARMY.garrisonChase)) { a.state = "combate"; this.fight(a, intruders, cx, cy); return; }
    if (a.state === "combate" && w.time - (a.lastFight || 0) < ARMY.calm) return;
    const d = Math.hypot(sx - cx, sy - cy);
    const [hx, hy] = [w.hall.x + 2, w.hall.y + 2], f = Math.hypot(hx - sx, hy - sy) || 1;
    if (d > 6) { a.state = "marchando"; this.march(a, sx, sy); return; }
    a.state = "guardando";
    this.hold(a, sx, sy, (hx - sx) / f, (hy - sy) / f);
  }

  // Emboscada: escondida na mata; ataca tudo quando o jogador chega perto.
  ambush(a) {
    const w = this.world, t = w.time, [sx, sy] = a.spot, [cx, cy] = this.center(a);
    if (a.state === "atacando") {
      const enemies = this.enemiesNear(cx, cy, ARMY.engage);
      if (a.strike && w.isAlive(a.strike) && !enemies.length) {
        for (const s of a.squads) if (s.members.some(u => !u.dead && u.target !== a.strike)) w.attackWith(s, a.strike);
        return;
      }
      if (enemies.length) { this.fight(a, enemies, cx, cy); return; }
      if (t - (a.lastFight || 0) > 12) this.dissolve(a);
      return;
    }
    if (t - a.since > (a.timeout || ARMY.ambushTimeout)) { this.dissolve(a); return; }
    const d = Math.hypot(sx - cx, sy - cy);
    if (a.state !== "emboscado") {
      if (d > 3.5) { a.state = "marchando"; this.march(a, sx, sy); return; }
      a.state = "emboscado"; a.hiddenAt = t;
      rivalEmit(w, "RIVAL_EMBOSCADA_PRONTA", { x: sx, y: sy, army: a.name, motivo: a.reason || "" });
    }
    const [hx, hy] = [w.hall.x + 2, w.hall.y + 2], f = Math.hypot(hx - sx, hy - sy) || 1;
    this.hold(a, sx, sy, (hx - sx) / f, (hy - sy) / f);
    const prey = this.enemiesNear(sx, sy, ARMY.ambushTrigger).filter(e => !e.isWorker || a.hitWorkers !== false);
    if (prey.length || a.springNow) this.spring(a, prey);
  }

  spring(a, prey) {
    const w = this.world;
    a.state = "atacando"; a.sprungAt = w.time; this.stats.ambushHits++;
    const [cx, cy] = this.center(a);
    if (prey.length) this.fight(a, prey, cx, cy);
    else if (a.strike) for (const s of a.squads) w.attackWith(s, a.strike);
    rivalEmit(w, a.betrayal ? "RIVAL_TRAICAO" : a.bait ? "RIVAL_RETIRADA_FINGIDA" : "RIVAL_EMBOSCADA", { x: a.spot[0], y: a.spot[1], army: a.name, vitimas: prey.length });
  }
}

(() => {
  const start = Village.prototype.startRival;
  Village.prototype.startRival = function (...args) {
    const rival = start.apply(this, args);
    const ai = this.ai;
    ai.armies = new RivalArmies(this, rival, ai);
    const update = ai.update.bind(ai);
    ai.update = dt => { update(dt); ai.armies.update(dt); };
    return rival;
  };
})();

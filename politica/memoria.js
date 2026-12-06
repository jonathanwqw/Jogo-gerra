"use strict";
// =========================================================
// V43 — MEMÓRIA E RECONHECIMENTO DE VOSS (entrega 4 do plano)
// 1. ESCOLHA PELO QUE VIU — cada plano precisa de EVIDÊNCIA no registro de
//    observações (influência): coletores de ouro, obras/Centro em melhoria,
//    tropas, casas/fazendas, aldeões sem escolta. A evidência pesa 1 até
//    60 s e some aos 10 min. Sem evidência, o plano não abre às cegas.
// 2. RECONHECIMENTO — sem informação recente, Caldrogo manda um batedor (de
//    preferência montado) olhar a terra do rei; a observação nova alimenta
//    a próxima escolha. Nunca consulta a posição oculta do jogador.
// 3. MARCHA GUIADA POR PISTA — sem alvo à vista, o exército vai até o último
//    lugar onde viu o que o plano procura; chegando lá e nada, ataca o que
//    estiver à vista (alvo alternativo) ou encerra cedo ("sem alvo") em vez
//    de vagar até o tempo acabar.
// 4. MEMÓRIA DE DESFECHOS — o que aconteceu muda a próxima decisão pelo
//    motivo certo:
//      sem alvo            → o plano só volta com evidência fresca
//      expulsa (derrota)   → mesmo plano pesa menos e volta com +4 soldados
//      sem rota / guarda   → evita aquela região por 15 min
//      financiamento lento → prefere fontes mais perto (15 min)
//      mina abandonada     → Garra no Ouro exige coleta de ouro vista há ≤ 2 min
//      cumprida            → o plano ganha peso por 10 min
// =========================================================
const MEMORIA = { fresh: 60, fade: 600, reconEvery: 90, reconTime: 120, reconOffset: 8, minEvidence: .12, weakCenter: .15, keep: 900 };

(() => {
  const D = Dossier.prototype;
  const ageW = age => age <= MEMORIA.fresh ? 1 : Math.max(0, 1 - (age - MEMORIA.fresh) / (MEMORIA.fade - MEMORIA.fresh));
  const AVANCO = ["quartel", "cavalarica", "fundicao", "madeireira", "pedreira", "torre"];
  // O que conta como evidência para cada objetivo (mesmas regras de targetFor, sem exigir "agora").
  const MATCH = {
    ouro: s => s.kind === "aldeao" && s.resource === "ouro",
    avancos: s => s.upgrading || (s.kind === "obra" && !s.done && AVANCO.includes(s.building)),
    tropas: s => s.kind === "tropa",
    crescimento: s => (s.kind === "obra" && ["casa", "fazenda", "moinho"].includes(s.building)) || s.kind === "aldeao",
    captura: s => s.kind === "aldeao" && !s.escorted
  };
  const NORM = { ouro: 2, avancos: 1, tropas: 5, crescimento: 6, captura: 3 };

  D.evidence = function (objetivo, maxAge = MEMORIA.fade) {
    const t = this.world.time, out = [];
    for (const [entity, s] of this.engine.influence.seen) {
      if (entity.dead || entity.team === "rival") continue;
      const age = t - s.time;
      if (age > maxAge || !MATCH[objetivo]?.(s)) continue;
      out.push({ entity, s, age, w: ageW(age) });
    }
    return out.sort((a, b) => a.age - b.age);
  };
  D.evidenceScore = function (objetivo) {
    let v = clamp(this.evidence(objetivo).reduce((n, e) => n + e.w, 0) / NORM[objetivo], 0, 1);
    // O Centro do rei avistado é evidência fraca para "avanços" (alvo de último caso).
    if (objetivo === "avancos" && v < MEMORIA.weakCenter) { const h = this.engine.influence.seen.get(this.world.hall); if (h && this.world.time - h.time <= MEMORIA.fade) v = Math.max(v, MEMORIA.weakCenter); }
    return v;
  };

  // ---------- Memória ----------
  D.remember = function (c, desfecho, extra = {}) {
    const m = this.memory || (this.memory = []);
    m.push({ plano: c.key, nome: c.nome, desfecho, at: Math.round(this.world.time), regiao: c.fontes?.[0] ? [Math.round(c.fontes[0].region.x), Math.round(c.fontes[0].region.y)] : null, ...extra });
    if (m.length > 30) m.shift();
    const t = this.world.time;
    if (desfecho === "sem rota") (this.badRegions || (this.badRegions = [])).push({ x: c.fontes[0].region.x, y: c.fontes[0].region.y, until: t + MEMORIA.keep });
    if (desfecho === "financiamento lento") this.preferNear = t + MEMORIA.keep;
    if (desfecho === "expulsa") (this.metaBonus || (this.metaBonus = {}))[c.key] = Math.min(12, (this.metaBonus?.[c.key] || 0) + 4);
  };
  D.memoryFactor = function (key) {
    const t = this.world.time, p = DOSSIE_GUERRA[key];
    let f = 1;
    for (const m of this.memory || []) {
      if (m.plano !== key || t - m.at > MEMORIA.keep) continue;
      if (m.desfecho === "sem alvo") f *= this.evidence(p.objetivo, MEMORIA.fresh * 2).length ? 1 : .2;
      else if (m.desfecho === "expulsa") f *= .5;
      else if (m.desfecho === "mina abandonada") f *= this.evidence("ouro", 120).length ? 1 : .15;
      else if (m.desfecho === "cumprida" && t - m.at < 600) f *= 1.2;
    }
    return clamp(f, .05, 1.2);
  };
  D.closeness = function (p) {
    const [hx, hy] = this.home(), ds = p.fontes.map(t => { const r = this.regionFor(t, 300); return r ? Math.hypot(r.x - hx, r.y - hy) : 120; });
    return clamp(1 - (ds.reduce((a, b) => a + b, 0) / ds.length) / 90, 0, 1);
  };

  // Regiões com problema de rota ficam de fora por um tempo.
  const regionFor = D.regionFor;
  D.regionFor = function (type, quota, avoid = []) {
    const t = this.world.time;
    this.badRegions = (this.badRegions || []).filter(r => r.until > t);
    return regionFor.call(this, type, quota, avoid.concat(this.badRegions));
  };

  // ---------- 1. Escolha pelo que viu ----------
  D.choosePlan = function () {
    const used = new Set(this.campaigns.map(c => c.key));
    const lastKey = this.done.length ? this.done[this.done.length - 1].key : null;
    const near = (this.preferNear || 0) > this.world.time;
    const options = [], seen = {};
    for (const [key, p] of Object.entries(DOSSIE_GUERRA)) {
      if (used.has(key) || !this.canSource(p)) continue;
      const ev = this.evidenceScore(p.objetivo);
      seen[p.nome] = +ev.toFixed(2);
      if (ev < MEMORIA.minEvidence) continue;
      const close = this.closeness(p);
      options.push({ id: key, considerations: [ev, this.memoryFactor(key) / 1.2, key === lastKey ? .5 : 1, near ? .4 + .6 * close : .85 + .15 * close] });
    }
    this.planEvidence = seen;
    if (!options.length) { this.reconWhy = Object.keys(seen).length ? "sem evidência para nenhum plano" : "sem fonte para pagar planos"; this.wantRecon = Object.keys(seen).length > 0; return null; }
    this.wantRecon = false; this.reconWhy = null;
    return utilityPick(options);
  };
  // Bônus de meta depois de uma expulsão (a próxima vem maior).
  const open = D.open;
  D.open = function (key) {
    const p = DOSSIE_GUERRA[key], bonus = this.metaBonus?.[key] || 0;
    if (p && bonus) p.meta += bonus;
    let c;
    try { c = open.call(this, key); } finally { if (p && bonus) p.meta -= bonus; }
    if (c) { c.meta0 = c.meta; c.evidenceAtOpen = this.evidenceScore(c.objetivo); }
    return c;
  };

  // ---------- 2. Reconhecimento ----------
  D.reconPoint = function () {
    const w = this.world, [hx, hy] = [w.hall.x + 2, w.hall.y + 2], [vx, vy] = this.home();
    // O último rastro de qualquer coisa do rei; senão, a frente do Centro dele (o mapa é conhecido).
    const last = [...this.engine.influence.seen.values()].filter(s => s.kind !== "centro").sort((a, b) => b.time - a.time)[0];
    const d = Math.hypot(vx - hx, vy - hy) || 1;
    const [x, y] = last && this.world.time - last.time < MEMORIA.fade ? [last.x, last.y] : [hx + (vx - hx) / d * MEMORIA.reconOffset, hy + (vy - hy) / d * MEMORIA.reconOffset];
    return this.A.passable(x, y) || [x, y];
  };
  D.tendRecon = function () {
    const w = this.world, t = w.time, R = this.recon;
    if (R) {
      const live = R.squad.members.filter(u => !u.dead);
      const [cx, cy] = live.length ? w.squadCenter({ members: live }) : [0, 0];
      const arrived = live.length && Math.hypot(cx - R.at[0], cy - R.at[1]) < 5;
      if (arrived && R.arrivedAt === undefined) R.arrivedAt = t;
      if (!live.length || t > R.until || (R.arrivedAt !== undefined && t - R.arrivedAt > 8)) {
        R.squad.campaignGuard = R.from === "reserva" ? "reserva" : null; R.squad.recon = false;
        const seenNow = [...this.engine.influence.seen.values()].filter(s => s.time >= R.start).length;
        this.reconLog = (this.reconLog || []).concat({ at: Math.round(t), viu: seenNow, perdido: !live.length }).slice(-10);
        this.recon = null; this.reconAt = t;
      } else if (!R.ordered || t - R.ordered > 15) { w.moveSquad(R.squad, ...R.at); R.ordered = t; }
      return;
    }
    const early = t >= DOSSIE.firstWar - 90 && !this.campaigns.length && Object.values(DOSSIE_GUERRA).every(p => this.evidenceScore(p.objetivo) < MEMORIA.minEvidence + .05);
    if ((!this.wantRecon && !early) || t - (this.reconAt ?? -999) < MEMORIA.reconEvery) return;
    const pool = (this.A?.freeSquads() || []).filter(s => !s.prospecting && !s.expansionReserve && !s.massing && !s.containment && !s.campaign && !s.campaignGuard);
    const mounted = s => UNIT_TYPES[s.members.find(u => !u.dead)?.type]?.mounted;
    const pickBest = list => list.filter(s => this.live(s).length).sort((a, b) => (mounted(b) - mounted(a)) || (this.live(a).length - this.live(b).length))[0];
    let squad = pickBest(pool), from = "livre";
    // V44: sem esquadrão livre, empresta da reserva da guarda de campanha e, por último, da guarda da Fortaleza
    // (que o recupera sozinha quando ele volta livre).
    if (!squad) { squad = pickBest(this.reserveSquads ? this.reserveSquads() : []); if (squad) from = "reserva"; }
    if (!squad) {
      const C = this.S?.containment?.army;
      squad = C && !C.dead && C.squads.size > 1 ? pickBest([...C.squads]) : null;
      if (squad) { C.squads.delete(squad); squad.containment = false; from = "guarda da Fortaleza"; }
    }
    this.reconAt = t;
    if (!squad) { this.reconMiss = (this.reconMiss || 0) + 1; this.reconWhy = (this.reconWhy || "sem evidência") + " · sem batedor livre"; return; }
    squad.campaignGuard = "recon"; squad.recon = true;
    this.recon = { squad, at: this.reconPoint(), start: t, until: t + MEMORIA.reconTime, from };
    this.stats.recons = (this.stats.recons || 0) + 1;
  };
  const tendWar = D.tendWar;
  D.tendWar = function () { const r = tendWar.call(this); this.tendRecon(); return r; };

  // ---------- 3. Marcha guiada por pista ----------
  D.trail = function (c) {
    const e = this.evidence(c.objetivo)[0]?.s;
    if (e) return [e.x, e.y, "rastro de " + c.objetivo + " visto há " + Math.round(this.world.time - e.time) + " s"];
    const w = this.world;
    return [w.hall.x + 2, w.hall.y + 2, "Centro do rei (sem rastro)"];
  };
  D.anyVisibleTarget = function (cx, cy, r = 18) {
    const t = this.world.time, eyes = this.engine.influence.eyes();
    const visible = (x, y) => eyes.some(e => distanceSq(e.x, e.y, x, y) < (e.range || INFLUENCE.sightRange) ** 2);
    let best = null, bd = r * r;
    for (const [entity, s] of this.engine.influence.seen) {
      if (entity.dead || entity.team === "rival" || t - s.time > 30 || s.kind === "centro") continue;
      const [x, y] = this.A.pointOf(entity), d = distanceSq(x, y, cx, cy);
      if (d < bd && visible(x, y)) { bd = d; best = entity; }
    }
    if (!best) { const w = this.world, h = this.engine.influence.seen.get(w.hall); if (h && t - h.time <= 30 && w.isAlive(w.hall) && distanceSq(w.hall.x + 2, w.hall.y + 2, cx, cy) < (r + 4) ** 2) best = w.hall; }
    return best;
  };
  const tendArmy = D.tendArmy;
  D.tendArmy = function (c) {
    const w = this.world, t = w.time, A = this.A, a = c.army;
    if (!a || a.dead || !a.squads.size || a.state === "reunindo" || t - c.since > DOSSIE.campaignTime + c.meta * 6) return tendArmy.call(this, c);
    const [cx, cy] = A.center(a);
    if (this.targetFor(c, cx, cy)) { c.search = null; c.fallback = null; return tendArmy.call(this, c); }
    // Ouro: ocupar a mina do rei continua sendo do plano original.
    if (c.objetivo === "ouro" && c.reconGold && w.nodes.get(indexOfTile(c.reconGold.x, c.reconGold.y)) === c.reconGold) {
      const r = tendArmy.call(this, c);
      if (c.results.ouroNegado > 60 && !c.results.mortos && !c.mineNoted) { c.mineNoted = true; this.remember(c, "mina abandonada"); }
      return r;
    }
    if (c.fallback && w.isAlive(c.fallback) && c.fallback.team !== "rival") { a.objective = c.fallback; A.expedition(a); return; }
    const S = c.search || (c.search = { since: t, pista: this.trail(c) });
    const [px, py] = S.pista;
    if (Math.hypot(cx - px, cy - py) > 8 && t - S.since < 150) { a.objective = null; A.march(a, px, py); return; }
    S.near ??= t;
    if (t - S.near < 20) { A.march(a, px, py); return; }
    const alt = this.anyVisibleTarget(cx, cy);
    if (alt) {
      if (!c.altNoted) { c.altNoted = true; this.remember(c, "sem alvo do plano", { alternativo: alt.kind || (alt.isWorker ? "aldeao" : "tropa") }); }
      c.fallback = alt; a.objective = alt; A.expedition(a); return;
    }
    this.close(c, "sem alvo");
  };

  // ---------- 4. Desfechos ----------
  const close = D.close;
  D.close = function (c, how) {
    const hadArmy = c.army && !c.army.dead && c.army.squads?.size;
    const r = close.call(this, c, how);
    const res = c.results || {};
    if (how === "sem guarnição" || how === "guarda não chegou") this.remember(c, "sem rota");
    else if (how === "sem tropas" || (c.launched && c.meta0 && c.meta < c.meta0)) this.remember(c, "financiamento lento");
    else if (how === "derrotada") this.remember(c, res.mortos || res.derrubados || res.capturados ? "derrotada com ganho" : "expulsa");
    else if (how === "sem alvo" || how === "sem contato") this.remember(c, "sem alvo");
    else if (how === "cumprida") this.remember(c, "cumprida", { feito: res });
    void hadArmy;
    return r;
  };

  const summary = D.summary;
  D.summary = function () {
    const s = summary.call(this);
    s.memoria = { desfechos: (this.memory || []).slice(-8), evidencia: this.planEvidence || {}, reconhecimento: this.recon ? { indo: this.recon.at.map(Math.round) } : null, reconhecimentos: this.reconLog || [], regioesEvitadas: (this.badRegions || []).length, preferePerto: (this.preferNear || 0) > this.world.time };
    return s;
  };
})();

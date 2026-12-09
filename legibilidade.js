"use strict";
// =========================================================
// V39 — LEGIBILIDADE: o jogador enxerga o plano de Caldrogo a tempo de agir.
//   1. MARCAS NO MAPA — a região dominada por uma campanha ganha um contorno
//      tracejado e uma etiqueta (plano, recurso, quanto do caixa já juntou).
//      O posto de entrega da campanha e o exército em marcha também.
//      Só aparece depois que a operação foi anunciada por carta.
//   2. ALERTA DE CAPTURA — aldeão cercado ganha anel vermelho e corrente;
//      sobe um aviso com botão "Ver" e o jogo volta para 1× (se estava
//      acelerado), para dar tempo de reagir.
//   3. SINAL CEDO — entre 5 e 8 minutos, Lourenço avisa onde os agrimensores
//      de Caldrogo estão medindo terra (a região que ele de fato quer).
//   4. RELATÓRIO — ao fim de cada campanha, Lourenço conta o efeito:
//      quantos soldados saíram contra a meta, quanto do caixa ele juntou,
//      postos derrubados, mortos, capturados.
//   (Cartas com lugar ganham o botão "Ver no mapa" — cartas-ui.js.)
// =========================================================
const LEGIBILIDADE = { earlyFrom: 300, earlyTo: 480, earlyMark: 180, alertGap: 8, autoSlow: true };

(() => {
  const D = () => village?.ai?.politics?.dossier;
  const P = () => village?.ai?.politics;
  const L = () => village?.letters;
  const OBJ = { ouro: "o seu ouro", avancos: "os seus avanços", tropas: "as suas tropas", crescimento: "o seu crescimento", captura: "os seus aldeões" };

  // ---------- Cartas de Lourenço (sinal cedo e relatório) ----------
  // As cartas foram removidas: o roteiro vira uma lista local sem efeito.
  const R = typeof CARTAS_ROTEIRO !== "undefined" ? CARTAS_ROTEIRO : { classesMao: {}, mao: [] };
  Object.assign(R.classesMao, { M35: "De olho em Caldrogo" });
  R.mao.push(
    { id: "M35_01", c: "M35", g: "AVISO_AGRIMENSORES", t: "Majestade, homens de Caldrogo foram vistos medindo a {lugar} {direcao}. Não é passeio: ele quer fundar ali.", r: "", p: 100, v: 160, it: 0, sob: false }
  );
  // Relatório: cada campanha gera uma fala própria (o texto vem dos números reais dela).
  let reportId = 0;
  function report(text, data) {
    const C = L();
    if (!C) return;
    const id = "M35_R" + (++reportId);
    R.mao.push({ id, c: "M35", g: "RELATORIO_CAMPANHA_" + reportId, t: text, r: "", p: 100, v: 200, it: 0, sob: false });
    C.event("RELATORIO_CAMPANHA_" + reportId, data);
  }
  function campaignReport(c) {
    const formed = c.launchUnits || 0, meta = c.meta || 0;
    const got = c.collected ?? 0;
    const quota = c.fontes.reduce((s, f) => s + (f.quota || 0), 0);
    const r = c.results || {};
    const parts = [];
    if (c.how === "sem guarnição") parts.push("Caldrogo desistiu da campanha " + c.nome + ": não conseguiu nem guardar a região.");
    else if (!c.launched) parts.push("A campanha " + c.nome + " morreu antes de marchar: juntou " + got + " de " + quota + " no caixa e não formou tropa.");
    else if (formed < meta * .6) parts.push("A campanha " + c.nome + " saiu manca: " + formed + " soldados de " + meta + ". O caixa dele ficou em " + got + " de " + quota + ".");
    else parts.push("A campanha " + c.nome + " saiu completa: " + formed + " soldados.");
    if (c.campsLost) parts.push("Derrubamos " + (c.campsLost === 1 ? "o posto" : c.campsLost + " postos") + " dele na região.");
    const hurt = [];
    if (r.mortos) hurt.push(r.mortos + (r.mortos === 1 ? " morto" : " mortos"));
    if (r.derrubados) hurt.push(r.derrubados + (r.derrubados === 1 ? " obra derrubada" : " obras derrubadas"));
    if (r.capturados) hurt.push(r.capturados + (r.capturados === 1 ? " aldeão levado" : " aldeões levados"));
    if (r.ouroNegado >= 20) hurt.push(Math.round(r.ouroNegado) + " s com a mina ocupada");
    if (c.launched) parts.push(hurt.length ? "Contra " + (OBJ[c.objetivo] || "nós") + ": " + hurt.join(", ") + "." : "Não tirou nada de nós.");
    report(parts.join(" "), { x: c.fontes[0]?.region.x, y: c.fontes[0]?.region.y, plano: c.nome });
  }

  // ---------- Ligações com o dossiê ----------
  const launch = Dossier.prototype.launch;
  Dossier.prototype.launch = function (c) {
    c.launchUnits = [...c.squads].reduce((n, s) => n + s.members.filter(u => !u.dead).length, 0);
    const r = launch.call(this, c);
    if (c.state === "marchar") c.launched = true;
    return r;
  };
  const close = Dossier.prototype.close;
  Dossier.prototype.close = function (c, how) {
    c.collected = c.fontes.reduce((s, f) => s + Math.round((c.fund?.[f.type] || 0) + (c.paid?.[f.type] || 0)), 0);
    const r = close.call(this, c, how);
    if (this.world === village) campaignReport(c);
    return r;
  };
  // A carta "domina" marca a região como conhecida pelo rei.
  const tendCampaign = Dossier.prototype.tendCampaign;
  Dossier.prototype.tendCampaign = function (c) {
    const before = c.state;
    const r = tendCampaign.call(this, c);
    if (before === "dominar" && c.state !== "dominar") c.revealed = this.world.time;
    for (const f of c.fontes || []) if (f.camp && !f.camp.dead && f.camp.isBuilding) f.lastCamp = f.camp;
    return r;
  };
  // Posto da campanha derrubado entra no relatório.
  const kill = Village.prototype.kill;
  Village.prototype.kill = function (target, angle) {
    const r = kill.call(this, target, angle);
    if (target?.isBuilding) for (const c of (this.ai?.politics?.dossier || this.world?.ai?.politics?.dossier)?.campaigns || []) for (const f of c.fontes) if (f.lastCamp === target || f.camp === target) c.campsLost = (c.campsLost || 0) + 1;
    return r;
  };

  // ---------- Sinal cedo: agrimensores de Caldrogo ----------
  const early = { done: false, mark: null };
  function tendEarly() {
    const w = village, t = w?.time || 0;
    if (early.done || t < LEGIBILIDADE.earlyFrom || !P()) return;
    const S = P().state, planner = P().planner;
    const q = S?.expansion?.queue?.[0] || planner?.proposals?.[0];
    if (!q && t < LEGIBILIDADE.earlyTo) return;
    early.done = true;
    if (!q) return;
    early.mark = { x: q.x, y: q.y, until: t + LEGIBILIDADE.earlyMark, label: "Agrimensores de Caldrogo" };
    L()?.event("AVISO_AGRIMENSORES", { x: q.x, y: q.y, lugar: RESOURCE_PLACE[q.type] || "região" });
  }

  // ---------- Alerta de captura ----------
  const alerted = new Map();
  let banner = null;
  function ensureBanner() {
    if (banner) return banner;
    const st = document.createElement("style");
    st.textContent = "#voss-alert{position:fixed;left:50%;top:86px;transform:translateX(-50%);z-index:60;display:flex;gap:12px;align-items:center;background:#2a120ef2;color:#ffe3cf;border:1px solid #d66a4c;border-radius:6px;padding:10px 14px;font:700 15px 'Alegreya Sans',system-ui;box-shadow:0 6px 20px #0008;max-width:calc(100vw - 32px)}#voss-alert[hidden]{display:none}#voss-alert button{font:inherit;background:#d66a4c;color:#1b0a06;border:0;border-radius:4px;padding:6px 12px;cursor:pointer}#voss-alert .x{background:transparent;color:#ffe3cf;padding:4px 6px}";
    (document.head || document.body).append(st);
    banner = document.createElement("div");
    banner.id = "voss-alert"; banner.hidden = true; banner.setAttribute("role", "alert");
    banner.innerHTML = '<span class="t"></span><button type="button" class="ver">Ver</button><button type="button" class="x" aria-label="Fechar">✕</button>';
    banner.querySelector(".x").onclick = () => { banner.hidden = true; };
    banner.querySelector(".ver").onclick = () => { if (banner.at) { view.centerOn(...banner.at); view.showDestination(...banner.at); } banner.hidden = true; };
    document.body.append(banner);
    return banner;
  }
  function alert(text, at) {
    const b = ensureBanner();
    b.querySelector(".t").textContent = text; b.at = at; b.hidden = false;
    clearTimeout(b.timer); b.timer = setTimeout(() => { b.hidden = true; }, 9000);
  }
  function tendCaptures() {
    const d = D(), t = village.time;
    const now = d?.activeCaptures || new Set();
    for (const a of now) {
      if (!a) continue;
      if (alerted.has(a) && t - alerted.get(a) < LEGIBILIDADE.alertGap) continue;
      const fresh = ![...alerted.values()].some(at => t - at < LEGIBILIDADE.alertGap);
      alerted.set(a, t);
      if (!fresh) continue;
      alert((typeof Lockstep !== "undefined" && Lockstep.ativo ? "O inimigo" : "Caldrogo") + " está cercando um aldeão seu!", [a.x, a.y]);
      village.sound?.("alarm", a.x, a.y);
      if (LEGIBILIDADE.autoSlow && typeof speed !== "undefined" && speed > 1 && typeof changeSpeed === "function") changeSpeed(1);
    }
    for (const a of [...alerted.keys()]) if (a.dead || (a.team || "jogador") !== (globalThis.EQUIPE_LOCAL || "jogador") || t - alerted.get(a) > 60) alerted.delete(a);
  }

  // ---------- Desenho ----------
  const CAMP_COLOR = "#e0805e", CAMP_FILL = "#e0805e14";
  function ring(ctx, x, y, r, stroke, fill, dash) {
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, [px, py] = project(x + Math.cos(a) * r, y + Math.sin(a) * r); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    ctx.setLineDash(dash || []); ctx.strokeStyle = stroke; ctx.stroke(); ctx.setLineDash([]);
  }
  function screenOf(v, x, y, z = 0) { const [px, py] = project(x, y, z); return [v.rect.x + (px - v.camera.x) * v.scale, v.rect.y + (py - v.camera.y) * v.scale]; }
  function label(ctx, v, x, y, text, color) {
    const [sx, sy] = screenOf(v, x, y);
    if (sx < -200 || sy < -60 || sx > v.width + 200 || sy > v.height + 60) return;
    ctx.font = "700 12px 'Alegreya Sans',system-ui";
    const w = ctx.measureText(text).width + 14;
    ctx.fillStyle = "#1d1410e0"; ctx.fillRect(sx - w / 2, sy - 30, w, 20);
    ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.strokeRect(sx - w / 2 + .5, sy - 29.5, w - 1, 19);
    ctx.fillStyle = "#ffe9da"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, sx, sy - 20);
  }
  function drawOverlay(v) {
    const ctx = v.ctx, d = D(), t = village.time;
    const world = [], labels = [];
    for (const c of d?.campaigns || []) {
      if (c.revealed === undefined && c.state === "dominar") continue;
      for (const f of c.fontes) {
        const got = Math.round((c.fund?.[f.type] || 0) + (c.paid?.[f.type] || 0));
        world.push([f.region.x, f.region.y, 6.5]);
        labels.push([f.region.x, f.region.y, "Caldrogo · " + c.nome + " · " + RESOURCE[f.type].name.toLowerCase() + " " + Math.min(got, f.quota) + "/" + f.quota]);
        const camp = f.camp?.isBuilding && !f.camp.dead ? f.camp : null;
        if (camp) labels.push([camp.x + camp.size / 2, camp.y + camp.size / 2, "Posto da campanha"]);
      }
      if (c.army && !c.army.dead && c.state === "marchar") { const [ax, ay] = d.A.center(c.army); labels.push([ax, ay, "⚔ " + c.nome + " (" + d.A.members(c.army).length + ")"]); }
    }
    if (early.mark && t < early.mark.until) { world.push([early.mark.x, early.mark.y, 7, true]); labels.push([early.mark.x, early.mark.y, early.mark.label]); }
    const threatened = [...(d?.activeCaptures || [])].filter(a => !a.dead);
    if (!world.length && !labels.length && !threatened.length) return;
    ctx.save();
    ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    ctx.translate(v.rect.x - v.camera.x * v.scale, v.rect.y - v.camera.y * v.scale);
    ctx.scale(v.scale, v.scale);
    ctx.lineWidth = 2 / Math.max(.4, v.scale);
    for (const [x, y, r, survey] of world) ring(ctx, x, y, r, survey ? "#e8d9a6" : CAMP_COLOR, survey ? "#e8d9a610" : CAMP_FILL, [10, 7]);
    const pulse = .5 + .5 * Math.sin(performance.now() / 160);
    for (const a of threatened) { ctx.lineWidth = 2.5 / Math.max(.4, v.scale); ring(ctx, a.x, a.y, 1.1 + pulse * .4, "#ff5a3c", "#ff5a3c22"); }
    ctx.restore();
    ctx.save();
    ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    // V143: sem etiquetas de texto sobre o território do rival; os anéis bastam.
    void labels;
    for (const a of threatened) {
      const [sx, sy] = screenOf(v, a.x, a.y, 34);
      ctx.font = "700 18px system-ui"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillStyle = "#1d1410d0"; ctx.beginPath(); ctx.arc(sx, sy, 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ff8a6c"; ctx.fillText("⛓", sx, sy + 1);
    }
    ctx.restore();
  }

  Ganchos.camada(VillageMap.prototype, "draw", "legibilidade:avisos", draw => function (selection) {
    const r = draw.call(this, selection);
    if (this.village === village) {
      try { tendEarly(); tendCaptures(); drawOverlay(this); } catch (e) { if (!this.legibilityError) { this.legibilityError = true; console.error(e); } }
    }
    return r;
  });
  globalThis.LEGIBILIDADE_API = { campaignReport, early, tendEarly, tendCaptures, alerted };
})();

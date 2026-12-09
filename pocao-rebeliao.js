"use strict";
// =========================================================
// Aldeia CC — V153: POÇÃO DA REBELIÃO
// Mesma regra das especiais: só cai onde uma tropa sua enxerga.
//
// O frasco quebra, um círculo de névoa azul se abre no chão e sobem dele 10 ESPADACHINS
// FANTASMAS (transparentes, azulados, flutuando de leve). Eles são uma tropa sua como as
// outras: selecione e dê ordens (andar, atacar, formação...). Também atacam sozinhos o
// inimigo que chegar perto.
//   • vida: METADE da do espadachim de verdade (no mesmo nível do Centro)
//   • dano: o MESMO do espadachim de verdade
//   • duram 2 minutos; nos últimos 10 s piscam, e no fim se desfazem em fumaça azul
//   • quem morre em luta também vira fumaça (sem corpo no chão)
//   • não ocupam lugar na população e não contam como "baixas" para a Mão do Rei
// =========================================================
const REBELIAO = { quantos: 10, vida: .5, duracao: 120, aviso: 10, subir: .9, tipo: "espadachim" };

const Rebeliao = (() => {
  function podeJogar(v, x, y) {
    if (!(v.potionStock().rebeliao > 0)) return "Você não tem a poção " + POCOES.tipos.rebeliao.nome + ".";
    if (!inside(Math.floor(x), Math.floor(y))) return "Não dá para jogar aí.";
    if (!Redemoinho.tropasQueVeem(v).length) return "A poção " + POCOES.tipos.rebeliao.nome + " precisa de um soldado seu por perto (canhão e catapulta não servem).";
    if (!Redemoinho.quemVe(v, x, y)) return "Fora da visão das suas tropas. Aproxime um soldado e jogue onde ele enxerga.";
    return null;
  }
  // lugares livres em volta do ponto: 3 no meio, 7 na roda de fora
  function lugares(v, x, y, n) {
    const out = [], livre = (px, py) => inside(Math.floor(px), Math.floor(py)) && !v.blocked(Math.floor(px), Math.floor(py));
    const aneis = [[0, 1], [.75, 3], [1.5, 7], [2.3, 10], [3.1, 14]];
    for (const [r, k] of aneis) for (let i = 0; i < k && out.length < n; i++) {
      const a = i / k * Math.PI * 2 + r, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (livre(px, py)) out.push([px, py]);
    }
    while (out.length < n) out.push([x, y]);
    return out;
  }
  function jogar(v, x, y) {
    if (podeJogar(v, x, y)) return false;
    v.potionStock().rebeliao--;
    const id = (v.pocaoSeq = (v.pocaoSeq || 0) + 1), t = v.time;
    const squad = { id: v.squads.length ? v.squads[v.squads.length - 1].id + 1 : 1, key: "espadachins", name: "Einherjar", members: [], fantasma: true };
    const z = { id, x, y, t0: t, squad, fantasmas: [], sumidos: [] };
    lugares(v, x, y, REBELIAO.quantos).forEach(([px, py], i) => {
      const u = v.makeUnit(REBELIAO.tipo, v.team || "jogador", px, py);
      u.fantasma = true; u.hpScale = REBELIAO.vida;              // metade da vida; o dano é o do espadachim
      u.maxHp = u.maxHp * REBELIAO.vida; u.hp = u.maxHp;
      u.fantasmaDesde = t + i * .06; u.fantasmaAte = t + REBELIAO.duracao; u.fantasmaZ = id;
      u.squad = squad; squad.members.push(u); z.fantasmas.push(u);
    });
    v.squads.push(squad);
    (v.rebelioes || (v.rebelioes = [])).push(z);
    v.sound?.("catapultBreak", x, y); v.sound?.("ready");
    v.onMessage?.("O Chamado de Valhalla ecoa: 10 Einherjar fantasmas lutam por 2 minutos!");
    return true;
  }
  // some sem deixar corpo, sangue, grito nem "tropa derrotada"
  function desfazer(v, z, u) {
    const nFx = v.fx.length, nC = v.corpses?.length ?? 0, nS = v.sfx?.length ?? 0;
    if (u.squad) { u.squad.members = u.squad.members.filter(m => m !== u); u.squad = null; }
    if (v.isAlive(u)) v.kill(u, 0);
    v.fx.splice(nFx); if (v.corpses) v.corpses.splice(nC); if (v.sfx) v.sfx.splice(nS);
    z.sumidos.push({ x: u.x, y: u.y, t: v.time, face: u.face || 1 });
  }
  function passo(v, z) {
    const t = v.time;
    for (const u of z.fantasmas) {
      if (u._sumiu) continue;
      if (u.dead || u.hp <= 0) { // morreu em luta: o kill já deixou corpo e sangue — some com eles
        u._sumiu = true;
        if (v.corpses) for (let i = v.corpses.length - 1; i >= 0; i--) { const c = v.corpses[i]; if (Math.hypot(c.x - u.x, c.y - u.y) < .01 && t - c.time < .5) v.corpses.splice(i, 1); }
        for (let i = v.fx.length - 1; i >= 0; i--) { const f = v.fx[i]; if ((f.kind === "death" || f.kind === "hit") && Math.hypot(f.x - u.x, f.y - u.y) < .01) v.fx.splice(i, 1); }
        z.sumidos.push({ x: u.x, y: u.y, t, face: u.face || 1 }); continue;
      }
      if (t >= u.fantasmaAte) { u._sumiu = true; desfazer(v, z, u); }
    }
    const vivos = z.fantasmas.filter(u => !u._sumiu);
    if (!vivos.length) {
      v.squads = v.squads.filter(s => s !== z.squad);
      if (!z.avisou) { z.avisou = true; v.onMessage?.("Os Einherjar voltaram a Valhalla."); }
      if (!z.sumidos.some(s => t - s.t < 1.6)) z.fim = true;
    }
  }
  return { podeJogar, jogar, passo, lugares };
})();

POCAO_MIRA.rebeliao = { pode: (v, x, y) => Rebeliao.podeJogar(v, x, y), area: 1.6, cor: "#a8c8ff" };

Ganchos.camada(Village.prototype, "update", "rebeliao:passo", update => function (dt) {
  const out = update.call(this, dt);
  if (this.world || !this.rebelioes?.length) return out;
  for (const z of this.rebelioes) comTimeDaPocao(z.team, () => Rebeliao.passo(this, z));
  this.rebelioes = this.rebelioes.filter(z => !z.fim);
  return out;
});

// =================================================================== visual
// Camadas: círculo de névoa azul no chão (abre e fecha) → fantasmas (sobem do chão,
// transparentes e azulados, flutuando) → fiapos de fumaça de quem se desfaz (por cima).
const RebeliaoVisual = (() => {
  const TAU = Math.PI * 2, estados = new Map();
  let cena = null, off = null, octx = null;
  const kx = () => TILE_X * Math.SQRT2, ky = () => TILE_Y * Math.SQRT2;
  function circulo(ctx, st) {
    const z = st.z, i = cena.time - z.t0, abre = Math.min(1, i / .5), fecha = Math.max(0, 1 - (i - 2.2) / 1.2);
    if (fecha <= 0) return;
    const [cx, cy] = project(z.x, z.y), R = 2.2 * abre;
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1, ky() / kx());
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R * kx());
    g.addColorStop(0, "#cfe0ff"); g.addColorStop(.5, "#7fa8ff88"); g.addColorStop(1, "#4a6ad000");
    ctx.globalAlpha = .55 * fecha; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R * kx(), 0, TAU); ctx.fill();
    // runas girando na borda
    ctx.globalAlpha = .8 * fecha; ctx.strokeStyle = "#dbe8ff"; ctx.lineWidth = 1.6; ctx.setLineDash([5, 7]); ctx.lineDashOffset = -i * 20;
    ctx.beginPath(); ctx.arc(0, 0, R * kx() * .92, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
  }
  function fumaca(ctx, st) {
    const z = st.z, t = cena.time;
    ctx.save();
    for (const s of z.sumidos) {
      const k = (t - s.t) / 1.5; if (k > 1 || k < 0) continue;
      const [x, y] = project(s.x, s.y);
      // a silhueta vira uma coluna de fumaça azul que sobe e se espalha
      for (let i = 0; i < 7; i++) {
        const a = i * 1.7 + s.t, h = 3 + i * 3.5 + k * 22, dx = Math.sin(a + k * 4) * (1.5 + k * 6);
        ctx.globalAlpha = .5 * (1 - k) * (1 - i / 9); ctx.beginPath(); ctx.arc(x + dx, y - h, 2.5 + k * 4, 0, TAU);
        ctx.fillStyle = i % 2 ? "#dbe8ff" : "#9fc0ff"; ctx.fill();
      }
      for (let i = 0; i < 5; i++) { const a = i * 2.3 + s.t * 3; ctx.globalAlpha = (1 - k); ctx.fillStyle = "#ffffff"; ctx.fillRect(Math.round(x + Math.cos(a) * (4 + k * 10)), Math.round(y - 12 - k * 30 - i * 3), 1, 1); }
    }
    ctx.restore();
  }
  function deco(st, nome, draw) { const d = { x: 0, y: 0, depth: 0, rebeliao: nome, draw: ctx => { try { draw(ctx); } catch (e) { if (!deco.erro) { deco.erro = true; console.error("rebeliao", nome, e); } } return null; } }; return d; }
  function preparar(view) {
    const v = view.village?.world || view.village; if (!v) return;
    if (!(v.rebelioes?.length || estados.size)) return;
    cena = v;
    const lista = v.decos || (v.decos = []), usados = new Set();
    for (const z of v.rebelioes || []) {
      let st = estados.get(z.id); if (!st) { st = { z }; estados.set(z.id, st); }
      st.chao ||= deco(st, "chao", ctx => circulo(ctx, st)); Object.assign(st.chao, { x: z.x, y: z.y, depth: z.x + z.y - 6 }); usados.add(st.chao);
      st.fum ||= deco(st, "fumaca", ctx => fumaca(ctx, st)); Object.assign(st.fum, { x: z.x, y: z.y, depth: z.x + z.y + 8 }); usados.add(st.fum);
    }
    for (const [id, st] of estados) if (!v.rebelioes?.includes(st.z)) estados.delete(id);
    for (let i = lista.length - 1; i >= 0; i--) if (lista[i].rebeliao && !usados.has(lista[i])) lista.splice(i, 1);
    for (const d of usados) if (!lista.includes(d)) lista.push(d);
  }
  // o fantasma: sobe do chão, transparente, azulado e flutuando; pisca no fim
  function corpo(ctx, u, time, desenhar) {
    if (!u.fantasma || u._fantasmaDesenho) return false;
    const [x, y] = project(u.x, u.y), sobe = Math.max(0, Math.min(1, (time - u.fantasmaDesde) / REBELIAO.subir));
    if (sobe <= 0) return true; // ainda não saiu do chão
    const resta = u.fantasmaAte - time, pisca = resta < REBELIAO.aviso ? .55 + .45 * Math.abs(Math.sin(time * (resta < 3 ? 14 : 7))) : 1;
    const flutua = -2 - Math.sin(time * 2.4 + u.id) * 1.5;
    u._fantasmaDesenho = true;
    try {
      ctx.save();
      // sobe do chão: corta o que ainda está "embaixo da terra"
      if (sobe < 1) { ctx.beginPath(); ctx.rect(x - 60, y - 120, 120, 121); ctx.clip(); ctx.translate(0, (1 - sobe) * 26); }
      ctx.translate(0, flutua * sobe);
      ctx.globalAlpha *= .62 * pisca;
      desenhar(ctx);
      // tinta azul por cima da silhueta
      if (typeof document !== "undefined") {
        const OW = 128, OH = 128, OX = 64, OY = 100, RES = 2;
        if (!off) { off = document.createElement("canvas"); off.width = OW * RES; off.height = OH * RES; octx = off.getContext("2d"); }
        octx.setTransform(1, 0, 0, 1, 0, 0); octx.globalCompositeOperation = "source-over"; octx.clearRect(0, 0, off.width, off.height);
        octx.setTransform(RES, 0, 0, RES, (OX - x) * RES, (OY - y) * RES); desenhar(octx);
        octx.setTransform(1, 0, 0, 1, 0, 0); octx.globalCompositeOperation = "source-atop"; octx.fillStyle = "#9fc0ff"; octx.fillRect(0, 0, off.width, off.height);
        octx.globalCompositeOperation = "source-over"; octx.clearRect(0, (OY - 3) * RES, off.width, off.height);
        ctx.globalAlpha = .32 * pisca; ctx.drawImage(off, x - OX, y - OY, OW, OH);
        // brilho em volta
        ctx.globalAlpha = .12 * pisca; ctx.globalCompositeOperation = "lighter"; ctx.drawImage(off, x - OX - 1, y - OY - 1, OW + 2, OH + 2); ctx.globalCompositeOperation = "source-over";
      }
      ctx.restore();
      // rastro de névoa nos pés (não tem pés no chão)
      ctx.save(); ctx.globalAlpha = .35 * sobe * pisca;
      for (let i = 0; i < 3; i++) { const a = time * 2 + i * 2.1 + u.id; ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * 4, y + 1 + Math.sin(a) * 1.2, 5, 2.2, 0, 0, TAU); ctx.fillStyle = "#cfe0ff"; ctx.fill(); }
      ctx.restore();
    } finally { u._fantasmaDesenho = false; }
    return true;
  }
  return { preparar, corpo };
})();

if (typeof VillageMap !== "undefined") Ganchos.camada(VillageMap.prototype, "prepareDrawables", "rebeliao:camadas", base => function (...a) {
  try { RebeliaoVisual.preparar(this); } catch (e) { if (!this.rebeliaoErro) { this.rebeliaoErro = true; console.error(e); } }
  return base.apply(this, a);
});

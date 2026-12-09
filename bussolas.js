"use strict";
// V143 — Bússolas na borda da tela. Quando o lugar de um aviso está fora da vista, um
// ícone em pixel art fica preso na borda, apontando para ele. Tocar no ícone leva a câmera.
//   laranja  (!) missão principal — o objetivo atual da Jornada
//   vermelho (X) ataque — algo seu (ou da vila do Comandante) está sendo atacado
//   amarelo  (?) missão secundária — Bussolas.secundaria(id, [x, y]) abre; (id, null) fecha
const Bussolas = (() => {
  const TIPOS = { missao: 0, ataque: 1, secundaria: 2 };
  const ATAQUE_DURA = 10, ATAQUE_JUNTA = 10;   // segundos visíveis; raio (em quadros) para juntar ataques
  const ataques = [], secundarias = new Map();
  let img = null, alvosDesenhados = [];

  function imagem() {
    if (img || typeof Image !== "function") return img;
    img = new Image(); img.decoding = "async"; img.src = "sprites/ui/bussolas-v143.png";
    return img;
  }
  // Chamado pelo dano (ia.js). Só registra o que é do jogador ou do Comandante.
  function ataque(mundo, alvo, de) {
    if (!alvo || !de || typeof village === "undefined") return;
    const w = mundo.world || mundo;
    if (w !== (village.world || village)) return; // V182: no PvP o jogador 2 enxerga pela vila de lá
    const meu = alvo.team === (globalThis.EQUIPE_LOCAL || "jogador") || alvo === w.hall || alvo.owner === w || alvo.owner?.isGnomeFaction;
    const eu = (globalThis.EQUIPE_LOCAL || "jogador"), hostil = de.team === "inimigo" || ((de.team === "rival" || de.team === "jogador") && de.team !== eu);
    if (!meu || !hostil) return;
    const x = alvo.x + (alvo.size ? alvo.size / 2 : 0), y = alvo.y + (alvo.size ? alvo.size / 2 : 0), t = w.time;
    const perto = ataques.find(a => Math.hypot(a.x - x, a.y - y) < ATAQUE_JUNTA);
    if (perto) { perto.t = t; perto.x = x; perto.y = y; return; }
    ataques.push({ x, y, t, desde: t });
    if (ataques.length > 6) ataques.shift();
  }
  function secundaria(id, alvo) { if (alvo) secundarias.set(id, alvo); else secundarias.delete(id); }

  function lista(v) {
    const out = [], w = v.village, t = w.time;
    const J = w.jornada;
    if (J && !J.fim && !J.dialogo) {
      const a = typeof J.alvo === "function" ? J.alvo() : J.alvo;
      if (a) out.push({ tipo: "missao", x: a[0], y: a[1] });
    }
    for (let i = ataques.length - 1; i >= 0; i--) if (t - ataques[i].t > ATAQUE_DURA || ataques[i].t > t) ataques.splice(i, 1);
    for (const a of ataques) out.push({ tipo: "ataque", x: a.x, y: a.y });
    for (const [, a] of secundarias) { const p = typeof a === "function" ? a() : a; if (p) out.push({ tipo: "secundaria", x: p[0], y: p[1] }); }
    return out;
  }

  function desenhar(v) {
    alvosDesenhados = [];
    const marcas = lista(v); if (!marcas.length) return;
    const im = imagem(); if (!im || !im.complete || !im.naturalWidth) return;
    const ctx = v.ctx, W = v.width, H = v.height;
    // margens: botões da esquerda/direita, barra de objetivo em cima, avisos embaixo
    const L = 78, R = W - 78, T = 76, B = H - 70, cx = W / 2, cy = H / 2, S = 40;
    const agora = performance.now() / 1000;
    ctx.save(); ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0); ctx.imageSmoothingEnabled = false;
    for (const m of marcas) {
      const [px, py] = project(m.x, m.y);
      const sx = v.rect.x + (px - v.camera.x) * v.scale, sy = v.rect.y + (py - v.camera.y) * v.scale;
      if (sx > L && sx < R && sy > T && sy < B) continue;        // à vista: o mapa já mostra
      const dx = sx - cx, dy = sy - cy, kx = Math.abs(dx) < 1e-6 ? Infinity : (dx > 0 ? R - cx : L - cx) / dx, ky = Math.abs(dy) < 1e-6 ? Infinity : (dy > 0 ? B - cy : T - cy) / dy, k = Math.min(kx, ky);
      const ex = cx + dx * k, ey = cy + dy * k, ang = Math.atan2(dy, dx);
      const pulso = m.tipo === "ataque" ? 1 + .12 * Math.max(0, Math.sin(agora * 9)) : m.tipo === "missao" ? 1 + .05 * Math.sin(agora * 3) : 1;
      const s = Math.round(S * pulso);
      // ponteiro em degraus, por fora do ícone
      ctx.save(); ctx.translate(Math.round(ex), Math.round(ey)); ctx.rotate(ang);
      const cor = m.tipo === "ataque" ? "#d33a2c" : m.tipo === "missao" ? "#f08a24" : "#e9c44a";
      ctx.fillStyle = "#1f1712"; ctx.fillRect(S / 2 - 2, -7, 4, 14); ctx.fillRect(S / 2 + 2, -5, 4, 10); ctx.fillRect(S / 2 + 6, -3, 4, 6);
      ctx.fillStyle = cor; ctx.fillRect(S / 2 - 1, -5, 3, 10); ctx.fillRect(S / 2 + 2, -3, 4, 6); ctx.fillRect(S / 2 + 6, -1, 2, 2);
      ctx.restore();
      ctx.drawImage(im, TIPOS[m.tipo] * 64, 0, 64, 64, Math.round(ex - s / 2), Math.round(ey - s / 2), s, s);
      alvosDesenhados.push({ x: ex, y: ey, r: S / 2 + 6, alvo: [m.x, m.y], tipo: m.tipo });
    }
    ctx.restore();
  }
  function tocar(x, y) {
    const v = typeof view !== "undefined" ? view : null; if (!v) return false;
    const h = alvosDesenhados.find(a => Math.hypot(a.x - x, a.y - y) <= a.r);
    if (!h) return false;
    v.centerOn(h.alvo[0], h.alvo[1]); if (typeof v.showDestination === "function") v.showDestination(h.alvo[0], h.alvo[1]);
    return true;
  }
  return Object.freeze({ ataque, secundaria, desenhar, tocar, lista, ataques, secundarias, get desenhados() { return alvosDesenhados.slice(); } });
})();

if (typeof VillageMap !== "undefined") Ganchos.camada(VillageMap.prototype, "draw", "bussolas:borda", draw => function (selection) {
  const r = draw.call(this, selection);
  if (typeof village !== "undefined" && this.village === village && typeof document !== "undefined") { try { Bussolas.desenhar(this); } catch (e) { if (!this.bussolaErro) { this.bussolaErro = true; console.error(e); } } }
  return r;
});
if (typeof useMap === "function") Ganchos.camada(globalThis, "useMap", "bussolas:toque", base => function (x, y, modifier, touch) {
  if (Bussolas.tocar(x, y)) return;
  return base(x, y, modifier, touch);
});

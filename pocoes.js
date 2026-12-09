"use strict";
// V181: time de quem jogou a poção que está agindo agora (no PvP há dois times jogando)
function comTimeDaPocao(time, fn) { const antes = globalThis.POCAO_TIME; globalThis.POCAO_TIME = time || "jogador"; try { return fn(); } finally { globalThis.POCAO_TIME = antes; } }
// =========================================================
// Aldeia CC — V90: POÇÕES DO SANTUÁRIO ARCANO (estilo feitiços do Clash of Clans)
// - Compra no Santuário Arcano, só com ouro, 3 unidades por vez.
// - Loja (botão abaixo do Rival): leque com as 3 poções e quantas você tem.
//   Toque numa poção para armar; toque no chão para jogar. Esc ou tocar de novo cancela.
// - A garrafa cai do céu, quebra e abre um círculo no chão (3,5 casas, 10 s):
//   Cura (verde): cura 5% da vida a cada meio segundo das suas tropas e aldeões.
//   Fúria (vermelho): +50% de dano das suas tropas no círculo.
//   Celeridade (ciano): +60% de velocidade das suas tropas no círculo.
// =========================================================
// ---------- pixel art das garrafas (16×16) ----------
const POCAO_GRADE = [
  "................",
  "......kkkk......",
  ".....kccCCk.....",
  "......kkkk......",
  ".......kGk......",
  ".......kGk......",
  ".....kkLLkk.....",
  "....kLlLLLLk....",
  "...kLlgLLLLLk...",
  "...kLlLLLLLLk...",
  "...kLLLLLLLLk...",
  "...kDLLLLLLDk...",
  "...kDDLLLLDDk...",
  "....kDDDDDDk....",
  ".....kkkkkk.....",
  "................"];
const POCAO_EMBLEMA = {
  cura: { cor: "#ffffff", px: [[8, 9], [7, 10], [8, 10], [9, 10], [8, 11]] },
  furia: { cor: "#ffd23a", px: [[8, 8], [7, 9], [8, 9], [9, 10], [7, 10], [8, 10], [8, 11]] },
  celeridade: { cor: "#ffffff", px: [[9, 8], [8, 9], [7, 10], [8, 10], [9, 10], [8, 11], [7, 12]] },
  loja: { cor: "#ffe27a", px: [[8, 9], [7, 10], [9, 10], [8, 11]] },
  raio: { cor: "#fff7c2", px: [[9, 7], [8, 8], [7, 9], [8, 9], [9, 9], [8, 10], [7, 11]] },
  raizes: { cor: "#3d2a14", px: [[8, 8], [8, 9], [7, 10], [8, 10], [9, 10], [6, 11], [8, 11], [10, 11]] },
  areia: { cor: "#5a3e1c", px: [[6, 9], [7, 9], [8, 9], [9, 9], [10, 9], [7, 10], [8, 10], [9, 10], [8, 11]] }, // V149: redemoinho de areia (funil)
  nevoa: { cor: "#ffffff", px: [[7, 9], [8, 9], [6, 10], [7, 10], [8, 10], [9, 10], [10, 10], [7, 11], [8, 11], [9, 11]] }, // V150: nuvem
  gelo: { cor: "#ffffff", px: [[8, 8], [8, 9], [8, 10], [8, 11], [8, 12], [6, 10], [7, 10], [9, 10], [10, 10], [7, 9], [9, 9], [7, 11], [9, 11]] }, // V150: floco de neve
  veneno: { cor: "#eaffc0", px: [[7, 8], [8, 8], [9, 8], [6, 9], [8, 9], [10, 9], [7, 10], [8, 10], [9, 10], [7, 11], [9, 11]] }, // V150: caveirinha
  rebeliao: { cor: "#eef4ff", px: [[8, 7], [8, 8], [8, 9], [8, 10], [6, 10], [7, 10], [9, 10], [10, 10], [8, 11], [8, 12]] } // V153: espada
};
const pocaoSprites = {};
function pocaoSprite(kind) {
  if (pocaoSprites[kind] || typeof document === "undefined") return pocaoSprites[kind] || null;
  const t = POCOES.tipos[kind] || { cor: "#a070e8", claro: "#e2ccff", escuro: "#4a2a8a" };
  const pal = { k: "#1d1410", c: "#c08a52", C: "#7a5232", G: "#d8e6ee", L: t.cor, l: t.claro, D: t.escuro, g: "#ffffff" };
  const c = document.createElement("canvas"); c.width = c.height = 16; const x = c.getContext("2d");
  POCAO_GRADE.forEach((row, y) => [...row].forEach((ch, i) => { if (pal[ch]) { x.fillStyle = pal[ch]; x.fillRect(i, y, 1, 1); } }));
  const e = POCAO_EMBLEMA[kind]; if (e) { x.fillStyle = e.cor; for (const [i, y] of e.px) x.fillRect(i, y, 1, 1); }
  return (pocaoSprites[kind] = c);
}
const pocaoURL = kind => { const c = pocaoSprite(kind); return c ? c.toDataURL() : ""; };

// ---------- regras ----------
(() => {
  const P = Village.prototype, melee = P.meleeHitDamage, shoot = P.shoot, move = P.moveUnit;
  // V147: PARA TESTES — o jogador começa com 2 de cada poção. Antes de lançar o jogo, voltar para 0
  // (ou só as especiais que o prólogo der). Vilas do mundo e do Comandante começam sem nada.
  P.potionStock = function () { if (!this.potions) { const n = this.world || this.isGnomeFaction ? 0 : POCOES.inicialTeste; this.potions = {}; for (const k of Object.keys(POCOES.tipos)) this.potions[k] = n; } return this.potions; };
  P.hasSanctuary = function () { return this.buildings.some(b => b.kind === "santuario" && b.done && !b.dead); };
  P.buyPotion = function (kind) {
    const problem=this.potionCraftProblem(kind);if(problem)return problem;
    const stock=this.alchemyStock();for(const [k,n] of Object.entries(ALQUIMIA.receitas[kind]))stock[k]=Math.max(0,stock[k]-n);
    this.potionStock()[kind]++;this.sound?.("purchase");return null;
  };
  // V181: quem jogou a poção. Enquanto ela é jogada e enquanto faz efeito, POCAO_TIME diz de que time ela é
  // (cura e fúria só nas tropas do dono; raio, gelo, veneno... só nos inimigos dele).
  const LISTAS_POCAO = ["potionZones", "raios", "raizes", "areias", "rebelioes", "nevoas", "gelos", "venenos", "whirls"];
  Object.assign(P, { throwPotion(kind, x, y) {
    const W = this.world || this, time = this.team || "jogador", antes = new Map();
    for (const o of [this, W]) for (const k of LISTAS_POCAO) if (Array.isArray(o[k])) antes.set(o[k], o[k].length);
    const ok = comTimeDaPocao(time, () => this.lancarPocao(kind, x, y));
    for (const o of [this, W]) for (const k of LISTAS_POCAO) {
      const arr = o[k]; if (!Array.isArray(arr)) continue;
      const n0 = antes.get(arr) || 0; if (arr.length <= n0) continue;
      const novos = arr.slice(n0); for (const z of novos) if (z && typeof z === "object" && !z.team) z.team = time;
      if (o !== W) { arr.splice(n0); (W[k] || (W[k] = [])).push(...novos); } // o efeito roda no mundo
    }
    return ok;
  } });
  P.lancarPocao = function (kind, x, y) {
    if (kind === "redemoinho") return typeof Redemoinho !== "undefined" && Redemoinho.jogar(this, x, y); // V144: regras próprias
    if (kind === "raio" || kind === "raizes") return typeof PocoesV146 !== "undefined" && PocoesV146.jogar(this, kind, x, y); // V146
    if (kind === "areia") return typeof AreiaMovedica !== "undefined" && AreiaMovedica.jogar(this, x, y); // V149
    if (kind === "rebeliao") return typeof Rebeliao !== "undefined" && Rebeliao.jogar(this, x, y); // V153
    if (kind === "nevoa" || kind === "gelo" || kind === "veneno") return typeof PocoesV150 !== "undefined" && PocoesV150.jogar(this, kind, x, y); // V150
    const s = this.potionStock(); if (!POCOES.tipos[kind] || !(s[kind] > 0) || !inside(Math.floor(x), Math.floor(y))) return false;
    s[kind]--;
    // V181: o efeito vive no mundo e lembra de quem é (no PvP a vila de lá também joga)
    const W = this.world || this;
    (W.potionZones || (W.potionZones = [])).push({ kind, x, y, team: this.team || "jogador", thrown: W.time, start: W.time + POCOES.fall, end: W.time + POCOES.fall + POCOES.duration, nextPulse: W.time + POCOES.fall });
    return true;
  };
  const inZone = (z, e) => distanceSq(e.x, e.y, z.x, z.y) <= POCOES.radius ** 2;
  Ganchos.camada(Village.prototype, "update", "pocoes:zonas", update => function (dt) {
    const out = update.call(this, dt);
    if (this.world || !this.potionZones?.length) return out;
    const t = this.time, porTime = {};
    for (const z of this.potionZones) {
      if (t < z.start || t > z.end) continue;
      const time = z.team || "jogador", mine = porTime[time] || (porTime[time] = this.units.filter(u => u.team === time && !u.dead));
      const aldeoes = time === "rival" && this.rival ? this.rival.workers : this.workers;
      // V151: cada poção com o seu som ao quebrar (Celeridade segue com o vidro quebrando)
      if (!z.opened) { z.opened = true; this.sound?.(z.kind === "furia" ? "pocaoFuria" : z.kind === "cura" ? "pocaoCura" : "catapultBreak", z.x, z.y); z.nextLoopSnd = t + 3.9; }
      if (z.kind === "cura" && t >= z.nextLoopSnd && t < z.end - 1) { z.nextLoopSnd = t + 3.8; this.sound?.("pocaoCuraLoop", z.x, z.y); } // V151: a cura continua soando
      if (z.kind === "cura") {
        for (const u of mine) if (inZone(z, u)) u._inHeal = t; // V93: mostra a barra de vida de quem está no círculo
        while (t >= z.nextPulse && z.nextPulse <= z.end) {
          z.nextPulse += POCOES.healPulse; z.pulses = (z.pulses || 0) + 1;
          for (const u of mine) if (inZone(z, u) && u.hp < u.maxHp) { u.hp = Math.min(u.maxHp, u.hp + u.maxHp * POCOES.healShare); u._healAt = t; }
          for (const w of aldeoes) if (!w.dead && inZone(z, w) && w.hp < WORKER.hp) { w.hp = Math.min(WORKER.hp, w.hp + WORKER.hp * POCOES.healShare); w._healAt = t; }
        }
      } else for (const u of mine) if (inZone(z, u)) u[z.kind === "furia" ? "_fury" : "_haste"] = t + .4;
    }
    this.potionZones = this.potionZones.filter(z => t <= z.end + POCOES.fade + .5);
    return out;
  });
  const world = v => v.world || v;
  P.meleeHitDamage = function (unit, target) {
    let d = melee.call(this, unit, target);
    if (target?._frozen > world(this).time && typeof GELO !== "undefined") d = Math.round(d * GELO.dano); // V150: congelado leva +30%
    return unit._fury > world(this).time ? Math.round(d * POCOES.furia) : d;
  };
  P.shoot = function (unit, target, spec, ...rest) {
    if (unit._fury > world(this).time && spec) spec = Object.assign({}, spec, { attack: spec.attack * POCOES.furia });
    if (target?._frozen > world(this).time && spec && typeof GELO !== "undefined") spec = Object.assign({}, spec, { attack: spec.attack * GELO.dano }); // V150
    return shoot.call(this, unit, target, spec, ...rest);
  };
  P.moveUnit = function (unit, dt, speed, stopAt) {
    // V149: areia movediça — quem afunda anda devagar; as suas tropas contornam a areia
    const w = world(this);
    if (unit._sinkSlow > w.time) speed *= unit._sinkSpeed || .3;
    if (unit._frozen > w.time) speed *= typeof GELO !== "undefined" ? GELO.lento : .3; // V150: congelado
    if (w.areias?.length && w.areias.some(a => (a.team || "jogador") === unit.team) && typeof AreiaMovedica !== "undefined") { // V181: quem contorna é o time dono da areia
      const x0 = unit.x, y0 = unit.y, out = mover.call(this, unit, dt, speed, stopAt);
      AreiaMovedica.contornar(w, unit, x0, y0, unit.route?.[unit.route.length - 1] || unit.goal);
      return out;
    }
    return mover.call(this, unit, dt, speed, stopAt);
  };
  const mover = function (unit, dt, speed, stopAt) {
    const agora = world(this).time;
    if (unit._rooted > agora) { unit.vx = unit.vy = 0; unit.motionMoving = false; return; } // V146: preso pelas raízes
    if (unit._shock > agora) speed *= .35;                                                     // V146: eletrizado pelo raio
    if (unit._haste > world(this).time) {
      speed *= POCOES.celeridade;
      if (unit.formation) { const F = unit.formation, f = F.speed; F.speed = f * POCOES.celeridade; try { return move.call(this, unit, dt, speed, stopAt); } finally { F.speed = f; } } // V193: a tropa pode sair da formação no meio do passo
    }
    return move.call(this, unit, dt, speed, stopAt);
  };
})();

// ---------- desenho do Santuário Arcano ----------
function drawSanctuary(ctx, b, ghost = null) {
  const { x, y } = b, p = ghost ? 1 : b.progress, done = ghost || b.done, t = (typeof village !== "undefined" ? village.time : 0);
  const [cx, cy] = project(x + 1, y + 1);
  if (ghost) { const ok = ghost === "ok"; polygon(ctx, diamond(x, y, 2), ok ? "#9fe08a55" : "#ff7a6655", ok ? "#c9f7a8" : "#ff9c88", 2); ctx.globalAlpha = .62; }
  else oval(ctx, cx + 8, cy + 7, 58, 21, "#41452b58");
  const base = done ? 1 : clamp(p / .2, 0, 1), body = done ? 1 : clamp((p - .2) / .55, 0, 1), roof = done ? 1 : clamp((p - .75) / .25, 0, 1);
  // plataforma de pedra
  if (base > 0) prism(ctx, x + .06, y + .06, 1.88, 1.88, 0, 4 * base, ["#8f8a80", "#77726a", "#a8a297"], "#3e3a34");
  // torre dos magos (fundo/esquerda): pedra arroxeada, janelas acesas, cone roxo e orbe
  const th = 4 + 46 * body;
  if (body > 0) prism(ctx, x + .15, y + .15, .78, .78, 4, th, ["#8a8296", "#6e677a", "#a39cad"], "#3a3446");
  if (done) for (const z of [18, 34]) { const [wx, wy] = project(x + .54, y + .93, z); ctx.fillStyle = "#ffe27a"; ctx.fillRect(wx - 2, wy - 5, 4, 6); ctx.fillStyle = "#3a3446"; ctx.fillRect(wx - 2, wy - 5.6, 4, .8); }
  if (roof > 0 && body >= 1) {
    const apex = project(x + .54, y + .54, th + 30 * roof);
    const c1 = project(x + .1, y + .1, th), c2 = project(x + .98, y + .1, th), c3 = project(x + .98, y + .98, th), c4 = project(x + .1, y + .98, th);
    polygon(ctx, [c4, c3, apex], "#8a5ad6", "#3e2470", 1); polygon(ctx, [c3, c2, apex], "#6a3fb0", "#3e2470", 1); polygon(ctx, [c1, c4, apex], "#7b4fc2", "#3e2470", 1);
    if (done) {
      const glow = .55 + .45 * Math.sin(t * 3);
      ctx.save(); ctx.globalAlpha *= .35 + .3 * glow; oval(ctx, apex[0], apex[1] - 4, 9, 9, "#c9a8ff"); ctx.restore();
      oval(ctx, apex[0], apex[1] - 4, 3.6, 3.6, "#f6ecff", "#7b4fc2", .8);
    }
  }
  // ala dos curandeiros (direita/frente): pedra clara, telhado verde, cruz branca
  const hh = 4 + 20 * body;
  if (body > 0) prism(ctx, x + .95, y + .8, 1.0, 1.08, 4, hh, ["#d8cfbd", "#b9b09e", "#ece4d2"], "#5a5246");
  if (roof > 0 && body >= 1) {
    const r1 = project(x + .95, y + .8, hh), r2 = project(x + 1.95, y + .8, hh), r3 = project(x + 1.95, y + 1.88, hh), r4 = project(x + .95, y + 1.88, hh);
    const ridgeA = project(x + .95, y + 1.34, hh + 13 * roof), ridgeB = project(x + 1.95, y + 1.34, hh + 13 * roof);
    polygon(ctx, [r1, r2, ridgeB, ridgeA], "#2f7a43", "#1c4a28", 1);
    polygon(ctx, [ridgeA, ridgeB, r3, r4], "#3f9a55", "#1c4a28", 1);
    polygon(ctx, [r2, r3, ridgeB], "#2a6a3a", "#1c4a28", 1);
  }
  if (done) {
    // estandarte com a cruz branca na frente da ala
    const [fx, fy] = project(x + 1.45, y + 1.88, 8);
    polygon(ctx, [[fx - 5, fy - 10], [fx + 5, fy - 12], [fx + 5, fy + 1], [fx - 5, fy + 3]], "#b8322c", "#5a1410", .8);
    ctx.fillStyle = "#ffffff"; ctx.fillRect(fx - 1.2, fy - 9, 2.4, 9); ctx.fillRect(fx - 4, fy - 5.5, 8, 2.4);
    // canteiro de ervas
    for (const [hx, hy, c] of [[.3, 1.75, "#4c9a3e"], [.55, 1.85, "#6fbf4a"], [.4, 1.95, "#3f8a3a"]]) { const [px, py] = project(x + hx, y + hy, 4); oval(ctx, px, py - 2, 4, 2.4, c, "#1f4a1c", .6); }
  }
  if (!done && p < 1) {
    for (const [sx, sy] of [[x - .02, y + 2.02], [x + 2.02, y + 2.02], [x + 2.02, y - .02]]) line(ctx, [project(sx, sy), project(sx, sy, 34)], "#8c6b46", 1.5);
    line(ctx, [project(x - .02, y + 2.02, 16), project(x + 2.02, y + 2.02, 16), project(x + 2.02, y - .02, 16)], "#8c6b46", 1.3);
  }
  ctx.globalAlpha = 1;
  const top = diamond(x, y, 2, 2, 80);
  return [project(x, y + 2), top[3], top[0], top[1], project(x + 2, y), project(x + 2, y + 2)];
}

// ---------- efeitos no chão ----------
const POCAO_FX = { list: [] };
function pocaoParticulas(view, z, dt) {
  const tp = POCOES.tipos[z.kind], n = z.kind === "celeridade" ? 26 : 16, R = POCOES.radius;
  z.acc = (z.acc || 0) + dt * n;
  while (z.acc >= 1) {
    z.acc--;
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * R * .95;
    const px = z.x + Math.cos(a) * r, py = z.y + Math.sin(a) * r;
    if (z.kind === "cura") POCAO_FX.list.push({ z, k: "cruz", x: px, y: py, h: 2, vh: 22 + Math.random() * 10, life: 1.1, age: 0, c: Math.random() < .5 ? tp.claro : tp.cor });
    else if (z.kind === "furia") POCAO_FX.list.push({ z, k: Math.random() < .35 ? "chama" : "brasa", x: px, y: py, h: 1, vh: 26 + Math.random() * 16, life: .9, age: 0, c: Math.random() < .5 ? "#ffd23a" : tp.cor, w: Math.random() * 6 });
    else POCAO_FX.list.push({ z, k: Math.random() < .12 ? "raio" : "vento", x: px, y: py, h: 3 + Math.random() * 10, vh: 0, life: .45, age: 0, c: Math.random() < .5 ? tp.claro : tp.cor });
  }
}
function drawPocoes(ctx, view) {
  const v = view.village.world || view.village, t = v.time, dt = Math.max(0, Math.min(.1, t - (POCAO_FX.time ?? t))); POCAO_FX.time = t;
  const kx = TILE_X * Math.SQRT2, ky = TILE_Y * Math.SQRT2;
  for (const z of v.potionZones || []) {
    const tp = POCOES.tipos[z.kind], [cx, cy] = project(z.x, z.y);
    if (!view.effectVisible(cx, cy, POCOES.radius * kx + 30, POCOES.radius * ky + 220)) continue;
    if (t < z.start) {
      // V93: a garrafa cai do céu girando, com rastro brilhante; no chão, a sombra cresce e a mira pisca
      const k = clamp((t - z.thrown) / POCOES.fall, 0, 1), s = pocaoSprite(z.kind), H0 = 320, hgt = H0 * (1 - k * k), by = cy - hgt - 16;
      ctx.save(); ctx.translate(cx, cy); ctx.scale(1, ky / kx);
      ctx.globalAlpha = .35 + .35 * k; ctx.setLineDash([8, 8]); ctx.lineDashOffset = -t * 40; ctx.lineWidth = 3; ctx.strokeStyle = tp.claro;
      ctx.beginPath(); ctx.arc(0, 0, POCOES.radius * kx * (1.15 - .15 * k), 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); ctx.restore();
      ctx.globalAlpha = 1; oval(ctx, cx, cy, 6 + 12 * k, 2.5 + 5 * k, "#00000055");
      for (let i = 1; i <= 6; i++) { // rastro
        const kk = Math.max(0, k - i * .035), hh = H0 * (1 - kk * kk);
        ctx.globalAlpha = (1 - i / 7) * .55; ctx.fillStyle = i % 2 ? tp.claro : "#ffffff";
        const r = 4.5 - i * .5; ctx.fillRect(cx - r / 2 + Math.sin((t + i) * 9) * 2, cy - hh - 16 - r / 2, r, r);
      }
      ctx.globalAlpha = 1;
      if (s) { ctx.save(); ctx.translate(cx, by); ctx.rotate(k * 9); ctx.imageSmoothingEnabled = false; ctx.drawImage(s, -17, -17, 34, 34); ctx.restore(); }
      continue;
    }
    // V93: 20 s de efeito; depois o círculo vai sumindo aos poucos por 5 s
    const age = t - z.start, left = z.end - t, fading = left < 0, fadeK = fading ? clamp(1 + left / POCOES.fade, 0, 1) : 1;
    const a = clamp(age / .25, 0, 1) * fadeK * fadeK;
    if (a <= 0) continue;
    const rx = POCOES.radius * kx, ry = POCOES.radius * ky;
    ctx.save(); ctx.globalAlpha = a;
    // área: degradê com borda mais forte (como os feitiços do CoC)
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, rx * .1, 0, 0, rx);
    g.addColorStop(0, tp.cor + "14"); g.addColorStop(.7, tp.cor + "33"); g.addColorStop(1, tp.cor + "70");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = tp.claro; ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 2; ctx.strokeStyle = tp.cor; ctx.setLineDash([10, 9]); ctx.lineDashOffset = -t * 30; ctx.beginPath(); ctx.arc(0, 0, rx * .86, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    // onda: na Cura a cada pulso; nas outras, contínua
    const wave = z.kind === "cura" ? ((t - z.start) % POCOES.healPulse) / POCOES.healPulse : (t * .8) % 1;
    ctx.globalAlpha = fading ? 0 : a * (1 - wave) * .7; ctx.lineWidth = 3; ctx.strokeStyle = tp.claro; ctx.beginPath(); ctx.arc(0, 0, rx * wave, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    // estilhaços da garrafa nos primeiros instantes
    if (age < .8) {
      // V93: impacto — clarão, vidro e respingos da cor da poção
      const k = age / .8;
      ctx.globalAlpha = (1 - k) * .8; oval(ctx, cx, cy - 4, 10 + k * 46, 5 + k * 23, null, "#ffffff", 3 * (1 - k) + .5);
      if (k < .25) { ctx.globalAlpha = 1 - k / .25; oval(ctx, cx, cy - 8, 16, 12, tp.claro + "cc"); }
      for (let i = 0; i < 16; i++) {
        const an = i / 16 * Math.PI * 2 + i, d = 4 + k * (30 + (i % 4) * 9), up = Math.sin(k * Math.PI) * (16 + (i % 3) * 8);
        ctx.globalAlpha = 1 - k; ctx.fillStyle = i % 3 === 0 ? "#e8f4f8" : i % 3 === 1 ? tp.cor : tp.claro;
        const sz = i % 3 === 0 ? 3 : 4; ctx.fillRect(cx + Math.cos(an) * d * 1.4 - sz / 2, cy + Math.sin(an) * d * .7 - up - sz / 2, sz, sz);
      }
    }
    ctx.restore();
    if (left > .2) pocaoParticulas(view, z, dt);
    else if (fading && Math.random() < fadeK) pocaoParticulas(view, z, dt * fadeK * .6);
  }
  // partículas características
  let k = 0;
  for (const p of POCAO_FX.list) { p.age += dt; p.h += p.vh * dt; if (p.age < p.life && (v.potionZones || []).includes(p.z)) POCAO_FX.list[k++] = p; }
  POCAO_FX.list.length = k; if (POCAO_FX.list.length > 400) POCAO_FX.list.splice(0, POCAO_FX.list.length - 400);
  for (const p of POCAO_FX.list) {
    const [sx, sy] = project(p.x, p.y, p.h), f = 1 - p.age / p.life;
    ctx.globalAlpha = Math.min(1, f * 1.6); ctx.fillStyle = p.c;
    if (p.k === "cruz") { ctx.fillRect(sx - 1, sy - 4, 2.5, 8); ctx.fillRect(sx - 4, sy - 1, 8, 2.5); }
    else if (p.k === "brasa") { const wob = Math.sin((p.age + p.w) * 9) * 2; ctx.fillRect(sx + wob - 1.2, sy - 1.2, 2.6, 2.6); }
    else if (p.k === "chama") { const hh = 7 * f + 3; ctx.beginPath(); ctx.moveTo(sx - 3, sy); ctx.quadraticCurveTo(sx - 2, sy - hh * .6, sx, sy - hh); ctx.quadraticCurveTo(sx + 2, sy - hh * .6, sx + 3, sy); ctx.closePath(); ctx.fill(); }
    else if (p.k === "vento") { const len = 16 * f + 4; ctx.strokeStyle = p.c; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(sx - len, sy + len * .5); ctx.lineTo(sx, sy); ctx.stroke(); }
    else if (p.k === "raio") { ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(sx, sy - 10); ctx.lineTo(sx + 3, sy - 4); ctx.lineTo(sx - 1, sy - 3); ctx.lineTo(sx + 2, sy + 3); ctx.stroke(); }
  }
  ctx.globalAlpha = 1;
  // brilho embaixo de quem está sob efeito
  for (const u of v.units) {
    if (u.dead || u.team !== (globalThis.EQUIPE_LOCAL || "jogador")) continue;
    const cor = u._fury > t ? POCOES.tipos.furia.cor : u._haste > t ? POCOES.tipos.celeridade.cor : t - (u._healAt ?? -9) < .35 ? POCOES.tipos.cura.cor : null;
    if (!cor) continue; const [ux, uy] = project(u.x, u.y);
    ctx.globalAlpha = .55 + .25 * Math.sin(t * 10 + u.id); oval(ctx, ux, uy, 12, 6, null, cor, 2); ctx.globalAlpha = 1;
  }
  // mira: onde a poção armada vai cair
  if (Pocoes.armed && view.potionAim) {
    const tp = POCOES.tipos[Pocoes.armed], [ax, ay] = project(view.potionAim[0], view.potionAim[1]);
    ctx.save(); ctx.translate(ax, ay); ctx.scale(1, ky / kx); ctx.setLineDash([8, 8]); ctx.lineDashOffset = -t * 20; ctx.lineWidth = 3; ctx.strokeStyle = tp.claro;
    ctx.beginPath(); ctx.arc(0, 0, POCOES.radius * kx, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
}

// ---------- loja (botão abaixo do Rival), leque e arremesso ----------
const Pocoes = { armed: null };
(() => {
  if (typeof document === "undefined" || typeof byId !== "function") return;
  const css = document.createElement("style");
  css.textContent = `.potion-shop img{image-rendering:pixelated;margin-right:4px}
  .potion-fan{display:flex;gap:6px;padding:8px 10px 10px;background:#1d1410ee;border:2px solid #c9a45c;border-radius:10px;box-shadow:0 6px 18px #0008}
  .potion-fan[hidden]{display:none}
  .potion-fan button{position:relative;display:flex;flex-direction:column;align-items:center;gap:2px;width:72px;padding:6px 4px;background:#3a2a1e;border:2px solid #6b4a2a;border-radius:8px;color:#f3e6c4;font:700 12px 'Alegreya Sans',system-ui;cursor:pointer;transform-origin:50% 140%}
  .potion-fan button:nth-child(1){transform:rotate(-9deg) translateY(4px)} .potion-fan button:nth-child(3){transform:rotate(9deg) translateY(4px)}
  .potion-fan button img{width:40px;height:40px;image-rendering:pixelated}
  .potion-fan button b{position:absolute;top:2px;right:4px;background:#c9a45c;color:#1d1410;border-radius:9px;padding:0 6px;font-size:12px}
  .potion-fan button.vazia{opacity:.45;filter:grayscale(.7)} .potion-fan button.armada{border-color:#ffe27a;box-shadow:0 0 12px #ffe27a}
  .potion-fan small{display:block;width:100%;text-align:center;color:#d8c8a0;font:500 11px 'Alegreya Sans',system-ui;margin-top:4px}
  body.potion-aim #map{cursor:crosshair}`;
  (document.head || document.body)?.appendChild(css);
  const btn = byId("potion-shop"), fan = byId("potion-fan"), img = byId("potion-shop-img");
  if (!btn || !fan) return;
  img.src = pocaoURL("loja");
  const kinds = Object.keys(POCOES.tipos);
  function render() {
    const s = village.potionStock(), has = village.hasSanctuary();
    fan.innerHTML = kinds.map(k => '<button type="button" data-pocao="' + k + '" class="' + (s[k] > 0 ? "" : "vazia ") + (Pocoes.armed === k ? "armada" : "") + '" title="' + POCOES.tipos[k].nome + ": " + POCOES.tipos[k].texto + '"><img src="' + pocaoURL(k) + '" alt=""><span>' + POCOES.tipos[k].nome + '</span><b>' + s[k] + '</b></button>').join("") +
      (kinds.every(k => !s[k]) ? '<small>' + (has ? "Prepare no Santuário Arcano com ingredientes." : "Construa o Santuário Arcano para preparar poções.") + '</small>' : "");
    fan.style.flexWrap = "wrap";
  }
  function arm(kind) {
    Pocoes.armed = kind; document.body.classList.toggle("potion-aim", Boolean(kind));
    if (kind) { fan.hidden = true; btn.setAttribute("aria-expanded", "false"); showToast("Toque no chão para jogar a poção " + POCOES.tipos[kind].nome + ". Esc cancela."); }
    else view.potionAim = null;
  }
  btn.addEventListener("click", () => { if (Pocoes.armed) { arm(null); return; } if(fan.hidden)abrirPainelUnico("potion"); render(); fan.hidden = !fan.hidden; btn.setAttribute("aria-expanded", String(!fan.hidden)); });
  fan.addEventListener("click", e => {
    const b = e.target.closest("button[data-pocao]"); if (!b) return;
    const k = b.dataset.pocao;
    if (!(village.potionStock()[k] > 0)) { showToast(village.hasSanctuary() ? "Sem " + POCOES.tipos[k].nome + ". Prepare no Santuário Arcano." : "Construa o Santuário Arcano para preparar poções."); return; }
    arm(k);
  });
  addEventListener("keydown", e => { if (e.key === "Escape" && Pocoes.armed) arm(null); });
  // tocar no chão com uma poção armada: joga ali
  Ganchos.camada(globalThis, "useMap", "pocoes:arremesso", baseUse => function (x, y, modifier, touch) {
    if (Pocoes.armed) {
      const [wx, wy] = unproject(...view.worldAt(x, y)), k = Pocoes.armed;
      if (village.throwPotion(k, wx, wy)) { sound.ui?.("click"); view.showDestination?.(wx, wy); }
      else showToast("Não dá para jogar aí.");
      arm(null); return;
    }
    return baseUse(x, y, modifier, touch);
  });
  view.canvas.addEventListener("pointermove", e => {
    if (!Pocoes.armed) return; const r = view.canvas.getBoundingClientRect();
    view.potionAim = unproject(...view.worldAt(e.clientX - r.left, e.clientY - r.top));
  });
  Pocoes.render = render; Pocoes.arm = arm;
  // contadores: o leque é refeito ao abrir, ao comprar e ao jogar
})();

// ---------- painel do Santuário ----------
(() => {
  if (typeof buildingMarkup !== "function") return;
  const markup = buildingMarkup, upd = updateBuildingPanel;
  buildingMarkup = function (b) {
    if (b.kind !== "santuario" || !b.done) return markup(b);
    return subject("Santuário Arcano", "Magos e curandeiros", "sanctuary") +
      '<dl class="stats">' + stat("Vida", "house-hp") + '</dl>' +
      pocoesPreparaveis().map(([k, t]) => '<div class="pocao-linha" style="display:flex;align-items:center;gap:8px;margin:6px 0"><img src="' + pocaoURL(k) + '" width="36" height="36" style="image-rendering:pixelated" alt=""><div style="flex:1"><strong>' + t.nome + '</strong> <span id="pc-n-' + k + '"></span><br><small>' + t.texto + '</small></div></div>' +
        action("pot-buy-" + k, "Comprar 3 · " + t.preco + " de ouro", "ouro")).join("") +
      '<p class="note">Use pela loja de poções (abaixo do botão do Rival): escolha a poção e toque no chão. O círculo dura ' + POCOES.duration + ' s.</p>' +
      '<section class="panel-group"><h3>Comandos</h3>' + action("demolish", "Demolir santuário", "trash", "action-sub") + '</section>';
  };
  updateBuildingPanel = function (b) {
    if (b.kind !== "santuario" || !b.done) return upd(b);
    uiWrite(byId("house-hp"), "textContent", format(b.hp) + "/" + format(b.maxHp));
    const s = village.potionStock();
    for (const [k, t] of pocoesPreparaveis()) { uiWrite(byId("pc-n-" + k), "textContent", "· você tem " + s[k]); uiAttr(byId("action-pot-buy-" + k), "aria-disabled", String(!village.canPay({ ouro: t.preco }))); }
  };
  for (const [k] of pocoesPreparaveis()) panelActions["pot-buy-" + k] = () => { const err = village.buyPotion(k); showToast(err || "+3 " + POCOES.tipos[k].nome + "! Você tem " + village.potionStock()[k] + "."); Pocoes.render?.(); };
})();

// ---------- ligação com o desenho ----------
(() => {
  Ganchos.tipo(globalThis, "drawStructure", "pocoes:santuario", "santuario", (ctx, b, ghost) => drawSanctuary(ctx, b, ghost)); // V103: gancho
  Ganchos.camada(globalThis, "drawParticles", "pocoes:circulos", particles => function (ctx, view) { particles(ctx, view); try { if (view?.village) drawPocoes(ctx, view); } catch (e) { /* camada visual: nunca interrompe */ } });
})();

// ---------- V93: aparência da tropa sob efeito ----------
// Fúria: 3% maior e um véu vermelho que pulsa sobre o corpo (o soldado não pisca; só o vermelho).
// Celeridade: 3% maior e o mesmo véu, em amarelo.
// Cura: barra de vida em cima de quem está no círculo, enchendo aos poucos.
(() => {
  if (typeof drawUnit !== "function" || typeof document === "undefined") return;
  const base = drawUnit, OW = 128, OH = 128, OX = 64, OY = 100, RES = 2;
  let off = null, octx = null;
  const tint = { furia: "#ff2a1a", celeridade: "#ffd21a" };
  drawUnit = function (ctx, unit, time, selected) {
    // V149: afundando na areia movediça: o corpo desce e é cortado na linha da areia
    if (typeof AreiaVisual !== "undefined" && AreiaVisual.corpo(ctx, unit, time, () => drawUnit(ctx, unit, time, selected))) return;
    // V150: névoa (meio transparente), gelo (azulado), veneno (esverdeado)
    if (typeof RebeliaoVisual !== "undefined" && RebeliaoVisual.corpo(ctx, unit, time, c => drawUnit(c, unit, time, c === ctx && selected))) return; // V153: fantasma
    if (typeof PocoesV150Visual !== "undefined" && PocoesV150Visual.corpo(ctx, unit, time, c => drawUnit(c, unit, time, c === ctx && selected))) return;
    const fury = unit._fury > time, haste = unit._haste > time;
    if (unit.team !== (globalThis.EQUIPE_LOCAL || "jogador") || (!fury && !haste)) return base(ctx, unit, time, selected);
    const [x, y] = project(unit.x, unit.y), g = POCOES.grow;
    ctx.save(); ctx.translate(x, y); ctx.scale(g, g); ctx.translate(-x, -y);
    base(ctx, unit, time, selected);
    try {
      if (!off) { off = document.createElement("canvas"); off.width = OW * RES; off.height = OH * RES; octx = off.getContext("2d"); }
      // silhueta do soldado, pintada na cor do efeito
      octx.setTransform(1, 0, 0, 1, 0, 0); octx.globalCompositeOperation = "source-over"; octx.clearRect(0, 0, off.width, off.height);
      octx.setTransform(RES, 0, 0, RES, (OX - x) * RES, (OY - y) * RES);
      base(octx, unit, time, false);
      octx.setTransform(1, 0, 0, 1, 0, 0); octx.globalCompositeOperation = "source-atop";
      octx.fillStyle = tint[fury ? "furia" : "celeridade"]; octx.fillRect(0, 0, off.width, off.height);
      octx.globalCompositeOperation = "source-over";
      octx.clearRect(0, (OY - 3) * RES, off.width, off.height); // sem tingir a sombra no chão
      const pulse = .5 + .5 * Math.sin(time * 7 + unit.id * .9);
      ctx.globalAlpha = .06 + .24 * pulse; // avermelhado (ou amarelado), não vermelho
      ctx.drawImage(off, x - OX, y - OY, OW, OH);
    } catch (e) { /* o véu é só enfeite */ }
    ctx.restore();
  };
  // barra de vida da Cura (desenhada por cima das tropas)
  Ganchos.camada(globalThis, "drawParticles", "pocoes:vida-cura", particles => function (ctx, view) {
    particles(ctx, view);
    try {
      const v = view?.village; if (!v) return;
      const t = v.time;
      for (const u of v.units) {
        if (u.dead || u.team !== (globalThis.EQUIPE_LOCAL || "jogador") || !(t - (u._inHeal ?? -9) < .4)) { if (u) u._hpShown = null; continue; }
        const ratio = clamp(u.hp / u.maxHp, 0, 1);
        u._hpShown = u._hpShown == null ? ratio : u._hpShown + (ratio - u._hpShown) * .18; // enche aos poucos
        const [ux, uy] = project(u.x, u.y), big = UNIT_TYPES[u.type]?.mounted, by = uy - (big ? 62 : 52);
        if (!view.effectVisible(ux, by, 30, 20)) continue;
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#1c1f15e8"; ctx.fillRect(ux - 15, by, 30, 6);
        ctx.fillStyle = "#2f5a2a"; ctx.fillRect(ux - 14, by + 1, 28, 4);
        ctx.fillStyle = "#7fe07a"; ctx.fillRect(ux - 14, by + 1, 28 * u._hpShown, 4);
        ctx.fillStyle = "#d8ffd0"; ctx.fillRect(ux - 14, by + 1, 28 * u._hpShown, 1);
        if (t - (u._healAt ?? -9) < .3) { // a cada cura, um "+" verde sobe da barra
          const k = (t - u._healAt) / .3; ctx.globalAlpha = 1 - k; ctx.fillStyle = "#c8ffb8";
          ctx.fillRect(ux + 17, by - 3 - k * 6, 2, 6); ctx.fillRect(ux + 15, by - 1 - k * 6, 6, 2); ctx.globalAlpha = 1;
        }
      }
    } catch (e) { /* camada visual */ }
  });
})();

"use strict";

// =========================================================
// Desenho: moinho com cata-vento, fazendas, muros e catapulta.
// =========================================================
const shadeMix = (a, b, t) => mix(a, b, clamp(t, 0, 1));

// Cilindro e cone sombreados (vistos em isométrico).
function cylinder(ctx, cx, cy, r, z0, z1, light, dark, segments = 18) {
  for (let i = 0; i < segments; i++) {
    const a0 = -Math.PI / 4 + i / segments * Math.PI, a1 = -Math.PI / 4 + (i + 1) / segments * Math.PI;
    const am = (a0 + a1) / 2;
    const t = (1 + (Math.cos(am) * -.7 + Math.sin(am) * .7)) / 2;
    const p0 = [cx + Math.cos(a0) * r, cy + Math.sin(a0) * r], p1 = [cx + Math.cos(a1) * r, cy + Math.sin(a1) * r];
    polygon(ctx, [project(...p0, z0), project(...p1, z0), project(...p1, z1), project(...p0, z1)], shadeMix(dark, light, t));
  }
  const top = [];
  for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI * 2; top.push(project(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z1)); }
  polygon(ctx, top, light);
}

function cone(ctx, cx, cy, r, z0, z1, light, dark, segments = 18) {
  const apex = project(cx, cy, z1);
  for (let i = 0; i < segments; i++) {
    const a0 = -Math.PI / 4 + i / segments * Math.PI, a1 = -Math.PI / 4 + (i + 1) / segments * Math.PI;
    const am = (a0 + a1) / 2;
    const t = (1 + (Math.cos(am) * -.7 + Math.sin(am) * .7)) / 2;
    polygon(ctx, [project(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r, z0), project(cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, z0), apex], shadeMix(dark, light, t));
  }
}

// Caixa orientada em qualquer direção (para trechos de muro, inclusive diagonais).
function orientedPrism(ctx, x0, y0, x1, y1, thick, z0, z1, palette, stroke) {
  const len = Math.hypot(x1 - x0, y1 - y0) || 1e-6;
  const ux = (x1 - x0) / len, uy = (y1 - y0) / len, nx = -uy * thick / 2, ny = ux * thick / 2;
  const a = [x0 + nx, y0 + ny], b = [x1 + nx, y1 + ny], c = [x1 - nx, y1 - ny], d = [x0 - nx, y0 - ny];
  const faces = [[a, b, [nx, ny]], [c, d, [-nx, -ny]], [b, c, [ux, uy]], [d, a, [-ux, -uy]]];
  for (const [p, q, n] of faces) {
    if (n[0] + n[1] <= 1e-6) continue;
    const color = Math.abs(n[1]) >= Math.abs(n[0]) ? palette[0] : palette[1];
    polygon(ctx, [project(...p, z0), project(...q, z0), project(...q, z1), project(...p, z1)], color, stroke, .8);
  }
  polygon(ctx, [project(...a, z1), project(...b, z1), project(...c, z1), project(...d, z1)], palette[2], stroke, .8);
}

// ---------- Moinho (2×2) ----------
function drawMill(ctx, b, ghost = null) {
  const { x, y } = b;
  const p = ghost ? 1 : b.progress;
  const done = ghost || b.done;
  const cx = x + 1, cy = y + 1;
  if (ghost) {
    const ok = ghost === "ok";
    polygon(ctx, diamond(x, y, 2), ok ? "#9fe08a55" : "#ff7a6655", ok ? "#c9f7a8" : "#ff9c88", 2);
    ctx.globalAlpha = .62;
  } else {
    oval(ctx, ...project(cx + .25, cy + .1), 44, 16, "#41452b58");
  }
  if (!done) {
    polygon(ctx, diamond(x + .08, y + .08, 1.84), "#9b8458", "#6d5a3b", 1.5);
    for (const [sx, sy] of [[x + .15, y + .15], [x + 1.85, y + .15], [x + 1.85, y + 1.85], [x + .15, y + 1.85]]) line(ctx, [project(sx, sy), project(sx, sy, 10)], "#5e4a32", 2.2);
  }
  const bodyH = 40;
  const h = done ? bodyH : bodyH * clamp(p / .75, 0, 1);
  if (h > 0) {
    cylinder(ctx, cx, cy, .74, 0, 5, "#b7ab88", "#706a55");
    cylinder(ctx, cx, cy, .62, 5, h, "#eadcb8", "#a8966f");
    // vigas de madeira na fachada
    for (const a of [.1, .75, 1.4, 2.05]) {
      const px = cx + Math.cos(a) * .62, py = cy + Math.sin(a) * .62;
      if (Math.cos(a) + Math.sin(a) > 0) line(ctx, [project(px, py, 5), project(px, py, h)], "#7a5a36", 1.6);
    }
    if (done) {
      polygon(ctx, [project(cx - .12, cy + .6, 5), project(cx + .22, cy + .52, 5), project(cx + .22, cy + .52, 17), project(cx + .05, cy + .56, 20), project(cx - .12, cy + .6, 17)], "#5a3d24", "#2e1f10", 1);
      const [wx, wy] = project(cx + .55, cy + .3, 28);
      ctx.fillStyle = "#3a2a1a"; ctx.fillRect(wx - 1.6, wy - 3, 3.2, 5);
    }
  }
  if (done || p > .75) {
    const roofP = done ? 1 : clamp((p - .75) / .25, 0, 1);
    cone(ctx, cx, cy, .78, bodyH, bodyH + 26 * roofP, "#c96a4c", "#7a3a28");
  }
  if (done) {
    // Cata-vento: quatro pás de lona com treliça girando em volta do eixo.
    const time = ghost ? 0 : (b.spin ?? 0);
    const hub = [cx + .18, cy + .72, bodyH + 6];
    const [hx, hy] = project(...hub);
    for (let k = 0; k < 4; k++) {
      const a = time + k * Math.PI / 2;
      const tip = (r, off = 0) => project(hub[0] + Math.cos(a + off) * r * .95, hub[1] + Math.cos(a + off) * r * -.18, hub[2] + Math.sin(a + off) * r * 32);
      const s0 = tip(.18), s1 = tip(1), c0 = tip(.3, .22), c1 = tip(1, .2);
      polygon(ctx, [tip(.3), tip(1), c1, c0], "#efe3c4e8", "#7a6a4a", .8);
      for (const r of [.5, .7, .9]) line(ctx, [tip(r), tip(r, .2)], "#8a7a5a", .7);
      line(ctx, [[hx, hy], s1], "#5a3d24", 2.2);
      line(ctx, [s0, s1], "#7a5a36", 1);
      void c0;
    }
    oval(ctx, hx, hy, 2.6, 2.6, "#4a3420", "#1f150b", .8);
  }
  ctx.globalAlpha = 1;
  const top = diamond(x, y, 2, 2, 78);
  return [project(x, y + 2), top[3], top[0], top[1], project(x + 2, y), project(x + 2, y + 2)];
}

// ---------- Fazenda (3×3, chão) ----------
function drawFarm(ctx, b, ghost = null, time = 0) {
  const { x, y } = b;
  const done = ghost || b.done;
  const p = ghost ? 1 : b.progress;
  if (ghost) {
    const ok = ghost === "ok";
    polygon(ctx, diamond(x, y, 3), ok ? "#9fe08a55" : "#ff7a6655", ok ? "#c9f7a8" : "#ff9c88", 2);
    ctx.globalAlpha = .7;
  }
  // terra arada (vai sendo preparada durante a obra)
  polygon(ctx, diamond(x + .04, y + .04, 2.92), done ? "#7a5c3a" : "#8f7650", "#5c4528", 1.2);
  const rows = 6;
  const tilled = done ? rows : Math.floor(p * rows);
  for (let r = 0; r < rows; r++) {
    const ry = y + .27 + r * .49;
    if (r < tilled) {
      polygon(ctx, [project(x + .1, ry - .12), project(x + 2.9, ry - .12), project(x + 2.9, ry + .12), project(x + .1, ry + .12)], "#694c2e");
      line(ctx, [project(x + .1, ry + .12), project(x + 2.9, ry + .12)], "#8d6e48", 1);
    }
  }
  if (!done) {
    for (const [sx, sy] of [[x + .08, y + .08], [x + 2.92, y + .08], [x + 2.92, y + 2.92], [x + .08, y + 2.92]]) line(ctx, [project(sx, sy), project(sx, sy, 8)], "#5e4a32", 2);
    ctx.globalAlpha = 1;
    return diamond(x, y, 3);
  }
  const growth = ghost ? 1 : b.growth;
  const food = ghost ? BUILDINGS.fazenda.food : b.food;
  const harvested = ghost ? 0 : b.exhausted ? 1 : growth < 1 ? 0 : 1 - food / BUILDINGS.fazenda.food;
  const plantsPerRow = 10;
  const total = rows * plantsPerRow;
  const cut = Math.floor(harvested * total);
  const ripe = growth >= 1;
  const stalk = growth < .15 ? "#9fc25a" : shadeMix("#6f9a3a", "#d9b44a", (growth - .5) / .5);
  for (let r = 0; r < rows; r++) {
    for (let k = plantsPerRow - 1; k >= 0; k--) {
      // a colheita começa pela fileira dos fundos e avança para a frente
      const i = r * plantsPerRow + (plantsPerRow - 1 - k);
      const px = x + .22 + k * .284 + (hash(x * 13 + k, y * 7 + r) - .5) * .06;
      const py = y + .27 + r * .49;
      const [sx, sy] = project(px, py);
      if (i < cut) {
        line(ctx, [[sx, sy], [sx - .5, sy - 2]], "#b8964e", 1);
        line(ctx, [[sx + 1.5, sy], [sx + 2, sy - 1.6]], "#b8964e", 1);
        continue;
      }
      if (growth < .08) { oval(ctx, sx, sy - .5, 1.1, .6, "#a4c26a"); continue; }
      const h = 2 + growth * 12;
      const sway = Math.sin(time * 1.8 + px * 2.3 + py * 1.7) * growth * 1.8;
      for (const off of [-1.4, 0, 1.4]) {
        line(ctx, [[sx + off, sy], [sx + off * .6 + sway, sy - h + Math.abs(off) * .8]], stalk, 1.1);
      }
      if (growth > .55) {
        const head = ripe ? "#e9c35a" : shadeMix("#9fbf5a", "#e2bc56", (growth - .55) / .45);
        oval(ctx, sx + sway, sy - h - 1.5, 1.4, 3, head, ripe ? "#a8822f" : null, .6);
      } else {
        oval(ctx, sx - 2 + sway * .5, sy - h * .6, 1.8, .8, "#7fae4a");
        oval(ctx, sx + 2 + sway * .5, sy - h * .7, 1.8, .8, "#7fae4a");
      }
    }
  }
  if (!ghost) {
    // espantalho no canto
    const [ex, ey] = project(x + .3, y + 2.75);
    line(ctx, [[ex, ey], [ex, ey - 22]], "#6b4f30", 1.8);
    line(ctx, [[ex - 7, ey - 15], [ex + 7, ey - 16]], "#6b4f30", 1.6);
    polygon(ctx, [[ex - 4, ey - 17], [ex + 4, ey - 17], [ex + 5, ey - 8], [ex - 5, ey - 8]], "#a14a3a", "#4a2018", .8);
    oval(ctx, ex, ey - 20, 3.2, 3.4, "#d8c08a", "#6b5530", .7);
    polygon(ctx, [[ex - 6, ey - 22], [ex + 6, ey - 22.5], [ex + 2, ey - 24], [ex, ey - 28], [ex - 2, ey - 24]], "#c9a45a", "#6b5222", .7);
    line(ctx, [[ex - 7, ey - 15], [ex - 9, ey - 13]], "#e0c070", 1);
    line(ctx, [[ex + 7, ey - 16], [ex + 9, ey - 14]], "#e0c070", 1);
  }
  ctx.globalAlpha = 1;
  return diamond(x, y, 3);
}

// ---------- Muros com conexão automática ----------
const WALL_DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];
let wallGhostTiles = null;

function wallLinks(kind, x, y) {
  const same = (xx, yy) => {
    const b = village.buildingAt(xx, yy);
    if (b && b.kind === kind) return true;
    return Boolean(wallGhostTiles && wallGhostTiles.has(xx + "," + yy));
  };
  const links = [];
  for (const [dx, dy] of WALL_DIRS) {
    if (!same(x + dx, y + dy)) continue;
    // diagonal só quando não há canto ortogonal fazendo a ligação
    if (dx && dy && (same(x + dx, y) || same(x, y + dy))) continue;
    links.push([dx, dy]);
  }
  return links;
}

function drawWall(ctx, b, ghost = null) {
  const { x, y, kind } = b;
  const stone = kind === "muralha";
  const p = ghost ? 1 : b.progress;
  const done = ghost || b.done;
  const full = stone ? 24 : 20;
  const h = done ? full : 3 + (full - 3) * p;
  const cx = x + .5, cy = y + .5;
  const links = wallLinks(kind, x, y);
  if (ghost) {
    const ok = ghost === "ok";
    polygon(ctx, diamond(x, y, 1), ok ? "#9fe08a55" : "#ff7a6655", ok ? "#c9f7a8" : "#ff9c88", 1.4);
    ctx.globalAlpha = .7;
  } else if (!done && p <= 0) {
    polygon(ctx, diamond(x + .15, y + .15, .7), "#9b845888", "#6d5a3b", 1);
  }
  const straight = links.length === 2 && links[0][0] === -links[1][0] && links[0][1] === -links[1][1];
  const pillar = !straight;
  const order = [...links].sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]));
  const back = order.filter(([dx, dy]) => dx + dy < 0), front = order.filter(([dx, dy]) => dx + dy >= 0);
  const segment = ([dx, dy]) => {
    const ex = cx + dx * .5, ey = cy + dy * .5;
    if (stone) {
      orientedPrism(ctx, cx, cy, ex, ey, .42, 0, h, ["#a8a08a", "#827b68", "#c6bea6"], "#4e4a3e");
      if (done) {
        const len = Math.hypot(dx, dy) * .5;
        for (const t of [.22, .62]) {
          const mx = cx + dx * .5 * t / 1, my = cy + dy * .5 * t / 1;
          const ux = dx / Math.hypot(dx, dy), uy = dy / Math.hypot(dx, dy);
          const s = .07 / len * len;
          orientedPrism(ctx, mx - ux * s, my - uy * s, mx + ux * s, my + uy * s, .42, h, h + 5, ["#a8a08a", "#827b68", "#d0c8b0"], "#4e4a3e");
        }
      }
    } else {
      const len = Math.hypot(dx, dy);
      const n = Math.round(len * 4.6);
      const nx = -dy / len * .1, ny = dx / len * .1;
      for (let i = n; i >= 1; i--) {
        const t = i / n * .5;
        // troncos alternados em duas fileiras: o muro tem espessura em qualquer direção
        const side = i % 2 ? 1 : -1;
        const px = cx + dx * t + nx * side, py = cy + dy * t + ny * side;
        const jitter = hash(Math.round(px * 10), Math.round(py * 10)) * 4;
        const base = project(px, py), topZ = h + jitter - 2;
        const top = project(px, py, topZ);
        line(ctx, [base, top], ["#8a6238", "#7a5432", "#9a7148"][i % 3], 4.4);
        line(ctx, [[base[0] - 1.2, base[1]], [top[0] - 1.2, top[1]]], "#b08a5a", .9);
        if (done) polygon(ctx, [[top[0] - 2.2, top[1]], [top[0], top[1] - 4], [top[0] + 2.2, top[1]]], "#c9a46b", "#5a3e22", .6);
      }
      if (h > 9) line(ctx, [project(cx, cy, 8), project(cx + dx * .5, cy + dy * .5, 8)], "#4a3420", 1.4);
    }
  };
  for (const l of back) segment(l);
  // pilar central: maior nas pontas, curvas e cruzamentos
  if (stone) {
    const r = pillar ? .3 : .21;
    orientedPrism(ctx, cx - r, cy, cx + r, cy, r * 2, 0, h + (pillar && done ? 6 : 0), ["#b0a892", "#8a836f", "#d0c8b0"], "#4e4a3e");
    if (pillar && done) {
      for (const [ox, oy] of [[-r, -r], [r, -r], [r, r], [-r, r]]) orientedPrism(ctx, cx + ox - .05, cy + oy, cx + ox + .05, cy + oy, .1, h + 6, h + 10, ["#b0a892", "#8a836f", "#d8d0b8"], "#4e4a3e");
    }
  } else {
    const base = project(cx, cy), top = project(cx, cy, h + (pillar ? 4 : 1));
    line(ctx, [base, top], "#6e4a2a", pillar ? 6 : 4.6);
    if (done) polygon(ctx, [[top[0] - 2.8, top[1]], [top[0], top[1] - 5], [top[0] + 2.8, top[1]]], "#c9a46b", "#5a3e22", .6);
  }
  for (const l of front) segment(l);
  if (!links.length && !done) { /* trecho isolado ainda em obra: só o pilar */ }
  ctx.globalAlpha = 1;
  const t = h + 10;
  return [project(x, y + 1), project(x, y + 1, t), project(x, y, t), project(x + 1, y, t), project(x + 1, y), project(x + 1, y + 1)];
}

// ---------- Catapulta ----------
function drawCatapult(ctx, unit, time, opts = {}) {
  const a = unit.anim;
  // braço: repouso inclinado para trás; dispara para a frente e é rearmado devagar
  const rest = -1.85, stop = .25;
  const ang = a < .22 ? rest + (stop - rest) * ease(a / .22) : a < 1 ? stop : a < 4.5 ? stop + (rest - stop) * ease((a - 1) / 3.5) : rest;
  ctx.save(); ctx.translate(-13, 1); ctx.scale(.85, .85);
  drawHuman(ctx, { ...unit, type: "artilheiro" }, time, { moving: opts.moving, anim: 9 });
  ctx.restore();
  // estrutura
  polygon(ctx, [[-11, -4], [11, -6], [11, -2], [-11, 0]], "#7a5432", "#2e1d10", 1);
  line(ctx, [[-2, -5], [0, -16]], "#6b4a2a", 2.6);
  line(ctx, [[3, -5], [1, -16]], "#5a3d24", 2.6);
  line(ctx, [[-1, -16], [3, -17]], "#4a3018", 2.4);
  oval(ctx, 1, -9, 2.6, 2, "#3b2a18", "#1a120b", .7);
  // braço com a colher
  const pivot = [1, -9];
  const dir = [Math.sin(ang), -Math.cos(ang)];
  const end = [pivot[0] + dir[0] * 17, pivot[1] + dir[1] * 17];
  line(ctx, [pivot, end], "#8a6238", 2.4);
  oval(ctx, end[0], end[1], 3.2, 2.2, "#5a3d24", "#2e1d10", .8);
  const loaded = a > 4.4 || a > 90;
  if (loaded) oval(ctx, end[0], end[1] - 1.6, 2.4, 2.2, "#8d8a82", "#3a3836", .7);
  // rodas
  for (const wx of [-7, 7]) {
    oval(ctx, wx, -2, 4.2, 4.2, "#6e4a2a", "#2e1d10", 1.2);
    for (let k = 0; k < 4; k++) {
      const s = unit.step * .7 + k * Math.PI / 2;
      line(ctx, [[wx, -2], [wx + Math.cos(s) * 3.4, -2 + Math.sin(s) * 3.4]], "#3a2414", 1);
    }
  }
}

// ---------- Integração com os desenhos existentes ----------
// V103: ganchos por tipo de prédio (antes: remendo em drawStructure)
Ganchos.tipo(globalThis, "drawStructure", "economia-visual:moinho", "moinho", (ctx, b, ghost) => drawMill(ctx, b, ghost));
Ganchos.tipo(globalThis, "drawStructure", "economia-visual:fazenda", "fazenda", (ctx, b, ghost) => drawFarm(ctx, b, ghost, village.time));
Ganchos.tipo(globalThis, "drawStructure", "economia-visual:muralhas", kind => Boolean(BUILDINGS[kind] && BUILDINGS[kind].wall), (ctx, b, ghost) => drawWall(ctx, b, ghost));

const baseUnitDraw = drawUnit;
drawUnit = function (ctx, unit, time, selected) {
  if (unit.type !== "catapulta") return baseUnitDraw(ctx, unit, time, selected);
  const [x, y] = project(unit.x, unit.y);
  const moving = Math.hypot(unit.vx, unit.vy) > .05 && (unit.route.length || unit.goal);
  oval(ctx, x + 2, y + 1, 17, 6, "#3a472aa8");
  if (selected) oval(ctx, x, y, 19, 9, "#7fb0ff22", "#b9d4ff", 1.8);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(unit.face, 1);
  if (time - unit.hitAt < .12) ctx.filter = "brightness(1.8) saturate(.4)";
  drawCatapult(ctx, unit, time, { moving });
  ctx.restore();
  // V62: sem barra de vida na catapulta.
};

const baseCorpse = drawCorpse;
drawCorpse = function (ctx, corpse, time) {
  if (corpse.kind !== "catapulta") return baseCorpse(ctx, corpse, time);
  const [x, y] = project(corpse.x, corpse.y);
  ctx.save();
  ctx.globalAlpha = time - corpse.time > 30 ? clamp(1 - (time - corpse.time - 30) / 10, 0, 1) : 1;
  ctx.translate(x, y); ctx.scale(corpse.face, 1); ctx.rotate(.25 * ease(clamp((time - corpse.time) / .5, 0, 1)));
  paintLocalUnitFilter(ctx,"brightness(.55)",target=>drawCatapult(target, { id: 0, step: 0, anim: 9, team: corpse.team }, 0, {}));
  ctx.restore();
};

// Pedra, poeira e projéteis compartilham o compositor otimizado de combate-visual.js.

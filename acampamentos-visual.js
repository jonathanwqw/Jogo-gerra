"use strict";
// =========================================================
// V20 — Desenho da Madeireira e da Pedreira (2×2): galpão aberto do AoE,
// com toras/serra (madeira) ou blocos/carrinho de mina (pedra).
// =========================================================
function drawLog(ctx, x, y, z, len, r, angle = 0) {
  // tora deitada ao longo de x: corpo + ponta com anéis
  const a = project(x, y, z + r), b = project(x + len, y, z + r);
  line(ctx, [a, b], "#6e4a2a", r * 2.1);
  line(ctx, [[a[0], a[1] - r * .6], [b[0], b[1] - r * .6]], "#8a6238", r * .7);
  oval(ctx, b[0], b[1], r * .9, r, "#d9b27a", "#5e4126", .8);
  oval(ctx, b[0], b[1], r * .5, r * .55, null, "#a8834e", .7);
  void angle;
}

function drawCamp(ctx, b, ghost = null) {
  const { x, y } = b;
  const wood = b.kind === "madeireira";
  const p = ghost ? 1 : b.progress;
  const done = ghost || b.done;
  const [cx, cy] = project(x + 1, y + 1);
  if (ghost) {
    const ok = ghost === "ok";
    polygon(ctx, diamond(x, y, 2), ok ? "#9fe08a55" : "#ff7a6655", ok ? "#c9f7a8" : "#ff9c88", 2);
    ctx.globalAlpha = .62;
  } else {
    oval(ctx, cx + 8, cy + 7, 58, 21, "#41452b58");
  }
  if (!done) {
    polygon(ctx, diamond(x + .06, y + .06, 1.88), "#9b8458", "#6d5a3b", 1.5);
    for (const [sx, sy] of [[x + .12, y + .12], [x + 1.88, y + .12], [x + 1.88, y + 1.88], [x + .12, y + 1.88]]) line(ctx, [project(sx, sy), project(sx, sy, 9)], "#5e4a32", 2.2);
  }
  // piso de tábuas
  if (p > 0) prism(ctx, x + .08, y + .08, 1.84, 1.84, 0, done ? 3 : 3 * Math.min(1, p / .15), ["#8a6a42", "#6b5030", "#a8845a"], "#3a2814");
  const postH = 24, postP = done ? 1 : clamp((p - .1) / .5, 0, 1), h = 3 + (postH - 3) * postP;
  // parede dos fundos (meia altura) e postes nos cantos
  if (postP > 0) {
    prism(ctx, x + .12, y + .12, 1.76, .14, 3, 3 + (h - 3) * .55, ["#9a7448", "#77583a", "#b48d5c"], "#4a3420");
    prism(ctx, x + .12, y + .12, .14, 1.76, 3, 3 + (h - 3) * .55, ["#9a7448", "#77583a", "#b48d5c"], "#4a3420");
  }
  // conteúdo do galpão (embaixo do telhado)
  if (done) {
    if (wood) {
      // pilha de toras: 3 em baixo, 2 no meio, 1 em cima
      const rows = [[0, 3], [1, 2], [2, 1]];
      for (const [row, n] of rows) for (let i = 0; i < n; i++) drawLog(ctx, x + .2, y + .95 + i * .3 + row * .15, 3 + row * 5.5, 1.05, 3);
    } else {
      // blocos de pedra cortados empilhados
      const blocks = [[.25, .95, 0], [.65, .95, 0], [.25, 1.35, 0], [.65, 1.35, 0], [.45, 1.15, 6], [.85, 1.15, 0], [.45, 1.1, 12]];
      for (const [bx, by, bz] of blocks) prism(ctx, x + bx, y + by, .34, .34, 3 + bz, 9 + bz, ["#b7b3a6", "#8d897d", "#d2cec1"], "#55524a");
    }
  }
  if (postP > 0) {
    for (const [px, py] of [[.14, .14], [1.86, .14], [1.86, 1.1], [.14, 1.1]]) {
      line(ctx, [project(x + px, y + py, 3), project(x + px, y + py, h)], "#5e4329", 3);
      line(ctx, [project(x + px - .02, y + py, 3), project(x + px - .02, y + py, h)], "#8a6238", 1);
    }
  }
  // telhado de uma água inclinado para a frente
  const roofP = done ? 1 : clamp((p - .55) / .45, 0, 1);
  if (roofP > 0) {
    // galpão aberto: o telhado cobre só a metade de trás; a pilha fica à vista na frente
    const back = postH + 9, front = postH + 1, depth = 1.18;
    const pts = [project(x + .02, y + .02, back), project(x + 1.98, y + .02, back), project(x + 1.98, y + depth, front), project(x + .02, y + depth, front)];
    if (done) {
      const top = wood ? "#9a6a3e" : "#6e7680", dark = wood ? "#6e4a2a" : "#4a5158";
      polygon(ctx, pts, top, dark, 1.4);
      polygon(ctx, [pts[1], pts[2], project(x + 1.98, y + depth, front - 3), project(x + 1.98, y + .02, back - 3)], dark);
      polygon(ctx, [pts[3], pts[2], project(x + 1.98, y + depth, front - 3), project(x + .02, y + depth, front - 3)], wood ? "#7a5432" : "#555d66");
      // tábuas/telhas do telhado
      for (let i = 1; i < 6; i++) {
        const t = i / 6;
        line(ctx, [project(x + .02, y + .02 + (depth - .02) * t, back - (back - front) * t), project(x + 1.98, y + .02 + (depth - .02) * t, back - (back - front) * t)], wood ? "#7a5432aa" : "#4a5158aa", .9);
      }
      if (wood) for (let i = 1; i < 5; i++) line(ctx, [project(x + .02 + .39 * i, y + .02, back), project(x + .02 + .39 * i, y + depth, front)], "#7a5432", .7);
      line(ctx, [pts[3], pts[2], pts[1]], wood ? "#c9965a" : "#9aa3ab", 1.6);
    } else {
      const count = Math.max(1, Math.round(roofP * 6));
      for (let i = 0; i <= count; i++) {
        const rx = x + .02 + i / 6 * 1.96;
        line(ctx, [project(rx, y + .02, back), project(rx, y + depth, front)], "#8a6440", 1.5);
      }
    }
  }
  // quintal na frente
  if (done && !ghost) {
    const [fx, fy] = project(x + 1.6, y + 2.15);
    if (wood) {
      // cavalete com serra
      line(ctx, [[fx - 8, fy], [fx - 3, fy - 9]], "#6b4f30", 1.6); line(ctx, [[fx - 3, fy], [fx - 8, fy - 9]], "#6b4f30", 1.6);
      line(ctx, [[fx + 4, fy - 2], [fx + 9, fy - 11]], "#6b4f30", 1.6); line(ctx, [[fx + 9, fy - 2], [fx + 4, fy - 11]], "#6b4f30", 1.6);
      line(ctx, [[fx - 7, fy - 8], [fx + 8, fy - 10]], "#8a6238", 3.2);
      polygon(ctx, [[fx - 2, fy - 12], [fx + 7, fy - 13.5], [fx + 7, fy - 15.5], [fx - 2, fy - 14]], "#c7ccd0", "#5d6266", .6);
      // toco com machado
      const [tx, ty] = project(x + .35, y + 2.2);
      oval(ctx, tx, ty - 4, 4.6, 2.2, "#d9b27a", "#5e4126", .8);
      polygon(ctx, [[tx - 4.6, ty - 4], [tx + 4.6, ty - 4], [tx + 4.6, ty], [tx - 4.6, ty]], "#7a5432", null);
      oval(ctx, tx, ty, 4.6, 2.2, "#7a5432");
      line(ctx, [[tx + 1, ty - 5], [tx + 6, ty - 14]], "#8a6238", 1.6);
      polygon(ctx, [[tx - 1.5, ty - 6], [tx + 3, ty - 4.5], [tx + 1.5, ty - 8]], "#c7ccd0", "#5d6266", .6);
    } else {
      // carrinho de mina com pedras
      polygon(ctx, [[fx - 9, fy - 9], [fx + 7, fy - 11], [fx + 6, fy - 3], [fx - 8, fy - 1.5]], "#6b4f30", "#2e1f10", .9);
      for (const [dx, dy] of [[-5, -11], [-1, -12.5], [3, -12], [0, -14]]) oval(ctx, fx + dx, fy + dy, 2.6, 2, "#a8a497", "#55524a", .7);
      for (const wx of [-6, 4]) { oval(ctx, fx + wx, fy - 1, 2.3, 2.3, "#3a3d40", "#16181a", .7); }
      // picareta encostada
      const [kx, ky] = project(x + .3, y + 2.15);
      line(ctx, [[kx, ky], [kx + 4, ky - 15]], "#8a6238", 1.6);
      ctx.beginPath(); ctx.moveTo(kx - 3, ky - 13); ctx.quadraticCurveTo(kx + 4, ky - 19, kx + 11, ky - 13);
      ctx.strokeStyle = "#9aa0a3"; ctx.lineWidth = 2; ctx.stroke();
    }
  }
  if (!done && p < 1) {
    for (const [sx, sy] of [[x - .02, y + 2.02], [x + 2.02, y + 2.02], [x + 2.02, y - .02]]) line(ctx, [project(sx, sy), project(sx, sy, 30)], "#8c6b46", 1.5);
    line(ctx, [project(x - .02, y + 2.02, 14), project(x + 2.02, y + 2.02, 14), project(x + 2.02, y - .02, 14)], "#8c6b46", 1.3);
  }
  ctx.globalAlpha = 1;
  const top = diamond(x, y, 2, 2, 38);
  return [project(x, y + 2), top[3], top[0], top[1], project(x + 2, y), project(x + 2, y + 2)];
}

Ganchos.tipo(globalThis, "drawStructure", "acampamentos-visual:postos", ["madeireira", "pedreira"], (ctx, b, ghost) => drawCamp(ctx, b, ghost)); // V103: gancho

"use strict";
// =========================================================
// Aldeia CC — V89: desenho da Mina e ícone de entrega dos carregadores
// - Mina: o mesmo galpão aberto da Madeireira/Pedreira (piso de tábuas, postes,
//   telhado de uma água), com pedras de minério de ouro embaixo do telhado e, no
//   quintal, a boca da mina escorada com madeira e um carrinho com ouro.
// - Carregadores: um ícone só (caixote na cor do recurso) acima do trio enquanto
//   leva a carga do posto ao Centro.
// =========================================================
function drawMine(ctx, b, ghost = null) {
  // mesma estrutura do galpão da Madeireira/Pedreira (drawCamp), com conteúdo de mina
  const { x, y } = b, p = ghost ? 1 : b.progress, done = ghost || b.done;
  const [cx, cy] = project(x + 1, y + 1);
  if (ghost) {
    const ok = ghost === "ok";
    polygon(ctx, diamond(x, y, 2), ok ? "#9fe08a55" : "#ff7a6655", ok ? "#c9f7a8" : "#ff9c88", 2);
    ctx.globalAlpha = .62;
  } else oval(ctx, cx + 8, cy + 7, 58, 21, "#41452b58");
  if (!done) {
    polygon(ctx, diamond(x + .06, y + .06, 1.88), "#9b8458", "#6d5a3b", 1.5);
    for (const [sx, sy] of [[x + .12, y + .12], [x + 1.88, y + .12], [x + 1.88, y + 1.88], [x + .12, y + 1.88]]) line(ctx, [project(sx, sy), project(sx, sy, 9)], "#5e4a32", 2.2);
  }
  // piso de tábuas
  if (p > 0) prism(ctx, x + .08, y + .08, 1.84, 1.84, 0, done ? 3 : 3 * Math.min(1, p / .15), ["#8a6a42", "#6b5030", "#a8845a"], "#3a2814");
  const postH = 24, postP = done ? 1 : clamp((p - .1) / .5, 0, 1), h = 3 + (postH - 3) * postP;
  // parede dos fundos em pedra escura (encosta da mina) e postes
  if (postP > 0) {
    prism(ctx, x + .12, y + .12, 1.76, .16, 3, 3 + (h - 3) * .62, ["#6d655a", "#544d44", "#857c6f"], "#2e2a25");
    prism(ctx, x + .12, y + .12, .16, 1.76, 3, 3 + (h - 3) * .62, ["#6d655a", "#544d44", "#857c6f"], "#2e2a25");
  }
  if (done) {
    // minério de ouro empilhado embaixo do telhado
    const ore = [[.3, .95, 0], [.68, .95, 0], [.3, 1.35, 0], [.68, 1.35, 0], [.48, 1.15, 6], [1.05, 1.0, 0]];
    for (const [ox, oy, oz] of ore) {
      const [px, py] = project(x + ox, y + oy, 3 + oz);
      oval(ctx, px, py - 4, 6.4, 4.8, "#8d7a52", "#4f4128", .8);
      ctx.fillStyle = "#f3cf5a"; for (const [dx, dy] of [[-2.5, -6], [1.5, -4.5], [-.5, -2.5]]) ctx.fillRect(px + dx, py + dy, 2.6, 2.6);
    }
  }
  if (postP > 0) for (const [px, py] of [[.14, .14], [1.86, .14], [1.86, 1.1], [.14, 1.1]]) {
    line(ctx, [project(x + px, y + py, 3), project(x + px, y + py, h)], "#5e4329", 3);
    line(ctx, [project(x + px - .02, y + py, 3), project(x + px - .02, y + py, h)], "#8a6238", 1);
  }
  const roofP = done ? 1 : clamp((p - .55) / .45, 0, 1);
  if (roofP > 0) {
    const back = postH + 9, front = postH + 1, depth = 1.18;
    const pts = [project(x + .02, y + .02, back), project(x + 1.98, y + .02, back), project(x + 1.98, y + depth, front), project(x + .02, y + depth, front)];
    if (done) {
      polygon(ctx, pts, "#6e5236", "#3e2c1a", 1.4);
      polygon(ctx, [pts[1], pts[2], project(x + 1.98, y + depth, front - 3), project(x + 1.98, y + .02, back - 3)], "#3e2c1a");
      polygon(ctx, [pts[3], pts[2], project(x + 1.98, y + depth, front - 3), project(x + .02, y + depth, front - 3)], "#553f28");
      for (let i = 1; i < 6; i++) { const t = i / 6; line(ctx, [project(x + .02, y + .02 + (depth - .02) * t, back - (back - front) * t), project(x + 1.98, y + .02 + (depth - .02) * t, back - (back - front) * t)], "#3e2c1aaa", .9); }
      line(ctx, [pts[3], pts[2], pts[1]], "#b48d5c", 1.6);
      // lampião pendurado na frente do telhado
      const [lx, ly] = project(x + 1.6, y + depth, front - 3);
      line(ctx, [[lx, ly], [lx, ly + 4]], "#2a2622", .8); oval(ctx, lx, ly + 6.5, 2.3, 2.8, "#ffd27a", "#6b4a2a", .7);
    } else {
      const count = Math.max(1, Math.round(roofP * 6));
      for (let i = 0; i <= count; i++) { const rx = x + .02 + i / 6 * 1.96; line(ctx, [project(rx, y + .02, back), project(rx, y + depth, front)], "#8a6440", 1.5); }
    }
  }
  // quintal (lado da câmera): boca da mina num monte de terra escorado, trilho e carrinho com ouro
  if (done && !ghost) {
    const [mx, my] = project(x + .55, y + 2.05);
    ctx.beginPath(); ctx.ellipse(mx, my, 19, 12, 0, Math.PI, 0); ctx.closePath(); ctx.fillStyle = "#7d6646"; ctx.fill(); ctx.strokeStyle = "#4b3a24"; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(mx - 5, my - 6, 9, 5, -.2, Math.PI, 0); ctx.fillStyle = "#8d7552"; ctx.fill();
    polygon(ctx, [[mx - 6, my], [mx - 6, my - 10], [mx + 6, my - 10], [mx + 6, my]], "#14100c");
    line(ctx, [[mx - 7, my + .5], [mx - 7, my - 11.5]], "#6b4a2a", 2.4); line(ctx, [[mx + 7, my + .5], [mx + 7, my - 11.5]], "#6b4a2a", 2.4);
    line(ctx, [[mx - 9, my - 11.5], [mx + 9, my - 11.5]], "#8a6238", 2.8); line(ctx, [[mx - 9, my - 12.6], [mx + 9, my - 12.6]], "#b48d5c", .8);
    // trilho saindo da boca até o carrinho
    const [fx, fy] = project(x + 1.5, y + 2.15);
    line(ctx, [[mx + 3, my + 1], [fx - 4, fy + 1]], "#5a5e62", 1.2); line(ctx, [[mx + 3, my + 4], [fx - 4, fy + 4]], "#5a5e62", 1.2);
    for (let i = 1; i < 4; i++) { const t = i / 4, rx = mx + 3 + (fx - 4 - mx - 3) * t, ry = my + 1 + (fy - my) * t; line(ctx, [[rx, ry - .5], [rx, ry + 4.5]], "#5e4329", 1.2); }
    polygon(ctx, [[fx - 9, fy - 9], [fx + 7, fy - 11], [fx + 6, fy - 3], [fx - 8, fy - 1.5]], "#6b4f30", "#2e1f10", .9);
    for (const [dx, dy] of [[-5, -11], [-1, -12.5], [3, -12], [0, -14]]) oval(ctx, fx + dx, fy + dy, 2.6, 2, "#f0c845", "#8a6a1e", .7);
    for (const wx of [-6, 4]) oval(ctx, fx + wx, fy - 1, 2.3, 2.3, "#3a3d40", "#16181a", .7);
  }
  if (!done && p < 1) {
    for (const [sx, sy] of [[x - .02, y + 2.02], [x + 2.02, y + 2.02], [x + 2.02, y - .02]]) line(ctx, [project(sx, sy), project(sx, sy, 30)], "#8c6b46", 1.5);
    line(ctx, [project(x - .02, y + 2.02, 14), project(x + 2.02, y + 2.02, 14), project(x + 2.02, y - .02, 14)], "#8c6b46", 1.3);
  }
  ctx.globalAlpha = 1;
  const top = diamond(x, y, 2, 2, 38);
  return [project(x, y + 2), top[3], top[0], top[1], project(x + 2, y), project(x + 2, y + 2)];
}

// ícone de entrega: caixote em pixel com faixa na cor do recurso e seta para o Centro
function drawDeliveryIcon(ctx, sx, sy, type, t) {
  const A = 1.6, bob = Math.round(Math.sin(t * 4) * 1.5);
  const px = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(sx + x * A), Math.round(sy + bob + y * A), Math.ceil(w * A), Math.ceil(h * A)); };
  const col = RESOURCE[type]?.color || "#e8c35a";
  px(-6, -5, 12, 11, "#1d1410");          // contorno
  px(-5, -4, 10, 9, "#a8834e");           // madeira do caixote
  px(-5, -4, 10, 1, "#c99b5c"); px(-5, 0, 10, 1, "#6e4a2a");
  px(-4, -3, 8, 3, col);                  // carga (cor do recurso)
  px(-1, -6, 2, 2, "#1d1410"); px(-1, -7, 2, 1, "#fff4dc"); // alça
  px(-5, 1, 10, 3, "#8a6238"); px(-4, 2, 2, 1, "#5e4329"); px(2, 2, 2, 1, "#5e4329");
}

(() => {
  Ganchos.tipo(globalThis, "drawStructure", "postos-visual:mina", "mina", (ctx, b, ghost) => drawMine(ctx, b, ghost)); // V103: gancho
  Ganchos.camada(globalThis, "drawParticles", "postos-visual:icone-entrega", particles => function (ctx, view) {
    particles(ctx, view);
    try {
      const w = view.village;
      for (const v of [w, w.rival]) if (v) for (const post of v.buildings) {
        const g = post.transport; if (!g) continue;
        const live = g.left.filter(c => !c.dead && c.carrying && c.transport?.group === g); if (!live.length) continue;
        let cx = 0, cy = 0; for (const c of live) { cx += c.x; cy += c.y; } cx /= live.length; cy /= live.length;
        const [sx, sy] = project(cx, cy, 44); if (!view.effectVisible(sx, sy, 30, 30)) continue;
        drawDeliveryIcon(ctx, sx, sy, g.type, w.time);
      }
    } catch (e) { /* camada visual: nunca interrompe o quadro */ }
  });
})();

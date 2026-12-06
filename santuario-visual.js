"use strict";
// =========================================================
// Aldeia CC — V94: SANTUÁRIO ARCANO como casa de bruxa (pixel art isométrica)
// Mesma projeção do mapa (2:1, project/prism/diamond), 2×2 casas, luz vindo da esquerda.
// Casa de pedra escura com telhado roxo de duas águas (cumeeira no eixo y), empena e
// porta em arco na face esquerda, chapéu de bruxa torto no alto, chaminé com fumaça roxa,
// gárgula no beiral, janelas com vela, gato preto no pedestal, hera e musgo, caminho de
// pedras, três caldeirões borbulhando (verde, ciano, roxo), cogumelos e cristal.
// Substitui só o desenho; regras e painel continuam em pocoes.js.
// =========================================================
drawSanctuary = function (ctx, b, ghost = null) {
  const { x, y } = b, p = ghost ? 1 : b.progress, done = Boolean(ghost || b.done);
  const t = typeof village !== "undefined" ? village.time : 0, P = project;
  const [cx, cy] = P(x + 1, y + 1);
  if (ghost) { const ok = ghost === "ok"; polygon(ctx, diamond(x, y, 2), ok ? "#9fe08a55" : "#ff7a6655", ok ? "#c9f7a8" : "#ff9c88", 2); ctx.globalAlpha = .62; }
  const body = done ? 1 : clamp((p - .15) / .55, 0, 1), roofP = done ? 1 : clamp((p - .7) / .3, 0, 1);
  const px = (sx, sy, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(sx), Math.round(sy), w, h); };
  const hash = (a, c) => { const s = Math.sin(a * 127.1 + c * 311.7 + x * 17.3 + y * 7.9) * 43758.5453; return s - Math.floor(s); };

  // ---- chão: sem placa — a casa nasce do próprio terreno. Manchas suaves de grama
  // escura e terra batida que somem no chão do mapa, tufos e pedras passando do lote.
  const soft = (sx, sy, rx, ry, col, a) => {
    ctx.save(); ctx.translate(sx, sy); ctx.scale(1, ry / rx); const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, col + a); g.addColorStop(.6, col + Math.round(parseInt(a, 16) * .55).toString(16).padStart(2, "0")); g.addColorStop(1, col + "00");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  };
  if (!ghost) {
    soft(cx, cy, 84, 42, "#2f4a1e", "66");                                   // grama mais escura sob a casa
    soft(cx + 6, cy + 4, 56, 26, "#1e2a16", "55");                            // sombra da casa
    const [dx, dy] = P(x + .68, y + 1.62); soft(dx, dy, 22, 11, "#6b5a3a", "88"); // terra batida na porta
    const [ex, ey] = P(x + 1.75, y + .9); soft(ex, ey, 20, 10, "#5a4a30", "55");  // chão pisado nos caldeirões
  }
  ctx.save(); ctx.translate(0, 3); // tudo abaixo pousa direto no chão (antes ficava sobre a placa)
  for (let i = 0; i < 34; i++) { // tufos e flores, alguns passando do lote
    const gx = x - .15 + hash(i, 1) * 2.3, gy = y - .15 + hash(i, 2) * 2.3; const [sx, sy] = P(gx, gy, 3);
    const k = hash(i, 3); px(sx, sy - 2, 1, 2, k < .5 ? "#6aa046" : "#3d6a2a"); px(sx + 1, sy - 3, 1, 3, "#5b9440");
    if (k > .82) px(sx - 1, sy - 4, 2, 2, k > .92 ? "#f4f0e0" : "#f2d65a");
  }
  // pedrinhas com musgo espalhadas
  for (let i = 0; i < 6; i++) { const [sx, sy] = P(x - .1 + hash(i, 21) * 2.2, y + 1.6 + hash(i, 22) * .55, 3); oval(ctx, sx, sy - 1, 2.6, 1.6, "#7d7d80", "#4a4a4e", .5); px(sx - 1, sy - 3, 2, 1, "#5f7a32"); }
  // trevos
  for (const [ax, ay] of [[1.05, 1.92], [1.25, 1.85], [.82, 1.9]]) { const [sx, sy] = P(x + ax, y + ay, 3); for (const [dx, dy] of [[-2, 0], [1, 0], [-.5, -2]]) px(sx + dx, sy + dy - 2, 2, 2, "#3f8a3a"); }
  // caminho de pedras saindo da porta
  for (let i = 0; i < 9; i++) {
    const k = i / 8, gx = x + .68 + (hash(i, 5) - .5) * .22, gy = y + 1.4 + k * .55; const [sx, sy] = P(gx, gy, 3);
    oval(ctx, sx, sy - 1, 3.4, 1.8, i % 2 ? "#8a8a8e" : "#9d9da0", "#55555a", .6);
  }

  // ---- casa: paredes de pedra
  const x0 = x + .3, x1 = x + 1.4, y0 = y + .18, y1 = y + 1.38, xm = (x0 + x1) / 2, H = 30 * body;
  if (body > 0) {
    prism(ctx, x0, y0, x1 - x0, y1 - y0, 3, 3 + H, ["#5c5c66", "#484851", "#55555e"], "#22222a");
    // tijolos: fiadas horizontais e juntas alternadas nas duas faces visíveis
    for (let z = 7; z < 3 + H - 1; z += 5) {
      line(ctx, [P(x0, y1, z), P(x1, y1, z)], "#3c3c45", .8);
      line(ctx, [P(x1, y0, z), P(x1, y1, z)], "#33333b", .8);
      const row = Math.round(z / 5) % 2;
      for (let u = .12 + row * .1; u < .98; u += .2) { const a = P(x0 + (x1 - x0) * u, y1, z), c = P(x0 + (x1 - x0) * u, y1, z + 5); if (c[1] > P(x0, y1, 3 + H)[1]) line(ctx, [a, c], "#3c3c45", .6); }
      for (let u = .1 + row * .1; u < .98; u += .2) { const a = P(x1, y0 + (y1 - y0) * u, z), c = P(x1, y0 + (y1 - y0) * u, z + 5); line(ctx, [a, c], "#33333b", .6); }
    }
    // luz na quina da frente
    line(ctx, [P(x1, y1, 3), P(x1, y1, 3 + H)], "#77778288", 1);
  }
  if (done) {
    // porta em arco (face esquerda, y = y1) com batente de pedra
    const da = x0 + .24, db = x0 + .56, dm = (da + db) / 2;
    const door = [P(da, y1, 3), P(db, y1, 3), P(db, y1, 14), P(dm + .08, y1, 17.5), P(dm, y1, 18.2), P(dm - .08, y1, 17.5), P(da, y1, 14)];
    polygon(ctx, door.map(([a, c]) => [a, c]), "#5e3c22", "#7c7c86", 2);
    for (const u of [.25, .5, .75]) line(ctx, [P(da + (db - da) * u, y1, 3), P(da + (db - da) * u, y1, 16)], "#3e2614", .8);
    line(ctx, [P(da + .02, y1, 7), P(db - .02, y1, 7)], "#2a2a30", 1); line(ctx, [P(da + .02, y1, 12), P(db - .02, y1, 12)], "#2a2a30", 1);
    const [hx, hy] = P(db - .06, y1, 9); px(hx - 1, hy - 1, 2, 2, "#c9a45c");
    // hera subindo ao lado da porta
    for (let i = 0; i < 22; i++) { const u = x0 + .03 + hash(i, 7) * .16, z = 4 + hash(i, 8) * 20; const [sx, sy] = P(u, y1, z); px(sx, sy, 2, 2, hash(i, 9) > .5 ? "#3f7a35" : "#5a9a45"); }
    // janelas com vela na face direita (x = x1)
    for (const ya of [y0 + .25, y0 + .68]) {
      const yb = ya + .2, w = [P(x1, ya, 9), P(x1, yb, 9), P(x1, yb, 19), P(x1, ya, 19)];
      polygon(ctx, w, "#f0a83c", "#2b1f17", 1.6);
      const glow = .75 + .25 * Math.sin(t * 6 + ya * 9);
      ctx.save(); ctx.globalAlpha *= glow; polygon(ctx, [P(x1, ya + .04, 11), P(x1, yb - .04, 11), P(x1, yb - .04, 17), P(x1, ya + .04, 17)], "#ffd27a"); ctx.restore();
      line(ctx, [P(x1, (ya + yb) / 2, 9), P(x1, (ya + yb) / 2, 19)], "#2b1f17", 1); line(ctx, [P(x1, ya, 14), P(x1, yb, 14)], "#2b1f17", 1);
      const [vx, vy] = P(x1, ya + .07, 10); px(vx, vy - 4, 1, 3, "#f4efe0"); px(vx, vy - 6 + Math.round(Math.sin(t * 9 + ya)), 1, 2, "#ff8a2a");
      line(ctx, [P(x1 + .02, ya - .02, 8), P(x1 + .02, yb + .02, 8)], "#3a2a1e", 1.6); // peitoril
    }
  }

  // ---- telhado roxo de duas águas (cumeeira ao longo de y)
  if (roofP > 0 && body >= 1) {
    const Z = 3 + H, R = 22 * roofP, o = .14, oy = .16;
    const eLB = P(x0 - o, y0 - oy, Z - 2), eLF = P(x0 - o, y1 + oy, Z - 2), eRB = P(x1 + o, y0 - oy, Z - 2), eRF = P(x1 + o, y1 + oy, Z - 2);
    const rB = P(xm, y0 - oy, Z + R), rF = P(xm, y1 + oy, Z + R);
    polygon(ctx, [eLB, eLF, rF, rB], "#2c2040", "#1a1226", 1);              // água de trás (quase escondida)
    // empena de pedra (frente/esquerda) com janelinha acesa
    polygon(ctx, [P(x0, y1, Z), P(x1, y1, Z), P(xm, y1, Z + R - 2)], "#5c5c66", "#22222a", 1);
    if (done) { const gw = [P(xm - .1, y1, Z + 4), P(xm + .1, y1, Z + 4), P(xm + .1, y1, Z + 11), P(xm - .1, y1, Z + 11)]; polygon(ctx, gw, "#f0a83c", "#2b1f17", 1.4); line(ctx, [P(xm, y1, Z + 4), P(xm, y1, Z + 11)], "#2b1f17", .8); }
    // água da direita (visível): telhas em fileiras
    polygon(ctx, [rB, rF, eRF, eRB], "#3e2c58", "#1a1226", 1);
    for (let i = 1; i < 6; i++) {
      const k = i / 6, a = [rB[0] + (eRB[0] - rB[0]) * k, rB[1] + (eRB[1] - rB[1]) * k], c = [rF[0] + (eRF[0] - rF[0]) * k, rF[1] + (eRF[1] - rF[1]) * k];
      line(ctx, [a, c], "#2a1d3c", 1);
      for (let j = 0; j < 7; j++) { const u = (j + (i % 2) * .5) / 7, q = [a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u]; px(q[0], q[1] - 3, 1, 3, "#2a1d3c"); }
    }
    line(ctx, [rB, rF], "#5e4580", 1.6);                                    // cumeeira iluminada
    // beiral da frente (espessura) e borda da empena
    polygon(ctx, [eLF, rF, [rF[0], rF[1] + 3], [eLF[0], eLF[1] + 3]], "#231832");
    polygon(ctx, [rF, eRF, [eRF[0], eRF[1] + 3], [rF[0], rF[1] + 3]], "#1d1429");
    line(ctx, [eLF, rF, eRF], "#5e4580", 1.2);
    if (done) {
      // musgo no telhado
      for (let i = 0; i < 18; i++) { const k = .35 + hash(i, 11) * .6, u = hash(i, 12); const a = [rB[0] + (eRB[0] - rB[0]) * k, rB[1] + (eRB[1] - rB[1]) * k], c = [rF[0] + (eRF[0] - rF[0]) * k, rF[1] + (eRF[1] - rF[1]) * k]; px(a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u, 2, 1, hash(i, 13) > .5 ? "#6f7d34" : "#556b2c"); }
      // chaminé de pedra (fundos à direita) com fumaça roxa
      const chx = xm + .1, chy = y0 + .04, top = Z + R + 10;
      prism(ctx, chx, chy, .26, .24, Z + 4, top, ["#5a5a63", "#46464f", "#3a3a42"], "#202026");
      prism(ctx, chx - .03, chy - .03, .32, .3, top, top + 3, ["#6a6a74", "#55555e", "#2a2a30"], "#202026");
      for (let z = Z + 8; z < top; z += 4) line(ctx, [P(chx + .26, chy, z), P(chx + .26, chy + .24, z)], "#33333b", .6);
      const [smx, smy] = P(chx + .13, chy + .12, top + 3);
      for (let i = 0; i < 5; i++) {
        const k = ((t * .35 + i / 5) % 1), r = 3 + k * 7;
        ctx.save(); ctx.globalAlpha *= (1 - k) * .55; oval(ctx, smx + Math.sin(k * 5 + i) * 4 + k * 8, smy - k * 34, r, r * .8, i % 2 ? "#5a4870" : "#6e5a88"); ctx.restore();
      }
      // gárgula no canto do beiral (direita)
      const [gx, gy] = P(x1 + .06, y0 + .5, Z + 1);
      px(gx - 3, gy - 2, 6, 3, "#55555e"); px(gx - 4, gy - 7, 3, 5, "#6a6a74"); px(gx + 1, gy - 7, 3, 5, "#4a4a53"); // asas
      px(gx - 2, gy - 6, 4, 5, "#62626c"); px(gx - 2, gy - 9, 4, 3, "#6a6a74"); px(gx - 2, gy - 10, 1, 1, "#6a6a74"); px(gx + 1, gy - 10, 1, 1, "#6a6a74");
      px(gx - 1, gy - 8, 1, 1, "#c24a3a"); px(gx + 1, gy - 8, 1, 1, "#c24a3a");
      // chapéu de bruxa torto no alto da empena
      const [bx, by] = P(xm, y1 - .02, Z + R - 3);
      ctx.beginPath(); ctx.moveTo(bx - 9, by); ctx.quadraticCurveTo(bx - 9, by - 30, bx + 4, by - 58); ctx.quadraticCurveTo(bx + 1, by - 30, bx + 9, by); ctx.closePath(); ctx.fillStyle = "#43305f"; ctx.fill(); ctx.strokeStyle = "#1a1226"; ctx.lineWidth = 1; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx + 1, by); ctx.quadraticCurveTo(bx - 1, by - 28, bx + 4, by - 58); ctx.quadraticCurveTo(bx + 1, by - 30, bx + 9, by); ctx.closePath(); ctx.fillStyle = "#30223f"; ctx.fill();
      for (let i = 1; i < 7; i++) { const k = i / 7, w = 9 * (1 - k * .9); line(ctx, [[bx - w + k * 6, by - 58 * k + 3], [bx + w + k * 2, by - 58 * k + 3]], "#22182e", .8); }
      line(ctx, [[bx - 8, by - 4], [bx - 7, by - 22]], "#5e4580", 1);
      px(bx - 4, by - 18, 2, 1, "#6f7d34"); px(bx + 2, by - 9, 2, 1, "#556b2c");
    }
  }

  if (done) {
    // gato preto no pedestal (canto da frente à esquerda)
    const [kx, ky] = P(x + .3, y + 1.72, 3);
    prism(ctx, x + .2, y + 1.62, .2, .2, 3, 11, ["#76767e", "#5c5c64", "#8a8a92"], "#2a2a30");
    const [qx, qy] = P(x + .3, y + 1.72, 11);
    px(qx - 3, qy - 6, 6, 5, "#141018"); px(qx - 2, qy - 10, 5, 4, "#141018"); px(qx - 2, qy - 11, 1, 1, "#141018"); px(qx + 2, qy - 11, 1, 1, "#141018");
    px(qx - 1, qy - 9, 1, 1, "#f2d65a"); px(qx + 1, qy - 9, 1, 1, "#f2d65a");
    const tail = Math.round(Math.sin(t * 2) * 1); px(qx + 3, qy - 4, 2, 1, "#141018"); px(qx + 4, qy - 7 + tail, 1, 3, "#141018");
    void kx; void ky;
    // cogumelos vermelhos e cristal roxo
    for (const [mx, my] of [[1.45, 1.92], [1.3, 1.86], [1.85, 1.6], [1.62, 1.75], [.25, 1.25]]) {
      const [sx, sy] = P(x + mx, y + my, 3); px(sx, sy - 3, 1, 3, "#efe6d2"); px(sx - 2, sy - 5, 5, 2, "#d63a2e"); px(sx - 1, sy - 6, 3, 1, "#e8574a"); px(sx - 1, sy - 5, 1, 1, "#ffffff"); px(sx + 1, sy - 5, 1, 1, "#ffffff");
    }
    const [cxr, cyr] = P(x + 1.92, y + 1.5, 3); polygon(ctx, [[cxr - 2, cyr], [cxr, cyr - 9], [cxr + 2, cyr]], "#a86ae0", "#4a2a70", .6); polygon(ctx, [[cxr + 1, cyr], [cxr + 3, cyr - 6], [cxr + 4, cyr]], "#7a44b8", "#4a2a70", .6);
    // caldeirões borbulhando (frente à direita)
    const pots = [[1.74, 1.2, "#58e04a", "#c8ffb0"], [1.8, .82, "#3fd8e6", "#c8f8ff"], [1.76, .44, "#a65ae6", "#e6c8ff"]];
    for (let i = 0; i < pots.length; i++) {
      const [ax, ay, liq, light] = pots[i], [sx, sy] = P(x + ax, y + ay, 3);
      ctx.save(); ctx.globalAlpha *= .35 + .15 * Math.sin(t * 3 + i); oval(ctx, sx, sy - 10, 10, 6, liq); ctx.restore(); // brilho
      px(sx - 5, sy - 1, 2, 2, "#141418"); px(sx + 3, sy - 1, 2, 2, "#141418");             // pés
      oval(ctx, sx, sy - 5, 6.2, 4.6, "#1c1c22", "#0a0a0e", .8);                            // bojo
      px(sx - 5, sy - 7, 2, 3, "#3a3a44");                                                   // reflexo
      oval(ctx, sx, sy - 8.5, 5.4, 2, "#2a2a32", "#0a0a0e", .8);                            // borda
      oval(ctx, sx, sy - 8.5, 4.2, 1.4, liq);                                                    // poção
      px(sx - 2, sy - 10, 2, 1, light);
      for (let k = 0; k < 3; k++) { const ph = (t * .9 + k / 3 + i * .27) % 1; ctx.save(); ctx.globalAlpha *= 1 - ph; px(sx - 3 + k * 3 + Math.round(Math.sin(ph * 6 + k) * 1), sy - 11 - ph * 12, 2, 2, k % 2 ? light : liq); ctx.restore(); }
    }
  }
  // andaimes durante a obra
  if (!done && p < 1) {
    for (const [sx, sy] of [[x + .3, y + 1.45], [x + 1.58, y + 1.45], [x + 1.58, y + .1]]) line(ctx, [P(sx, sy, 3), P(sx, sy, 40)], "#8c6b46", 1.6);
    line(ctx, [P(x + .3, y + 1.45, 20), P(x + 1.58, y + 1.45, 20), P(x + 1.58, y + .1, 20)], "#8c6b46", 1.3);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  const top = diamond(x, y, 2, 2, 96);
  return [P(x, y + 2), top[3], top[0], top[1], P(x + 2, y), P(x + 2, y + 2)];
};

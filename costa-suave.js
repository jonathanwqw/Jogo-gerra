"use strict";
// =========================================================
// Aldeia CC — V75: AREIA CONTÍNUA, ALINHADA À PRAIA
// A linha d'água já é o contorno (marching squares) do campo contínuo da água
// (water.field, amostrado com interpolação bilinear). A areia agora sai do MESMO
// campo: é a faixa 0 <= campo < COSTA.sand. Como as duas bordas vêm do mesmo
// campo, a areia fica paralela à praia, com largura constante e sem degraus.
// Cada losango da costa é dividido em COSTA.sub x COSTA.sub células; em cada
// célula o campo é interpolado nos cantos e a parte "abaixo do nível" é recortada
// (recorte de Sutherland–Hodgman com interpolação linear nas arestas). Todas as
// partes de um losango são preenchidas num único caminho, sem emendas.
// Uma faixa macia em degradê (três níveis, cor da areia cada vez mais
// transparente) suaviza a passagem para a grama sem degraus. Desenhado uma vez dentro dos blocos de chão em cache.
// =========================================================
const COSTA = { sand: 1.1, soft: .7, sub: 4 };
function costaClip(poly, vals, T) {
  // recorta o polígono (pontos com valor do campo) ficando com a parte v < T
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], va = vals[i], vb = vals[(i + 1) % poly.length];
    const ina = va < T, inb = vb < T;
    if (ina) out.push(a);
    if (ina !== inb) { const t = (T - va) / (vb - va); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
// Adiciona ao caminho atual a região v < T do losango (x, y), a partir da grade de amostras f.
function costaBand(ctx, f, n, x, y, T) {
  let any = false;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * (n + 1) + i, v = [f[k], f[k + 1], f[k + n + 2], f[k + n + 1]];
    if (v[0] >= T && v[1] >= T && v[2] >= T && v[3] >= T) continue;
    const u0 = x + i / n, u1 = x + (i + 1) / n, w0 = y + j / n, w1 = y + (j + 1) / n;
    const quad = [[u0, w0], [u1, w0], [u1, w1], [u0, w1]];
    const poly = (v[0] < T && v[1] < T && v[2] < T && v[3] < T) ? quad : costaClip(quad, v, T);
    if (poly.length < 3) continue;
    const p0 = project(poly[0][0], poly[0][1]); ctx.moveTo(p0[0], p0[1]);
    for (let q = 1; q < poly.length; q++) { const p = project(poly[q][0], poly[q][1]); ctx.lineTo(p[0], p[1]); }
    ctx.closePath(); any = true;
  }
  return any;
}
(() => {
  Ganchos.camada(globalThis, "paintTile", "costa-suave:costa", prev => function (ctx, village, x, y) {
    prev(ctx, village, x, y);
    const water = village.water;
    if (!water || water.wet[indexOfTile(x, y)] || (water.distanceToWater[indexOfTile(x, y)] || 0) > 3) return;
    const n = COSTA.sub, f = new Array((n + 1) * (n + 1)), S = COSTA.sand, E = S + COSTA.soft;
    let min = Infinity;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const v = water.sample(x + i / n, y + j / n); f[j * (n + 1) + i] = v; if (v < min) min = v; }
    if (min >= E) return;
    const random = hash(x, y);
    // faixa macia em degradê: três camadas cada vez mais largas e mais transparentes
    for (const [k, alpha] of [[1, .16], [.62, .16], [.3, .2]]) {
      ctx.save(); ctx.globalAlpha = alpha; ctx.beginPath();
      if (costaBand(ctx, f, n, x, y, S + COSTA.soft * k)) { ctx.fillStyle = "#cdbf86"; ctx.fill(); }
      ctx.restore();
    }
    // areia, alinhada à linha d'água
    ctx.beginPath();
    if (costaBand(ctx, f, n, x, y, S)) {
      ctx.fillStyle = mix("#d3c48d", "#c7ba89", fbm(x / 6, y / 6, 5)); ctx.fill(); // tom suave pelo terreno, sem losangos
      // grãos e conchas só dentro da areia
      const A = typeof PIXEL_ART !== "undefined" ? PIXEL_ART.art : 2.5;
      for (let i = 0; i < 4; i++) {
        const u = x + .15 + hash(x * 7 + i, y * 3 - i) * .7, w = y + .15 + hash(x * 5 - i, y * 11 + i) * .7;
        if (water.sample(u, w) >= S - .1 || water.sample(u, w) < .05) continue;
        const [sx, sy] = project(u, w);
        ctx.fillStyle = i === 0 && random > .85 ? "#fff6ea" : i % 2 ? "#e8d7a6" : "#a8946a88";
        ctx.fillRect(Math.floor(sx / A) * A, Math.floor(sy / A) * A, A, A);
      }
    }
  });
})();

"use strict";
// =========================================================
// Aldeia CC — V134: VISUAL DA ILHA DA ENSEADA (só nela; a ilha original fica igual)
// - Árvores maiores e mais vibrantes (sprites/ilha/arvores-v134.png, testes/gerar-ilha-v134.py):
//   carvalho, pinheiro, outono, cerejeira florida e palmeira (as palmeiras ficam na beira da água).
//   Na ilha as árvores ficam soltas (sem bosques).
// - Chão mais colorido: grama viva com manchas de musgo, cogumelos vermelhos e marrons,
//   pedrinhas, flores de várias cores e tufos. A areia da praia fica como estava.
// - Os lagos são criados na geração da ilha (navegacao-v133.js).
// =========================================================
const IlhaVisualV134 = (() => {
  const CW = 48, CH = 64, AX = 24, AY = 58;
  let atlas = null, sprites = null;
  function load() {
    if (atlas || typeof Image !== "function" || typeof document === "undefined") return;
    atlas = new Image();
    atlas.onload = () => {
      if (atlas.naturalWidth !== CW * 2) return;
      sprites = [];
      for (let i = 0; i < 10; i++) {
        const c = document.createElement("canvas"); c.width = CW; c.height = CH;
        const g = c.getContext("2d"); g.imageSmoothingEnabled = false;
        g.drawImage(atlas, (i % 2) * CW, Math.floor(i / 2) * CH, CW, CH, 0, 0, CW, CH);
        sprites.push({ canvas: c, w: CW * 2, h: CH * 2, ax: AX * 2, ay: AY * 2,
          shape: [[-28, 8], [-34, -50], [0, -110], [34, -50], [28, 8]] });
      }
    };
    atlas.src = "sprites/ilha/arvores-v134.png";
  }
  const naIlha = () => typeof activeVisualView !== "undefined" && activeVisualView?.village?.expeditionIsland;
  const perto = (v, x, y, r) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (v.water?.waterAt(x + dx, y + dy)) return true; return false; };
  function tipo(v, n) {
    if (perto(v, n.x, n.y, 2)) return 4;                       // palmeira na beira da água
    const r = hash(n.x * 7 + 3, n.y * 11 + 5);
    return r < .35 ? 0 : r < .57 ? 1 : r < .75 ? 2 : 3;        // carvalho, pinheiro, outono, cerejeira
  }
  Ganchos.camada(globalThis, "spriteFor", "ilha-visual-v134:arvores", base => function (node) {
    if (node && node.type === "madeira" && sprites && naIlha()) {
      const v = activeVisualView.village;
      return sprites[tipo(v, node) * 2 + (hash(node.x + 13, node.y * 3 + 1) < .5 ? 0 : 1)];
    }
    return base(node);
  });

  // ---------- chão ----------
  const FLORES = ["#ffe04a", "#ff7ab8", "#b07aff", "#6ab8ff", "#ffffff", "#ff8a3a"];
  const hex = (r, g, b) => "#" + [r, g, b].map(n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0")).join("");
  const mixHex = (a, b, t) => { const p = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)); const A = p(a), B = p(b); return hex(...A.map((v, i) => v + (B[i] - v) * t)); };
  Ganchos.camada(globalThis, "paintTile", "ilha-visual-v134:chao", base => function (ctx, village, x, y) {
    const out = base.call(this, ctx, village, x, y);
    if (!village || !village.expeditionIsland || !village.water || village.water.waterAt(x, y) || perto(village, x, y, 1)) return out;  // água e praia: como antes
    const r = hash(x * 3 + 17, y * 5 + 9), m = fbm(x / 8, y / 8, 77);
    // grama viva com manchas de musgo grandes e de transição suave (sem "xadrez")
    const musgo = clamp((fbm(x / 11, y / 11, 91) - .5) / .2, 0, 1) * .55;
    const cor = mixHex(mixHex("#5cbc3c", "#8ad24a", clamp((m - .3) * 1.6 + (r - .5) * .08, 0, 1)), "#46a83f", musgo);
    polygon(ctx, diamond(x, y), cor, cor, .6);
    const [sx, sy] = project(x + .2 + hash(x + 6, y) * .6, y + .2 + hash(x, y * 2) * .6);
    if (r < .13) {                                               // tufos de grama
      line(ctx, [[sx - 6, sy - 1], [sx - 3, sy - 9]], "#2f7d2a", 1.8); line(ctx, [[sx - 1, sy], [sx, sy - 10]], "#3f9a32", 1.8); line(ctx, [[sx + 3, sy - 1], [sx + 6, sy - 8]], "#2f7d2a", 1.8);
    } else if (r < .22) {                                        // pedrinhas
      for (const [dx, dy, a] of [[-6, 2, 4], [1, -1, 3.2], [6, 4, 2.6]]) { oval(ctx, sx + dx, sy + dy, a, a * .7, "#a19c90", "#3d3a34", 1); oval(ctx, sx + dx - 1, sy + dy - .8, a * .45, a * .28, "#e2ddd0"); }
    } else if (r < .275) {                                       // cogumelo vermelho de pintas brancas
      ctx.fillStyle = "#f0e6cf"; ctx.fillRect(sx - 1.5, sy - 7, 3, 7);
      oval(ctx, sx, sy - 8, 6.5, 4, "#e23b2e", "#4a1410", 1); oval(ctx, sx - 2.5, sy - 9, 1.3, 1, "#fff"); oval(ctx, sx + 2.4, sy - 8, 1.1, .8, "#fff"); oval(ctx, sx, sy - 10.4, .9, .7, "#fff");
    } else if (r < .32) {                                        // cogumelos marrons
      for (const [dx, h] of [[-3.5, 5], [3, 3.5], [0, 2.5]]) { ctx.fillStyle = "#efe2c4"; ctx.fillRect(sx + dx - 1, sy - h, 2, h); oval(ctx, sx + dx, sy - h, 3.4, 2.1, "#a8693a", "#3e2612", .9); }
    } else if (m > .45 && r > .62) {                             // flores
      for (let k = 0; k < 4; k++) {
        const fx = sx - 6 + hash(x + k, y * 7) * 13, fy = sy - 3 + hash(x * 7, y + k) * 9;
        oval(ctx, fx, fy, 2.2, 1.7, FLORES[Math.floor(hash(x + k * 3, y + k) * FLORES.length)]); ctx.fillStyle = "#ffe9a0"; ctx.fillRect(fx - .6, fy - .6, 1.2, 1.2);
      }
    }
    return out;
  });
  // ---------- de longe (visão afastada e minimapa): as mesmas cores vivas ----------
  const COPA = [["#3fa52f", "#8ee34d"], ["#1f8a5c", "#55d68a"], ["#e0621f", "#ffbf47"], ["#e874ad", "#ffc4e0"], ["#3fae3c", "#9ff060"]];
  Ganchos.camada(globalThis, "overviewTile", "ilha-visual-v134:longe", base => function (ctx, village, x, y) {
    if (!village || !village.expeditionIsland || !village.water || village.water.waterAt(x, y)) return base(ctx, village, x, y);
    const praia = perto(village, x, y, 1), m = fbm(x / 8, y / 8, 77);
    polygon(ctx, diamond(x - .02, y - .02, 1.04), praia ? "#e2cf8f" : mixHex("#5cbc3c", "#8ad24a", clamp((m - .3) * 1.6, 0, 1)));
    const node = village.nodes.get(indexOfTile(x, y));
    if (node && node.type === "madeira") {
      const [sx, sy] = project(x + .5, y + .5), k = tipo(village, node), [c0, c1] = COPA[k];
      if (k === 1) { polygon(ctx, [[sx - 16, sy + 2], [sx, sy - 50], [sx + 16, sy + 2]], c0); polygon(ctx, [[sx - 16, sy + 2], [sx, sy - 50], [sx + 1, sy + 3]], c1); }
      else if (k === 4) { line(ctx, [[sx, sy], [sx + 4, sy - 40]], "#7a4a1c", 5); oval(ctx, sx + 4, sy - 42, 18, 8, c0); }
      else { line(ctx, [[sx, sy], [sx, sy - 16]], "#6e4320", 6); oval(ctx, sx, sy - 30, 19, 17, c0); oval(ctx, sx - 5, sy - 35, 10, 8, c1); }
    }
  });
  load();
  return Object.freeze({ load, pronto: () => Boolean(sprites), tipo });
})();

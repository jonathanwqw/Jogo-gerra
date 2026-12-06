"use strict";
// =========================================================
// Aldeia CC — V111: MADEIREIRA, PEDREIRA e MINA em pixel art, no estilo das casinhas e dos
// prédios V104-V107 (arte: testes/gerar-postos-v111.py; nativa 96 x 100, desenhada em 2x).
// Madeireira: galpão aberto de palha, lenha empilhada, pilha de toras, toco com machado.
// Pedreira: galpão de telhas, rocha bruta com marcas de corte, blocos lapidados, bancada do
//   canteiro, carrinho de mão. Mina: boca de túnel escorada na encosta de pedra, trilhos,
//   vagonete com ouro, monte de pepitas, lanterna. Bandeira da equipe (azul / vermelha).
// Mesmo 2x2 e mesmas regras. Em obra (ou sem a imagem), o desenho antigo continua.
// =========================================================
const PostosV111 = (() => {
  const W = 96, H = 100, AX = 48, AY = 60, KINDS = ["madeireira", "pedreira", "mina"];
  const images = {};
  const team = t => t === "rival" ? "rival" : "jogador";
  const src = (kind, t, retry) => "sprites/postos/" + kind + "-v111" + (t === "rival" ? "-rival" : "") + ".png" + (retry ? "?r=1" : "");
  function load() {
    if (typeof Image !== "function") return;
    for (const kind of KINDS) for (const t of ["jogador", "rival"]) {
      const k = kind + ":" + t; if (images[k]) continue;
      const im = images[k] = new Image(); let retry = false;
      im.onerror = () => { if (!retry) { retry = true; im.src = src(kind, t, true); } };
      im.src = src(kind, t, false);
    }
  }
  const image = b => images[b.kind + ":" + team(b.team)];
  const ready = b => { const im = image(b); return Boolean(im?.complete && im.naturalWidth === W); };
  const old = { madeireira: (c, b, g) => drawCamp(c, b, g), pedreira: (c, b, g) => drawCamp(c, b, g), mina: (c, b, g) => drawMine(c, b, g) };
  function draw(ctx, b, ghost = null) {
    if ((!b.done && !ghost) || !ready(b)) return old[b.kind](ctx, b, ghost); // obra / sem imagem: desenho antigo
    const [px, py] = project(b.x, b.y), [cx, cy] = project(b.x + 1, b.y + 1);
    if (ghost) polygon(ctx, diamond(b.x, b.y, 2), ghost === "ok" ? "#9fe08a55" : "#ff7a6655", ghost === "ok" ? "#c9f7a8" : "#ff9c88", 2);
    else oval(ctx, cx + 6, cy + 7, 58, 21, "#41452b58");
    ctx.save();
    if (ghost) ctx.globalAlpha = .62;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image(b), px - AX * 2, py - AY * 2, W * 2, H * 2);
    ctx.restore();
    const x = b.x, y = b.y, top = b.kind === "mina" ? 56 : 46;
    return hullShape([...diamond(x, y, 2), project(x + .1, y + .1, top), project(x + 1.9, y + .1, top), project(x + 1.9, y + 1.9, 20), project(x + .1, y + 1.9, 20)]);
  }
  for (const kind of KINDS) Ganchos.tipo(globalThis, "drawStructure", "postos-v111:" + kind, kind, (ctx, b, ghost) => draw(ctx, b, ghost));
  load();
  return Object.freeze({ load, ready, draw, width: W * 2 });
})();

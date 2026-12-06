"use strict";
// =========================================================
// Aldeia CC — V106: CAVALARIÇA e FUNDIÇÃO em pixel art no estilo do Centro V104 e do
// Quartel V105 (arte gerada por testes/gerar-militares-v106.py, nativa 112 x 120, em 2x).
// Cavalariça: baias com cavalos espiando, palheiro com feno e roldana, piquete com cavalo,
//   bebedouro, fardos de feno. Fundição: fornalha em brasa com chaminé fumegando, telhado
//   de telhas escuras, bombarda na carreta, balas, bigorna, carvão.
// Mesmo 3x3 e mesmas regras. Em obra (ou sem a imagem), o desenho antigo continua.
// =========================================================
const MilitaresV106 = (() => {
  const W = 112, H = 120, AX = 56, AY = 66;
  const KINDS = { cavalarica: { eave: 44, top: 90 }, fundicao: { eave: 52, top: 110 } };
  const images = {};
  const team = t => t === "rival" ? "rival" : "jogador";
  const src = (kind, t, retry) => "sprites/" + kind + "/" + kind + "-v106" + (t === "rival" ? "-rival" : "") + ".png" + (retry ? "?r=1" : "");
  function load() {
    if (typeof Image !== "function") return;
    for (const kind of Object.keys(KINDS)) for (const t of ["jogador", "rival"]) {
      const k = kind + ":" + t; if (images[k]) continue;
      const im = images[k] = new Image(); let retry = false;
      im.onerror = () => { if (!retry) { retry = true; im.src = src(kind, t, true); } };
      im.src = src(kind, t, false);
    }
  }
  const image = b => images[b.kind + ":" + team(b.team)];
  const ready = b => { const im = image(b); return Boolean(im?.complete && im.naturalWidth === W); };
  function draw(ctx, b, ghost = null) {
    if ((!b.done && !ghost) || !ready(b)) return drawBarracks(ctx, b, ghost); // obra / sem imagem: desenho antigo
    const [px, py] = project(b.x, b.y), [cx, cy] = project(b.x + 1.5, b.y + 1.5), K = KINDS[b.kind];
    if (ghost) polygon(ctx, diamond(b.x, b.y, 3), ghost === "ok" ? "#9fe08a55" : "#ff7a6655", ghost === "ok" ? "#c9f7a8" : "#ff9c88", 2);
    else oval(ctx, cx + 6, cy + 8, 82, 30, "#41452b58");
    ctx.save();
    if (ghost) ctx.globalAlpha = .62;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image(b), px - AX * 2, py - AY * 2, W * 2, H * 2);
    ctx.restore();
    const x = b.x, y = b.y;
    return hullShape([...diamond(x, y, 3), project(x + .1, y + .1, K.eave), project(x + 2.95, y + .1, K.eave), project(x + 2.95, y + 2.05, K.eave), project(x + .1, y + 2.05, K.eave),
      project(x + .2, y + 1.05, K.top), project(x + 2.6, y + 1.0, K.top)]);
  }
  for (const kind of Object.keys(KINDS)) Ganchos.tipo(globalThis, "drawStructure", "militares-v106:" + kind, kind, (ctx, b, ghost) => draw(ctx, b, ghost));
  load();
  return Object.freeze({ load, ready, width: W * 2 });
})();

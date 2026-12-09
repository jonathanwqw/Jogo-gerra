"use strict";
// =========================================================
// Aldeia CC — V105: QUARTEL em pixel art no estilo do Centro V104 e das casinhas
// Arte gerada por testes/gerar-quartel-v105.py (nativa 112 x 120, desenhada em 2x):
// térreo de pedra com portão e seteiras, andar em enxaimel, telhado de palha, mastro com
// flâmula, espadas cruzadas, escudos e estandarte da equipe; na frente, o pátio de treino
// (boneco de palha, suporte de lanças, alvo). Mesmo 3x3 e mesmas regras de sempre.
// Em obra (ou sem a imagem), o desenho antigo continua.
// =========================================================
const QuartelV105 = (() => {
  const W = 112, H = 120, AX = 56, AY = 66, EAVE = 56, PEAK = 84;
  const images = {}, failed = {};
  const key = t => t === "rival" ? "rival" : "jogador";
  function load() {
    if (typeof Image !== "function") return;
    for (const t of ["jogador", "rival"]) if (!images[t]) {
      const im = images[t] = new Image(); let retry = false;
      im.onerror = () => { if (!retry) { retry = true; im.src = "sprites/quartel/quartel-v105" + (t === "rival" ? "-rival" : "") + ".png?r=1"; } else failed[t] = true; };
      im.src = "sprites/quartel/quartel-v105" + (t === "rival" ? "-rival" : "") + ".png";
    }
  }
  const ready = t => Boolean(images[key(t)]?.complete && images[key(t)].naturalWidth === W);
  function draw(ctx, b, ghost = null) {
    if ((!b.done && !ghost) || !ready(b.team)) return drawBarracks(ctx, b, ghost); // obra / sem imagem: desenho antigo
    const [px, py] = project(b.x, b.y), [cx, cy] = project(b.x + 1.5, b.y + 1.5);
    if (ghost) polygon(ctx, diamond(b.x, b.y, 3), ghost === "ok" ? "#9fe08a55" : "#ff7a6655", ghost === "ok" ? "#c9f7a8" : "#ff9c88", 2);
    else oval(ctx, cx + 6, cy + 8, 82, 30, "#41452b58");
    ctx.save();
    if (ghost) ctx.globalAlpha = .62;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(images[key(b.team)], px - AX * 2, py - AY * 2, W * 2, H * 2);
    ctx.restore();
    const x = b.x, y = b.y;
    return hullShape([...diamond(x, y, 3), project(x + .1, y + .1, EAVE), project(x + 2.95, y + .1, EAVE), project(x + 2.95, y + 2.05, EAVE), project(x + .1, y + 2.05, EAVE),
      project(x + .1, y + 1.05, PEAK + 10), project(x + 2.9, y + 1.05, PEAK + 24)]);
  }
  Ganchos.tipo(globalThis, "drawStructure", "quartel-v105:quartel", "quartel", (ctx, b, ghost) => draw(ctx, b, ghost));
  load();
  return Object.freeze({ load, ready, width: W * 2, stats: () => ({ loaded: ["jogador", "rival"].filter(ready).length, failed: Object.keys(failed) }) });
})();

"use strict";
// V71: torre dos arqueiros no modelo aprovado pelo usuário (torre de vigia de madeira).
// V107: o mesmo modelo refeito em pixel art no estilo das casinhas / Centro / Quartel
// (testes/gerar-torre-v107.py): nativa 96 x 96, desenhada em 2x; sapatas de pedra, pilares
// com travas em X, plataforma com parapeito, escada e estandartes (azuis / vermelhos).
// O arqueiro continua desenhado por cima, na plataforma (z = 86), animado ao atirar.
// Sem a imagem (rede), o desenho vetorial original.
const TowerV71 = (() => {
  const originalDrawTower = drawTower;
  const W = 96, H = 96, AX = 48, AY = 56, FLOOR = 86, RAIL = 107;
  const images = {};
  let startup;
  const key = t => t === "rival" ? "rival" : "jogador";
  function ensureImages() {
    if (typeof Image !== "function") return Promise.resolve();
    if (startup) return startup;
    startup = Promise.all(["jogador", "rival"].map(team => new Promise(resolve => {
      const im = images[team] = new Image();
      const src = 'sprites/torre/torre-v107' + (team === 'rival' ? '-rival' : '') + '.png';
      let retried = false;
      im.onload = () => resolve(im);
      im.onerror = () => {
        if (!retried) { retried = true; im.src = src + '?tentativa=2'; }
        else { console.warn("Torre indisponível (" + team + "); usando desenho vetorial"); resolve(null); }
      };
      im.src = src;
    })));
    return startup;
  }
  const ready = team => Boolean(images[key(team)]?.complete && images[key(team)].naturalWidth === W);
  drawTower = function(ctx, b, ghost = null) {
    const team = b.team || 'jogador';
    if (!ready(team)) return originalDrawTower(ctx, b, ghost);
    const [px, py] = project(b.x, b.y), [cx, cy] = project(b.x + 1, b.y + 1);
    if (ghost) polygon(ctx, diamond(b.x, b.y, 2), ghost === 'ok' ? '#9fe08a55' : '#ff7a6655', ghost === 'ok' ? '#c9f7a8' : '#ff9c88', 2);
    else oval(ctx, cx + 10, cy + 8, 50, 18, '#41452b58');
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (ghost) ctx.globalAlpha = .62;
    ctx.drawImage(images[key(team)], px - AX * 2, py - AY * 2, W * 2, H * 2);
    ctx.restore();
    const [ax, ay] = project(b.x + 1.06, b.y + 1.04, FLOOR);
    if (!ghost && b.done) {
      ctx.save();
      ctx.translate(ax, ay + 1);
      ctx.scale(b.face || 1, 1);
      drawHuman(ctx, { id: b.id, step: 0, team, type: 'arqueiro' }, 0, { anim: b.anim ?? 9, attacking: (b.anim ?? 9) < .7 });
      ctx.restore();
    }
    const x = b.x, y = b.y;
    return hullShape([...diamond(x, y, 2), project(x, y, RAIL), project(x + 2, y, RAIL), project(x + 2, y + 2, RAIL), project(x, y + 2, RAIL), [ax, ay - 30]]);
  };
  Ganchos.tipo(globalThis, 'drawStructure', 'torre-v71:torre', 'torre', (ctx, b, ghost) => drawTower(ctx, b, ghost)); // V103: gancho
  ensureImages();
  return Object.freeze({ load: ensureImages, ready, width: W * 2, footprint: 2, arrowHeight: () => FLOOR, statusHeight: () => RAIL + 6,
    stats: () => ({ loaded: Object.values(images).filter(im => im?.complete && im.naturalWidth === W).length, total: 2, footprint: 2, visualScale: 1 }) });
})();

"use strict";
// =========================================================
// Aldeia CC — PIXEL ART
// Camada só visual. Não altera regras, simulação nem toques:
// - Sprites desenhados célula a célula (árvores, arbustos, pedras, ouro),
//   com contorno, rampas de cor, pontilhado e quadros de animação.
// - Prédios, barcos e cais pré-desenhados passam por "pixelização":
//   blocos, cores reduzidas com pontilhado e contorno escuro.
// - Chão com textura de pixels (tufos, flores, pedrinhas, cogumelos).
// - Aldeões em sprites de pixel com passada, ferramentas e carga.
// - Partículas em pixel: folhas, poeira, fumaça de chaminé,
//   brilhos na água e no ouro, espuma dos barcos e vaga-lumes.
// - Grade final: o quadro do mapa é reduzido e ampliado sem
//   suavização, formando pixels nítidos (tamanho segue o zoom).
// Os formatos de toque (shape) e as âncoras dos sprites originais são
// preservados, então seleção e cliques continuam idênticos.
// =========================================================

const PIXEL_ART = {
  art: 2.5,          // tamanho do pixel no mundo (unidades isométricas)
  cell: 2,           // célula dos sprites desenhados à mão (unidades)
  minBlock: 2,       // pixel mínimo na tela (pixels do canvas)
  maxParticles: 480,
  frame: true,       // grade final de pixels no mapa
  bodies: true       // soldados e ovelhas em quadros prontos
};

// ---------- Cores ----------
const PX = {
  ink: "#140d08",
  leafInk: "#0c160c",
  pine: ["#10220f", "#173319", "#21462a", "#2f5c31", "#47783a", "#6c9a48", "#9cbf62"],
  oak: ["#121f0e", "#1c3415", "#2a4a1d", "#3a6226", "#4f7b2e", "#6b963b", "#94b456"],
  autumn: ["#3a170b", "#64270f", "#933a14", "#c05a1e", "#de842d", "#f1b24a", "#fbdc86"],
  trunk: ["#21140b", "#3b2414", "#5a391f", "#7a522d", "#9c6f3e", "#c09458"],
  bush: ["#13230d", "#1f3a16", "#2f5420", "#43702a", "#5f8d34", "#87ad4c"],
  berry: ["#3a0a0d", "#7c1719", "#b8302a", "#e8603f", "#ffb07a"],
  stone: ["#1f2024", "#35373c", "#4e5155", "#6b6d6c", "#8d8e86", "#b2b1a4", "#d8d5c4"],
  host: ["#1e150e", "#352517", "#4f3820", "#6c4e2d", "#8c6a3f", "#ab8853"],
  gold: ["#4d300a", "#87570e", "#bd8517", "#e5b42b", "#f8dc62", "#fff4bd"],
  moss: ["#2b4219", "#3e5d22", "#5b7f31"]
};
const BAYER = [[-.375, .125], [.375, -.125]];
// Sorteio próprio da camada visual: partículas nunca consomem o aleatório da simulação.
const pxRnd = (() => { let s = 0x2545f491; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; })();

function pxHex(c) {
  const v = c.length === 4 ? c.slice(1).split("").map(h => h + h).join("") : c.slice(1, 7);
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}
const PX_TONE_CACHE = new Map(); // V101 (item 5): a mesma cor+tom não vira texto novo a cada quadro
function pxTone(c, k) { // k<0 escurece, k>0 clareia
  const ck = c + "@" + k, hit = PX_TONE_CACHE.get(ck); if (hit !== undefined) return hit;
  const out = pxToneRaw(c, k); if (PX_TONE_CACHE.size > 4000) PX_TONE_CACHE.clear(); PX_TONE_CACHE.set(ck, out); return out;
}
function pxToneRaw(c, k) {
  const [r, g, b] = pxHex(c), t = Math.abs(k), to = k < 0 ? 0 : 255;
  const f = v => Math.round(v + (to - v) * t).toString(16).padStart(2, "0");
  return "#" + f(r) + f(g) + f(b);
}
function pxRamp(base) { return [pxTone(base, -.62), pxTone(base, -.42), pxTone(base, -.2), base, pxTone(base, .22), pxTone(base, .45)]; }
const pxRand = (a, b) => hash(Math.floor(a * 977) | 0, Math.floor(b * 613) | 0);

// ---------- Grade de células ----------
class PixelGrid {
  constructor(w, h, g) {
    this.w = w; this.h = h; this.g = g;
    this.cols = Math.ceil(w / g); this.rows = Math.ceil(h / g);
    this.color = new Array(this.cols * this.rows).fill(null);
    this.solid = new Uint8Array(this.cols * this.rows);
    this.ink = new Array(this.cols * this.rows).fill(null);
  }
  at(c, r) { return c < 0 || r < 0 || c >= this.cols || r >= this.rows ? -1 : r * this.cols + c; }
  set(c, r, color, solid = 1, ink = null) {
    const i = this.at(c, r); if (i < 0) return;
    this.color[i] = color; this.solid[i] = solid; this.ink[i] = ink;
  }
  col(x) { return Math.floor(x / this.g); }
  row(y) { return Math.floor(y / this.g); }
  mx(c) { return (c + .5) * this.g; }
  my(r) { return (r + .5) * this.g; }
  shifted(shiftOf) {
    const out = new PixelGrid(this.w, this.h, this.g);
    for (let r = 0; r < this.rows; r++) {
      const s = shiftOf(r);
      for (let c = 0; c < this.cols; c++) {
        const i = r * this.cols + c; if (!this.color[i]) continue;
        const j = out.at(c + s, r); if (j < 0) continue;
        out.color[j] = this.color[i]; out.solid[j] = this.solid[i]; out.ink[j] = this.ink[i];
      }
    }
    return out;
  }
  // Desenha as células e um contorno de 1 célula ao redor das partes sólidas.
  paint(ctx, outline = PX.ink) {
    const g = this.g, n = this.cols;
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < n; c++) {
      const i = r * n + c;
      if (!this.solid[i]) {
        let ink = null;
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const j = this.at(c + dc, r + dr);
          if (j >= 0 && this.solid[j]) { ink = this.ink[j] || outline; break; }
        }
        if (ink) { ctx.fillStyle = ink; ctx.fillRect(c * g, r * g, g, g); continue; }
      }
      if (this.color[i]) { ctx.fillStyle = this.color[i]; ctx.fillRect(c * g, r * g, g, g); }
    }
  }
}

function pxShade(ramp, light, c, r) {
  const v = light * ramp.length + BAYER[r & 1][c & 1];
  return ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(v)))];
}
// Volume elíptico com luz vindo de cima à esquerda.
function pxBlob(grid, cx, cy, rx, ry, ramp, o = {}) {
  const seed = o.seed || 0, noise = o.noise ?? .16, bias = o.bias || 0;
  for (let r = grid.row(cy - ry - grid.g); r <= grid.row(cy + ry + grid.g); r++) {
    for (let c = grid.col(cx - rx - grid.g); c <= grid.col(cx + rx + grid.g); c++) {
      const nx = (grid.mx(c) - cx) / rx, ny = (grid.my(r) - cy) / ry, d = nx * nx + ny * ny;
      if (d > 1 + (pxRand(c + seed, r * 3) - .5) * noise) continue;
      const light = .47 - nx * .3 - ny * .4 + (1 - d) * .16 + bias + (pxRand(c * 5 + seed, r + 7) - .5) * (o.grain ?? .14);
      grid.set(c, r, pxShade(ramp, light, c, r), 1, o.ink);
    }
  }
}
// Sombra no chão (sem contorno).
// Sombra projetada (luz do alto à esquerda): núcleo escuro, meia-sombra e
// borda pontilhada, sem contorno.
function pxShadow(grid, cx, cy, rx, ry) {
  for (let r = grid.row(cy - ry); r <= grid.row(cy + ry); r++) for (let c = grid.col(cx - rx); c <= grid.col(cx + rx); c++) {
    const nx = (grid.mx(c) - cx) / rx, ny = (grid.my(r) - cy) / ry, d = nx * nx + ny * ny;
    const i = grid.at(c, r);
    if (i < 0 || d > 1 || grid.color[i]) continue;
    const color = d < .35 ? "#070b0599" : d < .7 ? "#0a0f0770" : ((c + r) & 1) ? "#0a0f0750" : null;
    if (color) grid.set(c, r, color, 0);
  }
}
function pxContact(grid, x, y, rx) {
  for (let c = grid.col(x - rx); c <= grid.col(x + rx); c++) {
    const i = grid.at(c, grid.row(y + 1));
    if (i >= 0 && !grid.color[i]) grid.set(c, grid.row(y + 1), "#050803b0", 0);
  }
}
function pxCanvas(w, h) {
  const canvas = document.createElement("canvas");
  canvas.width = w * SPRITE_SCALE; canvas.height = h * SPRITE_SCALE;
  const ctx = canvas.getContext("2d");
  ctx.scale(SPRITE_SCALE, SPRITE_SCALE);
  return { canvas, ctx };
}
function pxRender(grid, outline) {
  const measuring = typeof MediaMonitor !== "undefined" && MediaMonitor.enabled;
  const started = measuring ? performance.now() : 0;
  const { canvas, ctx } = pxCanvas(grid.w, grid.h);
  grid.paint(ctx, outline);
  if (measuring) { MediaMonitor.add("spriteBuilds"); MediaMonitor.add("spriteMs", performance.now()-started); MediaMonitor.add("spriteBytesGenerated",canvas.width*canvas.height*4); }
  return canvas;
}
// Sprite com quadros animados: o quadro segue o relógio do jogo (pausa congela).
function pxAnimated(base, frames, fps, phase) {
  return {
    w: base.w, h: base.h, ax: base.ax, ay: base.ay, shape: base.shape, frames,
    get canvas() {
      if (frames.length === 1) return frames[0];
      const t = activeVisualView?.village?.time ?? 0;
      return frames[(Math.floor(t * fps + phase) % frames.length + frames.length) % frames.length];
    }
  };
}

// ---------- Árvores ----------
function pxTrunk(grid, x, y, top, half) {
  for (let r = grid.row(top); r <= grid.row(y + 1); r++) for (let c = grid.col(x - half); c <= grid.col(x + half - .01); c++) {
    const nx = (grid.mx(c) - x) / half;
    grid.set(c, r, pxShade(PX.trunk, .55 - nx * .35 + (pxRand(c, r) - .5) * .2, c, r));
  }
  // raízes
  grid.set(grid.col(x - half) - 1, grid.row(y), PX.trunk[2]);
  grid.set(grid.col(x + half), grid.row(y), PX.trunk[1]);
}
function pxPine(grid, x, y, height, width, ramp, seed) {
  pxShadow(grid, x + width * .5, y + 3, width * 1.05, width * .3);
  pxContact(grid, x, y, 5);
  pxTrunk(grid, x, y, y - height * .32, 3);
  const tiers = 4;
  for (let k = 0; k < tiers; k++) {
    const base = y - height * (.2 + k * .19), top = base - height * (.34 - k * .02), half = width * (1 - k * .19);
    for (let r = grid.row(top); r <= grid.row(base); r++) {
      const t = (grid.my(r) - top) / (base - top);
      if (t < 0) continue;
      const w = half * Math.pow(t, .95) + 1.5;
      for (let c = grid.col(x - w); c <= grid.col(x + w); c++) {
        const nx = (grid.mx(c) - x) / w;
        if (Math.abs(nx) > 1) continue;
        // borda serrilhada na base de cada camada
        if (t > .82 && (c + k) % 2 === 0 && Math.abs(nx) > .55) continue;
        let light = .58 - nx * .34 + (1 - t) * .2 + (pxRand(c + seed, r) - .5) * .16;
        if (t > .86) light -= .28;
        grid.set(c, r, pxShade(ramp, light, c, r), 1, PX.leafInk);
      }
    }
  }
  // brilho no topo
  grid.set(grid.col(x), grid.row(y - height * 1.02), ramp[ramp.length - 1], 1, PX.leafInk);
}
function pxOak(grid, x, y, height, width, ramp, seed) {
  pxShadow(grid, x + width * .45, y + 3, width * 1.1, width * .34);
  pxContact(grid, x, y, 6);
  pxTrunk(grid, x, y, y - height * .5, 3.4);
  // galhos
  for (let i = 0; i < 4; i++) {
    grid.set(grid.col(x - 4 - i * 2), grid.row(y - height * .42 - i * 2), PX.trunk[2]);
    grid.set(grid.col(x + 4 + i * 2), grid.row(y - height * .48 - i * 2), PX.trunk[1]);
  }
  const k = width / 26;
  const blobs = [[-12, -.56, 15, 11], [12, -.6, 15, 11], [-2, -.82, 17, 12], [-7, -.68, 16, 11], [7, -.72, 15, 11], [2, -.52, 16, 9]];
  for (const [dx, dz, rx, ry] of blobs) pxBlob(grid, x + dx * k, y + dz * height, rx * k, ry * k, ramp, { seed: seed + dx, ink: PX.leafInk });
  // aglomerados de luz
  for (let i = 0; i < 9; i++) {
    const cx = x + (pxRand(seed, i) - .55) * width * 1.2, cy = y - height * (.6 + pxRand(i, seed) * .3);
    const c = grid.col(cx), r = grid.row(cy), j = grid.at(c, r);
    if (j >= 0 && grid.solid[j]) { grid.set(c, r, ramp[ramp.length - 1], 1, PX.leafInk); grid.set(c + 1, r, ramp[ramp.length - 2], 1, PX.leafInk); }
  }
}
function pxTreeFrames(base, kind, ramp, seed) {
  const { w, h, ax, ay } = base;
  const grid = new PixelGrid(w, h, PIXEL_ART.cell);
  const scale = h / 96;
  if (kind === "oak") pxOak(grid, ax, ay, Math.min(ay - 6, 70 * scale), 26 * scale, ramp, seed);
  else pxPine(grid, ax, ay, Math.min(ay - 6, (52 + pxRand(seed, 3) * 12) * scale), 24 * scale, ramp, seed);
  const calm = grid.row(ay - Math.min(ay - 6, 70 * scale) * .55);
  // balanço: só a copa se mexe, um pixel para cada lado
  return [0, 1, 0, -1].map(s => pxRender(s ? grid.shifted(r => r < calm ? s : 0) : grid));
}

// ---------- Arbustos ----------
function pxBushFrames(base, seed) {
  const { w, h, ax, ay } = base, grid = new PixelGrid(w, h, PIXEL_ART.cell), k = w / 66;
  pxShadow(grid, ax + 7, ay + 2, 27 * k, 8 * k);
  for (const [dx, dy, rx, ry] of [[-13, -8, 11, 9], [4, -12, 15, 11], [14, -6, 11, 8], [-5, -4, 13, 8]]) {
    pxBlob(grid, ax + dx * k, ay + dy * k, rx * k, ry * k, PX.bush, { seed: seed + dx, ink: PX.leafInk });
  }
  const berries = [[-17, -9], [-9, -15], [-3, -6], [5, -13], [1, -20], [15, -7], [12, -14], [7, -4], [-12, -3]];
  const frames = [];
  for (let f = 0; f < 2; f++) {
    const g2 = grid.shifted(() => 0);
    for (const [bx, by] of berries) {
      const c = g2.col(ax + bx * k), r = g2.row(ay + by * k);
      g2.set(c, r, PX.berry[2], 1, PX.leafInk); g2.set(c + 1, r, PX.berry[1], 1, PX.leafInk);
      g2.set(c, r + 1, PX.berry[1], 1, PX.leafInk); g2.set(c + 1, r + 1, PX.berry[0], 1, PX.leafInk);
      if ((f + bx) % 3 !== 0) g2.set(c, r, PX.berry[4], 1, PX.leafInk);
    }
    frames.push(pxRender(g2));
  }
  return frames;
}

// ---------- Pedras e ouro ----------
function pxRockFrames(base, gold, seed) {
  const { w, h, ax, ay } = base, grid = new PixelGrid(w, h, PIXEL_ART.cell);
  const k = Math.min(w / 64, h / 46) * (w > 70 ? 1.05 : 1);
  pxShadow(grid, ax + 6, ay + 4, 28 * k, 8 * k);
  const host = gold ? PX.host : PX.stone;
  const boulders = [[-8, -8, 1], [10, -1, .78], [-15, 1, .57]].sort((a, b) => a[1] - b[1]);
  const nuggets = [];
  for (const [dx, dy, s] of boulders) {
    const cx = ax + dx * k, cy = ay + dy * k - 3 * s * k, rx = 15 * s * k, ry = 11 * s * k;
    pxBlob(grid, cx, cy, rx, ry, host, { seed: seed + dx * 3, noise: .3, grain: .1 });
    // faceta clara no topo e rachadura escura
    for (let i = -2; i <= 2; i++) {
      const c = grid.col(cx - rx * .35 + i * grid.g), r = grid.row(cy - ry * .55 + Math.abs(i) * .6 * grid.g), j = grid.at(c, r);
      if (j >= 0 && grid.solid[j]) grid.set(c, r, host[host.length - 1]);
    }
    for (let i = 0; i < 4; i++) {
      const c = grid.col(cx + rx * .1 + i * grid.g * .5), r = grid.row(cy - ry * .1 + i * grid.g), j = grid.at(c, r);
      if (j >= 0 && grid.solid[j]) grid.set(c, r, host[1]);
    }
    if (!gold && pxRand(seed, dx) > .45) { // musgo
      for (let c = grid.col(cx - rx * .6); c <= grid.col(cx + rx * .2); c++) {
        const r = grid.row(cy - ry * .7 + (pxRand(c, seed) - .5) * grid.g), j = grid.at(c, r);
        if (j >= 0 && grid.solid[j]) grid.set(c, r, PX.moss[(c + r) % 3]);
      }
    }
    if (gold) {
      const count = Math.round(4 + s * 6);
      for (let i = 0; i < count; i++) {
        const nx = cx + (pxRand(i + seed, dx) - .5) * rx * 1.3, ny = cy + (pxRand(dx, i + seed) - .7) * ry * 1.1;
        const c = grid.col(nx), r = grid.row(ny), j = grid.at(c, r);
        if (j < 0 || !grid.solid[j]) continue;
        grid.set(c, r, PX.gold[3]); grid.set(c + 1, r, PX.gold[2]); grid.set(c, r + 1, PX.gold[1]);
        if (i % 2) grid.set(c + 1, r + 1, PX.gold[2]);
        grid.set(c, r - 1 >= 0 && grid.solid[grid.at(c, r - 1)] ? r - 1 : r, PX.gold[4]);
        nuggets.push([c, r]);
      }
    }
  }
  if (!gold) return [pxRender(grid)];
  // brilho: uma pepita cintila por vez
  const frames = [];
  for (let f = 0; f < 6; f++) {
    const g2 = grid.shifted(() => 0);
    if (f < 3 && nuggets.length) {
      const [c, r] = nuggets[(f * 3 + seed) % nuggets.length];
      g2.set(c, r, PX.gold[5]);
      if (f === 1) for (const [dc, dr] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) g2.set(c + dc, r + dr, PX.gold[4], 0);
    }
    frames.push(pxRender(g2));
  }
  return frames;
}

// ---------- Pixelização de sprites pré-desenhados ----------
// Blocos de 2 unidades, cores reduzidas com pontilhado e contorno colorido.
function pixelizeCanvas(canvas, block = PIXEL_ART.cell * SPRITE_SCALE) {
  const ctx = canvas.getContext && canvas.getContext("2d");
  if (!ctx || !canvas.width || !canvas.height || typeof ctx.getImageData !== "function") return;
  const W = canvas.width, H = canvas.height;
  let img;
  try { img = ctx.getImageData(0, 0, W, H); } catch (e) { return; }
  const data = img?.data;
  if (!data || data.length !== W * H * 4) return;
  processSpritePixels(data, W, H, block);
  try { ctx.putImageData(img, 0, 0); } catch (e) { /* canvas simulado */ }
}

(() => {
  const baseMakeSprite = makeSprite;
  makeSprite = function (w, h, ax, ay, paint) {
    const sprite = baseMakeSprite(w, h, ax, ay, paint);
    if (!pixelSpriteBypass) pixelizeCanvas(sprite.canvas);
    return sprite;
  };
})();
let pixelSpriteBypass = false;

// ---------- Recursos: árvores, arbustos, pedras, ouro ----------
(() => {
  const cache = new Map();
  Ganchos.camada(globalThis, "spriteFor", "pixel-arte:recursos", baseSpriteFor => function (node) {
    const random = hash(node.x, node.y);
    const grade = node.resourceConfigured ? node.porte : 1;
    let key, variant;
    if (node.type === "madeira") { variant = Math.floor(random * 14); key = "tree" + grade + ":" + variant; }
    else if (node.type === "comida") { variant = Math.floor(random * 6); key = "bush" + grade + ":" + variant; }
    else if (node.type === "ouro" || node.type === "pedra") { variant = Math.floor(random * 4); key = node.type + grade + ":" + variant; }
    else return baseSpriteFor(node);
    if (cache.has(key)) return cache.get(key);
    pixelSpriteBypass = true;
    let base;
    try { base = baseSpriteFor(node); } finally { pixelSpriteBypass = false; }
    let sprite = base;
    try {
      if (node.type === "madeira") {
        const oak = grade >= 2 || (grade === 1 && variant % 3 === 0);
        const ramp = oak ? (variant === 9 ? PX.autumn : PX.oak) : PX.pine;
        sprite = pxAnimated(base, pxTreeFrames(base, oak ? "oak" : "pine", ramp, variant * 17 + 3), 1.4, variant * .37);
      } else if (node.type === "comida") {
        sprite = pxAnimated(base, pxBushFrames(base, variant * 11 + 5), .8, variant * .5);
      } else {
        sprite = pxAnimated(base, pxRockFrames(base, node.type === "ouro", variant * 7 + 2), 2.2, variant * 1.3);
      }
    } catch (e) { sprite = base; }
    cache.set(key, sprite);
    return sprite;
  });
})();

// ---------- Centro (nível 1) e casas (estágio 1): viram sprites pixelizados ----------
(() => {
  const baseHall = drawHall, baseHouse = drawHouse, cache = new Map();
  const bake = (key, w, h, ax, ay, paint) => {
    if (cache.has(key)) return cache.get(key);
    const view = activeVisualView;
    activeVisualView = null; // sem janelas acesas gravadas no sprite
    let sprite;
    try { sprite = makeSprite(w, h, ax, ay, paint); } finally { activeVisualView = view; }
    cache.set(key, sprite); return sprite;
  };
  drawHall = function (ctx, village) {
    if (Math.min(4, village.hall.level) !== 1 || typeof document === "undefined") return baseHall(ctx, village);
    const team = village.team || "jogador";
    const sprite = bake("hall1" + team, 340, 330, 170, 180, (c, ax, ay) => {
      c.save(); c.translate(ax, ay);
      const shape = baseHall(c, { hall: { ...village.hall, x: 0, y: 0, level: 1 }, team });
      c.restore(); return shape.map(([x, y]) => [x + ax, y + ay]);
    });
    const shape = paintArchitecture(ctx, sprite, village.hall.x, village.hall.y);
    drawBuildingEmission(ctx, village.hall, village.hall.level);
    return shape;
  };
  drawHouse = function (ctx, b, ghost = null) {
    const owner = b.owner || activeVisualView?.village;
    const stage = Math.min(3, owner?.hall.level || 1);
    if (ghost || !b.done || stage !== 1) return baseHouse(ctx, b, ghost);
    const team = b.team || "jogador";
    const sprite = bake("house1" + team, 190, 190, 95, 110, (c, ax, ay) => {
      c.save(); c.translate(ax, ay);
      const shape = baseHouse(c, { ...b, x: 0, y: 0, owner, done: true, progress: 1 });
      c.restore(); return shape.map(([x, y]) => [x + ax, y + ay]);
    });
    const shape = paintArchitecture(ctx, sprite, b.x, b.y);
    drawBuildingEmission(ctx, b, owner?.hall.level || 1);
    return shape;
  };
})();

// ---------- Chão em pixel ----------
(() => {
  const A = PIXEL_ART.art;
  const dot = (ctx, x, y, color, w = 1, h = 1) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.floor(x / A) * A, Math.floor(y / A) * A, A * w, A * h);
  };
  const FLOWERS = ["#f3d36b", "#f0a4c0", "#e9eef5", "#a9b8f0", "#f28a5b"];
  Ganchos.camada(globalThis, "paintTile", "pixel-arte:chao", basePaint => function (ctx, village, x, y) {
    if (village.water?.wet?.[indexOfTile(x, y)]) return basePaint(ctx, village, x, y);
    const look = tileLook(village, x, y), random = look.random;
    polygon(ctx, diamond(x - .01, y - .01, 1.02), look.color);
    // V74: sem tabuleiro de xadrez nem manchas no formato do losango (formavam uma malha)
    const spot = i => project(x + .1 + hash(x * 3 + i, y * 7 - i) * .8, y + .1 + hash(x * 5 - i * 3, y * 2 + i * 11) * .8);
    // pontilhado de cor
    for (let i = 0; i < 9; i++) {
      const [sx, sy] = spot(i);
      dot(ctx, sx, sy, i % 3 === 0 ? "#ffffff12" : "#0000001c");
    }
    if (look.sand) {
      for (let i = 9; i < 12; i++) if (hash(x + i, y) > .45) {
        const [sx, sy] = spot(i);
        dot(ctx, sx, sy, "#e8d7a6"); dot(ctx, sx, sy + A, "#7d6a4499");
      }
    } else if (look.forestFloor) {
      for (let i = 9; i < 13; i++) { const [sx, sy] = spot(i); dot(ctx, sx, sy, i % 2 ? "#5a3f1e88" : "#2a3b1a99", 2, 1); }
      if (random > .9) { // cogumelo
        const [sx, sy] = spot(20);
        dot(ctx, sx, sy, "#efe2c3"); dot(ctx, sx - A, sy - A, "#b8322a", 3, 1); dot(ctx, sx, sy - A, "#f2e6d0");
      }
    } else {
      // tufos de capim
      for (let i = 9; i < 9 + (random > .5 ? 3 : 2); i++) {
        const [sx, sy] = spot(i);
        dot(ctx, sx - A, sy, "#2f4a1ecc"); dot(ctx, sx, sy - A, "#3c5c24dd", 1, 2); dot(ctx, sx + A, sy, "#2f4a1ecc");
        dot(ctx, sx, sy - A, "#a9c45c");
      }
      if (look.meadow > .64 && random > .8) {
        for (let i = 14; i < 16; i++) {
          const [sx, sy] = spot(i), color = FLOWERS[Math.floor(hash(x + i, y - i) * FLOWERS.length)];
          dot(ctx, sx, sy - A, color); dot(ctx, sx - A, sy, color); dot(ctx, sx + A, sy, color);
          dot(ctx, sx, sy, "#fff3b0"); dot(ctx, sx, sy + A, "#2f4a1e");
        }
      } else if (random > .9) {
        const [sx, sy] = spot(18);
        dot(ctx, sx, sy, "#b7b2a2"); dot(ctx, sx + A, sy, "#8a857a"); dot(ctx, sx, sy + A, "#3c4030aa", 2, 1);
      }
    }
    pxTileDetails(ctx, village, x, y, look, dot);
    if ((x === SIZE - 1 || y === SIZE - 1) && !village?.water?.waterAt(x, y)) { paintEdge(ctx, x, y); pxCliff(ctx, x, y, dot); }
  });
})();

// ---------- Detalhes do mapa (ficam gravados nos blocos do chão) ----------
function pxTileDetails(ctx, village, x, y, look, dot) {
  const A = PIXEL_ART.art, r = hash(x * 13 + 7, y * 17 + 3), r2 = hash(x * 31 + 5, y * 7 + 19);
  const at = (u, v) => project(x + u, y + v);
  const [cx, cy] = at(.5, .5);
  if (look.sand) {
    if (r > .9) { dot(ctx, cx, cy, "#fff6ea"); dot(ctx, cx + A, cy, "#f2b8b0"); }                  // concha
    else if (r > .84) { dot(ctx, cx - A * 2, cy, "#a9875a", 4, 1); dot(ctx, cx - A, cy + A, "#5d4630aa", 3, 1); dot(ctx, cx + A * 2, cy, "#d8c09a"); } // tronco trazido pelo mar
    else if (r > .8) { dot(ctx, cx, cy, "#2f5a3a"); dot(ctx, cx + A, cy - A, "#3f7448"); dot(ctx, cx - A, cy - A, "#2f5a3a"); } // alga
    return;
  }
  // terra batida
  const dirt = fbm(x / 5, y / 5, 77);
  if (dirt > .7 && !look.forestFloor) {
    for (let i = 0; i < 10; i++) {
      const [sx, sy] = at(.1 + hash(x + i * 3, y - i) * .8, .1 + hash(x - i, y + i * 5) * .8);
      dot(ctx, sx, sy, i % 3 ? "#8a6a42aa" : "#6e5232aa", i % 2 ? 2 : 1, 1);
    }
  }
  if (look.forestFloor) {
    if (r > .86) { // samambaia
      for (const [dx, dy, c] of [[-2, 0, "#2f5a26"], [-1, -1, "#3f7230"], [0, -2, "#5a8a3a"], [1, -1, "#3f7230"], [2, 0, "#2f5a26"], [0, -1, "#4b7f34"], [0, 0, "#1f3a18"]]) dot(ctx, cx + dx * A, cy + dy * A, c);
    } else if (r > .8) { // raízes
      dot(ctx, cx - A * 2, cy, "#4a301c", 2, 1); dot(ctx, cx, cy + A, "#4a301c", 2, 1); dot(ctx, cx + A * 2, cy, "#5a3a22");
    } else if (r > .77) { // anel de cogumelos
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; dot(ctx, cx + Math.cos(a) * A * 2.5, cy + Math.sin(a) * A * 1.3, i % 2 ? "#d9c7a0" : "#b8322a"); }
    }
    return;
  }
  // campo aberto
  if (r > .988) { // tronco caído com musgo
    dot(ctx, cx - A * 3, cy, "#6b4528", 6, 1); dot(ctx, cx - A * 3, cy - A, "#8d6137", 6, 1); dot(ctx, cx - A * 3, cy + A, "#2a1a10aa", 6, 1);
    dot(ctx, cx + A * 3, cy - A, "#c09458"); dot(ctx, cx + A * 3, cy, "#9c6f3e"); dot(ctx, cx - A, cy - A * 2, "#5f8d34", 2, 1);
  } else if (r > .975) { // pedregulhos
    for (const [dx, dy, s] of [[-1, 0, 2], [1, 1, 1], [2, -1, 1]]) { dot(ctx, cx + dx * A, cy + dy * A + A, "#1a1c1488", s + 1, 1); dot(ctx, cx + dx * A, cy + dy * A, "#8d8e86", s, 1); dot(ctx, cx + dx * A, cy + dy * A - A, "#b2b1a4", s, 1); }
  } else if (r > .96) { // capim alto
    for (let i = -2; i <= 2; i++) { const h = 2 + ((i + 2 + x) % 2); dot(ctx, cx + i * A, cy - (h - 1) * A, "#3c5c24", 1, h); dot(ctx, cx + i * A, cy - h * A, i % 2 ? "#b9cf6a" : "#8fb048"); }
  } else if (r > .952) { // toco
    dot(ctx, cx - A, cy, "#5a391f", 3, 2); dot(ctx, cx - A, cy - A, "#c09458", 3, 1); dot(ctx, cx, cy - A, "#9c6f3e"); dot(ctx, cx - A * 2, cy + A, "#2a1a10aa", 5, 1);
  } else if (r > .946 && fbm(x / 4, y / 4, 9) < .45) { // poça
    dot(ctx, cx - A * 2, cy, "#3f6f7a", 5, 1); dot(ctx, cx - A, cy - A, "#4f8794", 3, 1); dot(ctx, cx - A, cy + A, "#2f5560", 3, 1); dot(ctx, cx, cy - A, "#cde9ef");
  } else if (r > .93) { // trevos
    for (let i = 0; i < 4; i++) dot(ctx, cx + (i - 1.5) * A, cy + (i % 2) * A, i % 2 ? "#4f8a3a" : "#6fae4a");
  }
  // utensílios em volta dos Centros (decoração no chão, não bloqueia nada)
  for (const h of [village.hall, village.rival?.hall]) {
    if (!h) continue;
    const d = Math.hypot(x + .5 - h.x - 2, y + .5 - h.y - 2);
    if (d < 5.2 || d > 8.5 || r2 < .9) continue;
    const kind = Math.floor(hash(x + 3, y + 11) * 4);
    if (kind === 0) { dot(ctx, cx - A, cy - A * 2, "#7a522d", 2, 3); dot(ctx, cx - A, cy - A, "#3b2414", 2, 1); dot(ctx, cx - A, cy - A * 2, "#9c6f3e"); dot(ctx, cx - A, cy + A, "#1a110a99", 3, 1); } // barril
    else if (kind === 1) { dot(ctx, cx - A, cy - A, "#b08656", 3, 2); dot(ctx, cx - A, cy - A, "#d9b47b", 3, 1); dot(ctx, cx, cy, "#6b4528"); dot(ctx, cx - A, cy + A, "#1a110a99", 4, 1); } // caixote
    else if (kind === 2) { dot(ctx, cx - A * 2, cy, "#c9a33a", 5, 1); dot(ctx, cx - A, cy - A, "#e6c25a", 3, 1); dot(ctx, cx, cy - A * 2, "#f2d98a"); dot(ctx, cx - A * 2, cy + A, "#1a110a88", 5, 1); } // feno
    else { for (let i = 0; i < 3; i++) dot(ctx, cx - A * 2, cy - i * A, i % 2 ? "#8d6137" : "#6b4528", 4 - i, 1); dot(ctx, cx + A, cy - A, "#c09458"); dot(ctx, cx - A * 2, cy + A, "#1a110a88", 5, 1); } // lenha empilhada
    break;
  }
}
// Penhasco da borda do mapa: camadas de rocha e pedras soltas.
function pxCliff(ctx, x, y, dot) {
  const A = PIXEL_ART.art;
  const faces = [];
  if (y === SIZE - 1) faces.push([project(x, SIZE), project(x + 1, SIZE)]);
  if (x === SIZE - 1) faces.push([project(SIZE, y), project(SIZE, y + 1)]);
  for (const [a, b] of faces) {
    for (let i = 0; i <= 8; i++) {
      const t = i / 8, px = a[0] + (b[0] - a[0]) * t, py = a[1] + (b[1] - a[1]) * t;
      dot(ctx, px, py + 9, "#2a241888"); dot(ctx, px, py + 20, "#2a241866");
      if (hash(x * 7 + i, y * 3) > .7) dot(ctx, px, py + 14 + hash(i, x + y) * 12, hash(i + x, y) > .5 ? "#8a8070" : "#5e5646");
      if (i % 3 === 0) dot(ctx, px, py + 2, "#4f7a30");
    }
  }
}

// ---------- Aldeões ----------
let workerCacheBytes = 0;
const workerCacheBudget = 16 * 1024 * 1024;
const pixelWorkerSprites = new Map(), pixelFacing = new WeakMap();
function pxLine(grid, c0, r0, c1, r1, color, ink) {
  const dc = Math.abs(c1 - c0), dr = -Math.abs(r1 - r0), sc = c0 < c1 ? 1 : -1, sr = r0 < r1 ? 1 : -1;
  let err = dc + dr, c = c0, r = r0;
  for (let n = 0; n < 40; n++) {
    grid.set(c, r, color, 1, ink);
    if (c === c1 && r === r1) break;
    const e2 = 2 * err;
    if (e2 >= dr) { err += dr; c += sc; }
    if (e2 <= dc) { err += dc; r += sr; }
  }
}
// pose: walk0..3 | idle | swing0..3 | hoe0..3 | reap0..3
function workerSprite(coat, hat, pose, frame, tool, cargo, face) {
  const key = [coat, hat, pose, frame, tool, cargo || "", face].join("|");
  let sprite = pixelWorkerSprites.get(key);
  if (sprite) { pixelWorkerSprites.delete(key); pixelWorkerSprites.set(key, sprite); if (typeof MediaMonitor !== "undefined" && MediaMonitor.enabled) MediaMonitor.add("workerHits"); return sprite; }
  const G = PIXEL_ART.cell, W = 40, H = 44, OX = 20, OY = 38; // origem nos pés
  const prepared = SpriteParallel.take("w:"+key);
  if (prepared) { const target = pxCanvas(W,H); target.ctx.setTransform(1,0,0,1,0,0); target.ctx.drawImage(prepared,0,0); prepared.close(); sprite = {canvas:target.canvas,w:W,h:H,ox:OX,oy:OY}; }
  if (!sprite) {
  const grid = new PixelGrid(W, H, G);
  const C = (dx) => grid.col(OX) + dx * face, R = (dy) => grid.row(OY) + dy;
  const set = (dx, dy, color) => grid.set(C(dx), R(dy), color, 1, "#1a110b");
  const coatRamp = pxRamp(coat);
  const walk = pose === "walk";
  const step = walk ? [0, 1, 0, -1][frame] : 0;
  const bob = walk && frame % 2 === 1 ? -1 : 0;
  // pernas e botas
  const legs = [[-1, step], [1, -step]];
  for (const [lx, s] of legs) {
    set(lx + s, 0, "#2b1c12");
    set(lx + s, -1, "#4d3b2a");
    set(lx, -2 + bob, "#5d4834");
  }
  // carga nas costas
  if (cargo) {
    const sack = pxRamp(cargo);
    for (let dy = -8; dy <= -5; dy++) for (let dx = -4; dx <= -3; dx++) set(dx, dy + bob, pxShade(sack, .6 - (dx + 4) * .15 - (dy + 8) * .08, C(dx), R(dy)));
    set(-3, -9 + bob, sack[1]);
  }
  // túnica
  for (let dy = -7; dy <= -3; dy++) for (let dx = -2; dx <= 2; dx++) {
    const light = .62 - dx * face * .1 - (dy + 7) * .05 - (dx === 2 ? .25 : 0) + (dx === -2 ? .12 : 0);
    set(dx, dy + bob, pxShade(coatRamp, light, C(dx), R(dy)));
  }
  set(-2, -3 + bob, coatRamp[2]); set(2, -3 + bob, coatRamp[1]);
  // cinto com fivela
  for (let dx = -2; dx <= 2; dx++) set(dx, -4 + bob, "#3d2a19");
  set(1, -4 + bob, "#e0b44f");
  // braços (balançam ao andar)
  const arm = walk ? [0, 1, 0, -1][frame] : 0;
  set(-3, -6 + bob, coatRamp[2]); set(-3, -5 + bob + Math.max(0, arm), "#e2a979");
  const busy = pose === "swing" || pose === "hoe" || pose === "reap";
  if (!busy) { set(3, -6 + bob, coatRamp[1]); set(3, -5 + bob + Math.max(0, -arm), "#c98f61"); }
  // cabeça
  for (let dy = -10; dy <= -8; dy++) for (let dx = -1; dx <= 1; dx++) set(dx, dy + bob, dx === -1 ? "#c98f61" : "#eab486");
  set(1, -9 + bob, "#2a1a10");          // olho
  set(-1, -10 + bob, "#5a3a22");        // cabelo atrás
  // chapéu
  const hatRamp = pxRamp(hat);
  for (let dx = -2; dx <= 2; dx++) set(dx, -11 + bob, dx === 2 ? hatRamp[2] : hatRamp[3]);
  for (let dx = -1; dx <= 1; dx++) set(dx, -12 + bob, dx === -1 ? hatRamp[4] : hatRamp[3]);
  set(0, -13 + bob, hatRamp[5]);
  // ferramenta
  if (busy) {
    const hand = [3, -6 + bob];
    const angles = pose === "swing" ? [-2.3, -1.5, -.6, .25] : pose === "hoe" ? [-1.9, -1.3, -.5, .2] : [-.9, -.2, .5, -.2];
    const a = angles[frame], len = 5;
    const end = [Math.round(hand[0] + Math.cos(a) * len), Math.round(hand[1] + Math.sin(a) * len)];
    set(hand[0], hand[1], "#e2a979");
    pxLine(grid, C(hand[0]), R(hand[1]), C(end[0]), R(end[1]), "#7a522d", "#1a110b");
    const head = tool === "pick" ? "#9aa2a6" : tool === "hammer" ? "#6d7275" : tool === "scythe" ? "#d7d2bd" : "#b9bec0";
    grid.set(C(end[0]), R(end[1]), head, 1, "#1a110b");
    const px = Math.round(-Math.sin(a)), py = Math.round(Math.cos(a));
    grid.set(C(end[0] + px), R(end[1] + py), head, 1, "#1a110b");
    if (tool === "pick" || tool === "scythe") grid.set(C(end[0] - px), R(end[1] - py), pxTone(head, -.25), 1, "#1a110b");
    if (tool === "axe") grid.set(C(end[0] + px * 2), R(end[1] + py * 2), "#e6ecee", 1, "#1a110b");
  }
  sprite = { canvas: pxRender(grid, "#1a110b"), w: W, h: H, ox: OX, oy: OY };
  }
  pixelWorkerSprites.set(key, sprite);
  workerCacheBytes += sprite.canvas.width * sprite.canvas.height * 4;
  while (pixelWorkerSprites.size > 600 || (workerCacheBytes > workerCacheBudget && pixelWorkerSprites.size > 1)) {
    const oldest = pixelWorkerSprites.keys().next().value, item = pixelWorkerSprites.get(oldest);
    workerCacheBytes -= item.canvas.width * item.canvas.height * 4;
    pixelWorkerSprites.delete(oldest);
    if (typeof MediaMonitor !== "undefined" && MediaMonitor.enabled) MediaMonitor.add("workerEvictions");
  }
  if (typeof MediaMonitor !== "undefined" && MediaMonitor.enabled) MediaMonitor.add("workerBuilds");
  return sprite;
}

(() => {
  const baseWorker = drawWorker;
  drawWorker = function (ctx, worker, time, selected, outlineOnly = false) {
    if (outlineOnly || typeof document === "undefined") return baseWorker(ctx, worker, time, selected, outlineOnly);
    const [x, floor] = project(worker.x, worker.y);
    const walking = worker.motionMoving !== false && (worker.route.length || (worker.state === "cultivando" && worker.fieldGoal));
    const phase = (worker.walkPhase ?? time * (worker.route.length ? 13 : 7)) + worker.id * 1.7;
    // direção: segue o próximo ponto da rota
    let face = pixelFacing.get(worker) || 1;
    const next = worker.route && worker.route[0];
    if (next) { const [nx] = project(next[0], next[1]); if (Math.abs(nx - x) > 1) face = nx > x ? 1 : -1; }
    else if (worker.target && worker.target.x !== undefined) { const [tx] = project(worker.target.x + .5, worker.target.y + .5); if (Math.abs(tx - x) > 2) face = tx > x ? 1 : -1; }
    pixelFacing.set(worker, face);
    const rival = worker.team === "rival";
    const coat = rival ? "#b8423a" : worker.task === "construir" ? "#c89a4a" : worker.task === "cultivar" ? "#a98f3e"
      : worker.target?.type && RESOURCE[worker.target.type] ? RESOURCE[worker.target.type].color : ["#5f8fa8", "#6f9a7f", "#8a7aa8"][worker.id % 3];
    const hat = rival ? "#6b6f75" : worker.task === "construir" ? "#8a5a32" : "#d2ad5c";
    let pose = "idle", frame = 0, tool = "";
    if (walking) { pose = "walk"; frame = Math.floor((((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 2)) % 4; }
    else if (worker.state === "cultivando" && !worker.fieldGoal) {
      const ripe = worker.target && worker.target.growth >= 1;
      const t = (time * (ripe ? 1.6 : 1.2) + worker.id * .37) % 1;
      pose = ripe ? "reap" : "hoe"; tool = ripe ? "scythe" : "hoe"; frame = Math.min(3, Math.floor(t * 4));
    } else if (worker.state === "coletando" || worker.state === "alquimia_coletando" || worker.state === "construindo") {
      pose = "swing"; frame = Math.floor(((time * 8 + worker.id) / Math.PI * 2 % 4 + 4) % 4);
      const type = worker.alchemyJob?.node?.type || worker.target?.type;
      tool = worker.alchemyJob?.material === "ervas" ? "hoe" : worker.state === "construindo" ? "hammer" : type === "madeira" ? "axe" : type === "pedra" || type === "ouro" ? "pick" : "hammer";
    }
    const cargo = worker.alchemyBag?.amount > 0 ? ALQUIMIA.materiais[worker.alchemyBag.material].cor : worker.cargo > 0 && worker.cargoType && RESOURCE[worker.cargoType] ? RESOURCE[worker.cargoType].color : "";
    // sombra em degraus
    ctx.fillStyle = "#0a0f0744"; ctx.fillRect(x - 7, floor - 2, 18, 5);
    ctx.fillStyle = "#0a0f0770"; ctx.fillRect(x - 4, floor - 1, 12, 3);
    ctx.fillStyle = "#05080399"; ctx.fillRect(x - 3, floor, 6, 1.5);
    if (selected) oval(ctx, x, floor, 14, 7, "#e9bc5629", "#f9de9b", 2);
    const gnomoAtual = worker.gnomo && typeof GnomosV129 !== "undefined" && GnomosV129.drawWorker(ctx,worker,time,x,floor);
    if(!gnomoAtual){
    const sprite = workerSprite(coat, hat, pose, frame, tool, cargo, face);
    if (pose !== "idle") { const next=(frame+1)%4, args=[coat,hat,pose,next,tool,cargo,face]; const k=args.join("|"); if (!pixelWorkerSprites.has(k)) SpriteParallel.schedule("w:"+k,args); }
    if (worker.gnomo && typeof PersonagensV125 !== "undefined" && PersonagensV125.draw(ctx,worker.gnomoTipo||"gnomo",x,floor,frame,face)) {
      PersonagensV125.trabalho(ctx,x,floor,face,frame,tool,cargo);
      // Mantém indicadores de carga, seleção e iluminação abaixo.
    } else if (worker.gnomo) {
      const k=.76;
      ctx.drawImage(sprite.canvas, x-sprite.ox*k, floor-sprite.oy*k, sprite.w*k, sprite.h*k);
      polygon(ctx,[[x-6,floor-24],[x,floor-35],[x+6,floor-24]],"#6b8b50","#303b29",1);
      polygon(ctx,[[x-3,floor-18],[x+4,floor-18],[x+2,floor-12]],"#dbdccb","#838574",1);
    } else ctx.drawImage(sprite.canvas, x - sprite.ox, floor - sprite.oy, sprite.w, sprite.h);
    }
    const y = floor - (walking && frame % 2 ? 2 : 0);
    if (worker.cargo > 0) {
      ctx.fillStyle = "#24271c";
      ctx.fillRect(x - 10, y - 38, 20, 5);
      ctx.fillStyle = RESOURCE[worker.cargoType].color;
      ctx.fillRect(x - 9, y - 37, 18 * Math.min(1, worker.cargo / (worker.carryMax || WORKER.capacity)), 3);
    }
    if (worker.state === "ocioso" || worker.state === "armazem_cheio") {
      ctx.textAlign = "center";
      ctx.font = "13px 'Tiny5', 'Alegreya Sans', system-ui";
      ctx.fillStyle = worker.state === "ocioso" ? "#f0edc4" : "#ff9e85";
      ctx.strokeStyle = "#2a2116"; ctx.lineWidth = 3;
      const mark = worker.state === "ocioso" ? (Math.floor(time * 1.5 + worker.id) % 2 ? "z" : "Z") : "!";
      ctx.strokeText(mark, x + 9, y - 31); ctx.fillText(mark, x + 9, y - 31);
    }
    // anel de seleção e lampião (mesmo comportamento da camada de ambiente)
    const scale = activeVisualView?.scale || 1;
    if (!rival) {
      const radius = Math.max(15, 22 / scale);
      ctx.save(); ctx.lineWidth = (selected ? 1.8 : .9) / scale;
      ctx.setLineDash(selected ? [] : [3 / scale, 4 / scale]);
      oval(ctx, x, floor + 1, radius, radius * .47, selected ? "#efcb6a1c" : "#e9d5860c", selected ? "#ffe3a5" : "#d5e9ad90", ctx.lineWidth);
      ctx.restore();
    }
    if (daylightState(time).darkness > .04) {
      const sway = Math.sin(time * 7 + worker.id) * (worker.route.length ? 2 : .4);
      line(ctx, [[x - 5, y - 17], [x - 10, y - 10 + sway]], "#cba778", 1.7);
      drawLantern(ctx, x - 10, y - 7 + sway);
    }
  };
})();

// ---------- Partículas em pixel ----------
function pixelFx(view) {
  if (!view.pixelFx) view.pixelFx = { list: [], time: null, last: new WeakMap(), fireflies: [], butterflies: [] };
  return view.pixelFx;
}
// V101 (item 5): toda partícula com o MESMO formato (mesmos campos, mesma ordem). Com formatos
// variados (fumaça, folha, faísca...) o motor JS deixava de guardar os números dentro do objeto e
// cada p.x += ... criava um número novo na memória, por partícula, a cada quadro.
function pxSpawn(fx, p) {
  if (fx.list.length >= PIXEL_ART.maxParticles) fx.list.shift();
  fx.list.push({ kind: p.kind, x: +p.x || 0, y: +p.y || 0, vx: +p.vx || 0, vy: +p.vy || 0, g: +p.g || 0,
    floor: +p.floor || 0, ground: +p.ground || 0, life: +p.life || 0, age: 0, seed: +p.seed || 0,
    color: p.color || "", dark: Boolean(p.dark), big: Boolean(p.big), landed: false });
}
const LEAF_COLORS = ["#6c9a48", "#9cbf62", "#c9a33a", "#d9782c", "#8db248"];
const CHIP_COLORS = { madeira: ["#c89a5a", "#8a5a2e", "#e0bb80"], pedra: ["#b7b2a2", "#8a857a", "#d8d5c4"], ouro: ["#f8dc62", "#c99220", "#fff4bd"], comida: ["#e8603f", "#5f8d34", "#b8302a"], obra: ["#d9b47b", "#9c6f3e", "#e6e0d0"], terra: ["#8a6a42", "#6e5232", "#a88758"] };
// Lascas que pulam e caem no chão (madeira, pedra, ouro, frutos, obra, terra).
function pxChips(fx, x, y, palette, n = 2, power = 1) {
  for (let i = 0; i < n; i++) pxSpawn(fx, { kind: "chip", x: x + (pxRnd() - .5) * 6, y, floor: y + 4 + pxRnd() * 6, vx: (pxRnd() - .5) * 40 * power, vy: -(20 + pxRnd() * 30) * power, g: 160, life: 1.1 + pxRnd() * .5, color: palette[Math.floor(pxRnd() * palette.length)] });
}
// Golpe: faíscas e, em gente, gotas vermelhas; em prédio, poeira e lascas.
function pxHit(view, target, from) {
  const fx = pixelFx(view);
  const size = target.size || (target.isHall ? HALL_SIZE : 0);
  const [x, y] = size ? project(target.x + size / 2 + (pxRnd() - .5) * size * .6, target.y + size / 2 + (pxRnd() - .5) * size * .6, 8 + pxRnd() * 16) : project(target.x, target.y, 14);
  const melee = from && UNIT_TYPES[from.type]?.melee;
  if (size) { pxChips(fx, x, y, CHIP_COLORS.obra, 2, .8); pxSpawn(fx, { kind: "dust", x, y, vx: (pxRnd() - .5) * 8, vy: -4, life: .8 }); return; }
  if (melee || !from) for (let i = 0; i < 3; i++) pxSpawn(fx, { kind: "hit", x, y, vx: (pxRnd() - .5) * 60, vy: (pxRnd() - .7) * 50, life: .22 + pxRnd() * .1 });
  if (!target.isBuilding) for (let i = 0; i < 2; i++) pxSpawn(fx, { kind: "drop", x, y, floor: y + 12 + pxRnd() * 4, vx: (pxRnd() - .5) * 26, vy: -10 - pxRnd() * 20, g: 180, life: .9 });
}
function pixelFxUpdate(view, dt) {
  const fx = pixelFx(view), world = view.village, A = PIXEL_ART.art;
  if (dt > 0) {
    const list = view.drawableList || [];
    const rate = k => pxRnd() < -Math.expm1(-dt * k);
    // V96: aldeões do inimigo não geram partículas (V101: marcados uma vez, sem criar um conjunto por quadro)
    if (world.rival) for (const w of world.rival.workers) if (!w._rivalFx) w._rivalFx = true;
    for (const rec of list) {
      if (rec.node) {
        const n = rec.node;
        if (n.type === "madeira" && rate(.035)) {
          pxSpawn(fx, { kind: "leaf", x: rec.sx + (pxRnd() - .5) * 34, y: rec.sy - 36 - pxRnd() * 30, ground: rec.sy + pxRnd() * 6,
            vx: (pxRnd() - .3) * 6, vy: 9 + pxRnd() * 6, life: 5, seed: pxRnd() * 9, color: LEAF_COLORS[Math.floor(pxRnd() * LEAF_COLORS.length)] });
        } else if (n.type === "ouro" && rate(.5)) {
          pxSpawn(fx, { kind: "spark", x: rec.sx + (pxRnd() - .5) * 40, y: rec.sy - 4 - pxRnd() * 24, vx: 0, vy: -3, life: .7 });
        }
      } else if (rec.worker) {
        const w = rec.worker;
        if (w._rivalFx) continue;
        if (w.route?.length && w.motionMoving !== false && rate(2.5)) pxSpawn(fx, { kind: "dust", x: rec.sx + (pxRnd() - .5) * 6, y: rec.sy, vx: (pxRnd() - .5) * 6, vy: -2, life: .7 });
        // Lascas do trabalho: machado na madeira, picareta na pedra/ouro, martelo na obra, enxada na terra.
        const tg = w.target;
        // V96: madeira, pedra e ouro não soltam lascas por aldeão (pedra/ouro: a jazida inteira solta
        // poucas lascas encadeadas, em jazidas-visual.js; madeira: a árvore cai quando acaba).
        const perWorker = !(w.state === "coletando" && (tg?.type === "madeira" || tg?.type === "pedra" || tg?.type === "ouro"));
        if (tg && perWorker && (w.state === "coletando" || w.state === "construindo" || (w.state === "cultivando" && !w.fieldGoal)) && rate(2.4)) {
          const size = tg.size || (tg.isHall ? HALL_SIZE : 1);
          const [tx, ty] = w.state === "cultivando" ? [rec.sx + 10, rec.sy] : project(tg.x + size / 2, tg.y + size / 2, w.state === "construindo" ? 14 : 8);
          const pal = w.state === "construindo" ? CHIP_COLORS.obra : w.state === "cultivando" ? CHIP_COLORS.terra : CHIP_COLORS[tg.type] || CHIP_COLORS.terra;
          pxChips(fx, tx + (pxRnd() - .5) * 10, ty, pal, 1 + (pxRnd() < .4 ? 1 : 0));
        }
      } else if (rec.unit) {
        const u = rec.unit, last = fx.last.get(u);
        if (last && Math.hypot(u.x - last[0], u.y - last[1]) > .004 && rate(3)) pxSpawn(fx, { kind: "dust", x: rec.sx + (pxRnd() - .5) * 8, y: rec.sy, vx: (pxRnd() - .5) * 8, vy: -3, life: .8 });
        { const l = fx.last.get(u); if (l) { l[0] = u.x; l[1] = u.y; } else fx.last.set(u, [u.x, u.y]); } // V101: reaproveitado
      } else if (rec.boat) {
        const b = rec.boat, last = fx.last.get(b);
        if (last && Math.hypot(b.x - last[0], b.y - last[1]) > .002 && rate(14)) {
          const back = project(b.x - Math.cos(b.heading) * .55, b.y - Math.sin(b.heading) * .55);
          pxSpawn(fx, { kind: "foam", x: back[0] + (pxRnd() - .5) * 10, y: back[1] + 4 + (pxRnd() - .5) * 4, vx: (pxRnd() - .5) * 5, vy: 0, life: 1.4 });
        }
        if (rate(1.2)) pxSpawn(fx, { kind: "foam", x: rec.sx + (pxRnd() - .5) * 46, y: rec.sy + 6 + (pxRnd() - .5) * 8, vx: 0, vy: 0, life: .9 });
        { const l = fx.last.get(b); if (l) { l[0] = b.x; l[1] = b.y; } else fx.last.set(b, [b.x, b.y]); } // V101: reaproveitado
      }
      // Prédio muito danificado: fumaça escura e, abaixo de 35% de vida, fogo e brasas.
      const hurt = rec.building || (rec.hall ? world.hall : rec.enemyHall ? world.rival?.hall : null);
      if (hurt && (hurt.done !== false) && hurt.maxHp && hurt.hp < hurt.maxHp * .6 && hurt.hp > 0) {
        const size = hurt.size || HALL_SIZE, ratio = hurt.hp / hurt.maxHp;
        const spot = z => project(hurt.x + size * (.2 + pxRnd() * .6), hurt.y + size * (.2 + pxRnd() * .6), z);
        // Focos fixos de incêndio (sempre nos mesmos pontos do telhado).
        const fires = ratio < .35 ? 3 : ratio < .5 ? 1 : 0;
        if (rate(2)) { const [x, y] = spot(26 + pxRnd() * 16); pxSpawn(fx, { kind: "smoke", dark: true, x, y, vx: 4 + pxRnd() * 4, vy: -14 - pxRnd() * 6, life: 3 }); }
        for (let i = 0; i < fires; i++) {
          const u = .25 + hash(Math.floor(hurt.x) + i * 7, Math.floor(hurt.y) - i * 3) * .5, v = .25 + hash(Math.floor(hurt.y) + i * 11, Math.floor(hurt.x) + i) * .5;
          const [fx0, fy0] = project(hurt.x + size * u, hurt.y + size * v, 26 + i * 6);
          for (let k = 0; k < 2; k++) if (rate(9)) pxSpawn(fx, { kind: "flame", big: pxRnd() < .6, x: fx0 + (pxRnd() - .5) * 9, y: fy0 + (pxRnd() - .5) * 3, vx: (pxRnd() - .5) * 4, vy: -18 - pxRnd() * 12, life: .45 + pxRnd() * .35 });
          if (rate(2.5)) pxSpawn(fx, { kind: "smoke", dark: true, x: fx0, y: fy0 - 8, vx: 4 + pxRnd() * 3, vy: -16, life: 3.2 });
          if (rate(1.2)) pxSpawn(fx, { kind: "ember", x: fx0, y: fy0 - 4, vx: (pxRnd() - .5) * 8, vy: -22, life: 1.6, seed: pxRnd() * 9 });
        }
      }
      if (rec.building) {
        const b = rec.building;
        if (b.kind === "casa" && b.done && rate(1.6)) {
          const stage = Math.min(3, (b.owner || world).hall?.level || 1);
          const [cx, cy] = stage === 1 ? project(b.x + 1.45, b.y + .8, 42) : project(b.x + 1.475, b.y + .675, stage === 2 ? 58 : 74);
          pxSpawn(fx, { kind: "smoke", x: cx + (pxRnd() - .5) * 2, y: cy, vx: 3 + pxRnd() * 3, vy: -12 - pxRnd() * 5, life: 2.6 });
          if (pxRnd() < .12) pxSpawn(fx, { kind: "ember", x: cx, y: cy, vx: (pxRnd() - .5) * 6, vy: -16, life: 1.3, seed: pxRnd() * 9 });
        }
      }
    }
    // brilhos na água
    if (world.water && view.rect) {
      for (let i = 0; i < 6; i++) {
        if (!rate(14)) continue;
        const [wx, wy] = view.worldAt(pxRnd() * view.width, pxRnd() * view.height);
        const [tx, ty] = unproject(wx, wy);
        if (inside(Math.floor(tx), Math.floor(ty)) && world.water.waterAt(Math.floor(tx), Math.floor(ty)))
          pxSpawn(fx, { kind: pxRnd() < .2 ? "ripple" : "glint", x: wx, y: wy, vx: 0, vy: 0, life: .9 + pxRnd() * .6 });
      }
      // Peixe pulando (raro).
      if (rate(.35)) {
        const [wx, wy] = view.worldAt(pxRnd() * view.width, pxRnd() * view.height), [tx, ty] = unproject(wx, wy);
        if (inside(Math.floor(tx), Math.floor(ty)) && world.water.waterAt(Math.floor(tx), Math.floor(ty))) pxSpawn(fx, { kind: "fish", x: wx, y: wy, vx: (pxRnd() < .5 ? -1 : 1) * 14, vy: 0, life: .9 });
      }
    }
    const land = () => {
      const [wx, wy] = view.worldAt(pxRnd() * view.width, pxRnd() * view.height), [tx, ty] = unproject(wx, wy);
      return inside(Math.floor(tx), Math.floor(ty)) && !world.water?.waterAt(Math.floor(tx), Math.floor(ty)) ? [wx, wy] : null;
    };
    const day = daylightState(world.time).darkness < .2;
    // Rajadas de vento varrendo o capim.
    if (day && rate(.6)) { const p = land(); if (p) pxSpawn(fx, { kind: "wind", x: p[0], y: p[1], vx: 55 + pxRnd() * 20, vy: 8, life: 1.1 }); }
    // Borboletas de dia.
    const bf = fx.butterflies;
    if (!day) bf.length = 0;
    else if (bf.length < 7 && rate(.8)) { const p = land(); if (p) bf.push({ x: p[0], y: p[1] - 8, hx: p[0], hy: p[1] - 8, seed: pxRnd() * 9, color: ["#f3d36b", "#f0a4c0", "#e9eef5", "#f28a5b", "#a9b8f0"][Math.floor(pxRnd() * 5)], age: 0 }); }
  }
  for (let i = 0; i < fx.butterflies.length; i++) {
    const b = fx.butterflies[i]; b.age += dt;
    b.x = b.hx + Math.sin(b.age * .7 + b.seed) * 22 + Math.sin(b.age * 2.3) * 4;
    b.y = b.hy + Math.cos(b.age * .9 + b.seed * 2) * 9 + Math.sin(b.age * 5) * 2;
    if (b.age > 40 || !view.effectVisible(b.x, b.y, 40, 40)) fx.butterflies.splice(i--, 1);
  }
  for (const p of fx.list) {
    p.age += dt;
    if (p.g) {
      if (p.y < p.floor) { p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.y >= p.floor) { p.y = p.floor; p.age = Math.max(p.age, p.life - .6); } }
      continue;
    }
    if (p.kind === "ember") { p.x += (p.vx + Math.sin(p.age * 5 + p.seed) * 10) * dt; p.y += p.vy * dt; continue; }
    if (p.kind === "leaf") {
      if (p.y < p.ground) { p.x += (p.vx + Math.sin(p.age * 3 + p.seed) * 10) * dt; p.y += p.vy * dt; }
      else if (!p.landed) { p.landed = true; p.age = Math.max(p.age, p.life - 1.2); }
    } else { p.x += p.vx * dt; p.y += p.vy * dt; }
    if (p.kind === "smoke") { p.vx *= Math.exp(-dt * .3); p.vy *= Math.exp(-dt * .25); }
  }
  let write = 0;
  for (const p of fx.list) if (p.age < p.life) fx.list[write++] = p;
  fx.list.length = write;
}
function pixelFxDraw(ctx, view) {
  const fx = pixelFx(view), A = PIXEL_ART.art;
  const cell = (x, y, color, w = 1, h = 1) => { ctx.fillStyle = color; ctx.fillRect(Math.floor(x / A) * A, Math.floor(y / A) * A, A * w, A * h); };
  for (const p of fx.list) {
    if (!view.effectVisible(p.x, p.y, 20, 20)) continue;
    const k = p.age / p.life;
    // desaparecer em pixel: alterna quadros quando está sumindo
    if (k > .7 && (Math.floor(p.age * 20) + (p.x | 0)) % 3 === 0) continue;
    switch (p.kind) {
      case "leaf": cell(p.x, p.y, p.color); if (!p.landed && Math.floor(p.age * 6) % 2) cell(p.x + A, p.y, pxTone(p.color, -.3)); break;
      case "dust": { const s = k < .4 ? 1 : 2; cell(p.x - (s - 1) * A / 2, p.y - A, k < .5 ? "#b49b72cc" : "#9c876488", s, 1); break; }
      case "smoke": {
        const s = (k < .25 ? 1 : k < .6 ? 2 : 3) + (p.dark && k > .3 ? 1 : 0), tone = p.dark ? (k < .3 ? "#4a4440d0" : k < .65 ? "#3a3634b0" : "#2a282880") : k < .3 ? "#d8d2c4d0" : k < .65 ? "#aaa59ab0" : "#7d7a7380";
        cell(p.x - (s - 1) * A / 2, p.y - (s - 1) * A / 2, tone, s, s);
        if (s > 1) cell(p.x - (s - 1) * A / 2, p.y - (s - 1) * A / 2, "#ffffff22");
        break;
      }
      case "spark": {
        const big = k > .25 && k < .6;
        cell(p.x, p.y, "#fff7d0");
        if (big) { cell(p.x - A, p.y, "#f8dc62"); cell(p.x + A, p.y, "#f8dc62"); cell(p.x, p.y - A, "#f8dc62"); cell(p.x, p.y + A, "#f8dc62"); }
        break;
      }
      case "glint": {
        const big = k > .3 && k < .65;
        cell(p.x, p.y, "#f2fbff");
        if (big) { cell(p.x - A, p.y, "#bfe6ef"); cell(p.x + A, p.y, "#bfe6ef"); }
        break;
      }
      case "foam": cell(p.x, p.y, k < .5 ? "#f4f7efdd" : "#d8e6e2aa", k < .3 ? 2 : 1, 1); break;
      case "chip": cell(p.x, p.y, p.color); break;
      case "drop": cell(p.x, p.y, k < .5 ? "#b8202a" : "#7a1418"); break;
      case "hit": cell(p.x, p.y, k < .4 ? "#fffbe0" : "#ffcf5a"); break;
      case "flame": {
        const c = k < .25 ? "#fff2a0" : k < .55 ? "#ffb030" : k < .8 ? "#e8501c" : "#6a2a14cc";
        const w = p.big && k < .6 ? 2 : 1;
        cell(p.x - (w - 1) * A / 2, p.y, c, w, 1); if (k < .6) cell(p.x, p.y - A, k < .25 ? "#ffd860" : "#ff8a2a");
        if (p.big && k < .35) cell(p.x, p.y - A * 2, "#fff6c0");
        break;
      }
      case "ember": cell(p.x, p.y, Math.floor(p.age * 8) % 2 ? "#ffb347" : "#ff6a2a"); break;
      case "ripple": {
        const r = 3 + k * 12, c = k < .5 ? "#e4f4f6aa" : "#c4e0e666";
        for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; cell(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * .45, c); }
        break;
      }
      case "fish": {
        const h = Math.sin(k * Math.PI) * 16, fx2 = p.x, fy = p.y - h;
        cell(fx2, fy, "#c9d6dc"); cell(fx2 + Math.sign(p.vx) * A, fy - (k < .5 ? A : -A) * .5, "#8aa0a8");
        if (k < .15 || k > .85) { cell(p.x - A, p.y, "#f4f7ef"); cell(p.x + A, p.y, "#f4f7ef"); cell(p.x, p.y - A, "#e4f0f2"); }
        break;
      }
      case "wind": for (let i = 0; i < 3; i++) cell(p.x - i * A * 2, p.y - i * A * .4, k < .5 ? "#ffffff2a" : "#ffffff16", 2, 1); break;
    }
  }
  for (const b of fx.butterflies) {
    if (!view.effectVisible(b.x, b.y, 10, 10)) continue;
    const up = Math.floor(b.age * 12 + b.seed) % 2;
    cell(b.x, b.y, "#2a2016");
    cell(b.x - A, b.y - (up ? A : 0), b.color); cell(b.x + A, b.y - (up ? A : 0), b.color);
  }
}
// Vaga-lumes à noite (desenhados depois da escuridão, então brilham).
function pixelFireflies(view, dt) {
  const fx = pixelFx(view), world = view.village, dark = daylightState(world.time).darkness;
  const flies = fx.fireflies;
  if (dark < .3) { flies.length = 0; return; }
  while (flies.length < 22) {
    const [wx, wy] = view.worldAt(pxRnd() * view.width, pxRnd() * view.height);
    const [tx, ty] = unproject(wx, wy);
    if (!inside(Math.floor(tx), Math.floor(ty)) || world.water?.waterAt(Math.floor(tx), Math.floor(ty))) { flies.push({ x: wx, y: wy, dead: true }); continue; }
    flies.push({ x: wx, y: wy - 10 - pxRnd() * 20, seed: pxRnd() * 10 });
  }
  const ctx = view.ctx, A = PIXEL_ART.art, s = view.scale, d = view.dpr, t = world.time;
  ctx.save();
  ctx.setTransform(d * s, 0, 0, d * s, (view.rect.x - view.camera.x * s) * d, (view.rect.y - view.camera.y * s) * d);
  for (let i = 0; i < flies.length; i++) {
    const f = flies[i];
    if (f.dead) { flies.splice(i--, 1); continue; }
    f.x += Math.sin(t * .9 + f.seed) * dt * 8; f.y += Math.cos(t * 1.3 + f.seed * 2) * dt * 5;
    if (!view.effectVisible(f.x, f.y, 0, 0)) { flies.splice(i--, 1); continue; }
    const on = Math.sin(t * 2.5 + f.seed * 3) > -.2;
    if (!on) continue;
    const gx = Math.floor(f.x / A) * A, gy = Math.floor(f.y / A) * A;
    ctx.globalAlpha = dark;
    ctx.fillStyle = "#e9ff8a30"; ctx.fillRect(gx - A * 2, gy - A, A * 5, A * 3); ctx.fillRect(gx - A, gy - A * 2, A * 3, A * 5);
    ctx.fillStyle = "#f2ff9a66"; ctx.fillRect(gx - A, gy, A * 3, A); ctx.fillRect(gx, gy - A, A, A * 3);
    ctx.fillStyle = "#f4ffb0"; ctx.fillRect(gx, gy, A, A);
  }
  ctx.restore();
}

// ---------- Soldados e ovelhas: quadros prontos (bitmap) ----------
// O desenho vetorial original é feito uma vez por pose (passo, golpe e
// respiração em quadros) e depois só copiado. Barra de vida, seleção e o
// clarão de dano continuam ao vivo.
const pixelBodyCache = new Map(), pixelBodyStats = { builds: 0, hits: 0 };
// V100 (item 4): resolução das poses. No modo em blocos cada pixel da tela vale ~2,5 do mundo:
// 1,0 basta (2,25× menos memória) e as poses de todos os tipos cabem. Não usar menos que 1:
// a pixelização trabalha em células de 2×escala pixels e, fracionada (0,75 → 1,5 px), desmancha
// o soldado em riscos (testado).
function pxBodyScale() { return typeof view !== "undefined" && view?.lowRes ? 1 : 1.5; }
function pxBodyKey(key) { return key + "|" + pxBodyScale(); }
function pxBodyCanvas(key, W, H, AX, AY, paint, ckIn) {
  const S = pxBodyScale(), ck = ckIn || key + "|" + S;
  let c = pixelBodyCache.get(ck);
  if (c) { pixelBodyCache.delete(ck); pixelBodyCache.set(ck, c); pixelBodyStats.hits++; return c; }
  if (typeof document === "undefined") return null;
  c = document.createElement("canvas");
  if (!c || typeof c.getContext !== "function") return null;
  c.width = Math.ceil(W * S); c.height = Math.ceil(H * S);
  const cx = c.getContext("2d"); if (!cx) return null;
  cx.setTransform(S, 0, 0, S, AX * S, AY * S);
  const prepared = S === 1.5 ? SpriteParallel.take("b:"+key) : null; // o worker prepara em 1,5
  if (prepared) { cx.setTransform(1,0,0,1,0,0); cx.drawImage(prepared,0,0); prepared.close(); }
  else { paint(cx); pixelizeCanvas(c, PIXEL_ART.cell * S); }
  pixelBodyCache.set(ck, c); pixelBodyStats.builds++;
  if (pixelBodyCache.size > (S < 1.5 ? 1400 : 560)) { const old = pixelBodyCache.keys().next().value; pixelBodyCache.delete(old); }
  return c;
}
const PX_WARM = { queue: [], seen: new Set(), built: 0 };
let pxWarmScan = () => {}, pxWarmStep = () => {};
const TAU = Math.PI * 2, pxPhase = (v, n) => Math.floor((((v % TAU) + TAU) % TAU) / TAU * n) % n;

(() => {
  const baseUnit = drawUnit, W = 84, H = 80, AX = 42, AY = 66;
  drawUnit = function (ctx, unit, time, selected) {
    if(unit.jornadaBruxa && typeof PersonagensV125 !== "undefined") {
      const [bx,by]=project(unit.x,unit.y);
      if(PersonagensV125.draw(ctx,"bruxa",bx,by,unit.route.length?Math.floor(time*6)%4:0,unit.face||1)) {
        if(selected)oval(ctx,bx,by,14,7,"#d5a3de22","#c8a5d2",1);
        return;
      }
    }
    if(unit.jornadaBruxa){
      const [x,y]=project(unit.x,unit.y),s=workerSprite("#5d3a65","#49324f",unit.route.length?"walk":"idle",unit.route.length?Math.floor(time*6)%4:0,"","",unit.face||1);
      ctx.drawImage(s.canvas,x-s.ox,y-s.oy,s.w,s.h);
      polygon(ctx,[[x-9,y-28],[x-3,y-47],[x+8,y-28]],"#54315d","#251f2a",1);line(ctx,[[x+10,y-4],[x+10,y-37]],"#6e583d",2);oval(ctx,x+10,y-39,3,4,"#c7a3d6");
      if(selected)oval(ctx,x,y,14,7,"#d5a3de22","#c8a5d2",1);return;
    }
    const spec = UNIT_TYPES[unit.type];
    if (!PIXEL_ART.bodies || !spec || unit.type === "catapulta" || unit.type === "bombarda" || time - unit.hitAt < .12) return baseUnit(ctx, unit, time, selected);
    const moving = Math.hypot(unit.vx, unit.vy) > .05 && (unit.route.length || unit.goal);
    const attacking = unit.anim < .7;
    // V80: poses enxutas. A respiração só aparece parado; no golpe o passo fica fixo.
    // Antes passo x golpe x respiração x lado davam ~1300 poses por tipo e o cache
    // (420) era refeito o tempo todo nas batalhas (106 refeitos/s com 48 soldados).
    const stepQ = moving && !attacking ? pxPhase(unit.step, 8) : 0;
    const animQ = attacking ? Math.min(7, Math.floor(Math.max(0, unit.anim) / .7 * 8)) : 8;
    const idleQ = moving || attacking ? 0 : Math.floor(((time + unit.id * .37) * 4) % 8);
    // V101 (item 5): a chave da pose (texto) só é remontada quando a pose muda (antes: todo quadro)
    const S = pxBodyScale(), sig = (((((moving ? 1 : 0) * 8 + stepQ) * 9 + animQ) * 8 + idleQ) * 3 + (unit.face + 1));
    if (unit._pxSig !== sig || unit._pxS !== S || unit._pxType !== unit.type || unit._pxTeam !== unit.team) {
      unit._pxSig = sig; unit._pxS = S; unit._pxType = unit.type; unit._pxTeam = unit.team;
      unit._pxKey = ["u", unit.type, unit.team, unit.face, moving ? 1 : 0, stepQ, animQ, idleQ].join("|"); unit._pxCk = unit._pxKey + "|" + S;
    }
    const key = unit._pxKey;
    // pose já pronta: sem criar a função de desenho (antes era criada todo quadro, por soldado)
    let canvas = pixelBodyCache.get(unit._pxCk);
    if (canvas) { pixelBodyCache.delete(unit._pxCk); pixelBodyCache.set(unit._pxCk, canvas); pixelBodyStats.hits++; }
    else canvas = pxBodyCanvas(key, W, H, AX, AY, c => {
      const fake = Object.assign({}, unit, { x: 0, y: 0, step: (stepQ + .5) / 8 * TAU, anim: attacking ? (animQ + .5) / 8 * .7 : 1, hp: 1, maxHp: 1, hitAt: -1e9, id: 0 });
      baseUnit(c, fake, idleQ / 4, false);
    }, unit._pxCk);
    // Prepare one future pose; vector painting stays on main thread, pixel processing runs in worker.
    // (só na resolução 1,5, que é a do worker; a chave da próxima pose só é montada aqui)
    const nextIdle=moving||attacking?0:(idleQ+1)%8, nextStep=moving&&!attacking?(stepQ+1)%8:stepQ;
    const nextKey=S === 1.5 ? ["u",unit.type,unit.team,unit.face,moving?1:0,nextStep,animQ,nextIdle].join("|") : "";
    if (S === 1.5 && !pixelBodyCache.has(pxBodyKey(nextKey)) && SpriteParallel.canSchedule("b:"+nextKey)) {
      try { const raw=document.createElement("canvas"); raw.width=Math.ceil(W*1.5);raw.height=Math.ceil(H*1.5);
        const rc=raw.getContext("2d");rc.setTransform(1.5,0,0,1.5,AX*1.5,AY*1.5);
        const fake=Object.assign({},unit,{x:0,y:0,step:(nextStep+.5)/8*TAU,anim:attacking?(animQ+.5)/8*.7:1,hp:1,maxHp:1,hitAt:-1e9,id:0});
        baseUnit(rc,fake,nextIdle/4,false);SpriteParallel.pixels("b:"+nextKey,raw,PIXEL_ART.cell*1.5);
      } catch(e) { /* original synchronous rendering remains available */ }
    }
    if (!canvas) return baseUnit(ctx, unit, time, selected);
    const [x, y] = project(unit.x, unit.y);
    const big = spec.mounted || unit.type === "bombarda";
    if (selected) oval(ctx, x, y, big ? 19 : 14, big ? 9 : 7, unit.team === "jogador" ? "#7fb0ff22" : "#ff7a6622", unit.team === "jogador" ? "#b9d4ff" : "#ff9c88", 1.8);
    ctx.drawImage(canvas, x - AX, y - AY, W, H);
    // V62: sem barra de vida nos sprites.
  };
  // ---------- V100 (item 4): poses prontas antes de precisar ----------
  // Cada tipo de soldado que aparece (por time) enfileira suas 64 poses: 8 de passo, 16 de golpe
  // (parado e andando) e 8 de respiração, nos dois lados. A fila anda em segundo plano (2 ms
  // por quadro), então o golpe/passo novo já está pronto quando acontece — sem engasgo.
  const warm = PX_WARM;
  function poses() {
    const out = [];
    for (const face of [1, -1]) {
      for (let st = 0; st < 8; st++) out.push([face, 1, st, 8, 0]);
      for (const mv of [0, 1]) for (let an = 0; an < 8; an++) out.push([face, mv, 0, an, 0]);
      for (let id = 0; id < 8; id++) out.push([face, 0, 0, 8, id]);
    }
    return out;
  }
  // o desenho do soldado só lê tipo, time, lado, passo, golpe, velocidade, rota e alvo:
  // um soldado-modelo basta para preparar as poses de quem ainda nem existe
  const DEFAULTS = [["jogador", ["espadachim", "lanceiro", "arqueiro", "dardeiro", "batedor", "cavaleiro"]], ["rival", ["espadachim", "lanceiro", "arqueiro", "dardeiro", "batedor", "cavaleiro"]],
    ["fera", ["lobo"]], ["inimigo", ["bandido", "saqueador"]]];
  const enqueue = (unit, front) => {
    const k = unit.type + "|" + unit.team + "|" + pxBodyScale();
    if (warm.seen.has(k)) { if (front) warm.queue.sort((a, b) => (b.unit.type === unit.type && b.unit.team === unit.team) - (a.unit.type === unit.type && a.unit.team === unit.team)); return; }
    warm.seen.add(k);
    if (!UNIT_TYPES[unit.type] || unit.type === "catapulta" || unit.type === "bombarda") return;
    const jobs = poses().map(p => ({ unit, p }));
    if (front) warm.queue.unshift(...jobs); else warm.queue.push(...jobs);
  };
  const live = new WeakSet();
  pxWarmScan = function (world) {
    // soldados de verdade que apareceram: o tipo deles vai para a frente da fila (no mesmo quadro)
    for (const u of world.units || []) { if (u.dead || live.has(u)) continue; live.add(u); enqueue(u, true); }
    // no começo da partida: todos os tipos dos dois times, no fim da fila
    if (warm.scale !== pxBodyScale()) {
      warm.scale = pxBodyScale(); warm.seen.clear();
      for (const [team, types] of DEFAULTS) for (const type of types) if (UNIT_TYPES[type]) enqueue({ type, team, face: 1, x: 0, y: 0, vx: 0, vy: 0, route: [], goal: null, step: 0, anim: 1, hp: 1, maxHp: 1, hitAt: -1e9, id: 0 }, false);
    }
  };
  pxWarmStep = function (ms) {
    if (!PIXEL_ART.bodies || !warm.queue.length) return;
    const end = performance.now() + ms; let n = 0;
    while (warm.queue.length && (n === 0 || performance.now() < end)) {
      const { unit, p } = warm.queue.shift(), [face, mv, st, an, id] = p;
      const key = ["u", unit.type, unit.team, face, mv, st, an, id].join("|");
      if (pixelBodyCache.has(pxBodyKey(key))) continue;
      const attacking = an < 8;
      pxBodyCanvas(key, W, H, AX, AY, c => {
        const fake = Object.assign({}, unit, { x: 0, y: 0, face, vx: mv ? 1 : 0, vy: 0, route: mv ? [[0, 0]] : [], goal: null, target: null,
          step: (st + .5) / 8 * TAU, anim: attacking ? (an + .5) / 8 * .7 : 1, hp: 1, maxHp: 1, hitAt: -1e9, id: 0 });
        baseUnit(c, fake, id / 4, false);
      });
      n++; warm.built++;
    }
  };
})();

(() => {
  const baseSheep = drawSheep, W = 48, H = 40, AX = 24, AY = 30;
  drawSheep = function (ctx, sheep, time, selected) {
    if (!PIXEL_ART.bodies) return baseSheep(ctx, sheep, time, selected);
    const speed = Math.hypot(sheep.vx, sheep.vy), moving = speed > .05, running = sheep.state === "fugindo" && speed > .6;
    const stepQ = moving ? pxPhase(sheep.step, 8) : 0;
    const breatheQ = moving ? 0 : pxPhase(time * 2.2 + sheep.id, 6);
    const pose = sheep.state === "pastando" ? "p" : sheep.state === "alerta" || sheep.state === "capturada" ? "a" : running ? "r" : "n";
    const key = ["s", pose, moving ? 1 : 0, running ? 1 : 0, stepQ, breatheQ, sheep.face].join("|");
    const canvas = pxBodyCanvas(key, W, H, AX, AY, c => {
      const fake = Object.assign({}, sheep, { x: 0, y: 0, step: (stepQ + .5) / 8 * TAU, bleat: 0, id: 0 });
      baseSheep(c, fake, (breatheQ + .5) / 6 * TAU / 2.2, false);
    });
    if (!canvas) return baseSheep(ctx, sheep, time, selected);
    const [x, floor] = project(sheep.x, sheep.y);
    if (selected) oval(ctx, x, floor, 13, 6, "#e9bc5629", "#f9de9b", 1.8);
    ctx.drawImage(canvas, x - AX, floor - AY, W, H);
    const hop = running ? Math.abs(Math.sin(sheep.step)) * 3.4 : moving ? Math.abs(Math.sin(sheep.step)) * .8 : 0, y = floor - hop;
    if (sheep.state === "alerta" && sheep.bleat > 0) {
      ctx.textAlign = "center"; ctx.font = "800 12px 'Alegreya Sans', system-ui";
      ctx.lineWidth = 3; ctx.strokeStyle = "#2a2e20"; ctx.strokeText("!", x + 2, y - 20);
      ctx.fillStyle = "#ffe39b"; ctx.fillText("!", x + 2, y - 20);
    } else if (sheep.state === "fugindo" && sheep.bleat > .5) {
      ctx.textAlign = "center"; ctx.font = "italic 700 10px 'Alegreya Sans', system-ui";
      ctx.fillStyle = "#f8f0dccc"; ctx.fillText("béé!", x + sheep.face * 12, y - 19);
    }
  };
})();

// Golpes viram faíscas, gotas e lascas (só visual: nada na simulação muda).
(() => {
  const damage = Village.prototype.damage;
  Village.prototype.damage = function (target, amount, from, angle) {
    try {
      const view = activeVisualView;
      if (view?.pixelFx && amount > 0 && target && !target.dead && typeof document !== "undefined") {
        const fx = view.pixelFx;
        if (!fx.hitAt || view.village.time - fx.hitAt > .02 || pxRnd() < .5) { fx.hitAt = view.village.time; pxHit(view, target, from); }
      }
    } catch (e) { /* camada visual */ }
    return damage.call(this, target, amount, from, angle);
  };
})();

// ---------- Textos do mapa fora da grade de pixels ----------
// Durante o desenho do mundo, os textos são guardados e escritos depois da
// pixelização, nítidos. Os números flutuantes ganham a etiqueta das marcas
// de Voss no mapa (caixa escura, borda colorida).
const pixelText = { queue: null, ctx: null };
function pxTextBegin(ctx) {
  if (pixelText.queue || !ctx || typeof ctx.getTransform !== "function") return;
  const queue = pixelText.queue = []; pixelText.ctx = ctx;
  const record = op => function (text, x, y, maxWidth) {
    queue.push({ op, text, x, y, maxWidth, m: this.getTransform(), font: this.font, fill: this.fillStyle, stroke: this.strokeStyle,
      lw: this.lineWidth, align: this.textAlign, base: this.textBaseline, alpha: this.globalAlpha });
  };
  ctx.fillText = record("fill"); ctx.strokeText = record("stroke");
}
function pxTextEnd(view) {
  const ctx = pixelText.ctx, queue = pixelText.queue;
  if (!queue) return;
  pixelText.queue = null; pixelText.ctx = null;
  delete ctx.fillText; delete ctx.strokeText;
  if (!queue.length) return;
  const d = view?.dpr || 1;
  ctx.save();
  for (const e of queue) {
    const floater = /800/.test(e.font) && /15px/.test(e.font) && /system-ui/.test(e.font);
    if (floater) {
      if (e.op !== "fill" || !e.m) continue;
      const sx = (e.m.a * e.x + e.m.c * e.y + e.m.e) / d, sy = (e.m.b * e.x + e.m.d * e.y + e.m.f) / d;
      ctx.setTransform(d, 0, 0, d, 0, 0);
      ctx.globalAlpha = e.alpha;
      ctx.font = "700 12px 'Alegreya Sans', system-ui";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const w = ctx.measureText(String(e.text)).width + 14;
      ctx.fillStyle = "#1d1410e0"; ctx.fillRect(Math.round(sx - w / 2), Math.round(sy - 15), Math.round(w), 20);
      ctx.strokeStyle = e.fill; ctx.lineWidth = 1; ctx.strokeRect(Math.round(sx - w / 2) + .5, Math.round(sy - 15) + .5, Math.round(w) - 1, 19);
      ctx.fillStyle = e.fill; ctx.fillText(e.text, sx, sy - 5);
      continue;
    }
    if (e.m) ctx.setTransform(e.m);
    ctx.font = e.font; ctx.textAlign = e.align; ctx.textBaseline = e.base; ctx.globalAlpha = e.alpha; ctx.lineWidth = e.lw;
    if (e.op === "fill") { ctx.fillStyle = e.fill; e.maxWidth === undefined ? ctx.fillText(e.text, e.x, e.y) : ctx.fillText(e.text, e.x, e.y, e.maxWidth); }
    else { ctx.strokeStyle = e.stroke; e.maxWidth === undefined ? ctx.strokeText(e.text, e.x, e.y) : ctx.strokeText(e.text, e.x, e.y, e.maxWidth); }
  }
  ctx.restore();
}

// ---------- Grade de pixels do quadro ----------
function pxFramePixelate(view) {
  if (!PIXEL_ART.frame || typeof document === "undefined") return;
  const canvas = view.canvas, ctx = view.ctx;
  const block = Math.max(PIXEL_ART.minBlock, Math.round(PIXEL_ART.art * view.scale * view.dpr));
  if (!canvas || !(canvas.width > 0) || block < 2) return;
  const sw = Math.ceil(canvas.width / block), sh = Math.ceil(canvas.height / block);
  if (!view.pixelFrame) { view.pixelFrame = document.createElement("canvas"); view.pixelFrameCtx = view.pixelFrame.getContext("2d"); }
  const small = view.pixelFrame, sctx = view.pixelFrameCtx;
  if (!sctx) return;
  if (small.width !== sw || small.height !== sh) { small.width = sw; small.height = sh; }
  sctx.setTransform(1, 0, 0, 1, 0, 0);
  sctx.imageSmoothingEnabled = true;
  // V98: canvas transparente (chão na GPU): o rascunho é SUBSTITUÍDO a cada quadro;
  // somar ao quadro anterior acumulava as sombras semitransparentes até ficarem pretas.
  if (view.gpuGround) sctx.clearRect(0, 0, small.width, small.height);
  sctx.drawImage(canvas, 0, 0, canvas.width, canvas.height, 0, 0, canvas.width / block, canvas.height / block);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  // V98: com o chão na GPU este canvas é transparente; a versão em blocos SUBSTITUI a
  // original (senão sombras e bordas semitransparentes somariam duas vezes).
  if (view.gpuGround) ctx.globalCompositeOperation = "copy";
  ctx.drawImage(small, 0, 0, canvas.width / block, canvas.height / block, 0, 0, canvas.width, canvas.height);
  ctx.restore();
  view.pixelBlock = block;
}

// Partículas, vaga-lumes, pixelização e textos acontecem logo depois da luz
// do dia/noite. O que vem depois (etiquetas de campanha, fichas de tropas)
// já é desenhado nítido por cima.
(() => {
  const baseEnvironment = drawEnvironment;
  drawEnvironment = function (view) {
    try {
      if (view && view.village && view.rect && view.ctx && typeof view.effectVisible === "function") {
        const fx = pixelFx(view), t = view.village.time;
        const dt = fx.time === null ? 0 : Math.max(0, Math.min(.25, t - fx.time));
        fx.time = t; fx.dt = dt;
        pixelFxUpdate(view, dt);
        const ctx = view.ctx, s = view.scale, d = view.dpr;
        ctx.save();
        ctx.setTransform(d * s, 0, 0, d * s, (view.rect.x - view.camera.x * s) * d, (view.rect.y - view.camera.y * s) * d);
        pixelFxDraw(ctx, view);
        ctx.restore();
      }
    } catch (e) { /* camada visual: nunca interrompe o quadro */ }
    const result = baseEnvironment(view);
    try {
      if (view && view.village && view.rect && view.ctx) {
        if (view.pixelFx) pixelFireflies(view, view.pixelFx.dt || 0);
        pxFramePixelate(view);
      }
    } catch (e) { /* camada visual */ }
    try { if (pixelText.ctx === view?.ctx) pxTextEnd(view); } catch (e) { pixelText.queue = null; }
    return result;
  };
})();

(() => {
  Ganchos.camada(VillageMap.prototype, "draw", "pixel-arte:textos-e-poses", baseDraw => function (selection) {
    try { if (PIXEL_ART.frame && typeof document !== "undefined") pxTextBegin(this.ctx); } catch (e) { pixelText.queue = null; }
    try { return baseDraw.call(this, selection); }
    finally {
      try { pxTextEnd(this); } catch (e) { pixelText.queue = null; }
      // V100 (item 4): poses dos soldados preparadas em segundo plano
      try { pxWarmScan(this.village); pxWarmStep(2); } catch (e) { /* camada visual */ }
    }
  });
})();

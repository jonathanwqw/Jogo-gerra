"use strict";
// V181: todas as vilas do Comandante que esta tela enxerga (no PvP são duas: a sua e a do adversário)
function comandantesDe(v){const out=[];for(const g of [v?.gnomes,v?.gnomes2,v?.rival?.gnomes,v?.rival?.gnomes2])if(g&&!out.includes(g))out.push(g);return out;}
// V84: profundidade de desenho dos prédios. Muro (1 casa) usa o centro da casa:
// quem está na frente do muro é desenhado por cima dele, e quem está atrás fica atrás.
// Antes o muro tinha o mesmo desvio dos prédios altos (+1,5) e cobria o soldado da frente.
function buildingDepth(b) {
  return BUILDINGS[b.kind]?.wall ? b.x + b.y + 1 : b.x + b.y + b.size + 1.5;
}
const RENDER_QUALITY = .9; // V34: resolução 5% menor (era .95)

const TILE_X = 32;
const TILE_Y = 16;
let MAP_WIDTH = SIZE * TILE_X;
let MAP_HEIGHT = 2 * SIZE * TILE_Y;
const project = (x, y, z = 0) => [(x - y) * TILE_X, (x + y) * TILE_Y - z];
const unproject = (x, y) => [(y / TILE_Y + x / TILE_X) / 2, (y / TILE_Y - x / TILE_X) / 2];
const diamond = (x, y, w = 1, h = w, z = 0) => [
  project(x, y, z), project(x + w, y, z), project(x + w, y + h, z), project(x, y + h, z)
];

function polygon(ctx, points, fill, stroke, width = 1) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.lineWidth = width; ctx.strokeStyle = stroke; ctx.stroke(); }
}

function line(ctx, points, color, width = 1) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function oval(ctx, x, y, w, h, color, stroke, width = 1) {
  ctx.beginPath();
  ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
  if (color) { ctx.fillStyle = color; ctx.fill(); }
  if (stroke) { ctx.lineWidth = width; ctx.strokeStyle = stroke; ctx.stroke(); }
}

function hasPoint(points, x, y) {
  let result = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) result = !result;
  }
  return result;
}

function prism(ctx, x, y, w, h, bottom, top, palette, stroke = "#383829") {
  const base = diamond(x, y, w, h, bottom);
  const roof = diamond(x, y, w, h, top);
  polygon(ctx, [base[3], base[2], roof[2], roof[3]], palette[0], stroke);
  polygon(ctx, [base[1], base[2], roof[2], roof[1]], palette[1], stroke);
  polygon(ctx, roof, palette[2], stroke);
  return roof;
}

const CHUNK = 16;
const OVERVIEW = .25;
const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const mix = (a, b, t) => {
  const [r1, g1, b1] = hex(a), [r2, g2, b2] = hex(b);
  return "rgb(" + Math.round(r1 + (r2 - r1) * t) + "," + Math.round(g1 + (g2 - g1) * t) + "," + Math.round(b1 + (b2 - b1) * t) + ")";
};

const rgbOf = c => c[0] === "#" ? hex(c) : c.match(/\d+/g).slice(0, 3).map(Number);
const mixAny = (a, b, t) => { const p = rgbOf(a), q = rgbOf(b); return "rgb(" + p.map((v, i) => Math.round(v + (q[i] - v) * t)).join(",") + ")"; };

function tileLook(village, x, y) {
  if (!village.tileLooks) village.tileLooks = new Array(SIZE * SIZE);
  const key = indexOfTile(x, y);
  return village.tileLooks[key] || (village.tileLooks[key] = computeTileLook(village, x, y));
}

function computeTileLook(village, x, y) {
  const random = hash(x, y);
  const clearing = distanceSq(x + .5, y + .5, 20 + OFF, 20 + OFF) < 28 + random * 12;
  const paths = (x === 22 + OFF && y >= 20 + OFF && y <= 27 + OFF) || (y === 17 + OFF && x >= 19 + OFF && x <= 25 + OFF);
  if (clearing || paths) {
    return { color: mix("#9e9c60", "#aea96d", random), stroke: "#a3a266", sand: true, random };
  }
  const f = village.forest[indexOfTile(x, y)];
  const meadow = fbm(x / 9, y / 9, 23);
  // V74: variação suave pelo campo; pouca diferença entre casas vizinhas (sem "malha")
  const t = clamp((meadow - .35) * 1.6 + (random - .5) * .06, 0, 1);
  // Chão da floresta escurece aos poucos conforme a densidade (sem bordas marcadas).
  const shade = clamp((f - .5) / .2, 0, 1) * .55;
  const color = mix(mix("#7d8c4c", "#9aa862", t).replace(/rgb\((\d+),(\d+),(\d+)\)/, (_, r, g, b) =>
    "#" + [r, g, b].map(v => Number(v).toString(16).padStart(2, "0")).join("")), "#5f6e3b", shade);
  return { color, stroke: "#82915155", sand: false, random, meadow, forestFloor: shade > .3 };
}

function paintTile(ctx, village, x, y) {
  const look = tileLook(village, x, y);
  const { random } = look;
  polygon(ctx, diamond(x, y), look.color, look.stroke, .55);
  const [sx, sy] = project(x + .18 + hash(x + 6, y) * .6, y + .2 + hash(x, y * 2) * .55);
  if (random < .45) {
    const color = look.sand ? "#7a7a463e" : look.forestFloor ? "#3f5428a0" : "#4c642e72";
    line(ctx, [[sx - 4, sy - 2], [sx, sy], [sx + 3, sy - 3]], color, .9);
    line(ctx, [[sx, sy], [sx - 1, sy - 4]], color, .8);
  }
  if (random > .24) {
    ctx.fillStyle = look.sand ? "#e4c98375" : look.forestFloor ? "#a6a06a44" : "#d4d7966b";
    ctx.fillRect(sx + 5, sy + 2, 2, 1);
    ctx.fillRect(sx - 5, sy + 8, 2, 1);
  }
  if (!look.sand && !look.forestFloor && look.meadow > .62 && random > .7) {
    const petals = random > .85 ? "#f1e3a2d0" : "#e9b9c6c0";
    oval(ctx, sx + 2, sy, 1.5, 1.2, petals);
    oval(ctx, sx + 6, sy + 3, 1.3, 1.05, petals);
    oval(ctx, sx - 3, sy + 5, 1.2, 1, petals);
  } else if (random > .93 && !look.sand) {
    oval(ctx, sx + 2, sy, 1.4, 1.2, "#e7d899c2");
  }
  // V137: a parede de terra da borda só existe onde a borda é terra (no mar ela virava riscos e triângulos)
  if ((x === SIZE - 1 || y === SIZE - 1) && !village?.water?.waterAt(x, y)) paintEdge(ctx, x, y);
}

function paintEdge(ctx, x, y) {
  if (y === SIZE - 1) {
    const a = project(x, SIZE), b = project(x + 1, SIZE);
    polygon(ctx, [a, b, [b[0], b[1] + 34], [a[0], a[1] + 34]], "#4b4b34", "#2f372b", 1);
    line(ctx, [[a[0] + 16, a[1] + 10], [a[0] + 16, a[1] + 22 + hash(x, y) * 8]], "#292b234f");
    line(ctx, [a, b], "#9baa64", 1.7);
  }
  if (x === SIZE - 1) {
    const a = project(SIZE, y), b = project(SIZE, y + 1);
    polygon(ctx, [a, b, [b[0], b[1] + 34], [a[0], a[1] + 34]], "#66563a", "#3b4331", 1);
    line(ctx, [[a[0] - 16, a[1] + 10], [a[0] - 16, a[1] + 22 + hash(y, x) * 8]], "#292b234f");
    line(ctx, [a, b], "#9baa64", 1.7);
  }
}

const CHUNK_BOUNDS = new Map(); // V101 (item 5): calculado uma vez por bloco (antes: objeto novo por chamada)
function chunkBounds(cx, cy) {
  const k = cx * 4096 + cy, hit = CHUNK_BOUNDS.get(k); if (hit) return hit;
  const b = chunkBoundsRaw(cx, cy); CHUNK_BOUNDS.set(k, b); return b;
}
function chunkBoundsRaw(cx, cy) {
  const x0 = cx * CHUNK, y0 = cy * CHUNK;
  return {
    x0, y0,
    left: (x0 - y0 - CHUNK) * TILE_X - 10, right: (x0 + CHUNK - y0) * TILE_X + 10,
    top: (x0 + y0) * TILE_Y - 10, bottom: (x0 + y0 + 2 * CHUNK) * TILE_Y + 50
  };
}

// V98: o aparelho tem WebGL? (testado uma vez, antes de criar o canvas do mapa)
function gpuGroundAvailable() {
  try {
    if (typeof document === "undefined" || typeof WebGLRenderingContext === "undefined") return false;
    // experimental e opcional: só liga se o jogador marcar "Chão pela placa de vídeo"
    if (typeof localStorage === "undefined" || localStorage.getItem("aldeia-gpu") !== "1") return false;
    const c = document.createElement("canvas"), g = c.getContext("webgl");
    const ok = Boolean(g && g instanceof WebGLRenderingContext);
    g?.getExtension("WEBGL_lose_context")?.loseContext();
    return ok;
  } catch (e) { return false; }
}
function renderChunk(village, cx, cy) {
  const bounds = chunkBounds(cx, cy);
  return { canvas: null, ctx: null, bounds, used: 0, nextTile: 0, ready: false };
}

// V100 (item 3): resolução dos blocos do terreno. No modo em blocos (resolucao-blocos.js) cada
// pixel da tela vale ~2,5 do mundo: metade da resolução não muda o visual e faz os 64 blocos
// caberem na memória (0,6 MB cada em vez de 2,3 MB) — então dá para ter o mapa inteiro pronto.
let CHUNK_RES = 1, CHUNK_KEEP = 28;
function advanceChunk(chunk, village, deadline) {
  const b = chunk.bounds;
  if (!chunk.canvas) {
    const res = chunk.res = CHUNK_RES;
    chunk.canvas = document.createElement("canvas");
    chunk.canvas.width = Math.ceil((b.right - b.left) * res); chunk.canvas.height = Math.ceil((b.bottom - b.top) * res);
    chunk.ctx = chunk.canvas.getContext("2d"); chunk.ctx.scale(res, res); chunk.ctx.translate(-b.left, -b.top);
  }
  while (chunk.nextTile < CHUNK * CHUNK) {
    const tile = chunk.nextTile++, x = b.x0 + tile % CHUNK, y = b.y0 + Math.floor(tile / CHUNK);
    if (inside(x, y)) paintTile(chunk.ctx, village, x, y);
    if (chunk.nextTile % 8 === 0 && performance.now() >= deadline) break;
  }
  chunk.ready = chunk.nextTile === CHUNK * CHUNK;
}

function overviewTile(ctx, village, x, y) {
  const look = tileLook(village, x, y);
  const pts = diamond(x - .02, y - .02, 1.04);
  polygon(ctx, pts, look.color);
  const node = village.nodes.get(indexOfTile(x, y));
  if (node && node.type === "madeira") {
    const [sx, sy] = project(x + .5, y + .5);
    polygon(ctx, [[sx - 15, sy + 2], [sx, sy - 44], [sx + 15, sy + 2]], "#3f5530");
    polygon(ctx, [[sx - 15, sy + 2], [sx, sy - 44], [sx + 1, sy + 3]], "#5d7340");
  }
}

function renderOverview(village) {
  const layer = document.createElement("canvas");
  layer.width = Math.ceil((2 * MAP_WIDTH + 20) * OVERVIEW);
  layer.height = Math.ceil((MAP_HEIGHT + 70) * OVERVIEW);
  const ctx = layer.getContext("2d");
  ctx.scale(OVERVIEW, OVERVIEW);
  ctx.translate(MAP_WIDTH + 10, 50);
  const base = diamond(0, 0, SIZE);
  const under = base.map(([x, y]) => [x, y + 34]);
  // V137: o mapa é sempre uma ilha cercada de mar (a água é gerada depois desta camada, então
  // o teste antigo "sem água" sempre passava e as laterais de terra apareciam como uma faixa
  // marrom no mar). Laterais só em mapas marcados explicitamente como sem mar.
  if (village.semMar) {
    polygon(ctx, [base[3], base[2], under[2], under[3]], "#4b4b34");
    polygon(ctx, [base[1], base[2], under[2], under[1]], "#66563a");
  }
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) overviewTile(ctx, village, x, y);
  return { canvas: layer, ctx };
}

// Sprites pré-desenhados (2× de resolução) para árvores, arbustos e rochas.
const SPRITE_SCALE = 2;
function makeSprite(w, h, ax, ay, paint) {
  const canvas = document.createElement("canvas");
  canvas.width = w * SPRITE_SCALE;
  canvas.height = h * SPRITE_SCALE;
  const ctx = canvas.getContext("2d");
  ctx.scale(SPRITE_SCALE, SPRITE_SCALE);
  const shape = paint(ctx, ax, ay).map(([px, py]) => [px - ax, py - ay]);
  return { canvas, w, h, ax, ay, shape };
}
const spriteCache = {};
function spriteFor(node) {
  const random = hash(node.x, node.y);
  if (node.type === "madeira") {
    const v = Math.floor(random * 14);
    const key = "t" + v;
    return spriteCache[key] || (spriteCache[key] = makeSprite(76, 96, 38, 82, (ctx, x, y) => tree(ctx, x, y, (v + .5) / 14)));
  }
  if (node.type === "comida") {
    const v = Math.floor(random * 6);
    const key = "b" + v;
    return spriteCache[key] || (spriteCache[key] = makeSprite(66, 44, 32, 32, (ctx, x, y) => bush(ctx, x, y, (v + .5) / 6)));
  }
  const gold = node.type === "ouro";
  const v = Math.floor(random * 4);
  const key = (gold ? "g" : "s") + v;
  return spriteCache[key] || (spriteCache[key] = makeSprite(64, 46, 31, 35, (ctx, x, y) => rocks(ctx, x, y, gold, (v + .5) / 4)));
}

function drawCarcass(ctx, x, y, node) {
  const k = .6 + .4 * clamp(node.amount / SHEEP.food, 0, 1);
  oval(ctx, x + 2, y + 1, 13 * k, 4.5 * k, "#3e502a70");
  ctx.save();
  ctx.translate(x, y - 2);
  ctx.scale(node.face || 1, 1);
  oval(ctx, 0, 0, 10 * k, 4.6 * k, "#d9d1bd", "#7d7563", 1);
  for (const [dx, dy] of [[-5, -2], [0, -3], [5, -2], [-2, 1]]) oval(ctx, dx * k, dy * k, 3 * k, 2.2 * k, "#ebe5d4");
  oval(ctx, 10 * k, 1, 3.2, 2.2, "#3b3330", "#211b18", .8);
  line(ctx, [[-4 * k, 3], [-7 * k, 5]], "#3b3330", 1.6);
  line(ctx, [[3 * k, 3], [6 * k, 5]], "#3b3330", 1.6);
  ctx.restore();
  return [[x - 14, y + 4], [x - 12, y - 10], [x + 14, y - 10], [x + 15, y + 4]];
}

function drawSheep(ctx, sheep, time, selected) {
  const [x, floor] = project(sheep.x, sheep.y);
  const speed = Math.hypot(sheep.vx, sheep.vy);
  const moving = speed > .05;
  const running = sheep.state === "fugindo" && speed > .6;
  const phase = sheep.step;
  const hop = running ? Math.abs(Math.sin(phase)) * 3.4 : moving ? Math.abs(Math.sin(phase)) * .8 : 0;
  const breathe = moving ? 0 : Math.sin(time * 2.2 + sheep.id) * .35;
  const y = floor - hop;
  oval(ctx, x + 1, floor + 1, 9.5 - hop * .6, 3.6 - hop * .2, "#3a472a80");
  if (selected) oval(ctx, x, floor, 13, 6, "#e9bc5629", "#f9de9b", 1.8);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sheep.face, 1);
  // Pernas: passada alternada; na corrida, abrem e fecham (galope).
  const swing = moving ? Math.sin(phase) * (running ? 3.2 : 1.8) : 0;
  const legs = [[-5, swing], [-2.5, -swing], [3, -swing], [5.5, swing]];
  for (const [lx, sw] of legs) line(ctx, [[lx, -5], [lx + sw, 0 + hop]], "#3b3330", 1.7);
  // Corpo de lã com tufos
  oval(ctx, 0, -9 + breathe, 8.6, 5.6, "#ece6d4", "#857c68", 1);
  for (const [dx, dy, r] of [[-5, -12, 3], [-1, -13.5, 3.3], [3.5, -12.8, 3], [-6.5, -8.5, 2.6], [6, -9.5, 2.5]]) {
    oval(ctx, dx, dy + breathe, r, r * .85, "#f7f3e6");
  }
  oval(ctx, -8.2, -10 + breathe, 2, 1.8, "#f1ecdc", "#857c68", .7);
  // Cabeça: baixa ao pastar, erguida em alerta, esticada na fuga.
  let hx = 9.5, hy = -11, tilt = 0;
  if (sheep.state === "pastando" && !moving) {
    const chew = Math.sin(time * 6 + sheep.id * 2) * .5;
    hx = 9; hy = -3.6 + chew; tilt = .9;
  } else if (sheep.state === "alerta" || sheep.state === "capturada") {
    hx = 9; hy = -14; tilt = -.25;
  } else if (running) {
    hx = 11; hy = -10; tilt = .15;
  }
  line(ctx, [[6, -10], [hx - 1.5, hy + 1]], "#ddd6c2", 3.4);
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(tilt);
  oval(ctx, 0, 0, 3.4, 2.5, "#3b3330", "#1f1916", .8);
  oval(ctx, -1.6, -2.1, 1.6, .9, "#4a403b");
  oval(ctx, 1, -.6, .55, .55, "#f3ead6");
  ctx.restore();
  ctx.restore();
  if (sheep.state === "alerta" && sheep.bleat > 0) {
    ctx.textAlign = "center";
    ctx.font = "800 12px 'Alegreya Sans', system-ui";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#2a2e20";
    ctx.strokeText("!", x + 2, y - 20);
    ctx.fillStyle = "#ffe39b";
    ctx.fillText("!", x + 2, y - 20);
  } else if (sheep.state === "fugindo" && sheep.bleat > .5) {
    ctx.textAlign = "center";
    ctx.font = "italic 700 10px 'Alegreya Sans', system-ui";
    ctx.fillStyle = "#f8f0dccc";
    ctx.fillText("béé!", x + sheep.face * 12, y - 19);
  }
}

function tree(ctx, x, y, random) {
  const height = 46 + random * 18;
  const lean = (random - .5) * 8;
  oval(ctx, x + 8, y + 2, 23, 8, "#2f482b70");
  polygon(ctx, [[x - 3, y - 20], [x + 3, y - 20], [x + 4, y + 1], [x - 4, y + 3]], "#826646", "#495332");
  line(ctx, [[x - 1, y - 20], [x - 1, y]], "#b38b55", 1.3);
  for (const [size, start, light, shade] of [
    [.82, .27, "#566d3d", "#374d2d"], [.69, .45, "#647b47", "#425933"], [.57, .63, "#7d8d52", "#4e6437"]
  ]) {
    const sy = y - height * start;
    const tx = x + lean;
    const reach = 30 * size;
    const peak = [tx, y - height * (start + .44)];
    const front = [tx + 2, sy + 6];
    const left = [x - reach, sy];
    const right = [x + reach, sy - 1];
    polygon(ctx, [peak, left, [x - reach * .42, sy + 4], front, right], shade, "#344b2d", 1.1);
    polygon(ctx, [peak, left, [x - reach * .42, sy + 4], front], light);
    line(ctx, [peak, [x - reach * .62, sy - 2]], "#a2ae6662", 1);
    line(ctx, [[x - reach * .5, sy], [front[0] - 3, front[1] - 1]], "#abb27141", .8);
  }
  return [[x + lean, y - height * 1.07], [x + 26, y - 13], [x + 15, y + 2], [x - 14, y + 2], [x - 26, y - 12]];
}

function bush(ctx, x, y, random) {
  oval(ctx, x + 4, y + 1, 26, 8, "#3e502a80");
  for (const [dx, dy, w, h] of [[-13, -8, 11, 10], [4, -11, 16, 13], [13, -5, 12, 9], [-6, -4, 14, 9]]) {
    oval(ctx, x + dx, y + dy, w, h, "#536b3d", "#3c5433");
    oval(ctx, x + dx - 2, y + dy - 3, w * .75, h * .6, "#71854b");
  }
  for (const [dx, dy] of [[-17, -9], [-9, -15], [-4, -5], [5, -12], [1, -20], [15, -6], [12, -14], [7, -3]]) {
    oval(ctx, x + dx + random * 3, y + dy, 3.15, 3, "#a4473c", "#764236", .65);
    oval(ctx, x + dx + random * 3 - 1, y + dy - 1, 1.65, 1.4, "#ed8b63");
  }
  return [[x - 25, y - 3], [x - 22, y - 16], [x - 2, y - 25], [x + 18, y - 20], [x + 27, y - 8], [x + 21, y + 5], [x - 12, y + 5]];
}

function rocks(ctx, x, y, gold, random) {
  oval(ctx, x + 3, y + 3, 26, 8, "#3c492f71");
  const colors = gold ? ["#b08341", "#94653b", "#d7ad59"] : ["#a4a89c", "#707a73", "#c4c6ae"];
  for (const [dx, dy, s] of [[-8, -8, 1], [10, -1, .78], [-15, 1, .57]]) {
    const px = x + dx, py = y + dy;
    const pts = [[-14, -3], [-10, -14], [0, -18], [13, -11], [16, 1], [3, 6], [-11, 4]]
      .map(([xx, yy]) => [px + xx * s, py + yy * s]);
    polygon(ctx, pts, colors[0], "#5b5e43");
    const center = [px + 1 * s, py - 6 * s];
    polygon(ctx, [pts[2], pts[3], pts[4], pts[5], center], colors[1]);
    polygon(ctx, [pts[0], pts[1], pts[2], pts[3], center], colors[2]);
    line(ctx, [pts[1], pts[2], pts[3]], gold ? "#e6c372" : "#d8d8c3");
    if (gold) polygon(ctx, [[px - 7 * s, py - 3 * s], [px - 3 * s, py - 10 * s], [px + 3 * s, py - 12 * s],
      [px + 5 * s, py - 8 * s], [px - 1 * s, py - 3 * s]], "#f6d57a", "#c58f44", .8);
  }
  if (gold && random > .35) oval(ctx, x + 13, y - 7, 2.2, 1.25, "#f8dea2");
  return [[x - 27, y + 5], [x - 23, y - 17], [x - 8, y - 27], [x + 6, y - 23], [x + 24, y - 10], [x + 27, y + 2], [x + 14, y + 7]];
}

function drawHall(ctx, village) {
  const { x, y, level } = village.hall;
  const wall = 36 + level * 3;
  const [cx, cy] = project(x + 2, y + 2);
  const trim = "#54422f";
  oval(ctx, cx + 13, cy + 14, 116, 43, "#41452b58");
  prism(ctx, x + .08, y + .08, 3.84, 3.84, 0, 9, ["#777058", "#5c5847", "#ada382"]);
  prism(ctx, x + .27, y + .27, 3.46, 3.46, 9, 16, ["#aba184", "#80765b", "#c6b48b"]);
  prism(ctx, x + .51, y + .51, 2.98, 2.98, 16, wall, ["#dfbc82", "#b88d5b", "#ecd29c"], trim);

  for (const offset of [.57, 1.48, 2.4, 3.43]) {
    for (const [tx, ty] of [[x + offset, y + 3.49], [x + 3.49, y + offset]]) {
      line(ctx, [project(tx, ty, 15), project(tx, ty, wall)], "#805b3e", 4);
      line(ctx, [project(tx, ty, 16), project(tx, ty, wall)], "#bb8e57", 1);
    }
  }
  const front = y + 3.5;
  for (const offset of [.92, 2.64]) {
    const x1 = x + offset, x2 = x1 + .32;
    polygon(ctx, [project(x1, front, 22), project(x2, front, 22), project(x2, front, 33), project(x1, front, 33)], "#4d4839", "#6b4e35");
    line(ctx, [project(x1 - .06, front, 21), project(x2 + .06, front, 21)], "#f1ca85", 2);
  }
  const door = x + 1.74;
  polygon(ctx, [project(door, front, 15), project(door + .57, front, 15), project(door + .57, front, 30),
    project(door + .29, front, 35), project(door, front, 29)], "#695039", "#563c31", 2);
  line(ctx, [project(door + .27, front, 16), project(door + .27, front, 32)], "#8d6949", 1);
  prism(ctx, door - .09, y + 3.48, .75, .37, 3, 11, ["#9d8d6c", "#867657", "#cbb88a"]);
  prism(ctx, door - .12, y + 3.79, .81, .24, 0, 4, ["#93866a", "#796b53", "#c1ad82"]);

  const roofZ = wall + 4;
  const peakZ = roofZ + 31 + level * 2;
  const edge = diamond(x + .26, y + .26, 3.48, 3.48, roofZ);
  const ridge = [project(x + .34, y + 2, peakZ), project(x + 3.66, y + 2, peakZ)];
  const roofs = level >= 4 ? ["#b35d45", "#934f3f", "#753e33"] : ["#b76549", "#9b5139", "#773828"];
  polygon(ctx, [edge[0], edge[1], ridge[1], ridge[0]], roofs[1], "#65402d", 1.8);
  polygon(ctx, [edge[1], edge[2], ridge[1]], roofs[2], "#65402d", 1.8);
  polygon(ctx, [edge[3], edge[2], ridge[1], ridge[0]], roofs[0], "#65402d", 1.8);
  for (let row = 1; row <= 5; row++) {
    const t = row / 6;
    const rx = x + .26 + t * .08;
    const ry = y + 3.74 - t * 1.74;
    const rz = roofZ + t * (peakZ - roofZ);
    line(ctx, [project(rx, ry, rz), project(x + 4 - (rx - x), ry, rz)], "#773e2eaa", 1);
    for (let col = 1; col < 9; col++) {
      const sx = x + col * .38 + (row % 2) * .15;
      line(ctx, [project(sx, ry, rz), project(sx, ry + .16, rz - 3)], "#81453291", .8);
    }
  }
  line(ctx, [edge[3], edge[2], edge[1]], "#e3a16b", 2.4);
  line(ctx, ridge, "#e6ac75", 3);
  line(ctx, [edge[2], ridge[1]], "#d18a57", 2);
  const [px, py] = project(x + 2, y + 2, peakZ);
  line(ctx, [[px + 2, py], [px + 2, py - 29]], "#533a28", 3);
  polygon(ctx, [[px + 3, py - 28], [px + 28, py - 23], [px + 19, py - 18], [px + 3, py - 18]], village.team === "rival" ? "#d9493b" : "#f1c577", "#80603b");
  oval(ctx, px + 2, py - 29, 2.3, 2.3, "#ffdaa0");
  return [edge[3], ridge[0], ridge[1], edge[1], project(x + 4, y + 2), project(x + 4, y + 4), project(x + 2, y + 4)];
}

function drawHouse(ctx, house, ghost = null) {
  const { x, y } = house;
  const p = ghost ? 1 : house.progress;
  const done = ghost || house.done;
  const [cx, cy] = project(x + 1, y + 1);
  const trim = "#54422f";
  if (ghost) {
    const ok = ghost === "ok";
    polygon(ctx, diamond(x, y, 2), ok ? "#9fe08a55" : "#ff7a6655", ok ? "#c9f7a8" : "#ff9c88", 2);
    ctx.globalAlpha = .62;
  } else {
    oval(ctx, cx + 8, cy + 7, 58, 21, "#41452b58");
  }
  if (!done) {
    // Fundação: terra batida, estacas e cordas, como no AoE.
    polygon(ctx, diamond(x + .05, y + .05, 1.9), "#9b8458", "#6d5a3b", 1.5);
    for (let i = 1; i < 4; i++) {
      line(ctx, [project(x + .05 + i * .475, y + .05), project(x + .05 + i * .475, y + 1.95)], "#7f6a4566", .8);
    }
    for (const [sx, sy] of [[x + .1, y + .1], [x + 1.9, y + .1], [x + 1.9, y + 1.9], [x + .1, y + 1.9]]) {
      line(ctx, [project(sx, sy), project(sx, sy, 9)], "#5e4a32", 2.2);
    }
    line(ctx, [project(x + .1, y + 1.9, 7), project(x + 1.9, y + 1.9, 7), project(x + 1.9, y + .1, 7)], "#e8d9a888", 1);
  }
  const base = done ? 4 : 3 * Math.min(1, p / .15);
  if (p > 0) prism(ctx, x + .1, y + .1, 1.8, 1.8, 0, base, ["#8f866b", "#706a55", "#b7ab88"]);
  const fullWall = 19;
  const wallP = done ? 1 : clamp((p - .1) / .55, 0, 1);
  const wall = base + (fullWall - base) * wallP;
  if (wallP > 0) {
    prism(ctx, x + .22, y + .22, 1.56, 1.56, base, wall, ["#d9b47b", "#b08656", "#e6cc98"], trim);
    for (const offset of [.24, 1, 1.76]) {
      for (const [tx, ty] of [[x + offset, y + 1.78], [x + 1.78, y + offset]]) {
        line(ctx, [project(tx, ty, base), project(tx, ty, wall)], "#7d5a3d", 2.4);
      }
    }
    line(ctx, [project(x + .22, y + 1.78, base + (wall - base) * .55), project(x + 1.78, y + 1.78, base + (wall - base) * .55),
      project(x + 1.78, y + .22, base + (wall - base) * .55)], "#7d5a3d", 1.6);
  }
  if (done || wallP >= 1) {
    const front = y + 1.78;
    polygon(ctx, [project(x + .78, front, base), project(x + 1.18, front, base), project(x + 1.18, front, 14),
      project(x + .98, front, 16.5), project(x + .78, front, 14)], "#5f4733", "#4e382b", 1.4);
    const side = x + 1.78;
    polygon(ctx, [project(side, y + .62, 9), project(side, y + .98, 9), project(side, y + .98, 14), project(side, y + .62, 14)],
      "#4a4536", "#6b4e35");
  }
  const roofP = done ? 1 : clamp((p - .62) / .38, 0, 1);
  if (roofP > 0) {
    const roofZ = fullWall + 2;
    const peakZ = roofZ + 17;
    const edge = diamond(x + .08, y + .08, 1.84, 1.84, roofZ);
    const ridge = [project(x + .14, y + 1, peakZ), project(x + 1.86, y + 1, peakZ)];
    if (done) {
      const roofs = ["#a9684a", "#8f5139", "#6f3a29"];
      polygon(ctx, [edge[0], edge[1], ridge[1], ridge[0]], roofs[1], "#65402d", 1.5);
      polygon(ctx, [edge[1], edge[2], ridge[1]], roofs[2], "#65402d", 1.5);
      polygon(ctx, [edge[3], edge[2], ridge[1], ridge[0]], roofs[0], "#65402d", 1.5);
      for (let row = 1; row <= 3; row++) {
        const t = row / 4;
        const ry = y + 1.92 - t * .92;
        const rz = roofZ + t * (peakZ - roofZ);
        line(ctx, [project(x + .1, ry, rz), project(x + 1.9, ry, rz)], "#773e2eaa", .9);
      }
      line(ctx, [edge[3], edge[2], edge[1]], "#e3a16b", 1.8);
      line(ctx, ridge, "#e6ac75", 2.4);
      const [chx, chy] = project(x + 1.45, y + .8, peakZ - 6);
      polygon(ctx, [[chx - 3, chy], [chx + 3, chy], [chx + 3, chy - 9], [chx - 3, chy - 9]], "#7a7260", "#4a4638");
    } else {
      // Caibros aparecendo conforme a obra avança.
      const count = Math.max(1, Math.round(roofP * 6));
      for (let i = 0; i <= count; i++) {
        const t = i / 6;
        const rx = x + .14 + t * 1.72;
        line(ctx, [project(rx, y + 1.92, roofZ), project(rx, y + 1, peakZ), project(rx, y + .08, roofZ)], "#8a6440", 1.6);
      }
      line(ctx, [ridge[0], project(x + .14 + Math.min(1, count / 6) * 1.72, y + 1, peakZ)], "#a27648", 2);
    }
  }
  if (!done && p < 1) {
    // Andaimes nas quinas da frente.
    for (const [sx, sy] of [[x - .02, y + 2.02], [x + 2.02, y + 2.02], [x + 2.02, y - .02]]) {
      line(ctx, [project(sx, sy), project(sx, sy, 30)], "#8c6b46", 1.6);
    }
    line(ctx, [project(x - .02, y + 2.02, 13), project(x + 2.02, y + 2.02, 13), project(x + 2.02, y - .02, 13)], "#8c6b46", 1.4);
    line(ctx, [project(x - .02, y + 2.02, 25), project(x + 2.02, y + 2.02, 25), project(x + 2.02, y - .02, 25)], "#8c6b46", 1.4);
  }
  ctx.globalAlpha = 1;
  const top = diamond(x, y, 2, 2, 40);
  return [project(x, y + 2), top[3], top[0], top[1], project(x + 2, y), project(x + 2, y + 2)];
}

function drawWorker(ctx, worker, time, selected, outlineOnly = false) {
  const [x, floor] = project(worker.x, worker.y);
  const walking = worker.motionMoving !== false && (worker.route.length || (worker.state === "cultivando" && worker.fieldGoal));
  const motion = walking ? Math.sin((worker.walkPhase ?? time * (worker.route.length ? 13 : 7)) + worker.id * 1.7) : 0;
  const y = floor - Math.abs(motion) * 2;
  const head = [x + 1, y - 24];
  if (outlineOnly) {
    oval(ctx, ...head, 5, 5, null, "#fff1c7b0", 1);
    line(ctx, [[x - 4, y - 19], [x - 6, y - 7], [x + 5, y - 7], [x + 5, y - 19]], "#fff1c7b0");
    return;
  }
  oval(ctx, x + 2, floor + 1, 11, 5, "#465133a8");
  if (selected) oval(ctx, x, floor, 14, 7, "#e9bc5629", "#f9de9b", 2);
  line(ctx, [[x - 3, y - 9], [x - 3 + motion * 5, floor - 1]], "#4b402f", 3.6);
  line(ctx, [[x + 3, y - 9], [x + 3 - motion * 5, floor]], "#63503a", 3.6);
  const coat = worker.team === "rival" ? "#d9594c" : worker.task === "construir" ? "#e4bb6d" : worker.task === "cultivar" ? "#c9b25e" : worker.target?.type ? RESOURCE[worker.target.type].color : ["#91c6ce", "#9bcdd4", "#a6d4d9"][worker.id % 3];
  polygon(ctx, [[x - 5, y - 20], [x + 5, y - 20], [x + 7, y - 8], [x - 6, y - 7]], coat, "#423c30", 1.15);
  line(ctx, [[x - 5, y - 11], [x + 5, y - 12]], "#534735", 2);
  oval(ctx, ...head, 5.1, 5.6, "#e6b686", "#5d4c3b", 1.1);
  oval(ctx, x + .8, y - 27, 5, 3, "#d8c5a0", "#665645", .7);
  line(ctx, [[x - 5, y - 26], [x + 7, y - 25]], "#f2ddab", 2);
  if (worker.state === "cultivando" && !worker.fieldGoal) {
    // Enxada: sobe e desce batendo na terra; colhendo, a foice varre de lado.
    const ripe = worker.target && worker.target.growth >= 1;
    const t = (time * (ripe ? 1.6 : 1.2) + worker.id * .37) % 1;
    if (ripe) {
      const a = -1.2 + Math.sin(t * Math.PI * 2) * .9;
      const hx = x + 5, hy = y - 13;
      line(ctx, [[x + 3, y - 16], [hx, hy]], "#e6b686", 2.2);
      line(ctx, [[hx, hy], [hx + Math.cos(a) * 9, hy + Math.sin(a) * 9 + 6]], "#73543d", 1.8);
      ctx.beginPath(); ctx.arc(hx + Math.cos(a) * 9, hy + Math.sin(a) * 9 + 6, 4.5, a + 1.2, a + 3.4);
      ctx.strokeStyle = "#d1c9ab"; ctx.lineWidth = 1.6; ctx.stroke();
    } else {
      const lift = t < .7 ? ease(t / .7) : 1 - ease((t - .7) / .3);
      const tip = [x + 12, y - 4 - lift * 16];
      line(ctx, [[x + 3, y - 16], [x + 7, y - 13 - lift * 4]], "#e6b686", 2.2);
      line(ctx, [[x + 2, y - 18 + lift * 2], tip], "#73543d", 1.8);
      line(ctx, [tip, [tip[0] + 2.5, tip[1] + 3.5]], "#9aa0a3", 2.6);
      if (lift < .06) { oval(ctx, tip[0] + 3, floor, 3.5, 1.2, "#6b4f30aa"); }
    }
  } else if (worker.state === "coletando" || worker.state === "construindo") {
    const swing = Math.sin(time * 8 + worker.id);
    line(ctx, [[x + 4, y - 15], [x + 12, y - 18 - swing * 8]], "#73543d", 2);
    line(ctx, [[x + 10, y - 18 - swing * 8], [x + 15, y - 15 - swing * 8]], "#d1c9ab", 2.8);
  }
  if (worker.cargo > 0) {
    ctx.fillStyle = "#24271c";
    ctx.fillRect(x - 10, y - 38, 20, 5);
    ctx.fillStyle = RESOURCE[worker.cargoType].color;
    ctx.fillRect(x - 9, y - 37, 18 * Math.min(1, worker.cargo / (worker.carryMax || WORKER.capacity)), 3);
  }
  if (worker.state === "ocioso" || worker.state === "armazem_cheio") {
    ctx.textAlign = "center";
    ctx.font = "800 13px 'Alegreya Sans', system-ui";
    ctx.fillStyle = worker.state === "ocioso" ? "#f0edc4" : "#ff9e85";
    ctx.strokeStyle = "#475436";
    ctx.lineWidth = 2;
    const mark = worker.state === "ocioso" ? "z" : "!";
    ctx.strokeText(mark, x + 8, y - 32);
    ctx.fillText(mark, x + 8, y - 32);
  }
}

class VillageMap {
  constructor(canvas, minimap, village) {
    this.canvas = canvas;
    this.minimap = minimap;
    // V98: com WebGL o chão vai para um canvas de GPU por baixo (gpu-chao.js), então este
    // precisa ser transparente; sem WebGL fica opaco como na V86 (P8).
    this.gpuGround = gpuGroundAvailable();
    this.ctx = canvas.getContext("2d", this.gpuGround ? { alpha: true } : { alpha: false, desynchronized: true });
    this.miniCtx = minimap.getContext("2d");
    this.village = village;
    this.chunks = new Map();
    this.overview = renderOverview(village);
    // V171: se o navegador/placa de vídeo apagar os canvases (troca de aba, driver reiniciado,
    // pouca memória), o chão sumia e ficava só o fundo azul-esverdeado com tudo "flutuando".
    // Agora o chão é refeito sozinho: pelo aviso do navegador e por uma conferência a cada 2,5 s.
    if (canvas.addEventListener) {
      canvas.addEventListener("contextrestored", () => this.recuperarChao("contexto"));
      canvas.addEventListener("contextlost", e => { e.preventDefault?.(); this.chaoPerdido = true; });
    }
    if (typeof document !== "undefined" && document.addEventListener) document.addEventListener("visibilitychange", () => { if (!document.hidden) this.chaoConferirEm = 0; });
    this.particles = [];
    this.splats = [];
    this.decals = [];
    this.smoke = [];
    this.flashes = [];
    this.simTime = 0;
    this.camera = { x: 0, y: MAP_HEIGHT / 2 };
    this.scale = 1;
    this.hits = [];
    this.marker = null;
    this.rect = null;
    this.placement = null;
    this.floaters = [];
    this.seenEffect = 0;
  }

  resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    if (!width || !height || (width === this.width && height === this.height)) return;
    this.width = width;
    this.height = height;
    this.backgroundGradient = null; this.shadeGradient = null;
    this.scale = this.rect ? this.scale : clamp(width / 890, .57, 1.25);
    this.rect = { x: width / 2, y: height / 2 + 8 };
    // Qualidade da imagem 5% menor (densidade de pixels × 0,95): mais folga para o FPS.
    this.nativeRenderRatio=Math.min(devicePixelRatio||1,2,Math.sqrt(1600000/(width*height)))*RENDER_QUALITY;
    this.dpr = Math.min(this.nativeRenderRatio,this.renderPixelRatioLimit||2);
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    this.minimap.width = Math.round(this.minimap.clientWidth * this.dpr);
    this.minimap.height = Math.round(this.minimap.clientHeight * this.dpr);
    this.miniScale = Math.min((this.minimap.width - 14 * this.dpr) / (2 * MAP_WIDTH),
      (this.minimap.height - 10 * this.dpr) / MAP_HEIGHT);
  }

  observeRenderFrame(seconds){
    if(!Number.isFinite(seconds)||seconds<=0||seconds>1)return;
    seconds=Math.min(seconds,.25);
    const state=this.frameBudget||(this.frameBudget={warm:1.5,samples:[],elapsed:0,windows:0,changes:0});
    // V99 (item 2): a qualidade é escolhida só na calibração do começo da partida (4 janelas
    // de ~1,2 s). Depois fica travada: redimensionar o canvas no meio do jogo apaga a tela e
    // refaz tudo — era o "piscão". Com a resolução em blocos (item 1) nem calibra.
    if(state.locked||this.lowRes){state.locked=true;return;}
    if(state.windows>=4){state.locked=true;return;}
    if(state.warm>0){state.warm-=seconds;return;}
    state.samples.push(seconds);state.elapsed+=seconds;if(state.elapsed<1.2||state.samples.length<12)return;
    state.samples.sort((a,b)=>a-b);const slow=state.samples[Math.floor(state.samples.length*.75)]>.028;state.samples.length=0;state.elapsed=0;state.windows++;
    const floor=Math.min(.75,this.nativeRenderRatio);
    if(slow&&this.dpr>floor+.01){
      this.renderPixelRatioLimit=Math.max(floor,this.dpr*.82);state.changes++;state.warm=2;
      // Resize conserva centro, zoom e ordens; só troca a densidade de pixels.
      this.width=-1;this.resize();
    }
  }

  worldAt(sx, sy) {
    return [(sx - this.rect.x) / this.scale + this.camera.x, (sy - this.rect.y) / this.scale + this.camera.y];
  }

  pan(dx, dy) { this.centerWorld(this.camera.x - dx / this.scale, this.camera.y - dy / this.scale); }

  centerWorld(x, y) {
    this.camera.x = clamp(x, -MAP_WIDTH, MAP_WIDTH);
    this.camera.y = clamp(y, 0, MAP_HEIGHT);
  }

  centerOn(x, y) { this.centerWorld(...project(x, y)); }

  zoom(factor, sx = this.rect.x, sy = this.rect.y) {
    const [x, y] = this.worldAt(sx, sy);
    this.scale = clamp(this.scale * factor, .12, 2.4);
    this.centerWorld(x - (sx - this.rect.x) / this.scale, y - (sy - this.rect.y) / this.scale);
  }

  selectAt(sx, sy, skipWorkers = false, touch = false) {
    const [x, y] = this.worldAt(sx, sy);
    if (touch) {
      let best = null, score = Infinity;
      for (const hit of this.hits) {
        if ((!hit.worker && !hit.unit && !hit.sheep && !hit.boat) || (skipWorkers && hit.worker)) continue;
        const rx = Math.max(hit.worker ? 15 : 13, 24 / this.scale), ry = Math.max(19, 30 / this.scale);
        const d = ((x - hit.center[0]) / rx) ** 2 + ((y - hit.center[1]) / ry) ** 2;
        if (d < 1 && d < score) { best = hit; score = d; }
      }
      if (best) return best;
    }
    // V171: gente sempre antes de coisa. Aldeões, tropas, ovelhas e barcos têm prioridade sobre
    // prédios, pedras e árvores: se a figura de um aldeão está em cima (ou atrás) de uma casa,
    // o clique pega o aldeão — o mais perto do clique, se houver vários.
    let gente = null, perto = Infinity;
    for (const hit of this.hits) {
      let r = 0;
      if (hit.boat) r = Math.max(28, 24 / this.scale);
      else if (hit.unit) r = 13;
      else if (hit.sheep) r = 12;
      else if (hit.worker && !skipWorkers) r = 15;
      if (!r) continue;
      const d = distanceSq(x, y, ...hit.center) / (r * r);
      if (d < 1 && d < perto) { gente = hit; perto = d; }
    }
    if (gente) return gente;
    for (const hit of this.hits) {
      if (hit.boat || hit.unit || hit.sheep || hit.worker) continue;
      if (hit.shape && hasPoint(hit.shape, x, y)) return hit;
    }
    const [tx, ty] = unproject(x, y).map(Math.floor);
    if (this.village.inHall(tx, ty)) return { hall: true };
    if (this.village.rival?.inHall(tx, ty) && !this.village.rival.hall.dead) return { enemyTarget: this.village.rival.hall };
    const building = this.village.buildingAt(tx, ty);
    if (building) return { building };
    const node = this.village.nodes.get(indexOfTile(tx, ty));
    if (!inside(tx, ty)) return {};
    return node ? { node } : { tile: [tx, ty] };
  }

  footprintAt(sx, sy, size = HOUSE.size) {
    const [fx, fy] = unproject(...this.worldAt(sx, sy));
    return [Math.round(fx - size / 2), Math.round(fy - size / 2)];
  }

  showDestination(x, y) { this.marker = { x, y, at: performance.now() }; }

  draw(selection) {
    const ctx = this.ctx;
    if (!this.rect) this.resize();
    activeVisualView = this;
    // V137: a visão de longe é montada quando o mapa é criado, antes de a água existir (tudo saía
    // como grama, e a beirada dela aparecia como uma linha verde no mar). Refaz quando a água muda.
    if (this.village.water && this.overviewAgua !== this.village.water) { this.overviewAgua = this.village.water; this.overview = renderOverview(this.village); }
    this.currentSelection = selection;
    const { x, y } = this.rect;
    const { x: camX, y: camY } = this.camera;
    const s = this.scale;
    const dpr = this.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!this.backgroundGradient) {
      this.backgroundGradient = ctx.createRadialGradient(x, y, 0, x, y, Math.max(this.width, this.height) * .78);
      this.backgroundGradient.addColorStop(0, "#566a50"); this.backgroundGradient.addColorStop(1, "#273e39");
    }
    const background = this.backgroundGradient;
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.translate(x - camX * s, y - camY * s);
    ctx.scale(s, s);
    const village = this.village;
    const far = s < .34;
    this.drawGround(ctx, far);
    if (!far) this.conferirChao(); // V171: o chão foi apagado pelo navegador? refaz
    const hall = village.hall;
    this.hits = [];
    // Efeitos de combate (sangue, flechas) seguem o relógio do jogo: param na pausa.
    const simDt = clamp(village.time - this.simTime, 0, .25);
    this.simTime = village.time;
    for (const fx of village.fx.splice(0)) {
      if (fx.kind === "arrowLand") this.decals.push({ x: fx.x, y: fx.y, angle: fx.angle, born: this.simTime });
      else if (fx.kind === "javelinLand") { this.decals.push({ x: fx.x, y: fx.y, angle: fx.angle, born: this.simTime, javelin: true, team: fx.team }); spawnBloodFx(this, fx); }
      else spawnBloodFx(this, fx);
    }
    // Fumaça das chaminés das fundições.
    for (const b of this.allBuildings(village)) {
      if (b.kind === "moinho" && b.done) b.spin = (b.spin || 0) + simDt * 1.3;
      if (b.kind !== "fundicao" || !b.done || simDt <= 0) continue;
      b.smokeT = (b.smokeT || 0) - simDt;
      if (b.smokeT <= 0) { b.smokeT = .35 + Math.random() * .3; spawnSmokeFx(this, { kind: "chimney", x: b.x + 2.26, y: b.y + .66, z: 66 }); }
    }
    updateParticles(this, simDt);
    // Fazendas ficam no chão: desenhadas antes de tudo (aldeões andam por cima).
    for (const b of this.allBuildings(village)) {
      if (b.kind !== "fazenda" || !this.visibleAt(b.x + b.size / 2, b.y + b.size / 2)) continue;
      const shape = drawStructure(ctx, b);
      this.hits.push(this.hitRec(b, "building", shape));
      if (selection.kind === "building" && selection.building === b) polygon(ctx, diamond(b.x - .05, b.y - .05, 3.1), "#f9e69818", "#ffe4a1", 2);
    }
    drawSplats(ctx, this);
    for (const corpse of village.corpses) if(this.visibleAt(corpse.x,corpse.y))drawCorpse(ctx, corpse, village.time);
    // Círculo de visão da tropa (ou do inimigo) selecionado.
    const visionOf = selection.kind === "squad" ? (selection.squad.selectionOnly ? null : selection.squad.members) : selection.kind === "unit" ? [selection.unit] : null;
    if (selection.kind === "building" && selection.building.kind === "torre" && selection.building.done) {
      const tb = selection.building;
      drawVision(ctx, tb.x + tb.size / 2, tb.y + tb.size / 2, TOWER_ATTACK.los, "#fff0b8d0", "#fff3c012", village.time);
      drawVision(ctx, tb.x + tb.size / 2, tb.y + tb.size / 2, TOWER_ATTACK.range, "#ff9a7aaa", null, village.time, false);
    }
    if (visionOf && visionOf.length) {
      const cxv = visionOf.reduce((a, u) => a + u.x, 0) / visionOf.length;
      const cyv = visionOf.reduce((a, u) => a + u.y, 0) / visionOf.length;
      const spread = Math.max(0, ...visionOf.map(u => Math.hypot(u.x - cxv, u.y - cyv)));
      const spec = militarySpec(village,visionOf[0]);
      const ally = visionOf[0].team === (globalThis.EQUIPE_LOCAL || "jogador");
      drawVision(ctx, cxv, cyv, spec.los + spread, ally ? "#fff0b8d0" : "#ffb3a3d0", ally ? "#fff3c012" : "#ff6a5014", village.time);
      if (!spec.melee) drawVision(ctx, cxv, cyv, spec.range + spread, "#ff9a7aaa", null, village.time, false);
    }
    if(selection.kind==="workers")for(const w of selection.workers||[])if(!w.dead)drawVision(ctx,w.x,w.y,WORKER.los,"#fff0b8d0",null,village.time);
    if(visionOf?.length===1){const u=visionOf[0];if(u.guardPoint&&u.stance!=="ronda"&&(u.team==="jogador"||u.team==="rival")){
      drawVision(ctx,u.guardPoint[0],u.guardPoint[1],militaryLeash(u,militarySpec(village,u)),"#78d4a8cc",null,village.time);
      const [gx,gy]=project(...u.guardPoint);oval(ctx,gx,gy,4,2,"#78d4a8");
    }}
    if (selection.kind === "hall") {
      polygon(ctx, diamond(hall.x - .08, hall.y - .08, 4.16), "#f9e69824", "#ffe4a1", 2.5);
      if (hall.rally) this.drawRally(hall);
    } else if (selection.kind === "node" && selection.node.amount > 0) {
      polygon(ctx, diamond(selection.node.x, selection.node.y), "#f9e6983a", "#ffe4a1", 2);
    } else if (selection.kind === "building") {
      const b = selection.building;
      polygon(ctx, diamond(b.x - .08, b.y - .08, b.size + .16), "#f9e69824", "#ffe4a1", 2.2);
      if(b.rally&&BUILDINGS[b.kind].trains)this.drawRally(b);
    }

    const drawables=this.prepareDrawables();
    const left = camX - x / s - 155, right = camX + x / s + 155;
    const top = camY - y / s - 160, bottom = camY + y / s + 160;
    const corners = [[left, top], [right, top], [left, bottom], [right, bottom]].map(([px, py]) => unproject(px, py));
    const resources = village.nodes.inTiles(
      Math.floor(Math.min(...corners.map(p => p[0]))) - 1, Math.floor(Math.min(...corners.map(p => p[1]))) - 1,
      Math.ceil(Math.max(...corners.map(p => p[0]))) + 1, Math.ceil(Math.max(...corners.map(p => p[1]))) + 1);
    // V108: árvores de floresta entram como BOSQUES (uma imagem por bosque); as soltas, uma a uma
    const groveSeen = this._groveSeen || (this._groveSeen = new Set()); groveSeen.clear();
    const forest = typeof FLORESTA !== "undefined" ? FLORESTA : null;
    for (const node of resources) {
      if (far && node.type === "madeira") continue;
      const grove = forest && node.type === "madeira" ? forest.groveFor(village, node) : null;
      if (grove) { if (!groveSeen.has(grove)) { groveSeen.add(grove); this.addDrawable(drawables, grove, "grove", grove.depth, 0); } continue; }
      this.addDrawable(drawables,node,"node",node.x+node.y+1,.5);
    }
    this.orderDrawables(drawables);
    const selected = this._selSet || (this._selSet = new Set()); selected.clear(); for (const w of selection.workers || []) selected.add(w); // V101: reaproveitado
    if (selected.size === 1) {
      const [worker] = selected;
      if (worker.route.length) {
        ctx.setLineDash([4, 6]);
        line(ctx, [project(worker.x, worker.y), ...worker.route.map(([wx, wy]) => project(wx, wy))], "#f4e6a785", 1.4);
        ctx.setLineDash([]);
      }
    }

    let hallShape;
    // V101 (item 5): coberturas e conjunto de escolhidos reaproveitados (antes: novos a cada quadro)
    const covers = this._covers || (this._covers = []), coverPool = this._coverPool || (this._coverPool = []); covers.length = 0;
    const cover = (shape, depth, area = null) => { const r = coverPool[covers.length] || (coverPool[covers.length] = { shape: null, depth: 0, area: null }); r.shape = shape; r.depth = depth; r.area = area; covers.push(r); };
    const chosen = this._chosenSet || (this._chosenSet = new Set()); chosen.clear();
    if (selection.kind === "squad") { for (const u of selection.squad.members) chosen.add(u); } else if (selection.kind === "unit") chosen.add(selection.unit);
    for (const { hall: isHall, enemyHall, node, grove, deco, worker, building, sheep, unit, boat, sx: nsx, sy: nsy } of drawables) {
      const sx=nsx,sy=nsy;
      if (sx < left || sx > right || sy < top || sy > bottom) continue;
      if (isHall) {
        hallShape = drawHall(ctx, village);
        if (typeof Bandeiras !== "undefined") Bandeiras.mastro(ctx, village, hall, village.time); // V175: bandeira da vila
        this.hits.push(this.hitRec(this, "hall", hallShape, undefined, undefined, true));
        cover(hallShape, hall.x + hall.y + 6.5, [hall.x, hall.y, hall.x + (hall.size || HALL_SIZE), hall.y + (hall.size || HALL_SIZE)]);
      } else if (enemyHall) {
        const g = enemyHall.owner?.isGnomeFaction ? enemyHall.owner : null;
        const shape = g ? PaletaComandante.desenhar(ctx, g.hall, [enemyHall.x, enemyHall.y, HALL_SIZE], "hall," + PaletaComandante.chave(enemyHall, g), c => drawHall(c, gnomoHallArt(g))) : drawHall(ctx, village.rival);
        if (typeof Bandeiras !== "undefined") Bandeiras.mastro(ctx, g || village.rival, enemyHall, village.time); // V175: Caldrogo / Comandante
        this.hits.push(this.hitRec(enemyHall, "enemyTarget", shape));
        cover(shape, enemyHall.x + enemyHall.y + 6.5, [enemyHall.x, enemyHall.y, enemyHall.x + (enemyHall.size || HALL_SIZE), enemyHall.y + (enemyHall.size || HALL_SIZE)]);
        drawOwnership(ctx, enemyHall, 140);
      } else if (building) {
        const g = building.owner?.isGnomeFaction ? building.owner : null;
        const shape = g ? PaletaComandante.desenhar(ctx, building, [building.x, building.y, building.size || 2], PaletaComandante.chave(building, g), c => drawStructure(c, gnomoBuildingArt(building))) : drawStructure(ctx, building);
        // V143: só o Centro leva nome e vida; os demais prédios do rival ficam sem etiqueta.
        this.hits.push(this.hitRec(building, "building", shape));
        cover(shape, buildingDepth(building), [building.x, building.y, building.x + building.size, building.y + building.size]);
      } else if (node) {
        let shape;
        if (node.kind === "ovelha") shape = drawCarcass(ctx, sx, sy, node);
        else {
          const sprite = node.renderSprite || (node.renderSprite = spriteFor(node));
          ctx.drawImage(sprite.canvas, sx - sprite.ax, sy - sprite.ay, sprite.w, sprite.h);
          shape = node.renderShape || (node.renderShape = sprite.shape.map(([px, py]) => [px + sx, py + sy]));
        }
        this.hits.push(this.hitRec(node, "node", shape));
      } else if (deco) {
        const shape = deco.draw(ctx, this);
        if (shape) { if (deco.hit) this.hits.push(this.hitRec(deco, "deco", shape)); if (deco.cover) cover(shape, deco.depth ?? deco.x + deco.y, deco.area || null); }
      } else if (grove) {
        const shape = FLORESTA.draw(ctx, grove);
        if (shape) {
          for (const m of grove.members) if (m.alive) this.hits.push(this.hitRec(m.node, "node", m.shape));
          cover(shape, grove.depth);
        }
      } else if (boat) {
        drawFishingBoat(ctx, boat, village.time, selection.kind === "boat" && selection.boat === boat);
        this.hits.push(this.hitRec(boat, "boat", undefined, sx, sy - 6));
      } else if (unit) {
        drawUnit(ctx, unit, village.time, chosen.has(unit));
        this.hits.push(this.hitRec(unit, "unit", undefined, sx, sy - 14));
      } else if (sheep) {
        drawSheep(ctx, sheep, village.time, selection.sheep === sheep);
        this.hits.push(this.hitRec(sheep, "sheep", undefined, sx, sy - 9));
      } else {
        drawWorker(ctx, worker, village.time, selected.has(worker));
        this.hits.push(this.hitRec(worker, "worker", undefined, sx, sy - 16));
      }
    }

    this.hits.reverse();
    const behind = (sum, px, py, tx, ty) => { for (let i = 0; i < covers.length; i++) { const c = covers[i]; if (sum < c.depth && this.podeCobrir(c.area, tx, ty) && hasPoint(c.shape, px, py)) return true; } return false; };
    for (const list of [village.workers, village.rival?.workers, ...comandantesDe(village).map(g => g.workers)]) if (list) for (const worker of list) {
      if (worker.noCentro || !this.visibleAt(worker.x, worker.y)) continue;
      const wx = (worker.x - worker.y) * TILE_X, wy = (worker.x + worker.y) * TILE_Y - 16;
      if (behind(worker.x + worker.y, wx, wy, worker.x, worker.y)) {
        drawWorker(ctx, worker, village.time, selected.has(worker), true);
        this.hits.unshift(this.hitRec(worker, "worker", undefined, wx, wy));
      }
    }
    // V84: soldado atrás de muro ou prédio aparece em silhueta translúcida (como no AoE),
    // em vez de sumir "debaixo" da construção.
    for (const unit of village.units) {
      if (unit.dead || !this.visibleAt(unit.x, unit.y)) continue;
      const ux = (unit.x - unit.y) * TILE_X, uy = (unit.x + unit.y) * TILE_Y - 14;
      if (behind(unit.x + unit.y, ux, uy, unit.x, unit.y)) {
        ctx.save(); ctx.globalAlpha = .45; drawUnit(ctx, unit, village.time, chosen.has(unit)); ctx.restore();
      }
    }
    if (hallShape) this.drawHallStatus(hall);
    for (const building of this.allBuildings(village)) {
      if (!this.visibleAt(building.x + building.size / 2, building.y + building.size / 2)) continue;
      if (BUILDINGS[building.kind].wall && !building.done && !village.buildersOf(building) && selection.building !== building) continue;
      if (!building.done || (building.queue && building.queue.length)) this.drawSiteStatus(building, selection.building === building);
    }
    for (const p of village.projectiles) {
      const [ax,ay]=project(p.x0,p.y0),[bx,by]=project(p.x1,p.y1),height=Math.max(0,p.arc)+Math.max(0,p.z0??14);
      if(this.effectVisible((ax+bx)/2,(ay+by-height)/2,Math.abs(ax-bx)/2+24,(Math.abs(ay-by)+height)/2+24))drawProjectile(ctx,p);
    }
    drawParticles(ctx, this);
    if (typeof drawSeagulls === "function") drawSeagulls(this);

    if (this.placement && this.placement.tiles) {
      // Pré-visualização da linha de muro: os trechos já se conectam entre si.
      const tiles = [...this.placement.tiles].sort((a, b) => a.x + a.y - b.x - b.y);
      wallGhostTiles = new Set(tiles.map(t => t.x + "," + t.y));
      for (const t of tiles) drawStructure(ctx, { x: t.x, y: t.y, kind: this.placement.kind, size: 1 }, t.valid ? "ok" : "bad");
      wallGhostTiles = null;
    } else if (this.placement) {
      const { x: px, y: py, valid, kind } = this.placement;
      drawStructure(ctx, { x: px, y: py, kind, size: BUILDINGS[kind].size }, valid ? "ok" : "bad");
    }

    // V143: sem números flutuando no mapa (+recursos, −custo, −dano). Os avisos ficam só no topo.
    this.seenEffect = village.effects.length;
    if (village.effects.length > 30) { village.effects.splice(0, 20); this.seenEffect -= 20; }
    const now = performance.now();
    this.floaters = this.floaters.filter(f => now - f.at < 1300);
    ctx.textAlign = "center";
    ctx.font = "800 15px 'Alegreya Sans', system-ui";
    for (const f of this.floaters) {
      const age = (now - f.at) / 1300;
      const [fx, fy] = project(f.x, f.y, (f.z ?? 95) + age * 40);
      if(!this.effectVisible(fx,fy,85,35))continue;
      ctx.globalAlpha = 1 - age * age;
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#1f2419";
      ctx.strokeText(f.text, fx, fy);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, fx, fy);
    }
    ctx.globalAlpha = 1;

    if (this.marker) {
      const age = (performance.now() - this.marker.at) / 850;
      if (age < 1) {
        const [mx, my] = project(this.marker.x, this.marker.y);
        ctx.globalAlpha = 1 - age;
        oval(ctx, mx, my, 9 + 18 * age, 4 + 7 * age, "#fff6b350", "#ffebad", 2.2);
        ctx.globalAlpha = 1;
      } else this.marker = null;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!this.shadeGradient) {
      this.shadeGradient = ctx.createRadialGradient(x, y, Math.min(x, y) * .6, x, y, Math.hypot(x, y) * 1.08);
      this.shadeGradient.addColorStop(0, "#19231800"); this.shadeGradient.addColorStop(1, "#18251b45");
    }
    drawEnvironment(this);
    const shade = this.shadeGradient;
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, this.width, this.height);
    this.drawMinimap();
  }

  drawRally(hall) {
    const ctx = this.ctx;
    const point = project(Array.isArray(hall.rally)?hall.rally[0]:hall.rally.x+.5,Array.isArray(hall.rally)?hall.rally[1]:hall.rally.y+.5);
    const [x, y] = point;
    ctx.setLineDash([5, 4]);
    line(ctx, [project(hall.x + (hall.size||4)/2, hall.y + (hall.size||4)/2), point], "#f4e2a9bf", 1.5);
    ctx.setLineDash([]);
    oval(ctx, x, y, 9, 4, "#e2d69933", "#fbe5a7");
    line(ctx, [[x, y], [x, y - 28]], "#514b35", 2.5);
    polygon(ctx, [[x, y - 28], [x + 17, y - 23], [x, y - 17]], "#f3ca73", "#7f673e");
  }

  drawHallStatus(hall) {
    const ctx = this.ctx;
    const [x, y] = project(hall.x + 2, hall.y + 2, (typeof HallV67 !== "undefined" && HallV67.ready(hall.team) ? HallV67.statusHeight : 128 + hall.level * 5));
    if (hall.queue || hall.upgrading) {
      const progress = hall.upgrading ? hall.progress : hall.training / WORKER.time;
      ctx.fillStyle = "#2a2e20";
      ctx.fillRect(x - 39, y - 20, 78, 9);
      ctx.fillStyle = this.village.populationBlocked ? "#e58d75" : "#edc578";
      ctx.fillRect(x - 37, y - 18, 74 * progress, 5);
    }
    oval(ctx, x, y, 13, 13, "#282f23", "#d6bb7a", 1.5);
    ctx.textAlign = "center";
    ctx.font = "800 15px 'Alegreya Sans', Georgia";
    ctx.fillStyle = "#f8d995";
    ctx.fillText(hall.level, x, y + 4.6);
  }

  // V101 (item 5): menos lixo de memória — a lista de prédios dos dois lados e os registros
  // de área clicável são reaproveitados de quadro em quadro (antes: novos a cada quadro).
  allBuildings(village) {
    const list = this._allBuildings || (this._allBuildings = []); list.length = 0;
    for (const b of village.buildings) list.push(b);
    if (village.rival) for (const b of village.rival.buildings) list.push(b);
    for(const g of comandantesDe(village))for(const b of g.buildings)if(!b.dead)list.push(b);
    return list;
  }
  hitRec(obj, kind, shape, cx, cy, flag) {
    const cache = this._hitCache || (this._hitCache = new WeakMap());
    let r = cache.get(obj);
    if (!r || r._k !== kind) { r = { _k: kind }; r[kind] = flag === undefined ? obj : flag; cache.set(obj, r); }
    if (shape !== undefined) r.shape = shape;
    if (cx !== undefined) { const c = r.center || (r.center = [0, 0]); c[0] = cx; c[1] = cy; }
    return r;
  }

  drawGround(ctx, far) {
    const key=[this.width,this.height,this.dpr,this.camera.x,this.camera.y,this.scale,far,this.village.nodes.revision,this.village.water?.seed].join(":");
    if(!this.terrainFrame){this.terrainFrame=document.createElement("canvas");this.terrainFrameStats={builds:0,hits:0};}
    if(this.terrainFrameKey!==key||this.terrainPending||this.village.removed.length){
      const canvas=this.terrainFrame,w=Math.ceil(this.width*this.dpr),h=Math.ceil(this.height*this.dpr);
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      const paint=canvas.getContext("2d");paint.setTransform(1,0,0,1,0,0);paint.clearRect(0,0,w,h);
      paint.setTransform(this.dpr*this.scale,0,0,this.dpr*this.scale,(this.rect.x-this.camera.x*this.scale)*this.dpr,(this.rect.y-this.camera.y*this.scale)*this.dpr);
      this.drawTerrain(paint,far);this.terrainFrameKey=key;this.terrainFrameStats.builds++;
    }else this.terrainFrameStats.hits++;
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(this.terrainFrame,0,0);ctx.restore();
  }

  // V171: refaz tudo do chão (blocos, visão de longe, camadas com margem e a água)
  recuperarChao(motivo) {
    if (this.chunks) { for (const c of this.chunks.values()) if (c.canvas) { c.canvas.width = 0; c.canvas.height = 0; } this.chunks.clear(); }
    this.overview = renderOverview(this.village); this.overviewAgua = this.village.water;
    this.terrainFrameKey = null; this.terrainPending = true; this.chaoPerdido = false;
    if (this.chaoCamadas) { this.chaoCamadas.reset = true; this.chaoCamadas.T.key = ""; this.chaoCamadas.A.key = ""; }
    if (this.groundLayer) this.groundLayer.key = null;
    this.waterRenderer = null;
    this.chaoRefeito = (this.chaoRefeito || 0) + 1; this.chaoUltimoMotivo = motivo; this.chaoRefeitoEm = performance.now();
  }
  // olha o chão onde certamente há terra (Centro e meio da tela) no bloco pronto e na camada:
  // se ali o pixel ficou transparente, a imagem foi apagada — refaz tudo
  conferirChao() {
    if (this.chaoPerdido) return this.recuperarChao("perdido");
    const agora = performance.now();
    if (agora < (this.chaoConferirEm || 0) || typeof document === "undefined" || !this.rect) return;
    this.chaoConferirEm = agora + 2500;
    if (agora - (this.chaoRefeitoEm || -1e9) < 6000) return;      // acabou de refazer: dá um tempo
    const ler = (c, x, y) => { if (!c || x < 0 || y < 0 || x >= c.width || y >= c.height) return -1; try { return c.getContext("2d").getImageData(Math.floor(x), Math.floor(y), 1, 1).data[3]; } catch (e) { return -1; } };
    const h = this.village.hall, pts = [];
    if (h) pts.push([h.x + (h.size || 4) / 2, h.y + (h.size || 4) + 1.5]);
    pts.push(unproject(this.camera.x, this.camera.y));
    for (const [wx, wy] of pts) {
      const tx = Math.floor(wx), ty = Math.floor(wy); if (!inside(tx, ty) || this.village.water?.waterAt?.(tx, ty)) continue;
      const [px, py] = project(tx + .5, ty + .5);
      // 1) o bloco do terreno daquele ponto
      const ch = this.chunks?.get(Math.floor(tx / CHUNK) + "," + Math.floor(ty / CHUNK));
      if (ch?.ready && ch.canvas) { const k = ch.res || 1; if (ler(ch.canvas, (px - ch.bounds.left) * k, (py - ch.bounds.top) * k) === 0) return this.recuperarChao("bloco vazio"); }
      // 2) a camada com margem já montada (chao-camadas.js)
      const T = this.chaoCamadas?.T;
      if (T?.key && T.camX !== undefined) {
        const d = this.dpr, s = this.scale, sx = (this.rect.x + (px - this.camera.x) * s) * d, sy = (this.rect.y + (py - this.camera.y) * s) * d;
        const ox = (T.mx + (this.camera.x - T.camX) * s) * d, oy = (T.my + (this.camera.y - T.camY) * s) * d;
        if (sx >= 0 && sy >= 0 && sx < this.width * d && sy < this.height * d && ler(T.canvas, ox + sx, oy + sy) === 0) return this.recuperarChao("camada vazia");
      }
      return;
    }
  }

  drawTerrain(ctx, far) {
    const ov = this.overview;
    for (const node of this.village.removed.splice(0)) {
      ov.ctx.save();
      ov.ctx.setTransform(OVERVIEW, 0, 0, OVERVIEW, (MAP_WIDTH + 10) * OVERVIEW, 50 * OVERVIEW);
      overviewTile(ov.ctx, this.village, node.x, node.y);
      ov.ctx.restore();
    }
    // Recorta a fonte antes de ampliar: não envia uma imagem de todo o mapa.
    const [wx,wy]=this.worldAt(0,0),[ex,ey]=this.worldAt(this.width,this.height);
    const sx=Math.max(0,(wx+MAP_WIDTH+10)*OVERVIEW),sy=Math.max(0,(wy+50)*OVERVIEW);
    const sw=Math.min(ov.canvas.width,(ex+MAP_WIDTH+10)*OVERVIEW)-sx,sh=Math.min(ov.canvas.height,(ey+50)*OVERVIEW)-sy;
    if(sw>0&&sh>0)ctx.drawImage(ov.canvas,sx,sy,sw,sh,sx/OVERVIEW-MAP_WIDTH-10,sy/OVERVIEW-50,sw/OVERVIEW,sh/OVERVIEW);
    if (far) {this.terrainPending=false;return;}
    const [vl, vt] = this.worldAt(0, 0);
    const [vr, vb] = this.worldAt(this.width, this.height);
    const count = Math.ceil(SIZE / CHUNK), visible = [], pending = [];
    this.frameId = (this.frameId || 0) + 1;
    for (let cy = 0; cy < count; cy++) for (let cx = 0; cx < count; cx++) {
      const bounds = chunkBounds(cx, cy);
      if (bounds.right < vl || bounds.left > vr || bounds.bottom < vt || bounds.top > vb) continue;
      const key = cx + "," + cy;
      let chunk = this.chunks.get(key);
      if (!chunk) { chunk = renderChunk(this.village, cx, cy); this.chunks.set(key, chunk); }
      chunk.used = this.frameId; visible.push(chunk);
      if (!chunk.ready) pending.push(chunk);
    }
    pending.sort((a, b) => {
      const score = c => Math.abs((c.bounds.left + c.bounds.right) / 2 - this.camera.x) + Math.abs((c.bounds.top + c.bounds.bottom) / 2 - this.camera.y);
      return score(a) - score(b);
    });
    // Geração cooperativa: orçamento de 2,5 ms, com checagem a cada oito tiles.
    const deadline = performance.now() + 2.5;
    for (const chunk of pending) {
      advanceChunk(chunk, this.village, deadline);
      if (performance.now() >= deadline) break;
    }
    this.terrainPending=visible.some(chunk=>!chunk.ready);
    for (const chunk of visible) if (chunk.ready) {
      const b=chunk.bounds,l=Math.max(b.left,vl-2),t=Math.max(b.top,vt-2),r=Math.min(b.right,vr+2),bot=Math.min(b.bottom,vb+2);
      const k=chunk.res||1;if(r>l&&bot>t)ctx.drawImage(chunk.canvas,(l-b.left)*k,(t-b.top)*k,(r-l)*k,(bot-t)*k,l,t,r-l,bot-t);
    }
    // Nunca descarta chunks ainda visíveis, mesmo quando o zoom mostra mais de 28.
    const limit = Math.max(CHUNK_KEEP, visible.length);
    if (this.chunks.size > limit) {
      const old = [...this.chunks].filter(([, c]) => c.used !== this.frameId).sort((a, b) => a[1].used - b[1].used);
      for (const [key, chunk] of old) {
        if (this.chunks.size <= limit) break;
        this.chunks.delete(key); if (chunk.canvas) { chunk.canvas.width = 0; chunk.canvas.height = 0; }
      }
    }
  }

  effectVisible(px,py,rx=0,ry=rx){
    const visible=px+rx>=this.camera.x-this.rect.x/this.scale&&px-rx<=this.camera.x+(this.width-this.rect.x)/this.scale&&py+ry>=this.camera.y-this.rect.y/this.scale&&py-ry<=this.camera.y+(this.height-this.rect.y)/this.scale;
    if(this.renderStats){if(visible)this.renderStats.effectsDrawn++;else this.renderStats.effectsCulled++;}return visible;
  }
  addDrawable(list,object,kind,depth,offset=0){
    const ox=object.x+offset,oy=object.y+offset,sx=(ox-oy)*TILE_X,sy=(ox+oy)*TILE_Y;
    const bounds=this.renderBounds;
    if(sx<bounds[0]||sx>bounds[1]||sy<bounds[2]||sy>bounds[3]){this.renderStats.objectsCulled++;return;}
    let record=this.drawableRecords.get(object);
    if(!record||record._kind!==kind){record={_kind:kind};record[kind]=kind==="hall"?true:object;this.drawableRecords.set(object,record);this.renderStats.recordsBuilt++;}
    record.depth=depth;record.sx=sx;record.sy=sy;list.push(record);
  }
  prepareDrawables(){
    if(!this.drawableRecords){this.drawableRecords=new WeakMap();this.drawableList=[];this.drawableInputs=[];this.drawableDepths=[];this.drawableSerials=[];this.sortedDrawables=[];this.staticInputs=[];this.staticDepths=[];this.staticSerials=[];this.sortedStatic=[];this.staticBuffer=[];this.dynamicBuffer=[];this.renderBounds=[0,0,0,0];this.renderStats={recordsBuilt:0,sorts:0,sortsReused:0,staticSorts:0,dynamicSorts:0,objectsCulled:0,effectsCulled:0,effectsDrawn:0};}
    const bounds=this.renderBounds,x=this.rect.x/this.scale,y=this.rect.y/this.scale;
    bounds[0]=this.camera.x-x-155;bounds[1]=this.camera.x+x+155;bounds[2]=this.camera.y-y-160;bounds[3]=this.camera.y+y+160;
    const list=this.drawableList;list.length=0;const w=this.village;
    this.addDrawable(list,w.hall,"hall",w.hall.x+w.hall.y+6.5,2);
    if(w.rival&&!w.rival.hall.dead)this.addDrawable(list,w.rival.hall,"enemyHall",w.rival.hall.x+w.rival.hall.y+6.5,2);
    const cmds=comandantesDe(w);for(const g of cmds)if(!g.lost)this.addDrawable(list,g.hall,"enemyHall",g.hall.x+g.hall.y+6.5,2);
    for(const buildings of [w.buildings,w.rival?.buildings||[],...cmds.map(g=>g.buildings)])for(const b of buildings)if(b.kind!=="fazenda")this.addDrawable(list,b,"building",buildingDepth(b),b.size/2);
    for(const u of w.units)this.addDrawable(list,u,"unit",u.x+u.y);
    for(const b of w.boats||[])this.addDrawable(list,b,"boat",b.x+b.y);
    for(const workers of [w.workers,w.rival?.workers||[],...cmds.map(g=>g.workers)])for(const a of workers)if(!a.noCentro)this.addDrawable(list,a,"worker",a.x+a.y); // V171: dentro do Centro não aparece
    for(const a of w.sheep)this.addDrawable(list,a,"sheep",a.x+a.y);
    // V112: objetos de cenário (casa da senhora, personagens da Jornada...): {x, y, depth, draw(ctx, view) -> contorno}
    if(w.decos)for(const d of w.decos)if(!d.hidden)this.addDrawable(list,d,"deco",d.depth??d.x+d.y);
    return list;
  }
  // V141: ORDEM PELA ÁREA DE CHÃO. Um número só (x+y) não basta para um prédio de várias casas:
  // perto das quinas, quem passa pela FRENTE tem x+y menor que o do prédio e a parede cobria a
  // cabeça. Regra exata do isométrico para prismas verticais: um bloco [x0,x1]×[y0,y1] só pode
  // cobrir um ponto (x,y) se x < x1 e y < y1. Se o personagem já passou da borda da frente em x
  // OU em y, nada daquele bloco fica na frente dele: ele sobe para logo depois do bloco na ordem.
  ajustarPorArea(list){
    const grade=this._areaGrade||(this._areaGrade=new Map()),blocos=this._areaBlocos||(this._areaBlocos=[]);grade.clear();blocos.length=0;
    const w=this.village,TOL=.12;
    const registrar=(r,x0,y0,x1,y1,grupo)=>{const b={r,x0,y0,x1,y1,grupo:grupo||null,marca:0};blocos.push(b);
      for(let y=Math.floor(y0);y<Math.ceil(y1);y++)for(let x=Math.floor(x0);x<Math.ceil(x1);x++){const k=x*8192+y,l=grade.get(k);if(l)l.push(b);else grade.set(k,[b]);}};
    let atores=0;
    for(const r of list){
      if(r.building){const b=r.building;registrar(r,b.x,b.y,b.x+b.size,b.y+b.size);}
      else if(r.hall){registrar(r,w.hall.x,w.hall.y,w.hall.x+(w.hall.size||HALL_SIZE),w.hall.y+(w.hall.size||HALL_SIZE));}
      else if(r.enemyHall){const h=r.enemyHall;registrar(r,h.x,h.y,h.x+(h.size||HALL_SIZE),h.y+(h.size||HALL_SIZE));}
      else if(r.node){const n=r.node;registrar(r,n.x,n.y,n.x+1,n.y+1);}
      else if(r.grove){for(const m of r.grove.members)if(m.alive!==false&&m.node)registrar(r,m.node.x,m.node.y,m.node.x+1,m.node.y+1,r.grove);}
      else if(r.deco){const a=r.deco.area;if(a)registrar(r,a[0],a[1],a[2],a[3]);else if(r.deco.fake)atores++;}
      else atores++;
    }
    if(!atores||!blocos.length)return;
    let selo=(this._areaSelo||0);const cobre=this._areaCobre||(this._areaCobre=new Set()),vistos=this._areaVistos||(this._areaVistos=[]);
    for(const r of list){
      const ator=r.unit||r.worker||r.sheep||r.boat||(r.deco&&!r.deco.area&&r.deco.fake?r.deco:null);if(!ator)continue;
      const ux=ator.x,uy=ator.y,base=ux+uy;selo++;cobre.clear();vistos.length=0;let teto=Infinity;
      for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const l=grade.get((Math.floor(ux)+dx)*8192+Math.floor(uy)+dy);if(!l)continue;
        for(const b of l){if(b.marca===selo)continue;b.marca=selo;
          if(ux<b.x1-TOL&&uy<b.y1-TOL){cobre.add(b.grupo||b.r);if(b.r.depth>base&&b.r.depth<teto)teto=b.r.depth;}   // este bloco pode cobrir o personagem: ele fica abaixo dele
          else if(b.r.depth>base)vistos.push(b);}}
      // sobe para depois de tudo o que está perto e NÃO pode cobri-lo (num bosque: nenhuma das árvores)
      let sobe=base;for(const b of vistos)if(!cobre.has(b.grupo||b.r)&&b.r.depth>sobe)sobe=b.r.depth;
      if(sobe>base)r.depth=Math.min(sobe+.001,teto-.001);
    }
    this._areaSelo=selo;
  }
  // o mesmo teste para a silhueta "atrás do prédio": só quando o bloco pode mesmo cobrir
  podeCobrir(area,x,y){return !area||(x<area[2]-.12&&y<area[3]-.12);}
  orderDrawables(list){
    this.ajustarPorArea(list);
    let changed=list.length!==this.drawableInputs.length;
    for(let i=0;i<list.length;i++){
      const r=list[i],serial=r.node?.renderSerial;r.inputOrder=i;
      if(this.drawableInputs[i]!==r||this.drawableDepths[i]!==r.depth||this.drawableSerials[i]!==serial)changed=true;
      this.drawableInputs[i]=r;this.drawableDepths[i]=r.depth;this.drawableSerials[i]=serial;
    }
    this.drawableInputs.length=list.length;this.drawableDepths.length=list.length;this.drawableSerials.length=list.length;
    if(!changed){for(let i=0;i<list.length;i++)list[i]=this.sortedDrawables[i];this.renderStats.sortsReused++;return;}
    const fixed=this.staticBuffer,moving=this.dynamicBuffer;fixed.length=0;moving.length=0;
    for(const r of list)(r.node||r.grove||r.building||r.hall||r.enemyHall?fixed:moving).push(r);
    let staticChanged=fixed.length!==this.staticInputs.length;
    for(let i=0;i<fixed.length;i++){
      const r=fixed[i],serial=r.node?.renderSerial;
      if(this.staticInputs[i]!==r||this.staticDepths[i]!==r.depth||this.staticSerials[i]!==serial)staticChanged=true;
      this.staticInputs[i]=r;this.staticDepths[i]=r.depth;this.staticSerials[i]=serial;
    }
    this.staticInputs.length=fixed.length;this.staticDepths.length=fixed.length;this.staticSerials.length=fixed.length;
    const compare=(a,b)=>a.depth-b.depth||(a.node&&b.node?a.node.renderSerial-b.node.renderSerial:a.inputOrder-b.inputOrder);
    if(staticChanged){fixed.sort(compare);this.sortedStatic.length=fixed.length;for(let i=0;i<fixed.length;i++)this.sortedStatic[i]=fixed[i];this.renderStats.staticSorts++;}
    moving.sort(compare);this.renderStats.dynamicSorts++;
    const statics=this.sortedStatic;let a=0,b=0,i=0;
    while(a<statics.length&&b<moving.length)list[i++]=compare(statics[a],moving[b])<=0?statics[a++]:moving[b++];
    while(a<statics.length)list[i++]=statics[a++];while(b<moving.length)list[i++]=moving[b++];
    this.sortedDrawables.length=list.length;for(let i=0;i<list.length;i++)this.sortedDrawables[i]=list[i];this.renderStats.sorts++;
  }
  visibleAt(x, y) {
    const px = (x - y) * TILE_X, py = (x + y) * TILE_Y; // = project(), sem criar par (V101)
    return Math.abs(px - this.camera.x) <= this.rect.x / this.scale + 155 && Math.abs(py - this.camera.y) <= this.rect.y / this.scale + 160;
  }

  drawSiteStatus(building, selected) {
    const ctx = this.ctx;
    const half = building.size / 2;
    const zs = { casa: 56, torre: 100, fazenda: 18, moinho: 84, palicada: 34, muralha: 40 };
    const [x, y] = project(building.x + half, building.y + half, building.kind === "torre" && typeof ArcheryV64 !== "undefined" ? ArcheryV64.statusHeight(building) : (zs[building.kind] ?? 82));
    const training = building.done;
    const builders = (building.owner || this.village).buildersOf(building);
    const progress = training ? building.training / SQUADS[squadOrderKey(building.queue[0])].time : building.progress;
    ctx.fillStyle = "#2a2e20";
    ctx.fillRect(x - 27, y - 4, 54, 8);
    ctx.fillStyle = training ? ((building.owner || this.village).barracksBlocked(building) ? "#e58d75" : "#8fb8ff") : builders ? "#edc578" : "#a59a74";
    ctx.fillRect(x - 25, y - 2, 50 * clamp(progress, 0, 1), 4);
    if (training) return;
    if (selected || builders) {
      ctx.textAlign = "center";
      ctx.font = "800 12px 'Alegreya Sans', system-ui";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#1f2419";
      const label = Math.floor(building.progress * 100) + "%";
      ctx.strokeText(label, x, y - 8);
      ctx.fillStyle = "#f8e6b5";
      ctx.fillText(label, x, y - 8);
    }
  }

  drawMinimap() {
    // V73: minimapa escondido ou sem tamanho (layout estreito) não tem o que desenhar.
    if (this.minimap?.hidden || !(this.minimap?.width > 8 && this.minimap?.height > 8) || !(this.miniScale > 0)) return;
    // V101 (item 5): sem montar texto a cada quadro; redesenho no máx. ~7×/s (o minimapa é pequeno)
    const k=this._miniVals||(this._miniVals=[]),vals=[Math.floor(this.village.time*10),this.camera.x,this.camera.y,this.scale,this.width,this.height,this.minimap.width,this.minimap.height,this.village.nodes.revision,this.village.buildings.length,this.village.rival?.buildings.length,this.village.gnomes?.hall.dead,this.village.gnomes?.buildings.length,this.village.gnomes?.workers.length,this.village.units.length,this.village.workers.length,this.village.boats?.length];
    let changed=k.length!==vals.length;for(let i=0;i<vals.length&&!changed;i++)if(k[i]!==vals[i])changed=true;
    const now=performance.now();if(!changed||now-(this._miniAt||0)<140)return;this._miniAt=now;for(let i=0;i<vals.length;i++)k[i]=vals[i];k.length=vals.length;
    const ctx = this.miniCtx;
    const { width, height } = this.minimap;
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.translate(width / 2, (height - MAP_HEIGHT * this.miniScale) / 2);
    ctx.scale(this.miniScale, this.miniScale);
    const ov = this.overview.canvas;
    ctx.drawImage(ov, -MAP_WIDTH - 10, -50, ov.width / OVERVIEW, ov.height / OVERVIEW);
    if (this.miniResourceRevision !== this.village.nodes.revision) {
      this.miniResources = [...this.village.nodes.values()].filter(node => node.type !== "madeira");
      this.miniResourceRevision = this.village.nodes.revision;
    }
    for (const node of this.miniResources) {
      const colors = { comida: "#e0674c", pedra: "#e8e4cc", ouro: "#ffd76a" };
      polygon(ctx, diamond(node.x - .6, node.y - .6, 2.2), colors[node.type]);
    }
    const dot = 1.7 * this.dpr / this.miniScale;
    for (const sheep of this.village.sheep) oval(ctx, ...project(sheep.x, sheep.y), dot * .9, dot * .7, "#ffffff");
    for (const unit of this.village.units) oval(ctx, ...project(unit.x, unit.y), dot, dot * .75, unit.team === (globalThis.EQUIPE_LOCAL || "jogador") ? "#5b8cff" : "#ff4a3a", "#000", dot * .25);
    const hall = this.village.hall;
    polygon(ctx, diamond(hall.x, hall.y, 4), "#e9b56c", "#f6d797", 7);
    if (this.village.rival && !this.village.rival.hall.dead) {
      const rivalHall = this.village.rival.hall;
      polygon(ctx, diamond(rivalHall.x, rivalHall.y, 4), "#ff4a3a", "#ffb2a0", 8);
    }
    const cmds=comandantesDe(this.village);for(const g of cmds)if(!g.lost){const h=g.hall;polygon(ctx,diamond(h.x,h.y,HALL_SIZE),"#3d6a9e","#e6e2d6",8);}
    for (const b of [...this.village.buildings, ...(this.village.rival?.buildings || []),...cmds.flatMap(g=>g.buildings)]) {
      const color = b.team === "gnomos" || b.team === "gnomos2" ? "#5b8fd0" : (b.team || "jogador") !== (globalThis.EQUIPE_LOCAL || "jogador") ? "#e95349" : b.kind === "fazenda" ? (b.exhausted ? "#8a6a42" : "#d9c25a") : BUILDINGS[b.kind].wall ? "#cfc8b4" : b.done ? "#e9b56c" : "#a08a5e";
      polygon(ctx, diamond(b.x, b.y, b.size), color, BUILDINGS[b.kind].wall ? null : "#f6d797", 4);
    }
    for (const worker of [...this.village.workers, ...(this.village.rival?.workers || []),...cmds.flatMap(g=>g.workers)]) if (!worker.noCentro) oval(ctx, ...project(worker.x, worker.y), dot, dot * .75, worker.team === "gnomos" || worker.team === "gnomos2" ? "#e6e2d6" : (worker.team || "jogador") !== (globalThis.EQUIPE_LOCAL || "jogador") ? "#ff7866" : "#8fe3ff", "#0b2a33", dot * .25);
    if (typeof drawFishingMinimap === "function") drawFishingMinimap(this);
    const [left, top] = this.worldAt(0, 0);
    ctx.strokeStyle = "#fbebba";
    ctx.lineWidth = this.dpr / this.miniScale;
    ctx.strokeRect(left, top, this.width / this.scale, this.height / this.scale);
    ctx.restore();
  }

  centerFromMinimap(event) {
    const bounds = this.minimap.getBoundingClientRect();
    const mx = (event.clientX - bounds.left) * this.minimap.width / bounds.width;
    const my = (event.clientY - bounds.top) * this.minimap.height / bounds.height;
    this.centerWorld((mx - this.minimap.width / 2) / this.miniScale,
      (my - (this.minimap.height - MAP_HEIGHT * this.miniScale) / 2) / this.miniScale);
  }
}

function drawOwnership(ctx, b, z) {
  const [x, y] = project(b.x + b.size / 2, b.y + b.size / 2, z);
  ctx.textAlign = "center";
  ctx.font = "bold 12px system-ui";
  ctx.lineWidth = 3; ctx.strokeStyle = "#251610";
  const label = b.owner?.isGnomeFaction ? (b.isHall ? "VILA DO COMANDANTE · NÍVEL " + b.level : "COMANDANTE") : b.isHall ? "ALDEIA RIVAL · NÍVEL " + b.level : "RIVAL";
  const vizinho = Boolean(b.owner?.isGnomeFaction); // V142: a vila do Comandante aparece em azul
  ctx.strokeText(label, x, y - 8); ctx.fillStyle = vizinho ? "#bcd6f5" : "#ffb7a4"; ctx.fillText(label, x, y - 8);
  ctx.fillStyle = vizinho ? "#17263a" : "#351c17"; ctx.fillRect(x - 25, y, 50, 5);
  ctx.fillStyle = vizinho ? "#5b8fd0" : "#e75b4b"; ctx.fillRect(x - 25, y, 50 * clamp(b.hp / b.maxHp, 0, 1), 5);
}

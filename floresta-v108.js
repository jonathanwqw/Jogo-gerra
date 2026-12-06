"use strict";
// =========================================================
// Aldeia CC — V108: FLORESTAS EM BOSQUES
// Árvores soltas continuam como antes. Nas florestas, as árvores são agrupadas em BOSQUES
// de 3 formatos — pequeno (2x2), comprido (3x2 / 2x3) e grande (3x3) — e cada bosque é
// desenhado numa IMAGEM SÓ: chão de mata, sombras e copas encostadas, com 1 ou 2 espécies
// dominantes (carvalho, carvalho escuro, pinheiro, pinheiro azulado; às vezes um de outono).
// Desgaste: cada árvore do bosque passa por cheia → desbastada → rala → toco conforme é
// cortada; a imagem do bosque é refeita na hora (só quando algo muda), então o desgaste
// aparece exatamente onde o aldeão está cortando.
// Só o desenho muda: cada árvore continua sendo um recurso (coleta, caminho, clique).
// Peças: sprites/floresta/pecas.png (testes/gerar-floresta-v108.py), nativa, desenhada em 2x.
// =========================================================
const FLORESTA = { on: true, stats: { bosques: 0, arvores: 0, soltas: 0, refeitos: 0 } };
(() => {
  const CW = 44, CH = 60, AX = 22, AY = 52, ROWS_SP = 5;
  const FLOOR = ["#3d4e29", "#5b6e3a", "#6f7f45", "#34442a"];
  let atlas = null, atlasOk = false;
  function load() {
    if (atlas || typeof Image !== "function") return;
    atlas = new Image();
    atlas.onload = () => { atlasOk = atlas.naturalWidth === CW * 3; };
    let retry = false;
    atlas.onerror = () => { if (!retry) { retry = true; atlas.src = "sprites/floresta/pecas.png?r=1"; } };
    atlas.src = "sprites/floresta/pecas.png";
  }
  const groves = new WeakMap(), groveOf = new WeakMap(); // vila -> bosques; árvore -> bosque

  // ---------- partição da floresta em bosques (uma vez por vila) ----------
  function partition(v) {
    const list = [];
    const plain = n => n && n.type === "madeira";
    const at = (x, y) => (x >= 0 && y >= 0 && x < SIZE && y < SIZE) ? v.nodes.get(indexOfTile(x, y)) : null;
    const free = (x, y) => { const n = at(x, y); return plain(n) && !groveOf.has(n) ? n : null; };
    const forestish = (x, y) => { let k = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && plain(at(x + dx, y + dy))) k++; return k >= 3; };
    const A = [[3, 3, 8], [3, 2, 6], [2, 3, 6], [2, 2, 4]], B = [[3, 2, 6], [2, 3, 6], [3, 3, 8], [2, 2, 4]], C = [[2, 2, 4], [2, 3, 6], [3, 2, 6], [3, 3, 8]];
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      if (!free(x, y) || !forestish(x, y)) continue;
      const r = hash(x * 13 + 5, y * 17 + 3), order = r < .45 ? A : r < .8 ? B : C;
      for (const [w, h, need] of order) {
        const members = [];
        for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) { const n = free(xx, yy); if (n) members.push(n); }
        if (members.length < need) continue;
        const g = makeGrove(v, x, y, w, h, members); list.push(g);
        for (const n of members) groveOf.set(n, g);
        break;
      }
    }
    let total = 0, loose = 0;
    for (const n of v.nodes.values()) if (n.type === "madeira") { total++; if (!groveOf.has(n)) loose++; }
    FLORESTA.stats.bosques = list.length; FLORESTA.stats.arvores = total - loose; FLORESTA.stats.soltas = loose;
    return list;
  }
  function makeGrove(v, x0, y0, w, h, nodes) {
    const seed = hash(x0 * 7 + 1, y0 * 11 + 2), main = Math.floor(seed * 4), second = (main + 1 + Math.floor(hash(x0, y0 + 9) * 3)) % 4;
    const members = nodes.map(n => {
      const r = hash(n.x * 31 + 7, n.y * 7 + 31), r2 = hash(n.x + 3, n.y * 3 + 5);
      return { node: n, x: n.x, y: n.y, max: Math.max(n.amount, RESOURCE.madeira.amount), sp: r2 < .05 ? 4 : r < .65 ? main : second,
        jx: Math.round((hash(n.x * 5, n.y + 1) - .5) * 6), jy: Math.round((hash(n.x + 2, n.y * 5) - .5) * 4), toco: r2 > .5 ? 1 : 0, alive: true, shape: null };
    });
    const ox = h * 16 + 24, oy = 52;
    return { x0, y0, w, h, x: x0 + w / 2, y: y0 + h / 2, depth: x0 + y0 + w + h - 1, members, ox, oy, W: ox + w * 16 + 24, H: oy + (w + h) * 8 + 6,
      key: "", canvas: null, cover: null, village: v };
  }
  FLORESTA.groveFor = function (v, node) {
    if (!FLORESTA.on || !atlasOk || !node || node.type !== "madeira" || v.expeditionIsland) return null; // V134: na ilha, árvores soltas
    if (!groves.has(v)) groves.set(v, partition(v));
    return groveOf.get(node) || null;
  };

  // ---------- estado e imagem de cada bosque ----------
  const stateOf = (v, m) => {
    const n = m.node, alive = n.amount > 0 && v.nodes.get(indexOfTile(m.x, m.y)) === n; m.alive = alive;
    if (!alive) return 3;
    const q = n.amount / m.max; return q > .66 ? 0 : q > .33 ? 1 : 2;
  };
  function bake(g, states) {
    if (!g.canvas) { g.canvas = document.createElement("canvas"); g.canvas.width = g.W; g.canvas.height = g.H; g.ctx = g.canvas.getContext("2d"); }
    const c = g.ctx; c.clearRect(0, 0, g.W, g.H); c.imageSmoothingEnabled = false;
    const P = (x, y) => [Math.round(g.ox + (x - g.x0 - (y - g.y0)) * 16), Math.round(g.oy + (x - g.x0 + y - g.y0) * 8)];
    // chão de mata (fica mesmo depois do corte: é a "clareira" do bosque)
    c.fillStyle = "#4a5c31";
    for (const m of g.members) {
      const a = P(m.x, m.y), b = P(m.x + 1, m.y), d = P(m.x + 1, m.y + 1), e = P(m.x, m.y + 1);
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(d[0], d[1]); c.lineTo(e[0], e[1]); c.closePath(); c.fill();
    }
    for (const m of g.members) for (let i = 0; i < 12; i++) {
      const [u, v] = P(m.x + hash(m.x * 3 + i, m.y + i * 7), m.y + hash(m.x + i * 5, m.y * 3 + i));
      c.fillStyle = FLOOR[(i + m.x) % 4]; c.fillRect(u, v, 1, 1);
    }
    for (const m of g.members) for (let i = 0; i < 2; i++) {        // moitas baixas
      const [u, v] = P(m.x + .2 + hash(m.x + i, m.y * 9) * .6, m.y + .2 + hash(m.x * 9, m.y + i) * .6);
      c.fillStyle = "#26371c"; c.fillRect(u - 3, v - 2, 7, 4); c.fillStyle = "#3f5a2c"; c.fillRect(u - 2, v - 2, 5, 3); c.fillStyle = "#56743a"; c.fillRect(u - 1, v - 2, 2, 1);
    }
    // árvores de trás para a frente
    const order = g.members.map((m, i) => i).sort((a, b) => (g.members[a].x + g.members[a].y) - (g.members[b].x + g.members[b].y) || g.members[a].x - g.members[b].x);
    for (const i of order) {
      const m = g.members[i], st = states[i], [u0, v0] = P(m.x + .5, m.y + .5), u = u0 + m.jx, v = v0 + m.jy;
      if (st < 3) { c.fillStyle = "#2f3f24"; c.fillRect(u - 7, v - 1, 15, 3); c.fillRect(u - 5, v - 2, 11, 5); }
      const sx = st === 3 ? m.toco * CW : st * CW, sy = st === 3 ? ROWS_SP * CH : m.sp * CH;
      c.drawImage(atlas, sx, sy, CW, CH, u - AX, v - AY, CW, CH);
    }
    FLORESTA.stats.refeitos++;
  }
  // desenha o bosque; devolve o contorno (para esconder quem está atrás) e prepara o clique em cada árvore
  FLORESTA.draw = function (ctx, g) {
    const v = g.village, states = g._st || (g._st = new Array(g.members.length));
    let key = "", any = false;
    for (let i = 0; i < g.members.length; i++) { states[i] = stateOf(v, g.members[i]); key += states[i]; if (states[i] < 3) any = true; }
    if (!any) return null;
    if (key !== g.key) { bake(g, states); g.key = key; }
    const wx = (g.x0 - g.y0) * TILE_X, wy = (g.x0 + g.y0) * TILE_Y;
    ctx.save(); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(g.canvas, wx - g.ox * 2, wy - g.oy * 2, g.W * 2, g.H * 2);
    ctx.restore();
    if (!g.cover) {
      const p = (x, y, z = 0) => project(x, y, z), x = g.x0, y = g.y0, X = g.x0 + g.w, Y = g.y0 + g.h;
      g.cover = hullShape([p(x, y), p(X, y), p(X, Y), p(x, Y), p(x + .5, y + .5, 86), p(X - .5, y + .5, 86), p(x + .5, Y - .5, 86), p(X - .5, Y - .5, 86)]);
      for (const m of g.members) {
        const [cx, cy] = project(m.x + .5, m.y + .5), u = cx + m.jx * 2, w = cy + m.jy * 2;
        m.shape = [[u - 22, w + 6], [u - 22, w - 84], [u + 22, w - 84], [u + 22, w + 6]];
        // a árvore que cai (animação do corte) é a peça "rala" da espécie
        m.node.renderSprite = pieceSprite(m.sp);
      }
    }
    return g.cover;
  };
  const pieces = [];
  function pieceSprite(sp) {
    if (pieces[sp]) return pieces[sp];
    const c = document.createElement("canvas"); c.width = CW; c.height = CH;
    const k = c.getContext("2d"); k.drawImage(atlas, 2 * CW, sp * CH, CW, CH, 0, 0, CW, CH);
    return (pieces[sp] = { canvas: c, w: CW * 2, h: CH * 2, ax: AX * 2, ay: AY * 2, shape: [] });
  }
  FLORESTA.list = v => groves.get(v) || [];
  FLORESTA.load = load;
  load();
})();

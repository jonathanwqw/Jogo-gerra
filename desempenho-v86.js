"use strict";
// =========================================================
// Aldeia CC — V86: DESEMPENHO (dossiê DOSSIE-DESEMPENHO-V86.txt, itens aprovados)
// P1 Manchas "assadas" numa camada (decal baking): pintadas uma vez numa imagem do
//    tamanho da área das manchas; a cada quadro só a imagem é posicionada. Refeita
//    quando surge/some mancha e, no máximo, 8 vezes por segundo para crescer e
//    desbotar. Mover a câmera não refaz nada.          Visual ~1–2% · Mecânica 0%
// P2 Partículas e efeitos em pixel agrupados por cor (batching): um comando por cor
//    em vez de um por partícula.                       Visual ~1%   · Mecânica 0%
// P3 Mapa pronto de casas bloqueadas (data-oriented): a resposta de blocked() fica
//    num array, refeito só quando o mapa muda (mesma resposta). Visual 0% · Mecânica 0%
// P4 Índice de combate incremental: só move quem trocou de setor, mesma ordem de
//    desempate (mesmos alvos).                         Visual 0%    · Mecânica 0%
// P5 Ovelhas pastando/andando calculam 10x/s (perto de gente) ou 5x/s (longe); com
//    susto, caçada ou captura continuam 20x/s. O desenho suaviza o passo.
//                                                      Visual 0–1%  · Mecânica ~1–2%
// P7b Velocidade: se o aparelho não acompanha (o relógio descarta tempo por 10 s
//    seguidos), reduz sozinho (2x -> 1,5x, 4x -> 3x...) e avisa. Mecânica 0%.
// =========================================================
const PERF86 = { splatHz: 8, splatMaxPixels: 4e6, sheepNear: .1, sheepFar: .2, sheepNearDist: 15 };

// ---------- P1: manchas numa camada ----------
(() => {
  if (typeof drawSplats !== "function") return;
  const base = drawSplats;
  drawSplats = function (ctx, view) {
    const list = view.splats;
    // flechas cravadas (decals) seguem como antes: poucas e de vida curta
    // V101 (item 5): o "view só com flechas" é criado uma vez (antes: um objeto + lista por quadro)
    const decalsOnly = view.__decalsOnly || (view.__decalsOnly = Object.create(view, { splats: { value: [], writable: true } }));
    if (!list.length || typeof document === "undefined") { if (!list.length) base(ctx, decalsOnly); else base(ctx, view); return; }
    const t = view.simTime, s = view.scale, d = view.dpr;
    let animating = false, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of list) {
      const age = t - p.born; if ((p.pool && age < 3) || age > 32) animating = true;
      const px = (p.x - p.y) * TILE_X, py = (p.x + p.y) * TILE_Y, r = (p.pool ? p.grow : p.r) + 4; // = project(), sem criar par
      if (px - r < x0) x0 = px - r; if (px + r > x1) x1 = px + r; if (py - r * .5 < y0) y0 = py - r * .5; if (py + r * .5 > y1) y1 = py + r * .5;
    }
    const W = Math.ceil((x1 - x0) * s * d), H = Math.ceil((y1 - y0) * s * d);
    if (!(W > 0 && H > 0) || W * H > PERF86.splatMaxPixels) { base(ctx, view); return; } // área enorme: desenha direto
    const L = view.splatLayer || (view.splatLayer = { canvas: document.createElement("canvas"), key: "", builds: 0, hits: 0 });
    const tick = animating ? Math.floor(t * PERF86.splatHz) : -1;
    // V101: chave comparada campo a campo (antes: texto montado a cada quadro)
    const K = L.k || (L.k = []), x0f = Math.floor(x0), y0f = Math.floor(y0);
    const same = K[0] === list.length && K[1] === list[0].born && K[2] === list[list.length - 1].born && K[3] === tick && K[4] === s && K[5] === d && K[6] === x0f && K[7] === y0f && K[8] === W && K[9] === H;
    // refaz no máximo 8x/s (mancha nova aparece até 1/8 s depois); zoom/resolução refazem na hora
    const now = typeof performance !== "undefined" ? performance.now() : 0, zoom = L.s !== s || L.d !== d;
    if (!same && (zoom || !L.at || now - L.at >= 1000 / PERF86.splatHz)) {
      L.at = now; L.s = s; L.d = d;
      const c = L.canvas; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      const lc = c.getContext("2d"); lc.setTransform(1, 0, 0, 1, 0, 0); lc.clearRect(0, 0, W, H);
      lc.setTransform(s * d, 0, 0, s * d, -x0 * s * d, -y0 * s * d);
      const fake = L.fake || (L.fake = Object.create(view, { decals: { value: [], writable: true }, effectVisible: { value: () => true, writable: true } }));
      fake.simTime = animating ? tick / PERF86.splatHz : t;
      base(lc, fake);
      K[0] = list.length; K[1] = list[0].born; K[2] = list[list.length - 1].born; K[3] = tick; K[4] = s; K[5] = d; K[6] = x0f; K[7] = y0f; K[8] = W; K[9] = H;
      L.x0 = x0; L.y0 = y0; L.w = x1 - x0; L.h = y1 - y0; L.builds++;
    } else L.hits++;
    ctx.drawImage(L.canvas, L.x0, L.y0, L.w, L.h);
    if (view.decals.length) base(ctx, decalsOnly);
  };
})();

// ---------- P2: partículas e efeitos em pixel por cor ----------
(() => {
  if (typeof drawParticles === "function") {
    // V101 (item 5): grupos por cor e listas reaproveitados; coordenadas sem criar par por partícula
    const groups = new Map(), EMPTY = [];
    Ganchos.camada(globalThis, "drawParticles", "desempenho-v86:por-cor", base => function (ctx, view) {
      const list = view.particles;
      if (list && list.length) {
        // listas por cor com contador de uso (zerar com length = 0 jogava a memória fora e o push realocava)
        for (const g of groups.values()) g.n = 0;
        for (let pi = 0; pi < list.length; pi++) {
          const p = list[pi], x = (p.x - p.y) * TILE_X, y = (p.x + p.y) * TILE_Y - (p.z || 0);
          if (!view.effectVisible(x, y, p.r + 2, p.r + 2)) continue;
          let g = groups.get(p.color); if (!g) { g = []; g.n = 0; groups.set(p.color, g); }
          g[g.n] = x; g[g.n + 1] = y; g[g.n + 2] = p.r; g.n += 3;
        }
        for (const [color, g] of groups) {
          if (!g.n) continue;
          ctx.fillStyle = color; ctx.beginPath();
          for (let i = 0; i < g.n; i += 3) { ctx.moveTo(g[i] + g[i + 2], g[i + 1]); ctx.arc(g[i], g[i + 1], g[i + 2], 0, Math.PI * 2); }
          ctx.fill();
        }
        if (groups.size > 64) groups.clear();
      }
      const keep = view.particles; EMPTY.length = 0; view.particles = EMPTY;
      try { return base(ctx, view); } finally { view.particles = keep; }
    });
  }
  if (typeof pixelFxDraw === "function") {
    const base = pixelFxDraw;
    // o efeito em pixel só usa fillStyle + fillRect: junta os retângulos por cor
    // V101 (item 5): o gravador e as listas por cor são criados uma vez e reaproveitados
    const groups = new Map(); let cur = null, list = null;
    const rec = {
      set fillStyle(c) { cur = c; list = groups.get(c); if (!list) { list = []; list.n = 0; groups.set(c, list); } },
      get fillStyle() { return cur; },
      fillRect(x, y, w, h) { const n = list.n; list[n] = x; list[n + 1] = y; list[n + 2] = w; list[n + 3] = h; list.n = n + 4; }
    };
    pixelFxDraw = function (ctx, view) {
      // contador de uso por cor (zerar com length = 0 jogava a memória fora e o push realocava)
      for (const g of groups.values()) g.n = 0;
      if (groups.size > 96) groups.clear();
      cur = null; list = null;
      const out = base(rec, view);
      for (const [color, g] of groups) {
        if (!g.n) continue;
        ctx.fillStyle = color; ctx.beginPath();
        for (let i = 0; i < g.n; i += 4) ctx.rect(g[i], g[i + 1], g[i + 2], g[i + 3]);
        ctx.fill();
      }
      return out;
    };
  }
})();

// ---------- P3: mapa pronto de casas bloqueadas ----------
(() => {
  const P = Village.prototype, prev = P.blocked, N = SIZE * SIZE;
  P.blocked = function (x, y) {
    if (!(x >= 0 && y >= 0 && x < SIZE && y < SIZE) || (x | 0) !== x || (y | 0) !== y) return prev.call(this, x, y);
    // o mapa muda quando: recurso some/surge (nodes.revision), prédio entra/sai ou água muda
    // (navigationRevision), ou um Centro cai. Comparação direta, sem montar chave.
    const w = this.world || this, n = this.nodes.revision, r = w.navigationRevision || 0, ha = w.hall, hb = w.rival ? w.rival.hall : null;
    const ad = !!(ha && ha.dead), bd = !!(hb && hb.dead), nodes = this.nodes;
    let c = this._blockedCache;
    if (!c || c.n !== n || c.r !== r || c.ad !== ad || c.bd !== bd || c.ha !== ha || c.hb !== hb || c.nodes !== nodes)
      c = this._blockedCache = { n, r, ad, bd, ha, hb, nodes, a: c && c.a.length === N ? c.a.fill(0) : new Uint8Array(N) };
    const i = y * SIZE + x; let v = c.a[i];
    if (!v) { v = prev.call(this, x, y) ? 2 : 1; c.a[i] = v; }
    return v === 2;
  };
})();

// ---------- P4: índice de combate incremental ----------
(() => {
  if (typeof CombatSectors !== "function") return;
  const C = CombatSectors.prototype;
  const closed = e => e.dead || (typeof architectureOf === "function" && e.isBuilding && e.owner?.architectureV49?.lifecycle.closed.has(e));
  C.rebuild = function (world) {
    const stamp = this._stamp = (this._stamp || 0) + 1;
    let order = 0;
    const visit = list => { for (const e of list) { this.order.set(e, order++); e._sectorStamp = stamp; this.move(e); } };
    visit(world.units); visit(world.workers); if (world.rival) visit(world.rival.workers); if(world.gnomes)visit(world.gnomes.workers);if(world.gnomes2)visit(world.gnomes2.workers);
    visit(world.combatBuildings());
    // quem saiu das listas ou morreu sai da grade (como a reconstrução completa fazia)
    for (const [e, key] of this.membership) if (e._sectorStamp !== stamp || closed(e)) { this.cells.get(key)?.delete(e); this.membership.delete(e); }
    if (this.order.size > order * 2 + 64) for (const e of this.order.keys()) if (e._sectorStamp !== stamp) this.order.delete(e);
  };
})();

// ---------- P5: ovelhas em fatias de tempo ----------
(() => {
  const P = Village.prototype, prev = P.updateSheep;
  if (typeof prev !== "function") return;
  const calm = s => (s.state === "pastando" || s.state === "andando") && !s.hunter && !(s.startle > 0) && !s.threat;
  P.updateSheep = function (sheep, dt) {
    if (!calm(sheep)) { const acc = (sheep._sliceAcc || 0) + dt; sheep._sliceAcc = 0; return prev.call(this, sheep, acc); }
    // perto de gente (aldeão ou tropa): 10x/s; longe: 5x/s
    if ((sheep._nearCheck = (sheep._nearCheck || 0) - dt) <= 0) {
      sheep._nearCheck = 1; const R = PERF86.sheepNearDist ** 2;
      sheep._near = this.workers.some(w => distanceSq(w.x, w.y, sheep.x, sheep.y) < R) || (this.rival?.workers || []).some(w => distanceSq(w.x, w.y, sheep.x, sheep.y) < R) || this.units.some(u => distanceSq(u.x, u.y, sheep.x, sheep.y) < R);
    }
    const period = sheep._near ? PERF86.sheepNear : PERF86.sheepFar;
    sheep._sliceAcc = (sheep._sliceAcc || 0) + dt;
    if (sheep._sliceAcc + 1e-9 < period) return;
    const acc = sheep._sliceAcc; sheep._sliceAcc = 0;
    return prev.call(this, sheep, acc);
  };
  // desenho suave: a ovelha desliza até a posição calculada (só visual)
  if (typeof drawSheep === "function") {
    const draw = drawSheep;
    drawSheep = function (ctx, sheep, time, selected) {
      const rx = sheep._rx ?? sheep.x, ry = sheep._ry ?? sheep.y, dt = Math.min(.1, Math.max(0, time - (sheep._rt ?? time)));
      const k = 1 - Math.exp(-dt * 18), far = Math.abs(sheep.x - rx) + Math.abs(sheep.y - ry) > 1.5;
      sheep._rx = far ? sheep.x : rx + (sheep.x - rx) * k; sheep._ry = far ? sheep.y : ry + (sheep.y - ry) * k; sheep._rt = time;
      const x = sheep.x, y = sheep.y; sheep.x = sheep._rx; sheep.y = sheep._ry;
      try { return draw(ctx, sheep, time, selected); } finally { sheep.x = x; sheep.y = y; }
    };
  }
})();

// ---------- P7b: velocidade que o aparelho aguenta ----------
(() => {
  if (typeof window === "undefined" || typeof setInterval !== "function") return;
  let lastDropped = null, strikes = 0;
  setInterval(() => {
    try {
      if (typeof gameClock === "undefined" || typeof speed === "undefined" || typeof changeSpeed !== "function") return;
      const st = gameClock.stats(), dropped = st.droppedSeconds;
      if (lastDropped === null || document.hidden || paused || speed <= 1) { lastDropped = dropped; strikes = 0; return; }
      const lost = dropped - lastDropped; lastDropped = dropped;
      // perdeu mais de 15% do tempo de jogo nos últimos 5 s, duas vezes seguidas
      strikes = lost > .15 * speed * 5 ? strikes + 1 : 0;
      if (strikes >= 2) {
        strikes = 0; const next = Math.max(1, Math.round(speed * .75 * 2) / 2);
        changeSpeed(next);
        if (typeof showToast === "function") showToast("Aparelho no limite: velocidade reduzida para " + String(next).replace(".", ",") + "×.");
      }
    } catch (e) { /* nunca interrompe o jogo */ }
  }, 5000);
})();

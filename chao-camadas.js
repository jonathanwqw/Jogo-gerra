"use strict";
// =========================================================
// Aldeia CC — V100 (item 3): o CHÃO em duas camadas com margem
// Antes: 3 caches de tela inteira, um dentro do outro (terreno, composto da água,
// camada com margem), refeitos por câmera, por recurso que acabava e 8×/s pela
// água — e os blocos do terreno nasciam aos pedaços na tela.
// Agora (fora da visão de longe):
// - TERRENO numa camada com margem em volta da tela: só é refeito quando a câmera
//   sai da margem, o zoom/tamanho muda ou um bloco novo fica pronto. Andar = deslocar.
// - ÁGUA (costa, espuma, superfície) noutra camada com margem: anima sozinha 8×/s
//   com a câmera parada, sem arrastar o terreno junto.
// - Árvore/recurso que acaba: atualiza só a visão de longe e o minimapa.
// - Blocos: os da tela (e da margem) são gerados de uma vez no início; o resto do
//   mapa vai sendo preparado aos poucos (2 ms por quadro) — o chão não "surge" mais.
// - Cardumes e gaivotas: desenhados por quadro (antes iam no cache da água).
// A opção "Chão pela placa de vídeo" (gpu-chao.js), quando ligada, continua por cima.
// =========================================================
const CHAO_CAMADAS = { on: true, stats: { terreno: 0, agua: 0, inicio: 0, preparados: 0 } };
(() => {
  if (typeof document === "undefined" || typeof VillageMap === "undefined" || typeof navigator === "undefined" || !navigator.userAgent) return;
  const P = VillageMap.prototype;
  const NOOP = new Proxy({}, { get: () => () => {} });
  const canvas = () => { const c = document.createElement("canvas"); return { canvas: c, ctx: c.getContext("2d"), key: "" }; };
  // roda fn com a "tela" do mapa aumentada pela margem (o mesmo truque da camada antiga)
  function enlarged(view, mx, my, fn) {
    const W = view.width, H = view.height, rect = view.rect;
    view.width = W + 2 * mx; view.height = H + 2 * my; view.rect = { x: rect.x + mx, y: rect.y + my };
    try { return fn(); } finally { view.width = W; view.height = H; view.rect = rect; }
  }
  function prepare(L, view, mx, my) {
    const d = view.dpr, w = Math.max(1, Math.ceil((view.width + 2 * mx) * d)), h = Math.max(1, Math.ceil((view.height + 2 * my) * d));
    if (L.canvas.width !== w || L.canvas.height !== h) { L.canvas.width = w; L.canvas.height = h; }
    L.ctx.setTransform(1, 0, 0, 1, 0, 0); L.ctx.clearRect(0, 0, w, h);
    L.camX = view.camera.x; L.camY = view.camera.y; L.mx = mx; L.my = my;
  }
  const worldTransform = (paint, view) => paint.setTransform(view.scale * view.dpr, 0, 0, view.scale * view.dpr, (view.rect.x - view.camera.x * view.scale) * view.dpr, (view.rect.y - view.camera.y * view.scale) * view.dpr);
  const outside = (L, view, mx, my) => L.camX === undefined || Math.abs((view.camera.x - L.camX) * view.scale) > mx - 2 || Math.abs((view.camera.y - L.camY) * view.scale) > my - 2;
  function compose(ctx, L, view) {
    const s = view.scale, d = view.dpr, vw = Math.round(view.width * d), vh = Math.round(view.height * d);
    const ox = Math.round((L.mx + (view.camera.x - L.camX) * s) * d), oy = Math.round((L.my + (view.camera.y - L.camY) * s) * d);
    ctx.drawImage(L.canvas, ox, oy, vw, vh, 0, 0, vw, vh);
  }
  // árvore/recurso que acabou: só a visão de longe (e o minimapa, que a usa) muda
  function removedToOverview(view) {
    const list = view.village.removed; if (!list.length || !view.overview) return;
    const ov = view.overview;
    for (const node of list.splice(0)) {
      ov.ctx.save(); ov.ctx.setTransform(OVERVIEW, 0, 0, OVERVIEW, (MAP_WIDTH + 10) * OVERVIEW, 50 * OVERVIEW);
      overviewTile(ov.ctx, view.village, node.x, node.y); ov.ctx.restore();
    }
  }
  // o resto do mapa, aos poucos (só quando o mapa inteiro cabe na memória)
  function prepareRest(view) {
    if (typeof CHUNK_KEEP === "undefined" || CHUNK_KEEP < 64 || view.terrainPending || !view.chunks) return;
    const C = view.chaoCamadas; if (C.allReady) return;
    const count = Math.ceil(SIZE / CHUNK), [wx, wy] = unproject(view.camera.x, view.camera.y);
    const ccx = Math.floor(wx / CHUNK), ccy = Math.floor(wy / CHUNK);
    let best = null, bd = Infinity;
    for (let cy = 0; cy < count; cy++) for (let cx = 0; cx < count; cx++) {
      const ch = view.chunks.get(cx + "," + cy); if (ch?.ready) continue;
      const dd = (cx - ccx) ** 2 + (cy - ccy) ** 2; if (dd < bd) { bd = dd; best = [cx, cy, ch]; }
    }
    if (!best) { C.allReady = true; return; }
    let [cx, cy, ch] = best;
    if (!ch) { ch = renderChunk(view.village, cx, cy); view.chunks.set(cx + "," + cy, ch); }
    advanceChunk(ch, view.village, performance.now() + 2);
    if (ch.ready) CHAO_CAMADAS.stats.preparados++;
  }

  Ganchos.camada(VillageMap.prototype, "drawGround", "chao-camadas:duas-camadas", previous => function (ctx, far) {
    if (!CHAO_CAMADAS.on || far || !this.rect || !(this.width > 0)) return previous.call(this, ctx, far);
    const C = this.chaoCamadas || (this.chaoCamadas = { T: canvas(), A: canvas(), warm: false });
    if (C.reset) { C.reset = false; C.warm = false; C.allReady = false; C.T.key = ""; C.A.key = ""; }
    const v = this.village, W = this.width, H = this.height;
    const PF = typeof PERF !== "undefined" ? PERF : { maxMargin: 300, marginX: .32, marginY: .32, waterHz: 8, panHold: 220 };
    const mx = Math.ceil(Math.min(PF.maxMargin, W * PF.marginX)), my = Math.ceil(Math.min(PF.maxMargin, H * PF.marginY));
    removedToOverview(this);
    if (v.water && (!this.waterRenderer || this.waterRenderer.water !== v.water)) this.waterRenderer = new WaterRenderer(this);
    const renderer = v.water ? this.waterRenderer : null;
    // blocos da tela + margem: geração com orçamento; no início, todos de uma vez
    enlarged(this, mx, my, () => {
      P.drawTerrain.call(this, NOOP, false);
      if (!C.warm) { for (let i = 0; i < 400 && this.terrainPending; i++) P.drawTerrain.call(this, NOOP, false); C.warm = true; CHAO_CAMADAS.stats.inicio++; }
    });
    // blocos prontos na área da camada (tela + margem): os preparados fora dela não refazem nada
    let ready = 0; if (this.chunks) for (const ch of this.chunks.values()) if (ch.ready && ch.used === this.frameId) ready++;
    // ---- terreno
    const T = C.T, tkey = [W, H, this.dpr, this.scale, v.water?.seed, [...(this.coastLayers || [])].join(","), typeof CHUNK_RES !== "undefined" ? CHUNK_RES : 1].join(":");
    if (T.key !== tkey || T.ready !== ready || outside(T, this, mx, my)) {
      prepare(T, this, mx, my);
      enlarged(this, mx, my, () => {
        worldTransform(T.ctx, this);
        if (renderer) renderer.background(T.ctx);
        P.drawTerrain.call(this, T.ctx, false);
      });
      T.key = tkey; T.ready = ready; CHAO_CAMADAS.stats.terreno++;
    }
    // ---- água
    const A = C.A;
    if (renderer) {
      const akey = [W, H, this.dpr, this.scale, v.water.seed, renderer.shoreGeometryRevision || 0, renderer.coastAtlas?.built || 0].join(":");
      // ritmo da água em tempo real, o mesmo do modo antigo (8×/s, cai para 4×/s com FPS baixo),
      // e só com a câmera parada há pelo menos PERF.panHold ms (pausado: a imagem não muda)
      const now = performance.now(), phase = Math.floor(now / (1000 / (PF.waterHz || 8)));
      if (A.lastX !== undefined && (A.lastX !== this.camera.x || A.lastY !== this.camera.y)) A.panUntil = now + (PF.panHold || 220);
      const moving = now < (A.panUntil || 0) || A.simTime === v.time;
      A.lastX = this.camera.x; A.lastY = this.camera.y;
      const warming = renderer.shoreFramePending && now - (A.warmAt || 0) > 250;
      if (A.key !== akey || outside(A, this, mx, my) || warming || (!moving && A.phase !== phase)) {
        if (warming) A.warmAt = now;
        prepare(A, this, mx, my);
        const target = this.ctx;
        enlarged(this, mx, my, () => {
          this.ctx = A.ctx;
          try { worldTransform(A.ctx, this); renderer.draw(A.ctx); } finally { this.ctx = target; }
        });
        A.key = akey; A.phase = phase; A.simTime = v.time; CHAO_CAMADAS.stats.agua++;
      }
    }
    // ---- compõe: só deslocar as camadas prontas
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    compose(ctx, T, this);
    if (renderer && A.camX !== undefined) compose(ctx, A, this);
    ctx.restore();
    if (typeof drawFishSchools === "function") drawFishSchools(this, this.currentSelection);
    if (typeof drawSeagulls === "function") drawSeagulls(this, true);
    prepareRest(this);
  });
})();

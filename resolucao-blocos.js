"use strict";
// =========================================================
// Aldeia CC — V99 (item 1): o MUNDO desenhado direto em baixa resolução
// Antes: tudo era desenhado em resolução cheia e, em todo quadro, a "grade de
// pixels" encolhia a tela inteira e ampliava de volta (pagava a resolução cheia
// e depois jogava a qualidade fora; ~25 ms por quadro no celular simulado).
// Agora: o canvas do mapa já nasce no tamanho do bloco da grade (1 pixel do
// canvas = 1 "pixelão") e o navegador amplia com bordas duras, na GPU.
// - Câmera presa a pixels inteiros durante o desenho: o mundo anda de pixelão
//   em pixelão, sem o "tremido" de uma grade parada sobre um mundo deslizando.
// - Tudo que é interface e vem depois da grade (textos, fichas das tropas,
//   legendas, rotas de patrulha, caixa de marcação) vai para uma CAMADA NÍTIDA
//   por cima, em resolução cheia — nada de texto borrado.
// - Desligar "Grade de pixels no mapa" volta ao desenho em resolução cheia.
// =========================================================
const RES_BLOCOS = { on: true, ok: null };
(() => {
  if (typeof document === "undefined" || typeof VillageMap === "undefined" || typeof navigator === "undefined" || !navigator.userAgent) return;
  const P = VillageMap.prototype, baseResize = P.resize, baseMini = P.drawMinimap;
  const wanted = () => RES_BLOCOS.on && RES_BLOCOS.ok !== false && typeof PIXEL_ART !== "undefined" && PIXEL_ART.frame;
  const blockFor = view => Math.max(PIXEL_ART.minBlock, Math.round(PIXEL_ART.art * view.scale * (view.nativeRenderRatio || 1)));

  // ---------- resolução: o canvas do mapa no tamanho do bloco ----------
  P.resize = function () {
    const r = baseResize.apply(this, arguments);
    this.nativeDpr = this.dpr;
    const b = wanted() && this.width > 0 ? blockFor(this) : 1;
    if (b >= 2) {
      this.dpr = this.nativeRenderRatio / b;
      this.canvas.width = Math.max(1, Math.round(this.width * this.dpr));
      this.canvas.height = Math.max(1, Math.round(this.height * this.dpr));
      this.lowRes = b; this.pixelBlock = b;
      this.canvas.style.imageRendering = "pixelated";
    } else {
      // saiu do modo em blocos (grade desligada): uma nova calibração curta da resolução (item 2)
      if (this.lowRes) this.frameBudget = null;
      this.lowRes = 0; this.canvas.style.imageRendering = "";
    }
    this.backgroundGradient = null; this.shadeGradient = null;
    // V100 (item 3): blocos do terreno em meia resolução no modo em blocos (o mapa inteiro cabe);
    // trocou de modo: os blocos são refeitos na resolução certa
    const res = this.lowRes ? .5 : 1;
    if (typeof CHUNK_RES !== "undefined" && CHUNK_RES !== res) {
      CHUNK_RES = res; CHUNK_KEEP = res < 1 ? 64 : 28;
      if (this.chunks) { for (const c of this.chunks.values()) if (c.canvas) { c.canvas.width = 0; c.canvas.height = 0; } this.chunks.clear(); }
      this.terrainFrameKey = null; if (this.groundLayer) this.groundLayer.key = null; this.waterGroundKey = "";
      if (this.chaoCamadas) this.chaoCamadas.reset = true;
    }
    return r;
  };
  // o minimapa tem canvas próprio, em resolução cheia
  P.drawMinimap = function () {
    if (!this.lowRes) return baseMini.apply(this, arguments);
    const d = this.dpr; this.dpr = this.nativeDpr || d;
    try { return baseMini.apply(this, arguments); } finally { this.dpr = d; }
  };

  // ---------- camada nítida (interface por cima do mundo) ----------
  function crisp(view) {
    let C = view.crisp;
    if (!C) {
      const c = document.createElement("canvas");
      c.className = "map-crisp"; c.setAttribute("aria-hidden", "true");
      c.style.cssText = "position:absolute;left:0;top:0;pointer-events:none";
      view.canvas.parentNode.insertBefore(c, view.canvas.nextSibling);
      C = view.crisp = { canvas: c, ctx: c.getContext("2d") };
    }
    const d = view.nativeDpr || 1, w = Math.max(1, Math.round(view.width * d)), h = Math.max(1, Math.round(view.height * d));
    if (C.canvas.width !== w || C.canvas.height !== h) { C.canvas.width = w; C.canvas.height = h; }
    const st = C.canvas.style, l = view.canvas.offsetLeft + "px", t = view.canvas.offsetTop + "px", cw = view.width + "px", ch = view.height + "px";
    if (st.left !== l || st.top !== t || st.width !== cw || st.height !== ch) Object.assign(st, { left: l, top: t, width: cw, height: ch });
    if (C.canvas.style.display === "none") C.canvas.style.display = "";
    C.ctx.setTransform(1, 0, 0, 1, 0, 0); C.ctx.clearRect(0, 0, w, h);
    return C;
  }

  // ---------- quadro ----------
  Ganchos.camada(VillageMap.prototype, "draw", "resolucao-blocos:quadro", baseDraw => function (selection) {
    // liga/desliga e troca de bloco (zoom): refaz o tamanho do canvas uma vez
    const want = wanted() ? blockFor(this) : 1, cur = this.lowRes || 1;
    if (this.width > 0 && (want >= 2 ? want : 1) !== cur) { this.width = -1; this.resize(); }
    if (!this.lowRes) { if (this.crisp) this.crisp.canvas.style.display = "none"; return baseDraw.call(this, selection); }
    let C;
    try { C = crisp(this); } catch (e) { RES_BLOCOS.ok = false; RES_BLOCOS.error = String(e?.message || e); this.width = -1; this.resize(); return baseDraw.call(this, selection); }
    this.crispCtx = C.ctx; this.lowDpr = this.dpr;
    // câmera em pixels inteiros do canvas durante o desenho (sem tremido ao andar)
    const cam = this.camera, cx = cam.x, cy = cam.y, s = this.scale, d = this.dpr;
    if (this.rect && s > 0 && d > 0) {
      cam.x = (this.rect.x - Math.round((this.rect.x - cx * s) * d) / d) / s;
      cam.y = (this.rect.y - Math.round((this.rect.y - cy * s) * d) / d) / s;
    }
    const ctx = this.ctx;
    try { return baseDraw.call(this, selection); }
    finally { cam.x = cx; cam.y = cy; this.ctx = ctx; this.dpr = d; this.crispOn = false; }
  });

  // no ponto da grade de pixels: o mundo já está em blocos; daqui em diante, camada nítida
  if (typeof pxFramePixelate === "function") {
    const basePixelate = pxFramePixelate;
    pxFramePixelate = function (view) {
      if (!view?.lowRes || !view.crispCtx) return basePixelate(view);
      view.pixelBlock = view.lowRes;
      view.ctx = view.crispCtx; view.dpr = view.nativeDpr || view.dpr; view.crispOn = true;
    };
  }
  // textos guardados durante o quadro: redesenhados nítidos na camada de cima
  if (typeof pxTextEnd === "function") {
    const baseTextEnd = pxTextEnd;
    pxTextEnd = function (view) {
      if (!view?.lowRes || !view.crispCtx || !pixelText.queue) return baseTextEnd(view);
      const src = pixelText.ctx, queue = pixelText.queue;
      pixelText.queue = null; pixelText.ctx = null;
      if (src) { delete src.fillText; delete src.strokeText; }
      if (!queue.length) return;
      const ctx = view.crispCtx, low = view.lowDpr || 1, hi = view.nativeDpr || 1, k = hi / low;
      ctx.save();
      for (const e of queue) {
        const floater = /800/.test(e.font) && /15px/.test(e.font) && /system-ui/.test(e.font);
        if (floater) {
          if (e.op !== "fill" || !e.m) continue;
          const sx = (e.m.a * e.x + e.m.c * e.y + e.m.e) / low, sy = (e.m.b * e.x + e.m.d * e.y + e.m.f) / low;
          ctx.setTransform(hi, 0, 0, hi, 0, 0); ctx.globalAlpha = e.alpha;
          ctx.font = "700 12px 'Alegreya Sans', system-ui"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
          const w = ctx.measureText(String(e.text)).width + 14;
          ctx.fillStyle = "#1d1410e0"; ctx.fillRect(Math.round(sx - w / 2), Math.round(sy - 15), Math.round(w), 20);
          ctx.strokeStyle = e.fill; ctx.lineWidth = 1; ctx.strokeRect(Math.round(sx - w / 2) + .5, Math.round(sy - 15) + .5, Math.round(w) - 1, 19);
          ctx.fillStyle = e.fill; ctx.fillText(e.text, sx, sy - 5);
          continue;
        }
        if (e.m) ctx.setTransform(e.m.a * k, e.m.b * k, e.m.c * k, e.m.d * k, e.m.e * k, e.m.f * k);
        ctx.font = e.font; ctx.textAlign = e.align; ctx.textBaseline = e.base; ctx.globalAlpha = e.alpha; ctx.lineWidth = e.lw;
        if (e.op === "fill") { ctx.fillStyle = e.fill; e.maxWidth === undefined ? ctx.fillText(e.text, e.x, e.y) : ctx.fillText(e.text, e.x, e.y, e.maxWidth); }
        else { ctx.strokeStyle = e.stroke; e.maxWidth === undefined ? ctx.strokeText(e.text, e.x, e.y) : ctx.strokeText(e.text, e.x, e.y, e.maxWidth); }
      }
      ctx.restore();
    };
  }
  RES_BLOCOS.ok = true;
})();

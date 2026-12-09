"use strict";
// =========================================================
// Aldeia CC — V81: AUDITORIA COM FASES DO DESENHO
// As duas auditorias do celular mostraram quedas "de renderização" sem dizer qual
// parte do desenho pesava. Agora, só enquanto a auditoria está ativa, o tempo do
// desenho é dividido em:
//   chão      — chão, água e costa (inclui os redesenhos da imagem do chão)
//   pixel     — pixelização do quadro inteiro
//   efeitos   — partículas, lascas e manchas de sangue
//   resto     — tropas, aldeões, prédios, árvores, interface do mapa
// e cada amostra de 5 s registra quantas vezes a câmera andou ou deu zoom (o que
// força redesenhar o chão), as poses de soldado refeitas, os redesenhos do chão,
// o ritmo da água e a quantidade de manchas e efeitos na tela.
// Sem auditoria ativa, nada disso é medido (custo zero).
// =========================================================
const AuditFases = (() => {
  const on = () => typeof AuditBot !== "undefined" && AuditBot.active;
  const cam = { moves: 0, zooms: 0, x: null, y: null, s: null };
  function timed(kind, fn) {
    return function (...args) {
      if (!on()) return fn.apply(this, args);
      const t = performance.now();
      try { return fn.apply(this, args); } finally { AuditBot.measure(kind, performance.now() - t); }
    };
  }
  function install() {
    const P = VillageMap.prototype;
    Ganchos.camada(P, "drawGround", "audit-fases:tempo-chao", base => timed("ground", base));
    if (typeof pxFramePixelate === "function") pxFramePixelate = timed("pixelate", pxFramePixelate);
    if (typeof drawParticles === "function") Ganchos.camada(globalThis, "drawParticles", "audit-fases:tempo-efeitos", base => timed("effects", base));
    if (typeof drawSplats === "function") drawSplats = timed("effects", drawSplats);
    Ganchos.camada(P, "draw", "audit-fases:camera", draw => function (...args) {
      if (on()) {
        if (cam.x !== null && (cam.x !== this.camera.x || cam.y !== this.camera.y)) cam.moves++;
        if (cam.s !== null && cam.s !== this.scale) cam.zooms++;
        cam.x = this.camera.x; cam.y = this.camera.y; cam.s = this.scale;
      }
      return draw.apply(this, args);
    });
  }
  // estado extra de cada amostra (contadores acumulados desde o início)
  function state() {
    const v = typeof view !== "undefined" ? view : null;
    return {
      cameraMoves: cam.moves, cameraZooms: cam.zooms,
      poseBuilds: typeof pixelBodyStats !== "undefined" ? pixelBodyStats.builds : null,
      poseCache: typeof pixelBodyCache !== "undefined" ? pixelBodyCache.size : null,
      groundLayerBuilds: v?.groundLayer?.stats.builds ?? null,
      waterHz: typeof PERF !== "undefined" ? PERF.waterHz : null,
      splats: v?.splats?.length ?? null,
      effects: (v?.pixelFx?.list.length || 0) + (v?.particles?.length || 0) + (v?.smoke?.length || 0) + (v?.jzChips?.length || 0),
      scale: v?.scale ?? null, dpr: v?.dpr ?? null
    };
  }
  install();
  return { state };
})();

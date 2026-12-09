"use strict";
// =========================================================
// Aldeia CC — DESEMPENHO V46
// 1. Câmera desliza sobre o chão pronto: o chão + água é desenhado numa
//    imagem maior que a tela. Arrastar só desloca essa imagem; ela é
//    refeita quando a câmera sai da margem, no zoom, quando o mapa muda
//    ou (parado) no ritmo da animação da água.
// 2. Medidor na tela: FPS, tempo de lógica e de desenho, unidades.
// 3. Opção de 30 FPS estáveis (esquenta menos o celular).
// 4. Listas que cresciam sem limite passam a ser podadas.
// Nada aqui muda regras, decisões da IA ou resultados da simulação.
// =========================================================

const PERF = {
  groundLayer: true,
  marginX: .32, marginY: .32, maxMargin: 300, // margem da imagem do chão (fração da tela, em px CSS)
  panHold: 220,          // ms após o último movimento em que a água não força redesenho
  cap30: false,
  meter: false,
  maxSplats: 240,
  maxFloaters: 40,
  // V80: ritmo da água (redesenhos do chão por segundo). Em aparelho lento cai para 4,
  // metade dos redesenhos de tela cheia; volta a 8 quando sobra folga.
  waterHz: 8, waterHzLow: 4, waterHzHigh: 8, waterLowFps: 34, waterHighFps: 46
};
const perfStats = { frames: 0, fps: 0, js: 0, sim: 0, draw: 0, lastReport: 0, acc: { js: 0, sim: 0, draw: 0, n: 0 } };

(() => {
  try {
    const saved = JSON.parse(localStorage.getItem("aldeia-desempenho") || "{}");
    for (const k of ["cap30", "meter", "grid"]) if (k in saved) {
      if (k === "grid") { if (typeof PIXEL_ART !== "undefined") PIXEL_ART.frame = Boolean(saved.grid); }
      else PERF[k] = Boolean(saved[k]);
    }
  } catch (e) { /* armazenamento indisponível */ }
})();
function perfSave() {
  try { localStorage.setItem("aldeia-desempenho", JSON.stringify({ cap30: PERF.cap30, meter: PERF.meter, grid: typeof PIXEL_ART !== "undefined" ? PIXEL_ART.frame : true })); } catch (e) { /* ok */ }
}

// ---------- 1. Chão em camada com margem ----------
(() => {
  Ganchos.camada(VillageMap.prototype, "drawGround", "desempenho-v46:camada-chao", baseGround => function (ctx, far) {
    if (!PERF.groundLayer || typeof document === "undefined" || !this.rect) return baseGround.call(this, ctx, far);
    const L = this.groundLayer || (this.groundLayer = { canvas: document.createElement("canvas"), stats: { builds: 0, hits: 0, pans: 0 } });
    const s = this.scale, d = this.dpr, W = this.width, H = this.height;
    const mx = Math.ceil(Math.min(PERF.maxMargin, W * PERF.marginX)), my = Math.ceil(Math.min(PERF.maxMargin, H * PERF.marginY));
    const water = this.village.water;
    const key = [W, H, d, s, far, this.village.nodes.revision, water?.seed, [...(this.coastLayers || [])].join(","), this.waterRenderer?.shoreGeometryRevision || 0].join(":");
    const now = typeof performance !== "undefined" ? performance.now() : 0;
    // V72: ritmo da água em tempo real (8/s). Com village.time, 8x refazia o chão
    // em todo quadro (43 -> 15 FPS medidos). Pausado, a imagem seria idêntica.
    const tick = Math.floor(now / (1000 / PERF.waterHz));
    if (L.lastCamX !== undefined && (L.lastCamX !== this.camera.x || L.lastCamY !== this.camera.y)) { L.panUntil = now + PERF.panHold; L.stats.pans++; }
    L.lastCamX = this.camera.x; L.lastCamY = this.camera.y;
    const panning = now < (L.panUntil || 0);
    const dx = (this.camera.x - L.camX) * s, dy = (this.camera.y - L.camY) * s;
    const outside = !(Math.abs(dx) <= mx - 2 && Math.abs(dy) <= my - 2);
    const animate = Boolean(water) && L.tick !== tick && !panning && L.simTime !== this.village.time;
    if (L.key !== key || outside || L.warming || this.village.removed.length || animate) {
      const canvas = L.canvas, cw = Math.ceil((W + 2 * mx) * d), ch = Math.ceil((H + 2 * my) * d);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      const paint = canvas.getContext("2d");
      paint.setTransform(1, 0, 0, 1, 0, 0); paint.clearRect(0, 0, cw, ch);
      const rect = this.rect;
      this.width = W + 2 * mx; this.height = H + 2 * my; this.rect = { x: rect.x + mx, y: rect.y + my };
      try { baseGround.call(this, paint, far); }
      finally { this.width = W; this.height = H; this.rect = rect; }
      L.key = key; L.tick = tick; L.simTime = this.village.time; L.camX = this.camera.x; L.camY = this.camera.y; L.mx = mx; L.my = my;
      // V98: sem 'atlas da espuma incompleto' aqui — isso refazia o chão inteiro em todo quadro
      // perto da costa até os 32 quadros da espuma ficarem prontos (podia durar a partida toda).
      L.warming = Boolean(this.terrainPending || this.waterRenderer?.shoreFramePending);
      L.stats.builds++;
      if(typeof MediaMonitor!=="undefined"&&MediaMonitor.enabled)MediaMonitor.add("groundBuilds");
    } else L.stats.hits++;
    const ox = Math.round((L.mx + (this.camera.x - L.camX) * s) * d), oy = Math.round((L.my + (this.camera.y - L.camY) * s) * d);
    const vw = Math.round(W * d), vh = Math.round(H * d);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(L.canvas, ox, oy, vw, vh, 0, 0, vw, vh);
    ctx.restore();
  });
})();

// ---------- 3. Limite de 30 FPS + medição do quadro ----------
(() => {
  if (typeof requestAnimationFrame !== "function") return;
  const native = requestAnimationFrame.bind(window);
  const lastOf = new WeakMap(); // cada laço tem o seu próprio ritmo
  const run = (cb, t) => {
    const a = performance.now();
    try { cb(t); } finally {
      const js = performance.now() - a;
      if(typeof MediaMonitor!=="undefined"&&MediaMonitor.enabled){MediaMonitor.add("callbacks");if(js>33)MediaMonitor.add("callbacksOver33ms");}
      perfStats.acc.js += js; perfStats.acc.n++; perfStats.frames++;
      if (t - perfStats.lastReport >= 500) perfReport(t);
    }
  };
  window.requestAnimationFrame = function (cb) {
    return native(function tickFrame(t) {
      if (PERF.cap30 && t - (lastOf.get(cb) || 0) < 1000 / 30 - 4) return native(tickFrame);
      lastOf.set(cb, t); run(cb, t);
    });
  };
  // Com 30 FPS o intervalo entre quadros dobra: não é lentidão, não reduz a resolução.
  // V72: desconta só o intervalo extra de um quadro de 60 Hz. Dividir por 2
  // escondia lentidão real de até ~56 ms por quadro.
  const observe = VillageMap.prototype.observeRenderFrame;
  VillageMap.prototype.observeRenderFrame = function (seconds) {
    return observe.call(this, PERF.cap30 ? Math.max(1 / 240, seconds - (1000 / 30 - 1000 / 60) / 1000) : seconds);
  };
})();

// ---------- tempo da simulação e do desenho; poda de listas ----------
(() => {
  Ganchos.camada(Village.prototype, "update", "desempenho-v46:tempo-sim", baseUpdate => function (dt) {
    const a = typeof performance !== "undefined" ? performance.now() : 0;
    const r = baseUpdate.call(this, dt);
    // entregas de 60 s atrás não contam para a renda: podadas sempre (antes só ao consultar)
    const list = this.deliveries;
    if (list && list.length > 64) { let i = 0; while (i < list.length && list[i].time < this.time - 60) i++; if (i) list.splice(0, i); }
    if (!this.world) perfStats.acc.sim += (typeof performance !== "undefined" ? performance.now() : 0) - a;
    return r;
  });
  Ganchos.camada(VillageMap.prototype, "draw", "desempenho-v46:tempo-e-poda", baseDraw => function (selection) {
    const a = typeof performance !== "undefined" ? performance.now() : 0;
    if (this.splats && this.splats.length > PERF.maxSplats) this.splats.splice(0, this.splats.length - PERF.maxSplats);
    if (this.floaters && this.floaters.length > PERF.maxFloaters) this.floaters.splice(0, this.floaters.length - PERF.maxFloaters);
    const r = baseDraw.call(this, selection);
    perfStats.acc.draw += (typeof performance !== "undefined" ? performance.now() : 0) - a;
    return r;
  });
})();

// ---------- 2. Medidor ----------
function perfReport(t) {
  const span = (t - perfStats.lastReport) / 1000, n = Math.max(1, perfStats.acc.n);
  perfStats.fps = span > 0 && perfStats.lastReport ? perfStats.frames / span : 0;
  perfStats.js = perfStats.acc.js / n; perfStats.sim = perfStats.acc.sim / n; perfStats.draw = perfStats.acc.draw / n;
  perfStats.frames = 0; perfStats.acc = { js: 0, sim: 0, draw: 0, n: 0 }; perfStats.lastReport = t;
  // água adaptativa: 3 relatórios seguidos (1,5 s) abaixo/acima do limite para trocar
  if (span > 0 && span < 2 && typeof document !== "undefined" && !document.hidden) {
    const f = perfStats.fps;
    perfStats.waterLow = f < PERF.waterLowFps ? (perfStats.waterLow || 0) + 1 : 0;
    perfStats.waterHigh = f > PERF.waterHighFps ? (perfStats.waterHigh || 0) + 1 : 0;
    if (perfStats.waterLow >= 3) PERF.waterHz = PERF.waterHzLow;
    if (perfStats.waterHigh >= 3) PERF.waterHz = PERF.waterHzHigh;
  }
  if (!PERF.meter) { if (perfMeterEl) perfMeterEl.hidden = true; return; }
  const el = perfMeter(); if (!el) return;
  el.hidden = false;
  const w = typeof village !== "undefined" ? village : null, v = typeof view !== "undefined" ? view : null;
  const units = w ? w.units.length : 0, workers = w ? w.workers.length + (w.rival?.workers?.length || 0) : 0;
  const heap = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) + " MB" : "—";
  const layer = v?.groundLayer?.stats;
  const fpsClass = perfStats.fps >= 50 ? "ok" : perfStats.fps >= 28 ? "mid" : "bad";
  el.innerHTML =
    '<b class="' + fpsClass + '">' + Math.round(perfStats.fps) + " FPS</b>" +
    "<span>Quadro (JS) " + perfStats.js.toFixed(1) + " ms</span>" +
    "<span>Lógica " + perfStats.sim.toFixed(1) + " ms · Desenho " + perfStats.draw.toFixed(1) + " ms</span>" +
    "<span>Tropas " + units + " · Aldeões " + workers + "</span>" +
    "<span>Efeitos " + ((v?.pixelFx?.list.length || 0) + (v?.particles?.length || 0) + (v?.smoke?.length || 0)) + " · Manchas " + (v?.splats?.length || 0) + "</span>" +
    "<span>Chão: " + (layer ? layer.hits + " reusos / " + layer.builds + " redesenhos" : "—") + " · Água " + PERF.waterHz + "/s</span>" +
    "<span>Resolução ×" + (v ? v.dpr.toFixed(2) : "—") + " · Pixel " + (v?.pixelBlock || "—") + " · Memória " + heap + "</span>" +
    (PERF.cap30 ? "<span>Limite: 30 FPS</span>" : "");
}
let perfMeterEl = null;
function perfMeter() {
  if (perfMeterEl) return perfMeterEl;
  const field = typeof document !== "undefined" && document.getElementById("field");
  if (!field || typeof document.createElement !== "function") return null;
  perfMeterEl = document.createElement("div");
  perfMeterEl.id = "perf-meter"; perfMeterEl.className = "perf-meter"; perfMeterEl.setAttribute("aria-live", "off");
  field.append(perfMeterEl);
  return perfMeterEl;
}

// ---------- opções no painel ----------
(() => {
  if (typeof document === "undefined" || typeof document.getElementById !== "function") return;
  const bind = (id, get, set) => {
    const input = document.getElementById(id); if (!input) return;
    input.checked = get();
    input.addEventListener("change", () => { set(input.checked); perfSave(); });
  };
  bind("perf-30", () => PERF.cap30, v => { PERF.cap30 = v; });
  bind("perf-meter-on", () => PERF.meter, v => { PERF.meter = v; if (!v && perfMeterEl) perfMeterEl.hidden = true; });
  bind("perf-grid", () => typeof PIXEL_ART === "undefined" || PIXEL_ART.frame, v => { if (typeof PIXEL_ART !== "undefined") PIXEL_ART.frame = v; });
})();

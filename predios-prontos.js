"use strict";
// =========================================================
// Aldeia CC — V102 (item 6, fase 2): PRÉDIOS COMO IMAGENS PRONTAS
// Medido numa aldeia desenvolvida (20 prédios + 67 trechos de muralha): o desenho dos
// prédios, forma por forma a cada quadro, custava 11 ms e ~1,6 MB de lixo de memória por
// quadro (CPU 4x mais lenta) — mais que todo o resto do jogo.
// Agora cada prédio é desenhado uma vez numa imagem própria (alinhada ao pixel da tela,
// no modo em blocos) e depois só é colado. Cache VERIFICADO:
// - mudanças conhecidas refazem na hora: obra, vida, nível, estágio, estoque, fila,
//   crescimento, seleção, noite/dia, zoom, prédio novo/derrubado (vizinhos da muralha);
// - mudanças desconhecidas: ~1×/s cada prédio é "ensaiado" num contexto que só anota os
//   comandos de desenho (sem pintar) e, se a anotação mudou, a imagem é refeita;
// - prédio cuja anotação muda sozinha (moinho girando, caldeirões...) é tratado como
//   animado e refeito 8×/s (antes: todo quadro);
// - desenho que passa da borda da imagem: aquele tipo volta a ser desenhado direto.
// Fora do modo em blocos (grade de pixels desligada), tudo como antes.
// =========================================================
const PREDIOS_PRONTOS = { on: true, stats: { coladas: 0, feitas: 0, ensaios: 0, animados: 0, diretos: 0 }, grandes: new Set() };
(() => {
  if (typeof document === "undefined" || typeof drawStructure !== "function" || typeof navigator === "undefined" || !navigator.userAgent) return;
  let base = null; const cache = new WeakMap(); // base: a camada de baixo do gancho
  const PADX = 90, PADTOP = 320, PADBOT = 60, CHECK_MS = 1000;

  // ---------- "ensaio": contexto que só anota (hash) os comandos de desenho ----------
  const ids = new WeakMap(); let nextId = 1, h = 0;
  const mix = v => {
    const t = typeof v;
    if (t === "number") h = Math.imul(h ^ (Math.round(v * 64) | 0), 16777619);
    else if (t === "string") { for (let i = 0; i < v.length; i++) h = Math.imul(h ^ v.charCodeAt(i), 16777619); }
    else if (t === "boolean") h = Math.imul(h ^ (v ? 7 : 3), 16777619);
    else if (v && (t === "object" || t === "function")) { let id = ids.get(v); if (!id) { id = nextId++; ids.set(v, id); } h = Math.imul(h ^ id, 16777619); }
    else h = Math.imul(h ^ 1, 16777619);
  };
  const DEFAULTS = { globalAlpha: 1, lineWidth: 1, fillStyle: "#000000", strokeStyle: "#000000", font: "10px sans-serif", textAlign: "start", textBaseline: "alphabetic",
    globalCompositeOperation: "source-over", imageSmoothingEnabled: true, lineCap: "butt", lineJoin: "miter", filter: "none", shadowBlur: 0, shadowColor: "rgba(0,0,0,0)", lineDashOffset: 0, miterLimit: 10 };
  const grad = { addColorStop(o, c) { mix("stop"); mix(o); mix(c); } };
  let props = Object.assign({}, DEFAULTS); const stack = [];
  const methods = {};
  const recorder = new Proxy({}, {
    get(_, name) {
      if (name === "canvas") return { width: 1, height: 1 };
      if (name in props) return props[name];
      if (typeof name !== "string") return undefined;
      return methods[name] || (methods[name] = function (...a) {
        mix(name); for (let i = 0; i < a.length; i++) mix(a[i]);
        if (name === "save") stack.push(Object.assign({}, props));
        else if (name === "restore") { if (stack.length) props = stack.pop(); }
        else if (name === "createLinearGradient" || name === "createRadialGradient" || name === "createConicGradient" || name === "createPattern") return grad;
        else if (name === "measureText") return { width: String(a[0]).length * 6 };
        else if (name === "getTransform") return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
        else if (name === "getImageData") return { data: new Uint8ClampedArray(4) };
        else if (name === "isPointInPath" || name === "isPointInStroke") return false;
        else if (name === "getLineDash") return [];
      });
    },
    set(_, name, value) { mix(name); mix(value); props[name] = value; return true; }
  });
  function fingerprint(b) {
    h = 2166136261 | 0; props = Object.assign({}, DEFAULTS); stack.length = 0;
    const out = base(recorder, b, null); mix(out ? out.length : 0);
    PREDIOS_PRONTOS.stats.ensaios++;
    return h;
  }

  // ---------- chave das mudanças conhecidas (comparada campo a campo, sem montar texto) ----------
  function fill(K, view, b, k) {
    const sel = view.currentSelection, w = view.village;
    if (fill.t !== w.time) { fill.t = w.time; fill.dark = typeof daylightState === "function" ? Math.round(daylightState(w.time).darkness * 8) : 0; } // 1x por quadro
    const dark = fill.dark;
    K[0] = b.kind; K[1] = b.team; K[2] = b.done ? 1 : 0; K[3] = b.done ? 0 : Math.round((b.progress || 0) * 50);
    K[4] = b.maxHp ? Math.round(b.hp / b.maxHp * 20) : 0; K[5] = b.level || 0; K[6] = b.stage || 0; K[7] = b.exhausted ? 1 : 0;
    K[8] = Math.floor((b.stored || 0) / 10); K[9] = b.queue ? b.queue.length : 0; K[10] = Math.round((b.growth || 0) * 20);
    K[11] = b.animals ? b.animals.length || b.animals : 0; K[12] = sel && sel.building === b ? 1 : 0; K[13] = dark; K[14] = k;
    K[15] = w.buildings.length + (w.rival ? w.rival.buildings.length * 1000 : 0); K[16] = b.size || 0; K[17] = view.lowRes || 0;
    K[18] = b.training ? 1 : 0; K[19] = b.open ? 1 : 0;
  }
  const same = (A, B) => { for (let i = 0; i < 20; i++) if (A[i] !== B[i]) return false; return true; };

  function bake(e, view, b, k) {
    const s = b.size || 2, x = b.x, y = b.y;
    const left = (x - (y + s)) * TILE_X - PADX, right = ((x + s) - y) * TILE_X + PADX;
    const top = (x + y) * TILE_Y - PADTOP, bottom = (x + y + 2 * s) * TILE_Y + PADBOT;
    const Bx = Math.floor(left * k) - 1, By = Math.floor(top * k) - 1;
    const W = Math.max(1, Math.ceil(right * k) - Bx + 2), H = Math.max(1, Math.ceil(bottom * k) - By + 2);
    if (!e.canvas) { e.canvas = document.createElement("canvas"); e.ctx = e.canvas.getContext("2d"); }
    if (e.canvas.width !== W || e.canvas.height !== H) { e.canvas.width = W; e.canvas.height = H; }
    const c = e.ctx; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    c.setTransform(k, 0, 0, k, -Bx, -By);
    e.shape = base(c, b, null); e.Bx = Bx; e.By = By;
    // passou da borda? esse tipo de prédio é grande demais para a caixa: desenho direto
    if (!e.checkedBorder) {
      e.checkedBorder = true;
      try {
        const edge = (sx, sy, sw, sh) => { const d = c.getImageData(sx, sy, sw, sh).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 8) return true; return false; };
        c.setTransform(1, 0, 0, 1, 0, 0);
        if (edge(0, 0, W, 1) || edge(0, H - 1, W, 1) || edge(0, 0, 1, H) || edge(W - 1, 0, 1, H)) PREDIOS_PRONTOS.grandes.add(b.kind);
      } catch (err) { /* sem leitura de pixels: segue */ }
    }
    PREDIOS_PRONTOS.stats.feitas++;
  }

  Ganchos.camada(globalThis, "drawStructure", "predios-prontos:imagens", camadaDeBaixo => { base = camadaDeBaixo; return function (ctx, b, ghost = null) {
    const view = typeof activeVisualView !== "undefined" ? activeVisualView : null;
    if (ghost || !PREDIOS_PRONTOS.on || !view || !view.lowRes || ctx !== view.ctx || !b || b.dead || PREDIOS_PRONTOS.grandes.has(b.kind)) { PREDIOS_PRONTOS.stats.diretos++; return base(ctx, b, ghost); }
    const k = view.scale * view.dpr, Tx = (view.rect.x - view.camera.x * view.scale) * view.dpr, Ty = (view.rect.y - view.camera.y * view.scale) * view.dpr;
    if (Math.abs(Tx - Math.round(Tx)) > 1e-3 || Math.abs(Ty - Math.round(Ty)) > 1e-3) { PREDIOS_PRONTOS.stats.diretos++; return base(ctx, b, ghost); }
    let e = cache.get(b);
    if (!e) { e = { K: new Array(20), T: new Array(20), checkAt: 0, fp: null, anim: false, changes: 0, stable: 0, frame: -1 }; cache.set(b, e); }
    fill(e.T, view, b, k);
    const now = performance.now(), frame = Math.floor(view.village.time * 8);
    let redo = !e.canvas || !same(e.T, e.K);
    if (redo) { for (let i = 0; i < 20; i++) e.K[i] = e.T[i]; e.fp = null; e.anim = false; e.changes = 0; e.stable = 0; }
    else if (e.anim) { if (frame !== e.frame) redo = true; }
    else if (now >= e.checkAt) {
      // ensaio: o desenho mudou sem nenhuma mudança conhecida?
      const fp = fingerprint(b);
      if (e.fp !== null && fp !== e.fp) { redo = true; if (++e.changes >= 2) { e.anim = true; PREDIOS_PRONTOS.stats.animados++; } }
      else if (e.fp !== null) e.changes = 0;
      e.fp = fp; e.checkAt = now + CHECK_MS * (.8 + ((b.id || b.x * 7 + b.y) % 10) * .04);
    }
    if (e.anim && !redo && now >= e.checkAt) {
      // animado: de vez em quando confere se parou de animar
      const fp = fingerprint(b); e.checkAt = now + CHECK_MS * 3;
      if (fp === e.fp) { if (++e.stable >= 2) { e.anim = false; e.changes = 0; } } else e.stable = 0;
      e.fp = fp;
    }
    if (redo) { bake(e, view, b, k); e.frame = frame; if (PREDIOS_PRONTOS.grandes.has(b.kind)) return base(ctx, b, ghost); }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(e.canvas, e.Bx + Math.round(Tx), e.By + Math.round(Ty));
    ctx.restore();
    PREDIOS_PRONTOS.stats.coladas++;
    return e.shape;
  }; });
})();

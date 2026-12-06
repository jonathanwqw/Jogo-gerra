"use strict";
// =========================================================
// Aldeia CC — V98: PINCEL GPU (fase 1 do item 6) — o CHÃO desenhado pela placa de vídeo
// Antes: o chão passava por 3 caches de tela inteira (terreno, composto da água,
// camada com margem) refeitos por câmera, por recurso que acabava e 8×/s pela água;
// cada reconstrução custava ~0,9 s num celular fraco (medido).
// Agora (com WebGL): um canvas de GPU por baixo do mapa desenha o fundo, o mar
// animado (no shader), a "visão de longe" e os blocos do terreno como TEXTURAS
// enviadas uma vez só. Mover a câmera é só mudar números na GPU. O canvas de
// sempre fica transparente embaixo e desenha por cima: costa/espuma, cardumes,
// gaivotas, objetos, luz e textos — nada disso mudou.
// A grade de pixels continua igual: o canvas da GPU já nasce no tamanho do bloco
// e o navegador amplia com bordas duras (também na GPU).
// Sem WebGL, contexto perdido ou qualquer erro: volta sozinho para o caminho antigo.
// =========================================================
const GPU_CHAO = { on: true, ok: null, stats: { frames: 0, uploads: 0, chunks: 0, fallbacks: 0 } };
// opção no painel de Desempenho: liga/desliga e recarrega (a transparência do canvas do mapa
// é decidida quando ele é criado). Desligada por padrão.
(() => {
  if (typeof document === "undefined" || typeof document.getElementById !== "function") return;
  const bind = () => {
    const input = document.getElementById("perf-gpu"); if (!input) return;
    let on = false; try { on = localStorage.getItem("aldeia-gpu") === "1"; } catch (e) { /* sem armazenamento */ }
    input.checked = on;
    let gl = null; try { gl = document.createElement("canvas").getContext("webgl"); gl?.getExtension("WEBGL_lose_context")?.loseContext(); } catch (e) { gl = null; }
    if (!gl) { input.disabled = true; input.parentNode.querySelector("span").textContent = "Chão pela placa de vídeo (este aparelho não tem WebGL)"; return; }
    input.addEventListener("change", () => {
      try { localStorage.setItem("aldeia-gpu", input.checked ? "1" : "0"); } catch (e) { /* ok */ }
      if (typeof showToast === "function") showToast("Recarregando com o chão " + (input.checked ? "pela placa de vídeo" : "no modo normal") + "…");
      setTimeout(() => location.reload(), 400);
    });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind); else bind();
})();
(() => {
  if (typeof document === "undefined" || typeof VillageMap === "undefined") return;
  const NOOP = new Proxy({}, { get: () => () => {} });

  const VS = `attribute vec2 a_pos;attribute vec2 a_uv;uniform vec2 u_s;uniform vec2 u_o;uniform vec2 u_size;varying vec2 v_uv;varying vec2 v_world;
void main(){vec2 p=a_pos*u_s+u_o;v_uv=a_uv;v_world=a_pos;gl_Position=vec4(p.x/u_size.x*2.0-1.0,1.0-p.y/u_size.y*2.0,0.0,1.0);}`;
  const FS_TEX = `precision mediump float;uniform sampler2D u_tex;varying vec2 v_uv;void main(){gl_FragColor=texture2D(u_tex,v_uv);}`;
  const FS_SEA = `precision mediump float;uniform sampler2D u_tex;uniform vec2 u_off;uniform vec2 u_tsize;uniform vec3 u_base;varying vec2 v_world;
void main(){vec4 t=texture2D(u_tex,(v_world-u_off)/u_tsize);gl_FragColor=vec4(u_base*(1.0-t.a*0.6)+t.rgb*0.6,1.0);}`;

  function compile(gl, vs, fs) {
    const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const p = gl.createProgram(); gl.attachShader(p, make(gl.VERTEX_SHADER, vs)); gl.attachShader(p, make(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, "a_pos"); gl.bindAttribLocation(p, 1, "a_uv"); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (const n of ["u_s", "u_o", "u_size", "u_tex", "u_off", "u_tsize", "u_base"]) u[n] = gl.getUniformLocation(p, n);
    return { p, u };
  }

  function setup(view) {
    const canvas = document.createElement("canvas");
    canvas.className = "map-gpu"; canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText = "position:absolute;left:0;top:0;pointer-events:none;image-rendering:pixelated;z-index:-1";
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: "high-performance" });
    if (!gl || typeof WebGLRenderingContext === "undefined" || !(gl instanceof WebGLRenderingContext)) return null;
    const G = { canvas, gl, tex: compile(gl, VS, FS_TEX), sea: compile(gl, VS, FS_SEA), buf: gl.createBuffer(), chunkTex: new Map(), lost: false,
      ovTex: null, ovCanvas: null, ovDirty: true, seaTex: null, seaImage: null, verts: new Float32Array(24) };
    canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); G.lost = true; }, false);
    view.canvas.parentNode.insertBefore(canvas, view.canvas);
    // mesma gradação de cor do mapa (#map { filter: ... } no CSS) e o mapa fica onde sempre esteve:
    // a GPU vai para o fundo (z-index -1, dentro do .field isolado), a moldura .field::after cobre os dois.
    canvas.style.filter = getComputedStyle(view.canvas).filter;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindBuffer(gl.ARRAY_BUFFER, G.buf); gl.bufferData(gl.ARRAY_BUFFER, G.verts.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
    return G;
  }
  function texture(gl, source, repeat = false) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    GPU_CHAO.stats.uploads++; return t;
  }
  // um retângulo do mundo (x, y, w, h) com coordenadas de textura (u0, v0)-(u1, v1)
  function quad(G, x, y, w, h, u0 = 0, v0 = 0, u1 = 1, v1 = 1) {
    const v = G.verts, gl = G.gl;
    v.set([x, y, u0, v0, x + w, y, u1, v0, x, y + h, u0, v1, x + w, y + h, u1, v1]);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, v.subarray(0, 16)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function uniforms(G, prog, S, O, W, H) { const gl = G.gl; gl.useProgram(prog.p); gl.uniform2f(prog.u.u_s, S, S); gl.uniform2f(prog.u.u_o, O[0], O[1]); gl.uniform2f(prog.u.u_size, W, H); gl.uniform1i(prog.u.u_tex, 0); }

  // Água (costa, espuma, superfície em movimento) numa camada com MARGEM em volta da tela,
  // redesenhada só quando a onda muda (8×/s) com a câmera parada, quando a câmera sai da
  // margem, ou quando zoom/tamanho/costa mudam. Andando com a câmera, a GPU só desloca a camada.
  function waterLayer(view, G) {
    const renderer = view.waterRenderer, v = view.village; if (!v.water || !renderer) return null;
    const L = G.water || (G.water = { canvas: document.createElement("canvas"), tex: null, key: "", phase: -1, builds: 0 });
    // desenhada já no tamanho do bloco da grade de pixels: mesmo visual, 4–9× menos pixels
    const s = view.scale, d = view.dpr / (G.block || 1), W = view.width, H = view.height;
    const mx = Math.ceil(Math.min(420, W * .35)), my = Math.ceil(Math.min(420, H * .35));
    const key = [W, H, d, s, v.water.seed, renderer.shoreGeometryRevision || 0, renderer.coastAtlas?.built || 0].join(":");
    const phase = Math.floor(v.time * 8);
    const moving = L.lastX !== undefined && (L.lastX !== view.camera.x || L.lastY !== view.camera.y);
    L.lastX = view.camera.x; L.lastY = view.camera.y;
    const dx = (view.camera.x - (L.camX ?? 1e9)) * s, dy = (view.camera.y - (L.camY ?? 1e9)) * s;
    const outside = !(Math.abs(dx) <= mx - 2 && Math.abs(dy) <= my - 2);
    // costa ainda sendo gerada: refaz no máx. 4×/s (antes era todo quadro, enquanto o atlas
    // da espuma não completava os 32 quadros — e isso podia durar a partida inteira).
    // Cada quadro novo de espuma já muda a chave (coastAtlas.built) e refaz uma vez.
    const now = performance.now(), warming = renderer.shoreFramePending && now - (L.warmAt || 0) > 250;
    if (warming) L.warmAt = now;
    if (L.key !== key || outside || warming || (!moving && L.phase !== phase)) {
      const c = L.canvas, cw = Math.max(1, Math.ceil((W + 2 * mx) * d)), ch = Math.max(1, Math.ceil((H + 2 * my) * d));
      if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
      const paint = c.getContext("2d"); paint.setTransform(1, 0, 0, 1, 0, 0); paint.clearRect(0, 0, cw, ch);
      const rect = view.rect, target = view.ctx, dpr = view.dpr;
      view.width = W + 2 * mx; view.height = H + 2 * my; view.rect = { x: rect.x + mx, y: rect.y + my }; view.ctx = paint; view.dpr = d;
      try {
        paint.setTransform(s * d, 0, 0, s * d, (view.rect.x - view.camera.x * s) * d, (view.rect.y - view.camera.y * s) * d);
        renderer.draw(paint);
      } finally { view.width = W; view.height = H; view.rect = rect; view.ctx = target; view.dpr = dpr; }
      L.key = key; L.phase = phase; L.camX = view.camera.x; L.camY = view.camera.y; L.builds++;
      L.world = [view.camera.x - (rect.x + mx) / s, view.camera.y - (rect.y + my) / s, (W + 2 * mx) / s, (H + 2 * my) / s];
      const gl = G.gl; gl.bindTexture(gl.TEXTURE_2D, L.tex || (L.tex = gl.createTexture()));
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); GPU_CHAO.stats.uploads++;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    return L;
  }

  function render(view, far) {
    const G = view.gpuChao, gl = G.gl, v = view.village;
    // bloco da grade de pixels: o mesmo cálculo da pixelização do quadro
    const art = typeof PIXEL_ART !== "undefined" && PIXEL_ART.frame;
    // V99: com o mundo já desenhado em blocos (resolucao-blocos.js) a GPU usa o mesmo tamanho do canvas
    const block = view.lowRes ? 1 : art ? Math.max(PIXEL_ART.minBlock, Math.round(PIXEL_ART.art * view.scale * view.dpr)) : 1;
    const b = block >= 2 ? block : 1, cw = view.canvas.width, ch = view.canvas.height; G.block = b;
    const W = Math.max(1, Math.ceil(cw / b)), H = Math.max(1, Math.ceil(ch / b));
    if (G.canvas.width !== W || G.canvas.height !== H) { G.canvas.width = W; G.canvas.height = H; }
    // alinhado com o canvas do mapa, pixel a pixel da grade
    const cssPerDevice = view.canvas.clientWidth / cw || 1 / (view.dpr || 1);
    const css = (W * b * cssPerDevice).toFixed(2) + "px", cssH = (H * b * cssPerDevice).toFixed(2) + "px";
    if (G.cssW !== css || G.cssH !== cssH || G.left !== view.canvas.offsetLeft || G.top !== view.canvas.offsetTop) {
      G.cssW = css; G.cssH = cssH; G.left = view.canvas.offsetLeft; G.top = view.canvas.offsetTop;
      Object.assign(G.canvas.style, { width: css, height: cssH, left: G.left + "px", top: G.top + "px" });
    }
    gl.viewport(0, 0, W, H);
    gl.clearColor(.17, .25, .23, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    // mundo -> pixel da GPU
    const S = view.scale * view.dpr / b, O = [(view.rect.x - view.camera.x * view.scale) * view.dpr / b, (view.rect.y - view.camera.y * view.scale) * view.dpr / b];
    const [l, t] = view.worldAt(0, 0), [r, bt] = view.worldAt(view.width, view.height);
    gl.activeTexture(gl.TEXTURE0);
    // mar animado (o mesmo desenho do fundo do oceano, agora no shader)
    const atlas = view.waterRenderer?.atlas?.layers?.get("surface");
    if (v.water && atlas) {
      if (G.seaImage !== atlas) { if (G.seaTex) gl.deleteTexture(G.seaTex); G.seaTex = texture(gl, atlas, true); G.seaImage = atlas; }
      uniforms(G, G.sea, S, O, W, H); const off = v.time * 1.5;
      gl.uniform2f(G.sea.u.u_off, off, off * .25); gl.uniform2f(G.sea.u.u_tsize, atlas.width, atlas.height); gl.uniform3f(G.sea.u.u_base, .141, .357, .416);
      gl.bindTexture(gl.TEXTURE_2D, G.seaTex); quad(G, l - 4, t - 4, r - l + 8, bt - t + 8);
    }
    uniforms(G, G.tex, S, O, W, H);
    // visão de longe (também é o chão provisório enquanto um bloco não fica pronto)
    const ov = view.overview;
    if (ov?.canvas) {
      if (!G.ovTex || G.ovDirty || G.ovCanvas !== ov.canvas) { if (G.ovTex) gl.deleteTexture(G.ovTex); G.ovTex = texture(gl, ov.canvas); G.ovCanvas = ov.canvas; G.ovDirty = false; }
      gl.bindTexture(gl.TEXTURE_2D, G.ovTex);
      quad(G, -MAP_WIDTH - 10, -50, ov.canvas.width / OVERVIEW, ov.canvas.height / OVERVIEW);
    }
    // blocos do terreno prontos: textura enviada uma vez
    let drawn = 0;
    if (!far && view.chunks) {
      for (const chunk of view.chunks.values()) {
        if (!chunk.ready || !chunk.canvas || !chunk.canvas.width) continue;
        const cb = chunk.bounds; if (cb.right < l - 2 || cb.left > r + 2 || cb.bottom < t - 2 || cb.top > bt + 2) continue;
        let e = G.chunkTex.get(chunk);
        if (!e || e.canvas !== chunk.canvas) { if (e) gl.deleteTexture(e.tex); e = { tex: texture(gl, chunk.canvas), canvas: chunk.canvas }; G.chunkTex.set(chunk, e); }
        gl.bindTexture(gl.TEXTURE_2D, e.tex); quad(G, cb.left, cb.top, cb.right - cb.left, cb.bottom - cb.top); drawn++;
      }
    }
    // água por cima do terreno (costa e espuma cobrem a beira da terra, como antes)
    const water = waterLayer(view, G);
    if (water?.tex && water.world) { gl.bindTexture(gl.TEXTURE_2D, water.tex); quad(G, ...water.world); }
    // texturas de blocos descartados pelo mapa
    if (++G.sweep % 120 === 0 || G.chunkTex.size > 64) {
      const alive = new Set(view.chunks ? view.chunks.values() : []);
      for (const [chunk, e] of G.chunkTex) if (!alive.has(chunk) || !chunk.canvas || !chunk.canvas.width) { gl.deleteTexture(e.tex); G.chunkTex.delete(chunk); }
    }
    GPU_CHAO.stats.frames++; GPU_CHAO.stats.chunks = drawn;
  }

  Ganchos.camada(VillageMap.prototype, "drawGround", "gpu-chao:placa-de-video", previous => function (ctx, far) {
    if (!GPU_CHAO.on || GPU_CHAO.ok === false || !this.gpuGround || !this.rect || !this.canvas?.parentNode) { if (this.gpuChao?.canvas) this.gpuChao.canvas.style.display = "none"; return previous.call(this, ctx, far); }
    try {
      if (!this.gpuChao) { this.gpuChao = setup(this); if (!this.gpuChao) { GPU_CHAO.ok = false; return previous.call(this, ctx, far); } this.gpuChao.sweep = 0; GPU_CHAO.ok = true; }
      const G = this.gpuChao;
      if (G.lost) throw new Error("contexto WebGL perdido");
      if (G.canvas.style.display === "none") G.canvas.style.display = "";
      // blocos do terreno: geração e descarte continuam no código de sempre (sem desenhar)
      if (this.village.removed.length) G.ovDirty = true;
      VillageMap.prototype.drawTerrain.call(this, NOOP, far);
      if (this.village.water && (!this.waterRenderer || this.waterRenderer.water !== this.village.water)) this.waterRenderer = new WaterRenderer(this);
      render(this, far);
      // canvas do mapa: transparente embaixo; por cima vêm cardumes e gaivotas (a água está na GPU)
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, this.canvas.width, this.canvas.height); ctx.restore();
      if (typeof drawFishSchools === "function") drawFishSchools(this, this.currentSelection);
      if (typeof drawSeagulls === "function") drawSeagulls(this, true);
    } catch (e) {
      // qualquer falha: desliga a GPU e volta para o caminho antigo, sem travar o jogo
      GPU_CHAO.ok = false; GPU_CHAO.stats.fallbacks++; GPU_CHAO.error = String(e && e.message || e);
      if (this.gpuChao?.canvas) this.gpuChao.canvas.style.display = "none";
      return previous.call(this, ctx, far);
    }
  });
})();

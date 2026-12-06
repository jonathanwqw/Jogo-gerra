"use strict";
// =========================================================
// Aldeia CC — V137: NÉVOA EM CAMADAS
// Um único desenhista para toda névoa do jogo (a da Jornada e a da borda do mapa), para que ela
// nunca fique "quebrada" em pedaços que não se encaixam.
// - Densidade: um campo em coordenadas de tile (baixa resolução, ~1 célula por tile), calculado só
//   na área visível e amaciado ao ser ampliado. Cada mundo informa a sua "base" (0..1).
// - Clareira: durante a travessia o navio abre a névoa à sua volta e ela se reconstitui devagar
//   atrás dele. A clareira NÃO revela nada de verdade (a névoa da Jornada continua igual) e não
//   descobre terra ainda escondida: perto de terra coberta a névoa continua abraçando a costa.
// - Camadas: a névoa branca de sempre e, por cima, nuvens de tempestade em azul-ardósia, massas
//   escuras em índigo e fiapos claros na beira, cada uma com textura própria se movendo em ritmo
//   diferente (paralaxe), em baixa resolução e com transparência.
// - Relâmpagos: de tempos em tempos um clarão acende a névoa por dentro, às vezes com um raio.
// =========================================================
const NevoaCamadas = (() => {
  const RES = 3;                 // a névoa é desenhada em 1/3 da resolução e ampliada (macia)
  const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const CAMADAS = [
    { cor: [232, 236, 238], lo: 0, hi: 1, alfa: 1 },                                                         // a névoa branca
    { cor: [96, 112, 138], lo: .4, hi: 1, alfa: .62, tex: 0, esc: 10, vel: [7, 2.4] },                      // tempestade, azul-ardósia
    { cor: [50, 44, 84], lo: .62, hi: 1, alfa: .5, tex: 1, esc: 15, vel: [-4.5, 1.6] },                       // massas escuras, índigo
    { cor: [214, 232, 238], lo: .1, hi: .62, alfa: .6, tex: 2, esc: 6, vel: [15, 5.5], beira: true }          // fiapos claros na beira
  ];
  let texturas = null;
  // ruído de valor periódico (emenda perfeita na repetição), com contraste em "nuvens"
  function ruido(N, seed, oitavas) {
    const out = new Float32Array(N * N);
    let amp = 1, soma = 0;
    for (let o = 0; o < oitavas; o++) {
      const P = 4 << o, g = new Float32Array(P * P);
      for (let i = 0; i < P * P; i++) g[i] = hash(i * 7 + seed * 131, o * 17 + seed);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const fx = x / N * P, fy = y / N * P, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), a = g[iy % P * P + ix % P], b = g[iy % P * P + (ix + 1) % P];
        const c = g[(iy + 1) % P * P + ix % P], d = g[(iy + 1) % P * P + (ix + 1) % P];
        out[y * N + x] += amp * ((a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy);
      }
      soma += amp; amp *= .5;
    }
    for (let i = 0; i < out.length; i++) out[i] /= soma;
    return out;
  }
  function prepararTexturas() {
    if (texturas || typeof document === "undefined") return texturas;
    texturas = CAMADAS.map((L, k) => {
      if (L.tex === undefined) return null;
      const N = 64, n = ruido(N, 11 + k * 5, 4), c = document.createElement("canvas"); c.width = N; c.height = N;
      const g = c.getContext("2d"), img = g?.createImageData?.(N, N); if (!img) return null;
      const [lo, hi] = L.beira ? [.5, .78] : [.38, .72];
      for (let i = 0; i < N * N; i++) { const k4 = i * 4; img.data[k4] = L.cor[0]; img.data[k4 + 1] = L.cor[1]; img.data[k4 + 2] = L.cor[2]; img.data[k4 + 3] = Math.round(255 * (.18 + .82 * sstep(lo, hi, n[i]))); }
      g.putImageData(img, 0, 0); return c;
    });
    return texturas;
  }

  // ---------- clareira do navio (fornecida pela travessia) ----------
  // { mundo, pontos: [[tx, ty, intensidade], ...] } — muda a cada quadro durante a viagem
  let clareira = null, clareiraVersao = 0;
  let clareiraChave = "";
  function definirClareira(c) {
    const chave = c ? c.pontos.map(p => p.map(v => Math.round(v * 50)).join(",")).join(";") : "";
    if (chave !== clareiraChave || (c && clareira && c.mundo !== clareira.mundo)) { clareiraChave = chave; clareiraVersao++; }
    clareira = c;
  }
  // "terra coberta" perto de um tile: a clareira não descobre a terra ainda escondida (só olha
  // em volta das células que a clareira alcança, então custa pouco)
  function protecao(w, fonte, tx, ty, R) {
    if (!w.water) return 0;
    const fx = Math.floor(tx), fy = Math.floor(ty); let p = 0;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const x = fx + dx, y = fy + dy; if (!inside(x, y) || w.water.waterAt(x, y)) continue;
      const k = Math.max(0, 1 - Math.hypot(dx, dy) / (R + 1)); if (k <= p) continue;
      const v = fonte.base(x + .5, y + .5) * k; if (v > p) p = v;
    }
    return p;
  }

  // ---------- campo de densidade (só a área visível) ----------
  const G = { key: "", gx0: 0, gy0: 0, gw: 0, gh: 0, c: 1, d: null, masks: [], imgs: [] };
  function calcular(ctx, w, fonte) {
    const m = ctx.getTransform(), inv = m.inverse(), W = ctx.canvas.width, H = ctx.canvas.height;
    const cs = [[0, 0], [W, 0], [0, H], [W, H]].map(([a, b]) => unproject(inv.a * a + inv.c * b + inv.e, inv.b * a + inv.d * b + inv.f));
    let x0 = Math.min(...cs.map(p => p[0])) - 4, x1 = Math.max(...cs.map(p => p[0])) + 4, y0 = Math.min(...cs.map(p => p[1])) - 4, y1 = Math.max(...cs.map(p => p[1])) + 4;
    const c = Math.max(1, Math.ceil(Math.max(x1 - x0, y1 - y0) / 110));
    const gx0 = Math.floor(x0 / c) * c, gy0 = Math.floor(y0 / c) * c, gw = Math.ceil((x1 - gx0) / c) + 1, gh = Math.ceil((y1 - gy0) / c) + 1;
    const key = [gx0, gy0, gw, gh, c, SIZE, fonte.versao(), clareira && clareira.mundo === w ? clareiraVersao : 0].join(":");
    if (key === G.key && G.mundo === w) return;
    G.key = key; G.mundo = w; Object.assign(G, { gx0, gy0, gw, gh, c });
    if (!G.d || G.d.length < gw * gh) G.d = new Float32Array(gw * gh);
    const pontos = clareira && clareira.mundo === w ? clareira.pontos.filter(p => p[2] > .01) : null;
    const R0 = 8, R1 = 16;
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const tx = gx0 + (i + .5) * c, ty = gy0 + (j + .5) * c;
      let d = fonte.base(tx, ty);
      if (pontos && pontos.length && d > 0) {
        // pontos do rastro: a névoa continua abraçando a terra coberta (raio 3); o cais (4º valor = 1)
        // limpa toda a água, e só a própria terra coberta segue na névoa
        let cl = 0, cais = false;
        for (const [px, py, a, porto] of pontos) { const dx = tx - px, dy = ty - py; if (dx > R1 || dx < -R1 || dy > R1 || dy < -R1) continue; const v = a * (1 - sstep(R0, R1, Math.hypot(dx, dy))); if (v > cl) { cl = v; cais = Boolean(porto); } }
        if (cl > 0) d *= 1 - cl * (1 - protecao(w, fonte, tx, ty, cais ? 0 : 3));
      }
      G.d[j * gw + i] = d;
    }
    // uma máscara por camada (1 pixel por célula)
    CAMADAS.forEach((L, k) => {
      let cv = G.masks[k]; if (!cv) { cv = G.masks[k] = document.createElement("canvas"); }
      if (cv.width !== gw || cv.height !== gh) { cv.width = gw; cv.height = gh; G.imgs[k] = null; }
      const g = cv.getContext("2d"); let img = G.imgs[k]; if (!img) img = G.imgs[k] = g.createImageData(gw, gh);
      const a = img.data;
      for (let i = 0; i < gw * gh; i++) {
        const d = G.d[i]; let v = k === 0 ? d : sstep(L.lo, L.hi, d);
        if (L.beira) v *= 1 - sstep(.82, 1, d);
        a[i * 4] = a[i * 4 + 1] = a[i * 4 + 2] = 255; a[i * 4 + 3] = Math.round(255 * v);
      }
      g.putImageData(img, 0, 0);
    });
  }
  // densidade já calculada num ponto do mundo desenhado (para os brilhos da água)
  function densidade(px, py) {
    if (!G.d) return 1;
    const [tx, ty] = unproject(px, py), i = Math.floor((tx - G.gx0) / G.c), j = Math.floor((ty - G.gy0) / G.c);
    if (i < 0 || j < 0 || i >= G.gw || j >= G.gh) return 1;
    return G.d[j * G.gw + i];
  }

  // ---------- desenho ----------
  const F = { c: null };
  function desenhar(ctx, view, fonte) {
    if (typeof document === "undefined" || !ctx?.getTransform) return;
    const w = view?.village; if (!w) return;
    calcular(ctx, w, fonte);
    const tex = prepararTexturas(), time = performance.now() / 1000;
    const W = ctx.canvas.width, H = ctx.canvas.height, fw = Math.max(1, Math.ceil(W / RES)), fh = Math.max(1, Math.ceil(H / RES));
    if (!F.c) F.c = document.createElement("canvas");
    if (F.c.width !== fw || F.c.height !== fh) { F.c.width = fw; F.c.height = fh; }
    const f = F.c.getContext("2d"), m = ctx.getTransform(), T = [m.a / RES, m.b / RES, m.c / RES, m.d / RES, m.e / RES, m.f / RES];
    const inv = new DOMMatrix(T).inverse(), cs = [[0, 0], [fw, 0], [0, fh], [fw, fh]].map(([a, b]) => [inv.a * a + inv.c * b + inv.e, inv.b * a + inv.d * b + inv.f]);
    const l = Math.min(...cs.map(p => p[0])), t = Math.min(...cs.map(p => p[1])), r = Math.max(...cs.map(p => p[0])), b = Math.max(...cs.map(p => p[1]));
    CAMADAS.forEach((L, k) => {
      f.setTransform(1, 0, 0, 1, 0, 0); f.globalCompositeOperation = "source-over"; f.globalAlpha = 1; f.clearRect(0, 0, fw, fh);
      f.setTransform(...T);
      if (tex && tex[k]) {
        const p = f.createPattern(tex[k], "repeat");
        const z = Math.max(1, .7 / Math.max(.05, view.scale || 1));   // afastado: nuvens maiores, sem virar xadrez
        p.setTransform?.(new DOMMatrix().translate(time * L.vel[0] * z, time * L.vel[1] * z).scale(L.esc * z, L.esc * .62 * z));
        f.fillStyle = p;
      } else f.fillStyle = "rgb(" + L.cor.join(",") + ")";
      f.fillRect(l, t, r - l, b - t);
      f.globalCompositeOperation = "destination-in"; f.imageSmoothingEnabled = true;
      f.save(); f.transform(TILE_X, TILE_Y, -TILE_X, TILE_Y, 0, 0); f.drawImage(G.masks[k], G.gx0, G.gy0, G.gw * G.c, G.gh * G.c); f.restore();
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = L.alfa; ctx.imageSmoothingEnabled = true; ctx.drawImage(F.c, 0, 0, W, H); ctx.restore();
    });
    relampagos(ctx, time);
  }

  // ---------- relâmpagos dentro da névoa ----------
  const R = { proximo: 0, t0: -9, x: 0, y: 0, forte: 0, raio: null };
  function relampagos(ctx, time) {
    const viagem = Boolean(clareira);
    if (!R.proximo) R.proximo = time + 3 + Math.random() * 5;
    if (time >= R.proximo && G.d) {
      R.proximo = time + (viagem ? 2.5 + Math.random() * 4.5 : 8 + Math.random() * 14);
      for (let tent = 0; tent < 30; tent++) {          // procura um ponto de névoa bem densa na tela
        const i = Math.floor(Math.random() * G.gw), j = Math.floor(Math.random() * G.gh);
        if (G.d[j * G.gw + i] < .95) continue;
        let fundo = true; for (let dj = -5; dj <= 5 && fundo; dj += 5) for (let di = -5; di <= 5; di += 5) { const ii = i + di, jj = j + dj; if (ii >= 0 && jj >= 0 && ii < G.gw && jj < G.gh && G.d[jj * G.gw + ii] < .85) { fundo = false; break; } }
        if (!fundo) continue;
        const [x, y] = project(G.gx0 + (i + .5) * G.c, G.gy0 + (j + .5) * G.c);
        const M = ctx.getTransform(), W = ctx.canvas.width, H = ctx.canvas.height, sx = M.a * x + M.c * y + M.e, sy = M.b * x + M.d * y + M.f;
        if (sx < W * .05 || sx > W * .95 || sy < H * .05 || sy > H * .95) continue;
        R.t0 = time; R.x = x; R.y = y; R.forte = .6 + Math.random() * .4;
        R.raio = Math.random() < .55 ? raio(x, y - 140) : null; break;
      }
    }
    const t = time - R.t0; if (t < 0 || t > .7) return;
    const pulso = (c, l) => Math.exp(-(((t - c) / l) ** 2));
    const e = Math.max(pulso(.02, .05), .75 * pulso(.17, .045), .55 * pulso(.36, .08)) * R.forte;
    if (e < .02) return;
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    ctx.translate(R.x, R.y); ctx.scale(1, .62);
    for (const [rad, cor, a] of [[300, "150,165,255", .3], [150, "215,225,255", .38]]) {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rad); g.addColorStop(0, "rgba(" + cor + "," + (a * e) + ")"); g.addColorStop(1, "rgba(" + cor + ",0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    if (R.raio && t < .42) {
      ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineJoin = "miter"; ctx.lineCap = "square";
      for (const [lw, cor, a] of [[9, "120,140,255", .25], [3, "235,242,255", .95]]) {
        ctx.strokeStyle = "rgba(" + cor + "," + (a * e) + ")"; ctx.lineWidth = lw;
        for (const linha of R.raio) { ctx.beginPath(); linha.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); }
      }
      ctx.restore();
    }
  }
  function raio(x, y) {                                 // um raio quebrado, com um galho
    const tronco = [[x, y]]; let cx = x, cy = y;
    for (let i = 0; i < 7; i++) { cx += (Math.random() - .5) * 46; cy += 22 + Math.random() * 22; tronco.push([Math.round(cx), Math.round(cy)]); }
    const k = 2 + Math.floor(Math.random() * 3), galho = [tronco[k]]; let gx = tronco[k][0], gy = tronco[k][1];
    for (let i = 0; i < 3; i++) { gx += (Math.random() < .5 ? -1 : 1) * (14 + Math.random() * 20); gy += 14 + Math.random() * 16; galho.push([Math.round(gx), Math.round(gy)]); }
    return [tronco, galho];
  }

  // ---------- as bases de cada tipo de mundo ----------
  const largura = (wx, wy) => 10 + 1.8 * Math.sin(wx * .19 + wy * .11) + 1.2 * Math.sin(wy * .31 - wx * .13);
  const foraDoMapa = (wx, wy) => Math.hypot(Math.max(0, -wx, wx - SIZE), Math.max(0, -wy, wy - SIZE));
  function fonteJornada(nevoa) {
    return {
      versao: () => nevoa.versao || 0,
      base(wx, wy) {
        const sx = Math.max(0, Math.min(SIZE - 1, Math.floor(wx))), sy = Math.max(0, Math.min(SIZE - 1, Math.floor(wy)));
        const a = sstep(.42, .92, nevoa.a[indexOfTile(sx, sy)] / 255) * .97,   // onde já se vê (vista) a névoa é rala: sem árvore 'pela metade'
          borda = sstep(0, 1, (foraDoMapa(wx, wy) - 1.5) / largura(wx, wy));
        return a + (1 - a) * borda;
      }
    };
  }
  const fonteBorda = {   // partida clássica: só a borda do mapa
    versao: () => 0,
    base: (wx, wy) => { const fora = foraDoMapa(wx, wy), dentro = Math.min(wx, wy, SIZE - wx, SIZE - wy); return sstep(0, 1, ((fora > 0 ? fora : -dentro) + 1.5) / (largura(wx, wy) - 1)); }
  };
  return Object.freeze({ desenhar, definirClareira, densidade, fonteJornada, fonteBorda, camadas: CAMADAS });
})();

// a névoa da Jornada passa a usar o desenhista em camadas
if (typeof NevoaJornada === "function") {
  Ganchos.camada(NevoaJornada.prototype, "revelar", "nevoa-camadas:versao", revelar => function (...args) {
    const antes = this.dirty; this.dirty = false; const r = revelar.apply(this, args);
    if (this.dirty) this.versao = (this.versao || 0) + 1; this.dirty = this.dirty || antes; return r;
  });
  Ganchos.camada(NevoaJornada.prototype, "desenhar", "nevoa-camadas:desenho", () => function (ctx) {
    if (typeof document === "undefined") return;
    this.dirty = false;
    const v = typeof activeVisualView !== "undefined" && activeVisualView?.village?.jornada?.nevoa === this ? activeVisualView : (typeof view !== "undefined" ? view : null);
    if (!this._fonte) this._fonte = NevoaCamadas.fonteJornada(this);
    try { NevoaCamadas.desenhar(ctx, v, this._fonte); } catch (e) { /* camada visual: nunca interrompe o quadro */ }
  });
}

// V142: a partida sem Jornada (clássica) tem só a névoa da borda do mapa, desenhada por cima do mundo
Ganchos.camada(globalThis, "drawParticles", "nevoa-camadas:borda", base => function (ctx, view) {
  base(ctx, view);
  const w = view?.village; if (!w || w.jornada || typeof document === "undefined") return;
  try { NevoaCamadas.desenhar(ctx, view, NevoaCamadas.fonteBorda); } catch (e) { /* camada visual: nunca interrompe o quadro */ }
});

"use strict";
// =========================================================
// Aldeia CC — V161: QUINTETO DO CUBO (Compressores)
//
// Inspirado numa técnica de "compressão" de anime (um cubo de luz que se fecha sobre o alvo),
// refeita do nosso jeito:
//   • 5 Compressores. Igual à onda: o ataque é do GRUPO — os cinco lançam UM cubo juntos.
//   • Alcance igual ao das raízes do Druida (6 casas).
//   • De cada mão sai um BRILHINHO; os cinco voam em arco e se encontram no inimigo.
//   • No choque: um clarão maior e nasce um QUADRADO de linhas douradas, elétricas (amarelo forte),
//     com um feixe de luz no centro. Ele GIRA cada vez mais rápido até parecer um bloco sólido,
//     e INFLA e DESINFLA algumas vezes (quem está dentro fica preso) antes de COMPRIMIR de vez.
//   • Na compressão: o inimigo que levou o choque MORRE na hora; os outros que o quadrado pega
//     levam 50% da vida máxima deles. Prédios não são afetados.
// Desenho em camadas: chão (luz, quadrado no chão, rachaduras, cicatriz), arestas de trás e da
// frente do cubo (com os "fantasmas" do giro), feixe central, clarões, onda de choque e partículas.
// =========================================================
const CUBO = {
  recarga: 14, prepara: .3, velFaisca: 8.5,          // o brilho voa a 8,5 casas/s (+0,3 s de preparo)
  flash: .15, forma: .45, pulsa: 1.9, pulsos: 3, comprime: .4, explode: .8, cicatriz: 2.6,
  lado: 1.25,                                         // meia aresta (o quadrado tem 2,5 casas)
  dano: .5                                            // 50% da vida máxima de quem está na lateral
};

const Compressao = (() => {
  const vitimas = v => [...v.units, ...v.workers, ...(v.rival?.workers || []), ...(v.gnomes?.workers || [])];
  const evs = v => (v.eventosCubo || (v.eventosCubo = []));
  function evento(v, e) { const l = evs(v); l.push(Object.assign({ t: v.time }, e)); if (l.length > 60) l.splice(0, l.length - 60); }
  let proxId = 1;
  function membros(v, u) { return (u.squad?.members || [u]).filter(m => v.isAlive(m) && m.type === "compressor"); }

  // um Compressor com o inimigo no alcance chama o grupo inteiro
  function lancar(v, u, alvo) {
    const sq = u.squad || u, t = v.time;
    if (t < (sq._cuboPronto || 0)) { u.cooldown = sq._cuboPronto - t + .02; u.anim = 9; return false; }
    const g = membros(v, u); if (!g.length) return false;
    const cx = g.reduce((s, m) => s + m.x, 0) / g.length, cy = g.reduce((s, m) => s + m.y, 0) / g.length, dist = Math.hypot(alvo.x - cx, alvo.y - cy);
    const c = { id: proxId++, t0: t, chega: t + CUBO.prepara + dist / CUBO.velFaisca, alvo, x: alvo.x, y: alvo.y, team: u.team, quem: g.slice(),
      origens: g.map(m => ({ x: m.x, y: m.y, face: (alvo.x - m.x) - (alvo.y - m.y) > 0 ? 1 : -1, seed: Math.random() * 6.28 })), presos: new Set(), fim: false };
    (v.cubos || (v.cubos = [])).push(c);
    sq._cuboPronto = t + CUBO.recarga;
    for (const m of g) { m.cooldown = CUBO.recarga; m.anim = 0; m._lancouCubo = t; const ax = alvo.x - m.x, ay = alvo.y - m.y; if (Math.abs(ax - ay) > .02) m.face = ax - ay > 0 ? 1 : -1; }
    v.sound?.("cuboLanca", cx, cy);
    return true;
  }
  // marcos de tempo e estado do cubo (usado pela lógica e pelo desenho)
  function marcos(c) {
    const a = c.chega, f = a + CUBO.flash, fo = f + CUBO.forma, p = fo + CUBO.pulsa, co = p + CUBO.comprime, ex = co + CUBO.explode;
    return { a, f, fo, p, co, ex, fim: ex + CUBO.cicatriz };
  }
  const ease = k => k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
  function estado(c, t) {
    const m = marcos(c);
    if (t < m.a) return { fase: "voa", k: Math.max(0, (t - c.t0) / (m.a - c.t0)), escala: 0, luz: 0 };
    if (t < m.f) { const k = (t - m.a) / CUBO.flash; return { fase: "choque", k, escala: .15 * k, luz: 1.4 - .4 * k }; }
    if (t < m.fo) { const k = (t - m.f) / CUBO.forma; return { fase: "forma", k, escala: .15 + .85 * ease(k), luz: .8 }; }
    if (t < m.p) {
      // infla e desinfla, cada vez mais forte
      const k = (t - m.fo) / CUBO.pulsa, onda = Math.sin(k * CUBO.pulsos * Math.PI * 2);
      return { fase: "pulsa", k, escala: 1 + onda * (.1 + .12 * k), luz: .65 + .25 * Math.max(0, onda) + .2 * k };
    }
    if (t < m.co) {
      // um último inflar rápido... e esmaga
      const k = (t - m.p) / CUBO.comprime;
      const escala = k < .3 ? 1 + .28 * Math.sin(k / .3 * Math.PI / 2) : 1.28 * Math.pow(1 - (k - .3) / .7, 2.2) + .02;
      return { fase: "comprime", k, escala, luz: 1 + 1.2 * k };
    }
    if (t < m.ex) return { fase: "explode", k: (t - m.co) / CUBO.explode, escala: 0, luz: 0 };
    if (t < m.fim) return { fase: "cicatriz", k: (t - m.ex) / CUBO.cicatriz, escala: 0, luz: 0 };
    return { fase: "fim", k: 1, escala: 0, luz: 0 };
  }
  const dentro = (c, u, folga = .25) => Math.max(Math.abs(u.x - c.x), Math.abs(u.y - c.y)) <= CUBO.lado + folga;

  function passo(v) {
    const t = v.time;
    for (const c of v.cubos || []) {
      const e = estado(c, t);
      if (e.fase === "fim") { c.fim = true; continue; }
      // o brilho persegue o alvo enquanto voa
      if (e.fase === "voa") { if (v.isAlive(c.alvo)) { c.x = c.alvo.x; c.y = c.alvo.y; } continue; }
      if (!c.chocou) {
        c.chocou = true; evento(v, { tipo: "choque", id: c.id, x: c.x, y: c.y });
        v.sound?.("cuboChoque", c.x, c.y); v.sound?.("raioCorrente", c.x, c.y, null, { gain: .45 });
      }
      // dentro do quadrado ninguém sai: prende enquanto forma, pulsa e comprime
      if (e.fase === "choque" || e.fase === "forma" || e.fase === "pulsa" || e.fase === "comprime") {
        const probe = { team: c.team };
        for (const u of vitimas(v)) {
          if (!v.isAlive(u) || u.isBuilding || !v.hostileTo(probe, u)) continue;
          if (!c.presos.has(u) && !dentro(c, u)) continue;
          if (!c.presos.has(u)) { c.presos.add(u); u._cuboPreso = c.id; }
          // puxado devagar para o centro (o quadrado aperta)
          const px = u.x + (c.x - u.x) * .02, py = u.y + (c.y - u.y) * .02;
          if (!v.blocked(Math.floor(px), Math.floor(py))) { u.x = px; u.y = py; }
          u._rooted = Math.max(u._rooted || 0, t + .15); u.cooldown = Math.max(u.cooldown || 0, .2);
          u.vx = u.vy = 0; u.pending = false; u.pendingThrow = null; u._noCubo = t + .1;
        }
        if (e.fase === "pulsa" && !c.zumbiu) { c.zumbiu = true; v.sound?.("cuboZumbido", c.x, c.y); }
      }
      // compressão: o do choque morre, os outros que o quadrado pegou levam 50% da vida máxima
      if (!c.comprimiu && t >= marcos(c).co) {
        c.comprimiu = true;
        const dono = c.quem.find(m => v.isAlive(m)) || null, mortos = [];
        for (const u of c.presos) {
          if (!v.isAlive(u)) continue;
          if (u === c.alvo) { v.damage(u, u.hp + 9999, dono, 0); mortos.push(u.id); }
          else v.damage(u, Math.max(1, Math.ceil((u.maxHp || u.hp) * CUBO.dano)), dono, 0);
          u._cuboPreso = null;
        }
        evento(v, { tipo: "implode", id: c.id, x: c.x, y: c.y, mortos });
        v.sound?.("cuboImplode", c.x, c.y); v.sound?.("raioCai", c.x, c.y, null, { gain: .55 });
      }
    }
    if (v.cubos?.length) v.cubos = v.cubos.filter(c => !c.fim);
  }
  return { lancar, estado, marcos, passo, membros, dentro };
})();

Ganchos.camada(Village.prototype, "update", "compressao:passo", update => function (dt) {
  const out = update.call(this, dt);
  if (this.world) return out;
  if (this.cubos?.length) Compressao.passo(this);
  return out;
});

// sons sintetizados (o recorte elétrico e o estalo do raio entram junto, gravados)
if (typeof SOUNDS !== "undefined") {
  Object.assign(SOUNDS, {
    cuboLanca: (e, o, t) => { e.tone(o, t, { f0: 420, f1: 1400, dur: .35, a: .02, peak: .18 }); e.noise(o, t, { dur: .3, filter: "bandpass", f0: 2400, f1: 5200, Q: 2, a: .02, peak: .12 }); return .45; },
    cuboChoque: (e, o, t) => { e.noise(o, t, { dur: .25, filter: "highpass", f0: 2600, f1: 1200, a: .005, peak: .45 }); e.tone(o, t, { f0: 1800, f1: 600, dur: .2, a: .005, peak: .2 }); return .35; },
    cuboZumbido: (e, o, t) => {
      // zumbido que sobe e desce junto com o inflar e desinflar
      for (let i = 0; i < 3; i++) e.tone(o, t, { f0: 110 + i * 40, f1: 160 + i * 60, dur: .62, a: .2, peak: .16, delay: i * .63 });
      e.noise(o, t, { dur: 1.9, filter: "bandpass", f0: 900, f1: 1800, Q: 1.2, a: .3, peak: .07 });
      return 2;
    },
    cuboImplode: (e, o, t) => {
      e.tone(o, t, { f0: 900, f1: 60, dur: .45, a: .005, peak: .32 });
      e.noise(o, t, { dur: .9, filter: "lowpass", f0: 1400, f1: 120, a: .01, peak: .55, brown: true, delay: .12 });
      e.tone(o, t, { f0: 55, f1: 32, dur: .8, a: .02, peak: .35, delay: .1 });
      return 1.2;
    }
  });
  if (typeof SOUND_RULES !== "undefined") Object.assign(SOUND_RULES, { cuboLanca: { gap: .3, max: 2 }, cuboChoque: { gap: .2, max: 2 }, cuboZumbido: { gap: .5, max: 2 }, cuboImplode: { gap: .3, max: 2 } });
}

// =================================================================== visual
const CompressaoVisual = (() => {
  const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), clamp01 = k => Math.max(0, Math.min(1, k));
  const parts = [], vis = new Map();
  let cena = null, relogio = null, vistos = 0, evRef = null;
  function p(o) { if (parts.length < 1400) parts.push(Object.assign({ vx: 0, vy: 0, g: 0, vida: 0, dur: 1, tam: 2, tipo: "faisca", cor: "#ffd84a" }, o)); }
  // pixels por casa na vertical da tela (para a altura do cubo)
  const ALT = 30;
  function estadoVisual(c) { let s = vis.get(c.id); if (!s) { s = { ang: Math.random() * TAU, ultimo: null, decos: {}, giro: 0 }; vis.set(c.id, s); } return s; }

  // --------------------------------------------------------- geometria do cubo
  // cantos de baixo e de cima, girados em volta do centro
  function cantos(c, s, escala, ang) {
    const L = CUBO.lado * escala, H = 2 * L * ALT, base = 3 + 2 * Math.sin(cena.time * 3 + c.id) * (escala > .2 ? 1 : 0);
    const cb = [], ct = [];
    for (let i = 0; i < 4; i++) {
      const a = ang + Math.PI / 4 + i * Math.PI / 2, r = L * Math.SQRT2, wx = c.x + Math.cos(a) * r, wy = c.y + Math.sin(a) * r;
      cb.push({ w: [wx, wy], s: project(wx, wy, base) }); ct.push({ w: [wx, wy], s: project(wx, wy, base + H) });
    }
    return { cb, ct, H, base };
  }
  function arestas(g) {
    const l = [];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      l.push([g.cb[i], g.cb[j]]); l.push([g.ct[i], g.ct[j]]); l.push([g.cb[i], g.ct[i]]);
    }
    return l;
  }
  // linha elétrica dourada em camadas: brilho largo, faixa amarela tremendo, núcleo claro e reto
  function aresta(ctx, a, b, alfa, largura = 1) {
    if (alfa <= .01) return;
    const N = 6, pts = [a], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    for (let i = 1; i < N; i++) { const k = i / N, j = (Math.random() - .5) * 2.2; pts.push([a[0] + dx * k + nx * j, a[1] + dy * k + ny * j]); }
    pts.push(b);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = .13 * alfa; line(ctx, [a, b], "#ff9a00", 10 * largura);
    ctx.globalAlpha = .3 * alfa; line(ctx, pts, "#ffc21f", 4.2 * largura);
    ctx.globalAlpha = .55 * alfa; line(ctx, pts, "#ffe066", 2 * largura);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = .95 * alfa; line(ctx, [a, b], "#fffbe2", 1.1 * largura);
  }
  // o giro: além do cubo, dois "fantasmas" atrasados — rápido demais, vira um bloco
  function fantasmas(st) { const v = Math.min(1, st.giro / 30); return v < .15 ? [[0, 1]] : [[0, 1], [-.22 * v, .45 * v], [-.44 * v, .22 * v], [-.66 * v, .1 * v]]; }

  function desenharArestas(ctx, c, frente) {
    const t = cena.time, e = Compressao.estado(c, t); if (e.escala <= .02) return;
    const st = estadoVisual(c), centro = c.x + c.y;
    ctx.save();
    for (const [da, al] of fantasmas(st)) {
      const g = cantos(c, st, e.escala, st.ang + da);
      // faces de vidro dourado bem fraquinhas (só na camada de trás, para não tapar o preso)
      if (!frente && da === 0) {
        ctx.globalCompositeOperation = "lighter";
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4; ctx.globalAlpha = .07 * e.luz;
          ctx.beginPath(); ctx.moveTo(...g.cb[i].s); ctx.lineTo(...g.cb[j].s); ctx.lineTo(...g.ct[j].s); ctx.lineTo(...g.ct[i].s); ctx.closePath(); ctx.fillStyle = "#ffcf3a"; ctx.fill();
        }
        ctx.globalAlpha = .1 * e.luz; ctx.beginPath(); g.ct.forEach((q, i) => i ? ctx.lineTo(...q.s) : ctx.moveTo(...q.s)); ctx.closePath(); ctx.fillStyle = "#fff0a0"; ctx.fill();
        ctx.globalCompositeOperation = "source-over";
      }
      for (const [a, b] of arestas(g)) {
        const meio = (a.w[0] + b.w[0] + a.w[1] + b.w[1]) / 2, eFrente = meio >= centro - .001;
        if (eFrente !== frente) continue;
        aresta(ctx, a.s, b.s, al * Math.min(1, .55 + .45 * e.luz), e.fase === "comprime" ? 1 + e.k * .6 : 1);
      }
    }
    // cantos acesos (nós de energia)
    if (frente) {
      const g = cantos(c, st, e.escala, st.ang);
      ctx.globalCompositeOperation = "lighter";
      for (const q of [...g.cb, ...g.ct]) { ctx.globalAlpha = .5 * e.luz; oval(ctx, q.s[0], q.s[1], 3.2, 3.2, "#ffd84a"); ctx.globalAlpha = .95; oval(ctx, q.s[0], q.s[1], 1.2, 1.2, "#ffffff"); }
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.restore();
  }

  // --------------------------------------------------------- chão: luz, quadrado no chão, rachaduras, cicatriz
  function chao(ctx, c) {
    const t = cena.time, e = Compressao.estado(c, t), st = estadoVisual(c), [x, y] = project(c.x, c.y);
    ctx.save();
    const quadrado = (L, ang) => { const pts = []; for (let i = 0; i < 4; i++) { const a = ang + Math.PI / 4 + i * Math.PI / 2; pts.push(project(c.x + Math.cos(a) * L * Math.SQRT2, c.y + Math.sin(a) * L * Math.SQRT2)); } return pts; };
    if (e.escala > .02) {
      // poça de luz dourada no chão
      ctx.globalCompositeOperation = "lighter";
      const r = 90 * e.escala, gr = ctx.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, "rgba(255,240,170," + (.35 * Math.min(1.4, e.luz)) + ")"); gr.addColorStop(.5, "rgba(255,190,40," + (.16 * e.luz) + ")"); gr.addColorStop(1, "rgba(255,150,0,0)");
      ctx.globalAlpha = 1; ctx.save(); ctx.translate(x, y); ctx.scale(1, .5); ctx.translate(-x, -y); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore();
      // o quadrado marcado no chão (fixo, não gira) e o contorno do que gira
      const fixo = quadrado(CUBO.lado * Math.min(1, e.escala), 0);
      ctx.globalAlpha = .25 * e.luz; poly(ctx, fixo, "#ffcf3a");
      ctx.globalAlpha = .7 * e.luz; line(ctx, [...fixo, fixo[0]], "#ffe680", 1.4);
      ctx.globalAlpha = .35; line(ctx, [...quadrado(CUBO.lado * e.escala, st.ang), quadrado(CUBO.lado * e.escala, st.ang)[0]], "#fff3b0", 1);
      ctx.globalCompositeOperation = "source-over";
    }
    // rachaduras que se abrem com a pressão (do centro para fora)
    if (e.fase === "pulsa" || e.fase === "comprime" || e.fase === "explode" || e.fase === "cicatriz") {
      const abre = e.fase === "pulsa" ? e.k * .6 : e.fase === "comprime" ? .6 + .4 * e.k : 1, some = e.fase === "cicatriz" ? 1 - e.k : 1;
      let sd = c.id * 131 + 7; const r = () => ((sd = (sd * 9301 + 49297) % 233280) / 233280);
      for (let i = 0; i < 9; i++) {
        const a0 = i / 9 * TAU + r() * .5, L = (1.1 + r() * .9) * abre, pts = [project(c.x, c.y)];
        let px = c.x, py = c.y; for (let s = 1; s <= 4; s++) { const a = a0 + (r() - .5) * .7; px += Math.cos(a) * L / 4; py += Math.sin(a) * L / 4; pts.push(project(px, py)); }
        ctx.globalAlpha = .65 * some; line(ctx, pts, "#2a1a08", 1.8);
        ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = (e.fase === "cicatriz" ? .35 : .7) * some; line(ctx, pts, "#ffcf3a", .8); ctx.globalCompositeOperation = "source-over";
      }
    }
    // depois da compressão: cicatriz — quadrado queimado no chão, com a borda ainda dourada, e um buraco escuro no meio
    if (e.fase === "explode" || e.fase === "cicatriz") {
      const some = e.fase === "cicatriz" ? 1 - e.k : 1, q = quadrado(CUBO.lado * .9, 0);
      ctx.globalAlpha = .45 * some; poly(ctx, q, "#2a1c10");
      ctx.globalAlpha = .55 * some; oval(ctx, x, y, 14, 7, "#120c06");
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = .6 * some * (e.fase === "explode" ? 1 : .6 + .4 * Math.sin(t * 8)); line(ctx, [...q, q[0]], "#ffb92a", 1.6);
      ctx.globalAlpha = .35 * some; oval(ctx, x, y, 10, 5, "#ff9a20"); ctx.globalCompositeOperation = "source-over";
    }
    ctx.restore();
  }
  function poly(ctx, pts, fill) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); }

  // --------------------------------------------------------- por cima de tudo: brilhinhos, feixe, clarões
  // posição do brilho que sai da mão de cada um dos cinco (arco que se encontra no alvo)
  function posFaisca(c, o, k) {
    const [hx, hy] = project(o.x + o.face * .25, o.y - o.face * .25, 22), [tx, ty] = project(c.x, c.y, 18);
    const mx = (hx + tx) / 2 + Math.cos(o.seed) * 26, my = Math.min(hy, ty) - 30 - Math.sin(o.seed) * 14;
    const kk = ease3(k);
    return [(1 - kk) * (1 - kk) * hx + 2 * (1 - kk) * kk * mx + kk * kk * tx, (1 - kk) * (1 - kk) * hy + 2 * (1 - kk) * kk * my + kk * kk * ty];
  }
  const ease3 = k => k * k * (3 - 2 * k);
  function brilhoPonto(ctx, x, y, r, a, cor = "#ffd84a") {
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = .18 * a; oval(ctx, x, y, r * 4, r * 4, "#ff9a00");
    ctx.globalAlpha = .45 * a; oval(ctx, x, y, r * 2, r * 2, cor);
    ctx.globalAlpha = a; oval(ctx, x, y, r * .8, r * .8, "#ffffff");
    ctx.globalCompositeOperation = "source-over";
  }
  function topo(ctx, view) {
    if (!cena || view.village !== cena) return;
    const t = cena.time;
    ctx.save();
    for (const c of cena.cubos || []) {
      const e = Compressao.estado(c, t), [x, y] = project(c.x, c.y);
      if (e.fase === "voa") {
        // os cinco brilhinhos: rastro + ponto
        const k0 = clamp01((t - c.t0 - CUBO.prepara * .5) / (c.chega - c.t0 - CUBO.prepara * .5));
        for (const o of c.origens) {
          if (k0 <= 0) { const [hx, hy] = project(o.x + o.face * .25, o.y - o.face * .25, 22); brilhoPonto(ctx, hx, hy, 1.2 + (t - c.t0) * 5, .9); continue; }
          for (let r = 8; r >= 1; r--) { const kk = Math.max(0, k0 - r * .025), [px, py] = posFaisca(c, o, kk); brilhoPonto(ctx, px, py, 1.6 * (1 - r / 10), .5 * (1 - r / 9)); }
          const [px, py] = posFaisca(c, o, k0); brilhoPonto(ctx, px, py, 2.2 + Math.sin(t * 40 + o.seed) * .4, 1);
        }
        continue;
      }
      if (e.fase === "choque") {
        // clarão do choque, um pouco maior que o brilho
        const [cx, cy] = project(c.x, c.y, 18), a = 1 - e.k;
        brilhoPonto(ctx, cx, cy, 6 + 10 * e.k, a);
        ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = .7 * a; oval(ctx, cx, cy, 14 + 30 * e.k, (14 + 30 * e.k) * .5, null, "#ffe680", 2); ctx.globalCompositeOperation = "source-over";
      }
      if (e.escala > .02) {
        // feixe de luz no centro: coluna clara do chão até o topo, com um núcleo que pisca
        const H = 2 * CUBO.lado * e.escala * ALT, [bx, by] = project(c.x, c.y, 3), [tx, ty] = project(c.x, c.y, 3 + H), L = Math.min(1.8, e.luz);
        const larg = 3 + 4 * e.escala + (e.fase === "comprime" ? 6 * e.k : 0), pisca = .85 + .15 * Math.sin(t * 37 + c.id);
        ctx.globalCompositeOperation = "lighter";
        const gr = ctx.createLinearGradient(bx, by, tx, ty); gr.addColorStop(0, "rgba(255,230,140,.9)"); gr.addColorStop(.5, "rgba(255,250,220,1)"); gr.addColorStop(1, "rgba(255,210,80,.2)");
        ctx.globalAlpha = .25 * L * pisca; ctx.fillStyle = gr; ctx.fillRect(bx - larg * 2.2, ty, larg * 4.4, by - ty);
        ctx.globalAlpha = .6 * L * pisca; ctx.fillRect(bx - larg * .7, ty, larg * 1.4, by - ty);
        ctx.globalAlpha = Math.min(1, .9 * L); ctx.fillStyle = "#ffffff"; ctx.fillRect(bx - .8, ty, 1.6, by - ty);
        const [mx, my] = project(c.x, c.y, 3 + H / 2); brilhoPonto(ctx, mx, my, 3 + 3 * e.escala + (e.fase === "comprime" ? 8 * e.k : 0), Math.min(1, L) * pisca);
        ctx.globalCompositeOperation = "source-over";
      }
      if (e.fase === "explode") {
        const k = e.k, [cx, cy] = project(c.x, c.y, 16);
        ctx.globalCompositeOperation = "lighter";
        // clarão branco que estoura e some
        const R = 40 + 90 * k, gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
        gr.addColorStop(0, "rgba(255,255,240," + Math.pow(1 - k, 1.5) + ")"); gr.addColorStop(.4, "rgba(255,210,80," + .6 * Math.pow(1 - k, 2) + ")"); gr.addColorStop(1, "rgba(255,150,0,0)");
        ctx.globalAlpha = 1; ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
        // onda de choque no chão (dois anéis)
        for (const [atr, cor, lw] of [[0, "#fff3b0", 3], [.12, "#ffb92a", 2]]) { const kk = clamp01((k - atr) / (1 - atr)); if (kk <= 0) continue; const r = 10 + 120 * ease3(kk); ctx.globalAlpha = .8 * (1 - kk); oval(ctx, x, y, r, r * .5, null, cor, lw * (1 - kk) + .5); }
        // risco de luz subindo para o céu
        const subida = 200 * Math.min(1, k * 3); ctx.globalAlpha = .7 * (1 - k); ctx.fillStyle = "#fff6d0"; ctx.fillRect(cx - 1.5 * (1 - k), cy - subida, 3 * (1 - k), subida);
        // raios curtos em volta
        for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + c.id, r0 = 8 + 40 * k, r1 = r0 + 18 * (1 - k); ctx.globalAlpha = .7 * (1 - k); line(ctx, [[cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * .6], [cx + Math.cos(a) * r1, cy + Math.sin(a) * r1 * .6]], "#ffe680", 1.4); }
        ctx.globalCompositeOperation = "source-over";
      }
    }
    // partículas
    for (const q of parts) {
      const k = q.vida / q.dur, fade = Math.min(1, (1 - k) * 2.5);
      if (q.tipo === "faisca") { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = .35 * fade; oval(ctx, q.x, q.y, q.tam * 2, q.tam * 2, q.cor); ctx.globalAlpha = fade; ctx.fillStyle = "#fffbe2"; const s = Math.max(1, Math.round(q.tam * .8)); ctx.fillRect(Math.round(q.x), Math.round(q.y), s, s); ctx.globalCompositeOperation = "source-over"; }
      else if (q.tipo === "risco") { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = fade; line(ctx, [[q.x, q.y], [q.x - q.vx * .04, q.y - q.vy * .04]], q.cor, q.tam); ctx.globalCompositeOperation = "source-over"; }
      else if (q.tipo === "zap") { // arquinho elétrico saindo de uma aresta
        ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = fade; const pts = [[q.x, q.y]]; let px = q.x, py = q.y; for (let i = 0; i < 4; i++) { px += q.vx * .012 + rnd(-3, 3); py += q.vy * .012 + rnd(-3, 3); pts.push([px, py]); } line(ctx, pts, "#fff3a0", 1); ctx.globalCompositeOperation = "source-over"; }
      else if (q.tipo === "poeira") { ctx.globalAlpha = .4 * (1 - k) * Math.min(1, k * 5); oval(ctx, q.x, q.y, q.tam * (1 + k * 1.4), q.tam * (1 + k * 1.4) * .7, q.cor); }
      else if (q.tipo === "lasca") { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = fade; ctx.fillStyle = q.cor; ctx.fillRect(Math.round(q.x), Math.round(q.y), 2, 1); ctx.globalCompositeOperation = "source-over"; }
    }
    ctx.restore();
  }

  // --------------------------------------------------------- simulação do visual
  function preparar(view) {
    const v = view.village; if (!v || v.world) return;
    const t = v.time, dt = Math.max(0, Math.min(.1, t - (relogio ?? t))); relogio = t;
    if (cena !== v) { parts.length = 0; vis.clear(); vistos = 0; }
    cena = v;
    const ev = v.eventosCubo || [];
    if (evRef !== ev) { evRef = ev; vistos = 0; } if (vistos > ev.length) vistos = 0;
    for (; vistos < ev.length; vistos++) {
      const e = ev[vistos]; if (t - e.t > 1) continue;
      const [x, y] = project(e.x, e.y, 18);
      if (e.tipo === "choque") for (let i = 0; i < 30; i++) { const a = rnd(0, TAU), s = rnd(40, 140); p({ tipo: i % 3 ? "faisca" : "risco", x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s * .7 - 20, g: 60, dur: rnd(.25, .55), tam: rnd(1, 1.8), cor: "#ffd84a" }); }
      else if (e.tipo === "implode") {
        for (let i = 0; i < 90; i++) { const a = rnd(0, TAU), s = rnd(60, 260); p({ tipo: i % 2 ? "faisca" : "risco", x, y: y + rnd(-10, 10), vx: Math.cos(a) * s, vy: Math.sin(a) * s * .6 - rnd(10, 80), g: 160, dur: rnd(.4, 1), tam: rnd(1, 2.2), cor: i % 3 ? "#ffd84a" : "#fff3b0" }); }
        for (let i = 0; i < 18; i++) { const [gx, gy] = project(e.x + rnd(-1, 1), e.y + rnd(-1, 1)); p({ tipo: "poeira", x: gx, y: gy - rnd(0, 8), vx: rnd(-20, 20), vy: -rnd(8, 26), dur: rnd(1, 1.9), tam: rnd(6, 11), cor: i % 2 ? "#8a7a5a" : "#b8a478" }); }
        // quem morreu no centro: desfaz em lascas douradas subindo
        if (e.mortos?.length) for (let i = 0; i < 40; i++) p({ tipo: "lasca", x: x + rnd(-6, 6), y: y + rnd(-14, 10), vx: rnd(-16, 16), vy: -rnd(30, 90), g: -10, dur: rnd(.7, 1.4), cor: i % 2 ? "#ffe680" : "#fff6d0" });
      }
    }
    for (const c of v.cubos || []) {
      const e = Compressao.estado(c, t), st = estadoVisual(c);
      // velocidade do giro: começa devagar e acelera até virar um bloco
      const alvoGiro = e.fase === "forma" ? 4 + 10 * e.k : e.fase === "pulsa" ? 14 + 22 * e.k : e.fase === "comprime" ? 40 : 0;
      st.giro += (alvoGiro - st.giro) * Math.min(1, dt * 4); st.ang += st.giro * dt;
      if (e.fase === "voa" && Math.random() < dt * 30) for (const o of c.origens) { const k = clamp01((t - c.t0 - CUBO.prepara * .5) / (c.chega - c.t0 - CUBO.prepara * .5)); if (k > 0 && Math.random() < .5) { const [px, py] = posFaisca(c, o, k); p({ tipo: "faisca", x: px, y: py, vx: rnd(-10, 10), vy: rnd(-6, 14), dur: rnd(.2, .4), tam: rnd(.8, 1.3) }); } }
      if (e.escala > .3) {
        const g = cantos(c, st, e.escala, st.ang), lista = arestas(g);
        // arquinhos elétricos pulando das arestas
        if (Math.random() < dt * (e.fase === "comprime" ? 60 : 22)) { const [a, b] = lista[(Math.random() * lista.length) | 0], k = Math.random(); p({ tipo: "zap", x: a.s[0] + (b.s[0] - a.s[0]) * k, y: a.s[1] + (b.s[1] - a.s[1]) * k, vx: rnd(-200, 200), vy: rnd(-200, 200), dur: rnd(.06, .14) }); }
        // pontinhos de luz sendo sugados para o centro
        if (Math.random() < dt * 30) { const [mx, my] = project(c.x, c.y, g.H / 2 + 3), a = rnd(0, TAU), r = rnd(40, 70); p({ tipo: "faisca", x: mx + Math.cos(a) * r, y: my + Math.sin(a) * r * .6, vx: -Math.cos(a) * r * 2.2, vy: -Math.sin(a) * r * 1.3, dur: .45, tam: rnd(.8, 1.4), cor: "#ffe680" }); }
      }
    }
    // presos: tremem com faíscas em volta
    for (const u of v.units) if (u._noCubo > t && !u.dead && Math.random() < dt * 10) { const [x, y] = project(u.x, u.y); p({ tipo: "faisca", x: x + rnd(-8, 8), y: y - rnd(2, 28), vx: rnd(-8, 8), vy: rnd(-20, -4), dur: rnd(.2, .45), tam: rnd(.8, 1.4) }); }
    for (const id of vis.keys()) if (!(v.cubos || []).some(c => c.id === id)) vis.delete(id);
    let k = 0;
    for (const q of parts) { q.vida += dt; if (q.vida >= q.dur) continue; q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.tipo === "poeira") { q.vx *= 1 - dt; q.vy *= 1 - dt * .6; } parts[k++] = q; }
    parts.length = k;
    montar(v);
  }
  const decoCache = new Map();
  function deco(chave, draw) {
    let d = decoCache.get(chave);
    if (!d) { d = { x: 0, y: 0, depth: 0, cubo: chave, draw: ctx => { try { draw(ctx); } catch (e) { if (!deco.erro) { deco.erro = true; console.error("compressao", chave, e); } } return null; } }; decoCache.set(chave, d); }
    return d;
  }
  function montar(v) {
    const lista = v.decos || (v.decos = []), usados = new Set();
    for (const c of v.cubos || []) {
      const ch = deco("cubo-chao-" + c.id, ctx => chao(ctx, c)); ch.x = c.x; ch.y = c.y; ch.depth = c.x + c.y - 3; usados.add(ch);
      const tr = deco("cubo-tras-" + c.id, ctx => desenharArestas(ctx, c, false)); tr.x = c.x; tr.y = c.y; tr.depth = c.x + c.y - CUBO.lado; usados.add(tr);
      const fr = deco("cubo-frente-" + c.id, ctx => desenharArestas(ctx, c, true)); fr.x = c.x; fr.y = c.y; fr.depth = c.x + c.y + CUBO.lado + .5; usados.add(fr);
    }
    for (let i = lista.length - 1; i >= 0; i--) if (lista[i].cubo && !usados.has(lista[i])) lista.splice(i, 1);
    for (const d of usados) if (!lista.includes(d)) lista.push(d);
    for (const [k, d] of decoCache) if (!usados.has(d)) decoCache.delete(k);
  }
  return { preparar, topo, parts };
})();

if (typeof VillageMap !== "undefined") Ganchos.camada(VillageMap.prototype, "prepareDrawables", "compressao:camadas", base => function (...a) {
  try { CompressaoVisual.preparar(this); } catch (e) { if (!this.cuboErro) { this.cuboErro = true; console.error(e); } }
  return base.apply(this, a);
});
Ganchos.camada(globalThis, "drawParticles", "compressao:topo", base => function (ctx, view) {
  base(ctx, view);
  try { CompressaoVisual.topo(ctx, view); } catch (e) { if (!view.cuboTopoErro) { view.cuboTopoErro = true; console.error(e); } }
});

// Compressor: as duas mãos para a frente com um cubinho dourado girando entre elas;
// no embalo ele cresce acima da cabeça e, no arremesso, vira o brilhinho que sai da mão
function drawCubeCaster(ctx, jp, team, time) {
  const mix = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  let a = [8.5, -16.5], b = [3, -15.5], cubo = [7, -21], r = 2.2, show = 1;
  if (jp.phase === "wind") { a = mix(a, [7, -30], jp.k); b = mix(b, [0, -29], jp.k); cubo = mix(cubo, [3.5, -35], jp.k); r = 2.2 + 2.2 * jp.k; }
  else if (jp.phase === "throw") { a = mix([7, -30], [14, -18], jp.k); b = mix([0, -29], [10, -17], jp.k); cubo = mix([3.5, -35], [16, -17], jp.k); r = 4.4 * (1 - jp.k) + .6; show = 1 - jp.k * .7; }
  else if (jp.phase === "follow") { a = [14, -18]; b = [10, -17]; show = 0; }
  else if (jp.phase === "reload") { a = mix([14, -18], [8.5, -16.5], jp.k); b = mix([10, -17], [3, -15.5], jp.k); r = 2.2 * jp.k; show = jp.k; }
  line(ctx, [[-1, -18], b], "#c79670", 2.2); oval(ctx, b[0], b[1], 1.4, 1.4, "#c79670");
  if (show > .05) {
    const ang = time * 6, pts = [], topo = [];
    for (let i = 0; i < 4; i++) { const an = ang + i * Math.PI / 2; pts.push([cubo[0] + Math.cos(an) * r, cubo[1] + r * .55 + Math.sin(an) * r * .45]); topo.push([cubo[0] + Math.cos(an) * r, cubo[1] - r * .55 + Math.sin(an) * r * .45]); }
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = .25 * show; oval(ctx, cubo[0], cubo[1], r * 2.6, r * 2.6, "#ffb800");
    ctx.globalAlpha = .9 * show;
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; line(ctx, [pts[i], pts[j]], "#ffd84a", .9); line(ctx, [topo[i], topo[j]], "#ffd84a", .9); line(ctx, [pts[i], topo[i]], "#ffe680", .7); }
    ctx.globalAlpha = show; ctx.fillStyle = "#ffffff"; ctx.fillRect(Math.round(cubo[0]) - .5, Math.round(cubo[1] - r * .5), 1, Math.max(1, Math.round(r)));
    oval(ctx, cubo[0], cubo[1], .9, .9, "#ffffff");
    ctx.restore();
  }
  line(ctx, [[4, -17.5], a], "#e2b083", 2.4); oval(ctx, a[0], a[1], 1.5, 1.5, "#e2b083");
}

"use strict";
// =========================================================
// Aldeia CC — V161/V162: QUINTETO DO CUBO (Compressores)
//
// Inspirado na técnica de compressão do velho mestre da Pedra (cubo de cristal com uma esfera
// de luz que desintegra o que está dentro e deixa um buraco recortado no chão), com a sucção de
// matéria de uma técnica gravitacional como referência para o buraco negro. Refeito do nosso jeito.
//
//   • 5 Compressores. Igual à onda: o ataque é do GRUPO — os cinco lançam UM cubo juntos.
//   • Alcance igual ao das raízes (6 casas). Recarga do grupo: 14 s.
//   • De cada mão sai um brilhinho; os cinco voam em arco e se encontram no inimigo.
//   • V162 — o poder EVOLUI em etapas:
//       1) CHOQUE: clarão e o quadrado nasce de linhas douradas elétricas, girando cada vez mais rápido;
//       2) CRISTAL: as linhas viram cristal (faces de vidro, bordas com arco-íris) e acende a
//          ESFERA DE LUZ branca no centro, com matéria colorida girando dentro;
//       3) BURACO NEGRO (3,6 s): nasce um ponto escuro dentro da esfera, cresce, aparece o disco de
//          luz dobrando em volta da sombra; o chão racha em 3 pontos, PEDAÇOS DO CHÃO e pedras são
//          arrancados e fazem curvas até sumir no núcleo; a poeira gira junto. Quem ENCOSTA no
//          núcleo (o do choque e quem estiver colado nele) é SUGADO e SOME — sem deixar corpo;
//       4) COMPRESSÃO: o núcleo contrai, o cubo esmaga, clarão — e fica um BURACO quadrado
//          recortado no chão (dura 2,5 min). Quem mais o quadrado pegou leva 50% da vida máxima.
//   O cubo infla e desinfla 3 vezes do cristal até a compressão. Prédios não são afetados.
// =========================================================
const CUBO = {
  recarga: 14, prepara: .3, velFaisca: 8.5,
  flash: .15, forma: .45, cristal: .55, buraco: 3.6, contrai: .55, explode: .6, some: .3,
  pulsos: 3,
  lado: 1.25,          // meia aresta do quadrado (2,5 casas)
  nucleo: .7,          // quem está a até 0,7 casa do centro "encosta" no núcleo e é sugado
  suga: 1.0,           // segundos depois do nascer do buraco negro em que os colados são sugados
  dano: .5,            // 50% da vida máxima de quem está na lateral
  buracoDura: 150, maxBuracos: 2, buracoSome: 1.6   // V169: no máximo 2 buracos; o 3º faz o mais antigo desvanecer (o chão volta)
};

const Compressao = (() => {
  const vitimas = v => [...v.units, ...v.workers, ...(v.rival?.workers || []), ...(v.gnomes?.workers || []), ...(v.gnomes2?.workers || [])];
  const evs = v => (v.eventosCubo || (v.eventosCubo = []));
  function evento(v, e) { const l = evs(v); l.push(Object.assign({ t: v.time }, e)); if (l.length > 60) l.splice(0, l.length - 60); }
  let proxId = 1;
  function membros(v, u) { return (u.squad?.members || [u]).filter(m => v.isAlive(m) && m.type === "compressor"); }

  function lancar(v, u, alvo) {
    const sq = u.squad || u, t = v.time;
    if (t < (sq._cuboPronto || 0)) { u.cooldown = sq._cuboPronto - t + .02; u.anim = 9; return false; }
    const g = membros(v, u); if (!g.length) return false;
    const cx = g.reduce((s, m) => s + m.x, 0) / g.length, cy = g.reduce((s, m) => s + m.y, 0) / g.length, dist = Math.hypot(alvo.x - cx, alvo.y - cy);
    const c = { id: proxId++, t0: t, chega: t + CUBO.prepara + dist / CUBO.velFaisca, alvo, x: alvo.x, y: alvo.y, team: u.team, quem: g.slice(),
      origens: g.map(m => ({ x: m.x, y: m.y, face: (alvo.x - m.x) - (alvo.y - m.y) > 0 ? 1 : -1, seed: Math.random() * 6.28 })), presos: new Set(), sumidos: [], fim: false, seed: Math.random() * 1000 };
    (v.cubos || (v.cubos = [])).push(c);
    sq._cuboPronto = t + CUBO.recarga;
    for (const m of g) { m.cooldown = CUBO.recarga; m.anim = 0; m._lancouCubo = t; const ax = alvo.x - m.x, ay = alvo.y - m.y; if (Math.abs(ax - ay) > .02) m.face = ax - ay > 0 ? 1 : -1; }
    v.sound?.("cuboLanca", cx, cy);
    return true;
  }
  function marcos(c) {
    const a = c.chega, f = a + CUBO.flash, fo = f + CUBO.forma, cr = fo + CUBO.cristal, bn = cr, p = bn + CUBO.buraco - CUBO.contrai, co = bn + CUBO.buraco, ex = co + CUBO.explode;
    return { a, f, fo, cr, bn, p, co, ex, fim: ex + CUBO.some };
  }
  const ease = k => k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
  function estado(c, t) {
    const m = marcos(c);
    if (t < m.a) return { fase: "voa", k: Math.max(0, (t - c.t0) / (m.a - c.t0)), escala: 0, luz: 0, tb: -1 };
    if (t < m.f) { const k = (t - m.a) / CUBO.flash; return { fase: "choque", k, escala: .15 * k, luz: 1.4 - .4 * k, tb: -1 }; }
    if (t < m.fo) { const k = (t - m.f) / CUBO.forma; return { fase: "forma", k, escala: .15 + .85 * ease(k), luz: .8, tb: -1 }; }
    // do cristal até a compressão: infla e desinfla 3 vezes, cada vez mais forte
    const pulso = () => { const K = (t - m.fo) / (m.p - m.fo), o = Math.sin(K * CUBO.pulsos * Math.PI * 2); return { escala: 1 + o * (.08 + .12 * K), luz: .65 + .25 * Math.max(0, o) + .2 * K }; };
    if (t < m.cr) { const k = (t - m.fo) / CUBO.cristal; return Object.assign({ fase: "cristal", k, tb: -1 }, pulso()); }
    if (t < m.p) { const k = (t - m.bn) / (m.p - m.bn); return Object.assign({ fase: "buraco", k, tb: t - m.bn }, pulso()); }
    if (t < m.co) {
      const k = (t - m.p) / CUBO.contrai;
      const escala = k < .25 ? 1 + .25 * Math.sin(k / .25 * Math.PI / 2) : 1.25 * Math.pow(1 - (k - .25) / .75, 2.2) + .02;
      return { fase: "comprime", k, escala, luz: 1 + 1.2 * k, tb: t - m.bn };
    }
    if (t < m.ex) return { fase: "explode", k: (t - m.co) / CUBO.explode, escala: 0, luz: 0, tb: t - m.bn };
    if (t < m.fim) return { fase: "some", k: (t - m.ex) / CUBO.some, escala: 0, luz: 0, tb: t - m.bn };
    return { fase: "fim", k: 1, escala: 0, luz: 0, tb: t - m.bn };
  }
  const dentro = (c, u, folga = .25) => Math.max(Math.abs(u.x - c.x), Math.abs(u.y - c.y)) <= CUBO.lado + folga;
  // morre e SOME: sem corpo no chão nem jorro de sangue (foi sugado pelo núcleo)
  function sumir(v, u, dono) {
    const nc = v.corpses?.length ?? 0, nf = v.fx.length, info = { x: u.x, y: u.y, team: u.team, type: u.isWorker ? "aldeao" : u.type };
    v.damage(u, u.hp + 9999, dono, 0);
    if (v.corpses && v.corpses.length > nc) v.corpses.splice(nc);
    for (let i = v.fx.length - 1; i >= nf; i--) if (v.fx[i].kind === "death" || v.fx[i].kind === "hit") v.fx.splice(i, 1);
    u._sumiu = true;
    return info;
  }

  function passo(v) {
    const t = v.time;
    for (const c of v.cubos || []) {
      const e = estado(c, t), m = marcos(c);
      if (e.fase === "fim") { c.fim = true; continue; }
      if (e.fase === "voa") { if (v.isAlive(c.alvo)) { c.x = c.alvo.x; c.y = c.alvo.y; } continue; }
      if (!c.chocou) {
        c.chocou = true; evento(v, { tipo: "choque", id: c.id, x: c.x, y: c.y });
        v.sound?.("cuboChoque", c.x, c.y); v.sound?.("raioCorrente", c.x, c.y, null, { gain: .45 });
      }
      const dono = c.quem.find(q => v.isAlive(q)) || null;
      if (e.fase === "choque" || e.fase === "forma" || e.fase === "cristal" || e.fase === "buraco" || e.fase === "comprime") {
        const probe = { team: c.team };
        for (const u of vitimas(v)) {
          if (!v.isAlive(u) || u.isBuilding || !v.hostileTo(probe, u)) continue;
          if (!c.presos.has(u) && !dentro(c, u)) continue;
          if (!c.presos.has(u)) c.presos.add(u);
          // colado no núcleo: vai sendo puxado para o centro
          if (e.tb >= 0 && (u === c.alvo || Math.hypot(u.x - c.x, u.y - c.y) <= CUBO.nucleo)) {
            const px = u.x + (c.x - u.x) * .08, py = u.y + (c.y - u.y) * .08;
            if (!v.blocked(Math.floor(px), Math.floor(py))) { u.x = px; u.y = py; }
          }
          u._rooted = Math.max(u._rooted || 0, t + .15); u.cooldown = Math.max(u.cooldown || 0, .2);
          u.vx = u.vy = 0; u.pending = false; u.pendingThrow = null; u._noCubo = t + .1;
        }
        if (e.fase === "cristal" && !c.zumbiu) { c.zumbiu = true; v.sound?.("cuboZumbido", c.x, c.y); }
        if (e.fase === "buraco" && !c.rugiu && e.tb >= .4) { c.rugiu = true; v.sound?.("cuboSuga", c.x, c.y); v.sound?.("crack", c.x, c.y, null, { gain: .6 }); }
      }
      // o buraco negro suga quem encosta no núcleo: some sem deixar corpo
      if (!c.sugou && e.tb >= CUBO.suga) {
        c.sugou = true;
        for (const u of c.presos) {
          if (!v.isAlive(u)) continue;
          if (u === c.alvo || Math.hypot(u.x - c.x, u.y - c.y) <= CUBO.nucleo) c.sumidos.push(sumir(v, u, dono));
        }
        if (c.sumidos.length) { evento(v, { tipo: "sugou", id: c.id, x: c.x, y: c.y, quem: c.sumidos }); v.sound?.("rockHit", c.x, c.y, null, { gain: .5 }); }
      }
      // compressão: quem sobrou no quadrado leva 50% da vida máxima; fica o buraco no chão
      if (!c.comprimiu && t >= m.co) {
        c.comprimiu = true;
        for (const u of c.presos) {
          if (!v.isAlive(u)) continue;
          if (u === c.alvo) { c.sumidos.push(sumir(v, u, dono)); continue; }   // (se o do choque ainda estiver aqui)
          v.damage(u, Math.max(1, Math.ceil((u.maxHp || u.hp) * CUBO.dano)), dono, 0);
        }
        novoBuraco(v, { id: c.id, x: c.x, y: c.y, t0: t, seed: c.seed, lado: CUBO.lado * .92 }, t);
        evento(v, { tipo: "implode", id: c.id, x: c.x, y: c.y });
        v.sound?.("cuboImplode", c.x, c.y); v.sound?.("raioCai", c.x, c.y, null, { gain: .5 });
      }
    }
    // ninguém fica em pé dentro do buraco: quem está na boca é empurrado para a borda mais perto
    for (const b of v.buracosCubo || []) {
      if (b.saindo != null) continue;   // desvanecendo: já é chão de novo
      const L = b.lado + .3;
      for (const u of vitimas(v)) {
        if (!v.isAlive(u) || u.isBuilding) continue;
        const dx = u.x - b.x, dy = u.y - b.y;
        if (Math.abs(dx) >= L || Math.abs(dy) >= L) continue;
        const opc = [[b.x + (dx >= 0 ? L : -L), u.y, L - Math.abs(dx)], [u.x, b.y + (dy >= 0 ? L : -L), L - Math.abs(dy)], [b.x + (dx >= 0 ? -L : L), u.y, L + Math.abs(dx)], [u.x, b.y + (dy >= 0 ? -L : L), L + Math.abs(dy)]].sort((a, q) => a[2] - q[2]);
        const ok = opc.find(([x, y]) => !v.blocked(Math.floor(x), Math.floor(y)));
        if (ok) { u.x = ok[0]; u.y = ok[1]; }
      }
    }
    if (v.cubos?.length) v.cubos = v.cubos.filter(c => !c.fim);
    if (v.buracosCubo?.length) v.buracosCubo = v.buracosCubo.filter(b => t - b.t0 < CUBO.buracoDura && (b.saindo == null || t - b.saindo < CUBO.buracoSome));
  }
  // V169: só ficam 2 buracos; o 3º faz o mais antigo desvanecer devagar e o chão voltar ao normal
  function novoBuraco(v, b, t) {
    const bs = v.buracosCubo || (v.buracosCubo = []);
    bs.push(b);
    const firmes = bs.filter(x => x.saindo == null);
    for (let i = 0; i < firmes.length - CUBO.maxBuracos; i++) firmes[i].saindo = t;
    return b;
  }
  return { lancar, estado, marcos, passo, membros, dentro, novoBuraco };
})();

Ganchos.camada(Village.prototype, "update", "compressao:passo", update => function (dt) {
  const out = update.call(this, dt);
  if (this.world) return out;
  if (this.cubos?.length || this.buracosCubo?.length) Compressao.passo(this);
  return out;
});

if (typeof SOUNDS !== "undefined") {
  Object.assign(SOUNDS, {
    cuboLanca: (e, o, t) => { e.tone(o, t, { f0: 420, f1: 1400, dur: .35, a: .02, peak: .18 }); e.noise(o, t, { dur: .3, filter: "bandpass", f0: 2400, f1: 5200, Q: 2, a: .02, peak: .12 }); return .45; },
    cuboChoque: (e, o, t) => { e.noise(o, t, { dur: .25, filter: "highpass", f0: 2600, f1: 1200, a: .005, peak: .45 }); e.tone(o, t, { f0: 1800, f1: 600, dur: .2, a: .005, peak: .2 }); return .35; },
    cuboZumbido: (e, o, t) => {
      e.tone(o, t, { f0: 880, f1: 1320, dur: .5, a: .05, peak: .1 });                      // o cristal cantando
      for (let i = 0; i < 3; i++) e.tone(o, t, { f0: 110 + i * 40, f1: 160 + i * 60, dur: .62, a: .2, peak: .14, delay: .4 + i * .63 });
      return 2.4;
    },
    cuboSuga: (e, o, t) => {
      // ronco grave do buraco negro + chiado de vento sendo puxado
      e.tone(o, t, { f0: 48, f1: 36, dur: 2.6, a: .4, peak: .4 });
      e.noise(o, t, { dur: 2.6, filter: "bandpass", f0: 300, f1: 1400, Q: .8, a: .6, peak: .22 });
      for (let i = 0; i < 6; i++) e.noise(o, t, { dur: .08, filter: "lowpass", f0: 900, peak: .25, brown: true, delay: .15 + i * .38 });   // pedras arrancando
      return 2.8;
    },
    cuboImplode: (e, o, t) => {
      e.tone(o, t, { f0: 900, f1: 60, dur: .45, a: .005, peak: .32 });
      e.noise(o, t, { dur: .9, filter: "lowpass", f0: 1400, f1: 120, a: .01, peak: .55, brown: true, delay: .12 });
      e.tone(o, t, { f0: 55, f1: 32, dur: .8, a: .02, peak: .35, delay: .1 });
      return 1.2;
    }
  });
  if (typeof SOUND_RULES !== "undefined") Object.assign(SOUND_RULES, { cuboLanca: { gap: .3, max: 2 }, cuboChoque: { gap: .2, max: 2 }, cuboZumbido: { gap: .5, max: 2 }, cuboSuga: { gap: .5, max: 2 }, cuboImplode: { gap: .3, max: 2 } });
}

// =================================================================== visual
const CompressaoVisual = (() => {
  const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), clamp01 = k => Math.max(0, Math.min(1, k));
  const ease3 = k => k * k * (3 - 2 * k), easeOut = k => 1 - (1 - k) * (1 - k);
  const parts = [], vis = new Map();
  let cena = null, relogio = null, vistos = 0, evRef = null;
  function p(o) { if (parts.length < 900) parts.push(Object.assign({ vx: 0, vy: 0, g: 0, vida: 0, dur: 1, tam: 2, tipo: "faisca", cor: "#ffd84a" }, o)); }
  // medidas em pixels do mapa (a câmera aplica o zoom)
  const ALT = 30;                                    // altura do cubo por casa de aresta
  const HCUBO = 2 * CUBO.lado * ALT;                 // altura do cubo cheio (75 px)
  const ZC = HCUBO / 2 + 3;                          // altura do núcleo acima do chão
  const RN = HCUBO * .175;                           // raio máximo do núcleo preto (~13 px)
  const COR = { nucleo: "#050407", violeta: "#8c62bc", lilas: "#b892e6", quente: "#fff0c8", ardosia: ["#4f5761", "#646d78", "#7b8591"], terra: ["#5a4128", "#6b5236", "#7e6342"], grama: "#5f8a3a" };

  // ------------------------------------------------- estado visual de cada cubo (pedras, poeira, rachaduras)
  function gerar(c) {
    let sd = Math.floor(c.seed * 977) % 233280 + 11; const r = () => ((sd = (sd * 9301 + 49297) % 233280) / 233280), entre = (a, b) => a + (b - a) * r();
    const sentido = r() < .5 ? 1 : -1, pedras = [], poeira = [];
    const forma = n => { const v = []; for (let i = 0; i < n; i++) { const a = i / n * TAU + entre(-.25, .25); v.push([Math.cos(a) * entre(.7, 1.1), Math.sin(a) * entre(.6, 1)]); } return v; };
    const nova = (o) => pedras.push(Object.assign({ forma: forma(5 + (r() * 3 | 0)), rot0: entre(0, TAU), vrot: entre(-6, 6), giro: sentido * entre(70, 140) * Math.PI / 180, sobe: entre(.18, .3) }, o));
    // 1ª leva (0,4–1,0 s): pedaços do PRÓPRIO CHÃO de dentro do quadrado — sobem quase na vertical
    for (let i = 0; i < 7; i++) { const d = entre(.4, 1); nova({ tipo: "chao", dx: entre(-1.05, 1.05), dy: entre(-1.05, 1.05), tam: entre(4.5, 7.5), delay: d, alt: entre(16, 26), viagem: entre(.9, 1.3) }); }
    // 2ª leva (1,0–2,0 s): fragmentos de pedra da volta, fazendo curva e acelerando
    for (let i = 0; i < 12; i++) { const a = entre(0, TAU), rr = entre(1.2, 2.3); nova({ tipo: "pedra", dx: Math.cos(a) * rr, dy: Math.sin(a) * rr, tam: entre(1.5, 3.8), delay: entre(1, 2), alt: entre(8, 16), viagem: entre(.7, 1.1) }); }
    // última leva (2,2–2,45 s): pedras grandes, no terço de baixo e nas laterais, chegando antes da compressão
    for (let i = 0; i < 6; i++) { const a = (i % 2 ? .25 : .75) * Math.PI + entre(-.6, .6) + (i < 3 ? 0 : Math.PI * .5), rr = entre(1.4, 2.4), d = entre(2.2, 2.45), sb = entre(.18, .26); nova({ tipo: i % 2 ? "chao" : "pedra", dx: Math.cos(a) * rr, dy: Math.sin(a) * rr, tam: entre(5, 8), delay: d, sobe: sb, alt: entre(10, 20), viagem: Math.min(1.3, 3.02 - d - sb) }); }
    // poeira: desliza no chão e gira mais (o redemoinho)
    for (let i = 0; i < 14; i++) { const a = entre(0, TAU), rr = entre(1, 2.6); poeira.push({ dx: Math.cos(a) * rr, dy: Math.sin(a) * rr, tam: entre(5, 10), delay: entre(0, 2.5), sobe: entre(.25, .5), alt: entre(2, 6), viagem: entre(1, 1.6), giro: sentido * entre(140, 240) * Math.PI / 180, cor: r() < .5 ? "#a89a7a" : "#8a7d62" }); }
    // rachaduras: 3 pontos em volta, um depois do outro (80–120 ms)
    const rachas = [0, 1, 2].map(i => { const a = i / 3 * TAU + entre(-.4, .4), rr = entre(1, 1.4), galhos = []; for (let g = 0; g < 4; g++) { const pts = []; let x = 0, y = 0; const aa = a + Math.PI + entre(-1, 1); for (let s = 0; s < 4; s++) { const an = aa + entre(-.6, .6); x += Math.cos(an) * entre(.15, .3); y += Math.sin(an) * entre(.15, .3); pts.push([x, y]); } galhos.push(pts); } return { x: Math.cos(a) * rr, y: Math.sin(a) * rr, t: .4 + i * entre(.08, .12), galhos }; });
    return { pedras, poeira, rachas };
  }
  function estadoVisual(c) { let s = vis.get(c.id); if (!s) { s = Object.assign({ ang: Math.random() * TAU, giro: 0 }, gerar(c)); vis.set(c.id, s); } return s; }

  // posição de uma pedra/poeira no tempo do buraco negro (tb): sobe, depois espirala até o núcleo
  function trajeto(c, q, tb, C) {
    if (tb < q.delay) return null;
    const [gx, gy] = project(c.x + q.dx, c.y + q.dy), s = (tb - q.delay) / q.sobe;
    const treme = s < 1 ? Math.sin(tb * 70 + q.delay * 30) * .8 : 0;
    const fimSubida = [gx, gy - q.alt];
    if (s < 1) return { x: gx + treme, y: gy - q.alt * easeOut(s), p: 0, esc: 1 };
    const p = (tb - q.delay - q.sobe) / q.viagem; if (p >= 1) return null;
    const ox = fimSubida[0] - C[0], oy = (fimSubida[1] - C[1]) / .8, r0 = Math.hypot(ox, oy), a0 = Math.atan2(oy, ox), rf = .85 * RN;
    const r = r0 + (rf - r0) * Math.pow(p, 1.7), a = a0 + q.giro * Math.pow(p, 1.4);
    return { x: C[0] + Math.cos(a) * r, y: C[1] + Math.sin(a) * r * .8, p, esc: 1 - .45 * p };
  }
  // raio do núcleo preto ao longo dos 3,6 s
  function raioNucleo(tb) {
    if (tb < 0) return 0;
    if (tb < .4) return RN * (20 / 72) * ease3(tb / .4);
    if (tb < 1) return RN * (20 / 72 + (1 - 20 / 72) * ease3((tb - .4) / .6));
    const pc = CUBO.buraco - CUBO.contrai;
    if (tb < pc) return RN * (1 + .04 * Math.sin(tb * 9));
    if (tb < CUBO.buraco) return RN * Math.pow(1 - (tb - pc) / CUBO.contrai, 2);
    return 0;
  }
  // força do disco e da distorção (máximo de 1,0 a 2,2 s)
  function forcaDisco(tb) { if (tb < .4) return 0; if (tb < 1) return (tb - .4) / .6; const pc = CUBO.buraco - CUBO.contrai; if (tb < pc) return 1; return Math.max(0, 1 - (tb - pc) / CUBO.contrai); }

  // ------------------------------------------------- geometria do cubo
  function cantos(c, escala, ang) {
    const L = CUBO.lado * escala, H = 2 * L * ALT, base = 3 + 2 * Math.sin(cena.time * 3 + c.id) * (escala > .2 ? 1 : 0), cb = [], ct = [];
    for (let i = 0; i < 4; i++) {
      const a = ang + Math.PI / 4 + i * Math.PI / 2, r = L * Math.SQRT2, wx = c.x + Math.cos(a) * r, wy = c.y + Math.sin(a) * r;
      cb.push({ w: [wx, wy], s: project(wx, wy, base) }); ct.push({ w: [wx, wy], s: project(wx, wy, base + H) });
    }
    return { cb, ct, H, base };
  }
  function arestas(g) { const l = []; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; l.push([g.cb[i], g.cb[j]]); l.push([g.ct[i], g.ct[j]]); l.push([g.cb[i], g.ct[i]]); } return l; }
  // aresta: dourada elétrica (nascendo) → cristal (branca com franja de arco-íris)
  function aresta(ctx, a, b, alfa, cristal, largura = 1) {
    if (alfa <= .01) return;
    const N = 6, pts = [a], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, tremor = 2.2 * (1 - cristal) + .3;
    for (let i = 1; i < N; i++) { const k = i / N, j = (Math.random() - .5) * tremor; pts.push([a[0] + dx * k + nx * j, a[1] + dy * k + ny * j]); }
    pts.push(b);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.globalCompositeOperation = "lighter";
    const ouro = 1 - cristal;
    if (ouro > .02) {
      ctx.globalAlpha = .13 * alfa * ouro; line(ctx, [a, b], "#ff9a00", 10 * largura);
      ctx.globalAlpha = .3 * alfa * ouro; line(ctx, pts, "#ffc21f", 4.2 * largura);
      ctx.globalAlpha = .55 * alfa * ouro; line(ctx, pts, "#ffe066", 2 * largura);
    }
    if (cristal > .02) {
      // brilho branco-azulado largo e a franja prismática (ciano de um lado, magenta do outro)
      ctx.globalAlpha = .12 * alfa * cristal; line(ctx, [a, b], "#cfefff", 9 * largura);
      ctx.globalAlpha = .35 * alfa * cristal; line(ctx, [[a[0] + nx * 1.2, a[1] + ny * 1.2], [b[0] + nx * 1.2, b[1] + ny * 1.2]], "#6fe8ff", 1.2);
      ctx.globalAlpha = .28 * alfa * cristal; line(ctx, [[a[0] - nx * 1.2, a[1] - ny * 1.2], [b[0] - nx * 1.2, b[1] - ny * 1.2]], "#ff8ae0", 1.1);
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = .95 * alfa; line(ctx, cristal > .5 ? [a, b] : pts, cristal > .5 ? "#ffffff" : "#fffbe2", 1.1 * largura);
  }
  function fantasmas(st) { const v = Math.min(1, st.giro / 30); return v < .15 ? [[0, 1]] : [[0, 1], [-.22 * v, .45 * v], [-.44 * v, .22 * v], [-.66 * v, .1 * v]]; }
  function cristalDe(e) { return e.fase === "forma" || e.fase === "choque" ? 0 : e.fase === "cristal" ? ease3(e.k) : 1; }

  function desenharArestas(ctx, c, frente) {
    const t = cena.time, e = Compressao.estado(c, t); if (e.escala <= .02) return;
    const st = estadoVisual(c), centro = c.x + c.y, cr = cristalDe(e);
    ctx.save();
    for (const [da, al] of fantasmas(st)) {
      const g = cantos(c, e.escala, st.ang + da);
      if (!frente && da === 0) {
        // faces de vidro: douradas fraquinhas no começo, cristal branco-azulado depois
        ctx.globalCompositeOperation = "lighter";
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4; ctx.globalAlpha = (.07 - .03 * cr) * Math.min(1.3, e.luz);
          ctx.beginPath(); ctx.moveTo(...g.cb[i].s); ctx.lineTo(...g.cb[j].s); ctx.lineTo(...g.ct[j].s); ctx.lineTo(...g.ct[i].s); ctx.closePath(); ctx.fillStyle = cr > .5 ? "#bfe8ff" : "#ffcf3a"; ctx.fill();
        }
        ctx.globalAlpha = (.1 - .04 * cr) * e.luz; ctx.beginPath(); g.ct.forEach((q, i) => i ? ctx.lineTo(...q.s) : ctx.moveTo(...q.s)); ctx.closePath(); ctx.fillStyle = cr > .5 ? "#eaf8ff" : "#fff0a0"; ctx.fill();
        ctx.globalCompositeOperation = "source-over";
      }
      for (const [a, b] of arestas(g)) {
        const meio = (a.w[0] + b.w[0] + a.w[1] + b.w[1]) / 2, eFrente = meio >= centro - .001;
        if (eFrente !== frente) continue;
        aresta(ctx, a.s, b.s, al * Math.min(1, .55 + .45 * e.luz), cr, e.fase === "comprime" ? 1 + e.k * .6 : 1);
      }
    }
    if (frente) {
      const g = cantos(c, e.escala, st.ang);
      // reflexos diagonais no vidro (só no cristal)
      if (cr > .3) {
        ctx.globalCompositeOperation = "lighter";
        for (let i = 0; i < 2; i++) {
          const f = (i + 2) % 4, j = (f + 1) % 4, k1 = .25 + i * .3, A = g.cb[f].s, B = g.ct[j].s, D = g.ct[f].s;
          ctx.globalAlpha = .18 * cr; line(ctx, [[A[0] + (D[0] - A[0]) * k1, A[1] + (D[1] - A[1]) * k1], [A[0] + (B[0] - A[0]) * (k1 + .2), A[1] + (B[1] - A[1]) * (k1 + .2)]], "#ffffff", 2.4);
        }
        ctx.globalCompositeOperation = "source-over";
      }
      ctx.globalCompositeOperation = "lighter";
      for (const q of [...g.cb, ...g.ct]) { ctx.globalAlpha = .45 * e.luz; oval(ctx, q.s[0], q.s[1], 3.2, 3.2, cr > .5 ? "#9fe8ff" : "#ffd84a"); ctx.globalAlpha = .95; oval(ctx, q.s[0], q.s[1], 1.2, 1.2, "#ffffff"); }
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.restore();
  }

  // ------------------------------------------------- o centro: esfera de luz → buraco negro (com pedras sendo sugadas)
  function lente(ctx, cx, cy, R, desvio) {
    // distorção do cenário: o pedaço da tela em volta do núcleo é ampliado um pouco (a luz "dobra")
    if (!ctx.getTransform || !ctx.canvas || !(ctx.canvas.width > 0) || R < 4 || desvio < .3) return;
    try {
      const m = ctx.getTransform(), sx = m.a * cx + m.c * cy + m.e, sy = m.b * cx + m.d * cy + m.f, esc = Math.hypot(m.a, m.b), RR = R * esc, z = 1 + desvio / R;
      if (sx < -RR || sy < -RR || sx > ctx.canvas.width + RR || sy > ctx.canvas.height + RR) return;
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.beginPath(); ctx.arc(sx, sy, RR, 0, TAU); ctx.clip();
      ctx.globalAlpha = .9; ctx.drawImage(ctx.canvas, sx - RR / z, sy - RR / z, 2 * RR / z, 2 * RR / z, sx - RR, sy - RR, 2 * RR, 2 * RR);
      ctx.restore();
    } catch (e) { /* sem distorção se o navegador não deixar */ }
  }
  function esferaLuz(ctx, cx, cy, r, a, t, id) {
    // esfera branca com halo ciano e matéria colorida girando dentro (como nas referências)
    if (r < .5 || a <= .01) return;
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = .18 * a; oval(ctx, cx, cy, r * 3.2, r * 3.2, "#7fe0ff");
    ctx.globalAlpha = .35 * a; oval(ctx, cx, cy, r * 1.8, r * 1.8, "#cff6ff");
    ctx.globalAlpha = .95 * a; oval(ctx, cx, cy, r, r, "#f4fdff");
    const cores = ["#6fe8ff", "#ff8ae0", "#ffe066", "#8dff9a", "#a98cff"];
    for (let i = 0; i < 7; i++) { const an = t * (2 + i * .4) + i * 1.3 + id, rr = r * (.3 + .1 * (i % 4)); ctx.globalAlpha = .4 * a; ctx.beginPath(); ctx.arc(cx, cy, rr, an, an + 1.4); ctx.strokeStyle = cores[i % 5]; ctx.lineWidth = 1.2; ctx.stroke(); }
    ctx.globalAlpha = a; oval(ctx, cx - r * .3, cy - r * .35, r * .35, r * .25, "#ffffff");
    ctx.restore();
  }
  // disco inclinado (12°) em volta do núcleo: metade de trás, metade da frente; um lado mais claro
  function disco(ctx, cx, cy, R, I, t, tras) {
    if (I <= .01 || R < 1) return;
    const rx = R * 2.3, ry = R * .62, inc = -12 * Math.PI / 180, a0 = tras ? Math.PI : 0, a1 = tras ? TAU : Math.PI, N = 20;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(inc); ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < N; i++) {
      const u0 = a0 + (a1 - a0) * i / N, u1 = a0 + (a1 - a0) * (i + 1) / N, lado = .45 + .55 * (1 - Math.cos((u0 + u1) / 2)) / 2;   // esquerda mais clara
      const seg = [[Math.cos(u0) * rx, Math.sin(u0) * ry], [Math.cos(u1) * rx, Math.sin(u1) * ry]];
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = .55 * I; line(ctx, seg, "#3a2458", 4.5);   // contorno escuro: o disco aparece até no chão claro
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = .16 * I * lado; line(ctx, seg, COR.violeta, 7);
      ctx.globalAlpha = .7 * I * lado; line(ctx, seg, COR.lilas, 3);
      ctx.globalAlpha = .85 * I * lado; line(ctx, seg, COR.quente, 1.1);
    }
    // pontos quentes correndo no disco
    for (let i = 0; i < 4; i++) { const u = ((t * 2.2 + i / 4) % 1) * TAU; if ((u > Math.PI) !== tras) continue; ctx.globalAlpha = .9 * I; oval(ctx, Math.cos(u) * rx, Math.sin(u) * ry, 1.4, 1, "#ffffff"); }
    ctx.restore();
  }
  function pedra(ctx, q, pos, tb) {
    const s = q.tam * pos.esc, rot = q.rot0 + q.vrot * Math.max(0, tb - q.delay), cs = Math.cos(rot), sn = Math.sin(rot);
    const pts = q.forma.map(([a, b]) => [pos.x + (a * cs - b * sn) * s, pos.y + (a * sn + b * cs) * s * .8]);
    const chao = q.tipo === "chao", cor = chao ? COR.terra : COR.ardosia;
    ctx.globalAlpha = 1;
    polygon(ctx, pts, cor[1], "#22252a", 1);
    // face de cima clara (ou a grama arrancada junto, nos pedaços de chão)
    const topo = pts.filter((_, i) => i % 2 === 0); if (topo.length > 2) polygon(ctx, topo.map(([x, y]) => [x - s * .15, y - s * .2]), chao ? COR.grama : cor[2]);
    ctx.fillStyle = cor[0]; ctx.fillRect(Math.round(pos.x), Math.round(pos.y + s * .2), Math.max(1, Math.round(s * .6)), 1);
  }
  function nucleo(ctx, c) {
    const t = cena.time, e = Compressao.estado(c, t), st = estadoVisual(c), tb = e.tb;
    if (e.escala <= .02 && e.fase !== "comprime") return;
    const [cx, cy] = project(c.x, c.y, 3 + ZC * Math.min(1, Math.max(.3, e.escala)));
    const cr = cristalDe(e);
    // esfera de luz: acende no cristal e vira o buraco negro no primeiro segundo
    const rEsf = (e.fase === "forma" ? 4 * e.k : 4 + 10 * cr) * (tb < 0 ? 1 : Math.max(0, 1 - tb / 1.1)) * Math.min(1.2, e.escala + .2);
    const aEsf = tb < 0 ? Math.min(1, .3 + cr) : Math.max(0, 1 - tb / 1);
    if (tb < 0) { esferaLuz(ctx, cx, cy, rEsf, aEsf, t, c.id); return; }
    const R = raioNucleo(tb), I = forcaDisco(tb), C = [cx, cy];
    lente(ctx, cx, cy, R * (115 / 36), 9 / 36 * R * I);
    // halo violeta (a luz sendo puxada)
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = .22 * I; oval(ctx, cx, cy, R * 3.4, R * 2.6, COR.violeta); ctx.restore();
    disco(ctx, cx, cy, R, I, t, true);
    // a faixa de trás do disco aparece ARQUEANDO por cima da sombra (a luz dobrando)
    if (I > .02) { ctx.save(); ctx.globalCompositeOperation = "lighter"; for (const [w, cor, al] of [[3.5, "#3a2458", .5], [5, COR.violeta, .25], [2.2, COR.lilas, .7], [1, COR.quente, .95]]) { ctx.globalCompositeOperation = cor === "#3a2458" ? "source-over" : "lighter"; ctx.globalAlpha = al * I; ctx.beginPath(); ctx.ellipse(cx, cy - R * .1, R * 1.35, R * 1.25, 0, Math.PI * 1.08, Math.PI * 1.92); ctx.strokeStyle = cor; ctx.lineWidth = w; ctx.stroke(); } ctx.restore(); }
    // pedras e poeira sendo sugadas (por trás da máscara preta quando chegam no núcleo)
    for (const q of st.poeira) { const pos = trajeto(c, q, tb, C); if (!pos) continue; ctx.globalAlpha = .35 * (1 - pos.p) * Math.min(1, (tb - q.delay) * 3); oval(ctx, pos.x, pos.y, q.tam * pos.esc, q.tam * pos.esc * .6, q.cor); }
    for (const q of st.pedras) { const pos = trajeto(c, q, tb, C); if (pos) pedra(ctx, q, pos, tb); }
    esferaLuz(ctx, cx, cy, rEsf, aEsf, t, c.id);
    if (R > .5) {
      // a sombra preta e o anel de fótons (mais claro de um lado)
      ctx.globalAlpha = 1; oval(ctx, cx, cy, R, R, COR.nucleo);
      ctx.save(); ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 16; i++) { const a0 = i / 16 * TAU, lado = .35 + .65 * (1 + Math.cos(a0 + Math.PI * .8)) / 2; ctx.globalAlpha = Math.min(1, .3 + .7 * I) * lado; ctx.beginPath(); ctx.arc(cx, cy, R + .8, a0, a0 + TAU / 16 + .02); ctx.strokeStyle = lado > .7 ? COR.quente : COR.lilas; ctx.lineWidth = 1.4 + 1.6 * I; ctx.stroke(); }
      ctx.restore();
    }
    // a faixa da frente atravessa a parte de baixo da sombra
    disco(ctx, cx, cy, R, I, t, false);
  }

  // ------------------------------------------------- chão: luz, rachaduras, o chão se desfazendo e o buraco
  function quadrado(x, y, L, ang = 0) { const pts = []; for (let i = 0; i < 4; i++) { const a = ang + Math.PI / 4 + i * Math.PI / 2; pts.push(project(x + Math.cos(a) * L * Math.SQRT2, y + Math.sin(a) * L * Math.SQRT2)); } return pts; }
  function poly(ctx, pts, fill) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); }
  // o BURACO recortado no chão: paredes de terra em camadas, fundo escuro, borda quebrada e entulho
  function buraco(ctx, b, abre = 1, alfa = 1) {
    if (abre <= .01 || alfa <= .01) return;
    const L = b.lado * abre, fundo = 26 * abre, [cx, cy] = project(b.x, b.y);
    const W = project(b.x - L, b.y + L), N = project(b.x - L, b.y - L), E = project(b.x + L, b.y - L), S = project(b.x + L, b.y + L);
    const desce = q => [q[0], q[1] + fundo];
    ctx.save(); ctx.globalAlpha = alfa;
    // sombra/chão pisado em volta
    ctx.globalAlpha = .3 * alfa; poly(ctx, quadrado(b.x, b.y, L * 1.06), "#4a3a22");   // terra pisada fininha na beira (sem halo borrado)
    ctx.globalAlpha = alfa;
    // tudo de dentro do buraco é recortado pela BOCA (o losango da borda): as paredes não vazam para fora
    ctx.save(); ctx.beginPath(); ctx.moveTo(...W); ctx.lineTo(...N); ctx.lineTo(...E); ctx.lineTo(...S); ctx.closePath(); ctx.clip();
    // fundo (lá embaixo, deslocado pela profundidade)
    poly(ctx, [W, N, E, S], "#0c0905"); poly(ctx, [desce(W), desce(N), desce(E), desce(S)], "#1a140c");
    // paredes de trás (as que dá para ver por dentro), em faixas: raiz/grama, terra, terra escura, pedra
    const faixas = [[0, .14, "#3d2b18"], [.14, .45, "#6b5236"], [.45, .75, "#55402a"], [.75, 1, "#4a4e55"]];
    for (const [A, B] of [[W, N], [N, E]]) {
      for (const [k0, k1, cor] of faixas) poly(ctx, [[A[0], A[1] + fundo * k0], [B[0], B[1] + fundo * k0], [B[0], B[1] + fundo * k1], [A[0], A[1] + fundo * k1]], cor);
      // marcas das camadas e pedrinhas na parede
      ctx.globalAlpha = .5 * alfa; for (let i = 1; i < 4; i++) { const k = i * .25 + (Math.sin(b.seed + i) * .03); line(ctx, [[A[0], A[1] + fundo * k], [B[0], B[1] + fundo * k]], "#2a1d10", .6); }
      ctx.globalAlpha = alfa;
    }
    // a parede da esquerda é mais escura (sombra)
    ctx.globalAlpha = .35 * alfa; poly(ctx, [W, N, desce(N), desce(W)], "#000000"); ctx.globalAlpha = alfa;
    // sombra das paredes no fundo
    const gr = ctx.createLinearGradient(N[0], N[1] + fundo, cx, cy + fundo); gr.addColorStop(0, "rgba(0,0,0,.6)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    poly(ctx, [desce(W), desce(N), desce(E), S, W], gr);
    // brilho que sobrou no fundo (resto da energia) — some nos primeiros segundos
    const resto = Math.max(0, 1 - (cena.time - b.t0) / 6);
    if (resto > 0) { ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = .4 * resto * alfa; oval(ctx, cx, cy + fundo * .6, 12, 5, COR.violeta); ctx.globalAlpha = .6 * resto * alfa; line(ctx, [W, N, E, S, W], "#cfefff", 1); ctx.restore(); }
    ctx.restore();
    // borda: corte reto, com lascas e grama arrancada na boca
    ctx.globalAlpha = alfa; line(ctx, [W, N, E], "#2a1d10", 1.2); line(ctx, [E, S, W], "#8a7a5a", 1.3);
    let sd = Math.floor(b.seed * 31) % 233280 + 3; const r = () => ((sd = (sd * 9301 + 49297) % 233280) / 233280);
    for (let i = 0; i < 14; i++) {
      const lado = [[W, N], [N, E], [E, S], [S, W]][i % 4], k = r(), x = lado[0][0] + (lado[1][0] - lado[0][0]) * k, y = lado[0][1] + (lado[1][1] - lado[0][1]) * k, fora = 2 + r() * 6;
      const ox = (x - cx) / (Math.hypot(x - cx, y - cy) || 1) * fora, oy = (y - cy) / (Math.hypot(x - cx, y - cy) || 1) * fora * .6;
      ctx.fillStyle = i % 3 ? "#6b6f75" : "#7e6342"; ctx.fillRect(Math.round(x + ox), Math.round(y + oy), 2 + (r() * 2 | 0), 1 + (r() * 2 | 0));
      if (i % 4 === 0) { ctx.fillStyle = COR.grama; ctx.fillRect(Math.round(x + ox * 1.4), Math.round(y + oy * 1.4) - 1, 1, 2); }
    }
    ctx.restore();
  }
  function chao(ctx, c) {
    const t = cena.time, e = Compressao.estado(c, t), st = estadoVisual(c), [x, y] = project(c.x, c.y), tb = e.tb, cr = cristalDe(e);
    ctx.save();
    if (e.escala > .02) {
      // poça de luz: dourada → branco-azulada → violeta no buraco negro
      ctx.globalCompositeOperation = "lighter";
      const r = 90 * e.escala, gr = ctx.createRadialGradient(x, y, 0, x, y, r), I = tb >= 0 ? forcaDisco(tb) : 0;
      const c0 = I > .3 ? "200,160,255" : cr > .5 ? "220,245,255" : "255,240,170", c1 = I > .3 ? "140,98,188" : cr > .5 ? "120,210,255" : "255,190,40";
      gr.addColorStop(0, "rgba(" + c0 + "," + (.32 * Math.min(1.4, e.luz)) + ")"); gr.addColorStop(.5, "rgba(" + c1 + "," + (.14 * e.luz) + ")"); gr.addColorStop(1, "rgba(" + c1 + ",0)");
      ctx.globalAlpha = 1; ctx.save(); ctx.translate(x, y); ctx.scale(1, .5); ctx.translate(-x, -y); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore();
      const fixo = quadrado(c.x, c.y, CUBO.lado * Math.min(1, e.escala));
      ctx.globalAlpha = .2 * e.luz; poly(ctx, fixo, cr > .5 ? "#bfe8ff" : "#ffcf3a");
      ctx.globalAlpha = .7 * e.luz; line(ctx, [...fixo, fixo[0]], cr > .5 ? "#e8f8ff" : "#ffe680", 1.4);
      ctx.globalCompositeOperation = "source-over";
    }
    if (tb >= 0) {
      // rachaduras: três pontos, um depois do outro
      for (const rc of st.rachas) {
        const k = clamp01((tb - rc.t) / .35); if (k <= 0) continue;
        const some = e.fase === "explode" || e.fase === "some" ? 1 - (e.fase === "some" ? e.k : 0) : 1;
        for (const g of rc.galhos) {
          const n = Math.max(1, Math.ceil(g.length * k)), pts = [project(c.x + rc.x, c.y + rc.y), ...g.slice(0, n).map(([a, b]) => project(c.x + rc.x + a, c.y + rc.y + b))];
          ctx.globalAlpha = .75 * some; line(ctx, pts, "#22170c", 1.6);
          ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = .5 * some * forcaDisco(tb); line(ctx, pts, COR.lilas, .7); ctx.globalCompositeOperation = "source-over";
        }
      }
      // o chão de dentro do quadrado se desfazendo: o buraco vai abrindo embaixo, do centro para a borda
      const abre = e.fase === "buraco" ? ease3(clamp01((tb - 1) / (CUBO.buraco - CUBO.contrai - 1))) * .9 : e.fase === "comprime" ? .9 + .1 * e.k : 1;
      if (abre > .01 && e.fase !== "explode" && e.fase !== "some") buraco(ctx, { x: c.x, y: c.y, lado: CUBO.lado * .92, seed: c.seed, t0: t }, abre, 1);
    }
    ctx.restore();
  }

  // ------------------------------------------------- por cima de tudo: brilhinhos, clarões
  function posFaisca(c, o, k) {
    const [hx, hy] = project(o.x + o.face * .25, o.y - o.face * .25, 22), [tx, ty] = project(c.x, c.y, 18);
    const mx = (hx + tx) / 2 + Math.cos(o.seed) * 26, my = Math.min(hy, ty) - 30 - Math.sin(o.seed) * 14, kk = ease3(k);
    return [(1 - kk) * (1 - kk) * hx + 2 * (1 - kk) * kk * mx + kk * kk * tx, (1 - kk) * (1 - kk) * hy + 2 * (1 - kk) * kk * my + kk * kk * ty];
  }
  function brilhoPonto(ctx, x, y, r, a, cor = "#9fe8ff") {
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = .18 * a; oval(ctx, x, y, r * 4, r * 4, "#5fc8ff");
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
        const k0 = clamp01((t - c.t0 - CUBO.prepara * .5) / (c.chega - c.t0 - CUBO.prepara * .5));
        for (const o of c.origens) {
          if (k0 <= 0) { const [hx, hy] = project(o.x + o.face * .25, o.y - o.face * .25, 22); brilhoPonto(ctx, hx, hy, 1.2 + (t - c.t0) * 5, .9); continue; }
          for (let r = 8; r >= 1; r--) { const kk = Math.max(0, k0 - r * .025), [px, py] = posFaisca(c, o, kk); brilhoPonto(ctx, px, py, 1.6 * (1 - r / 10), .5 * (1 - r / 9)); }
          const [px, py] = posFaisca(c, o, k0); brilhoPonto(ctx, px, py, 2.2 + Math.sin(t * 40 + o.seed) * .4, 1);
        }
        continue;
      }
      if (e.fase === "choque") {
        const [cx, cy] = project(c.x, c.y, 18), a = 1 - e.k;
        brilhoPonto(ctx, cx, cy, 6 + 10 * e.k, a, "#ffffff");
        ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = .7 * a; oval(ctx, cx, cy, 14 + 30 * e.k, (14 + 30 * e.k) * .5, null, "#e8f8ff", 2); ctx.globalCompositeOperation = "source-over";
      }
      if (e.fase === "explode") {
        // implosão: anel que FECHA para dentro, clarão branco seco e um sopro de poeira para fora
        const k = e.k, [cx, cy] = project(c.x, c.y, ZC * .5);
        ctx.globalCompositeOperation = "lighter";
        const R = 30 + 50 * k, gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
        gr.addColorStop(0, "rgba(255,255,255," + Math.pow(1 - k, 1.6) + ")"); gr.addColorStop(.4, "rgba(190,220,255," + .5 * Math.pow(1 - k, 2) + ")"); gr.addColorStop(1, "rgba(140,98,188,0)");
        ctx.globalAlpha = 1; ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
        const rf = 110 * (1 - ease3(Math.min(1, k * 2.2))); if (rf > 2) { ctx.globalAlpha = .8 * (1 - k); oval(ctx, x, y, rf, rf * .5, null, "#e8f8ff", 2); }
        const ro = 20 + 120 * ease3(k); ctx.globalAlpha = .45 * (1 - k); oval(ctx, x, y, ro, ro * .5, null, COR.lilas, 1.4);
        ctx.globalCompositeOperation = "source-over";
      }
    }
    for (const q of parts) {
      const k = q.vida / q.dur, fade = Math.min(1, (1 - k) * 2.5);
      if (q.tipo === "faisca") { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = .35 * fade; oval(ctx, q.x, q.y, q.tam * 2, q.tam * 2, q.cor); ctx.globalAlpha = fade; ctx.fillStyle = "#ffffff"; const s = Math.max(1, Math.round(q.tam * .8)); ctx.fillRect(Math.round(q.x), Math.round(q.y), s, s); ctx.globalCompositeOperation = "source-over"; }
      else if (q.tipo === "risco") { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = fade; line(ctx, [[q.x, q.y], [q.x - q.vx * .04, q.y - q.vy * .04]], q.cor, q.tam); ctx.globalCompositeOperation = "source-over"; }
      else if (q.tipo === "zap") { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = fade; const pts = [[q.x, q.y]]; let px = q.x, py = q.y; for (let i = 0; i < 4; i++) { px += q.vx * .012 + rnd(-3, 3); py += q.vy * .012 + rnd(-3, 3); pts.push([px, py]); } line(ctx, pts, q.cor, 1); ctx.globalCompositeOperation = "source-over"; }
      else if (q.tipo === "poeira") { ctx.globalAlpha = .4 * (1 - k) * Math.min(1, k * 5); oval(ctx, q.x, q.y, q.tam * (1 + k * 1.4), q.tam * (1 + k * 1.4) * .7, q.cor); }
      else if (q.tipo === "lasca") { // pedaço de quem foi sugado, espiralando para o núcleo
        const a = q.a0 + q.giro * Math.pow(k, 1.4), r = q.r0 * (1 - Math.pow(k, 1.7)) + 2, x = q.cx + Math.cos(a) * r, y = q.cy + Math.sin(a) * r * .8;
        ctx.globalAlpha = 1 - k * .5; ctx.fillStyle = q.cor; ctx.fillRect(Math.round(x), Math.round(y), q.tam, q.tam);
      }
    }
    ctx.restore();
  }

  // ------------------------------------------------- simulação do visual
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
      if (e.tipo === "choque") for (let i = 0; i < 26; i++) { const a = rnd(0, TAU), s = rnd(40, 140); p({ tipo: i % 3 ? "faisca" : "risco", x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s * .7 - 20, g: 60, dur: rnd(.25, .55), tam: rnd(1, 1.8), cor: i % 2 ? "#ffd84a" : "#bfe8ff" }); }
      else if (e.tipo === "sugou") {
        // quem foi sugado: desfaz em pedacinhos (cor da roupa, pele e metal) espiralando para dentro do núcleo
        const [cx, cy] = project(e.x, e.y, 3 + ZC);
        for (const q of e.quem) {
          const [ux, uy] = project(q.x, q.y, 14), roupa = (typeof TEAM_COLORS !== "undefined" && TEAM_COLORS[q.team]?.tunic) || "#a03a2a";
          for (let i = 0; i < 22; i++) { const ox = ux + rnd(-6, 6) - cx, oy = (uy + rnd(-12, 10) - cy) / .8; p({ tipo: "lasca", cx, cy, r0: Math.hypot(ox, oy), a0: Math.atan2(oy, ox), giro: rnd(1.6, 3), dur: rnd(.5, .9), tam: 1 + (Math.random() < .3 ? 1 : 0), cor: [roupa, "#e2b083", "#9da3a8", "#3b3026"][i % 4] }); }
        }
      }
      else if (e.tipo === "implode") {
        for (let i = 0; i < 50; i++) { const a = rnd(0, TAU), s = rnd(60, 220); p({ tipo: i % 2 ? "faisca" : "risco", x, y: y + rnd(-10, 10), vx: Math.cos(a) * s, vy: Math.sin(a) * s * .6 - rnd(10, 60), g: 160, dur: rnd(.35, .8), tam: rnd(1, 2), cor: i % 3 ? "#cfefff" : COR.lilas }); }
        for (let i = 0; i < 16; i++) { const a = rnd(0, TAU), rr = rnd(1.2, 1.8), [gx, gy] = project(e.x + Math.cos(a) * rr, e.y + Math.sin(a) * rr); p({ tipo: "poeira", x: gx, y: gy - rnd(0, 6), vx: Math.cos(a) * rnd(10, 30), vy: -rnd(4, 16), dur: rnd(1, 1.8), tam: rnd(6, 11), cor: i % 2 ? "#8a7a5a" : "#b8a478" }); }
      }
    }
    for (const c of v.cubos || []) {
      const e = Compressao.estado(c, t), st = estadoVisual(c), cr = cristalDe(e);
      const alvoGiro = e.fase === "forma" ? 4 + 10 * e.k : e.fase === "cristal" ? 14 + 8 * e.k : e.fase === "buraco" ? 22 + 14 * e.k : e.fase === "comprime" ? 40 : 0;
      st.giro += (alvoGiro - st.giro) * Math.min(1, dt * 4); st.ang += st.giro * dt;
      if (e.fase === "voa" && Math.random() < dt * 30) for (const o of c.origens) { const k = clamp01((t - c.t0 - CUBO.prepara * .5) / (c.chega - c.t0 - CUBO.prepara * .5)); if (k > 0 && Math.random() < .5) { const [px, py] = posFaisca(c, o, k); p({ tipo: "faisca", x: px, y: py, vx: rnd(-10, 10), vy: rnd(-6, 14), dur: rnd(.2, .4), tam: rnd(.8, 1.3), cor: "#9fe8ff" }); } }
      if (e.escala > .3) {
        const g = cantos(c, e.escala, st.ang), lista = arestas(g);
        if (Math.random() < dt * (e.fase === "comprime" ? 50 : 18 * (1 - cr * .6))) { const [a, b] = lista[(Math.random() * lista.length) | 0], k = Math.random(); p({ tipo: "zap", x: a.s[0] + (b.s[0] - a.s[0]) * k, y: a.s[1] + (b.s[1] - a.s[1]) * k, vx: rnd(-200, 200), vy: rnd(-200, 200), dur: rnd(.06, .14), cor: cr > .5 ? "#dff6ff" : "#fff3a0" }); }
      }
      // poeira do chão deslizando para o alvo logo que o buraco negro nasce
      if (e.fase === "buraco" && e.tb < 1.2 && Math.random() < dt * 25) { const a = rnd(0, TAU), rr = rnd(1.4, 2.6), [gx, gy] = project(c.x + Math.cos(a) * rr, c.y + Math.sin(a) * rr), [cx, cy] = project(c.x, c.y); p({ tipo: "poeira", x: gx, y: gy, vx: (cx - gx) * 1.2, vy: (cy - gy) * 1.2, dur: .7, tam: rnd(3, 6), cor: "#a89a7a" }); }
    }
    for (const u of v.units) if (u._noCubo > t && !u.dead && Math.random() < dt * 8) { const [x, y] = project(u.x, u.y); p({ tipo: "faisca", x: x + rnd(-8, 8), y: y - rnd(2, 28), vx: rnd(-8, 8), vy: rnd(-20, -4), dur: rnd(.2, .45), tam: rnd(.8, 1.4), cor: "#cfefff" }); }
    for (const id of vis.keys()) if (!(v.cubos || []).some(c => c.id === id)) vis.delete(id);
    let k = 0;
    for (const q of parts) { q.vida += dt; if (q.vida >= q.dur) continue; if (q.tipo !== "lasca") { q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; } if (q.tipo === "poeira") { q.vx *= 1 - dt; q.vy *= 1 - dt * .6; } parts[k++] = q; }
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
    const lista = v.decos || (v.decos = []), usados = new Set(), t = v.time;
    // buracos que ficaram no chão (somem devagar nos últimos 8 s)
    for (const b of v.buracosCubo || []) { const d = deco("buraco-" + b.id, ctx => buraco(ctx, b, 1, Math.max(0, Math.min(1, (CUBO.buracoDura - (cena.time - b.t0)) / 8, b.saindo == null ? 1 : 1 - (cena.time - b.saindo) / CUBO.buracoSome)))); d.x = b.x; d.y = b.y; d.depth = b.x + b.y - 3.2; usados.add(d); }
    for (const c of v.cubos || []) {
      const ch = deco("cubo-chao-" + c.id, ctx => chao(ctx, c)); ch.x = c.x; ch.y = c.y; ch.depth = c.x + c.y - 3; usados.add(ch);
      const tr = deco("cubo-tras-" + c.id, ctx => desenharArestas(ctx, c, false)); tr.x = c.x; tr.y = c.y; tr.depth = c.x + c.y - CUBO.lado; usados.add(tr);
      // o centro (esfera/buraco negro e as pedras) fica entre as arestas de trás e as da frente
      const nu = deco("cubo-nucleo-" + c.id, ctx => nucleo(ctx, c)); nu.x = c.x; nu.y = c.y; nu.depth = c.x + c.y + CUBO.lado + .45; usados.add(nu);
      const fr = deco("cubo-frente-" + c.id, ctx => desenharArestas(ctx, c, true)); fr.x = c.x; fr.y = c.y; fr.depth = c.x + c.y + CUBO.lado + .5; usados.add(fr);
    }
    for (let i = lista.length - 1; i >= 0; i--) if (lista[i].cubo && !usados.has(lista[i])) lista.splice(i, 1);
    for (const d of usados) if (!lista.includes(d)) lista.push(d);
    for (const [k, d] of decoCache) if (!usados.has(d)) decoCache.delete(k);
  }
  return { preparar, topo, parts, raioNucleo, trajeto, estadoVisual };
})();

if (typeof VillageMap !== "undefined") Ganchos.camada(VillageMap.prototype, "prepareDrawables", "compressao:camadas", base => function (...a) {
  try { CompressaoVisual.preparar(this); } catch (e) { if (!this.cuboErro) { this.cuboErro = true; console.error(e); } }
  return base.apply(this, a);
});
Ganchos.camada(globalThis, "drawParticles", "compressao:topo", base => function (ctx, view) {
  base(ctx, view);
  try { CompressaoVisual.topo(ctx, view); } catch (e) { if (!view.cuboTopoErro) { view.cuboTopoErro = true; console.error(e); } }
});

// Compressor: as duas mãos para a frente com um cubinho de cristal e a esfera de luz branca dentro;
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
    ctx.globalAlpha = .22 * show; oval(ctx, cubo[0], cubo[1], r * 2.6, r * 2.6, "#7fd8ff");
    ctx.globalAlpha = .85 * show;
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; line(ctx, [pts[i], pts[j]], "#dff6ff", .8); line(ctx, [topo[i], topo[j]], "#dff6ff", .8); line(ctx, [pts[i], topo[i]], "#ffffff", .6); }
    ctx.globalAlpha = show; oval(ctx, cubo[0], cubo[1], r * .55, r * .55, "#ffffff");
    ctx.globalAlpha = .5 * show; oval(ctx, cubo[0], cubo[1], r * .9, r * .9, "#bfefff");
    ctx.restore();
  }
  line(ctx, [[4, -17.5], a], "#e2b083", 2.4); oval(ctx, a[0], a[1], 1.5, 1.5, "#e2b083");
}

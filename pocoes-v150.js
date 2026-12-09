"use strict";
// =========================================================
// Aldeia CC — V150: POÇÃO DA NÉVOA, POÇÃO DO GELO e POÇÃO DO PÂNTANO VENENOSO
// Mesma regra das outras especiais: só caem onde uma tropa sua enxerga.
//
// NÉVOA (furtiva) — 12 s
//   Uma nuvem cinza sobe do frasco e cobre o círculo. As SUAS tropas e aldeões lá dentro
//   ficam escondidos: o inimigo (soldados, torres, feras) não os escolhe como alvo e quem
//   já estava atacando perde o alvo. Seus soldados aparecem meio transparentes enquanto
//   estão escondidos. Serve para passar por uma torre, fugir de uma luta ou emboscar.
//   Camadas: sombra no chão → nuvens de fumaça (cada uma na sua profundidade, cobrindo
//   quem está atrás) → fiapos subindo.
//
// GELO — 7 s
//   O chão congela no círculo. Inimigo dentro fica CONGELADO: anda a 30%, ataca na metade
//   do ritmo e leva +30% de dano de tudo (flecha, espada, raio, redemoinho...). Ao sair
//   do gelo continua com frio por mais 1,5 s. Combina com o Raio e com a Areia.
//   Camadas: placa de gelo (brilho, rachaduras, borda de geada com pontas) → cristais
//   que brotam nos pés de cada congelado → lascas e cintilação por cima.
//
// PÂNTANO VENENOSO — 15 s
//   Uma poça verde borbulhando. Não prende: envenena. Dentro: perde vida (4/s). Quem pisou
//   fica ENVENENADO por mais 4 s depois de sair (3/s), com uma fumacinha verde em cima.
//   Bom para fechar uma passagem.
//   Camadas: mancha de grama morta → poça (gradiente, reflexo, limo boiando) → bolhas
//   que estouram → gás verde subindo (por cima de tudo).
//
// Ingredientes: todos vêm dos 4 materiais que os aldeões do Comandante coletam
// (casca e ervas da mata, pó de ouro da mina, fungo das pedras).
// =========================================================
const NEVOA = { area: 2.6, formar: .7, duracao: 12, sumir: 1.5 };
const GELO = { area: 2.2, formar: .5, duracao: 7, derreter: 1.1, lento: .3, ritmo: .5, dano: 1.3, frio: 1.5 };
const VENENO = { area: 2.4, formar: .8, duracao: 15, secar: 1.3, dps: 4, fica: 4, dpsFica: 3 };
const POCOES_V150 = { nevoa: NEVOA, gelo: GELO, veneno: VENENO };

const PocoesV150 = (() => {
  const NOME = { nevoa: "da Névoa", gelo: "do Gelo", veneno: "do Pântano Venenoso" };
  const lista = { nevoa: "nevoas", gelo: "gelos", veneno: "venenos" };
  function podeJogar(v, kind, x, y) {
    if (!(v.potionStock()[kind] > 0)) return "Você não tem a poção " + NOME[kind] + ".";
    if (!inside(Math.floor(x), Math.floor(y))) return "Não dá para jogar aí.";
    if (!Redemoinho.tropasQueVeem(v).length) return "A poção " + POCOES.tipos[kind].nome + " precisa de um soldado seu por perto (canhão e catapulta não servem).";
    if (!Redemoinho.quemVe(v, x, y)) return "Fora da visão das suas tropas. Aproxime um soldado e jogue onde ele enxerga.";
    return null;
  }
  function jogar(v, kind, x, y) {
    if (!POCOES_V150[kind] || podeJogar(v, kind, x, y)) return false;
    v.potionStock()[kind]--;
    const id = (v.pocaoSeq = (v.pocaoSeq || 0) + 1);
    (v[lista[kind]] || (v[lista[kind]] = [])).push({ kind, id, x, y, t0: v.time, dentro: new Set(), eventos: ["quebra"] });
    v.sound?.(kind === "gelo" ? "pocaoGelo" : kind === "veneno" ? "pocaoVeneno" : "catapultBreak", x, y); // V151: sons gravados
    return true;
  }
  // tamanho do círculo: cresce ao formar, encolhe no fim
  function raio(z, t) {
    const C = POCOES_V150[z.kind], i = t - z.t0, fim = C.formar + C.duracao, saida = C.sumir || C.derreter || C.secar;
    if (i < 0) return 0;
    if (i < C.formar) { const k = i / C.formar; return C.area * (1 - (1 - k) ** 3); }
    if (i < fim) return C.area;
    return C.area * Math.sqrt(Math.max(0, 1 - (i - fim) / saida));
  }
  const ativa = (z, t) => { const C = POCOES_V150[z.kind], i = t - z.t0; return i >= C.formar * .4 && i < C.formar + C.duracao; };
  const fimDe = z => { const C = POCOES_V150[z.kind]; return C.formar + C.duracao + (C.sumir || C.derreter || C.secar); };
  const perto = (u, z, r) => Math.hypot(u.x - z.x, u.y - z.y) <= r;
  const meus = v => { const t = (globalThis.POCAO_TIME || "jogador"), ald = t === "rival" && v.rival ? v.rival.workers : v.workers; return [...v.units.filter(u => u.team === t && v.isAlive(u)), ...ald.filter(w => v.isAlive(w))]; };

  function passo(v, dt) {
    const t = v.time;
    // ---- névoa: esconde os seus; o inimigo perde quem está lá dentro
    for (const z of v.nevoas || []) { globalThis.POCAO_TIME = z.team || "jogador";
      const r = raio(z, t); z.dentro.clear();
      if (ativa(z, t)) for (const u of meus(v)) if (perto(u, z, r)) { u._hiddenUntil = t + .2; z.dentro.add(u); }
      if (t - z.t0 >= fimDe(z)) z.fim = true;
    }
    if (v.nevoas?.length) for (const u of v.units) {
      if (!u.target || !(u.target._hiddenUntil > t) || u.team === u.target.team) continue; // V181: só o inimigo de quem está escondido perde o alvo
      u.target = null; if (u.order?.kind === "attack") u.order = null; u.guardEngaged = false;
    }
    if (v.nevoas?.length) for (const b of v.combatBuildings?.() || []) if (b.target?._hiddenUntil > t && (b.team || "jogador") !== b.target.team) b.target = null;
    // ---- gelo: congela o inimigo
    for (const z of v.gelos || []) { globalThis.POCAO_TIME = z.team || "jogador";
      const r = raio(z, t); z.dentro.clear();
      if (ativa(z, t)) for (const u of Redemoinho.inimigos(v, false)) if (perto(u, z, r)) {
        if (!(u._frozen > t)) { z.eventos.push("congela"); u._frozenDesde = t; }
        u._frozen = t + GELO.frio; z.dentro.add(u);
      }
      if (t - z.t0 >= fimDe(z)) z.fim = true;
    }
    // ---- pântano: envenena (dentro e por um tempo depois)
    for (const z of v.venenos || []) { globalThis.POCAO_TIME = z.team || "jogador";
      const r = raio(z, t); z.dentro.clear();
      if (ativa(z, t)) for (const u of Redemoinho.inimigos(v, false)) if (perto(u, z, r)) {
        if (!(u._poison > t)) z.eventos.push("envenena");
        u._poison = t + VENENO.fica; u._poisonIn = t + .15; z.dentro.add(u);
        Redemoinho.ferir(v, u, VENENO.dps * dt, z.x, z.y);
      }
      // V151: o pântano borbulha (o mesmo som, mais baixo, de tempo em tempo)
      if (ativa(z, t) && t >= (z.bolhaSnd ??= z.t0 + 2.5)) { z.bolhaSnd = t + 3 + Math.random() * 2; v.sound?.("pocaoVeneno", z.x, z.y, null, { gain: .45 }); }
      if (t - z.t0 >= fimDe(z)) z.fim = true;
    }
    // efeitos que continuam depois de sair (frio e veneno)
    const algum = v.gelos?.length || v.venenos?.length || v._efeitosV150 > t;
    if (algum) {
      let ate = 0;
      for (const u of Redemoinho.inimigos(v, false)) {
        if (u._frozen > t) { if (u.cooldown > 0) u.cooldown += dt * (1 - GELO.ritmo); ate = Math.max(ate, u._frozen); } // ataca na metade do ritmo
        if (u._poison > t) { if (!(u._poisonIn > t)) Redemoinho.ferir(v, u, VENENO.dpsFica * dt, u.x, u.y); ate = Math.max(ate, u._poison); }
      }
      v._efeitosV150 = ate;
    }
    for (const k of ["nevoas", "gelos", "venenos"]) if (v[k]?.length) v[k] = v[k].filter(z => !z.fim);
  }
  return { podeJogar, jogar, passo, raio, ativa, fimDe };
})();

POCAO_MIRA.nevoa = { pode: (v, x, y) => PocoesV150.podeJogar(v, "nevoa", x, y), area: NEVOA.area, cor: "#e4e8ec" };
POCAO_MIRA.gelo = { pode: (v, x, y) => PocoesV150.podeJogar(v, "gelo", x, y), area: GELO.area, cor: "#bfeaff" };
POCAO_MIRA.veneno = { pode: (v, x, y) => PocoesV150.podeJogar(v, "veneno", x, y), area: VENENO.area, cor: "#b6f06a" };

Ganchos.camada(Village.prototype, "update", "pocoes-v150:passo", update => function (dt) {
  const out = update.call(this, dt);
  if (this.world) return out;
  if (this.nevoas?.length || this.gelos?.length || this.venenos?.length || this._efeitosV150 > this.time) comTimeDaPocao("jogador", () => PocoesV150.passo(this, dt)); // cada zona troca o time (V181)
  return out;
});

// =================================================================== visual
const PocoesV150Visual = (() => {
  const TAU = Math.PI * 2, estados = new Map();
  let cena = null, relogio = null;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const kx = () => TILE_X * Math.SQRT2, ky = () => TILE_Y * Math.SQRT2;
  const tela = (z, a, r, h = 0) => project(z.x + Math.cos(a) * r, z.y + Math.sin(a) * r, h);
  function elipse(ctx, cx, cy, r, fill, stroke, w) {
    ctx.beginPath(); ctx.ellipse(cx, cy, r * kx(), r * ky(), 0, 0, TAU);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = w || 1; ctx.stroke(); }
  }
  function gradiente(ctx, cx, cy, R, paradas) {
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1, ky() / kx());
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R * kx()); for (const [p, c] of paradas) g.addColorStop(p, c);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R * kx(), 0, TAU); ctx.fill(); ctx.restore();
  }
  const saidaDe = z => { const i = cena.time - z.t0, C = POCOES_V150[z.kind], f = C.formar + C.duracao; return i > f ? Math.min(1, (i - f) / (C.sumir || C.derreter || C.secar)) : 0; };

  function estado(z) {
    let st = estados.get(z.id);
    if (st) return st;
    st = { z, decos: [], parts: [], extras: new Map(), giro: rnd(0, TAU) };
    if (z.kind === "nevoa") {
      st.nuvens = [];
      for (let i = 0; i < 26; i++) { const a = rnd(0, TAU), r = Math.sqrt(Math.random()) * .92; st.nuvens.push({ a, r, tam: rnd(.55, 1.05), fase: rnd(0, TAU), atraso: r * .35 + rnd(0, .15), alto: rnd(0, 14) }); }
      for (let i = 0; i < 30; i++) jorro(st, z.x, z.y, ["#d8dde2", "#b9c0c8", "#eef1f4"], 1, 10);
    } else if (z.kind === "gelo") {
      st.rachas = [];
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + rnd(-.3, .3), pts = [[0, 0]]; let px = 0, py = 0; for (let s = 1; s <= 5; s++) { const aa = a + rnd(-.5, .5); px += Math.cos(aa) * .18; py += Math.sin(aa) * .18; pts.push([px, py]); } st.rachas.push(pts); }
      st.pontas = []; for (let i = 0; i < 34; i++) st.pontas.push({ a: i / 34 * TAU + rnd(-.05, .05), h: rnd(.05, .16) });
      st.cristais = []; for (let i = 0; i < 7; i++) { const a = rnd(0, TAU), r = rnd(0, .35); st.cristais.push({ a, r, h: rnd(14, 26), larg: rnd(3, 5), inc: rnd(-.35, .35) }); }
      st.brilhos = []; for (let i = 0; i < 26; i++) st.brilhos.push({ a: rnd(0, TAU), r: Math.sqrt(Math.random()) * .95, fase: rnd(0, TAU) });
      for (let i = 0; i < 26; i++) jorro(st, z.x, z.y, ["#e8f8ff", "#bfeaff", "#ffffff", "#8fd0f0"], 1.1, 8);
    } else {
      st.limo = []; for (let i = 0; i < 14; i++) st.limo.push({ a: rnd(0, TAU), r: Math.sqrt(Math.random()) * .8, tam: rnd(2, 5), fase: rnd(0, TAU) });
      st.bolhas = []; st.gas = [];
      st.mortos = []; for (let i = 0; i < 40; i++) st.mortos.push({ a: rnd(0, TAU), r: rnd(.95, 1.22) });
      for (let i = 0; i < 24; i++) jorro(st, z.x, z.y, ["#7fbf3a", "#4e7a22", "#c8f070", "#2f4a14"], 1, 8);
    }
    estados.set(z.id, st); return st;
  }
  function jorro(st, x, y, cores, forca, h) {
    const a = rnd(0, TAU), v = rnd(.4, 1.6) * forca;
    st.parts.push({ x, y, z: h, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rnd(40, 110) * forca, vida: 0, dur: rnd(.5, 1.1), tam: rnd(1.5, 3), cor: cores[(Math.random() * cores.length) | 0] });
  }
  function simular(dt) {
    for (const st of estados.values()) {
      const z = st.z, R = PocoesV150.raio(z, cena.time), on = PocoesV150.ativa(z, cena.time);
      st.giro += dt;
      for (const p of st.parts) { p.vida += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vz -= 260 * dt; p.z = Math.max(0, p.z + p.vz * dt); if (p.z === 0) { p.vx *= .8; p.vy *= .8; p.vz = 0; } }
      st.parts = st.parts.filter(p => p.vida < p.dur);
      if (z.kind === "veneno") {
        if (on && Math.random() < dt * 7) st.bolhas.push({ a: rnd(0, TAU), r: Math.sqrt(Math.random()) * .85, vida: 0, dur: rnd(.5, 1.1), tam: rnd(1.8, 4) });
        for (const b of st.bolhas) { b.vida += dt; if (b.vida >= b.dur && !b.estourou) { b.estourou = true; const [px, py] = [z.x + Math.cos(b.a) * b.r * R, z.y + Math.sin(b.a) * b.r * R]; st.gas.push({ x: px, y: py, h: 2, vida: 0, dur: rnd(1.4, 2.4), tam: rnd(4, 8), deriva: rnd(-6, 6) }); } }
        st.bolhas = st.bolhas.filter(b => b.vida < b.dur);
        for (const g of st.gas) { g.vida += dt; g.h += dt * 16; } st.gas = st.gas.filter(g => g.vida < g.dur);
      }
      // fumacinha de quem está envenenado / lasquinhas de quem congela
      for (const u of z.dentro) {
        let ex = st.extras.get(u); if (!ex) { ex = { desde: cena.time, fase: rnd(0, TAU) }; st.extras.set(u, ex); }
        ex.ate = cena.time + (z.kind === "gelo" ? GELO.frio : .6);
      }
      for (const [u, ex] of st.extras) if (ex.ate < cena.time || u.dead) st.extras.delete(u);
    }
  }

  // ----------------------------------------------------------- NÉVOA
  function nevoaChao(ctx, st) {
    const z = st.z, R = PocoesV150.raio(z, cena.time), [cx, cy] = project(z.x, z.y), s = saidaDe(z);
    if (R <= .02) return;
    ctx.save(); ctx.globalAlpha = .45 * (1 - s);
    gradiente(ctx, cx, cy, R * 1.05, [[0, "#5d646c"], [.7, "#6d747c99"], [1, "#6d747c00"]]);
    ctx.restore();
  }
  function nuvem(ctx, st, n) {
    const z = st.z, t = cena.time, i = t - z.t0 - n.atraso, R = PocoesV150.raio(z, t), s = saidaDe(z);
    if (i <= 0 || R <= .02) return;
    const cresce = Math.min(1, i / (NEVOA.formar * .9)), a = n.a + Math.sin(t * .25 + n.fase) * .25 + st.giro * .04;
    const sobe = s * 26 + n.alto + Math.sin(t * .8 + n.fase) * 2;
    const [px, py] = tela(z, a, n.r * NEVOA.area * Math.min(1, cresce * 1.2), 0), rad = n.tam * kx() * .55 * (.4 + .6 * cresce) * (1 + s * .5) * (1 + .06 * Math.sin(t * 1.3 + n.fase));
    ctx.save(); ctx.globalAlpha = (.58 - .3 * n.r) * (1 - s) * Math.min(1, cresce * 1.5);
    ctx.translate(px, py - 8 - sobe); ctx.scale(1, .72);
    const g = ctx.createRadialGradient(-rad * .25, -rad * .3, rad * .1, 0, 0, rad);
    g.addColorStop(0, "#f4f6f8"); g.addColorStop(.45, "#c9cfd6"); g.addColorStop(.85, "#9aa3ad88"); g.addColorStop(1, "#9aa3ad00");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rad, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // ----------------------------------------------------------- GELO
  function geloChao(ctx, st) {
    const z = st.z, t = cena.time, R = PocoesV150.raio(z, t), [cx, cy] = project(z.x, z.y), s = saidaDe(z);
    if (R <= .02) return;
    ctx.save();
    if (s > 0) { ctx.globalAlpha = .55 * (1 - s); gradiente(ctx, cx, cy, R * 1.05, [[0, "#5e8fb066"], [1, "#5e8fb000"]]); ctx.globalAlpha = 1 - s; } // derretendo: poça
    // placa de gelo
    gradiente(ctx, cx, cy, R, [[0, "#e8f8ffd8"], [.55, "#bfe6fbc8"], [.9, "#9fd4f0c0"], [1, "#7fbfe0b0"]]);
    // rachaduras finas saindo do meio
    ctx.lineWidth = 1;
    for (const rc of st.rachas) { ctx.beginPath(); rc.forEach(([dx, dy], i) => { const [px, py] = project(z.x + dx * R, z.y + dy * R); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }); ctx.strokeStyle = "#5c93b8aa"; ctx.stroke(); }
    // reflexos (faixas brancas que passam devagar)
    ctx.save(); ctx.beginPath(); ctx.ellipse(cx, cy, R * kx(), R * ky(), 0, 0, TAU); ctx.clip();
    const pass = ((t - z.t0) * 22) % (R * kx() * 4) - R * kx() * 2;
    ctx.globalAlpha *= .5; ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3;
    for (const o of [0, 9, 15]) { ctx.beginPath(); ctx.moveTo(cx + pass + o - 30, cy + 20); ctx.lineTo(cx + pass + o + 10, cy - 20); ctx.stroke(); ctx.lineWidth = 1.4; }
    ctx.restore();
    // borda de geada com pontas
    ctx.fillStyle = "#f4fbff"; ctx.strokeStyle = "#8cc8e8"; ctx.lineWidth = 1;
    ctx.beginPath();
    st.pontas.forEach((p, i) => { const r1 = R * (1 + p.h * (1 - s)), r0 = R * .97, a0 = p.a - .06, a1 = p.a + .06; const [ax, ay] = tela(z, a0, r0), [bx, by] = tela(z, p.a, r1), [qx, qy] = tela(z, a1, r0); if (!i) ctx.moveTo(ax, ay); else ctx.lineTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(qx, qy); });
    ctx.closePath(); ctx.globalAlpha = .8 * (1 - s); ctx.stroke();
    elipse(ctx, cx, cy, R * .985, null, "#ffffff", 1.5);
    // cintilação
    for (const b of st.brilhos) { const k = .5 + .5 * Math.sin(t * 4 + b.fase); if (k < .75) continue; const [px, py] = tela(z, b.a, b.r * R); ctx.globalAlpha = (k - .75) * 4 * (1 - s); ctx.fillStyle = "#ffffff"; ctx.fillRect(Math.round(px) - 1, Math.round(py), 3, 1); ctx.fillRect(Math.round(px), Math.round(py) - 1, 1, 3); }
    ctx.restore();
  }
  function cristal(ctx, x, y, h, larg, inc, cor) {
    ctx.beginPath(); ctx.moveTo(x - larg, y); ctx.lineTo(x - larg * .5 + inc * h, y - h * .8); ctx.lineTo(x + inc * h, y - h); ctx.lineTo(x + larg * .5 + inc * h, y - h * .75); ctx.lineTo(x + larg, y); ctx.closePath();
    ctx.fillStyle = cor || "#cfefffcc"; ctx.fill(); ctx.strokeStyle = "#ffffff"; ctx.lineWidth = .8; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - larg * .2, y - 1); ctx.lineTo(x + inc * h * .9, y - h * .9); ctx.strokeStyle = "#ffffffaa"; ctx.stroke();
  }
  function geloCristais(ctx, st) { // estilhaço do centro: sobe e encolhe
    const z = st.z, i = cena.time - z.t0, s = saidaDe(z);
    const k = i < .35 ? i / .35 : Math.max(0, 1 - (i - .35) / 1.6); if (k <= 0 && !s) return;
    ctx.save();
    for (const c of st.cristais) { const [px, py] = tela(z, c.a, c.r); ctx.globalAlpha = .95; cristal(ctx, px, py, c.h * Math.max(k, 0), c.larg, c.inc); }
    ctx.restore();
  }
  function geloPes(ctx, u, ex) { // cristais nos pés de quem congelou
    if (!(u._frozen > cena.time)) return;
    const [x, y] = project(u.x, u.y), k = Math.min(1, (cena.time - ex.desde) / .35), some = Math.min(1, (u._frozen - cena.time) / .4);
    ctx.save(); ctx.globalAlpha = .95 * some;
    const h = 9 * k;
    cristal(ctx, x - 6, y + 1, h * .8, 2.5, -.3); cristal(ctx, x + 5, y + 1, h, 3, .25); cristal(ctx, x - 1, y + 2.5, h * .6, 2.5, .05);
    ctx.restore();
  }

  // ----------------------------------------------------------- PÂNTANO
  function venenoChao(ctx, st) {
    const z = st.z, t = cena.time, R = PocoesV150.raio(z, t), [cx, cy] = project(z.x, z.y), s = saidaDe(z);
    if (R <= .02) return;
    ctx.save();
    // grama morta em volta (fica marrom)
    ctx.globalAlpha = .55 * (1 - s * .7);
    for (const m of st.mortos) { const [px, py] = tela(z, m.a, m.r * R); ctx.fillStyle = "#6e5a2a"; ctx.fillRect(Math.round(px), Math.round(py), 2, 1); ctx.fillStyle = "#8a7436"; ctx.fillRect(Math.round(px) + 1, Math.round(py) - 1, 1, 1); }
    ctx.globalAlpha = 1 - s;
    elipse(ctx, cx, cy + 1, R * 1.06, "#2a2412");
    gradiente(ctx, cx, cy, R, [[0, "#1f2e12"], [.35, "#2c4218"], [.7, "#3d5a1c"], [.92, "#52702a"], [1, "#3a3f1c"]]);
    // brilho oleoso girando
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1, ky() / kx()); ctx.rotate(st.giro * .2);
    ctx.globalAlpha *= .5; ctx.strokeStyle = "#b6e85a"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, R * kx() * .55, .3, 1.6); ctx.stroke();
    ctx.strokeStyle = "#9ad04a"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(0, 0, R * kx() * .3, 2.4, 3.9); ctx.stroke();
    ctx.restore();
    // limo boiando
    for (const l of st.limo) { const [px, py] = tela(z, l.a + Math.sin(t * .4 + l.fase) * .15, l.r * R); ctx.globalAlpha = .7 * (1 - s); ctx.beginPath(); ctx.ellipse(px, py, l.tam, l.tam * .45, 0, 0, TAU); ctx.fillStyle = "#8aa83a"; ctx.fill(); ctx.fillStyle = "#c8e070"; ctx.fillRect(Math.round(px - l.tam * .3), Math.round(py - 1), 2, 1); }
    // bolhas
    for (const b of st.bolhas) {
      const k = b.vida / b.dur, [px, py] = tela(z, b.a, b.r * R), sz = b.tam * 1.3 * (.4 + .6 * k);
      ctx.globalAlpha = .9 * (1 - s); ctx.beginPath(); ctx.ellipse(px, py - sz * .3, sz, sz * .75, 0, 0, TAU); ctx.fillStyle = "#5c9a24"; ctx.fill(); ctx.strokeStyle = "#e0ff9a"; ctx.lineWidth = .8; ctx.stroke();
      ctx.fillStyle = "#eaffc0"; ctx.fillRect(Math.round(px - sz * .4), Math.round(py - sz * .7), 1, 1);
    }
    elipse(ctx, cx, cy, R, null, "#2f4a14", 1.5);
    ctx.restore();
  }
  function venenoGas(ctx, st) {
    const z = st.z;
    ctx.save();
    for (const g of st.gas) {
      const k = g.vida / g.dur, [px, py] = project(g.x, g.y, g.h), r = g.tam * (1 + k * 1.4);
      ctx.globalAlpha = .55 * (1 - k) * Math.min(1, k * 6);
      const gr = ctx.createRadialGradient(px + g.deriva * k, py, 0, px + g.deriva * k, py, r);
      gr.addColorStop(0, "#c8f070"); gr.addColorStop(1, "#7fbf3a00"); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(px + g.deriva * k, py, r, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  function partes(ctx, st) {
    ctx.save();
    for (const p of st.parts) { const [x, y] = project(p.x, p.y, p.z), s = Math.round(p.tam); ctx.globalAlpha = Math.min(1, (p.dur - p.vida) * 3); ctx.fillStyle = p.cor; ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s); }
    ctx.restore();
  }

  // ----------------------------------------------------------- camadas
  function deco(st, nome, draw) { const d = { x: 0, y: 0, depth: 0, pocao150: nome, draw: ctx => { try { draw(ctx); } catch (e) { if (!deco.erro) { deco.erro = true; console.error("pocoes-v150", nome, e); } } return null; } }; st.decos.push(d); return d; }
  function montar(v) {
    const lista = v.decos || (v.decos = []), usados = new Set();
    const por = (d, x, y, depth) => { d.x = x; d.y = y; d.depth = depth; usados.add(d); };
    for (const st of estados.values()) {
      const z = st.z, base = z.x + z.y, A = POCOES_V150[z.kind].area;
      if (z.kind === "nevoa") {
        st.chao ||= deco(st, "nevoa-chao", ctx => nevoaChao(ctx, st)); por(st.chao, z.x, z.y, base - A * 2 - 1);
        for (const n of st.nuvens) { n.d ||= deco(st, "nuvem", ctx => nuvem(ctx, st, n)); const nx = z.x + Math.cos(n.a) * n.r * A, ny = z.y + Math.sin(n.a) * n.r * A; por(n.d, nx, ny, nx + ny + .3); }
      } else if (z.kind === "gelo") {
        st.chao ||= deco(st, "gelo-chao", ctx => geloChao(ctx, st)); por(st.chao, z.x, z.y, base - A * 2 - 1);
        st.crist ||= deco(st, "gelo-centro", ctx => geloCristais(ctx, st)); por(st.crist, z.x, z.y, base + .2);
        for (const [u, ex] of st.extras) { ex.d ||= deco(st, "gelo-pes", ctx => geloPes(ctx, u, ex)); por(ex.d, u.x, u.y, u.x + u.y + .004); }
      } else {
        st.chao ||= deco(st, "veneno-chao", ctx => venenoChao(ctx, st)); por(st.chao, z.x, z.y, base - A * 2 - 1);
        st.gasD ||= deco(st, "veneno-gas", ctx => venenoGas(ctx, st)); por(st.gasD, z.x, z.y, base + A * 2 + 1);
      }
      st.partD ||= deco(st, "jorro", ctx => partes(ctx, st)); por(st.partD, z.x, z.y, base + A * 2 + 1.1);
    }
    for (let i = lista.length - 1; i >= 0; i--) if (lista[i].pocao150 && !usados.has(lista[i])) lista.splice(i, 1);
    for (const d of usados) if (!lista.includes(d)) lista.push(d);
  }
  function preparar(view) {
    const v = view.village?.world || view.village; if (!v) return;
    const zonas = [...(v.nevoas || []), ...(v.gelos || []), ...(v.venenos || [])];
    if (!zonas.length && !estados.size) return;
    const t = v.time, dt = Math.max(0, Math.min(.1, t - (relogio ?? t))); relogio = t; cena = v;
    for (const z of zonas) estado(z);
    for (const [id, st] of estados) if (!zonas.includes(st.z) && !st.parts.length && !(st.gas?.length)) estados.delete(id);
    simular(dt); montar(v);
  }

  // ----------------------------------------------------------- corpo (tropa/aldeão)
  // escondido na névoa: meio transparente; congelado: azulado; envenenado: esverdeado
  // com bolhinhas verdes subindo da cabeça. Chamado de pocoes.js (drawUnit) e pixel-arte.js (drawWorker).
  let off = null, octx = null;
  function tinta(ctx, e, time, desenhar, cor, forca) {
    if (typeof document === "undefined") return;
    const OW = 128, OH = 128, OX = 64, OY = 100, RES = 2, [x, y] = project(e.x, e.y);
    if (!off) { off = document.createElement("canvas"); off.width = OW * RES; off.height = OH * RES; octx = off.getContext("2d"); }
    octx.setTransform(1, 0, 0, 1, 0, 0); octx.globalCompositeOperation = "source-over"; octx.clearRect(0, 0, off.width, off.height);
    octx.setTransform(RES, 0, 0, RES, (OX - x) * RES, (OY - y) * RES);
    desenhar(octx);
    octx.setTransform(1, 0, 0, 1, 0, 0); octx.globalCompositeOperation = "source-atop"; octx.fillStyle = cor; octx.fillRect(0, 0, off.width, off.height);
    octx.globalCompositeOperation = "source-over"; octx.clearRect(0, (OY - 3) * RES, off.width, off.height);
    ctx.save(); ctx.globalAlpha *= forca; ctx.drawImage(off, x - OX, y - OY, OW, OH); ctx.restore();
  }
  function corpo(ctx, e, time, desenhar) {
    const escondido = e._hiddenUntil > time, frio = e._frozen > time, veneno = e._poison > time;
    if (!(escondido || frio || veneno) || e._v150Desenho) return false;
    e._v150Desenho = true;
    try {
      ctx.save(); if (escondido) ctx.globalAlpha *= .5;
      desenhar(ctx);
      if (frio) { try { tinta(ctx, e, time, c => desenhar(c), "#bfeaff", .5); } catch (er) { /* enfeite */ } }
      else if (veneno) { try { tinta(ctx, e, time, c => desenhar(c), "#8fdc3a", .18 + .14 * Math.sin(time * 6 + (e.id || 0))); } catch (er) { /* enfeite */ } }
      ctx.restore();
      if (veneno) { // bolhinhas verdes subindo da cabeça
        const [x, y] = project(e.x, e.y);
        ctx.save();
        for (let i = 0; i < 3; i++) { const k = ((time * .8 + i / 3 + (e.id || 0) * .13) % 1), bx = x + Math.sin(time * 2 + i * 2.1) * 4, by = y - 26 - k * 14; ctx.globalAlpha = .75 * (1 - k); ctx.beginPath(); ctx.arc(bx, by, 1.8 + k * 2.4, 0, TAU); ctx.fillStyle = "#9fe04a"; ctx.fill(); ctx.strokeStyle = "#2f4a14"; ctx.lineWidth = .6; ctx.stroke(); }
        ctx.restore();
      }
    } finally { e._v150Desenho = false; }
    return true;
  }
  return { preparar, corpo, estados };
})();

if (typeof VillageMap !== "undefined") Ganchos.camada(VillageMap.prototype, "prepareDrawables", "pocoes-v150:camadas", base => function (...a) {
  try { PocoesV150Visual.preparar(this); } catch (e) { if (!this.pocoes150Erro) { this.pocoes150Erro = true; console.error(e); } }
  return base.apply(this, a);
});

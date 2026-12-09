"use strict";
// =========================================================
// Aldeia CC — V149: POÇÃO DE AREIA MOVEDIÇA
// Mesma regra das outras especiais: só cai onde uma tropa sua enxerga.
//
// Linha do tempo
//   formar  (0 → .8 s)   o frasco quebra, a areia jorra e se espalha do centro para fora
//   ativa   (9 s)        o chão vira areia que gira devagar para o meio e borbulha.
//                        QUEM ESTÁ DENTRO AFUNDA — inimigo ou seu:
//                          • anda bem devagar (cada vez mais, quanto mais fundo)
//                          • a partir de 1/3 afundado não ataca mais
//                          • perde vida aos poucos
//                          • afundou inteiro (≈3,2 s dentro): a areia engole (morre;
//                            chefe forte só leva um dano grande e é cuspido pela metade)
//                        Quem sai do círculo volta a subir aos poucos.
//   secar   (1,2 s)      a areia seca, racha e volta a ser chão
//
// Quem desvia: SÓ as suas tropas. Com a areia no chão, um soldado seu que vai entrar no
// círculo contorna pela borda (e para na borda se o destino for lá dentro). O inimigo não
// desvia: entra e afunda. Mas se você JOGAR EM CIMA dos seus soldados, eles já estão dentro
// e afundam também — por isso a mira fica alaranjada quando há tropa sua no círculo.
// =========================================================
const AREIA = {
  area: 2.1,           // casas
  formar: .8, duracao: 9, secar: 1.2,
  afundar: 3.2,        // s dentro até sumir na areia
  subir: 1.4,          // s fora para voltar à superfície
  lento: .32,          // velocidade na borda da areia (cai até 8% no fundo)
  semAtaque: .33,      // afundado a partir disso não ataca
  dps: 3,
  engole: 140,         // dano máximo de quando a areia engole (chefes sobrevivem)
  desvio: .04          // folga da borda para quem contorna
};

const AreiaMovedica = (() => {
  const F = { get team() { return (globalThis.POCAO_TIME || "jogador"); } }; // V181: o time de quem jogou
  function podeJogar(v, x, y) {
    if (!(v.potionStock().areia > 0)) return "Você não tem a poção " + POCOES.tipos.areia.nome + ".";
    if (!inside(Math.floor(x), Math.floor(y))) return "Não dá para jogar aí.";
    if (!Redemoinho.tropasQueVeem(v).length) return "A poção " + POCOES.tipos.areia.nome + " precisa de um soldado seu por perto (canhão e catapulta não servem).";
    if (!Redemoinho.quemVe(v, x, y)) return "Fora da visão das suas tropas. Aproxime um soldado e jogue onde ele enxerga.";
    return null;
  }
  function jogar(v, x, y) {
    if (podeJogar(v, x, y)) return false;
    v.potionStock().areia--;
    const id = (v.pocaoSeq = (v.pocaoSeq || 0) + 1);
    (v.areias || (v.areias = [])).push({ id, x, y, t0: v.time, afundando: new Map(), engolidos: [], eventos: ["quebra"] });
    v.sound?.("pocaoAreia", x, y); // V151: som gravado da areia
    return true;
  }
  // raio atual do círculo (cresce ao formar, encolhe ao secar)
  function raio(z, t) {
    const A = AREIA, i = t - z.t0, fim = A.formar + A.duracao;
    if (i < 0) return 0;
    if (i < A.formar) { const k = i / A.formar; return A.area * (1 - (1 - k) ** 3); }
    if (i < fim) return A.area;
    return A.area * Math.max(0, 1 - (i - fim) / A.secar);
  }
  const ativa = (z, t) => { const i = t - z.t0; return i >= AREIA.formar * .5 && i < AREIA.formar + AREIA.duracao; };
  // tropas (de qualquer lado) e aldeões inimigos: quem pode afundar
  function vitimas(v) {
    const out = [];
    for (const u of v.units) if (v.isAlive(u) && !u.boat && u.type !== "bombarda" && u.type !== "catapulta") out.push(u);
    for (const lista of [v.workers, v.rival?.workers || [], v.gnomes?.workers || [], v.gnomes2?.workers || []]) for (const w of lista) if (v.isAlive(w) && v.hostileTo(F, w)) out.push(w);
    return out;
  }
  function engolir(v, z, u) {
    const forte = (u.maxHp || u.hp) > AREIA.engole * 1.5;
    const dano = forte ? AREIA.engole : Math.ceil(u.hp) + 1, nFx = v.fx.length, nC = v.corpses?.length ?? 0;
    if (v.hostileTo(F, u)) { u.lastAttackerTeam = (globalThis.POCAO_TIME || "jogador"); v.damage(u, dano, F, 0); }
    else v.damage(u, dano, null, 0);
    // engolido: sem jorro de sangue e sem corpo em cima da areia (o corpo foi para baixo)
    for (let i = v.fx.length - 1; i >= nFx; i--) if (v.fx[i].kind === "hit" || v.fx[i].kind === "death") v.fx.splice(i, 1);
    if (!v.isAlive(u) && v.corpses && v.corpses.length > nC) v.corpses.splice(nC);
    z.engolidos.push({ x: u.x, y: u.y, t: v.time, time: u.team || "aldeao" });
    z.eventos.push("engole"); v.sound?.("clash", u.x, u.y);
    if (forte && v.isAlive(u)) z.afundando.set(u, .5); else z.afundando.delete(u);
  }
  function passo(v, z, dt) {
    const t = v.time, A = AREIA, r = raio(z, t), on = ativa(z, t);
    const vistos = new Set();
    if (on && r > .2) for (const u of vitimas(v)) {
      if (Math.hypot(u.x - z.x, u.y - z.y) > r) continue;
      vistos.add(u);
      const s = Math.min(1, (z.afundando.get(u) || 0) + dt / A.afundar);
      z.afundando.set(u, s);
      u._sink = s; u._sinkAt = t; u._sinkZ = z.id;
      u._sinkSlow = t + .1; u._sinkSpeed = Math.max(.08, A.lento * (1 - s * .8));
      if (s >= A.semAtaque) u.cooldown = Math.max(u.cooldown || 0, .2);
      if (s >= 1 || u.hp - A.dps * dt <= 0) { engolir(v, z, u); continue; }
      Redemoinho.ferir(v, u, A.dps * dt, z.x, z.y);
    }
    // quem saiu (ou a areia secou): volta a subir
    for (const [u, s] of z.afundando) {
      if (vistos.has(u)) continue;
      const ns = s - dt / A.subir;
      if (ns <= 0 || !v.isAlive(u)) { z.afundando.delete(u); if (u._sinkZ === z.id) u._sink = 0; continue; }
      z.afundando.set(u, ns); u._sink = ns; u._sinkAt = t; u._sinkZ = z.id;
      u._sinkSlow = t + .1; u._sinkSpeed = Math.max(.25, .7 - ns * .5);
      if (ns >= A.semAtaque) u.cooldown = Math.max(u.cooldown || 0, .2);
    }
    if (t - z.t0 >= A.formar + A.duracao + A.secar + .3 && !z.afundando.size) z.fim = true;
  }
  // as SUAS tropas contornam a areia: o passo que entraria no círculo vira um passo pela borda
  function contornar(v, u, x0, y0, alvo) {
    if (!v.areias?.length) return;
    const t = v.time;
    for (const z of v.areias) {
      if ((z.team || "jogador") !== u.team) continue; // V181: só o time dono contorna a própria areia
      if (t - z.t0 < .05 || t - z.t0 > AREIA.formar + AREIA.duracao) continue;
      const R = AREIA.area + AREIA.desvio, d0 = Math.hypot(x0 - z.x, y0 - z.y), d1 = Math.hypot(u.x - z.x, u.y - z.y);
      if (d0 < R - AREIA.desvio * 2 || d1 >= R) continue; // já estava dentro (jogaram em cima): afunda; ou não entrou
      const passo = Math.hypot(u.x - x0, u.y - y0); u.x = x0; u.y = y0;
      if (!alvo || Math.hypot(alvo[0] - z.x, alvo[1] - z.y) < R) { if (u.goal && !u.route.length) u.goal = null; u.vx = u.vy = 0; continue; } // destino dentro: para na borda
      const nx = (x0 - z.x) / (d0 || 1), ny = (y0 - z.y) / (d0 || 1), gx = alvo[0] - x0, gy = alvo[1] - y0;
      let tx = -ny, ty = nx; if (tx * gx + ty * gy < 0) { tx = -tx; ty = -ty; }
      let x = x0 + tx * passo, y = y0 + ty * passo;
      const dd = Math.hypot(x - z.x, y - z.y) || 1; x = z.x + (x - z.x) / dd * R; y = z.y + (y - z.y) / dd * R;
      if (v.blocked?.(Math.floor(x), Math.floor(y))) continue;
      u.x = x; u.y = y; u.vx = tx; u.vy = ty;
      if (Math.abs(tx - ty) > .02) u.face = tx - ty > 0 ? 1 : -1;
    }
  }
  const tropaDentro = (v, x, y) => v.units.some(u => u.team === (globalThis.POCAO_TIME || "jogador") && !u.dead && Math.hypot(u.x - x, u.y - y) <= AREIA.area);
  return { podeJogar, jogar, passo, raio, ativa, contornar, tropaDentro };
})();

POCAO_MIRA.areia = {
  pode: (v, x, y) => AreiaMovedica.podeJogar(v, x, y), area: AREIA.area,
  // mira alaranjada: tem soldado seu dentro do círculo (vai afundar junto)
  get cor() { try { const a = typeof view !== "undefined" && view.potionAim; return a && AreiaMovedica.tropaDentro(village, a[0], a[1]) ? "#ff9a4a" : "#e8cf8f"; } catch (e) { return "#e8cf8f"; } }
};

// (o passo devagar e o desvio das suas tropas ficam em pocoes.js, no moveUnit que já existe)

Ganchos.camada(Village.prototype, "update", "areia:passo", update => function (dt) {
  const out = update.call(this, dt);
  if (this.world || !this.areias?.length) return out;
  for (const z of this.areias) comTimeDaPocao(z.team, () => AreiaMovedica.passo(this, z, dt));
  this.areias = this.areias.filter(z => !z.fim);
  return out;
});

// =================================================================== visual
// Camadas: chão (areia com grãos girando para o meio, espirais, borda molhada, boca escura,
// bolhas) → tropas (cortadas na linha da areia: só aparece o que está fora) → gola de areia
// na frente de cada um que afunda → respingos do frasco e da areia que engole alguém.
const AreiaVisual = (() => {
  const TAU = Math.PI * 2, estados = new Map();
  let cena = null, relogio = null;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const kx = () => TILE_X * Math.SQRT2, ky = () => TILE_Y * Math.SQRT2;
  const AREIAS = ["#d9b878", "#c9a464", "#e6cc92", "#b48c50", "#a07a44", "#efdcaa"];
  function estado(z) {
    let st = estados.get(z.id);
    if (!st) {
      const graos = [];
      for (let i = 0; i < 230; i++) graos.push({ a: rnd(0, TAU), r: Math.sqrt(Math.random()), cor: AREIAS[(Math.random() * AREIAS.length) | 0], tam: Math.random() < .2 ? 2 : 1, vel: rnd(.6, 1.4) });
      const pedras = [];
      for (let i = 0; i < 9; i++) pedras.push({ a: rnd(0, TAU), r: rnd(.35, .9), tam: rnd(1.5, 3) });
      st = { z, graos, pedras, bolhas: [], respingos: [], decos: [], golas: new Map(), giro: 0 };
      for (let i = 0; i < 26; i++) respingo(st, z.x, z.y, 1.2, true);
      estados.set(z.id, st);
    }
    return st;
  }
  function respingo(st, x, y, forca, frasco) {
    const a = rnd(0, TAU), v = rnd(.4, 1.6) * forca;
    st.respingos.push({ x, y, z: frasco ? 6 : 1, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rnd(40, 110) * forca, vida: 0, dur: rnd(.5, 1.1), tam: rnd(1.5, 3), cor: frasco && Math.random() < .25 ? "#8fd0c8" : AREIAS[(Math.random() * 4) | 0] });
  }
  const respingados = new WeakSet();
  function simular(dt) {
    for (const st of estados.values()) {
      const z = st.z, idade = cena.time - z.t0, R = AreiaMovedica.raio(z, cena.time);
      st.giro += dt;
      for (const g of st.graos) { g.a += dt * g.vel * (.25 + .5 * (1 - g.r)); g.r -= dt * .045 * g.vel; if (g.r < .06) { g.r = rnd(.85, 1); g.a = rnd(0, TAU); } }
      if (AreiaMovedica.ativa(z, cena.time) && Math.random() < dt * 5) st.bolhas.push({ a: rnd(0, TAU), r: Math.sqrt(Math.random()) * .75, vida: 0, dur: rnd(.6, 1.2), tam: rnd(1.5, 3.5) });
      for (const b of st.bolhas) b.vida += dt; st.bolhas = st.bolhas.filter(b => b.vida < b.dur);
      for (const p of st.respingos) { p.vida += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vz -= 260 * dt; p.z = Math.max(0, p.z + p.vz * dt); if (p.z === 0) { p.vx *= .8; p.vy *= .8; p.vz = 0; } }
      st.respingos = st.respingos.filter(p => p.vida < p.dur);
      // V193: a marca "já respingou" fica na tela (WeakSet), não no objeto da simulação — senão só o
      // celular que desenha muda o estado e o PvP acusa dessincronia.
      for (const e of z.engolidos) if (!respingados.has(e)) { respingados.add(e); for (let i = 0; i < 12; i++) respingo(st, e.x, e.y, .8); }
      // borda: grãos que a areia joga para fora enquanto cresce
      if (idade < AREIA.formar && Math.random() < dt * 30) { const a = rnd(0, TAU); respingo(st, z.x + Math.cos(a) * R, z.y + Math.sin(a) * R, .35); }
    }
  }
  function elipse(ctx, cx, cy, r, fill, stroke, w) {
    ctx.beginPath(); ctx.ellipse(cx, cy, r * kx(), r * ky(), 0, 0, TAU);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = w || 1; ctx.stroke(); }
  }
  const tela = (z, a, r) => project(z.x + Math.cos(a) * r, z.y + Math.sin(a) * r);
  function chao(ctx, st) {
    const z = st.z, t = cena.time, idade = t - z.t0, R = AreiaMovedica.raio(z, t);
    if (R <= .02) return;
    const fim = AREIA.formar + AREIA.duracao, seca = idade > fim ? Math.min(1, (idade - fim) / AREIA.secar) : 0;
    const [cx, cy] = project(z.x, z.y);
    ctx.save();
    ctx.globalAlpha = 1 - seca * .85;
    // 1. borda molhada (mais escura) e o corpo da areia com gradiente para o meio
    elipse(ctx, cx, cy + 1, R * 1.06, "#6e5530");
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1, ky() / kx());
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R * kx());
    g.addColorStop(0, seca ? "#a58654" : "#4a3720"); g.addColorStop(.18, "#8a6a3c"); g.addColorStop(.5, "#c4a062"); g.addColorStop(.85, "#d6b676"); g.addColorStop(1, "#b8955a");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R * kx(), 0, TAU); ctx.fill();
    // 2. espirais girando para o centro (a areia "puxando")
    if (!seca) {
      ctx.lineWidth = 1.4;
      for (let b = 0; b < 4; b++) {
        ctx.beginPath();
        for (let s = 0; s <= 24; s++) { const k = s / 24, rr = R * kx() * (1 - k * .9), a = st.giro * .9 + b * TAU / 4 + k * 3.2; const px = Math.cos(a) * rr, py = Math.sin(a) * rr; if (s) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
        ctx.strokeStyle = b % 2 ? "#efdcaa66" : "#7a5c3466"; ctx.stroke();
      }
    }
    ctx.restore();
    // 3. grãos (textura): giram e escorrem para o meio
    for (const gr of st.graos) {
      const rr = gr.r * R; if (rr > R * .98) continue;
      const [px, py] = tela(z, gr.a + (seca ? 0 : 0), rr);
      ctx.fillStyle = gr.cor; ctx.fillRect(Math.round(px), Math.round(py), gr.tam, gr.tam);
    }
    // pedrinhas e gravetos afundando junto
    for (const p of st.pedras) { const [px, py] = tela(z, p.a + st.giro * .2 * (1 - p.r), p.r * R); ctx.fillStyle = "#7d6a55"; ctx.fillRect(Math.round(px), Math.round(py), Math.round(p.tam), Math.round(p.tam * .7)); }
    // 4. a boca escura no meio
    if (!seca) { elipse(ctx, cx, cy, R * .2, "#2d2014"); elipse(ctx, cx, cy - .5, R * .12, "#1a120a"); }
    // 5. bolhas de ar estourando
    for (const b of st.bolhas) {
      const k = b.vida / b.dur, [px, py] = tela(z, b.a, b.r * R), s = b.tam * (k < .8 ? k / .8 : 1);
      ctx.globalAlpha = (1 - seca) * (k < .8 ? .9 : (1 - k) * 4);
      ctx.beginPath(); ctx.ellipse(px, py, s, s * .6, 0, 0, TAU); ctx.fillStyle = "#8a6a3c"; ctx.fill(); ctx.strokeStyle = "#efdcaa"; ctx.lineWidth = .8; ctx.stroke();
    }
    ctx.globalAlpha = 1 - seca * .85;
    // 6. borda clara (beirada levantada) — afinando ao secar, com rachaduras
    elipse(ctx, cx, cy, R, null, "#f0dca4", 1.5);
    if (seca > 0) { ctx.strokeStyle = "#6b5236"; ctx.lineWidth = 1; for (let i = 0; i < 7; i++) { const a = i * .9 + z.id; const [ax, ay] = tela(z, a, R * .2), [bx, by] = tela(z, a + .3, R * .85 * seca); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); } }
    // buraco escuro em volta de quem está afundando (a areia cedendo)
    for (const [u, k] of z.afundando) { const [ux, uy] = project(u.x, u.y); ctx.globalAlpha = .55 * Math.min(1, k * 3); ctx.beginPath(); ctx.ellipse(ux, uy, 10 + 4 * k, 4 + 1.5 * k, 0, 0, TAU); ctx.fillStyle = "#5a4224"; ctx.fill(); }
    ctx.globalAlpha = 1 - seca * .85;
    // 7. onde alguém foi engolido: o redemoinho de areia fechando
    for (const e of z.engolidos) { const k = (t - e.t) / 1.2; if (k > 1) continue; const [ex, ey] = project(e.x, e.y); ctx.globalAlpha = 1 - k; ctx.beginPath(); ctx.ellipse(ex, ey, 4 + k * 10, 2 + k * 5, 0, 0, TAU); ctx.strokeStyle = "#efdcaa"; ctx.lineWidth = 1.2; ctx.stroke(); }
    ctx.restore();
  }
  // gola de areia na FRENTE de quem afunda (o corpo aparece "dentro" da areia)
  function gola(ctx, u) {
    const s = u._sink || 0; if (s < .03) return;
    const [x, y] = project(u.x, u.y), t = cena.time, big = UNIT_TYPES[u.type]?.mounted ? 1.5 : 1, w = (10 + 3 * s) * big, h = 3.6 + 1.2 * s;
    ctx.save();
    ctx.beginPath(); ctx.ellipse(x, y, w, h, 0, 0, Math.PI); ctx.fillStyle = "#c9a464"; ctx.fill();
    ctx.beginPath(); ctx.ellipse(x, y, w, h, 0, 0, Math.PI); ctx.strokeStyle = "#efdcaa"; ctx.lineWidth = 1; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x, y - .5, w * .75, h * .55, 0, Math.PI, TAU); ctx.strokeStyle = "#6e5530"; ctx.stroke();
    for (let i = 0; i < 4; i++) { const a = t * 3 + i * 1.6 + u.id; ctx.fillStyle = AREIAS[i]; ctx.fillRect(Math.round(x + Math.cos(a) * w * .8), Math.round(y + Math.abs(Math.sin(a)) * h * .8), 1, 1); }
    ctx.restore();
  }
  function respingosDesenho(ctx, st) {
    ctx.save();
    for (const p of st.respingos) { const [x, y] = project(p.x, p.y, p.z), s = Math.round(p.tam); ctx.globalAlpha = Math.min(1, (p.dur - p.vida) * 3); ctx.fillStyle = p.cor; ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s); }
    ctx.restore();
  }
  function deco(st, nome, draw) { const d = { x: 0, y: 0, depth: 0, areia: nome, draw: ctx => { try { draw(ctx); } catch (e) { if (!deco.erro) { deco.erro = true; console.error("areia", nome, e); } } return null; } }; st.decos.push(d); return d; }
  function montar(v) {
    const lista = v.decos || (v.decos = []), usados = new Set();
    for (const st of estados.values()) {
      const z = st.z;
      if (!st.chao) st.chao = deco(st, "chao", ctx => chao(ctx, st));
      st.chao.x = z.x; st.chao.y = z.y; st.chao.depth = z.x + z.y - AREIA.area * 2 - 1; usados.add(st.chao);
      for (const [u] of z.afundando) {
        let d = st.golas.get(u);
        if (!d) { d = deco(st, "gola", ctx => gola(ctx, u)); st.golas.set(u, d); }
        d.x = u.x; d.y = u.y; d.depth = u.x + u.y + .004; usados.add(d);
      }
      for (const [u] of st.golas) if (!z.afundando.has(u)) st.golas.delete(u);
      if (!st.resp) st.resp = deco(st, "respingos", ctx => respingosDesenho(ctx, st));
      st.resp.x = z.x; st.resp.y = z.y; st.resp.depth = z.x + z.y + AREIA.area * 2 + 1; usados.add(st.resp);
    }
    for (let i = lista.length - 1; i >= 0; i--) if (lista[i].areia && !usados.has(lista[i])) lista.splice(i, 1);
    for (const d of usados) if (!lista.includes(d)) lista.push(d);
  }
  function preparar(view) {
    const v = view.village?.world || view.village; if (!v) return;
    if (!(v.areias?.length || estados.size)) return;
    const t = v.time, dt = Math.max(0, Math.min(.1, t - (relogio ?? t))); relogio = t; cena = v;
    for (const z of v.areias || []) estado(z);
    for (const [id, st] of estados) if (!v.areias?.includes(st.z) && !st.respingos.length) estados.delete(id);
    simular(dt); montar(v);
  }
  return { preparar, estados, gola };
})();

if (typeof VillageMap !== "undefined") Ganchos.camada(VillageMap.prototype, "prepareDrawables", "areia:camadas", base => function (...a) {
  try { AreiaVisual.preparar(this); } catch (e) { if (!this.areiaErro) { this.areiaErro = true; console.error(e); } }
  return base.apply(this, a);
});

// o corpo de quem afunda (tropa ou aldeão): desenhado mais baixo e cortado na linha da areia.
// Chamado pelos desenhos que já existem (pocoes.js: drawUnit; pixel-arte.js: drawWorker).
AreiaVisual.corpo = function (ctx, e, time, desenhar) {
  const s = e._sinkAt > time - .25 ? e._sink || 0 : 0;
  if (s < .03 || e._afundandoDesenho) return false;
  const [x, y] = project(e.x, e.y), big = !e.isWorker && UNIT_TYPES[e.type]?.mounted ? 1.4 : 1;
  const tremor = Math.sin(time * 18 + (e.id || 0)) * (1 - s) * .8; // debatendo-se
  ctx.save(); e._afundandoDesenho = true;
  try { ctx.beginPath(); ctx.rect(x - 60, y - 120, 120, 121); ctx.clip(); ctx.translate(tremor, s * 24 * big); desenhar(); }
  finally { e._afundandoDesenho = false; ctx.restore(); }
  return true;
};

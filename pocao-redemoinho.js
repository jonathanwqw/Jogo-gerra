"use strict";
// =========================================================
// Aldeia CC — V144: POÇÃO DO REDEMOINHO
// Uma poção que desmonta construções inimigas. Para testes, o jogador já começa com 1.
//
// REGRA DE ARREMESSO
//   Só pode cair onde alguma tropa sua enxerga: dentro de 80% do campo de visão (los)
//   de um soldado seu — infantaria, arqueiros, lanceiros, cavalaria. Máquinas de cerco
//   (bombarda, catapulta, besta, balista) e feras não contam.
//
// O QUE ACONTECE (máquina de estados de cada redemoinho)
//   queda      → a garrafa cai girando; sombra cresce; quebra levantando poeira
//   forma      → o redemoinho nasce pequeno e cresce (energia 0 → 1)
//   vagando    → procura a construção inimiga mais próxima e desliza até ela
//   devorando  → a construção desmonta "em ré" (as etapas de obra ao contrário),
//                tremendo; pedaços dela são arrancados e entram no redemoinho
//   (a casa cai) → os pedaços são arremessados; ele procura mais uma (até 2)
//   dissipando → perde força: o que gira é jogado para fora e cai; a poeira assenta
//
// ANIMAÇÃO EM CAMADAS — cada camada sabe das outras e da construção:
//   1 chão     (profundidade baixa)  rastro em espiral, sombra e anel de poeira no chão
//   2 fundo    (logo ANTES da casa)  metade de trás do funil + partículas atrás do eixo
//   3 casa     (o próprio prédio)    desmonte em ré, com tremor
//   4 frente   (logo DEPOIS da casa) metade da frente do funil + partículas na frente
// Uma partícula muda de camada sozinha quando dá a volta (frente ↔ fundo), então ela
// passa por trás da casa e volta pela frente. Fundo e frente usam a MESMA fase de giro,
// por isso as faixas do funil continuam uma na outra sem emenda.
// As partículas do chão pegam as cores do terreno embaixo (grama, terra, folhas);
// os pedaços da casa pegam as cores do desenho da própria construção.
// =========================================================
const REDEMOINHO = {
  visao: .8,            // fração do campo de visão da tropa onde a poção pode cair
  queda: .95,           // s: garrafa caindo
  forma: 1.1,           // s: nasce e cresce
  vagar: 9,             // s: tempo máximo procurando alvo
  busca: 5,             // casas: raio em que ele "sente" uma construção
  velocidade: 1.05,     // casas/s
  contato: .55,         // casas: distância até a área da construção para começar a devorar
  desmonte: 2.6,        // s base para desmontar (+ .55 s por casa de tamanho)
  maxAlvos: 2,          // construções por poção
  centroDano: .25,      // um Centro não desmonta: perde 25% da vida
  dissipa: 1.7,         // s
  altura: 175,          // px: altura do funil com força total
  raioBase: .22, raioTopo: 1.55, // casas: funil estreito embaixo, largo em cima
  maxParticulas: 520,
  // V146: círculo de dano em volta do funil — fere tropas, aldeões e construções inimigas
  area: 1.7,            // casas: raio do círculo
  areaDps: 6,           // vida por segundo em tropas e aldeões
  areaDpsPredio: 14     // vida por segundo em construções (a que está sendo devorada não conta)
};
const SEM_REDEMOINHO = new Set(["bombarda", "catapulta", "besta", "balista"]);
POCAO_EMBLEMA.redemoinho = { cor: "#fff6dc", px: [[7, 8], [8, 8], [9, 8], [9, 9], [8, 10], [7, 10], [7, 11], [8, 11], [9, 11], [10, 11], [8, 12]] };

// ---------------------------------------------------------------- regras
const Redemoinho = (() => {
  const raiz = v => v.world || v;
  function tropasQueVeem(v) {
    return v.units.filter(u => u.team === (globalThis.POCAO_TIME || "jogador") && !u.dead && u.hp > 0 && UNIT_TYPES[u.type] &&
      UNIT_TYPES[u.type].cls !== "cerco" && UNIT_TYPES[u.type].cls !== "fera" && !SEM_REDEMOINHO.has(u.type));
  }
  function alcance(v, u) { const s = typeof militarySpec === "function" ? militarySpec(v, u) : UNIT_TYPES[u.type]; return (s?.los || 4) * REDEMOINHO.visao; }
  // Quem enxerga o ponto (a tropa mais perto, ou null).
  function quemVe(v, x, y) {
    let melhor = null, d0 = Infinity;
    for (const u of tropasQueVeem(v)) { const r = alcance(v, u), d = Math.hypot(u.x - x, u.y - y); if (d <= r && d < d0) { melhor = u; d0 = d; } }
    return melhor;
  }
  function podeJogar(v, x, y) {
    if (!(v.potionStock().redemoinho > 0)) return "Você não tem a poção " + POCOES.tipos.redemoinho.nome + ".";
    if (!inside(Math.floor(x), Math.floor(y))) return "Não dá para jogar aí.";
    if (!tropasQueVeem(v).length) return "O " + POCOES.tipos.redemoinho.nome + " precisa de um soldado seu por perto (canhão e catapulta não servem).";
    if (!quemVe(v, x, y)) return "Fora da visão das suas tropas. Aproxime um soldado e jogue onde ele enxerga.";
    return null;
  }
  const hostil = (v, b) => !b.dead && v.hostileTo({ team: (globalThis.POCAO_TIME || "jogador") }, b);
  function alvos(v) { return v.combatBuildings().filter(b => hostil(v, b) && !b._redemoinho); }
  function distArea(b, x, y) { // distância até a área de chão da construção
    const s = b.size || (b.isHall ? HALL_SIZE : 1), dx = Math.max(b.x - x, 0, x - (b.x + s)), dy = Math.max(b.y - y, 0, y - (b.y + s));
    return Math.hypot(dx, dy);
  }
  const centro = b => { const s = b.size || (b.isHall ? HALL_SIZE : 1); return [b.x + s / 2, b.y + s / 2]; };

  function lancar(v, x, y) {
    const w = { id: (v.whirlSeq = (v.whirlSeq || 0) + 1), x, y, t0: v.time, fase: "queda", energia: 0, alvo: null, prog: 0, comidos: 0, desde: v.time, eventos: [] };
    (v.whirls || (v.whirls = [])).push(w);
    return w;
  }
  function soltar(w) { if (w.alvo) { delete w.alvo._redemoinho; w.alvo = null; } }
  function passo(v, w, dt) {
    const t = v.time, R = REDEMOINHO;
    if (w.fase === "queda") { if (t - w.t0 >= R.queda) { w.fase = "forma"; w.desde = t; w.eventos.push("quebra"); v.sound?.("catapultBreak", w.x, w.y); } return; }
    if (w.fase === "forma") { w.energia = Math.min(1, (t - w.desde) / R.forma); if (w.energia >= 1) { w.fase = "vagando"; w.desde = t; } return; }
    if (w.fase === "dissipando") { w.energia = Math.max(0, 1 - (t - w.desde) / R.dissipa); if (w.energia <= 0) w.fim = true; return; }
    if (w.fase === "vagando") {
      let melhor = null, d0 = R.busca;
      for (const b of alvos(v)) { const d = distArea(b, w.x, w.y); if (d < d0) { d0 = d; melhor = b; } }
      if (!melhor) { if (t - w.desde > (w.comidos ? R.vagar * .35 : R.vagar)) { w.fase = "dissipando"; w.desde = t; } return; }
      if (d0 <= R.contato) { // começou a devorar
        w.fase = "devorando"; w.desde = t; w.alvo = melhor; melhor._redemoinho = w; w.prog = 1; w.hp0 = melhor.hp;
        w.duracao = R.desmonte + .55 * (melhor.size || (melhor.isHall ? HALL_SIZE : 1));
        w.eventos.push("agarrou"); return;
      }
      const [cx, cy] = centro(melhor), d = Math.hypot(cx - w.x, cy - w.y) || 1, k = Math.min(1, R.velocidade * dt / d);
      w.x += (cx - w.x) * k; w.y += (cy - w.y) * k; return;
    }
    if (w.fase === "devorando") {
      const b = w.alvo;
      if (!b || b.dead) { soltar(w); w.fase = "vagando"; w.desde = t; return; }
      const [cx, cy] = centro(b); w.x += (cx - w.x) * Math.min(1, dt * 1.6); w.y += (cy - w.y) * Math.min(1, dt * 1.6);
      w.prog = Math.max(0, 1 - (t - w.desde) / w.duracao);
      if (b.isHall) { b.hp = Math.max(1, w.hp0 - b.maxHp * R.centroDano * (1 - w.prog)); b.hitAt = t; }
      else b.hitAt = t; // a vida só zera quando o desmonte termina (sem fogo de prédio ferido)
      if (w.prog > 0) return;
      w.eventos.push(b.isHall ? "centro" : "caiu"); soltar(w); w.comidos++;
      if (!b.isHall) { b.hp = 0; raiz(v).kill(b); v.sound?.("catapultBreak", cx, cy); }
      if (b.isHall || w.comidos >= R.maxAlvos) { w.fase = "dissipando"; w.desde = t; } else { w.fase = "vagando"; w.desde = t; }
    }
  }
  function jogar(v, x, y) { if (podeJogar(v, x, y)) return false; v.potionStock().redemoinho--; lancar(v, x, y); return true; }
  // V146: dano "silencioso" (sem jorro de sangue a cada quadro); o golpe final passa pelo dano normal.
  const FONTE = { get team() { return (globalThis.POCAO_TIME || "jogador"); } }; // V181: o time de quem jogou
  function ferir(v, t, amt, x, y) {
    if (!(amt > 0) || !v.isAlive(t)) return;
    if (t._frozen > v.time && typeof GELO !== "undefined") amt *= GELO.dano; // V150: congelado leva +30% (raio, redemoinho, areia, veneno)
    if (typeof Druida !== "undefined") { amt = Druida.bonus(t, amt, v.time); if (t._canalizando) Druida.interromper(v, t); } // V155
    t.lastAttackerTeam = (globalThis.POCAO_TIME || "jogador");
    if (t.hp - amt <= 0) { v.damage(t, Math.max(1, Math.ceil(t.hp)), FONTE, Math.atan2(t.y - y, t.x - x)); return; }
    t.hp -= amt; if (t.isBuilding) t.hitAt = v.time;
  }
  // alvos vivos e inimigos: tropas, aldeões de qualquer vila hostil e (opcional) construções
  function inimigos(v, predios) {
    const out = [];
    for (const lista of [v.units, v.workers, v.rival?.workers || [], v.gnomes?.workers || [], v.gnomes2?.workers || []]) for (const t of lista) if (v.isAlive(t) && v.hostileTo(FONTE, t)) out.push(t);
    if (predios) for (const b of v.combatBuildings()) if (!b.dead && v.hostileTo(FONTE, b)) out.push(b);
    return out;
  }
  function areaDano(v, w, dt) {
    if (!(w.energia > .3) || w.fase === "queda" || w.fase === "dissipando") return;
    const R = REDEMOINHO;
    for (const t of inimigos(v, true)) {
      if (t === w.alvo) continue;
      const d = t.isBuilding ? distArea(t, w.x, w.y) : Math.hypot(t.x - w.x, t.y - w.y);
      if (d > R.area) continue;
      ferir(v, t, (t.isBuilding ? R.areaDpsPredio : R.areaDps) * dt * w.energia, w.x, w.y);
    }
  }
  return { tropasQueVeem, alcance, quemVe, podeJogar, alvos, lancar, jogar, passo, soltar, centro, distArea, ferir, inimigos, areaDano };
})();

// V146: poções que só caem onde suas tropas enxergam (mira com anéis de visão + aviso no toque)
const POCAO_MIRA = { redemoinho: { pode: (v, x, y) => Redemoinho.podeJogar(v, x, y), area: REDEMOINHO.area, cor: "#efe2bf" } };

(() => {
  const P = Village.prototype;
  Ganchos.camada(P, "update", "redemoinho:passo", update => function (dt) {
    const out = update.call(this, dt);
    if (this.world || !this.whirls?.length) return out;
    for (const w of this.whirls) comTimeDaPocao(w.team, () => { Redemoinho.passo(this, w, dt); Redemoinho.areaDano(this, w, dt); });
    for (const w of this.whirls) if (w.fim) Redemoinho.soltar(w);
    this.whirls = this.whirls.filter(w => !w.fim);
    return out;
  });
})();

// ---------------------------------------------------------------- animação
const RedemoinhoVisual = (() => {
  const R = REDEMOINHO, TAU = Math.PI * 2;
  const POEIRA = ["#c9b48a", "#b39a6e", "#9c8358", "#d8c8a2", "#8a7350", "#e4d6b4"];
  const FOLHAS = ["#6f8a3a", "#8aa04a", "#5d7432", "#a8913e", "#b8782e", "#7c5a2a"];
  const estados = new Map();     // id do redemoinho → estado visual
  let relogio = null, cena = null;
  const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[(Math.random() * a.length) | 0];

  function coresDoChao(v, x, y) {
    const out = [];
    for (let i = 0; i < 6; i++) {
      const tx = Math.floor(x + rnd(-2, 2)), ty = Math.floor(y + rnd(-2, 2));
      try { if (typeof tileLook === "function" && inside(tx, ty) && !v.water?.wet?.[indexOfTile(tx, ty)]) out.push(tileLook(v, tx, ty).color); } catch (e) { /* sem amostra */ }
    }
    return out.length ? out : ["#6f8a44", "#7d9a4c"];
  }
  // Cores reais do desenho da construção (amostradas uma vez, do prédio inteiro).
  function coresDoPredio(b) {
    if (b._coresRedemoinho) return b._coresRedemoinho;
    const cores = [];
    try {
      const c = document.createElement("canvas"); c.width = 280; c.height = 300; const g = c.getContext("2d", { willReadFrequently: true });
      const s = b.size || HALL_SIZE, [px, py] = project(b.x + s / 2, b.y + s / 2); g.translate(140 - px, 230 - py);
      if (b.isHall) drawHall(g, b.owner && !b.owner.isGnomeFaction ? b.owner : { hall: b, team: b.team }); else drawStructure(g, b);
      const d = g.getImageData(0, 0, 280, 300).data;
      for (let k = 0; k < 400 && cores.length < 28; k++) { const i = ((Math.random() * 280 * 300) | 0) * 4; if (d[i + 3] > 220) cores.push("rgb(" + d[i] + "," + d[i + 1] + "," + d[i + 2] + ")"); }
    } catch (e) { /* sem leitura de pixels */ }
    return (b._coresRedemoinho = cores.length ? cores : ["#8a6a42", "#c9a46a", "#6b4f30", "#b76549", "#d9cfb6"]);
  }

  // Raio do funil na altura h (casas), com energia e.
  const raioFunil = (h, H) => R.raioBase + Math.pow(Math.max(0, h) / Math.max(1, H), 1.35) * (R.raioTopo - R.raioBase);
  // Balanço do eixo: o topo atrasa e oscila; todas as camadas usam a mesma conta.
  function eixo(st, h, H, t) {
    const k = h / Math.max(1, H), a = st.fase;
    return [Math.sin(t * 1.7 + a + k * 2.2) * .28 * k * k + st.inercia[0] * k, Math.cos(t * 1.3 + a * .7 + k * 1.8) * .22 * k * k + st.inercia[1] * k];
  }

  function novaParticula(st, tipo, extra) {
    const p = Object.assign({ tipo, th: rnd(0, TAU), r: rnd(.15, 1.1), h: rnd(0, 6), vh: 0, vida: 0, livre: false, vx: 0, vy: 0, vz: 0, gira: rnd(0, TAU), m: rnd(.7, 1.12), chao: 0 }, extra);
    if (st.particulas.length < R.maxParticulas) st.particulas.push(p);
    return p;
  }
  function soltarParticula(st, p, forca = 1) {
    if (p.livre) return;
    const [ox, oy] = eixo(st, p.h, st.H, st.t), wx = st.x + ox, wy = st.y + oy;
    const tang = (2.4 + 1.4 / (p.r + .3)) * p.r, out = rnd(.8, 2.2) * forca;
    p.livre = true; p.x = wx + Math.cos(p.th) * p.r; p.y = wy + Math.sin(p.th) * p.r;
    p.vx = -Math.sin(p.th) * tang + Math.cos(p.th) * out; p.vy = Math.cos(p.th) * tang + Math.sin(p.th) * out; p.vz = rnd(20, 90) * forca;
  }

  function estadoDe(v, w) {
    let st = estados.get(w.id);
    if (!st) { st = { id: w.id, x: w.x, y: w.y, t: 0, H: 0, fase: Math.random() * 10, inercia: [0, 0], particulas: [], chao: coresDoChao(v, w.x, w.y), giro: 0, eventos: 0, w }; estados.set(w.id, st); }
    return st;
  }

  // ---- simulação visual (uma vez por quadro, antes de desenhar as camadas) ----
  function simular(v, dt) {
    const vivos = new Set();
    for (const w of v.whirls || []) {
      const st = estadoDe(v, w); vivos.add(w.id); st.w = w; st.t += dt;
      // inércia: o topo se inclina para trás quando o redemoinho anda
      const mvx = (w.x - st.x) / Math.max(dt, 1e-3), mvy = (w.y - st.y) / Math.max(dt, 1e-3);
      st.inercia[0] += ((-mvx * .25) - st.inercia[0]) * Math.min(1, dt * 2); st.inercia[1] += ((-mvy * .25) - st.inercia[1]) * Math.min(1, dt * 2);
      st.x = w.x; st.y = w.y;
      const E = w.energia; st.H += (R.altura * E - st.H) * Math.min(1, dt * 3); st.giro += dt * (2 + 3 * E);
      // eventos da regra → reação visual
      for (; st.eventos < w.eventos.length; st.eventos++) {
        const ev = w.eventos[st.eventos];
        if (ev === "quebra") for (let i = 0; i < 46; i++) { const p = novaParticula(st, i % 5 ? "grao" : "torrao", { cor: pick(i % 2 ? POEIRA : st.chao), r: rnd(.05, .4), h: rnd(0, 4) }); soltarParticula(st, p, 1.4); p.vz = rnd(30, 120); }
        else if ((ev === "caiu" || ev === "centro") && st.alvo) {
          // a casa cai: o que girava é arremessado, e sai uma nuvem com os pedaços dela
          for (const p of st.particulas) if (p.tipo === "caco" || p.tipo === "tabua") soltarParticula(st, p, 1.6);
          const cores = coresDoPredio(st.alvo), s = st.alvo.size || 2;
          for (let i = 0; i < (ev === "caiu" ? 60 : 24); i++) {
            const p = novaParticula(st, i % 4 ? "caco" : "tabua", { cor: pick(cores), x: st.alvo.x + rnd(0, s), y: st.alvo.y + rnd(0, s), h: rnd(0, 40), tam: rnd(2, 5.5) });
            p.livre = true; const a = rnd(0, TAU), f = rnd(.6, 2.4); p.vx = Math.cos(a) * f; p.vy = Math.sin(a) * f; p.vz = rnd(40, 150);
          }
          for (let i = 0; i < 40; i++) { const p = novaParticula(st, "fumaca", { cor: pick(POEIRA), x: st.alvo.x + rnd(0, s), y: st.alvo.y + rnd(0, s), h: rnd(0, 20), tam: rnd(6, 13) }); p.livre = true; const a = rnd(0, TAU); p.vx = Math.cos(a) * .9; p.vy = Math.sin(a) * .9; p.vz = rnd(10, 35); p.leve = true; }
        }
      }
      if (w.alvo && st.alvo !== w.alvo) { st.alvo = w.alvo; coresDoPredio(w.alvo); }
      if (!w.alvo && w.fase !== "devorando") st.alvo = st.alvo && st.alvo.dead ? st.alvo : null;
      // fontes: o chão alimenta o funil; a casa alimenta quando está sendo devorada
      if (w.fase !== "queda" && w.fase !== "dissipando") {
        st.acc = (st.acc || 0) + dt * (34 + 70 * E);
        while (st.acc >= 1) {
          st.acc--;
          const u = Math.random();
          if (u < .62) novaParticula(st, "grao", { cor: pick(u < .3 ? st.chao : POEIRA), r: rnd(.5, 1.6), vh: rnd(45, 95) });
          else if (u < .84) novaParticula(st, "folha", { cor: pick(FOLHAS), r: rnd(.6, 1.7), vh: rnd(30, 70), tam: rnd(2, 3.5) });
          else novaParticula(st, "torrao", { cor: pick(st.chao), r: rnd(.5, 1.3), vh: rnd(18, 40), tam: rnd(2.5, 4), pesado: true });
        }
        if (w.fase === "devorando" && w.alvo) {
          const b = w.alvo, s = b.size || HALL_SIZE, cores = coresDoPredio(b);
          st.accCasa = (st.accCasa || 0) + dt * (20 + 26 * (1 - w.prog));
          while (st.accCasa >= 1) {
            st.accCasa--;
            // o pedaço sai de um ponto do prédio e é puxado para a órbita
            const px = b.x + rnd(0, s), py = b.y + rnd(0, s), dx = px - st.x, dy = py - st.y;
            // enquanto o telhado é arrancado, os pedaços saem da linha de corte; depois, da obra
            const hc = w.linhaCorte ? w.linhaCorte[3] * (26 + 52 * s) : rnd(4, 40 * w.prog + 6);
            novaParticula(st, Math.random() < .3 ? "tabua" : "caco", { cor: pick(cores), th: Math.atan2(dy, dx), r: Math.max(.3, Math.hypot(dx, dy)), h: hc + rnd(-4, 4), vh: rnd(15, 40), tam: rnd(2, 5), pesado: true, m: rnd(.8, 1.2) });
          }
        }
      }
      if (w.fase === "dissipando" && !st.soltou) { st.soltou = true; for (const p of st.particulas) if (p.pesado || Math.random() < .5) soltarParticula(st, p, .9); }
      // movimento das partículas
      const H = Math.max(8, st.H), giro = (w.fase === "dissipando" ? .6 + .4 * E : 1);
      let k = 0;
      for (const p of st.particulas) {
        p.vida += dt; p.gira += dt * (p.tipo === "folha" ? 9 : p.tipo === "tabua" ? 6 : 3);
        if (!p.livre) {
          const alvo = raioFunil(p.h, H) * p.m;
          p.r += (alvo - p.r) * Math.min(1, dt * (p.pesado ? 1.4 : 2.6));
          p.th += dt * (2.4 + 1.4 / (p.r + .3)) * giro * (1 + E * .6);
          p.h += dt * (p.vh * (.35 + .65 * E) + (p.tipo === "folha" ? Math.sin(p.vida * 7) * 18 : 0));
          const teto = p.pesado ? H * rnd(.45, .7) : H * 1.02;
          if (p.h > teto) { if (p.pesado || p.tipo === "folha") soltarParticula(st, p, .8); else p.fim = true; }
        } else {
          p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - dt * (p.leve ? 1.2 : .5); p.vy *= 1 - dt * (p.leve ? 1.2 : .5);
          p.vz -= dt * (p.leve ? 8 : p.tipo === "folha" ? 70 : 260); if (p.tipo === "folha") p.vz = Math.max(p.vz, -28);
          p.h += p.vz * dt;
          if (p.h <= 0) { p.h = 0; p.vz = 0; p.vx = p.vy = 0; p.chao += dt; if (p.chao > (p.tipo === "caco" || p.tipo === "tabua" ? 2.2 : .6)) p.fim = true; }
          if (p.leve && p.vida > 2.4) p.fim = true;
        }
        if (p.vida > 9) p.fim = true;
        if (!p.fim) st.particulas[k++] = p;
      }
      st.particulas.length = k;
    }
    // redemoinhos que acabaram: as partículas soltas ainda terminam de cair
    for (const [id, st] of estados) if (!vivos.has(id)) {
      if (!st.acabou) { st.acabou = true; for (const p of st.particulas) soltarParticula(st, p, .6); }
      st.t += dt; let k = 0;
      for (const p of st.particulas) { p.vida += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vz -= dt * (p.leve ? 8 : 200); p.h = Math.max(0, p.h + p.vz * dt); if (p.h === 0) p.chao += dt; if (!(p.chao > 1.5 || p.vida > 8)) st.particulas[k++] = p; }
      st.particulas.length = k; if (!k) estados.delete(id);
    }
  }

  // posição de tela de uma partícula presa (segue o eixo) ou livre
  function ondeEsta(st, p) {
    if (p.livre) return [p.x, p.y, p.h];
    const [ox, oy] = eixo(st, p.h, st.H, st.t);
    return [st.x + ox + Math.cos(p.th) * p.r, st.y + oy + Math.sin(p.th) * p.r, p.h];
  }
  // na frente do eixo (mais perto da câmera) = x+y maior que o do eixo naquela altura
  function naFrente(st, p) { if (p.livre) return p.x + p.y >= st.x + st.y; return Math.cos(p.th) + Math.sin(p.th) > 0; }

  function desenharParticula(ctx, st, p, alpha) {
    const [x, y, h] = ondeEsta(st, p), [sx, sy] = project(x, y, h);
    const fim = p.chao > 0 ? Math.max(0, 1 - p.chao / 2.2) : 1;
    ctx.globalAlpha = alpha * fim * Math.min(1, p.vida * 4);
    ctx.fillStyle = p.cor;
    const tam = p.tam || 1.6;
    if (p.tipo === "grao") { const s = p.h > 40 ? 1.4 : 2; ctx.fillRect(Math.round(sx), Math.round(sy), s, s); }
    else if (p.tipo === "folha") { const c = Math.cos(p.gira); ctx.fillRect(Math.round(sx - tam / 2), Math.round(sy), Math.max(1, Math.round(tam * Math.abs(c))), 2); ctx.fillStyle = "#00000033"; ctx.fillRect(Math.round(sx - tam / 2), Math.round(sy) + 2, Math.max(1, Math.round(tam * Math.abs(c))), 1); }
    else if (p.tipo === "torrao" || p.tipo === "caco") { const s = Math.round(tam); ctx.fillRect(Math.round(sx - s / 2), Math.round(sy - s / 2), s, s); ctx.fillStyle = "#1f171266"; ctx.fillRect(Math.round(sx - s / 2), Math.round(sy + s / 2) - 1, s, 1); }
    else if (p.tipo === "tabua") { ctx.save(); ctx.translate(Math.round(sx), Math.round(sy)); ctx.rotate(p.gira); ctx.fillRect(-tam * 1.4, -1, tam * 2.8, 2.4); ctx.restore(); }
    else if (p.tipo === "fumaca") { ctx.globalAlpha *= Math.max(0, 1 - p.vida / 2.4) * .55; const s = Math.round(tam * (1 + p.vida * .8)); ctx.fillRect(Math.round(sx - s / 2), Math.round(sy - s / 2), s, s); }
  }

  // ---- camada 1: chão ----
  function desenharChao(ctx, st) {
    const w = st.w, E = w ? w.energia : 0, t = st.t;
    if (!w) return;
    if (w.fase === "queda") {
      const k = Math.min(1, (w.t0 != null ? (cena.time - w.t0) : 0) / R.queda), [cx, cy] = project(st.x, st.y);
      ctx.globalAlpha = .25 + .35 * k; oval(ctx, cx, cy, 6 + 14 * k, 3 + 6 * k, "#00000066"); ctx.globalAlpha = 1; return;
    }
    const [cx, cy] = project(st.x, st.y);
    ctx.save();
    const desde = cena.time - (w.t0 + R.queda);
    if (desde < .7) { // a garrafa quebra: clarão, anel de choque e cacos de vidro
      const k = desde / .7;
      ctx.globalAlpha = (1 - k) * .9; oval(ctx, cx, cy - 2, 8 + k * 70, 4 + k * 30, null, "#fff6dc", 4 * (1 - k) + .5);
      if (k < .3) { ctx.globalAlpha = 1 - k / .3; oval(ctx, cx, cy - 8, 18, 12, "#efe2bfcc"); }
      for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + i, d = 4 + k * (26 + (i % 4) * 8), up = Math.sin(k * Math.PI) * (14 + (i % 3) * 7); ctx.globalAlpha = 1 - k; ctx.fillStyle = i % 3 ? "#d8e6ee" : "#b8a27a"; ctx.fillRect(Math.round(cx + Math.cos(a) * d * 1.4 - 1.5), Math.round(cy + Math.sin(a) * d * .7 - up - 1.5), 3, 3); }
    }
    ctx.globalAlpha = .28 * E; oval(ctx, cx, cy + 2, 46 * E + 8, 20 * E + 4, "#2a1f1455");
    // braços da espiral riscados no chão
    ctx.lineWidth = 2; ctx.strokeStyle = "#d8c8a2";
    for (let b = 0; b < 3; b++) {
      ctx.globalAlpha = .32 * E; ctx.beginPath();
      for (let i = 0; i <= 14; i++) { const k = i / 14, a = st.giro * 1.4 + b * TAU / 3 + k * 3.2, r = (.25 + k * 1.5) * E; const [px, py] = project(st.x + Math.cos(a) * r, st.y + Math.sin(a) * r); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
      ctx.stroke();
    }
    // V146: círculo de dano — borda de poeira que gira no chão, com traços correndo
    if (w.fase !== "dissipando" || E > .2) {
      const A = R.area * Math.min(1, E * 1.3), kx = TILE_X * Math.SQRT2, ky = TILE_Y * Math.SQRT2;
      ctx.save(); ctx.translate(cx, cy); ctx.scale(1, ky / kx);
      ctx.globalAlpha = .16 * E; ctx.fillStyle = "#3a2a18"; ctx.beginPath(); ctx.arc(0, 0, A * kx, 0, TAU); ctx.fill();
      ctx.globalAlpha = .8 * E; ctx.lineWidth = 4; ctx.strokeStyle = "#3e2e1e"; ctx.beginPath(); ctx.arc(0, 0, A * kx, 0, TAU); ctx.stroke();
      ctx.globalAlpha = .95 * E; ctx.lineWidth = 2.6; ctx.strokeStyle = "#f4ead0"; ctx.setLineDash([12, 9]); ctx.lineDashOffset = -st.giro * 26; ctx.beginPath(); ctx.arc(0, 0, A * kx, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      ctx.restore();
    }
    // anel de poeira rasteira
    for (let i = 0; i < 18; i++) { const a = st.giro * 2 + i * TAU / 18, r = (1.2 + Math.sin(t * 3 + i) * .15) * E, [px, py] = project(st.x + Math.cos(a) * r, st.y + Math.sin(a) * r, 2 + (i % 3)); ctx.globalAlpha = .35 * E; ctx.fillStyle = POEIRA[i % POEIRA.length]; ctx.fillRect(Math.round(px), Math.round(py), 3, 2); }
    ctx.restore();
  }

  // ---- funil: metade de trás (lado = -1) ou da frente (lado = 1), mesma fase ----
  function desenharFunil(ctx, st, lado) {
    const w = st.w; if (!w || w.fase === "queda") return;
    const E = w.energia, H = st.H; if (H < 4) return;
    const N = 16;
    // névoa do corpo: silhueta entre as fatias
    const esq = [], dir = [];
    for (let i = 0; i <= N; i++) {
      const h = H * i / N, [ox, oy] = eixo(st, h, H, st.t), r = raioFunil(h, H) * (.85 + .15 * E);
      // extremos de tela da elipse: no isométrico ficam nas direções (1,-1) e (-1,1)
      esq.push(project(st.x + ox - r * .707, st.y + oy + r * .707, h)); dir.push(project(st.x + ox + r * .707, st.y + oy - r * .707, h));
    }
    ctx.save();
    const corpo = () => { ctx.beginPath(); esq.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); for (let i = dir.length - 1; i >= 0; i--) ctx.lineTo(dir[i][0], dir[i][1]); ctx.closePath(); };
    if (lado < 0) {
      // fundo: corpo de poeira mais denso, com o miolo mais escuro (dá volume)
      ctx.globalAlpha = .34 * E; ctx.fillStyle = "#a08a62"; corpo(); ctx.fill();
      ctx.globalAlpha = .18 * E; ctx.fillStyle = "#6e5a3c"; ctx.beginPath();
      for (let i = 0; i <= N; i++) { const a = esq[i], b2 = dir[i], m = [(a[0] * 2 + b2[0]) / 3, a[1]]; i ? ctx.lineTo(...m) : ctx.moveTo(...m); }
      for (let i = N; i >= 0; i--) { const a = esq[i], b2 = dir[i]; ctx.lineTo((a[0] + b2[0] * 2) / 3, b2[1]); }
      ctx.closePath(); ctx.fill();
    } else {
      // frente: véu claro, mais forte nas bordas (a luz bate de lado)
      ctx.globalAlpha = .16 * E; ctx.fillStyle = "#efe2bf"; corpo(); ctx.fill();
      ctx.globalAlpha = .5 * E; ctx.lineWidth = 2; ctx.strokeStyle = "#f4ead0"; ctx.beginPath(); esq.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke();
      ctx.strokeStyle = "#7a6444"; ctx.beginPath(); dir.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke();
    }
    // faixas que giram: cada fatia tem 3 faixas; desenha só os trechos deste lado
    for (let i = 1; i <= N; i++) {
      const h = H * i / N, [ox, oy] = eixo(st, h, H, st.t), r = raioFunil(h, H) * (.9 + .1 * Math.sin(st.t * 5 + i)), velo = st.giro * (1.6 + 1.2 / (r + .3));
      for (let j = 0; j < 3; j++) {
        const a0 = velo + j * TAU / 3 + i * .55, comp = 1.1 + .4 * Math.sin(i + j);
        let aberto = false;
        // cada faixa: um traço escuro por baixo e um claro por cima (leitura de pixel art)
        for (const passada of [0, 1]) {
        ctx.lineWidth = (i < 4 ? 2.4 : 3.2) + (passada ? 0 : 1.6);
        ctx.strokeStyle = passada ? (lado < 0 ? POEIRA[(i + j) % 3 + 1] : (j ? "#efe2bf" : "#fff6dc")) : (lado < 0 ? "#4a3a26" : "#6e5a3c");
        ctx.globalAlpha = (lado < 0 ? .55 : .85) * E * (.5 + .5 * i / N) * (passada ? 1 : .45);
        aberto = false;
        ctx.beginPath();
        for (let s = 0; s <= 6; s++) {
          const a = a0 + comp * s / 6, frente = Math.cos(a) + Math.sin(a) > 0;
          if ((lado > 0) !== frente) { aberto = false; continue; }
          const [px, py] = project(st.x + ox + Math.cos(a) * r, st.y + oy + Math.sin(a) * r, h);
          if (!aberto) { ctx.moveTo(px, py + (passada ? 0 : 1)); aberto = true; } else ctx.lineTo(px, py + (passada ? 0 : 1));
        }
        ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  function desenharGarrafa(ctx, st) {
    const w = st.w; if (!w || w.fase !== "queda") return;
    const k = Math.min(1, (cena.time - w.t0) / R.queda), [cx, cy] = project(st.x, st.y), alt = 300 * (1 - k * k), s = pocaoSprite("redemoinho");
    for (let i = 1; i <= 5; i++) { const kk = Math.max(0, k - i * .04), hh = 300 * (1 - kk * kk); ctx.globalAlpha = (1 - i / 6) * .5; ctx.fillStyle = POEIRA[i % 3]; ctx.fillRect(cx - 2 + Math.sin(i * 3 + k * 20) * 3, cy - hh - 18, 4, 4); }
    ctx.globalAlpha = 1;
    if (s) { ctx.save(); ctx.translate(cx, cy - alt - 16); ctx.rotate(k * 11); ctx.imageSmoothingEnabled = false; ctx.drawImage(s, -17, -17, 34, 34); ctx.restore(); }
  }

  // ---- camadas 2 e 4: fundo e frente ----
  function camadaFundo(ctx, st) {
    desenharFunil(ctx, st, -1);
    ctx.save(); for (const p of st.particulas) if (!naFrente(st, p)) desenharParticula(ctx, st, p, .85); ctx.restore(); ctx.globalAlpha = 1;
  }
  function camadaFrente(ctx, st) {
    ctx.save(); for (const p of st.particulas) if (naFrente(st, p)) desenharParticula(ctx, st, p, 1); ctx.restore();
    desenharFunil(ctx, st, 1); desenharGarrafa(ctx, st); ctx.globalAlpha = 1;
  }

  // Profundidade de cada camada, decidida junto com a da construção agarrada:
  // fundo logo antes do prédio, frente logo depois. Sem prédio: em volta do eixo.
  function profundidades(st) {
    const base = st.x + st.y, b = st.w?.alvo && !st.w.alvo.dead ? st.w.alvo : null;
    if (!b) return [base - 3, base - .02, base + .02];
    const d = b.isHall ? b.x + b.y + 6.5 : buildingDepth(b);
    return [Math.min(base, d) - 3, d - .001, d + .001];
  }
  // Os decos: três por redemoinho, reaproveitados entre quadros.
  function decos(v) {
    const lista = v.decos || (v.decos = []);
    for (const [id, st] of estados) {
      if (!st.decos) {
        st.decos = [
          { x: 0, y: 0, depth: 0, redemoinho: true, draw: ctx => { desenharChao(ctx, st); return null; } },
          { x: 0, y: 0, depth: 0, redemoinho: true, draw: ctx => { camadaFundo(ctx, st); return null; } },
          { x: 0, y: 0, depth: 0, redemoinho: true, draw: ctx => { camadaFrente(ctx, st); return null; } }
        ];
        lista.push(...st.decos);
      }
      const ds = profundidades(st);
      st.decos.forEach((d, i) => { d.x = st.x; d.y = st.y; d.depth = ds[i]; });
    }
    for (let i = lista.length - 1; i >= 0; i--) { const d = lista[i]; if (d.redemoinho && ![...estados.values()].some(st => st.decos?.includes(d))) lista.splice(i, 1); }
  }

  // chamado no começo do desenho do mapa: avança a simulação e posiciona as camadas
  function preparar(view) {
    const v = view.village?.world || view.village; if (!v) return;
    if (!(v.whirls?.length) && !estados.size) return;
    const t = v.time, dt = Math.max(0, Math.min(.1, t - (relogio ?? t))); relogio = t;
    cena = v; simular(v, dt); decos(v);
  }
  return { preparar, estados, coresDoPredio, raioFunil };
})();

// ---- camada 3: a construção desmonta em ré, tremendo ----
// Duas subcamadas que se conhecem:
//   obra   — o desenho de construção da própria casa, voltando as etapas (andaimes, paredes, base)
//   pronta — o sprite da casa terminada por cima, ARRANCADO de cima para baixo: o telhado
//            some primeiro e a linha de corte desce junto com o andamento da obra em ré.
//            Na linha de corte nascem os pedaços que o redemoinho puxa (pocao-redemoinho, simular).
// Primeiros 45% do desmonte: a casa pronta vai sendo arrancada sobre a obra em ~90%.
// Depois: só a obra, voltando da estrutura até o chão.
const DESMONTE_ARRANCAR = .45;
Ganchos.camada(globalThis, "drawStructure", "redemoinho:desmonte", base => function (ctx, b, ghost = null) {
  const w = b && !ghost ? b._redemoinho : null;
  if (!w || b.isHall) return base(ctx, b, ghost);
  const p = w.prog, s = b.size || 2, k = Math.max(0, (p - (1 - DESMONTE_ARRANCAR)) / DESMONTE_ARRANCAR); // 1 → 0 enquanto arranca
  const obra = p > 1 - DESMONTE_ARRANCAR ? .55 + .4 * k : Math.max(.02, p / (1 - DESMONTE_ARRANCAR) * .55);
  const art = b._arteDesmonte || (b._arteDesmonte = {});
  Object.assign(art, b, { done: false, progress: obra, _redemoinho: null, owner: b.owner });
  const t = (typeof village !== "undefined" ? village.time : 0), forca = 1 + 2.6 * (1 - p);
  ctx.save(); ctx.translate(Math.round(Math.sin(t * 47) * forca), Math.round(Math.cos(t * 39) * forca * .5));
  try {
    let forma = base(ctx, art, null);
    if (k > 0) {
      const topo = project(b.x + s / 2, b.y + s / 2, 26 + 52 * s)[1], chao = project(b.x + s, b.y + s)[1];
      const corte = topo + (1 - k) * (chao - topo) * .92;
      w.linhaCorte = [b.x, b.y, s, (chao - corte) / Math.max(1, chao - topo)]; // altura relativa do corte, para os pedaços
      ctx.save(); ctx.beginPath(); ctx.rect(-1e6, corte, 2e6, 2e6); ctx.clip();
      ctx.globalAlpha *= .55 + .45 * k;
      forma = base(ctx, b, null) || forma;
      ctx.restore();
      // borda rasgada na linha de corte
      ctx.fillStyle = "#3a2a1a"; ctx.globalAlpha = .55;
      const [x0] = project(b.x, b.y + s), [x1] = project(b.x + s, b.y);
      for (let x = Math.floor(x0); x < x1; x += 3) ctx.fillRect(x, Math.round(corte + Math.sin(x * 1.7 + t * 20) * 1.5), 2, 2);
      ctx.globalAlpha = 1;
    } else w.linhaCorte = null;
    return forma;
  } finally { ctx.restore(); }
});
// O desenho do mapa prepara as camadas antes de ordenar o que vai na tela.
if (typeof VillageMap !== "undefined") Ganchos.camada(VillageMap.prototype, "prepareDrawables", "redemoinho:camadas", base => function (...a) {
  try { RedemoinhoVisual.preparar(this); } catch (e) { if (!this.redemoinhoErro) { this.redemoinhoErro = true; console.error(e); } }
  return base.apply(this, a);
});

// ---- mira: anéis de visão das tropas que servem e a cor do ponto (pode / não pode) ----
Ganchos.camada(globalThis, "drawParticles", "redemoinho:mira", base => function (ctx, view) {
  base(ctx, view);
  try {
    const regra = typeof Pocoes !== "undefined" ? POCAO_MIRA[Pocoes.armed] : null;
    if (!regra || !view?.village) return;
    const v = view.village, kx = TILE_X * Math.SQRT2, ky = TILE_Y * Math.SQRT2, t = v.time; globalThis.POCAO_TIME = v.team || "jogador"; // V181: a mira é de quem está nesta tela
    ctx.save();
    for (const u of Redemoinho.tropasQueVeem(v)) {
      const r = Redemoinho.alcance(v, u), [ux, uy] = project(u.x, u.y);
      ctx.save(); ctx.translate(ux, uy); ctx.scale(1, ky / kx); ctx.globalAlpha = .55; ctx.setLineDash([6, 6]); ctx.lineDashOffset = -t * 12; ctx.lineWidth = 2; ctx.strokeStyle = "#efe2bf";
      ctx.beginPath(); ctx.arc(0, 0, r * kx, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = .07; ctx.fillStyle = "#efe2bf"; ctx.fill(); ctx.restore();
    }
    if (view.potionAim) {
      const [x, y] = view.potionAim, ok = !regra.pode(v, x, y), [ax, ay] = project(x, y);
      if (ok && regra.area) { ctx.save(); ctx.translate(ax, ay); ctx.scale(1, ky / kx); ctx.globalAlpha = .5; ctx.setLineDash([8, 6]); ctx.lineDashOffset = t * 10; ctx.lineWidth = 2; ctx.strokeStyle = regra.cor || "#efe2bf"; ctx.beginPath(); ctx.arc(0, 0, regra.area * kx, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
      ctx.globalAlpha = .95; ctx.lineWidth = 3; ctx.strokeStyle = ok ? "#efe2bf" : "#ff6a50";
      if (!ok) { ctx.beginPath(); ctx.moveTo(ax - 9, ay - 5); ctx.lineTo(ax + 9, ay + 5); ctx.moveTo(ax + 9, ay - 5); ctx.lineTo(ax - 9, ay + 5); ctx.stroke(); }
      else { ctx.beginPath(); for (let i = 0; i < 3; i++) { const a = t * 4 + i * 2.09; ctx.moveTo(ax + Math.cos(a) * 6, ay + Math.sin(a) * 3); ctx.lineTo(ax + Math.cos(a + .9) * 14, ay + Math.sin(a + .9) * 7); } ctx.stroke(); }
    }
    ctx.restore();
  } catch (e) { /* camada visual */ } finally { globalThis.POCAO_TIME = undefined; }
});

// ---- toque: se não pode, explica e continua com a poção armada ----
if (typeof useMap === "function") Ganchos.camada(globalThis, "useMap", "redemoinho:toque", base => function (x, y, modifier, touch) {
  const regra = typeof Pocoes !== "undefined" ? POCAO_MIRA[Pocoes.armed] : null;
  if (regra && typeof view !== "undefined") {
    const [wx, wy] = unproject(...view.worldAt(x, y)), erro = comTimeDaPocao(village.team, () => regra.pode(village, wx, wy));
    if (erro) { showToast(erro); return; }
  }
  return base(x, y, modifier, touch);
});

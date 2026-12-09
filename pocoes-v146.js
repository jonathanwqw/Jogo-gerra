"use strict";
// =========================================================
// Aldeia CC — V146: POÇÃO DO RAIO e POÇÃO DE RAÍZES
// Mesma regra do Redemoinho: só caem onde uma tropa sua enxerga (80% da visão; cerco não conta).
//
// RAIO — linha do tempo
//   carga   (0 → .5 s)   o céu escurece, a luz se junta no chão, "líderes" descem e somem
//   golpe   (.5 s)       o raio desce de MUITO acima da tela (nunca se vê o começo dele);
//                        clarão na tela, dano em área = metade do que o redemoinho causa
//                        no seu círculo (REDEMOINHO.areaDps × 8 s ÷ 2)
//   retorno (.5 → .95 s) o mesmo canal pisca mais duas vezes (descargas de retorno)
//   corrente             a corrente pula do ponto do golpe para o inimigo mais perto e
//                        dali para o próximo, a cada .45 s, até 6 inimigos, sempre dentro
//                        do campo (círculo elétrico no chão). Cada um fica eletrizado 3 s:
//                        dano contínuo (todo quadro), anda a 35% e não ataca. ≈ 5 s ao todo.
// Camadas do raio:  chão (marca de queimado, poça de luz, campo elétrico) → objetos do mapa →
//                   céu (escurecimento com "furo" de luz, canal com 3 brilhos + núcleo,
//                   galhos, faíscas, arcos da corrente, luz por cima de quem está perto)
//
// RAÍZES — linha do tempo
//   tremor  (0 → .45 s)  rachaduras correm do centro, torrões pulam
//   brotar  (.45 → 1.1)  raízes rasgam o chão; nas pernas de cada inimigo nasce uma raiz
//                        que se enrola (atrás e na frente dele: camadas separadas)
//   preso   (6 s)        quem está no círculo não anda nem ataca; quem entra fica preso
//   recolher(.7 s)       as raízes voltam para a terra esfarelando; as rachaduras fecham
// =========================================================
const RAIO = {
  carga: .5, retorno: .45,
  golpeRaio: 1.5,                              // casas
  golpeDano: Math.round(REDEMOINHO.areaDps * 8 / 2), // metade do redemoinho
  campo: 4.5,                                  // casas: até onde a corrente pula
  saltos: 6, intervalo: .45, eletriza: 3, dps: 8,
  marca: 7                                     // s: a marca de queimado no chão
};
const RAIZES = { area: 1.9, tremor: .45, brotar: .65, duracao: 6, recolher: .7, dps: 1.5 };

const PocoesV146 = (() => {
  const F = { get team() { return (globalThis.POCAO_TIME || "jogador"); } }; // V181: o time de quem jogou
  function podeJogar(v, kind, x, y) {
    const nome = POCOES.tipos[kind].nome;
    if (!(v.potionStock()[kind] > 0)) return "Você não tem a poção " + nome + ".";
    if (!inside(Math.floor(x), Math.floor(y))) return "Não dá para jogar aí.";
    if (!Redemoinho.tropasQueVeem(v).length) return "A poção " + nome + " precisa de um soldado seu por perto (canhão e catapulta não servem).";
    if (!Redemoinho.quemVe(v, x, y)) return "Fora da visão das suas tropas. Aproxime um soldado e jogue onde ele enxerga.";
    return null;
  }
  function jogar(v, kind, x, y) {
    if (podeJogar(v, kind, x, y)) return false;
    v.potionStock()[kind]--;
    const id = (v.pocaoSeq = (v.pocaoSeq || 0) + 1);
    if (kind === "raio") (v.raios || (v.raios = [])).push({ id, x, y, t0: v.time, golpe: false, presos: [], ultimo: [x, y], proximo: v.time + RAIO.carga + .1, eventos: [] });
    else (v.raizes || (v.raizes = [])).push({ id, x, y, t0: v.time, presos: [], eventos: [] });
    return true;
  }
  const vivo = (v, t) => v.isAlive(t) && v.hostileTo(F, t);

  function passoRaio(v, r, dt) {
    const t = v.time, idade = t - r.t0;
    if (!r.golpe && idade >= RAIO.carga) {
      r.golpe = true; r.eventos.push("golpe"); v.sound?.("raioCai", r.x, r.y); r.trovao = t + .7; // V152: estalo agora, trovoada logo depois
      for (const alvo of Redemoinho.inimigos(v, true)) {
        const d = alvo.isBuilding ? Redemoinho.distArea(alvo, r.x, r.y) : Math.hypot(alvo.x - r.x, alvo.y - r.y);
        if (d <= RAIO.golpeRaio) Redemoinho.ferir(v, alvo, RAIO.golpeDano * (alvo.isBuilding ? 1 : 1 - .4 * d / RAIO.golpeRaio), r.x, r.y);
      }
    }
    // a corrente: um salto por vez, sempre para o inimigo mais perto do último, dentro do campo
    if (r.golpe && r.presos.length < RAIO.saltos && t >= r.proximo && !r.semAlvo) {
      let melhor = null, d0 = Infinity;
      for (const u of Redemoinho.inimigos(v, false)) {
        if (r.presos.some(p => p.u === u) || Math.hypot(u.x - r.x, u.y - r.y) > RAIO.campo) continue;
        const d = Math.hypot(u.x - r.ultimo[0], u.y - r.ultimo[1]); if (d < d0) { d0 = d; melhor = u; }
      }
      if (melhor) { r.presos.push({ u: melhor, de: r.ultimo.slice(), desde: t, ate: t + RAIO.eletriza }); r.ultimo = [melhor.x, melhor.y]; r.proximo = t + RAIO.intervalo; r.eventos.push("salto"); if (r.presos.length === 1) v.sound?.("raioCorrente", melhor.x, melhor.y); else v.sound?.("clash", melhor.x, melhor.y, null, { gain: .5 }); } // V152: o chiado elétrico começa no 1º salto
      else r.semAlvo = true;
    }
    if (r.trovao && t >= r.trovao) { r.trovao = null; v.sound?.("raioTrovoada", r.x, r.y); }
    for (const p of r.presos) {
      if (t >= p.ate) continue;
      if (vivo(v, p.u)) { p.u._shock = Math.max(p.u._shock || 0, p.ate); p.u.cooldown = Math.max(p.u.cooldown || 0, .15); Redemoinho.ferir(v, p.u, RAIO.dps * dt, p.u.x, p.u.y); p.x = p.u.x; p.y = p.u.y; }
      else p.morto = true;
    }
    const fimCorrente = r.presos.length ? Math.max(...r.presos.map(p => p.ate)) : r.t0 + RAIO.carga + 1.2;
    if (r.golpe && (r.semAlvo || r.presos.length >= RAIO.saltos) && t > fimCorrente && idade > RAIO.carga + 1.2) r.fim = true;
  }

  function passoRaizes(v, z, dt) {
    const t = v.time, idade = t - z.t0, R = RAIZES, solta = R.tremor + R.brotar * .5, fim = R.tremor + R.brotar + R.duracao;
    if (idade >= solta && idade < fim) {
      for (const u of Redemoinho.inimigos(v, false)) {
        if (!v.units.includes(u) || Math.hypot(u.x - z.x, u.y - z.y) > R.area) continue;
        let p = z.presos.find(q => q.u === u);
        if (!p) { p = { u, desde: t, x: u.x, y: u.y, ang: Math.random() * 6.283 }; z.presos.push(p); z.eventos.push("prende"); }
      }
      for (const p of z.presos) if (vivo(v, p.u)) {
        p.u._rooted = t + .1; p.u.cooldown = Math.max(p.u.cooldown || 0, .15); p.u.route = []; p.u.vx = p.u.vy = 0;
        Redemoinho.ferir(v, p.u, R.dps * dt, z.x, z.y); p.x = p.u.x; p.y = p.u.y;
      } else p.morto = true;
    }
    if (idade >= fim + R.recolher + .2) z.fim = true;
  }

  return { podeJogar, jogar, passoRaio, passoRaizes };
})();

POCAO_MIRA.raio = { pode: (v, x, y) => PocoesV146.podeJogar(v, "raio", x, y), area: RAIO.campo, cor: "#bcd8ff" };
POCAO_MIRA.raizes = { pode: (v, x, y) => PocoesV146.podeJogar(v, "raizes", x, y), area: RAIZES.area, cor: "#cfe39a" };

Ganchos.camada(Village.prototype, "update", "raio-raizes:passo", update => function (dt) {
  const out = update.call(this, dt);
  if (this.world) return out;
  if (this.raios?.length) { for (const r of this.raios) comTimeDaPocao(r.team, () => PocoesV146.passoRaio(this, r, dt)); this.raios = this.raios.filter(r => !r.fim); }
  if (this.raizes?.length) { for (const z of this.raizes) comTimeDaPocao(z.team, () => PocoesV146.passoRaizes(this, z, dt)); this.raizes = this.raizes.filter(z => !z.fim); }
  return out;
});

// =================================================================== visual
const PocoesV146Visual = (() => {
  const TAU = Math.PI * 2, kx = () => TILE_X * Math.SQRT2, ky = () => TILE_Y * Math.SQRT2;
  const raios = new Map(), raizes = new Map();
  let relogio = null, cena = null;
  // aleatório com semente: o mesmo canal do raio se repete em cada piscada até trocar a semente
  function semente(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const rnd = (a, b) => a + Math.random() * (b - a);
  const elipse = (ctx, x, y, r, preencher, traco, largura) => { ctx.save(); ctx.translate(x, y); ctx.scale(1, ky() / kx()); ctx.beginPath(); ctx.arc(0, 0, r * kx(), 0, TAU); if (preencher) { ctx.fillStyle = preencher; ctx.fill(); } if (traco) { ctx.lineWidth = largura || 2; ctx.strokeStyle = traco; ctx.stroke(); } ctx.restore(); };

  // ---------------------------------------------------------------- RAIO
  // Canal em zigue-zague por deslocamento do ponto médio, com galhos que descem e somem.
  function canal(x0, y0, x1, y1, rand, nivel, desvio) {
    let pts = [[x0, y0], [x1, y1]];
    for (let n = 0; n < nivel; n++) {
      const novo = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1], [bx, by] = pts[i], L = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / (L || 1), ny = (bx - ax) / (L || 1), d = (rand() - .5) * L * desvio;
        novo.push([(ax + bx) / 2 + nx * d, (ay + by) / 2 + ny * d], pts[i]);
      }
      pts = novo;
    }
    return pts;
  }
  function montarRaio(st, ix, iy) {
    const rand = semente(st.semente), topo = [ix + (rand() - .5) * 260, iy - 2600];
    const tronco = canal(topo[0], topo[1], ix, iy, rand, 8, .34);
    const galhos = [];
    for (let g = 0; g < 7; g++) {
      const i = 30 + Math.floor(rand() * (tronco.length - 50)), [ax, ay] = tronco[i], lado = rand() < .5 ? -1 : 1;
      const comp = 60 + rand() * 220, ang = Math.PI / 2 + lado * (.35 + rand() * .6);
      const pts = canal(ax, ay, ax + Math.cos(ang) * comp, ay + Math.sin(ang) * comp, rand, 5, .5);
      galhos.push({ pts, peso: .35 + rand() * .45 });
      if (rand() < .5) { const j = Math.floor(pts.length * (.3 + rand() * .4)), [bx, by] = pts[j], a2 = ang + lado * (.4 + rand() * .5); galhos.push({ pts: canal(bx, by, bx + Math.cos(a2) * comp * .5, by + Math.sin(a2) * comp * .5, rand, 4, .5), peso: .22 }); }
    }
    st.tronco = tronco; st.galhos = galhos;
  }
  // brilho em passes: halo largo azul → meio → miolo claro → núcleo branco
  function tracarEletrico(ctx, pts, forca, escala = 1) {
    if (forca <= 0 || pts.length < 2) return;
    const caminho = () => { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); };
    ctx.save(); ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.globalCompositeOperation = "lighter";
    for (const [w, cor, a] of [[26, "#3d6dff", .09], [13, "#6aa2ff", .2], [6, "#a9ccff", .5]]) { ctx.globalAlpha = a * forca; ctx.lineWidth = w * escala; ctx.strokeStyle = cor; caminho(); ctx.stroke(); }
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = Math.min(1, forca * 1.2); ctx.lineWidth = 2.2 * escala; ctx.strokeStyle = "#ffffff"; caminho(); ctx.stroke();
    ctx.restore();
  }
  // força do canal: o golpe e duas descargas de retorno
  function brilhoCanal(idade) {
    const g = idade - RAIO.carga; if (g < 0) return 0;
    const pulsos = [[0, .13, 1], [.2, .07, .85], [.36, .06, .7]];
    let f = 0; for (const [a, d, p] of pulsos) if (g >= a && g < a + d) f = Math.max(f, p * (1 - (g - a) / d * .5));
    return f;
  }
  function estadoRaio(r) {
    let st = raios.get(r.id);
    if (!st) { st = { r, id: r.id, x: r.x, y: r.y, t0: r.t0, faiscas: [], semente: (Math.random() * 1e9) | 0, piscada: -1, saltosVistos: 0, eventosVistos: 0, decos: [], fumaca: [] }; raios.set(r.id, st); }
    st.r = r; return st;
  }
  function faisca(st, x, y, z, forca = 1) {
    const a = rnd(0, TAU), v = rnd(.6, 2.6) * forca;
    st.faiscas.push({ x, y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rnd(40, 160) * forca, vida: 0, dur: rnd(.35, .9), px: null });
  }
  function simularRaio(dt) {
    for (const [id, st] of raios) {
      const r = st.r, idade = cena.time - st.t0;
      for (; st.eventosVistos < r.eventos.length; st.eventosVistos++) {
        const ev = r.eventos[st.eventosVistos];
        if (ev === "golpe") { for (let i = 0; i < 70; i++) faisca(st, r.x, r.y, rnd(0, 6), 1.3); for (let i = 0; i < 16; i++) st.fumaca.push({ x: r.x + rnd(-.4, .4), y: r.y + rnd(-.4, .4), z: rnd(2, 10), vz: rnd(8, 22), r: rnd(5, 9), vida: 0, dur: rnd(1.6, 2.8) }); }
        if (ev === "salto") { const p = r.presos[r.presos.length - 1]; if (p) for (let i = 0; i < 18; i++) faisca(st, p.u.x, p.u.y, 14, .8); }
      }
      // piscada nova do canal = semente nova (o raio "redesenha" a cada descarga)
      const pisc = [0, .2, .36].findIndex((a, i, l) => idade - RAIO.carga >= a && (i === l.length - 1 || idade - RAIO.carga < l[i + 1]));
      if (pisc !== st.piscada && idade >= RAIO.carga) { st.piscada = pisc; st.semente = (st.semente * 16807 + 7) % 2147483647; st.tronco = null; }
      // eletrizados soltam faíscas o tempo todo
      for (const p of r.presos) if (cena.time < p.ate && !p.morto && Math.random() < dt * 24) faisca(st, p.u.x, p.u.y, rnd(6, 22), .45);
      let k = 0;
      for (const f of st.faiscas) { f.vida += dt; f.px = [f.x, f.y, f.z]; f.x += f.vx * dt; f.y += f.vy * dt; f.vz -= 380 * dt; f.z += f.vz * dt; if (f.z < 0) { f.z = 0; f.vz *= -.35; f.vx *= .5; f.vy *= .5; } if (f.vida < f.dur) st.faiscas[k++] = f; }
      st.faiscas.length = k;
      k = 0; for (const m of st.fumaca) { m.vida += dt; m.z += m.vz * dt; m.r += dt * 6; if (m.vida < m.dur) st.fumaca[k++] = m; } st.fumaca.length = k;
      if (!cena.raios?.includes(r) && idade > RAIO.marca && !st.faiscas.length) raios.delete(id);
    }
  }
  // camada do chão: marca de queimado com brasas que esfriam, poça de luz, campo elétrico
  function chaoRaio(ctx, st) {
    const r = st.r, idade = cena.time - st.t0, [cx, cy] = project(r.x, r.y);
    ctx.save();
    if (idade < RAIO.carga) { // a luz se junta no chão antes do golpe
      const k = idade / RAIO.carga;
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = .25 + .35 * k * (.7 + .3 * Math.sin(idade * 60));
      elipse(ctx, cx, cy, .3 + .9 * k, "rgba(120,170,255,.35)");
      elipse(ctx, cx, cy, (1 - k) * 1.6 + .2, null, "#a9ccff", 1.5);
      ctx.restore(); return;
    }
    const g = idade - RAIO.carga, esfria = Math.max(0, 1 - g / RAIO.marca);
    // queimado: mancha escura + rachaduras com brasa
    ctx.globalAlpha = .55 * Math.min(1, esfria * 2); elipse(ctx, cx, cy, .75, "#1c1812");
    ctx.globalAlpha = .35 * Math.min(1, esfria * 2); elipse(ctx, cx, cy, 1.15, "#2b241c");
    const rand = semente(st.id * 97);
    const brasa = Math.max(0, 1 - g / 2.5);
    for (let i = 0; i < 9; i++) {
      const a = rand() * TAU, L = .5 + rand() * .9; let px = r.x, py = r.y, pts = [project(px, py)];
      for (let s = 1; s <= 4; s++) { const aa = a + (rand() - .5) * .7; px = r.x + Math.cos(aa) * L * s / 4; py = r.y + Math.sin(aa) * L * s / 4; pts.push(project(px, py)); }
      ctx.globalAlpha = .7 * Math.min(1, esfria * 2); line(ctx, pts, "#120e0a", 2);
      if (brasa > 0) { ctx.globalAlpha = brasa; line(ctx, pts.slice(0, 3), brasa > .5 ? "#ffb347" : "#c0502a", 1); }
    }
    // poça de luz no chão (piscando com o canal) e luz azul embaixo de cada eletrizado
    const f = brilhoCanal(idade);
    ctx.globalCompositeOperation = "lighter";
    if (f > 0 || g < .8) {
      const luz = Math.max(f, Math.max(0, 1 - g / .8) * .5), rg = ctx.createRadialGradient(cx, cy, 2, cx, cy, 170);
      rg.addColorStop(0, "rgba(220,235,255," + (.85 * luz) + ")"); rg.addColorStop(.25, "rgba(120,165,255," + (.45 * luz) + ")"); rg.addColorStop(1, "rgba(60,90,200,0)");
      ctx.save(); ctx.translate(cx, cy); ctx.scale(1, .5); ctx.translate(-cx, -cy); ctx.fillStyle = rg; ctx.fillRect(cx - 170, cy - 170, 340, 340); ctx.restore();
    }
    if (brasa > 0) { ctx.globalAlpha = brasa * .6; elipse(ctx, cx, cy, .35, "rgba(255,150,60,.6)"); }
    for (const p of r.presos) {
      if (cena.time >= p.ate || p.morto) continue;
      const [ux, uy] = project(p.u.x, p.u.y), pis = .6 + .4 * Math.sin(cena.time * 47 + p.desde * 9);
      ctx.globalAlpha = .55 * pis; elipse(ctx, ux, uy, .55, "rgba(110,160,255,.5)");
    }
    // campo elétrico: o círculo até onde a corrente pula (enquanto a corrente vive)
    const vivaCorrente = r.presos.some(p => cena.time < p.ate) || (!r.semAlvo && r.presos.length < RAIO.saltos && g < 3);
    st.campoAlfa = (st.campoAlfa || 0) + ((vivaCorrente ? 1 : 0) - (st.campoAlfa || 0)) * .08;
    if (st.campoAlfa > .02 && g > .05) {
      const A = st.campoAlfa;
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = .045 * A; elipse(ctx, cx, cy, RAIO.campo, "#7fb8ff");
      ctx.globalCompositeOperation = "lighter";
      ctx.save(); ctx.translate(cx, cy); ctx.scale(1, ky() / kx());
      const R = RAIO.campo * kx();
      ctx.globalAlpha = .35 * A; ctx.lineWidth = 2; ctx.strokeStyle = "#6aa2ff"; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
      // faíscas correndo na borda: arcos curtos em zigue-zague que nascem e somem
      for (let i = 0; i < 10; i++) {
        const a0 = cena.time * (.9 + i * .07) + i * TAU / 10, rr = semente(((cena.time * 20) | 0) * 13 + i);
        ctx.globalAlpha = A * (.4 + .6 * rr()); ctx.lineWidth = 1.6; ctx.strokeStyle = "#dcebff"; ctx.beginPath();
        for (let s = 0; s <= 5; s++) { const a = a0 + s * .05, d = R + (rr() - .5) * 9; s ? ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d) : ctx.moveTo(Math.cos(a) * d, Math.sin(a) * d); }
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }
  // camada do céu (por cima de tudo): escurece, furo de luz, canal, galhos, corrente, faíscas
  function ceuRaio(ctx, st, view) {
    const r = st.r, idade = cena.time - st.t0, [ix, iy] = project(r.x, r.y), g = idade - RAIO.carga;
    const m = ctx.getTransform(), sx = m.a * ix + m.c * iy + m.e, sy = m.b * ix + m.d * iy + m.f, W = ctx.canvas.width, H = ctx.canvas.height, esc = Math.hypot(m.a, m.b);
    // 1. escurecimento do céu, com um furo de luz onde o raio cai
    const escuro = idade < RAIO.carga ? .55 * idade / RAIO.carga : Math.max(0, .55 * Math.min(1, 1 - (g - .5) / 1.4));
    const f = brilhoCanal(idade);
    if (escuro > .01 || f > 0) {
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      const furo = (80 + 260 * f) * esc, rg = ctx.createRadialGradient(sx, sy, furo * .15, sx, sy, furo + 420 * esc);
      rg.addColorStop(0, "rgba(10,16,44,0)"); rg.addColorStop(.35, "rgba(10,16,44," + (escuro * .5) + ")"); rg.addColorStop(1, "rgba(10,16,44," + escuro + ")");
      ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
      if (f > 0) { // clarão
        ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = "rgba(190,210,255," + (.32 * f) + ")"; ctx.fillRect(0, 0, W, H);
        const bl = ctx.createRadialGradient(sx, sy, 0, sx, sy, 300 * esc); bl.addColorStop(0, "rgba(235,245,255," + (.9 * f) + ")"); bl.addColorStop(.3, "rgba(140,180,255," + (.35 * f) + ")"); bl.addColorStop(1, "rgba(80,120,255,0)");
        ctx.fillStyle = bl; ctx.fillRect(sx - 300 * esc, sy - 300 * esc, 600 * esc, 600 * esc);
      }
      ctx.restore();
    }
    ctx.save();
    // 2. líderes: fios finos que descem tateando antes do golpe
    if (idade < RAIO.carga) {
      const k = idade / RAIO.carga, rand = semente(st.id * 31 + ((idade * 18) | 0));
      for (let l = 0; l < 3; l++) {
        const pts = canal(ix + (rand() - .5) * 200, iy - 2600, ix + (rand() - .5) * 60, iy - 2600 + (2600 - 60) * k * (.7 + .3 * rand()), rand, 6, .35);
        tracarEletrico(ctx, pts, .25 + .25 * rand(), .5);
      }
    }
    // 3. o canal principal e os galhos
    if (f > 0) {
      if (!st.tronco) montarRaio(st, ix, iy);
      for (const gl of st.galhos) tracarEletrico(ctx, gl.pts, f * gl.peso, .55);
      tracarEletrico(ctx, st.tronco, f, 1.7);
      // anel de choque no chão
      ctx.globalCompositeOperation = "lighter"; const k = Math.min(1, g / .35);
      ctx.globalAlpha = (1 - k) * .8; elipse(ctx, ix, iy, .4 + 2.2 * k, null, "#dcebff", 3 * (1 - k) + .5);
    } else if (g > 0 && g < .55) { // canal esmaecendo entre as piscadas
      if (!st.tronco) montarRaio(st, ix, iy);
      tracarEletrico(ctx, st.tronco, .12 * (1 - g / .55), .8);
    }
    // 4. fumaça clara que sobe do ponto do golpe
    ctx.globalCompositeOperation = "source-over";
    for (const s of st.fumaca) { const [px, py] = project(s.x, s.y, s.z); ctx.globalAlpha = .28 * (1 - s.vida / s.dur); oval(ctx, px, py, s.r, s.r * .8, "#cfd3dc"); }
    // 5. a corrente: arcos entre os eletrizados (redesenhados ~20 vezes por segundo)
    const quadro = (cena.time * 20) | 0;
    r.presos.forEach((p, i) => {
      if (cena.time >= p.ate) return;
      const vida = cena.time - p.desde, alvo = p.morto ? [p.x, p.y] : [p.u.x, p.u.y];
      const [ax, ay] = project(alvo[0], alvo[1], 14);
      // o arco que liga ao anterior fica forte no salto e continua ligado, mais fino
      const [bx, by] = i === 0 ? project(r.x, r.y, 2) : project(r.presos[i - 1].morto ? r.presos[i - 1].x : r.presos[i - 1].u.x, r.presos[i - 1].morto ? r.presos[i - 1].y : r.presos[i - 1].u.y, 14);
      const forte = Math.max(0, 1 - vida / .25), rand = semente(quadro * 7 + i * 131);
      const anterior = i === 0 || cena.time < r.presos[i - 1].ate;
      if (anterior) tracarEletrico(ctx, canal(bx, by, ax, ay, rand, 5, .45), .35 + .65 * forte, .45 + .45 * forte);
      // em volta do corpo: arquinhos que estalam
      if (!p.morto) for (let a = 0; a < 3; a++) {
        const r0 = rand() * TAU, pts = [];
        for (let s = 0; s <= 4; s++) { const aa = r0 + s * .55; pts.push([ax + Math.cos(aa) * (7 + rand() * 4), ay - 2 + Math.sin(aa) * (12 + rand() * 4)]); }
        tracarEletrico(ctx, pts, .55, .35);
      }
      // luz azul que banha o soldado eletrizado (por cima do sprite)
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = .28 * (.6 + .4 * Math.sin(cena.time * 50 + i));
      const lg = ctx.createRadialGradient(ax, ay, 0, ax, ay, 22); lg.addColorStop(0, "rgba(160,200,255,.9)"); lg.addColorStop(1, "rgba(80,120,255,0)");
      ctx.fillStyle = lg; ctx.fillRect(ax - 22, ay - 22, 44, 44); ctx.globalCompositeOperation = "source-over";
    });
    // 6. faíscas com rastro
    ctx.globalCompositeOperation = "lighter";
    for (const s of st.faiscas) {
      const [px, py] = project(s.x, s.y, s.z), [qx, qy] = s.px ? project(...s.px) : [px, py], k = 1 - s.vida / s.dur;
      ctx.globalAlpha = k; ctx.lineWidth = 1.6; ctx.strokeStyle = k > .5 ? "#ffffff" : "#9cc4ff"; ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(px, py); ctx.stroke();
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- RAÍZES
  const CASCA = ["#5a3d22", "#6b4a2a", "#4a321c"], LUZ = "#a8794a", CONTORNO = "#24170c";
  function estadoRaizes(z) {
    let st = raizes.get(z.id);
    if (!st) {
      const rand = semente(z.id * 7919), soltas = [];
      // raízes do círculo: arcos (entram e saem da terra) e garras (sobem e enrolam a ponta)
      for (let i = 0; i < 10; i++) {
        const a = rand() * TAU, d = Math.sqrt(.15 + rand() * .85) * RAIZES.area * .95, bx = z.x + Math.cos(a) * d, by = z.y + Math.sin(a) * d;
        const garra = i % 3 === 0;
        soltas.push({ tipo: garra ? "garra" : "arco", bx, by, dir: rand() * TAU, L: garra ? .3 + rand() * .3 : .45 + rand() * .5, H: garra ? 15 + rand() * 9 : 7 + rand() * 9, curva: (rand() < .5 ? -1 : 1) * (1 + rand() * 1.6), larg: 4 + rand() * 2.6, atraso: rand() * .25, fase: rand() * TAU, folhas: rand() < .7, deco: null });
      }
      const rachas = [];
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + rand() * .5, pts = [[z.x, z.y]]; let px = z.x, py = z.y; const L = RAIZES.area * (.4 + rand() * .3); for (let s = 1; s <= 6; s++) { const aa = a + (rand() - .5) * 1.3; px += Math.cos(aa) * L / 6; py += Math.sin(aa) * L / 6; pts.push([px, py]); } rachas.push(pts); }
      st = { z, id: z.id, soltas, rachas, enrolos: new Map(), torroes: [], eventosVistos: 0, chao: null, decos: [] };
      raizes.set(z.id, st);
    }
    st.z = z; return st;
  }
  // 0 → 1 → 0: quanto da raiz está fora da terra
  function crescimento(st, atraso = 0) {
    const R = RAIZES, idade = cena.time - st.z.t0 - R.tremor - atraso;
    if (idade < 0) return 0;
    const sobe = Math.min(1, idade / R.brotar), fimPreso = R.brotar + R.duracao - atraso, desce = idade > fimPreso ? Math.max(0, 1 - (idade - fimPreso) / R.recolher) : 1;
    return Math.min(1 - (1 - sobe) ** 3, desce);
  }
  // pontos 3D (x, y, altura em px) de uma raiz solta
  function pontosSolta(rz, g, t) {
    const N = 14, pts = [], balanco = Math.sin(t * 1.6 + rz.fase) * .12;
    for (let i = 0; i <= N; i++) {
      const s = i / N; if (s > g) break;
      // garra: sobe quase reta e a ponta dobra em gancho; arco: sai e volta para a terra
      const ang = rz.dir + rz.curva * s * s * (rz.tipo === "garra" ? 1.6 : 1) + balanco * s;
      const h = rz.tipo === "arco" ? Math.sin(s * Math.PI) * rz.H : rz.H * Math.sin(Math.min(1, s * 1.45) * Math.PI * .5) * (s < .68 ? 1 : 1 - (s - .68) / .32 * .5);
      const lx = rz.tipo === "garra" ? rz.L * Math.max(0, s - .25) * 1.33 : rz.L * s;
      pts.push([rz.bx + Math.cos(ang) * lx, rz.by + Math.sin(ang) * lx, Math.max(-1, h) + Math.sin(t * 2.3 + rz.fase + s * 4) * s * 1.2, s]);
    }
    return pts;
  }
  // pontos da raiz que se enrola nas pernas de um preso: vem de fora pelo chão e sobe em espiral
  function pontosEnrolo(e, g, t, x, y) {
    const N = 26, pts = [], aperto = 1 - .1 * Math.sin(t * 5 + e.fase);
    for (let i = 0; i <= N; i++) {
      const s = i / N; if (s > g) break;
      if (s < .25) { const k = s / .25, ang = e.ang; pts.push([x + Math.cos(ang) * (.6 - .36 * k), y + Math.sin(ang) * (.6 - .36 * k), Math.sin(k * Math.PI) * 3, s, ang]); continue; }
      const k = (s - .25) / .75, th = e.ang + k * TAU * 1.6 * e.giro, rr = (.26 - .08 * k) * aperto;
      pts.push([x + Math.cos(th) * rr, y + Math.sin(th) * rr, 2 + k * 20, s, th]);
    }
    return pts;
  }
  // desenha os segmentos (afinando até a ponta) que passam no filtro (frente/atrás)
  function desenharRaiz(ctx, pts, larg, filtro, folhas, t, fase) {
    if (pts.length < 2) return;
    const tela = pts.map(p => project(p[0], p[1], Math.max(0, p[2])));
    ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round";
    // contorno → casca → sombra embaixo → brilho em cima (a luz vem de cima)
    for (const passe of [0, 1, 2, 3]) {
      for (let i = 1; i < pts.length; i++) {
        if (filtro && !filtro(pts[i - 1], pts[i])) continue;
        const s = pts[i][3], w = Math.max(1.2, larg * (1 - s * .8)), [ax, ay] = tela[i - 1], [bx, by] = tela[i];
        if (pts[i][2] < 0 && pts[i - 1][2] < 0) continue;   // embaixo da terra não aparece
        let dy = 0; ctx.globalAlpha = 1;
        if (passe === 0) { ctx.lineWidth = w + 2.4; ctx.strokeStyle = CONTORNO; }
        else if (passe === 1) { ctx.lineWidth = w; ctx.strokeStyle = CASCA[(i >> 1) % 3]; }
        else if (passe === 2) { ctx.lineWidth = Math.max(.8, w * .4); ctx.strokeStyle = "#33210f"; dy = w * .3; }
        else { ctx.lineWidth = Math.max(.7, w * .3); ctx.strokeStyle = LUZ; ctx.globalAlpha = .9; dy = -w * .3; }
        ctx.beginPath(); ctx.moveTo(ax, ay + dy); ctx.lineTo(bx, by + dy); ctx.stroke();
      }
    }
    // broto verde na ponta (as raízes estão vivas)
    if (folhas && pts.length > 4 && (!filtro || filtro(pts[pts.length - 2], pts[pts.length - 1]))) { const [tx, ty] = tela[tela.length - 1], b = Math.sin(t * 2.6 + fase) * .4; ctx.save(); ctx.translate(tx, ty); ctx.rotate(-1.2 + b); oval(ctx, 2.6, 0, 3.2, 1.7, "#8db24a", "#2d3a14", .6); ctx.rotate(1.5); oval(ctx, 2.4, 0, 2.6, 1.4, "#a9c95e", "#2d3a14", .6); ctx.restore(); }
    // espinhos e folhinhas ao longo da raiz
    for (let i = 3; i < pts.length - 1; i += 3) {
      if (filtro && !filtro(pts[i - 1], pts[i])) continue;
      const [ax, ay] = tela[i - 1], [bx, by] = tela[i], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, lado = i % 2 ? 1 : -1, w = larg * (1 - pts[i][3] * .72);
      polygon(ctx, [[bx + nx * lado * w * .4, by + ny * lado * w * .4], [bx + nx * lado * (w + 3), by + ny * lado * (w + 3) - 1], [bx - dx / L * 2, by - dy / L * 2]], "#3a2614", CONTORNO, .5);
      if (folhas && i % 6 === 0) { const bal = Math.sin(t * 3 + fase + i) * .5; ctx.save(); ctx.translate(bx + nx * lado * (w + 2), by + ny * lado * (w + 2)); ctx.rotate(Math.atan2(ny * lado, nx * lado) + bal); oval(ctx, 2.5, 0, 3, 1.6, "#7da041", "#2d3a14", .6); line(ctx, [[0, 0], [4.5, 0]], "#b9d27a", .5); ctx.restore(); }
    }
    ctx.restore();
  }
  function simularRaizes(dt) {
    for (const [id, st] of raizes) {
      const z = st.z, idade = cena.time - z.t0;
      for (; st.eventosVistos < z.eventos.length; st.eventosVistos++) if (z.eventos[st.eventosVistos] === "prende") {
        const p = z.presos[z.presos.length - 1]; for (let i = 0; i < 10; i++) torrao(st, p.x, p.y, .8);
      }
      for (const p of z.presos) if (!st.enrolos.has(p)) st.enrolos.set(p, [{ ang: p.ang, giro: 1, fase: Math.random() * 6, desde: cena.time }, { ang: p.ang + 2.4, giro: -1, fase: Math.random() * 6, desde: cena.time + .12 }]);
      // tremor: torrões pulam das rachaduras; brotar: cada raiz rasga a terra
      if (idade < RAIZES.tremor + RAIZES.brotar && Math.random() < dt * 40) { const rc = st.rachas[(Math.random() * st.rachas.length) | 0], q = rc[1 + ((Math.random() * (rc.length - 1)) | 0)]; torrao(st, q[0], q[1], .5); }
      for (const rz of st.soltas) { const g = crescimento(st, rz.atraso); if (g > 0 && !rz.rasgou) { rz.rasgou = true; for (let i = 0; i < 7; i++) torrao(st, rz.bx, rz.by, .7); } if (rz.rasgou && g <= 0 && !rz.esfarelou && idade > RAIZES.tremor + 1) { rz.esfarelou = true; for (let i = 0; i < 6; i++) torrao(st, rz.bx, rz.by, .4, "#6b4a2a"); } }
      let k = 0;
      for (const p of st.torroes) { p.vida += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vz -= 320 * dt; p.z += p.vz * dt; if (p.z < 0) { p.z = 0; p.vx = p.vy = 0; p.vz = 0; } if (p.vida < p.dur) st.torroes[k++] = p; }
      st.torroes.length = k;
      if (!cena.raizes?.includes(z) && !st.torroes.length) raizes.delete(id);
    }
  }
  function torrao(st, x, y, forca, cor) {
    const a = rnd(0, TAU), v = rnd(.3, 1.2) * forca;
    st.torroes.push({ x, y, z: 1, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rnd(50, 130) * forca, vida: 0, dur: rnd(.7, 1.4), tam: rnd(1.5, 3.5), cor: cor || ["#5e4630", "#7b5d3e", "#3e2e1e", "#8a6a44"][(Math.random() * 4) | 0] });
  }
  function chaoRaizes(ctx, st) {
    const z = st.z, idade = cena.time - z.t0, R = RAIZES, total = R.tremor + R.brotar + R.duracao;
    const abre = Math.min(1, idade / R.tremor), fecha = idade > total ? Math.max(0, 1 - (idade - total) / (R.recolher + .2)) : 1, [cx, cy] = project(z.x, z.y);
    ctx.save();
    // terra revolvida no meio e borda do círculo (sutil)
    ctx.globalAlpha = .28 * abre * fecha; elipse(ctx, cx, cy, R.area * .8, "#3e2e1e");
    ctx.globalAlpha = .35 * fecha * Math.min(1, idade / (R.tremor + R.brotar)); elipse(ctx, cx, cy, R.area, null, "#5e4630", 2);
    // rachaduras: crescem do centro para fora (escura por baixo, borda clara por cima)
    for (const rc of st.rachas) {
      const n = Math.max(2, Math.ceil(rc.length * abre)), pts = rc.slice(0, n).map(p => project(p[0], p[1]));
      ctx.globalAlpha = .85 * fecha; line(ctx, pts, "#20160c", 3);
      ctx.globalAlpha = .4 * fecha; line(ctx, pts.map(([x, y]) => [x, y + 1.2]), "#a08060", 1);
    }
    // bocas de terra onde cada raiz sai
    for (const rz of st.soltas) {
      const g = crescimento(st, rz.atraso); if (g <= 0 && !rz.rasgou) continue;
      const [bx, by] = project(rz.bx, rz.by), [ex, ey] = rz.tipo === "arco" ? project(rz.bx + Math.cos(rz.dir + rz.curva) * rz.L, rz.by + Math.sin(rz.dir + rz.curva) * rz.L) : [bx, by];
      ctx.globalAlpha = .9 * fecha; oval(ctx, bx, by + .5, 7, 3.4, "#6b5236"); oval(ctx, bx, by, 5.2, 2.5, "#2b1f14"); oval(ctx, bx, by - .6, 3.4, 1.4, "#14100a");
      if (rz.tipo === "arco" && g > .9) { oval(ctx, ex, ey, 4, 2, "#2b1f14"); oval(ctx, ex, ey - .5, 2.6, 1.1, "#14100a"); }
    }
    for (const p of st.enrolos.keys()) { const [px, py] = project(p.x, p.y); ctx.globalAlpha = .7 * fecha; oval(ctx, px, py, 9, 4, "#2b1f1488"); }
    ctx.restore();
  }
  function torroesDesenho(ctx, st) {
    ctx.save();
    for (const p of st.torroes) { const [x, y] = project(p.x, p.y, p.z), s = Math.round(p.tam); ctx.globalAlpha = Math.min(1, (p.dur - p.vida) * 3); ctx.fillStyle = p.cor; ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s); }
    ctx.restore();
  }

  // ---------------------------------------------------------------- camadas (decos)
  function deco(st, nome, draw) { const d = { x: 0, y: 0, depth: 0, pocao146: nome, draw: ctx => { try { draw(ctx); } catch (e) { if (!deco.erro) { deco.erro = true; console.error("pocoes-v146", nome, e); } } return null; } }; st.decos.push(d); return d; }
  function montarDecos(v) {
    const lista = v.decos || (v.decos = []);
    const usados = new Set();
    for (const st of raios.values()) {
      if (!st.chao) { st.chao = deco(st, "raio-chao", ctx => chaoRaio(ctx, st)); }
      st.chao.x = st.r.x; st.chao.y = st.r.y; st.chao.depth = st.r.x + st.r.y - 4; usados.add(st.chao);
    }
    for (const st of raizes.values()) {
      if (!st.chao) st.chao = deco(st, "raizes-chao", ctx => chaoRaizes(ctx, st));
      st.chao.x = st.z.x; st.chao.y = st.z.y; st.chao.depth = st.z.x + st.z.y - 4; usados.add(st.chao);
      // cada raiz solta: uma camada na profundidade da sua base
      for (const rz of st.soltas) {
        if (!rz.deco) rz.deco = deco(st, "raiz", ctx => { const g = crescimento(st, rz.atraso); if (g > .02) desenharRaiz(ctx, pontosSolta(rz, g, cena.time), rz.larg, null, rz.folhas, cena.time, rz.fase); });
        const meio = rz.tipo === "arco" ? .5 : 0;
        rz.deco.x = rz.bx; rz.deco.y = rz.by; rz.deco.depth = rz.bx + rz.by + Math.cos(rz.dir) * rz.L * meio + Math.sin(rz.dir) * rz.L * meio; usados.add(rz.deco);
      }
      // raiz enrolada em cada preso: metade de trás antes do soldado, metade da frente depois dele
      for (const [p, es] of st.enrolos) {
        for (const e of es) {
          const g = () => Math.min(crescimento(st, 0), Math.max(0, Math.min(1, (cena.time - e.desde) / .55)));
          const atras = (a, b) => Math.cos(b[4] ?? 0) + Math.sin(b[4] ?? 0) <= 0 || b[3] < .25 && (b[0] + b[1]) < p.x + p.y;
          if (!e.tras) e.tras = deco(st, "enrolo-tras", ctx => { const k = g(); if (k > .02) desenharRaiz(ctx, pontosEnrolo(e, k, cena.time, p.x, p.y), 3.8, atras, false, cena.time, e.fase); });
          if (!e.frente) e.frente = deco(st, "enrolo-frente", ctx => { const k = g(); if (k > .02) desenharRaiz(ctx, pontosEnrolo(e, k, cena.time, p.x, p.y), 3.8, (a, b) => !atras(a, b), true, cena.time, e.fase); });
          e.tras.x = e.frente.x = p.x; e.tras.y = e.frente.y = p.y; e.tras.depth = p.x + p.y - .003; e.frente.depth = p.x + p.y + .003; usados.add(e.tras); usados.add(e.frente);
        }
      }
      if (!st.torroesDeco) st.torroesDeco = deco(st, "torroes", ctx => torroesDesenho(ctx, st));
      st.torroesDeco.x = st.z.x; st.torroesDeco.y = st.z.y; st.torroesDeco.depth = st.z.x + st.z.y + RAIZES.area * 2; usados.add(st.torroesDeco);
    }
    for (let i = lista.length - 1; i >= 0; i--) if (lista[i].pocao146 && !usados.has(lista[i])) lista.splice(i, 1);
    for (const d of usados) if (!lista.includes(d)) lista.push(d);
  }
  function preparar(view) {
    const v = view.village?.world || view.village; if (!v) return;
    if (!(v.raios?.length || v.raizes?.length || raios.size || raizes.size)) return;
    const t = v.time, dt = Math.max(0, Math.min(.1, t - (relogio ?? t))); relogio = t; cena = v;
    for (const r of v.raios || []) estadoRaio(r);
    for (const z of v.raizes || []) estadoRaizes(z);
    simularRaio(dt); simularRaizes(dt); montarDecos(v);
  }
  function ceu(ctx, view) { if (!cena || (view.village?.world || view.village) !== cena) return; for (const st of raios.values()) ceuRaio(ctx, st, view); }
  return { preparar, ceu, raios, raizes, crescimento, desenharRaiz, pontosEnrolo, pontosSolta }; // V155: as tropas Druidas usam o mesmo desenho de raiz
})();

if (typeof VillageMap !== "undefined") Ganchos.camada(VillageMap.prototype, "prepareDrawables", "raio-raizes:camadas", base => function (...a) {
  try { PocoesV146Visual.preparar(this); } catch (e) { if (!this.pocoes146Erro) { this.pocoes146Erro = true; console.error(e); } }
  return base.apply(this, a);
});
Ganchos.camada(globalThis, "drawParticles", "raio:ceu", base => function (ctx, view) {
  base(ctx, view);
  try { PocoesV146Visual.ceu(ctx, view); } catch (e) { if (!view.pocoes146CeuErro) { view.pocoes146CeuErro = true; console.error(e); } }
});

"use strict";
// =========================================================
// Aldeia CC — V154: RAIOZEIRO
// O corpo é o do lanceiro (gibão acolchoado, chapéu de ferro, escudinho no braço de trás),
// mas no lugar da lança ele segura um RAIOZINHO que estala na mão. No ataque ele embala e
// arremessa: o raiozinho sai da mão e corre até o alvo como uma flecha (mas é um raio:
// zigue-zague com brilho, sempre acerta). Onde acerta:
//   • o alvo leva o dano e fica em CHOQUE por um instante (anda a 35%, para de atacar)
//   • a corrente PULA para o inimigo mais perto dele, dentro de um raio fixo de 2,5 casas,
//     e dali para o próximo — até 3 pulos, cada um com 75% do dano e o mesmo choque
// Som: recortes do som elétrico do Raio (o chiado da corrente), um no arremesso e outro
// em cada pulo.
// (o tipo raiozeiro e o esquadrão raiozeiros ficam em combate.js: UNIT_TYPES é congelado)
// Para testes: a partida começa com 5 Raiozeiros perto do Centro (RAIOZEIRO.inicialTeste).
// =========================================================
const RAIOZEIRO = { saltos: 3, alcanceSalto: 2.5, danoSalto: .75, intervalo: .14, choque: .6, inicialTeste: 5 };

const Raiozeiro = (() => {
  const vitimas = v => [...v.units, ...v.workers, ...(v.rival?.workers || []), ...(v.gnomes?.workers || [])];
  function choque(v, u) {
    const t = v.time;
    u._shock = Math.max(u._shock || 0, t + RAIOZEIRO.choque); u._choqueRaio = t;
    u.cooldown = Math.max(u.cooldown || 0, .3);
  }
  function arco(v, a, b, forte) { (v.arcosRaiozinho || (v.arcosRaiozinho = [])).push({ a: [a.x, a.y], b: [b.x, b.y], t0: v.time, forte, seed: Math.random() * 1000 }); }
  // o raiozinho chegou no alvo (o dano normal já foi aplicado em combate.js)
  function acertou(v, p, alvo) {
    choque(v, alvo);
    (v.correntes || (v.correntes = [])).push({ team: p.team, shooter: p.shooter, spec: p.spec, dano: p.damage * RAIOZEIRO.danoSalto, atual: alvo, ja: new Set([alvo]), faltam: RAIOZEIRO.saltos, proximo: v.time + RAIOZEIRO.intervalo });
    (v.faiscasRaiozinho || (v.faiscasRaiozinho = [])).push({ x: alvo.x, y: alvo.y, t0: v.time });
  }
  function errou(v, p) { (v.faiscasRaiozinho || (v.faiscasRaiozinho = [])).push({ x: p.x1, y: p.y1, t0: v.time, chao: true }); }
  function passo(v) {
    const t = v.time;
    for (const c of v.correntes || []) {
      if (t < c.proximo) continue;
      if (c.faltam <= 0) { c.fim = true; continue; }
      const probe = { team: c.team }, de = c.atual;
      let melhor = null, d0 = RAIOZEIRO.alcanceSalto;
      for (const u of vitimas(v)) {
        if (c.ja.has(u) || !v.isAlive(u) || !v.hostileTo(probe, u)) continue;
        const d = Math.hypot(u.x - de.x, u.y - de.y); if (d <= d0) { d0 = d; melhor = u; }
      }
      if (!melhor) { c.fim = true; continue; }
      arco(v, de, melhor, false);
      const nFx = v.fx.length; v.damage(melhor, Math.max(1, Math.round(c.dano)), v.isAlive(c.shooter) ? c.shooter : null, Math.atan2(melhor.y - de.y, melhor.x - de.x));
      for (let i = v.fx.length - 1; i >= nFx; i--) if (v.fx[i].kind === "hit") v.fx.splice(i, 1); // choque, não corte: sem jorro de sangue
      if (v.isAlive(melhor)) choque(v, melhor);
      (v.faiscasRaiozinho || (v.faiscasRaiozinho = [])).push({ x: melhor.x, y: melhor.y, t0: t });
      v.sound?.("choqueSalto", melhor.x, melhor.y);
      c.ja.add(melhor); c.atual = melhor; c.faltam--; c.proximo = t + RAIOZEIRO.intervalo;
    }
    if (v.correntes?.length) v.correntes = v.correntes.filter(c => !c.fim);
    if (v.arcosRaiozinho?.length) v.arcosRaiozinho = v.arcosRaiozinho.filter(a => t - a.t0 < .35);
    if (v.faiscasRaiozinho?.length) v.faiscasRaiozinho = v.faiscasRaiozinho.filter(f => t - f.t0 < .5);
  }
  // tropa de teste: 5 Raiozeiros perto do Centro, como um esquadrão comum
  function tropa(v, n = RAIOZEIRO.inicialTeste) {
    // na frente do Centro, um pouco afastados (encostados no telhado ficam escondidos atrás dele)
    const H = v.hall, S = H.size || 4, fx = H.x + S / 2, fy = H.y + S + 3.5, tiles = [];
    for (let y = Math.floor(fy) - 4; y <= Math.floor(fy) + 6; y++) for (let x = Math.floor(fx) - 6; x <= Math.floor(fx) + 6; x++)
      if (inside(x, y) && !v.blocked(x, y) && (x < H.x - 1 || x > H.x + S || y < H.y - 1 || y > H.y + S + 1)) tiles.push([x, y]);
    tiles.sort((a, b) => Math.hypot(a[0] + .5 - fx, a[1] + .5 - fy) - Math.hypot(b[0] + .5 - fx, b[1] + .5 - fy));
    const squad = { id: v.squads.length ? v.squads[v.squads.length - 1].id + 1 : 1, key: "raiozeiros", name: SQUADS.raiozeiros.name, members: [] };
    for (let i = 0; i < n; i++) { const [x, y] = tiles[i % Math.max(1, tiles.length)] || [H.x + 5, H.y + 5]; const u = v.makeUnit("raiozeiro", v.team || "jogador", x + .5, y + .5); u.squad = squad; squad.members.push(u); }
    v.squads.push(squad); return squad;
  }
  return { acertou, errou, passo, tropa, choque };
})();

Ganchos.camada(Village.prototype, "update", "raiozeiro:corrente", update => function (dt) {
  const out = update.call(this, dt);
  if (this.world) return out;
  if (this.correntes?.length || this.arcosRaiozinho?.length || this.faiscasRaiozinho?.length) Raiozeiro.passo(this);
  return out;
});

// =================================================================== visual
// raiozinho: zigue-zague entre dois pontos da tela, com 3 camadas (brilho azul largo, meio
// azul-claro, núcleo branco). O desenho muda a cada quadro (o raio "treme").
function raiozinhoZigue(ctx, ax, ay, bx, by, seed, larg = 1, forte = true) {
  const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, n = Math.max(3, Math.round(L / 7));
  let s = seed; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280) - .5;
  const pts = [[ax, ay]];
  for (let i = 1; i < n; i++) { const k = i / n, o = rnd() * Math.min(9, L * .25) * larg; pts.push([ax + dx * k + nx * o, ay + dy * k + ny * o]); }
  pts.push([bx, by]);
  for (const [w, cor, al] of [[6 * larg, "#4a8cff", .22], [3 * larg, "#9fd0ff", .6], [1.2 * larg, "#ffffff", 1]]) {
    ctx.globalAlpha = al * (forte ? 1 : .85); line(ctx, pts, cor, w);
  }
  ctx.globalAlpha = 1;
  return pts;
}
// o raiozinho na mão do Raiozeiro (pose do arremesso do dardeiro, braço de trás com escudinho)
function drawBoltCaster(ctx, jp, team, time) {
  const mix = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  const REST = [10, -14], BACK = [-4, -31], FRONT = [12, -19], LOW = [9, -12];
  let hand = REST, show = 1;
  if (jp.phase === "wind") hand = mix(REST, BACK, jp.k);
  else if (jp.phase === "throw") { hand = [BACK[0] + (FRONT[0] - BACK[0]) * jp.k, BACK[1] + (FRONT[1] - BACK[1]) * jp.k - 5 * Math.sin(Math.PI * jp.k)]; show = jp.k < .25 ? 1 : 0; }
  else if (jp.phase === "follow") { hand = mix(FRONT, LOW, jp.k); show = 0; }
  else if (jp.phase === "reload") { hand = mix(LOW, REST, jp.k); show = Math.max(0, (jp.k - .3) / .7); }
  // escudinho no braço de trás (como o lanceiro)
  oval(ctx, -2.5, -14, 3.6, 4.6, team.tunic, "#1f1a14", 1); oval(ctx, -2.5, -14, 1, 1.2, team.trim);
  line(ctx, [[-1, -18], [-2.5, -14]], "#c79670", 2.3);
  line(ctx, [[4, -17.5], hand], "#e2b083", 2.4); const ergue = jp.phase === "rest" || jp.phase === "reload" ? 1 : .7; oval(ctx, hand[0], hand[1], 1.5, 1.5, "#e2b083");
  if (show > 0) {
    // brilho em volta da mão e o raiozinho de pé na palma, estalando
    const topo = [hand[0] + 2.5, hand[1] - 11 * show * ergue];
    ctx.globalAlpha = .22 * show; oval(ctx, hand[0] + 1, hand[1] - 5, 3.5 * show, 6 * show, "#9fd0ff"); ctx.globalAlpha = 1;
    raiozinhoZigue(ctx, hand[0], hand[1] - 1, topo[0], topo[1], Math.floor(time * 12) + 7, .4 * show + .15);
    ctx.globalAlpha = show; oval(ctx, topo[0], topo[1], 1.3, 1.3, "#fff6c8"); ctx.globalAlpha = 1;
    ctx.globalAlpha = show; ctx.fillStyle = "#ffffff";
    for (let i = 0; i < 3; i++) { const a = time * 9 + i * 2.1; ctx.fillRect(Math.round(hand[0] + 1.5 + Math.cos(a) * 3.5), Math.round(hand[1] - 5 + Math.sin(a) * 4), 1, 1); }
    ctx.globalAlpha = 1;
  }
}
// arcos da corrente, faíscas no impacto e o crepitar no corpo de quem está em choque:
// entram como decos ordenados por profundidade, como os efeitos das poções
const RaiozeiroVisual = (() => {
  function deco(nome, x, y, depth, draw) { return { x, y, depth, raiozeiro: nome, draw: ctx => { try { ctx.save(); draw(ctx); ctx.restore(); } catch (e) { if (!deco.erro) { deco.erro = true; console.error("raiozeiro", nome, e); } } return null; } }; }
  function preparar(view) {
    const v = view.village; if (!v || v.world) return;
    const t = v.time, lista = v.decos || (v.decos = []);
    for (let i = lista.length - 1; i >= 0; i--) if (lista[i].raiozeiro) lista.splice(i, 1);
    for (const a of v.arcosRaiozinho || []) lista.push(deco("arco", a.b[0], a.b[1], Math.max(a.a[0] + a.a[1], a.b[0] + a.b[1]) + 1, ctx => {
      const k = (v.time - a.t0) / .35; if (k > 1) return;
      const [ax, ay] = project(a.a[0], a.a[1], 14), [bx, by] = project(a.b[0], a.b[1], 14);
      ctx.globalAlpha = 1 - k; raiozinhoZigue(ctx, ax, ay, bx, by, Math.floor(a.seed + v.time * 30), 1, a.forte);
    }));
    for (const f of v.faiscasRaiozinho || []) lista.push(deco("faisca", f.x, f.y, f.x + f.y + .7, ctx => {
      const k = (v.time - f.t0) / .5; if (k > 1) return;
      const [x, y] = project(f.x, f.y, f.chao ? 0 : 12);
      ctx.globalAlpha = (1 - k) * .55; oval(ctx, x, y, 6 + k * 10, (6 + k * 10) * (f.chao ? .45 : 1), "#9fd0ff");
      ctx.globalAlpha = 1 - k;
      for (let i = 0; i < 6; i++) { const ang = i / 6 * Math.PI * 2 + f.t0, r = 4 + k * 14; line(ctx, [[x + Math.cos(ang) * r * .4, y + Math.sin(ang) * r * .4], [x + Math.cos(ang + .3) * r, y + Math.sin(ang + .3) * r]], "#ffffff", 1); }
    }));
    for (const u of [...v.units, ...v.workers]) {
      if (!(u._choqueRaio > t - RAIOZEIRO.choque) || u.dead) continue;
      lista.push(deco("choque", u.x, u.y, u.x + u.y + .6, ctx => {
        const k = (v.time - u._choqueRaio) / RAIOZEIRO.choque; if (k > 1 || u.dead) return;
        const [x, y] = project(u.x, u.y);
        ctx.globalAlpha = (1 - k) * .3; oval(ctx, x, y - 13, 9, 14, "#9fd0ff");
        for (let i = 0; i < 2; i++) { const s = Math.floor(v.time * 24) + i * 31 + (u.id || 0), a0 = (s % 7) / 7 * Math.PI * 2; ctx.globalAlpha = 1 - k;
          raiozinhoZigue(ctx, x + Math.cos(a0) * 7, y - 14 + Math.sin(a0) * 11, x + Math.cos(a0 + 2) * 7, y - 14 + Math.sin(a0 + 2) * 11, s, .45); }
      }));
    }
  }
  return { preparar };
})();
if (typeof VillageMap !== "undefined") Ganchos.camada(VillageMap.prototype, "prepareDrawables", "raiozeiro:camadas", base => function (...a) {
  try { RaiozeiroVisual.preparar(this); } catch (e) { if (!this.raiozeiroErro) { this.raiozeiroErro = true; console.error(e); } }
  return base.apply(this, a);
});

// para testes: 5 Raiozeiros no começo da partida (só na página do jogo)
if (typeof location !== "undefined" && typeof village !== "undefined" && village?.hall && RAIOZEIRO.inicialTeste > 0 && !village.world) {
  try { Raiozeiro.tropa(village); } catch (e) { console.error(e); }
}

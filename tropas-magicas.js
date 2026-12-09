"use strict";
// =========================================================
// Aldeia CC — V155: GELEIROS e DRUIDAS
//
// GELEIRO (quarteto de 4): joga uma BOLINHA DE GELO a cada 5 s. Os quatro se revezam:
//   nunca dois jogam juntos (um a cada 1,25 s). Quem é atingido fica CONGELADO por 2 s:
//   não anda, não ataca, fica preso num bloco de gelo (e, congelado, leva +30% de dano,
//   igual ao da Poção de Gelo). Muita partícula: rastro de neve, estilhaços, névoa fria.
//
// DRUIDA (dupla): controla galhos. Crava o cajado e manda RAÍZES por baixo da terra até o inimigo
//   mais perto (V160: e de lá elas pulam para até mais 4 em volta dele, como o raio); elas brotam, enrolam e SEGURAM por 10 s (não andam nem atacam).
//   • se o Druida levar qualquer ataque, ele perde a concentração e SOLTA os presos;
//   • quem está amarrado leva +10% de dano de qualquer ataque;
//   • depois de soltar, ele descansa um pouco antes de lançar de novo.
// Para testes: a partida começa com 4 Geleiros e 2 Druidas na frente do Centro.
// (os tipos e esquadrões ficam em combate.js: UNIT_TYPES é congelado)
// =========================================================
const GELEIRO = { vezEntre: 1.25, congela: 2 };
// V160: prende 1 (o mais perto, até 6,5 casas) e as raízes PULAM dele, como o raio, para até mais 4 inimigos
// em volta do primeiro — num raio de 60% do alcance da Bombarda (12 × 0,6 = 7,2 casas)
const DRUIDA = { presos: 5, laterais: 4, cadeia: .6, segura: 10, alcance: 6.5, bonus: .1, viaja: .55, salto: .35, descanso: 5 };
const druidaCadeia = () => (typeof UNIT_TYPES !== "undefined" && UNIT_TYPES.bombarda ? UNIT_TYPES.bombarda.range : 12) * DRUIDA.cadeia;
// V156: para testar contra o inimigo, a partida começa com UM esquadrão de cada tropa nova:
// 5 Raiozeiros, 4 Geleiros e 2 Druidas. Para desligar uma: ponha 0 no número dela.
const TROPAS_TESTE = [["raiozeiros", 5, 0], ["geleiros", 4, -1], ["druidas", 2, 1], ["aguadeiros", 4, -1, 1], ["lancachamas", 2, 1, 1], ["compressores", 5, 0, 1]]; // V161: + Quinteto do Cubo // V157: + maré e lança-chamas (segunda fileira)

const TropasMagicas = (() => {
  const vitimas = v => [...v.units, ...v.workers, ...(v.rival?.workers || []), ...(v.gnomes?.workers || []), ...(v.gnomes2?.workers || [])];
  const ev = v => (v.eventosMagicos || (v.eventosMagicos = []));
  function evento(v, e) { const l = ev(v); l.push(Object.assign({ t: v.time }, e)); if (l.length > 60) l.splice(0, l.length - 60); }

  // ---------------------------------------------------------------- GELEIRO
  // a vez do esquadrão: só um joga a cada 1,25 s
  function vez(v, u) {
    const dono = u.squad || u, prox = dono._geloVez || 0;
    if (v.time < prox) { u.cooldown = prox - v.time + .02; return false; }
    dono._geloVez = v.time + GELEIRO.vezEntre; return true;
  }
  function congelar(v, u) {
    const t = v.time;
    if (!(u._congelado > t)) u._frozenDesde = t;
    u._congelado = t + GELEIRO.congela;
    u._frozen = Math.max(u._frozen || 0, t + GELEIRO.congela);   // tinta azul e +30% (V150)
    u._rooted = Math.max(u._rooted || 0, t + GELEIRO.congela);   // não anda
    u.cooldown = Math.max(u.cooldown || 0, GELEIRO.congela);     // não ataca
    u.pending = false; u.pendingThrow = null; u.vx = u.vy = 0;
  }
  function acertouGelo(v, p, alvo) {
    if (v.isAlive(alvo)) congelar(v, alvo);
    evento(v, { tipo: "gelo", x: alvo.x, y: alvo.y });
    v.sound?.("pocaoGelo", alvo.x, alvo.y, null, { gain: .4 });
  }
  function errouGelo(v, p) { evento(v, { tipo: "geloChao", x: p.x1, y: p.y1 }); v.sound?.("pocaoGelo", p.x1, p.y1, null, { gain: .25 }); }

  // ---------------------------------------------------------------- DRUIDA
  let proxId = 1;
  function lancar(v, d, alvoPreferido) {
    const t = v.time, probe = { team: d.team }, ja = new Set((v.amarras || []).filter(a => !a.fim).map(a => a.u));
    const livres = vitimas(v).filter(u => !ja.has(u) && v.isAlive(u) && !u.isBuilding && v.hostileTo(probe, u));
    // 1) o primeiro: o mais perto do Druida, no alcance dele
    let primeiro = null, melhor = DRUIDA.alcance + .6;
    for (const u of livres) { const dd = Math.hypot(u.x - d.x, u.y - d.y); if (dd <= melhor) { melhor = dd; primeiro = u; } }
    if (!primeiro) return false;
    const R = druidaCadeia(), lista = (v.amarras || (v.amarras = []));
    const chega1 = t + .25 + DRUIDA.viaja * melhor / DRUIDA.alcance;
    const a1 = { id: proxId++, d, u: primeiro, t0: t, chega: chega1, ate: chega1 + DRUIDA.segura, x0: d.x, y0: d.y, ox: d.x, oy: d.y, fim: false };
    lista.push(a1); let fimMax = a1.ate;
    // 2) as laterais: as raízes saem do primeiro e pulam para os mais perto dele (até 4)
    const outros = livres.filter(u => u !== primeiro).map(u => [Math.hypot(u.x - primeiro.x, u.y - primeiro.y), u]).filter(c => c[0] <= R).sort((a, b) => a[0] - b[0]).slice(0, DRUIDA.laterais);
    outros.forEach(([dd, u], i) => {
      const chega = chega1 + .1 + i * .08 + DRUIDA.salto * dd / R;
      const a = { id: proxId++, d, u, t0: chega1, chega, ate: chega + DRUIDA.segura, x0: d.x, y0: d.y, ox: primeiro.x, oy: primeiro.y, de: a1, fim: false };
      lista.push(a); fimMax = Math.max(fimMax, a.ate);
    });
    d._canalizando = true; d._canalDesde = t;
    d.cooldown = fimMax - t + DRUIDA.descanso;
    v.sound?.("crack", d.x, d.y, null, { gain: .5 });
    return true;
  }
  function soltar(v, a, porque) {
    if (a.fim) return; a.fim = true; a.soltoEm = v.time; a.porque = porque;
    if (a.preso) evento(v, { tipo: "solta", id: a.id, x: a.u.x, y: a.u.y });
  }
  // o Druida levou um ataque: perde a concentração e solta todo mundo
  function interromper(v, d) {
    let algum = false;
    for (const a of v.amarras || []) if (a.d === d && !a.fim) { soltar(v, a, "ataque"); algum = true; }
    if (algum) { d.cooldown = Math.min(d.cooldown || 0, DRUIDA.descanso); evento(v, { tipo: "quebra", x: d.x, y: d.y }); }
    d._canalizando = false;
  }
  function passo(v) {
    const t = v.time;
    for (const a of v.amarras || []) {
      if (a.fim) continue;
      const d = a.d, u = a.u;
      if (!v.isAlive(d)) { soltar(v, a, "druida"); continue; }
      if (Math.hypot(d.x - a.x0, d.y - a.y0) > .8) { soltar(v, a, "andou"); continue; }
      if (!v.isAlive(u)) { a.fim = true; a.soltoEm = t; a.morto = true; continue; }
      if (t >= a.ate) { soltar(v, a, "tempo"); continue; }
      if (t >= a.chega) {
        if (!a.preso) { a.preso = true; a.px = u.x; a.py = u.y; evento(v, { tipo: "prende", id: a.id, x: u.x, y: u.y }); v.sound?.("raizesPrende", u.x, u.y); } // V159: raízes gravadas
        u._rooted = Math.max(u._rooted || 0, t + .1); u._amarrado = t + .1;
        u.cooldown = Math.max(u.cooldown || 0, .15); u.pending = false; u.pendingThrow = null; u.vx = u.vy = 0;
      }
    }
    if (v.amarras?.length) {
      for (const d of new Set(v.amarras.map(a => a.d))) if (!v.amarras.some(a => a.d === d && !a.fim)) d._canalizando = false;
      v.amarras = v.amarras.filter(a => !a.fim || t - a.soltoEm < .05);
    }
  }
  // +10% em quem está amarrado (chamado de Village.damage e do dano "quieto" das poções)
  function bonus(alvo, amt, agora) {
    if (!(alvo?._amarrado > agora) || !(amt > 0)) return amt;
    return amt >= 1 ? amt + Math.max(1, Math.round(amt * DRUIDA.bonus)) : amt * (1 + DRUIDA.bonus);
  }

  // ---------------------------------------------------------------- tropa de teste
  function tropa(v, key, n, lado, fila = 0) {
    const H = v.hall, S = H.size || 4, fx = H.x + S / 2 + lado * 7, fy = H.y + S + 4 + fila * 5, tiles = [];
    const ocupado = (x, y) => v.units.some(u => Math.abs(u.x - x - .5) < .9 && Math.abs(u.y - y - .5) < .9);
    for (let y = Math.floor(fy) - 4; y <= Math.floor(fy) + 6; y++) for (let x = Math.floor(fx) - 6; x <= Math.floor(fx) + 6; x++)
      if (inside(x, y) && !v.blocked(x, y) && !ocupado(x, y) && (x < H.x - 1 || x > H.x + S || y < H.y - 1 || y > H.y + S + 1)) tiles.push([x, y]);
    tiles.sort((a, b) => Math.hypot(a[0] + .5 - fx, a[1] + .5 - fy) - Math.hypot(b[0] + .5 - fx, b[1] + .5 - fy));
    const spec = SQUADS[key], squad = { id: v.squads.length ? v.squads[v.squads.length - 1].id + 1 : 1, key, name: spec.name, members: [] };
    for (let i = 0; i < n; i++) { const [x, y] = tiles[i % Math.max(1, tiles.length)] || [H.x + 5, H.y + 5]; const u = v.makeUnit(spec.unit, v.team || "jogador", x + .5, y + .5); u.squad = squad; squad.members.push(u); }
    v.squads.push(squad); return squad;
  }
  return { vez, congelar, acertouGelo, errouGelo, lancar, soltar, interromper, passo, bonus, tropa };
})();
const Geleiro = { vez: TropasMagicas.vez, acertou: TropasMagicas.acertouGelo, errou: TropasMagicas.errouGelo };
const Druida = { lancar: TropasMagicas.lancar, interromper: TropasMagicas.interromper, bonus: TropasMagicas.bonus };

Ganchos.camada(Village.prototype, "update", "tropas-magicas:passo", update => function (dt) {
  const out = update.call(this, dt);
  if (this.world) return out;
  if (this.amarras?.length) TropasMagicas.passo(this);
  return out;
});

// =================================================================== visual
const TropasMagicasVisual = (() => {
  const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a);
  const parts = [];            // partículas em pixels do mapa (o mesmo espaço do project())
  const estados = new Map();   // amarra.id → estado visual
  let cena = null, relogio = null, vistos = 0, eventosRef = null;
  const congelados = new Set();

  function p(o) { if (parts.length < 1400) parts.push(Object.assign({ vx: 0, vy: 0, g: 0, vida: 0, dur: 1, tam: 2, rot: 0, vr: 0, chao: null, tipo: "p", cor: "#fff", sobe: 0 }, o)); }
  // ---- gelo
  function rastroGelo(x, y, dt) {
    const n = Math.min(6, Math.ceil(dt * 90));
    for (let i = 0; i < n; i++) {
      p({ tipo: "neve", x: x + rnd(-3, 3), y: y + rnd(-3, 3), vx: rnd(-14, 14), vy: rnd(-6, 14), g: 18, dur: rnd(.4, .9), tam: rnd(1, 2), cor: Math.random() < .5 ? "#ffffff" : "#cdefff" });
      if (Math.random() < .35) p({ tipo: "nevoa", x: x + rnd(-2, 2), y: y + rnd(-2, 2), vx: rnd(-5, 5), vy: rnd(-8, 0), dur: rnd(.35, .6), tam: rnd(3, 5), cor: "#bfe8ff" });
      if (Math.random() < .2) p({ tipo: "brilho", x: x + rnd(-4, 4), y: y + rnd(-4, 4), vx: rnd(-10, 10), vy: rnd(-10, 10), dur: rnd(.2, .4), tam: rnd(1, 1.6), cor: "#e8fbff" });
    }
  }
  function explosaoGelo(x, y, chao) {
    const [cx, cy] = project(x, y, chao ? 0 : 12), [gx, gy] = project(x, y, 0);
    for (let i = 0; i < 26; i++) { const a = rnd(0, TAU), s = rnd(40, 130); p({ tipo: "caco", x: cx, y: cy, vx: Math.cos(a) * s, vy: Math.sin(a) * s * .7 - rnd(30, 90), g: 300, chao: gy + rnd(-3, 4), dur: rnd(.7, 1.3), tam: rnd(1.6, 3.4), rot: rnd(0, TAU), vr: rnd(-14, 14), cor: ["#dff6ff", "#a9dcff", "#ffffff", "#7fc4ef"][i % 4] }); }
    for (let i = 0; i < 30; i++) { const a = rnd(0, TAU), s = rnd(15, 70); p({ tipo: "neve", x: cx, y: cy, vx: Math.cos(a) * s, vy: Math.sin(a) * s * .6 - 20, g: 40, dur: rnd(.8, 1.6), tam: rnd(1, 2.2), cor: "#ffffff" }); }
    for (let i = 0; i < 9; i++) { const a = rnd(0, TAU); p({ tipo: "nevoa", x: gx + Math.cos(a) * 6, y: gy - 4 + Math.sin(a) * 3, vx: Math.cos(a) * 18, vy: Math.sin(a) * 7 - 6, dur: rnd(.9, 1.5), tam: rnd(6, 10), cor: "#d6f1ff" }); }
    for (let i = 0; i < 10; i++) p({ tipo: "brilho", x: cx + rnd(-10, 10), y: cy + rnd(-12, 6), vy: rnd(-20, -5), dur: rnd(.4, .9), tam: rnd(1.2, 2), cor: "#ffffff" });
    p({ tipo: "anel", x: gx, y: gy, dur: .45, tam: 26, cor: "#cfefff" });
  }
  function derreter(u) {
    const [x, y] = project(u.x, u.y);
    for (let i = 0; i < 14; i++) { const a = rnd(0, TAU), s = rnd(25, 80); p({ tipo: "caco", x: x + rnd(-8, 8), y: y - rnd(2, 26), vx: Math.cos(a) * s, vy: -rnd(20, 70), g: 280, chao: y + rnd(-2, 3), dur: rnd(.5, .9), tam: rnd(1.4, 2.6), rot: rnd(0, TAU), vr: rnd(-12, 12), cor: ["#dff6ff", "#a9dcff", "#ffffff"][i % 3] }); }
    for (let i = 0; i < 5; i++) p({ tipo: "nevoa", x: x + rnd(-8, 8), y: y - rnd(0, 14), vx: rnd(-8, 8), vy: rnd(-14, -4), dur: rnd(.6, 1), tam: rnd(5, 8), cor: "#e4f5ff" });
  }
  // ---- raízes
  function torroes(x, y, n, forca = 1, cores) {
    const [cx, cy] = project(x, y);
    for (let i = 0; i < n; i++) { const a = rnd(0, TAU), s = rnd(20, 70) * forca; p({ tipo: "p", x: cx + rnd(-4, 4), y: cy + rnd(-2, 2), vx: Math.cos(a) * s, vy: -rnd(60, 150) * forca, g: 420, chao: cy + rnd(-3, 4), dur: rnd(.8, 1.4), tam: rnd(1.5, 3.5), cor: (cores || ["#5e4630", "#7b5d3e", "#3e2e1e", "#8a6a44"])[i % 4] }); }
  }
  function folhas(x, y, n, alto = 14) {
    const [cx, cy] = project(x, y);
    for (let i = 0; i < n; i++) p({ tipo: "folha", x: cx + rnd(-8, 8), y: cy - rnd(4, alto + 10), vx: rnd(-40, 40), vy: -rnd(10, 60), g: 70, chao: cy + rnd(-2, 4), dur: rnd(1.4, 2.4), tam: rnd(1.8, 2.8), rot: rnd(0, TAU), vr: rnd(-6, 6), cor: ["#7da041", "#a9c95e", "#5d8a2c", "#c4d86a"][i % 4], fase: rnd(0, TAU) });
  }
  function motas(x, y, n, alto = 20, cor = "#b8ff7a") {
    const [cx, cy] = project(x, y);
    for (let i = 0; i < n; i++) p({ tipo: "brilho", x: cx + rnd(-10, 10), y: cy - rnd(0, alto), vx: rnd(-6, 6), vy: -rnd(12, 34), dur: rnd(.7, 1.4), tam: rnd(1, 2), cor });
  }
  function lascas(x, y, n) {
    const [cx, cy] = project(x, y);
    for (let i = 0; i < n; i++) { const a = rnd(0, TAU), s = rnd(30, 90); p({ tipo: "lasca", x: cx + rnd(-5, 5), y: cy - rnd(2, 18), vx: Math.cos(a) * s, vy: -rnd(40, 110), g: 360, chao: cy + rnd(-2, 4), dur: rnd(.7, 1.2), tam: rnd(2, 4), rot: rnd(0, TAU), vr: rnd(-16, 16), cor: ["#6b4a2a", "#8a6a44", "#4a321c"][i % 3] }); }
    for (let i = 0; i < 6; i++) p({ tipo: "nevoa", x: cx + rnd(-8, 8), y: cy - rnd(0, 6), vx: rnd(-14, 14), vy: rnd(-10, -2), dur: rnd(.6, 1.1), tam: rnd(5, 8), cor: "#a08a68" });
  }
  // caminho da raiz por baixo da terra (do Druida até o alvo), com zigue-zague
  function caminho(a) {
    const ox = a.ox ?? a.x0, oy = a.oy ?? a.y0, pts = [], dx = a.u.x - ox, dy = a.u.y - oy, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, N = Math.max(5, Math.round(L * 3));
    let s = a.id * 97 + 13; const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280) - .5;
    for (let i = 0; i <= N; i++) { const k = i / N, o = i === 0 || i === N ? 0 : r() * .35; pts.push([ox + dx * k + nx * o, oy + dy * k + ny * o]); }
    return pts;
  }
  function estadoAmarra(a) {
    let st = estados.get(a.id); if (st) return st;
    const ang = Math.random() * TAU;
    st = { a, pts: caminho(a), enrolos: [0, 1, 2].map(i => ({ ang: ang + i * 2.1, baixo: true, giro: i % 2 ? -1 : 1, fase: rnd(0, 6), atraso: i * .1 })),
      // garras: as grandes brotam ATRÁS do preso (na tela) e se curvam por cima dele; duas baixinhas na frente
      garras: [0, 1, 2, 3, 4, 5].map(i => {
        const atras = i < 4, d = atras ? Math.PI * .75 + (i + .5) / 4 * Math.PI + rnd(-.2, .2) : (i === 4 ? -.2 : Math.PI * .5 + .2) + rnd(-.2, .2), r = atras ? rnd(.5, .7) : rnd(.45, .6);
        return { dir: d + Math.PI + rnd(-.4, .4), curva: rnd(-.5, .5), tipo: atras ? (i % 2 ? "garra" : "arco") : "garra", H: atras ? rnd(16, 24) : rnd(6, 9), L: atras ? rnd(.3, .45) : rnd(.15, .25), dx: Math.cos(d) * r, dy: Math.sin(d) * r, larg: atras ? rnd(5, 6.4) : rnd(3.6, 4.4), fase: rnd(0, 6), atraso: .08 + i * .06, folhas: true };
      }),
      cabeca: 0, decos: {} };
    estados.set(a.id, st); return st;
  }
  // 0..1: quanto as raízes estão para fora (brotam, seguram, recolhem)
  function brotado(st, atraso = 0) {
    const a = st.a, t = cena.time;
    if (t < a.chega + atraso) return 0;
    const sobe = Math.min(1, (t - a.chega - atraso) / .45);
    if (a.fim) return Math.max(0, Math.min(sobe, 1 - (t - a.soltoEm) / .55));
    return sobe;
  }
  function pos(st) { const a = st.a; return a.preso && !a.morto ? [a.u.x, a.u.y] : [a.px ?? a.u.x, a.py ?? a.u.y]; }

  function preparar(view) {
    const v = view.village; if (!v || v.world) return;
    const t = v.time, dt = Math.max(0, Math.min(.1, t - (relogio ?? t))); relogio = t;
    if (cena !== v) { parts.length = 0; estados.clear(); congelados.clear(); vistos = 0; }
    cena = v;
    // eventos da lógica
    const evs = v.eventosMagicos || [];
    if (eventosRef !== evs) { eventosRef = evs; vistos = 0; }
    if (vistos > evs.length) vistos = 0;
    for (; vistos < evs.length; vistos++) {
      const e = evs[vistos]; if (t - e.t > 1) continue;
      if (e.tipo === "gelo") explosaoGelo(e.x, e.y, false);
      else if (e.tipo === "geloChao") explosaoGelo(e.x, e.y, true);
      else if (e.tipo === "prende") { torroes(e.x, e.y, 22, 1.1); folhas(e.x, e.y, 10); motas(e.x, e.y, 14); p({ tipo: "anel", ...xy(e.x, e.y), dur: .5, tam: 22, cor: "#9fe060" }); }
      else if (e.tipo === "solta") { lascas(e.x, e.y, 18); folhas(e.x, e.y, 8, 20); torroes(e.x, e.y, 8, .6); }
      else if (e.tipo === "quebra") { const [x, y] = project(e.x, e.y); for (let i = 0; i < 16; i++) { const a = rnd(0, TAU); p({ tipo: "brilho", x: x + Math.cos(a) * 4, y: y - 22 + Math.sin(a) * 4, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60, dur: .45, tam: 1.6, cor: "#d8ff9a" }); } }
    }
    // bolinhas de gelo voando: rastro de neve
    for (const pr of v.projectiles || []) if (pr.kind === "bolaGelo") { const [x, y] = projectileScreenAt(pr, Math.min(1, pr.t / pr.dur)); rastroGelo(x, y, dt); }
    // congelados: névoa fria saindo e estilhaços quando o gelo quebra
    for (const u of congelados) if (!(u._congelado > t) || u.dead) { congelados.delete(u); if (!u.dead) derreter(u); }
    for (const u of [...v.units, ...v.workers]) if (u._congelado > t && !u.dead) {
      congelados.add(u);
      if (Math.random() < dt * 10) { const [x, y] = project(u.x, u.y); p({ tipo: "nevoa", x: x + rnd(-9, 9), y: y - rnd(0, 20), vx: rnd(-5, 5), vy: rnd(-12, -4), dur: rnd(.6, 1), tam: rnd(3, 6), cor: "#e4f5ff" }); }
      if (Math.random() < dt * 8) { const [x, y] = project(u.x, u.y); p({ tipo: "brilho", x: x + rnd(-9, 9), y: y - rnd(2, 28), dur: rnd(.25, .5), tam: rnd(1, 1.8), cor: "#ffffff" }); }
    }
    // druidas concentrados: folhas girando, motas verdes e o fio de energia até cada preso
    for (const a of v.amarras || []) estadoAmarra(a);
    for (const u of v.units) if (u._canalizando && !u.dead) {
      const [x, y] = project(u.x, u.y);
      if (Math.random() < dt * 14) { const an = rnd(0, TAU); p({ tipo: "folha", x: x + Math.cos(an) * 11, y: y - 14 + Math.sin(an) * 5, vx: -Math.sin(an) * 30, vy: Math.cos(an) * 12 - 18, g: 0, dur: rnd(.6, 1), tam: rnd(1.6, 2.4), rot: an, vr: 8, cor: ["#7da041", "#a9c95e", "#c4d86a"][(Math.random() * 3) | 0], fase: an }); }
      if (Math.random() < dt * 18) p({ tipo: "brilho", x: x + 9 + rnd(-3, 3), y: y - 37 + rnd(-3, 3), vx: rnd(-10, 10), vy: rnd(-26, -6), dur: rnd(.4, .8), tam: rnd(1.1, 2), cor: "#c8ff8a" });
    }
    for (const st of estados.values()) {
      const a = st.a, [ux, uy] = pos(st);
      // a raiz corre por baixo da terra: torrões pulando na ponta
      if (!a.preso && !a.fim && cena.time < a.chega) {
        const k = Math.max(0, Math.min(1, (cena.time - a.t0 - .25) / (a.chega - a.t0 - .25 || 1))), q = ponto(st.pts, k);
        if (k > 0 && Math.random() < dt * 40) torroes(q[0], q[1], 1, .5);
        if (k > 0 && Math.random() < dt * 20) motas(q[0], q[1], 1, 4);
      }
      // segurando: motas subindo do preso e o fio verde do cajado
      if (a.preso && !a.fim) {
        if (Math.random() < dt * 7) motas(ux, uy, 1, 22);
        if (Math.random() < dt * 2.5) folhas(ux, uy, 1, 20);
        // V160: sem a bolinha de energia voando até a cabeça do preso — só a raiz
      }
      if (a.fim && cena.time - a.soltoEm > .8) estados.delete(a.id);
    }
    // move as partículas
    let k = 0;
    for (const q of parts) {
      q.vida += dt; if (q.vida >= q.dur) continue;
      q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt;
      if (q.tipo === "folha") q.x += Math.sin(q.vida * 5 + q.fase) * 18 * dt;
      if (q.chao != null && q.y > q.chao && q.vy > 0) { q.y = q.chao; q.vy *= -.25; q.vx *= .45; q.vr *= .4; if (Math.abs(q.vy) < 12) { q.vy = 0; q.g = 0; } }
      parts[k++] = q;
    }
    parts.length = k;
    montarDecos(v);
  }
  function xy(x, y) { const [a, b] = project(x, y); return { x: a, y: b }; }
  function ponto(pts, k) { const f = k * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), r = f - i; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * r, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * r]; }

  // ---------------------------------------------------------------- desenho das camadas
  function blocoGelo(ctx, u) {
    const t = cena.time, [x, y] = project(u.x, u.y), entra = Math.min(1, (t - (u._frozenDesde ?? t)) / .18), resta = u._congelado - t, some = Math.min(1, resta / .25);
    if (entra <= 0 || some <= 0) return;
    const H = 33 * entra;
    ctx.save(); ctx.globalAlpha = some;
    // geada no chão
    ctx.globalAlpha = .55 * some; oval(ctx, x, y + 1, 15, 6, "#e8f7ff"); ctx.globalAlpha = .4 * some; oval(ctx, x, y + 1, 19, 8, null, "#ffffff", 1);
    ctx.globalAlpha = some;
    // bloco: faces com tons diferentes (a luz vem de cima à esquerda)
    const L = [[-11, 2], [-12, -H * .6], [-7, -H], [0, -H - 2], [0, 4]], R = [[0, 4], [0, -H - 2], [7, -H + 1], [12, -H * .55], [11, 2]];
    polygon(ctx, L.map(([a, b]) => [x + a, y + b]), "rgba(200,238,255,.42)", "rgba(255,255,255,.9)", 1);
    polygon(ctx, R.map(([a, b]) => [x + a, y + b]), "rgba(150,210,245,.38)", "rgba(255,255,255,.75)", 1);
    polygon(ctx, [[x - 7, y - H], [x, y - H - 2], [x + 7, y - H + 1], [x, y - H + 3]], "rgba(235,250,255,.75)", "#ffffff", .8);
    // brilho e rachadura
    ctx.globalAlpha = .8 * some; line(ctx, [[x - 9, y - 4], [x - 9.5, y - H * .55], [x - 5.5, y - H + 2]], "#ffffff", 1.2);
    ctx.globalAlpha = .55 * some; line(ctx, [[x + 3, y - H * .3], [x + 6, y - H * .45], [x + 4.5, y - H * .62], [x + 8, y - H * .75]], "#e8fbff", .8);
    // cristais pontudos na base
    ctx.globalAlpha = some;
    for (const [cx, h, inc, w] of [[-12, 9, -.45, 2.6], [-6, 6, -.2, 2.2], [7, 7, .25, 2.4], [12.5, 10, .5, 2.8], [1, 5, .05, 2]]) {
      const bx = x + cx, by = y + 3, hh = h * entra;
      polygon(ctx, [[bx - w, by], [bx + inc * hh - w * .2, by - hh], [bx + w, by]], "rgba(215,244,255,.9)", "#ffffff", .7);
    }
    // brilho piscando
    const pis = .5 + .5 * Math.sin(t * 9 + (u.id || 0)); ctx.globalAlpha = pis * some; ctx.fillStyle = "#ffffff";
    ctx.fillRect(Math.round(x - 6), Math.round(y - H * .7), 1, 3); ctx.fillRect(Math.round(x - 7), Math.round(y - H * .7) + 1, 3, 1);
    ctx.restore();
  }
  function caminhoChao(ctx, st) {
    const a = st.a, t = cena.time, abre = Math.max(0, Math.min(1, (t - a.t0 - .25) / (a.chega - a.t0 - .25 || 1)));
    const fecha = a.fim ? Math.max(0, 1 - (t - a.soltoEm) / .6) : 1, n = Math.max(2, Math.ceil(st.pts.length * abre));
    if (abre <= 0 || fecha <= 0) return;
    const pts = st.pts.slice(0, n).map(q => project(q[0], q[1])); if (abre < 1) pts.push(project(...ponto(st.pts, abre)));
    ctx.save();
    ctx.globalAlpha = .5 * fecha; line(ctx, pts.map(([x, y]) => [x, y + 1]), "#8a6a44", 8);
    ctx.globalAlpha = .9 * fecha; line(ctx, pts, "#2a1c10", 4.6);
    // V160: a raiz grossa aparecendo na rachadura (casca e brilho de cima)
    ctx.globalAlpha = .95 * fecha; line(ctx, pts.map(([x, y]) => [x, y - 1]), "#5b3d22", 3.2);
    ctx.globalAlpha = .6 * fecha; line(ctx, pts.map(([x, y]) => [x - .6, y - 2]), "#9a7246", 1.2);
    // brilho verde correndo dentro da rachadura
    const pul = .5 + .5 * Math.sin(t * 7 + a.id);
    ctx.globalAlpha = (.35 + .35 * pul) * fecha; ctx.globalCompositeOperation = "lighter"; line(ctx, pts, "#7fe03a", 1.2); ctx.globalCompositeOperation = "source-over";
    // montinho de terra na ponta que está andando
    if (abre < 1) { const [hx, hy] = pts[pts.length - 1]; ctx.globalAlpha = fecha; oval(ctx, hx, hy, 5, 2.6, "#6b5236"); oval(ctx, hx, hy - 1, 3.4, 1.6, "#8a6a44"); }
    // boca de terra aberta no preso
    if (a.preso || a.fim) { const [px, py] = project(...pos(st)), g = brotado(st); ctx.globalAlpha = .9 * fecha; oval(ctx, px, py + 1, 14, 6, "#4a3622"); oval(ctx, px, py, 11, 4.6, "#2b1f14"); ctx.globalAlpha = .35 * g * fecha; oval(ctx, px, py, 16, 7, null, "#9fe060", 1.4); }
    ctx.restore();
  }
  // o enrolo das poções sobe até o peito; o do Druida aperta pernas e cintura (o preso continua visível)
  function baixa(pts) { return pts.map(q => [q[0], q[1], q[2] * .62, q[3], q[4]]); }
  // brilho verde (veia mágica) por cima de uma raiz já desenhada
  function veia(ctx, pts, forca) {
    if (pts.length < 3) return;
    const tela = pts.map(q => project(q[0], q[1], Math.max(0, q[2])));
    ctx.save(); ctx.globalAlpha = forca * .35; line(ctx, tela, "#6fd030", 1.8); ctx.globalAlpha = forca * .7; line(ctx, tela, "#d4ff9a", .6); ctx.restore();
  }
  function deco(st, nome, draw) {
    return st.decos[nome] || (st.decos[nome] = { x: 0, y: 0, depth: 0, magica: nome, draw: ctx => { try { draw(ctx); } catch (e) { if (!deco.erro) { deco.erro = true; console.error("tropas-magicas", nome, e); } } return null; } });
  }
  const gelosDeco = new Map();
  function montarDecos(v) {
    const lista = v.decos || (v.decos = []), usados = new Set(), t = v.time;
    const V = typeof PocoesV146Visual !== "undefined" ? PocoesV146Visual : null;
    for (const st of estados.values()) {
      const a = st.a, [ux, uy] = pos(st);
      const c = deco(st, "caminho", ctx => caminhoChao(ctx, st)); c.x = ux; c.y = uy; c.depth = Math.min((a.ox ?? a.x0) + (a.oy ?? a.y0), ux + uy) - 3; usados.add(c);
      if (!V || !(a.preso || a.fim)) continue;
      st.garras.forEach((gz, i) => {
        const d = deco(st, "garra" + i, ctx => { const g = brotado(st, gz.atraso); if (g <= .02) return; const [x, y] = pos(st), rz = Object.assign({}, gz, { bx: x + gz.dx, by: y + gz.dy }); const pts = V.pontosSolta(rz, g, cena.time); V.desenharRaiz(ctx, pts, gz.larg, null, true, cena.time, gz.fase); veia(ctx, pts, g * (.6 + .4 * Math.sin(cena.time * 5 + gz.fase))); });
        d.x = ux + gz.dx; d.y = uy + gz.dy; d.depth = ux + gz.dx + uy + gz.dy; usados.add(d);
      });
      st.enrolos.forEach((e, i) => {
        const g = () => brotado(st, e.atraso);
        const atras = (p0, p1) => Math.cos(p1[4] ?? 0) + Math.sin(p1[4] ?? 0) <= 0 || p1[3] < .25 && (p1[0] + p1[1]) < pos(st)[0] + pos(st)[1];
        const tras = deco(st, "enroloT" + i, ctx => { const k = g(); if (k > .02) { const [x, y] = pos(st); V.desenharRaiz(ctx, baixa(V.pontosEnrolo(e, k, cena.time, x, y)), 5, atras, false, cena.time, e.fase); } });
        const frente = deco(st, "enroloF" + i, ctx => { const k = g(); if (k > .02) { const [x, y] = pos(st), pts = baixa(V.pontosEnrolo(e, k, cena.time, x, y)); V.desenharRaiz(ctx, pts, 5, (p0, p1) => !atras(p0, p1), true, cena.time, e.fase); veia(ctx, pts.filter(q => !atras(null, q)), k * (.55 + .45 * Math.sin(cena.time * 6 + e.fase))); } });
        tras.x = frente.x = ux; tras.y = frente.y = uy; tras.depth = ux + uy - .003; frente.depth = ux + uy + .003; usados.add(tras); usados.add(frente);
      });
    }
    for (const u of [...v.units, ...v.workers]) if (u._congelado > t && !u.dead) {
      let d = gelosDeco.get(u); if (!d) { d = { x: 0, y: 0, depth: 0, magica: "gelo", draw: ctx => { try { blocoGelo(ctx, u); } catch (e) { if (!deco.erro) { deco.erro = true; console.error(e); } } return null; } }; gelosDeco.set(u, d); }
      d.x = u.x; d.y = u.y; d.depth = u.x + u.y + .005; usados.add(d);
    }
    for (const u of gelosDeco.keys()) if (!(u._congelado > t) || u.dead) gelosDeco.delete(u);
    for (let i = lista.length - 1; i >= 0; i--) if (lista[i].magica && !usados.has(lista[i])) lista.splice(i, 1);
    for (const d of usados) if (!lista.includes(d)) lista.push(d);
  }
  // partículas: por cima de tudo, junto com as outras faíscas do jogo
  function particulas(ctx, view) {
    if (!cena || view.village !== cena || !parts.length) return;
    ctx.save();
    for (const q of parts) {
      const k = q.vida / q.dur, fade = Math.min(1, (1 - k) * 2.5);
      if (q.tipo === "p") { ctx.globalAlpha = fade; ctx.fillStyle = q.cor; const s = Math.round(q.tam); ctx.fillRect(Math.round(q.x - s / 2), Math.round(q.y - s / 2), s, s); }
      else if (q.tipo === "neve") { ctx.globalAlpha = fade; ctx.fillStyle = q.cor; const x = Math.round(q.x), y = Math.round(q.y); if (q.tam > 1.6) { ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 3); } else ctx.fillRect(x, y, 1, 1); }
      else if (q.tipo === "caco" || q.tipo === "lasca") {
        ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot); ctx.globalAlpha = fade;
        if (q.tipo === "caco") polygon(ctx, [[-q.tam, 0], [0, -q.tam * .55], [q.tam * 1.2, 0], [0, q.tam * .5]], q.cor, "#ffffff", .5);
        else { ctx.fillStyle = q.cor; ctx.fillRect(-q.tam, -.8, q.tam * 2, 1.6); }
        ctx.restore();
      }
      else if (q.tipo === "nevoa") { ctx.globalAlpha = .38 * (1 - k) * Math.min(1, k * 6); oval(ctx, q.x, q.y, q.tam * (1 + k), q.tam * (1 + k) * .7, q.cor); }
      else if (q.tipo === "brilho") { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = .28 * fade; oval(ctx, q.x, q.y, q.tam * 2.4, q.tam * 2.4, q.cor); ctx.globalAlpha = fade; oval(ctx, q.x, q.y, q.tam * .7, q.tam * .7, "#ffffff"); ctx.globalCompositeOperation = "source-over"; }
      else if (q.tipo === "folha") { ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot); ctx.globalAlpha = fade; oval(ctx, 0, 0, q.tam * 1.3, q.tam * .6, q.cor, "#2d3a14", .5); ctx.restore(); }
      else if (q.tipo === "anel") { ctx.globalAlpha = (1 - k) * .8; oval(ctx, q.x, q.y, q.tam * (.3 + k), q.tam * (.3 + k) * .45, null, q.cor, 2.2 * (1 - k) + .4); }
      else if (q.tipo === "fio") { // bolinha de energia correndo do cajado até o preso, em arco
        const mx = (q.x + q.ex) / 2, my = Math.min(q.y, q.ey) + q.curva, x = (1 - k) * (1 - k) * q.x + 2 * (1 - k) * k * mx + k * k * q.ex, y = (1 - k) * (1 - k) * q.y + 2 * (1 - k) * k * my + k * k * q.ey;
        ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = .5; oval(ctx, x, y, q.tam * 2.2, q.tam * 2.2, q.cor); ctx.globalAlpha = .95; oval(ctx, x, y, q.tam * .7, q.tam * .7, "#f4ffe0"); ctx.globalCompositeOperation = "source-over";
      }
    }
    ctx.restore();
  }
  return { preparar, particulas, parts, estados };
})();

if (typeof VillageMap !== "undefined") Ganchos.camada(VillageMap.prototype, "prepareDrawables", "tropas-magicas:camadas", base => function (...a) {
  try { TropasMagicasVisual.preparar(this); } catch (e) { if (!this.magicasErro) { this.magicasErro = true; console.error(e); } }
  return base.apply(this, a);
});
Ganchos.camada(globalThis, "drawParticles", "tropas-magicas:particulas", base => function (ctx, view) {
  base(ctx, view);
  try { TropasMagicasVisual.particulas(ctx, view); } catch (e) { if (!view.magicasPartErro) { view.magicasPartErro = true; console.error(e); } }
});

// ------------------------------------------------------------------ desenho das tropas
// Geleiro: bolinha de gelo na mão (gira, solta neve), some no arremesso e se forma de novo
function drawIceCaster(ctx, jp, team, time) {
  const mix = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  const REST = [9, -15], BACK = [-4, -30], FRONT = [12, -19], LOW = [9, -12];
  let hand = REST, show = 1;
  if (jp.phase === "wind") hand = mix(REST, BACK, jp.k);
  else if (jp.phase === "throw") { hand = [BACK[0] + (FRONT[0] - BACK[0]) * jp.k, BACK[1] + (FRONT[1] - BACK[1]) * jp.k - 5 * Math.sin(Math.PI * jp.k)]; show = jp.k < .25 ? 1 : 0; }
  else if (jp.phase === "follow") { hand = mix(FRONT, LOW, jp.k); show = 0; }
  else if (jp.phase === "reload") { hand = mix(LOW, REST, jp.k); show = Math.max(0, (jp.k - .2) / .8); }
  line(ctx, [[-1, -18], [-3, -12]], "#c79670", 2.2);
  line(ctx, [[4, -17.5], hand], "#e2b083", 2.4);
  if (show > 0) {
    const bx = hand[0] + 1.5, by = hand[1] - 3.5, r = 3.4 * show;
    ctx.globalAlpha = .3 * show; oval(ctx, bx, by, r + 3, r + 3, "#bfe8ff"); ctx.globalAlpha = 1;
    oval(ctx, bx, by, r, r, "#cfefff", "#4f8fc0", .8); oval(ctx, bx - r * .3, by - r * .3, r * .45, r * .4, "#ffffff");
    for (let i = 0; i < 4; i++) { const a = time * 3 + i * Math.PI / 2; line(ctx, [[bx + Math.cos(a) * r * .8, by + Math.sin(a) * r * .8], [bx + Math.cos(a) * (r + 2.2), by + Math.sin(a) * (r + 2.2)]], "#ffffff", .8); }
    ctx.fillStyle = "#ffffff"; for (let i = 0; i < 3; i++) { const k = (time * 1.5 + i / 3) % 1; ctx.globalAlpha = (1 - k) * show; ctx.fillRect(Math.round(bx - 2 + i * 2), Math.round(by + r + k * 7), 1, 1); }
    ctx.globalAlpha = 1;
  }
  oval(ctx, hand[0], hand[1], 1.5, 1.5, "#e2b083");
}
// Druida: cajado de galho torcido com folhas e uma pedra verde que brilha; no lançamento ergue o cajado
function drawDruidStaff(ctx, jp, team, time) {
  const mix = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  const REST = [8, -15], UP = [9, -24], DOWN = [10, -12];
  let hand = REST, brilho = .5;
  if (jp.phase === "wind") { hand = mix(REST, UP, jp.k); brilho = .5 + .5 * jp.k; }
  else if (jp.phase === "throw") { hand = mix(UP, DOWN, jp.k); brilho = 1; }
  else if (jp.phase === "follow") { hand = DOWN; brilho = 1 - .4 * jp.k; }
  else if (jp.phase === "reload") { hand = mix(DOWN, REST, jp.k); brilho = .6; }
  const pe = [hand[0] + 1, hand[1] + 15], topo = [hand[0] - .5, hand[1] - 18];
  line(ctx, [[-1, -18], [-4, -13]], "#c79670", 2.2);
  // cajado torcido
  line(ctx, [pe, [hand[0] + .6, hand[1] + 5], [hand[0] - .4, hand[1] - 5], [hand[0] + .5, hand[1] - 12], topo], "#2a1a0c", 3.2);
  line(ctx, [pe, [hand[0] + .6, hand[1] + 5], [hand[0] - .4, hand[1] - 5], [hand[0] + .5, hand[1] - 12], topo], "#7a5432", 1.8);
  // ponta enrolada segurando a pedra
  ctx.beginPath(); ctx.arc(topo[0] + 2, topo[1] - 1.5, 2.6, Math.PI * .9, Math.PI * 2.4); ctx.strokeStyle = "#5a3d22"; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.globalAlpha = .35 * brilho; oval(ctx, topo[0] + 2, topo[1] - 1.5, 4.5, 4.5, "#9fe060"); ctx.globalAlpha = 1;
  oval(ctx, topo[0] + 2, topo[1] - 1.5, 1.7, 1.7, "#b8ff7a", "#2d5a14", .6); oval(ctx, topo[0] + 1.5, topo[1] - 2, .6, .6, "#ffffff");
  // folhinhas no cajado
  for (const [dx, dy, a] of [[-2.2, 4, -.9], [2.2, 7, .7], [-1.8, 11, -1.1]]) { ctx.save(); ctx.translate(topo[0] + dx * .4, topo[1] + dy); ctx.rotate(a + Math.sin(time * 3 + dy) * .2); oval(ctx, dx > 0 ? 2 : -2, 0, 2.4, 1.2, "#7da041", "#2d3a14", .5); ctx.restore(); }
  line(ctx, [[4, -17.5], hand], "#e2b083", 2.4); oval(ctx, hand[0], hand[1], 1.6, 1.6, "#e2b083");
}

// para testes: um esquadrão de cada tropa nova na frente do Centro (só na página do jogo)
if (MODO_TESTE && typeof location !== "undefined" && typeof village !== "undefined" && village?.hall && !village.world) { // V167: só com ?teste
  for (const [key, total, lado, fila] of TROPAS_TESTE) {
    try { for (let falta = total; falta > 0;) { const n = Math.min(SQUADS[key].count, falta); TropasMagicas.tropa(village, key, n, lado, fila); falta -= n; } }
    catch (e) { console.error(e); }
  }
}

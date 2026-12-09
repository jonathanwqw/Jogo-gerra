"use strict";
// =========================================================
// Aldeia CC — V157: TROPA DA ÁGUA e TROPA DO FOGO
//
// ÁGUA — Quarteto da maré (4 Aguadeiros). Eles NÃO atacam um por um: o ataque é do GRUPO.
//   Quando o inimigo chega no alcance, os quatro erguem os braços juntos e levantam UMA onda
//   no chão, que corre na direção do inimigo derrubando e EMPURRANDO para trás quem estiver no
//   caminho. No fim ela quebra, cai como água, vira uma poça que vai sumindo — e só então vem a
//   próxima. A força da onda é a soma do grupo (5 por Aguadeiro vivo).
//   A onda é desenhada em fatias e camadas (sombra molhada, costas, face transparente com água
//   escorrendo, brilho, crista enrolando, espuma da crista e da base, borrifos, névoa, rastro
//   molhado, poça com ondinhas e espuma se desfazendo).
//
// FOGO — Dupla de lança-chamas. Inspirado nos lança-chamas da 2ª Guerra: o combustível engrossado
//   sai como um JATO em arco que vai longe, gruda onde cai e continua queimando no chão.
//   O Lança-chamas jorra por 4,5 s varrendo de um lado para o outro e risca uma LINHA DE FOGO no
//   chão (para segurar uma passagem); depois descansa 10 s. O fogo do chão queima por 9 s e deixa
//   o chão chamuscado. Quem pisa no fogo pega fogo e continua queimando um pouco depois de sair.
//   Visual: jato com brilho, núcleo branco, bolhas de fogo correndo, fumaça e faíscas; no chão,
//   poça de combustível, línguas de fogo em camadas, brasas, fumaça e a LUZ do fogo no chão.
// =========================================================
const AGUA = { largura: 1.7, ergue: .35, vel: 4.2, quebra: .6, poca: 2.6, alcanceExtra: 2.2, alcanceMax: 8, empurrao: 2.2, empurraTempo: .5, danoPor: 5, recarga: 7, alturaBase: 24,
  // V160: ARRASTO — quem a onda pega vai junto com ela (surfando na frente da crista) até ela quebrar,
  // apanhando o tempo todo; se bater numa parede/casa no caminho, leva uma pancada
  arrastoDps: 9, pancada: 6, molhaChao: 5 };
// V160: +20% de alcance (range 5 → 6, em combate.js), jato 25% mais rápido (voo .32 → .256),
// varre mais longe (1,9 → 2,9 para cada lado) e o traço é GROSSO: 3 faixas de fogo e dano em área maior
const FOGO = { jorro: 4.5, descanso: 10, varre: 2.9, voo: .256, queima: 9, chamuscado: 4, raioFogo: .8, raioJato: 1.05, faixa: .38, dps: 6, dpsJato: 10, pegaFogo: 2, dpsCorpo: 3, passoMancha: .3 };

const AguaFogo = (() => {
  const vitimas = v => [...v.units, ...v.workers, ...(v.rival?.workers || []), ...(v.gnomes?.workers || []), ...(v.gnomes2?.workers || [])];
  const evs = v => (v.eventosElementais || (v.eventosElementais = []));
  function evento(v, e) { const l = evs(v); l.push(Object.assign({ t: v.time }, e)); if (l.length > 80) l.splice(0, l.length - 80); }
  let proxId = 1;
  // dano "de elemento": sem jorro de sangue (água empurra, fogo queima)
  function ferir(v, u, amt, de, ang) {
    const n = v.fx.length; v.damage(u, amt, v.isAlive(de) ? de : null, ang);
    for (let i = v.fx.length - 1; i >= n; i--) if (v.fx[i].kind === "hit") v.fx.splice(i, 1);
  }

  // ------------------------------------------------------------------ ÁGUA
  function membrosVivos(v, u) { return (u.squad?.members || [u]).filter(m => v.isAlive(m) && m.type === "aguadeiro"); }
  // um Aguadeiro com o inimigo no alcance chama o grupo inteiro
  function onda(v, u, alvo) {
    const sq = u.squad || u, t = v.time;
    if (t < (sq._ondaPronta || 0)) { u.cooldown = sq._ondaPronta - t + .02; u.anim = 9; return false; }
    const grupo = membrosVivos(v, u); if (!grupo.length) return false;
    const cx = grupo.reduce((s, m) => s + m.x, 0) / grupo.length, cy = grupo.reduce((s, m) => s + m.y, 0) / grupo.length;
    let dx = alvo.x - cx, dy = alvo.y - cy; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    const w = { id: proxId++, ox: cx + dx * .8, oy: cy + dy * .8, dx, dy, W: AGUA.largura, alcance: Math.min(AGUA.alcanceMax, Math.max(3, d - .8 + AGUA.alcanceExtra)), t0: t,
      team: u.team, dano: AGUA.danoPor * grupo.length, H: AGUA.alturaBase + 2 * grupo.length, quem: grupo.slice(), atingidos: new Set(), fim: false };
    (v.ondas || (v.ondas = [])).push(w);
    const pronta = t + AGUA.recarga; sq._ondaPronta = pronta;
    for (const m of grupo) { m.cooldown = AGUA.recarga; m.anim = 0; m._lancouOnda = t; const ax = alvo.x - m.x, ay = alvo.y - m.y; if (Math.abs(ax - ay) > .02) m.face = ax - ay > 0 ? 1 : -1; }
    v.sound?.("onda", w.ox, w.oy);
    return true;
  }
  // geometria da onda (usada pela lógica e pelo desenho)
  function ondaEstado(w, t) {
    const i = t - w.t0, A = AGUA, viagem = Math.max(.1, (w.alcance - .3) / A.vel);
    if (i < A.ergue) { const k = i / A.ergue; return { fase: "ergue", k, s: .3 * k, h: w.H * (1 - (1 - k) * (1 - k)) }; }
    if (i < A.ergue + viagem) { const k = (i - A.ergue) / viagem; return { fase: "corre", k, s: .3 + (w.alcance - .3) * k, h: w.H * (1 - .12 * k) }; }
    const j = i - A.ergue - viagem;
    if (j < A.quebra) { const k = j / A.quebra; return { fase: "quebra", k, s: w.alcance + .75 * Math.sin(k * Math.PI / 2), h: w.H * .88 * Math.pow(1 - k, 1.6) }; }
    const k = (j - A.quebra) / A.poca;
    return { fase: k < 1 ? "poca" : "fim", k: Math.min(1, k), s: w.alcance + .75, h: 0 };
  }
  function passoOndas(v) {
    const t = v.time;
    for (const w of v.ondas || []) {
      const e = ondaEstado(w, t);
      if (e.fase === "fim") { w.fim = true; continue; }
      if (e.fase === "quebra" && !w.quebrou) { w.quebrou = true; evento(v, { tipo: "quebra", id: w.id }); v.sound?.("ondaQuebra", w.ox + w.dx * e.s, w.oy + w.dy * e.s); }
      if (e.fase === "poca" || (e.fase === "quebra" && e.k > .45)) continue;
      const probe = { team: w.team };
      for (const u of vitimas(v)) {
        if (w.atingidos.has(u) || !v.isAlive(u) || u.isBuilding || !v.hostileTo(probe, u)) continue;
        const rx = u.x - w.ox, ry = u.y - w.oy, a = rx * w.dx + ry * w.dy, l = -rx * w.dy + ry * w.dx;
        if (Math.abs(l) > w.W * .95 || a < e.s - .65 || a > e.s + .35) continue;
        w.atingidos.add(u);
        ferir(v, u, Math.max(1, Math.round(w.dano * (e.fase === "quebra" ? .6 : 1))), w.quem.find(m => v.isAlive(m)), Math.atan2(w.dy, w.dx));
        if (v.isAlive(u)) {
          if (e.fase === "corre") (w.arrastados || (w.arrastados = [])).push({ u, l });   // V160: vai junto com a onda
          else empurrar(v, u, w, t);
          u._rooted = Math.max(u._rooted || 0, t + AGUA.empurraTempo + .15); u.cooldown = Math.max(u.cooldown || 0, .7); u.pending = false; u.pendingThrow = null;
          u._molhado = t + 3;
        }
        evento(v, { tipo: "molha", x: u.x, y: u.y, dx: w.dx, dy: w.dy });
      }
    }
    if (v.ondas?.length) v.ondas = v.ondas.filter(w => !w.fim);
  }
  function empurrar(v, u, w, t) {
    u._empurrado = { vx: w.dx * AGUA.empurrao / AGUA.empurraTempo, vy: w.dy * AGUA.empurrao / AGUA.empurraTempo, ate: t + AGUA.empurraTempo, w };
  }
  // V160: arrasto — o preso na onda é levado na frente da crista e apanha enquanto vai
  function passoArrasto(v, dt) {
    const t = v.time;
    for (const w of v.ondas || []) {
      if (!w.arrastados?.length) continue;
      const e = ondaEstado(w, t), dono = w.quem.find(m => v.isAlive(m));
      for (const a of w.arrastados) {
        const u = a.u; if (a.solto || !v.isAlive(u)) { a.solto = true; continue; }
        if (e.fase !== "corre") { a.solto = true; empurrar(v, u, w, t); continue; }
        const s = e.s + .3, nx = w.ox + w.dx * s - w.dy * a.l, ny = w.oy + w.dy * s + w.dx * a.l;
        if (v.blocked(Math.floor(nx), Math.floor(ny))) { a.solto = true; ferir(v, u, AGUA.pancada, dono, Math.atan2(w.dy, w.dx)); evento(v, { tipo: "molha", x: u.x, y: u.y, dx: w.dx, dy: w.dy }); continue; }
        if (Math.hypot(nx - u.x, ny - u.y) < 1.2) { u.x = nx; u.y = ny; }   // só puxa para a frente, sem teleportar
        u.vx = u.vy = 0; u._rooted = Math.max(u._rooted || 0, t + .3); u.cooldown = Math.max(u.cooldown || 0, .5); u.pending = false; u.pendingThrow = null; u._molhado = t + 3; u._arrastado = t + .1;
        u._aguaAcc = (u._aguaAcc || 0) + AGUA.arrastoDps * dt;
        if (u._aguaAcc >= 1) { const n = Math.floor(u._aguaAcc); u._aguaAcc -= n; ferir(v, u, n, dono, Math.atan2(w.dy, w.dx)); }
      }
      w.arrastados = w.arrastados.filter(a => !a.solto);
    }
  }
  // empurrão: desliza para trás sem atravessar parede, casa ou água funda
  function passoEmpurrao(v, dt) {
    const t = v.time;
    for (const u of v.units) {
      const e = u._empurrado; if (!e) continue;
      if (t >= e.ate || u.dead) { u._empurrado = null; continue; }
      const k = Math.max(.25, (e.ate - t) / AGUA.empurraTempo) * 1.4;
      const nx = u.x + e.vx * k * dt, ny = u.y + e.vy * k * dt;
      if (!v.blocked(Math.floor(nx), Math.floor(ny))) { u.x = nx; u.y = ny; }
      else { u._empurrado = null; if (v.isAlive(u)) ferir(v, u, AGUA.pancada, e.w?.quem?.find(m => v.isAlive(m)), Math.atan2(e.vy, e.vx)); }
    }
  }

  // ------------------------------------------------------------------ FOGO
  function bico(u) { return [u.x + (u.face || 1) * .3, u.y - (u.face || 1) * .3]; }
  function jorrar(v, u, alvo) {
    const t = v.time; let dx = alvo.x - u.x, dy = alvo.y - u.y; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    const alc = Math.min(d, militarySpec(v, u).range);
    const lado = Math.random() < .5 ? 1 : -1;
    u._jorro = { t0: t, ate: t + FOGO.jorro, cx: u.x + dx * alc, cy: u.y + dy * alc, dx, dy, px: -dy * lado, py: dx * lado, x0: u.x, y0: u.y, ultimo: null, alvoId: alvo.id };
    u.cooldown = FOGO.jorro + FOGO.descanso;
    evento(v, { tipo: "acende", x: u.x, y: u.y });
    // V159: o jato gravado (de um ponto qualquer do arquivo) + a camada sobreposta, os dois cortados no fim do jorro
    u._jorro.som = "jato" + u.id + "@" + t.toFixed(2);
    v.sound?.("lancaChamas", u.x, u.y, null, { dur: FOGO.jorro + .2, offset: Math.random() * 14, saida: .5, tag: u._jorro.som });
    v.sound?.("lancaChamasCamada", u.x, u.y, null, { dur: FOGO.jorro + .5, saida: 1, tag: u._jorro.som });
    return true;
  }
  // onde o combustível está caindo agora (varre de um lado para o outro, com um leve vai-e-vem)
  function mira(j, t) {
    const k = Math.max(0, Math.min(1, (t - j.t0) / FOGO.jorro)), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2, off = -FOGO.varre + 2 * FOGO.varre * e, vai = Math.sin(t * 5.5) * .22;
    return [j.cx + j.px * off + j.dx * vai, j.cy + j.py * off + j.dy * vai];
  }
  function passoFogo(v, dt) {
    const t = v.time, fogos = v.fogos || (v.fogos = []);
    for (const u of v.units) {
      const j = u._jorro; if (!j) continue;
      if (!v.isAlive(u) || t >= j.ate || Math.hypot(u.x - j.x0, u.y - j.y0) > .6) { if (t < j.ate - .3) v.sound?.("paraSom", u.x, u.y, null, { tag: j.som }); u._jorro = null; evento(v, { tipo: "apaga", x: u.x, y: u.y }); continue; }
      const ax = j.cx - u.x, ay = j.cy - u.y; if (Math.abs(ax - ay) > .02) u.face = ax - ay > 0 ? 1 : -1;
      u.vx = u.vy = 0;
      // o combustível que sai agora só cai depois do voo; risca o chão por onde passa
      if (t - j.t0 < FOGO.voo) continue;
      const [lx, ly] = mira(j, t - FOGO.voo);
      if (!inside(Math.floor(lx), Math.floor(ly))) continue;
      if (!j.ultimo || Math.hypot(lx - j.ultimo[0], ly - j.ultimo[1]) >= FOGO.passoMancha) {
        j.ultimo = [lx, ly];
        fogos.push({ id: proxId++, x: lx, y: ly, t0: t, ate: t + FOGO.queima, team: u.team, dono: u, seed: Math.random() * 1000, esc: 1.25 });
        // V160: traço grosso — mais duas faixas de fogo, uma antes e uma depois da linha
        for (const lado of [-1, 1]) {
          const fx = lx + j.dx * FOGO.faixa * lado + (Math.random() - .5) * .12, fy = ly + j.dy * FOGO.faixa * lado + (Math.random() - .5) * .12;
          if (inside(Math.floor(fx), Math.floor(fy)) && !v.blocked(Math.floor(fx), Math.floor(fy))) fogos.push({ id: proxId++, x: fx, y: fy, t0: t + .05, ate: t + FOGO.queima * .9, team: u.team, dono: u, seed: Math.random() * 1000, esc: .95 });
        }
      }
      queimarEm(v, lx, ly, FOGO.raioJato, FOGO.dpsJato * dt, u, u.team);
    }
    for (const f of fogos) queimarEm(v, f.x, f.y, FOGO.raioFogo, FOGO.dps * dt, f.dono, f.team);
    if (fogos.length) v.fogos = fogos.filter(f => t < f.ate);
    // quem pegou fogo continua queimando um pouco
    for (const u of vitimas(v)) if (u._queima > t && v.isAlive(u)) acumula(v, u, FOGO.dpsCorpo * dt, u._queimaDe);
  }
  function queimarEm(v, x, y, r, amt, dono, team) {
    const probe = { team }, t = v.time;
    for (const u of vitimas(v)) {
      if (!v.isAlive(u) || u.isBuilding || !v.hostileTo(probe, u) || Math.abs(u.x - x) > r || Math.abs(u.y - y) > r || Math.hypot(u.x - x, u.y - y) > r) continue;
      if (u._queimaTick === t) continue; u._queimaTick = t;   // várias manchas juntas não somam
      if (!(u._queima > t)) { evento(v, { tipo: "pega", id: u.id }); v.sound?.("fogoChama", u.x, u.y, null, { gain: .8 }); } // V159
      u._queima = t + FOGO.pegaFogo; u._queimaDe = dono;
      acumula(v, u, amt, dono);
    }
  }
  function acumula(v, u, amt, dono) {
    u._fogoAcc = (u._fogoAcc || 0) + amt;
    if (u._fogoAcc >= 1) { const n = Math.floor(u._fogoAcc); u._fogoAcc -= n; ferir(v, u, n, dono, 0); }
  }

  function passo(v, dt) {
    if (v.ondas?.length) { passoOndas(v); passoArrasto(v, dt); }
    passoEmpurrao(v, dt);
    if (v.fogos?.length || v.units.some(u => u._jorro) || v._queimando > v.time) {
      passoFogo(v, dt);
      v._queimando = Math.max(0, ...vitimas(v).map(u => u._queima || 0));
    }
  }
  return { onda, ondaEstado, jorrar, mira, bico, passo, membrosVivos };
})();

Ganchos.camada(Village.prototype, "update", "agua-fogo:passo", update => function (dt) {
  const out = update.call(this, dt);
  if (this.world) return out;
  if (this.ondas?.length || this.fogos?.length || this.units.some(u => u._jorro || u._empurrado) || this._queimando > this.time) AguaFogo.passo(this, dt);
  return out;
});

// sons sintetizados (onda subindo e quebrando; o rugido do jato; o fogo pegando)
if (typeof SOUNDS !== "undefined") {
  Object.assign(SOUNDS, {
    onda: (e, o, t) => {
      e.noise(o, t, { dur: 1.5, filter: "lowpass", f0: 260, f1: 1600, a: .45, peak: .55, brown: true });
      e.noise(o, t, { dur: 1.1, filter: "bandpass", f0: 900, f1: 2600, Q: .6, a: .5, peak: .16, delay: .2 });
      e.tone(o, t, { f0: 70, f1: 46, dur: 1.2, a: .3, peak: .25 });
      return 1.8;
    },
    ondaQuebra: (e, o, t) => {
      e.noise(o, t, { dur: .9, filter: "highpass", f0: 1400, f1: 600, a: .01, peak: .42 });
      e.noise(o, t, { dur: 1.3, filter: "lowpass", f0: 1800, f1: 220, a: .02, peak: .6, brown: true });
      for (let i = 0; i < 6; i++) e.noise(o, t, { dur: .05, filter: "bandpass", f0: 2400 + i * 300, Q: 2, peak: .12, delay: .15 + i * .09 });
      return 1.5;
    },
    chamas: (e, o, t) => {
      e.noise(o, t, { dur: .5, filter: "bandpass", f0: 400, f1: 2400, Q: .7, a: .02, peak: .35 });          // fuuush da ignição
      e.noise(o, t, { dur: 4.4, filter: "lowpass", f0: 900, f1: 600, a: .25, peak: .42, brown: true, delay: .15 }); // rugido do jato
      e.noise(o, t, { dur: 4.2, filter: "bandpass", f0: 1600, f1: 1200, Q: .5, a: .3, peak: .1, delay: .2 });   // chiado
      for (let i = 0; i < 14; i++) e.noise(o, t, { dur: .03, filter: "highpass", f0: 2200, peak: .1, delay: .4 + i * .29 }); // estalos
      return 4.8;
    },
    fogoPega: (e, o, t) => { e.noise(o, t, { dur: .45, filter: "bandpass", f0: 500, f1: 1800, Q: .8, a: .03, peak: .3 }); return .5; }
  });
  if (typeof SOUND_RULES !== "undefined") Object.assign(SOUND_RULES, { onda: { gap: .5, max: 2 }, ondaQuebra: { gap: .4, max: 2 }, chamas: { gap: .3, max: 2 }, fogoPega: { gap: .25, max: 2 } });
}

// =================================================================== visual
const AguaFogoVisual = (() => {
  const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), clamp01 = k => Math.max(0, Math.min(1, k));
  const parts = [];             // partículas em pixels do mapa
  const chamuscados = [];       // chão queimado que fica depois do fogo
  const marcas = [];            // V160: água que fica no chão por onde a onda passou (com espuma)
  const ultimaMarca = new Map();
  let cena = null, relogio = null, vistos = 0, evRef = null;
  const fogosVistos = new Map();
  function p(o) { if (parts.length < 1800) parts.push(Object.assign({ vx: 0, vy: 0, g: 0, vida: 0, dur: 1, tam: 2, rot: 0, vr: 0, chao: null, tipo: "gota", cor: "#fff" }, o)); }
  const P = (w, a, l, z = 0) => project(w.ox + w.dx * a - w.dy * l, w.oy + w.dy * a + w.dx * l, z);
  const env = (w, l) => Math.pow(Math.max(0, 1 - (l / w.W) ** 2), .55);

  // ------------------------------------------------------------- partículas
  function borrifosCrista(w, e, dt) {
    if (e.h < 3) return;
    const n = Math.min(14, Math.ceil(dt * (e.fase === "quebra" ? 160 : 70)));
    for (let i = 0; i < n; i++) {
      const l = rnd(-w.W, w.W) * .95, h = e.h * env(w, l), [x, y] = P(w, e.s + .02, l, h), [gx, gy] = P(w, e.s + .3, l, 0);
      const [fx, fy] = P(w, e.s + 1, l, 0), sx = (fx - gx), sy = (fy - gy);
      p({ tipo: "gota", x, y, vx: sx * rnd(.3, .9) + rnd(-12, 12), vy: sy * rnd(.3, .9) - rnd(30, 80), g: 300, chao: gy + rnd(-2, 3), dur: rnd(.4, .8), tam: rnd(1, 2.2), cor: Math.random() < .6 ? "#e8f6ff" : "#8fd0ff" });
      if (Math.random() < .25) p({ tipo: "nevoa", x, y: y - rnd(0, 4), vx: sx * .2, vy: -rnd(6, 16), dur: rnd(.5, .9), tam: rnd(4, 7), cor: "#e6f4ff" });
    }
  }
  function estouro(w, e) {
    for (let i = 0; i < 140; i++) {
      const l = rnd(-w.W, w.W) * 1.05, h = w.H * .7 * env(w, l), [x, y] = P(w, e.s, l, h * rnd(.3, 1)), [gx, gy] = P(w, e.s + .4, l, 0), [fx, fy] = P(w, e.s + 1, l, 0);
      p({ tipo: "gota", x, y, vx: (fx - gx) * rnd(.2, 1.3) + rnd(-25, 25), vy: (fy - gy) * rnd(.2, 1) - rnd(50, 140), g: 340, chao: gy + rnd(-4, 6), dur: rnd(.6, 1.2), tam: rnd(1.2, 2.8), cor: ["#ffffff", "#cdeaff", "#8fd0ff", "#5fb4f0"][i % 4] });
    }
    for (let i = 0; i < 26; i++) { const l = rnd(-w.W, w.W), [x, y] = P(w, e.s + rnd(0, .5), l, rnd(2, 12)); p({ tipo: "nevoa", x, y, vx: rnd(-14, 14), vy: -rnd(4, 16), dur: rnd(1, 1.8), tam: rnd(7, 12), cor: "#e6f4ff" }); }
  }
  function respingo(x, y, dx, dy) {
    const [cx, cy] = project(x, y, 10), [ex, ey] = project(x + dx, y + dy, 0), [gx, gy] = project(x, y, 0);
    for (let i = 0; i < 22; i++) p({ tipo: "gota", x: cx + rnd(-5, 5), y: cy + rnd(-8, 6), vx: (ex - gx) * rnd(.4, 1.2) + rnd(-30, 30), vy: -rnd(40, 110), g: 320, chao: gy + rnd(-2, 3), dur: rnd(.5, .9), tam: rnd(1, 2.2), cor: Math.random() < .5 ? "#ffffff" : "#8fd0ff" });
  }
  function brasas(x, y, n, forca = 1) {
    for (let i = 0; i < n; i++) p({ tipo: "brasa", x: x + rnd(-6, 6), y: y - rnd(0, 8), vx: rnd(-18, 18) * forca, vy: -rnd(25, 70) * forca, g: -10, dur: rnd(.6, 1.3), tam: rnd(.8, 1.6), cor: Math.random() < .5 ? "#ffd24a" : "#ff8a1e", fase: rnd(0, TAU) });
  }
  function fumaca(x, y, n, escura = .5) {
    for (let i = 0; i < n; i++) p({ tipo: "fumaca", x: x + rnd(-5, 5), y: y - rnd(4, 14), vx: rnd(-6, 10), vy: -rnd(14, 30), dur: rnd(1.2, 2.2), tam: rnd(4, 7), cor: escura > .5 ? "#2c2622" : "#5a524a" });
  }

  // ------------------------------------------------------------- V160: água no chão e espuma no rastro
  function rastroAgua(w, e, dt) {
    const t = cena.time, ult = ultimaMarca.get(w.id) ?? .2;
    if (e.s - ult >= .32 && e.fase !== "ergue") {
      ultimaMarca.set(w.id, e.s);
      const n = 4 + (Math.random() < .5 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const l = (-1 + 2 * (i + Math.random() * .8 + .1) / n) * w.W * .95, a = e.s - .35 + rnd(-.12, .12);
        marcas.push({ x: w.ox + w.dx * a - w.dy * l, y: w.oy + w.dy * a + w.dx * l, t0: t, dur: AGUA.molhaChao * rnd(.8, 1.2), r: rnd(.38, .62), seed: rnd(0, 1000), dx: w.dx, dy: w.dy });
      }
    }
    // espuma na base da onda escorrendo para trás (o rastro branco)
    if (e.h > 2) {
      const k = Math.random() < dt * 45 % 1 ? Math.ceil(dt * 45) : Math.floor(dt * 45);
      for (let i = 0; i < k; i++) {
        const l = rnd(-w.W, w.W) * env(w, 0) * .95, [x, y] = P(w, e.s - rnd(.05, .5), l, 0), [bx, by] = P(w, e.s - 1, l, 0), [ax, ay] = P(w, e.s, l, 0);
        p({ tipo: "espuma", x, y, vx: (bx - ax) * rnd(.2, .6), vy: (by - ay) * rnd(.2, .6), dur: rnd(.6, 1.3), tam: rnd(1.6, 3) });
      }
    }
  }
  function marcaChao(ctx, m) {
    const t = cena.time, i = t - m.t0, k = i / m.dur; if (k >= 1) return;
    const [x, y] = project(m.x, m.y), [x2] = project(m.x + .5, m.y + .5), [x3] = project(m.x + .5, m.y - .5);
    const px = Math.max(8, Math.abs(x3 - x2)) * m.r * 1.15, py = px * .5, entra = Math.min(1, i / .25), seca = 1 - Math.pow(k, 1.4), s = m.seed;
    const forma = (esc, amp) => { const pts = []; for (let q = 0; q < 18; q++) { const an = q / 18 * TAU, b = 1 + amp * Math.sin(an * 3 + s) + amp * .6 * Math.sin(an * 5 + s * 2); pts.push([x + Math.cos(an) * px * esc * b, y + Math.sin(an) * py * esc * b]); } return pts; };
    ctx.save();
    // terra molhada (escura) e a água por cima, em camadas
    ctx.globalAlpha = .3 * entra * seca; poly(ctx, forma(1.15 * (1 - .25 * k), .12), "#1e3646");
    ctx.globalAlpha = .26 * entra * seca; poly(ctx, forma(.92 * (1 - .35 * k), .1), "#3a78a8");
    ctx.globalAlpha = .22 * entra * seca; poly(ctx, forma(.62 * (1 - .45 * k), .14), "#5fa6d8");
    // reflexo do céu
    ctx.globalAlpha = (.22 + .08 * Math.sin(t * 2.4 + s)) * entra * seca; poly(ctx, forma(.3 * (1 - .4 * k), .2).map(([a, b]) => [a - px * .25, b - py * .3]), "#dff2ff");
    // renda de espuma na borda, se desfazendo
    const esp = Math.max(0, 1 - k * 1.6);
    if (esp > 0) {
      ctx.globalAlpha = .6 * esp * entra;
      for (let q = 0; q < 7; q++) {
        const an = q / 7 * TAU + s, b = .85 + .2 * Math.sin(q * 2.3 + s), r = (1.3 + (q % 3) * .5) * (.4 + .6 * esp);
        oval(ctx, x + Math.cos(an) * px * b, y + Math.sin(an) * py * b, r * 1.4, r * .7, "#ffffff");
      }
      ctx.globalAlpha = .45 * esp * entra; oval(ctx, x, y, px * .9, py * .9, null, "#f2fbff", 1);
    }
    ctx.restore();
  }

  // ------------------------------------------------------------- onda: fatias em camadas
  const N_FATIAS = 12;
  function fatia(ctx, w, e, i) {
    const l0 = -w.W + 2 * w.W * i / N_FATIAS, l1 = -w.W + 2 * w.W * (i + 1) / N_FATIAS, t = cena.time;
    const ond = l => 1 + .07 * Math.sin(t * 7 + l * 4 + w.id) + .04 * Math.sin(t * 13 - l * 9);
    const h0 = e.h * env(w, l0) * ond(l0), h1 = e.h * env(w, l1) * ond(l1), s = e.s;
    if (h0 < .5 && h1 < .5) return;
    const quebra = e.fase === "quebra" ? e.k : 0, lip = .05 + .3 * quebra, cr = -.15 + .2 * quebra, tras = -1.1 - .3 * (e.fase === "ergue" ? 1 - e.k : 0);
    const ve = w.dx + w.dy > 0;   // anda na direção da câmera: a face da frente aparece por cima das costas
    ctx.save();
    // 1) sombra molhada no chão, por baixo da onda
    ctx.globalAlpha = .28; poly(ctx, [P(w, s + tras - .2, l0), P(w, s + tras - .2, l1), P(w, s + .25, l1), P(w, s + .25, l0)], "#123a5e");
    const costas = () => {
      // 2) costas: azul fundo embaixo, mais claro perto da crista
      const [bx, by] = P(w, s + tras, (l0 + l1) / 2), [tx, ty] = P(w, s + cr, (l0 + l1) / 2, (h0 + h1) / 2), g = ctx.createLinearGradient(bx, by, tx, ty);
      g.addColorStop(0, "rgba(22,70,120,.55)"); g.addColorStop(.6, "rgba(42,120,190,.9)"); g.addColorStop(1, "rgba(120,195,240,.95)");
      ctx.globalAlpha = 1; poly(ctx, [P(w, s + tras, l0), P(w, s + tras, l1), P(w, s + cr, l1, h1), P(w, s + cr, l0, h0)], g);
      // reflexo do céu nas costas
      ctx.globalAlpha = .25 + .1 * Math.sin(t * 3 + i); line(ctx, [P(w, s + tras * .45, l0, (h0) * .55), P(w, s + tras * .45, l1, h1 * .55)], "#d8f0ff", 1);
    };
    const face = () => {
      // 3) face da frente: transparente, mais escura na base
      const [bx, by] = P(w, s, (l0 + l1) / 2), [tx, ty] = P(w, s + cr, (l0 + l1) / 2, (h0 + h1) / 2), g = ctx.createLinearGradient(tx, ty, bx, by);
      g.addColorStop(0, "rgba(160,220,255,.92)"); g.addColorStop(.35, "rgba(80,160,225,.82)"); g.addColorStop(1, "rgba(30,95,160,.7)");
      ctx.globalAlpha = 1;
      poly(ctx, [P(w, s + cr, l0, h0), P(w, s + cr, l1, h1), P(w, s + lip, l1, h1 * (.78 - .4 * quebra)), P(w, s, l1, 0), P(w, s, l0, 0), P(w, s + lip, l0, h0 * (.78 - .4 * quebra))], g);
      // 4) água escorrendo pela face (riscos claros descendo)
      ctx.globalAlpha = .45;
      for (let r = 0; r < 3; r++) {
        const ll = l0 + (l1 - l0) * ((r + .5) / 3), hh = e.h * env(w, ll), k = (t * 1.6 + r * .37 + i * .21) % 1;
        line(ctx, [P(w, s + lip * (1 - k), ll, hh * (.75 - .6 * k)), P(w, s + lip * (1 - k - .25), ll, hh * Math.max(0, .75 - .6 * k - .25))], "#e4f6ff", .8);
      }
      // 5) faixa de brilho logo abaixo da crista
      ctx.globalAlpha = .55; line(ctx, [P(w, s + cr + .08, l0, h0 * .86), P(w, s + cr + .08, l1, h1 * .86)], "#e8f8ff", 1.6);
    };
    if (ve) { costas(); face(); } else { face(); costas(); }
    // 6) crista enrolando (o "lábio" que cai para a frente)
    ctx.globalAlpha = .95; line(ctx, [P(w, s + cr, l0, h0), P(w, s + cr, l1, h1)], "#f4fbff", 2.4);
    ctx.globalAlpha = .85; line(ctx, [P(w, s + lip, l0, h0 * (.78 - .4 * quebra)), P(w, s + lip, l1, h1 * (.78 - .4 * quebra))], "#cfeeff", 1.6);
    // 7) espuma da crista: bolinhas brancas que mexem
    ctx.globalAlpha = .9;
    for (let b = 0; b < 3; b++) { const k = (b + .5) / 3, ll = l0 + (l1 - l0) * k, hh = (h0 + (h1 - h0) * k), j = Math.sin(t * 9 + b * 2 + i * 1.7); const [fx, fy] = P(w, s + cr + .04 + .05 * j, ll, hh + 1.5 + j); oval(ctx, fx, fy, 2.2 + j * .6, 1.4, "#ffffff"); }
    // 8) espuma da base (onde a água bate no chão)
    ctx.globalAlpha = .8; line(ctx, [P(w, s + .06, l0, .5), P(w, s + .14 + .05 * Math.sin(t * 8 + i), (l0 + l1) / 2, 1), P(w, s + .06, l1, .5)], "#ffffff", 2.2);
    ctx.restore();
  }
  // rastro molhado atrás da onda e a poça do fim (com ondinhas e espuma se desfazendo)
  function chaoOnda(ctx, w, e) {
    const t = cena.time, W = w.W;
    ctx.save();
    const some = e.fase === "poca" ? 1 - e.k : 1;
    // rastro molhado: faixas sobrepostas (mais larga = mais fraca), some nas bordas e com o tempo
    const fim = Math.max(.2, e.s - .9);
    if (fim > .3) {
      for (const [lw, al] of [[1.1, .07], [.85, .08], [.6, .09], [.35, .08]]) {
        const [ax, ay] = P(w, 0, 0), [bx, by] = P(w, fim, 0), g = ctx.createLinearGradient(ax, ay, bx, by);
        g.addColorStop(0, "rgba(30,60,80,0)"); g.addColorStop(.6, "rgba(30,70,100,1)"); g.addColorStop(1, "rgba(50,100,140,1)");
        ctx.globalAlpha = al * some * 1.6; poly(ctx, [P(w, .2, -W * .6 * lw), P(w, .2, W * .6 * lw), P(w, fim, W * .95 * lw), P(w, fim + .15, 0), P(w, fim, -W * .95 * lw)], g);
      }
      ctx.globalAlpha = .18 * some; for (let r = 0; r < 4; r++) { const ll = -W * .6 + r * W * .4, k = (t * .3 + r * .23) % 1; line(ctx, [P(w, fim * k, ll), P(w, fim * Math.min(1, k + .1), ll + .05)], "#dff2ff", .7); }
      // V160: faixas de espuma no rastro (linhas brancas onduladas que vão ficando para trás e se desfazem)
      for (let r = 0; r < 5; r++) {
        const a = fim - .25 - r * .45; if (a < .3) break;
        const fade = (1 - r / 5) * some, pts = [];
        for (let q = 0; q <= 10; q++) { const ll = -W * .9 + q * W * .18; pts.push(P(w, a + .08 * Math.sin(q * 1.7 + t * 2 + r), ll)); }
        ctx.globalAlpha = .55 * fade; line(ctx, pts, "#ffffff", 2.2 - r * .3);
        ctx.globalAlpha = .25 * fade; line(ctx, pts.map(([x, y]) => [x, y + 2]), "#cfeaff", 3);
      }
    }
    // poça do fim: várias camadas (borda clarinha e larga, miolo mais escuro), encolhe enquanto a terra bebe a água
    if (e.fase === "quebra" || e.fase === "poca") {
      const abre = e.fase === "quebra" ? e.k : 1, seca = e.fase === "poca" ? e.k : 0, ca = w.alcance + .35 + .5 * abre, ra = (.5 + .8 * abre) * (1 - .45 * seca), rl = W * (1.05 - .4 * seca);
      const forma = (esc, sem) => { const pts = []; for (let q = 0; q < 28; q++) { const an = q / 28 * TAU, b = 1 + .1 * Math.sin(an * 3 + w.id + sem) + .06 * Math.sin(an * 7 + w.id * 2); pts.push(P(w, ca + Math.cos(an) * ra * esc * b, Math.sin(an) * rl * esc * b)); } return pts; };
      for (const [esc, al, cor] of [[1.12, .12, "#7fb8e0"], [1, .16, "#4f95cc"], [.82, .2, "#3f86c0"], [.6, .2, "#2f6fa8"], [.38, .14, "#255f96"]]) { ctx.globalAlpha = al * abre * (1 - seca * .6); poly(ctx, forma(esc, esc * 3), cor); }
      // céu refletido
      ctx.globalAlpha = (.22 + .12 * Math.sin(t * 2.5 + w.id)) * abre * (1 - seca); poly(ctx, forma(.3, 9).map(([x, y], q) => [x - 4, y - 2]), "#d8f0ff");
      // ondinhas (anéis que abrem)
      for (let r = 0; r < 6; r++) {
        const k = ((t * .7 + r / 6) % 1), an = r * 2.4 + w.id, rr = ((r * 37) % 10) / 14, [x, y] = P(w, ca + Math.cos(an) * ra * rr, Math.sin(an) * rl * rr);
        ctx.globalAlpha = (1 - k) * .45 * (1 - seca); oval(ctx, x, y, 3 + k * 11, (3 + k * 11) * .45, null, "#e4f6ff", .9);
      }
      // espuma se desfazendo
      ctx.globalAlpha = .65 * (1 - seca);
      for (let f = 0; f < 12; f++) { const an = f * 1.9 + w.id, rr = .55 + ((f * 29) % 10) / 22, [x, y] = P(w, ca + Math.cos(an) * ra * rr, Math.sin(an) * rl * rr), r = 1.8 * (1 - seca * .8); oval(ctx, x, y, r * 1.5, r * .7, "#ffffff"); }
    }
    ctx.restore();
  }
  function poly(ctx, pts, fill) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); }

  // ------------------------------------------------------------- fogo
  let brilhoSprite = null;
  function brilho() {   // textura de luz (pronta uma vez só)
    if (brilhoSprite || typeof document === "undefined") return brilhoSprite;
    const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,210,120,1)"); gr.addColorStop(.35, "rgba(255,140,40,.55)"); gr.addColorStop(1, "rgba(255,80,10,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return (brilhoSprite = c);
  }
  function luz(ctx, x, y, r, a) { const s = brilho(); if (!s) return; ctx.globalAlpha = a; ctx.drawImage(s, x - r, y - r * .55, r * 2, r * 1.1); }
  // uma língua de fogo em 4 camadas (vermelho, laranja, amarelo, núcleo claro)
  function lingua(ctx, x, y, w, h, sway) {
    const camadas = [[1, 1, "#c8310e", .85], [.72, .8, "#ff7a1a", .92], [.48, .58, "#ffc23a", .95], [.22, .32, "#fff4c8", 1]];
    for (const [kw, kh, cor, al] of camadas) {
      const ww = w * kw, hh = h * kh;
      ctx.globalAlpha = al; ctx.beginPath(); ctx.moveTo(x - ww, y);
      ctx.quadraticCurveTo(x - ww * 1.05, y - hh * .55, x + sway * kh, y - hh);
      ctx.quadraticCurveTo(x + ww * 1.05, y - hh * .5, x + ww, y); ctx.closePath(); ctx.fillStyle = cor; ctx.fill();
    }
  }
  function intensidade(f, t) {
    const i = t - f.t0, resta = f.ate - t;
    return Math.max(0, (i < .2 ? 1.35 - .35 * (i / .2) : 1) * Math.min(1, resta / 2.2));
  }
  function manchaFogo(ctx, f) {
    const t = cena.time, I = intensidade(f, t); if (I <= 0) return;
    const [x, y] = project(f.x, f.y), s = f.seed, E = f.esc || 1;
    ctx.save(); ctx.translate(x, y); ctx.scale(E, E); ctx.translate(-x, -y);   // V160: manchas maiores (traço grosso)
    // combustível grudado no chão, em brasa
    ctx.globalAlpha = .75; oval(ctx, x, y, 11, 4.6, "#2a0e06");
    ctx.globalAlpha = .85 * I; oval(ctx, x, y, 8.5, 3.4, "#b8360c");
    ctx.globalAlpha = .9 * I; for (let q = 0; q < 4; q++) { const a = s + q * 1.7, k = .5 + .5 * Math.sin(t * 6 + q * 2 + s); oval(ctx, x + Math.cos(a) * 5, y + Math.sin(a) * 2, 1.6 + k, .9 + k * .4, "#ffb23a"); }
    // línguas de fogo (de trás para a frente)
    const ls = [[-5, .75], [4, .85], [-1.5, 1.1], [2, .65], [-3.5, .55]];
    for (let q = 0; q < ls.length; q++) {
      const [ox, kh] = ls[q], fl = .78 + .22 * Math.sin(t * (11 + q * 2.3) + s + q) + .1 * Math.sin(t * 23 + q * 5 + s);
      lingua(ctx, x + ox + Math.sin(s + q) * 1.5, y + (q % 2 ? 1 : -.5), 3.6 - q * .2, (13 + (s + q * 3) % 5) * kh * fl * I, Math.sin(t * 4 + q + s) * 2.2);
    }
    ctx.restore();
  }
  function chamuscado(ctx, c) {
    const t = cena.time, k = clamp01((t - c.t0) / FOGO.chamuscado), [x, y] = project(c.x, c.y);
    ctx.save(); ctx.globalAlpha = .5 * (1 - k); oval(ctx, x + Math.sin(c.seed) * 1.5, y, 12, 5, "#1a120c"); ctx.globalAlpha = .3 * (1 - k); oval(ctx, x, y, 7, 3, "#0c0806"); ctx.restore();
  }
  // o jato: o combustível que está no ar saiu em momentos diferentes, então o arco "chicoteia" quando ele varre
  function jato(ctx, u, j) {
    const t = cena.time, [bx, by] = AguaFogo.bico(u), [sx, sy] = project(bx, by, 15), N = 26, pts = [];
    const voo = Math.min(FOGO.voo, t - j.t0);
    for (let q = 0; q <= N; q++) {
      const k = q / N, tt = t - k * voo, [mx, my] = AguaFogo.mira(j, tt), dist = Math.hypot(mx - bx, my - by), arco = 8 + dist * 5;
      const wx = bx + (mx - bx) * k, wy = by + (my - by) * k, z = 15 * (1 - k) + arco * 4 * k * (1 - k);
      const [px, py] = project(wx, wy, z); pts.push([px, py, k * voo / FOGO.voo]);
    }
    ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = .16; line(ctx, pts, "#ff6a12", 16);
    ctx.globalAlpha = .3; line(ctx, pts, "#ff9a30", 9);
    ctx.globalCompositeOperation = "source-over";
    // bolhas de fogo correndo pelo jato (crescem e esquentam de cor até o chão)
    for (let q = 0; q < 34; q++) {
      const kk = ((q / 34) + t * 2.6) % 1, idx = Math.min(N, Math.floor(kk * N)), nx = Math.min(N, idx + 1), r = kk * N - idx;
      const x = pts[idx][0] + (pts[nx][0] - pts[idx][0]) * r, y = pts[idx][1] + (pts[nx][1] - pts[idx][1]) * r, ka = pts[idx][2];
      if (ka > .999 && idx === N) continue;
      const rad = 1.6 + kk * 4.2 + Math.sin(q * 7 + t * 20) * .6;
      ctx.globalAlpha = .9; oval(ctx, x, y, rad, rad * .85, kk < .3 ? "#ffe59a" : kk < .65 ? "#ff9a2a" : "#e0491a");
    }
    ctx.globalAlpha = .95; line(ctx, pts.slice(0, Math.ceil(N * .55)), "#fff8dc", 1.8);
    // bico: clarão e chama-piloto
    ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = .7; oval(ctx, sx, sy, 5 + Math.sin(t * 30) * 1.2, 4, "#ffcf6a"); ctx.globalCompositeOperation = "source-over";
    // onde cai: labareda maior
    const [ex, ey] = pts[N]; lingua(ctx, ex, ey + 1, 5, 18 + Math.sin(t * 17) * 4, Math.sin(t * 9) * 3);
    ctx.restore();
  }
  function corpoQueimando(ctx, u) {
    const t = cena.time, resta = u._queima - t; if (resta <= 0) return;
    const [x, y] = project(u.x, u.y), I = Math.min(1, resta / .6);
    ctx.save();
    lingua(ctx, x - 3, y - 6, 2.6, 10 * I * (.8 + .2 * Math.sin(t * 15 + u.id)), Math.sin(t * 6) * 1.5);
    lingua(ctx, x + 3, y - 14, 2.2, 9 * I * (.8 + .2 * Math.sin(t * 13 + u.id * 2)), Math.sin(t * 7 + 1) * 1.5);
    ctx.restore();
  }

  // ------------------------------------------------------------- preparar (simula partículas e monta camadas)
  const decoCache = new Map();
  function deco(chave, draw) {
    let d = decoCache.get(chave);
    if (!d) { d = { x: 0, y: 0, depth: 0, elemental: chave, draw: ctx => { try { draw(ctx); } catch (e) { if (!deco.erro) { deco.erro = true; console.error("agua-fogo", chave, e); } } return null; } }; decoCache.set(chave, d); }
    return d;
  }
  function preparar(view) {
    const v = view.village; if (!v || v.world) return;
    const t = v.time, dt = Math.max(0, Math.min(.1, t - (relogio ?? t))); relogio = t;
    if (cena !== v) { parts.length = 0; chamuscados.length = 0; marcas.length = 0; ultimaMarca.clear(); fogosVistos.clear(); vistos = 0; decoCache.clear(); }
    cena = v;
    const ev = v.eventosElementais || [];
    if (evRef !== ev) { evRef = ev; vistos = 0; } if (vistos > ev.length) vistos = 0;
    for (; vistos < ev.length; vistos++) {
      const e = ev[vistos]; if (t - e.t > 1) continue;
      if (e.tipo === "quebra") { const w = (v.ondas || []).find(q => q.id === e.id); if (w) estouro(w, AguaFogo.ondaEstado(w, t)); }
      else if (e.tipo === "molha") respingo(e.x, e.y, e.dx, e.dy);
      else if (e.tipo === "acende") { const [x, y] = project(e.x, e.y, 15); brasas(x, y, 10, 1.4); }
      else if (e.tipo === "apaga") { const [x, y] = project(e.x, e.y, 15); fumaca(x, y, 4, .3); }
    }
    // ondas: borrifos e névoa na crista
    for (const w of v.ondas || []) { const e = AguaFogo.ondaEstado(w, t); if (e.fase === "ergue" || e.fase === "corre" || e.fase === "quebra") { borrifosCrista(w, e, dt); rastroAgua(w, e, dt); } }
    // V160: quem está sendo arrastado pela onda espirra água e espuma
    for (const u of v.units) if (u._arrastado > t && !u.dead) {
      const [x, y] = project(u.x, u.y);
      if (Math.random() < dt * 40) p({ tipo: "gota", x: x + rnd(-8, 8), y: y - rnd(0, 10), vx: rnd(-40, 40), vy: -rnd(40, 100), g: 320, chao: y + rnd(-2, 3), dur: rnd(.4, .8), tam: rnd(1, 2.2), cor: Math.random() < .5 ? "#ffffff" : "#9fd6ff" });
      if (Math.random() < dt * 14) p({ tipo: "espuma", x: x + rnd(-10, 10), y: y + rnd(-2, 4), vx: rnd(-6, 6), vy: rnd(-2, 2), dur: rnd(1, 1.8), tam: rnd(2, 3.6) });
    }
    for (let i = marcas.length - 1; i >= 0; i--) if (t - marcas[i].t0 > marcas[i].dur) marcas.splice(i, 1);
    for (const id of ultimaMarca.keys()) if (!(v.ondas || []).some(w => w.id === id)) ultimaMarca.delete(id);
    // fogo: brasas e fumaça das manchas; o chão queimado fica um tempo depois
    for (const f of v.fogos || []) {
      if (!fogosVistos.has(f.id)) fogosVistos.set(f.id, f);
      const I = intensidade(f, t), [x, y] = project(f.x, f.y);
      if (Math.random() < dt * 5 * I) brasas(x, y - 4, 1);
      if (Math.random() < dt * (1.2 + 3 * (1 - I))) fumaca(x, y - 8, 1, .7);
    }
    for (const [id, f] of fogosVistos) if (!(v.fogos || []).includes(f)) { fogosVistos.delete(id); chamuscados.push({ x: f.x, y: f.y, t0: t, seed: f.seed }); }
    for (let i = chamuscados.length - 1; i >= 0; i--) if (t - chamuscados[i].t0 > FOGO.chamuscado) chamuscados.splice(i, 1);
    for (const u of v.units) if (u._jorro) {
      const [mx, my] = AguaFogo.mira(u._jorro, t - FOGO.voo), [x, y] = project(mx, my);
      if (Math.random() < dt * 30) brasas(x, y - 3, 2, 1.2);
      if (Math.random() < dt * 10) fumaca(x, y - 14, 1, .8);
    }
    for (const u of [...v.units, ...v.workers]) if (u._queima > t && !u.dead && Math.random() < dt * 6) { const [x, y] = project(u.x, u.y); fumaca(x, y - 18, 1, .6); }
    // move as partículas
    let k = 0;
    for (const q of parts) {
      q.vida += dt; if (q.vida >= q.dur) continue;
      q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt;
      if (q.tipo === "brasa") q.x += Math.sin(q.vida * 6 + q.fase) * 14 * dt;
      if (q.tipo === "fumaca") { q.vx *= 1 - dt * .6; q.vy *= 1 - dt * .4; }
      if (q.tipo === "espuma") { q.vx *= 1 - dt * 2.5; q.vy *= 1 - dt * 2.5; }
      if (q.chao != null && q.y > q.chao && q.vy > 0) { q.y = q.chao; q.vy = 0; q.vx *= .3; q.g = 0; if (q.tipo === "gota") { q.tipo = "pingo"; q.vida = Math.max(q.vida, q.dur - .35); } }
      parts[k++] = q;
    }
    parts.length = k;
    montar(v);
  }
  function montar(v) {
    const lista = v.decos || (v.decos = []), usados = new Set(), t = v.time;
    for (const w of v.ondas || []) {
      const e = AguaFogo.ondaEstado(w, t);
      const c = deco("onda-chao-" + w.id, ctx => chaoOnda(ctx, w, AguaFogo.ondaEstado(w, cena.time)));
      c.x = w.ox; c.y = w.oy; c.depth = Math.min(w.ox + w.oy, w.ox + w.oy + (w.dx + w.dy) * (e.s + 1.5)) - 2.5; usados.add(c);
      if (e.h > .5) for (let i = 0; i < N_FATIAS; i++) {
        const l = -w.W + 2 * w.W * (i + .5) / N_FATIAS, ax = w.ox + w.dx * e.s - w.dy * l, ay = w.oy + w.dy * e.s + w.dx * l;
        const d = deco("onda-" + w.id + "-" + i, ctx => { const ee = AguaFogo.ondaEstado(w, cena.time); if (ee.h > .5) fatia(ctx, w, ee, i); });
        d.x = ax; d.y = ay; d.depth = ax + ay + (w.dx + w.dy > 0 ? .25 : -.25); usados.add(d);
      }
    }
    for (const m of marcas) { const d = deco("agua-chao-" + m.t0 + "-" + m.seed, ctx => marcaChao(ctx, m)); d.x = m.x; d.y = m.y; d.depth = m.x + m.y - 2.6; usados.add(d); }
    for (const c of chamuscados) { const d = deco("chamusca-" + c.t0 + "-" + c.seed, ctx => chamuscado(ctx, c)); d.x = c.x; d.y = c.y; d.depth = c.x + c.y - 2; usados.add(d); }
    for (const f of v.fogos || []) {
      const ch = deco("fogo-chao-" + f.id, ctx => chamuscado(ctx, { x: f.x, y: f.y, t0: cena.time, seed: f.seed })); ch.x = f.x; ch.y = f.y; ch.depth = f.x + f.y - 2; usados.add(ch);
      const d = deco("fogo-" + f.id, ctx => manchaFogo(ctx, f)); d.x = f.x; d.y = f.y; d.depth = f.x + f.y + .1; usados.add(d);
    }
    for (const u of [...v.units, ...v.workers]) if (u._queima > t && !u.dead) { const d = deco("queima-" + (u.id ?? u.x), ctx => corpoQueimando(ctx, u)); d.x = u.x; d.y = u.y; d.depth = u.x + u.y + .006; usados.add(d); }
    for (let i = lista.length - 1; i >= 0; i--) if (lista[i].elemental && !usados.has(lista[i])) lista.splice(i, 1);
    for (const d of usados) if (!lista.includes(d)) lista.push(d);
    for (const [k, d] of decoCache) if (!usados.has(d)) decoCache.delete(k);
  }
  // por cima de tudo: jato, luz do fogo e as partículas
  function topo(ctx, view) {
    if (!cena || view.village !== cena) return;
    const t = cena.time;
    ctx.save();
    // luz do fogo iluminando o chão e quem está perto
    ctx.globalCompositeOperation = "lighter";
    for (const f of cena.fogos || []) { const I = intensidade(f, t), [x, y] = project(f.x, f.y); luz(ctx, x, y - 4, 34, .22 * I * (.85 + .15 * Math.sin(t * 9 + f.seed))); }
    for (const u of cena.units) if (u._jorro) { const [mx, my] = AguaFogo.mira(u._jorro, t - FOGO.voo), [x, y] = project(mx, my); luz(ctx, x, y - 6, 46, .35); const [bx, by] = AguaFogo.bico(u), [sx, sy] = project(bx, by, 15); luz(ctx, sx, sy, 22, .3); }
    ctx.globalCompositeOperation = "source-over";
    for (const u of cena.units) if (u._jorro && !u.dead) jato(ctx, u, u._jorro);
    for (const q of parts) {
      const k = q.vida / q.dur, fade = Math.min(1, (1 - k) * 2.5);
      if (q.tipo === "gota") { ctx.globalAlpha = fade; ctx.fillStyle = q.cor; const s = Math.max(1, Math.round(q.tam)); ctx.fillRect(Math.round(q.x), Math.round(q.y), s, s); }
      else if (q.tipo === "espuma") { const enc = 1 - k * .6; ctx.globalAlpha = .85 * fade; oval(ctx, q.x, q.y, q.tam * 1.4 * enc, q.tam * .65 * enc, "#ffffff"); ctx.globalAlpha = .35 * fade; oval(ctx, q.x + .5, q.y + .8, q.tam * 1.7 * enc, q.tam * .8 * enc, "#cfeaff"); }
      else if (q.tipo === "pingo") { ctx.globalAlpha = .6 * fade; oval(ctx, q.x, q.y, 2.4 * (1 + k), 1 * (1 + k), null, "#dff2ff", .7); }
      else if (q.tipo === "nevoa") { ctx.globalAlpha = .32 * (1 - k) * Math.min(1, k * 6); oval(ctx, q.x, q.y, q.tam * (1 + k), q.tam * (1 + k) * .7, q.cor); }
      else if (q.tipo === "brasa") { const quente = q.vida < q.dur * .5; ctx.globalAlpha = .35 * fade; oval(ctx, q.x, q.y, q.tam * 1.8, q.tam * 1.8, "#ff6a12"); ctx.globalAlpha = fade; ctx.fillStyle = quente ? "#ffe08a" : q.cor === "#ffd24a" ? "#ff9a2a" : "#d8401a"; const s2 = Math.max(1, Math.round(q.tam)); ctx.fillRect(Math.round(q.x), Math.round(q.y), s2, s2); }
      else if (q.tipo === "fumaca") { ctx.globalAlpha = .28 * (1 - k) * Math.min(1, k * 5); oval(ctx, q.x, q.y, q.tam * (1 + k * 1.6), q.tam * (1 + k * 1.6) * .8, q.cor); }
    }
    ctx.restore();
  }
  return { preparar, topo, parts, chamuscados, marcas };
})();

if (typeof VillageMap !== "undefined") Ganchos.camada(VillageMap.prototype, "prepareDrawables", "agua-fogo:camadas", base => function (...a) {
  try { AguaFogoVisual.preparar(this); } catch (e) { if (!this.aguaFogoErro) { this.aguaFogoErro = true; console.error(e); } }
  return base.apply(this, a);
});
Ganchos.camada(globalThis, "drawParticles", "agua-fogo:topo", base => function (ctx, view) {
  base(ctx, view);
  try { AguaFogoVisual.topo(ctx, view); } catch (e) { if (!view.aguaFogoTopoErro) { view.aguaFogoTopoErro = true; console.error(e); } }
});

// ------------------------------------------------------------------ desenho das tropas
// Aguadeiro: uma bola d'água girando entre as mãos; no ataque do grupo ergue os braços e empurra
function drawWaterCaster(ctx, jp, team, time) {
  const mix = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  let a = [8, -16], b = [2, -15], orbe = [7, -19], r = 2.6, show = 1;
  if (jp.phase === "wind") { a = mix(a, [6, -31], jp.k); b = mix(b, [-1, -30], jp.k); orbe = mix(orbe, [3, -36], jp.k); r = 2.6 + 2.4 * jp.k; }
  else if (jp.phase === "throw") { a = mix([6, -31], [13, -14], jp.k); b = mix([-1, -30], [9, -13], jp.k); orbe = mix([3, -36], [15, -10], jp.k); r = 5 * (1 - jp.k); show = 1 - jp.k; }
  else if (jp.phase === "follow") { a = [13, -14]; b = [9, -13]; show = 0; }
  else if (jp.phase === "reload") { a = mix([13, -14], [8, -16], jp.k); b = mix([9, -13], [2, -15], jp.k); r = 2.6 * jp.k; show = jp.k; }
  line(ctx, [[-1, -18], b], "#c79670", 2.2); oval(ctx, b[0], b[1], 1.4, 1.4, "#c79670");
  if (show > .05) {
    ctx.globalAlpha = .3 * show; oval(ctx, orbe[0], orbe[1], r + 2.5, r + 2.5, "#8fd0ff"); ctx.globalAlpha = show;
    oval(ctx, orbe[0], orbe[1], r, r, "#3f8fd0", "#1d4f8a", .7); oval(ctx, orbe[0] - r * .3, orbe[1] - r * .35, r * .45, r * .35, "#cfeeff");
    ctx.beginPath(); ctx.arc(orbe[0], orbe[1], r * .7, time * 4, time * 4 + 2.2); ctx.strokeStyle = "#e4f6ff"; ctx.lineWidth = .7; ctx.stroke();
    ctx.fillStyle = "#cfeeff"; for (let i = 0; i < 3; i++) { const an = time * 3 + i * 2.1; ctx.fillRect(Math.round(orbe[0] + Math.cos(an) * (r + 2)), Math.round(orbe[1] + Math.sin(an) * (r + 1.5)), 1, 1); }
    ctx.globalAlpha = 1;
  }
  line(ctx, [[4, -17.5], a], "#e2b083", 2.4); oval(ctx, a[0], a[1], 1.5, 1.5, "#e2b083");
}
// Lança-chamas: tanque nas costas (desenhado no corpo), mangueira, lança de latão e a chama-piloto na ponta
function drawFlamer(ctx, jp, team, time) {
  const recuo = jp.phase === "throw" ? -1.5 * Math.sin(Math.PI * jp.k) : 0;
  const cabo = [2 + recuo, -13.5], ponta = [17 + recuo, -16.5];
  ctx.beginPath(); ctx.moveTo(-5, -12); ctx.quadraticCurveTo(-4, -4, cabo[0] - 1, cabo[1] + 1.5); ctx.strokeStyle = "#1e1a16"; ctx.lineWidth = 1.6; ctx.stroke();
  line(ctx, [[-1, -18], [cabo[0] + 1, cabo[1]]], "#c79670", 2.2);
  line(ctx, [cabo, ponta], "#2a1d12", 3.4); line(ctx, [cabo, ponta], "#b8893a", 2); line(ctx, [[cabo[0] + 1, cabo[1] - .6], [ponta[0] - 2, ponta[1] - .6]], "#f0cf7a", .6);
  line(ctx, [[cabo[0], cabo[1] + .2], [cabo[0] + 3.5, cabo[1] - .5]], "#5a3a22", 3.2);                       // cabo de madeira
  line(ctx, [[ponta[0] - 1.5, ponta[1] - 1.6], [ponta[0] - 1.5, ponta[1] + 1.6]], "#5a4a2a", 1.2);           // anel do bico
  // chama-piloto
  const f = .8 + .2 * Math.sin(time * 19) + .1 * Math.sin(time * 31);
  for (const [w, h, c] of [[1.6, 4.5, "#ff7a1a"], [1, 3, "#ffc23a"], [.5, 1.6, "#fff4c8"]]) { ctx.beginPath(); ctx.moveTo(ponta[0] + .5, ponta[1] - w); ctx.quadraticCurveTo(ponta[0] + h * f * .6, ponta[1] - w * 1.2, ponta[0] + .5 + h * f, ponta[1] - .3); ctx.quadraticCurveTo(ponta[0] + h * f * .6, ponta[1] + w, ponta[0] + .5, ponta[1] + w); ctx.closePath(); ctx.fillStyle = c; ctx.fill(); }
  line(ctx, [[4, -17.5], [9 + recuo, -15.2]], "#e2b083", 2.4); oval(ctx, 9 + recuo, -15.2, 1.5, 1.5, "#e2b083");
}

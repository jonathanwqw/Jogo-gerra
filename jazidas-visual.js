"use strict";
// =========================================================
// Aldeia CC — V73: JAZIDAS (camada visual leve)
// - V96: lascas por JAZIDA (pedra/ouro, só a sua vila): até 4 vivas, uma a cada 0,8 s.
//   Madeira: sem lascas; a árvore que acaba cai (jzTreeFalls).
//   Teto de lascas na tela; nada se acumula.
// - Jazida selecionada: contorno tracejado e anel sob os aldeões dela.
// Só desenho: não altera regras nem simulação.
// =========================================================
const JZV = {
  max: 70,          // lascas na tela, no máximo
  rest: 2.5,        // segundos no chão
  fade: .5,         // segundos para sumir
  color: { pedra: ["#d8d6cc", "#a9a79f", "#8d8c86"], ouro: ["#a58a55", "#f3cf5a", "#7d6a4a"], madeira: ["#e4c98f", "#c99b5c", "#9c6d3a"] }
};
const jzRand = (() => { let s = 0x6d2b79f5; return () => { s = Math.imul(s ^ (s >>> 15), 1 | s); s ^= s + Math.imul(s ^ (s >>> 7), 61 | s); return ((s ^ (s >>> 14)) >>> 0) / 4294967296; }; })();

function jzChips(view) { return view.jzChips || (view.jzChips = []); }
function jzChip(view, type, x, y, delay) {
  const list = jzChips(view); if (list.length >= JZV.max) return;
  const a = jzRand() * Math.PI * 2, sp = .5 + jzRand() * .9, pal = JZV.color[type] || JZV.color.pedra;
  list.push({ x, y, z: 12, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * .6, vz: 40 + jzRand() * 30, age: -delay, ground: 0, color: pal[Math.floor(jzRand() * 3)], s: 2.4 + jzRand() * 1.6, rot: jzRand() * 6, vr: (jzRand() - .5) * 12 });
}
// V96: a JAZIDA inteira solta as lascas (não cada aldeão). Só pedra e ouro, só a sua vila:
// no máximo 4 lascas vivas por jazida, uma de cada vez, em sequência (a cada 0,8 s),
// saindo do ponto de golpe de um dos aldeões que estão picando ali, em rodízio.
// Madeira não solta lasca: quando a árvore acaba, ela cai (jzTreeFalls).
const JZ_EMIT = { max: 4, every: .8 };
function jzStrikes(view) {
  const root = view.village, t = root.time, groups = new Map();
  for (const w of root.workers) {
    if (w.dead || w.state !== "coletando" || w.route.length) continue;
    const n = w.target, type = n?.type; if ((type !== "pedra" && type !== "ouro") || n.kind === "ovelha") continue;
    const dep = jazidaVisivel(root, n) || n;
    (groups.get(dep) || groups.set(dep, []).get(dep)).push(w);
  }
  if (!groups.size) return;
  const alive = new Map(); for (const p of jzChips(view)) if (p.dep) alive.set(p.dep, (alive.get(p.dep) || 0) + 1);
  const emissores = view.jzEmissores ||= new WeakMap();
  for (const [dep, ws] of groups) {
    const anterior = emissores.get(dep);
    if ((alive.get(dep) || 0) >= JZ_EMIT.max || t < (anterior?.proximo ?? -Infinity)) continue;
    const turno = (anterior?.turno ?? -1) + 1;
    const w = ws[turno % ws.length], n = w.target;
    const ix = (n.x + .5 + w.x) / 2, iy = (n.y + .5 + w.y) / 2, [sx, sy] = project(ix, iy);
    emissores.set(dep, { turno, proximo: t + JZ_EMIT.every });
    if (!view.effectVisible(sx, sy, 40, 40)) continue;
    const list = jzChips(view), before = list.length; jzChip(view, n.type, ix, iy, 0);
    if (list.length > before) list[list.length - 1].dep = dep;
  }
}
// V96: ÁRVORE CAINDO — quando a árvore que um aldeão seu corta acaba, em vez de sumir de
// uma vez ela tomba para o lado oposto ao lenhador (acelerando como na gravidade), quica de
// leve, levanta uma nuvem de poeira desenhada (não é partícula) e some aos poucos.
const JZ_FALL = { drop: 1.0, lie: .9, fade: .6, angle: Math.PI / 2 * .9 };
// Sprite da árvore SEM sombra para a queda (a sombra é a parte semitransparente do sprite;
// o corpo da árvore em pixel art é opaco). Feito uma vez por desenho de árvore e guardado.
const JZ_BARE = new WeakMap();
function jzBareTree(canvas) {
  if (JZ_BARE.has(canvas)) return JZ_BARE.get(canvas);
  let out = canvas;
  try {
    const c = document.createElement("canvas"); c.width = canvas.width; c.height = canvas.height;
    const g = c.getContext("2d"); g.drawImage(canvas, 0, 0);
    const img = g.getImageData(0, 0, c.width, c.height), d = img.data;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 250) d[i] = 0;
    g.putImageData(img, 0, 0); out = c;
  } catch (e) { /* sem leitura de pixels: usa o sprite normal */ }
  JZ_BARE.set(canvas, out); return out;
}
function jzTreeFalls(ctx, view) {
  const root = view.village, t = root.time;
  const watch = view.jzTreeWatch || (view.jzTreeWatch = new Map()), falls = view.jzFalls || (view.jzFalls = []);
  const derrubadas = view.jzArvoresDerrubadas ||= new WeakSet();
  for (const w of root.workers) {
    const n = w.target; if (w.dead || w.task !== "coletar" || n?.type !== "madeira" || derrubadas.has(n)) continue;
    const e = watch.get(n) || {}; e.wx = w.x; e.wy = w.y; e.seen = t;
    if (!e.sprite && n.renderSprite) e.sprite = n.renderSprite;
    watch.set(n, e);
  }
  for (const [n, e] of watch) {
    const gone = n.amount <= 0 || !root.nodes.has(indexOfTile(n.x, n.y));
    if (gone) {
      watch.delete(n); derrubadas.add(n);
      const sprite = e.sprite || n.renderSprite; if (!sprite) continue;
      const [bx, by] = project(n.x + .5, n.y + .5); if (!view.effectVisible(bx, by, 120, 140)) continue;
      const [wx] = project(e.wx, e.wy);
      falls.push({ canvas: jzBareTree(sprite.frames?.[0] || sprite.canvas), ax: sprite.ax, ay: sprite.ay, w: sprite.w, h: sprite.h, bx, by, dir: bx >= wx ? 1 : -1, start: t });
    } else if (t - e.seen > 6) watch.delete(n);
  }
  let k = 0;
  for (const f of falls) {
    const age = t - f.start, total = JZ_FALL.drop + JZ_FALL.lie + JZ_FALL.fade; if (age > total || age < 0) continue; falls[k++] = f;
    const q = Math.min(1, age / JZ_FALL.drop), after = age - JZ_FALL.drop;
    let ang = JZ_FALL.angle * q * q;                                       // acelera ao cair
    if (after > 0) ang = JZ_FALL.angle - .07 * Math.sin(after * 14) * Math.exp(-after * 7); // quique
    const alpha = age > JZ_FALL.drop + JZ_FALL.lie ? 1 - (age - JZ_FALL.drop - JZ_FALL.lie) / JZ_FALL.fade : 1;
    ctx.save(); ctx.globalAlpha = Math.max(0, alpha);
    ctx.translate(f.bx, f.by); ctx.rotate(f.dir * ang); ctx.scale(1, 1 - .25 * q * q);   // achata um pouco: deitada no chão
    ctx.imageSmoothingEnabled = false; ctx.drawImage(f.canvas, -f.ax, -f.ay, f.w, f.h); ctx.restore();
    if (after > 0 && after < .7) {                                         // poeira do impacto, desenhada
      const d = after / .7, tx = f.bx + f.dir * f.ay * .62, ty = f.by + 2;
      ctx.globalAlpha = (1 - d) * .55; oval(ctx, tx, ty, 12 + d * 26, 4 + d * 8, "#b8a27a55", "#d8c8a0", 1.5); oval(ctx, f.bx + f.dir * f.ay * .3, f.by + 1, 8 + d * 14, 3 + d * 4, "#b8a27a44");
      ctx.globalAlpha = 1;
    }
  }
  falls.length = k;
}
function jzStep(view, dt) {
  const list = jzChips(view); let k = 0;
  for (const p of list) {
    p.age += dt;
    if (p.age > 0) {
      if (p.z > 0 || p.vz > 0) { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= 260 * dt; p.rot += p.vr * dt; if (p.z <= 0) { p.z = 0; p.vz = 0; } }
      else p.ground += dt;
    }
    if (p.ground < JZV.rest + JZV.fade) list[k++] = p;
  }
  list.length = k;
}
function jzDraw(ctx, view) {
  for (const p of jzChips(view)) {
    if (p.age <= 0) continue;
    const [sx, sy] = project(p.x, p.y, p.z); if (!view.effectVisible(sx, sy, 8, 8)) continue;
    ctx.globalAlpha = p.ground > JZV.rest ? Math.max(0, 1 - (p.ground - JZV.rest) / JZV.fade) : 1;
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(p.z > 0 ? p.rot : 0);
    ctx.fillStyle = "#2b2a28"; ctx.fillRect(-p.s - .6, -p.s * .55 - .6, p.s * 2 + 1.2, p.s * 1.1 + 1.2);
    ctx.fillStyle = p.color; ctx.fillRect(-p.s, -p.s * .55, p.s * 2, p.s * 1.1);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
// jazida selecionada: contorno tracejado em volta e anel sob os aldeões dela
function jzHighlight(ctx, view) {
  const sel = view.jzSelection; if (!sel || sel.kind !== "node") return;
  const dep = jazidaVisivel(view.village, sel.node); if (!dep || !dep.nodes.length) return;
  let r = 0; for (const n of dep.nodes) r = Math.max(r, Math.hypot(n.x + .5 - dep.cx, n.y + .5 - dep.cy));
  const [x, y] = project(dep.cx, dep.cy), R = (r + 1.1) * 46;
  ctx.save(); ctx.setLineDash([7, 6]); ctx.lineDashOffset = -(view.village.time || 0) * 12;
  oval(ctx, x, y, R, R * .5, null, "rgba(255,228,161,.9)", 2); ctx.restore();
  for (const w of jzMembersVisiveis(dep, view.village)) { const [wx, wy] = project(w.x, w.y); oval(ctx, wx, wy, 13, 6.5, null, "rgba(255,228,161,.85)", 1.6); }
}

(() => {
  Ganchos.camada(VillageMap.prototype, "draw", "jazidas-visual:selecao", baseDraw => function (selection) { this.jzSelection = selection; return baseDraw.call(this, selection); });
  Ganchos.camada(globalThis, "drawParticles", "jazidas-visual:lascas", baseParticles => function (ctx, view) {
    baseParticles(ctx, view);
    try {
      if (!view?.village) return;
      const t = view.village.time, dt = Math.max(0, Math.min(.1, t - (view.jzTime ?? t))); view.jzTime = t;
      jzStrikes(view); jzStep(view, dt); jzDraw(ctx, view); jzTreeFalls(ctx, view); jzHighlight(ctx, view);
    } catch (e) { /* camada visual: nunca interrompe o quadro */ }
  });
})();

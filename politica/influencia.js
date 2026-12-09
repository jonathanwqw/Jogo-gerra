"use strict";
// =========================================================
// V25 — Motor político de Caldrogo · 1/5 · MAPA DE INFLUÊNCIA
// Técnica clássica de RTS (usada no Age of Empires para escolher onde
// construir): o mapa vira uma grade; cada célula guarda valores que se
// espalham para as vizinhas (suavização em várias passadas).
//   poder    — presença de Caldrogo (prédios, tropas, aldeões)
//   inimigo  — presença do jogador QUE VOSS VIU (sem trapaça de visão)
//   recurso  — riqueza restante de madeira, pedra, ouro e comida
// controle = poder − inimigo: > 0 é de Caldrogo, < 0 é do rei, ~0 é disputado.
// =========================================================
const INFLUENCE = { cell: 8, passes: 2, keep: .55, sightRange: 12, memory: 240 };

class InfluenceMap {
  constructor(world, base) {
    this.world = world; this.base = base;
    this.n = Math.ceil(SIZE / INFLUENCE.cell);
    const z = () => new Float32Array(this.n * this.n);
    this.power = z(); this.enemy = z(); this.control = z();
    this.resource = { madeira: z(), pedra: z(), ouro: z(), comida: z() };
    this.seen = new Map(); // o que Caldrogo já viu do jogador: obj → {x, y, w, time}
    this.updatedAt = -999;
  }
  index(x, y) { const c = INFLUENCE.cell; return clamp(Math.floor(y / c), 0, this.n - 1) * this.n + clamp(Math.floor(x / c), 0, this.n - 1); }
  center(i) { const c = INFLUENCE.cell; return [(i % this.n + .5) * c, (Math.floor(i / this.n) + .5) * c]; }
  at(field, x, y) { return field[this.index(x, y)]; }

  // Olhos de Caldrogo: aldeões, tropas e prédios dele.
  eyes() {
    const w = this.world, b = this.base, out = [];
    for (const u of w.units) if (u.team === "rival" && !u.dead) out.push(u);
    for (const a of b.workers) if (!a.dead) out.push(a);
    for (const s of [b.hall, ...b.buildings]) if (!s.dead) out.push({ x: s.x + (s.size || 2) / 2, y: s.y + (s.size || 2) / 2, range: s.kind === "torre" ? 10 : 8 });
    return out;
  }

  // Memória do que Caldrogo avistou (tropas, aldeões e obras do jogador).
  observe() {
    const w = this.world, t = w.time, eyes = this.eyes(), R = INFLUENCE.sightRange;
    const spotted = (x, y) => eyes.some(e => distanceSq(e.x, e.y, x, y) < (e.range || R) ** 2);
    for (const u of w.units) if (u.team === "jogador" && !u.dead && spotted(u.x, u.y)) this.seen.set(u, { x: u.x, y: u.y, w: (UNIT_TYPES[u.type]?.attack || 2) + u.hp / 20, time: t, kind: "tropa", type: u.type });
    const troops = w.units.filter(u => u.team === "jogador" && !u.dead);
    for (const a of w.workers) if (!a.dead && spotted(a.x, a.y)) {
      const escorted = troops.some(u => distanceSq(u.x, u.y, a.x, a.y) < 36);
      this.seen.set(a, { x: a.x, y: a.y, w: 1, time: t, kind: "aldeao", resource: a.cargoType || a.target?.type, escorted });
    }
    for (const s of w.buildings) if (!s.dead && spotted(s.x + (s.kind === "torre" ? s.size / 2 : 1), s.y + (s.kind === "torre" ? s.size / 2 : 1))) this.seen.set(s, { x: s.x + (s.kind === "torre" ? s.size / 2 : 1), y: s.y + (s.kind === "torre" ? s.size / 2 : 1), w: s.kind === "torre" ? 8 : 4, time: t, kind: "obra", building: s.kind, done: s.done });
    if (spotted(w.hall.x + 2, w.hall.y + 2)) this.seen.set(w.hall, { x: w.hall.x + 2, y: w.hall.y + 2, w: 12, time: t, kind: "centro", level: w.hall.level, upgrading: w.hall.upgrading });
    for (const [o, s] of this.seen) if (o.dead || (s.kind !== "obra" && s.kind !== "centro" && t - s.time > INFLUENCE.memory)) this.seen.delete(o);
  }

  update() {
    const w = this.world, b = this.base;
    this.observe();
    this.power.fill(0); this.enemy.fill(0);
    for (const f of Object.values(this.resource)) f.fill(0);
    for (const u of w.units) if (u.team === "rival" && !u.dead) this.power[this.index(u.x, u.y)] += 2;
    for (const a of b.workers) if (!a.dead) this.power[this.index(a.x, a.y)] += .6;
    for (const s of [b.hall, ...b.buildings]) if (!s.dead) this.power[this.index(s.x, s.y)] += s.isHall ? 14 : s.kind === "torre" ? 7 : BUILDINGS[s.kind]?.wall ? .5 : 3;
    // O jogador entra pelo que foi visto; a sede dele é conhecida desde o início (é o mapa).
    this.enemy[this.index(w.hall.x + 2, w.hall.y + 2)] += 12;
    for (const s of this.seen.values()) this.enemy[this.index(s.x, s.y)] += s.w;
    for (const n of w.nodes.values()) if (n.amount > 0 && this.resource[n.type]) this.resource[n.type][this.index(n.x, n.y)] += n.amount / 100;
    for (const f of [this.power, this.enemy]) this.smooth(f, INFLUENCE.passes);
    for (let i = 0; i < this.control.length; i++) this.control[i] = this.power[i] - this.enemy[i];
    this.updatedAt = w.time;
  }

  // Espalha o valor para as 8 vizinhas (várias passadas, como no AoE).
  smooth(field, passes) {
    const n = this.n, tmp = new Float32Array(field.length);
    for (let p = 0; p < passes; p++) {
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        let sum = 0, cnt = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= n || yy >= n || (!dx && !dy)) continue;
          sum += field[yy * n + xx]; cnt++;
        }
        tmp[y * n + x] = field[y * n + x] * INFLUENCE.keep + (sum / cnt) * (1 - INFLUENCE.keep) * 1.6;
      }
      field.set(tmp);
    }
  }

  // Situação de um ponto: "nosso", "disputado" ou "do rei".
  status(x, y) { const c = this.at(this.control, x, y); return c > 3 ? "nosso" : c < -3 ? "do rei" : "disputado"; }
}

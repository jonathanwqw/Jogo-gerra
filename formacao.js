"use strict";
// =========================================================
// Aldeia CC — V78: MOVIMENTO EM GRUPO
// Antes, cada soldado pedia a própria rota a uma fila (saíam um a um) e as rotas
// mais curtas se juntavam no mesmo corredor (fila indiana). Agora, como nos jogos
// de estratégia do gênero:
//  1. um único caminho (A*) para o esquadrão, do centro do grupo ao destino;
//  2. o caminho é alisado (corta cantos quando há linha livre entre os pontos);
//  3. cada soldado segue o caminho deslocado para o lado, na sua faixa da
//     formação (faixas paralelas), e termina no seu lugar da formação;
//  4. todos partem no mesmo quadro, na velocidade do mais lento do grupo.
// Se a faixa de alguém atravessar obstáculo, aquele trecho usa o caminho central;
// se ainda assim não houver linha livre, só ele usa a rota individual de antes.
// =========================================================
(() => {
  const P = Village.prototype, prevMove = P.moveSquad, prevUnit = P.moveUnit;
  const STEP = .8; // pontos da rota a cada 0,8 casa (rota densa, validação por casa)
  function simplify(v, pts) {
    const out = [pts[0]]; let i = 0;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      while (j > i + 1 && !clear(v, pts[i][0], pts[i][1], pts[j][0], pts[j][1])) j--;
      out.push(pts[j]); i = j;
    }
    return out;
  }
  function densify(pts) {
    const out = [];
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / STEP));
      for (let k = 1; k <= n; k++) out.push([ax + (bx - ax) * k / n, ay + (by - ay) * k / n]);
    }
    return out;
  }
  // linha livre com folga para o corpo do soldado (não raspa quina de obstáculo)
  const PAD = .28;
  function clear(v, x0, y0, x1, y1) {
    const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(L / .12)), nx = L ? -(y1 - y0) / L * PAD : 0, ny = L ? (x1 - x0) / L * PAD : 0;
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
      for (const k of [0, 1, -1]) {
        if (i === 0 && k === 0) continue;
        const tx = Math.floor(x + nx * k), ty = Math.floor(y + ny * k);
        if (!inside(tx, ty) || v.blocked(tx, ty)) { if (k && (i === 0 || i === n)) continue; return false; }
      }
    }
    return true;
  }
  const free = (v, p) => inside(Math.floor(p[0]), Math.floor(p[1])) && !v.blocked(Math.floor(p[0]), Math.floor(p[1]));
  P.moveSquad = function (squad, fx, fy) {
    const m = squad.members.filter(u => !u.dead);
    if (m.length < 2 || !Number.isFinite(fx) || !Number.isFinite(fy)) return prevMove.call(this, squad, fx, fy);
    if (!this._patrolIssuing && this.leavePatrol) for (const u of m) if (u.patrol) this.leavePatrol(u);
    const [cx, cy] = this.squadCenter(squad);
    // início: casa livre do centro; se estiver ocupada, a do soldado mais perto do centro
    let lead = [cx, cy];
    if (!free(this, lead)) { const u = m.slice().sort((a, b) => distanceSq(a.x, a.y, cx, cy) - distanceSq(b.x, b.y, cx, cy))[0]; lead = [u.x, u.y]; }
    const tx = Math.floor(fx), ty = Math.floor(fy), targets = this.blocked(tx, ty) ? this.around(tx, ty) : [[tx, ty]];
    // V110: ordens do RIVAL — o caminho da coluna entra na fila fatiada (NavigationQueue, ~2 ms por
    // quadro) e a formação é montada quando ele fica pronto. Antes: o caminho inteiro num quadro só
    // (até 16–21 ms = travadinha). Ordens do jogador continuam imediatas (resposta ao clique).
    const order = squad._navOrder = (squad._navOrder || 0) + 1;
    if (m[0].team !== "jogador" && targets.length && typeof this.navigationQueue === "function") {
      const key = squad._navSpine || (squad._navSpine = { x: 0, y: 0, dead: false });
      key.x = lead[0]; key.y = lead[1];
      // vale só enquanto ninguém deu outra ordem a esses soldados (atacar, parar, mover um a um)
      const snap = new Map(m.map(u => [u, u.order]));
      const ok = this.navigationQueue().request(this, key, targets, { kind: "coluna", domain: "land", priority: 1,
        valid: () => squad._navOrder === order && squad.members.some(u => !u.dead) && m.every(u => u.dead || u.order === snap.get(u)),
        apply: route => { if (squad._navOrder === order) formationMove.call(this, squad, fx, fy, route, lead); } });
      if (ok) return true;
    }
    const raw = targets.length ? this.path(Math.floor(lead[0]), Math.floor(lead[1]), targets) : null;
    return formationMove.call(this, squad, fx, fy, raw, lead);
  };
  // monta a formação ao longo do caminho da coluna (raw), igual a antes
  function formationMove(squad, fx, fy, raw, lead) {
    const m = squad.members.filter(u => !u.dead);
    if (m.length < 2) return prevMove.call(this, squad, fx, fy);
    if (!raw) return prevMove.call(this, squad, fx, fy);
    const end = free(this, [fx, fy]) ? [fx, fy] : raw[raw.length - 1];
    const spine = simplify(this, [lead, ...raw.slice(1, -1), end]);
    if (spine.length < 2) spine.push(end);
    // direção final e formação (mesmas posições da formação de antes)
    const a = spine[spine.length - 2], b = spine[spine.length - 1];
    let ang = Math.atan2(b[1] - a[1], b[0] - a[0]); if (!Number.isFinite(ang) || (a[0] === b[0] && a[1] === b[1])) ang = 0;
    const fwd = [Math.cos(ang), Math.sin(ang)], right = [-fwd[1], fwd[0]];
    const slots = FORMATIONS[m.length] || m.map((_, i) => [-Math.floor(i / 3) * .9, (i % 3 - 1) * .9]);
    const speed = Math.min(...m.map(u => militarySpec(this, u).speed));
    const rev = typeof navigationRevisionOf === "function" ? navigationRevisionOf(this) : null;
    let moved = false;
    m.forEach((u, i) => {
      const [f, r] = slots[i] || [0, 0];
      let gx = fx + fwd[0] * f + right[0] * r, gy = fy + fwd[1] * f + right[1] * r;
      if (!free(this, [gx, gy])) { gx = end[0]; gy = end[1]; }
      // faixa paralela: cada ponto do caminho deslocado pela normal local
      const lane = [[u.x, u.y]];
      for (let k = 1; k < spine.length - 1; k++) {
        const p = spine[k], d1 = [p[0] - spine[k - 1][0], p[1] - spine[k - 1][1]], d2 = [spine[k + 1][0] - p[0], spine[k + 1][1] - p[1]];
        const l1 = Math.hypot(...d1) || 1, l2 = Math.hypot(...d2) || 1, dx = d1[0] / l1 + d2[0] / l2, dy = d1[1] / l1 + d2[1] / l2, l = Math.hypot(dx, dy) || 1;
        const q = [p[0] - dy / l * r, p[1] + dx / l * r];
        lane.push(free(this, q) && clear(this, lane[lane.length - 1][0], lane[lane.length - 1][1], q[0], q[1]) ? q : p);
      }
      lane.push([gx, gy]);
      let ok = true;
      for (let k = 1; k < lane.length && ok; k++) if (!clear(this, lane[k - 1][0], lane[k - 1][1], lane[k][0], lane[k][1])) ok = false;
      if (!ok) { if (this.orderMove(u, gx, gy)) moved = true; u.formation = null; return; }
      this.cancelNavigation?.(u);
      u.target = null; u.pending = false; u.returning = false; u.waterBlocked = false;
      u.guardReturning = false; u.guardEngaged = false; u.guardPoint = [u.x, u.y];
      u._navigationFailed = false; u._navFailure = null; u.motionChaseBlocked = null;
      u.route = densify(lane); u.goal = null;
      u.order = { kind: "move" }; u._navMove = [gx, gy];
      if (rev !== null) u._navChecked = rev;
      u.moveIntent = { requested: [gx, gy], destination: [gx, gy], tries: 0, status: "andando" }; u.motionStatus = "andando"; u.motionWatch = null;
      u.formation = { speed, squad };
      moved = true;
    });
    return moved;
  }
  // em formação, todos andam no ritmo do mais lento (o grupo não se desfaz)
  P.moveUnit = function (unit, dt, speed, stopAt) {
    if (unit.formation) {
      if (unit.order?.kind === "move" && !unit.target && unit.route.length) speed = Math.min(speed, unit.formation.speed);
      else if (!unit.route.length || unit.target || unit.order?.kind !== "move") unit.formation = null;
    }
    const out = prevUnit.call(this, unit, dt, speed, stopAt);
    if (unit.formation && !unit.route.length) unit.formation = null;
    return out;
  };
})();

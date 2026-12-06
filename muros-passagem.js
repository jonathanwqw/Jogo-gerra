"use strict";
// =========================================================
// Aldeia CC — V79: TROPAS E MUROS INIMIGOS
// Ao receber uma ordem (andar ou atacar), a tropa olha o caminho em linha mais direta
// até o destino, como se os muros inimigos não existissem, e acha o PRIMEIRO trecho de
// muro inimigo que atrapalha a passagem.
// - Se esse muro tem até MURO_PASSAGEM.detour trechos ligados (10), a tropa contorna.
// - Se tem mais de 10, ou se não há volta possível (base cercada), a tropa ataca só
//   aquele trecho. Muro ainda em construção também é atacado e cai com um golpe.
// - Quando o trecho cai, a tropa retoma a ordem original e passa pela abertura.
//   Para o mesmo destino ela não abre um segundo buraco se já existe caminho.
// Muros do próprio time sempre são contornados.
// =========================================================
const MURO_PASSAGEM = { detour: 10, wallCost: 1.5 };
(() => {
  const P = Village.prototype, prevUpdate = P.updateUnit;
  const soldier = u => (u.team === "jogador" || u.team === "rival") && !u.dead && !u.boat;
  function enemyWall(v, team, x, y) {
    const b = inside(x, y) && v.occ.get(indexOfTile(x, y));
    return b && BUILDINGS[b.kind]?.wall && !b.dead && (b.team || "jogador") !== team ? b : null;
  }
  // trechos de muro do mesmo dono ligados ao primeiro (8 direções); conta até limit+1
  function wallRun(v, wall, limit) {
    const team = wall.team || "jogador", seen = new Set([indexOfTile(wall.x, wall.y)]), queue = [[wall.x, wall.y]];
    while (queue.length && seen.size <= limit) {
      const [x, y] = queue.shift();
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy, k = indexOfTile(nx, ny);
        if (!inside(nx, ny) || seen.has(k)) continue;
        const b = v.occ.get(k);
        if (b && BUILDINGS[b.kind]?.wall && !b.dead && (b.team || "jogador") === team) { seen.add(k); queue.push([nx, ny]); }
      }
    }
    return seen.size;
  }
  // A* em que muro inimigo é atravessável (com custo): devolve o primeiro muro do caminho
  function firstWall(v, team, sx, sy, targets) {
    const N = SIZE * SIZE, goals = new Set(targets.map(([x, y]) => indexOfTile(x, y)));
    const pass = (x, y) => inside(x, y) && (!v.blocked(x, y) || Boolean(enemyWall(v, team, x, y)));
    const cost = new Float32Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const h = (x, y) => targets.reduce((m, [tx, ty]) => Math.min(m, Math.max(Math.abs(tx - x), Math.abs(ty - y))), Infinity);
    const heap = [], push = (f, i) => { heap.push([f, i]); for (let c = heap.length - 1; c > 0;) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; for (let i = 0; ;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const start = indexOfTile(sx, sy); cost[start] = 0; push(h(sx, sy), start);
    let found = -1;
    while (heap.length) {
      const [, cur] = pop(); if (closed[cur]) continue; closed[cur] = 1;
      if (goals.has(cur)) { found = cur; break; }
      const x = cur % SIZE, y = Math.floor(cur / SIZE);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (!pass(nx, ny) || (dx && dy && (!pass(nx, y) || !pass(x, ny)))) continue;
        const k = indexOfTile(nx, ny), d = cost[cur] + (dx && dy ? Math.SQRT2 : 1) + (enemyWall(v, team, nx, ny) ? MURO_PASSAGEM.wallCost : 0);
        if (d >= cost[k]) continue;
        cost[k] = d; prev[k] = cur; push(d + h(nx, ny), k);
      }
    }
    if (found < 0) return null;
    const tiles = []; for (let t = found; t !== -1; t = prev[t]) tiles.push(t);
    for (let i = tiles.length - 1; i >= 0; i--) { const t = tiles[i], b = enemyWall(v, team, t % SIZE, Math.floor(t / SIZE)); if (b) return b; }
    return null;
  }
  function intentOf(v, u) {
    if (u.order?.kind === "move" && !u.order.patrol && u._navMove && !u.target) {
      const [gx, gy] = u._navMove, tx = Math.floor(gx), ty = Math.floor(gy);
      return { kind: "move", gx, gy, key: "m" + tx + "," + ty, targets: v.blocked(tx, ty) ? v.around(tx, ty) : [[tx, ty]] };
    }
    const t = u.target;
    if (u.order?.kind === "attack" && u.order.explicit && !u.order.breach && v.isAlive(t) && !BUILDINGS[t.kind]?.wall) {
      const targets = t.isBuilding ? v.around(t.x, t.y, t.size || 1) : [[Math.floor(t.x), Math.floor(t.y)]];
      return { kind: "attack", target: t, key: "a" + (t.id ?? (t.x + "," + t.y)), targets };
    }
    return null;
  }
  // decisão compartilhada pelo esquadrão (mesmo ponto de partida: o centro do grupo)
  function decide(v, u, intent) {
    const world = v.world || v, rev = navigationRevisionOf(v);
    let [sx, sy] = u.squad && v.squadCenter ? v.squadCenter(u.squad) : [u.x, u.y];
    sx = Math.floor(sx); sy = Math.floor(sy);
    if (!inside(sx, sy) || (v.blocked(sx, sy) && !enemyWall(v, u.team, sx, sy))) { sx = Math.floor(u.x); sy = Math.floor(u.y); }
    const key = u.team + "|" + sx + "," + sy + "|" + intent.key + "|" + rev + "|" + (u.breachDone === intent.key);
    const cache = world._wallDecisions || (world._wallDecisions = new Map());
    if (cache.has(key)) return cache.get(key);
    if (cache.size > 400) cache.clear();
    let wall = null;
    const route = intent.targets.length ? v.path(sx, sy, intent.targets) : null;
    if (!(route && u.breachDone === intent.key)) {
      const first = intent.targets.length ? firstWall(v, u.team, sx, sy, intent.targets) : null;
      if (first && (!route || wallRun(v, first, MURO_PASSAGEM.detour) > MURO_PASSAGEM.detour)) wall = first;
    }
    cache.set(key, wall);
    return wall;
  }
  function startBreach(v, u, wall, intent) {
    v.cancelNavigation?.(u);
    u.breach = { wall, intent };
    u.target = wall; u.order = { kind: "attack", explicit: true, breach: true };
    u.route = []; u.goal = null; u.repath = 0; u.pending = false; u.returning = false; u.formation = null;
    u.guardReturning = false; u.guardEngaged = false; u.guardPoint = [u.x, u.y];
    u._navMove = null; u._navFailure = null; u._navigationFailed = false;
    u.moveIntent = null; u.motionStatus = "andando"; u.motionWatch = null;
  }
  function resume(v, u) {
    const { intent } = u.breach; u.breach = null; u.breachDone = intent.key;
    u.target = null; u.order = null; u.pending = false;
    if (intent.kind === "move") v.orderMove(u, intent.gx, intent.gy);
    else if (v.isAlive(intent.target)) {
      u.target = intent.target; u.order = { kind: "attack", explicit: true };
      u.route = []; u.goal = null; u.repath = 0; u.guardPoint = [u.x, u.y];
    }
  }
  // atalho: sem muro inimigo no mapa não há nada a decidir (o caso comum)
  function enemyWallsExist(v, team) {
    const world = v.world || v, memo = world._wallsMemo || (world._wallsMemo = { t: -1, teams: new Set() });
    if (memo.t !== world.time) {
      memo.t = world.time; memo.teams.clear();
      for (const base of [world, world.rival]) if (base) for (const b of base.buildings) if (!b.dead && BUILDINGS[b.kind]?.wall) memo.teams.add(b.team || "jogador");
    }
    for (const t of memo.teams) if (t !== team) return true;
    return false;
  }
  P.updateUnit = function (unit, dt) {
    if (soldier(unit)) {
      if (unit.breach) {
        if (!this.isAlive(unit.breach.wall)) resume(this, unit);
        else if (unit.target !== unit.breach.wall || !unit.order?.breach) unit.breach = null; // nova ordem do jogador
      }
      if (!unit.breach) {
        const intent = intentOf(this, unit);
        if (!intent) unit._wallKey = null;
        else {
          if (unit.breachDone && unit.breachDone !== intent.key) unit.breachDone = null;
          const key = intent.key + "|" + navigationRevisionOf(this), fresh = !unit._wallKey || !unit._wallKey.startsWith(intent.key + "|");
          // ordem nova: decide na hora; mapa mudou (árvore cortada, prédio novo): revê no máximo a cada 1,5 s
          if (unit._wallKey !== key && (fresh || this.time >= (unit._wallAt || 0)) && enemyWallsExist(this, unit.team)) {
            unit._wallKey = key; unit._wallAt = this.time + 1.5;
            const wall = decide(this, unit, intent);
            if (wall) startBreach(this, unit, wall, intent);
          }
        }
      }
    }
    return prevUpdate.call(this, unit, dt);
  };
  // ordens novas do jogador apagam a lembrança de "já abriu passagem"
  // (a IA repete a mesma ordem de ataque: quem já está abrindo passagem para esse alvo continua)
  for (const name of ["moveSquad", "attackWith", "stopSquad"]) {
    const prev = P[name];
    P[name] = function (squad, ...args) {
      const keep = name === "attackWith" ? (squad.members || []).filter(u => u.breach && u.breach.intent.target === args[0] && this.isAlive(u.breach.wall)).map(u => [u, u.breach]) : [];
      for (const u of squad.members || []) { u.breach = null; u.breachDone = null; u._wallKey = null; }
      const out = prev.call(this, squad, ...args);
      for (const [u, b] of keep) startBreach(this, u, b.wall, b.intent);
      return out;
    };
  }
})();

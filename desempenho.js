"use strict";

// Índices e memória de trabalho: não alteram custos, alcance, velocidade ou dano.
class TerrainNodes extends Map {
  constructor() { super(); this.revision = 0; this.sectors = new Map(); this.serial = 0; }
  sectorKey(x, y) { return Math.floor(x / 16) + "," + Math.floor(y / 16); }
  set(key, node) {
    if (typeof configureResourceNode === "function") configureResourceNode(node);
    const previous = this.get(key);
    if (previous === node) return this;
    if (previous) this.sectors.get(this.sectorKey(previous.x, previous.y))?.delete(previous);
    const sector = this.sectorKey(node.x, node.y);
    if (!this.sectors.has(sector)) this.sectors.set(sector, new Set());
    this.sectors.get(sector).add(node);
    node.renderSerial = previous?.renderSerial ?? this.serial++;
    super.set(key, node); this.revision++;
    return this;
  }
  delete(key) {
    const node = this.get(key);
    if (!node) return false;
    this.sectors.get(this.sectorKey(node.x, node.y))?.delete(node);
    this.revision++; return super.delete(key);
  }
  clear() { super.clear(); this.sectors.clear(); this.revision++; }
  // V101 (item 5): devolve uma lista (antes era gerador: um objeto por item percorrido)
  inTiles(left, top, right, bottom) {
    const out = [];
    for (let y = Math.max(0, Math.floor(top / 16)); y <= Math.min(9, Math.floor(bottom / 16)); y++) {
      for (let x = Math.max(0, Math.floor(left / 16)); x <= Math.min(9, Math.floor(right / 16)); x++) {
        const sector = this.sectors.get(x + "," + y);
        if (sector) for (const n of sector) out.push(n);
      }
    }
    return out;
  }
}

class CombatSectors {
  constructor() { this.cells = new Map(); this.membership = new Map(); this.order = new Map(); }
  key(x, y) { return Math.floor(x / 8) + Math.floor(y / 8) * 1024; }
  rebuild(world) {
    for (const cell of this.cells.values()) cell.clear();
    this.membership.clear(); this.order.clear();
    let order = 0;
    const add = list => { for (const e of list) { this.order.set(e, order++); this.move(e); } };
    add(world.units); add(world.workers); if (world.rival) add(world.rival.workers); if(world.gnomes)add(world.gnomes.workers);if(world.gnomes2)add(world.gnomes2.workers);
    add(world.combatBuildings());
  }
  move(e) {
    if(e.dead || (typeof architectureOf === "function" && e.isBuilding && e.owner?.architectureV49?.lifecycle.closed.has(e))) return;
    const key = this.key(e.x, e.y), old = this.membership.get(e);
    if (old === key) return;
    if (old !== undefined) this.cells.get(old)?.delete(e);
    let cell = this.cells.get(key);
    if (!cell) { cell = new Set(); this.cells.set(key, cell); }
    cell.add(e); this.membership.set(e, key);
  }
  near(x, y, radius) { // V101: lista em vez de gerador
    const out = [];
    for (let cy = Math.floor((y - radius) / 8); cy <= Math.floor((y + radius) / 8); cy++) {
      for (let cx = Math.floor((x - radius) / 8); cx <= Math.floor((x + radius) / 8); cx++) {
        const cell = this.cells.get(cx + cy * 1024);
        if (cell) for (const e of cell) out.push(e);
      }
    }
    return out;
  }
}

// Grade exclusiva para colisões: não carrega aldeões nem construções.
// Índices numéricos mantêm exatamente a ordem dos pares da simulação original.
class SeparationGrid {
  constructor(){this.cells=new Map();this.pool=[];this.membership=new Int32Array(0);this.candidates=[];this.boundsBuffer=[0,0,0,0];this.compare=(a,b)=>a-b;}
  key(x,y){return (Math.floor(x*2)+512)+(Math.floor(y*2)+512)*2048;}
  rebuild(units){
    for(const cell of this.cells.values()){cell.clear();this.pool.push(cell);}this.cells.clear();
    if(this.membership.length<units.length)this.membership=new Int32Array(Math.max(64,units.length*2));
    this.membership.fill(-1,0,units.length);this.units=units;
    for(let i=0;i<units.length;i++)this.move(i);
  }
  move(i){
    const u=this.units[i],key=this.key(u.x,u.y),old=this.membership[i];if(old===key)return;
    if(old!==-1){const cell=this.cells.get(old);cell.delete(i);if(!cell.size){this.cells.delete(old);this.pool.push(cell);}}
    let cell=this.cells.get(key);if(!cell){cell=this.pool.pop()||new Set();this.cells.set(key,cell);}
    cell.add(i);this.membership[i]=key;
  }
  bounds(u){const b=this.boundsBuffer;b[0]=Math.floor((u.x-.45)*2);b[1]=Math.floor((u.x+.45)*2);b[2]=Math.floor((u.y-.45)*2);b[3]=Math.floor((u.y+.45)*2);return b;}
  collect(bounds,after){
    const list=this.candidates;list.length=0;
    for(let y=bounds[2];y<=bounds[3];y++)for(let x=bounds[0];x<=bounds[1];x++){
      const cell=this.cells.get((x+512)+(y+512)*2048);if(cell)for(const i of cell)if(i>after)list.push(i);
    }
    list.sort(this.compare);return list;
  }
}

class RouteWorkspace {
  constructor() {
    const length = SIZE * SIZE;
    this.cost = new Float64Array(length);
    this.previous = new Int32Array(length);
    this.seen = new Uint32Array(length);
    this.closed = new Uint32Array(length);
    this.goals = new Uint32Array(length);
    this.heuristicStamp = new Uint32Array(length);
    this.heuristicValue = new Float64Array(length);
    this.blocked = new Uint8Array(length);
    this.stamp = 0; this.cache = new Map(); this.heuristicMaps = new Map(); this.revision = "";
    this.heapTiles = []; this.heapCosts = [];
    this.stats = { searches: 0, hits: 0, expanded: 0 };
  }
  search(v, sx, sy, targets) {
    const task = this.searchSteps(v, sx, sy, targets);
    let step; do { step = task.next(); } while (!step.done);
    return step.value;
  }
  *searchSteps(v, sx, sy, targets) {
    if (!targets.length || !inside(sx, sy)) return null;
    const world = v.world || v;
    const halls = [world.hall, world.rival?.hall].filter(Boolean);
    const revision = typeof navigationRevisionOf === "function" ? navigationRevisionOf(v) : [v.nodes.revision, world.navigationRevision || 0, ...halls.flatMap(h => [h.x, h.y, h.dead || false])].join(":");
    const tracked = v.nodes instanceof TerrainNodes;
    if (!tracked || revision !== this.revision) {
      this.revision = revision; this.cache.clear(); this.blocked.fill(0);
    }
    const start = indexOfTile(sx, sy);
    const goalTiles = targets.map(([x, y]) => indexOfTile(x, y));
    const targetKey = [...goalTiles].sort((a, b) => a - b).join(",");
    const key = start + ":" + targetKey;
    if (tracked && this.cache.has(key)) {
      const cached = this.cache.get(key);
      this.cache.delete(key); this.cache.set(key, cached);
      this.stats.hits++;
      return cached && cached.map(p => p.slice());
    }
    this.stats.searches++;
    const stamp = ++this.stamp;
    if (stamp >= 0xffffffff) { this.seen.fill(0); this.closed.fill(0); this.goals.fill(0); this.heuristicStamp.fill(0); this.stamp = 1; return this.search(v, sx, sy, targets); }
    for (const goal of goalTiles) if (goal >= 0 && goal < SIZE * SIZE) this.goals[goal] = stamp;
    // Transformada de distância de Chebyshev: a MESMA heurística original,
    // calculada em duas passagens para destinos longos e reutilizada entre partidas de rota.
    let distanceMap = this.heuristicMaps.get(targetKey);
    if (!distanceMap && targets.length > 3 && Math.max(Math.abs(targets[0][0] - sx), Math.abs(targets[0][1] - sy)) > 32 && targets.every(([x, y]) => inside(x, y) && Number.isInteger(x) && Number.isInteger(y))) {
      distanceMap = new Uint16Array(SIZE * SIZE).fill(65535);
      for (const tile of goalTiles) distanceMap[tile] = 0;
      for (let y = 0; y < SIZE; y++) {
       if (y % 4 === 0) yield;
       for (let x = 0; x < SIZE; x++) {
        const t = indexOfTile(x, y); let d = distanceMap[t];
        if (x) d = Math.min(d, distanceMap[t - 1] + 1);
        if (y) {
          d = Math.min(d, distanceMap[t - SIZE] + 1);
          if (x) d = Math.min(d, distanceMap[t - SIZE - 1] + 1);
          if (x < SIZE - 1) d = Math.min(d, distanceMap[t - SIZE + 1] + 1);
        }
        distanceMap[t] = d;
      }
      }
      for (let y = SIZE - 1; y >= 0; y--) {
       if (y % 4 === 0) yield;
       for (let x = SIZE - 1; x >= 0; x--) {
        const t = indexOfTile(x, y); let d = distanceMap[t];
        if (x < SIZE - 1) d = Math.min(d, distanceMap[t + 1] + 1);
        if (y < SIZE - 1) {
          d = Math.min(d, distanceMap[t + SIZE] + 1);
          if (x) d = Math.min(d, distanceMap[t + SIZE - 1] + 1);
          if (x < SIZE - 1) d = Math.min(d, distanceMap[t + SIZE + 1] + 1);
        }
        distanceMap[t] = d;
      }
      }
      this.heuristicMaps.set(targetKey, distanceMap);
      if (this.heuristicMaps.size > 8) this.heuristicMaps.delete(this.heuristicMaps.keys().next().value);
    }
    const heuristic = (x, y, tile) => {
      if (distanceMap) return distanceMap[tile];
      if (this.heuristicStamp[tile] === stamp) return this.heuristicValue[tile];
      let best = Infinity;
      for (let i = 0; i < targets.length; i++) {
        const dx = Math.abs(targets[i][0] - x), dy = Math.abs(targets[i][1] - y);
        const d = dx > dy ? dx : dy;
        if (d < best) best = d;
      }
      this.heuristicStamp[tile] = stamp; this.heuristicValue[tile] = best;
      return best;
    };
    const isBlocked = (x, y) => {
      if (!inside(x, y)) return true;
      const tile = indexOfTile(x, y);
      if (!this.blocked[tile]) this.blocked[tile] = v.blocked(x, y) ? 2 : 1;
      return this.blocked[tile] === 2;
    };
    const tiles = this.heapTiles, priorities = this.heapCosts;
    tiles.length = 0; priorities.length = 0;
    const push = (tile, priority) => {
      let i = tiles.length;
      tiles.push(tile); priorities.push(priority);
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (priorities[parent] <= priority) break;
        tiles[i] = tiles[parent]; priorities[i] = priorities[parent]; i = parent;
      }
      tiles[i] = tile; priorities[i] = priority;
    };
    const pop = () => {
      const top = tiles[0], lastTile = tiles.pop(), lastCost = priorities.pop();
      if (tiles.length) {
        tiles[0] = lastTile; priorities[0] = lastCost;
        for (let i = 0; ;) {
          const left = i * 2 + 1, right = left + 1;
          let min = i;
          if (left < tiles.length && priorities[left] < priorities[min]) min = left;
          if (right < tiles.length && priorities[right] < priorities[min]) min = right;
          if (min === i) break;
          [tiles[i], tiles[min]] = [tiles[min], tiles[i]];
          [priorities[i], priorities[min]] = [priorities[min], priorities[i]];
          i = min;
        }
      }
      return top;
    };
    const remember = route => {
      if (tracked) {
        this.cache.set(key, route);
        if (this.cache.size > 128) this.cache.delete(this.cache.keys().next().value);
      }
      return route && route.map(p => p.slice());
    };
    this.seen[start] = stamp; this.cost[start] = 0; this.previous[start] = -1;
    push(start, heuristic(sx, sy, start));
    let quantum = 0;
    while (tiles.length) {
      if (++quantum > 64) { quantum = 1; yield; }
      const current = pop();
      if (this.closed[current] === stamp) continue;
      this.closed[current] = stamp; this.stats.expanded++;
      if (this.goals[current] === stamp) {
        const route = [];
        for (let tile = current; tile !== -1; tile = this.previous[tile]) route.push([tile % SIZE + .5, Math.floor(tile / SIZE) + .5]);
        return remember(route.reverse());
      }
      const x = current % SIZE, y = Math.floor(current / SIZE);
      for (let n = 0; n < STEPS.length; n++) {
        const dx = STEPS[n][0], dy = STEPS[n][1], nx = x + dx, ny = y + dy;
        if (isBlocked(nx, ny) || (dx && dy && (isBlocked(nx, y) || isBlocked(x, ny)))) continue;
        const next = indexOfTile(nx, ny), distance = this.cost[current] + (dx && dy ? Math.SQRT2 : 1);
        if (this.seen[next] === stamp && distance >= this.cost[next]) continue;
        this.seen[next] = stamp; this.cost[next] = distance; this.previous[next] = current;
        push(next, distance + heuristic(nx, ny, next));
      }
    }
    return remember(null);
  }
}

(() => {
  const occupy = Village.prototype.occupy;
  Village.prototype.occupy = function (...args) {
    (this.world || this).navigationRevision = ((this.world || this).navigationRevision || 0) + 1;
    return occupy.apply(this, args);
  };
  Village.prototype.path = function (sx, sy, targets) {
    const world = this.world || this;
    if (!world.routes) world.routes = new RouteWorkspace();
    return world.routes.search(this, sx, sy, targets);
  };
  // Só vigílias sem alvo são espaçadas. Ordens de ataque e revide mantêm
  // seus caminhos imediatos; consultas nearestHostile continuam sempre exatas.
  const watchPeriod = .12, watchSlots = 8;
  Village.prototype.rebuildCombatIndex = function () {
    if (!this.combatSectors) this.combatSectors = new CombatSectors();
    this.combatSectors.rebuild(this);
    this.hostileSearchStats().rebuilds++;
  };
  Village.prototype.hostileSearchStats = function () {
    const world = this.world || this;
    return world._hostileSearchStats || (world._hostileSearchStats = {
      steps: 0, rebuilds: 0, searches: 0, candidates: 0, distanceChecks: 0,
      deferred: 0, urgent: 0, stepSearches: 0, peakStepSearches: 0
    });
  };
  Village.prototype.nearestHostile = function (unit, range) {
    const world = this.world || this;
    // Fora do passo de combate (diagnóstico/consulta pontual), usa posições atuais.
    if (!world._combatIndexActive) world.rebuildCombatIndex();
    const index = world.combatSectors, stats = world.hostileSearchStats();
    stats.searches++;
    if (world._combatIndexActive) {
      stats.stepSearches++;
      stats.peakStepSearches = Math.max(stats.peakStepSearches, stats.stepSearches);
    }
    let best = null, bestD = range * range, bestOrder = Infinity;
    for (const other of index.near(unit.x, unit.y, range)) {
      stats.candidates++;
      if (!world.isAlive(other) || !world.hostileTo(unit, other)) continue;
      stats.distanceChecks++;
      const d = distanceSq(unit.x, unit.y, other.x, other.y), order = index.order.get(other);
      if (d < bestD || (best && d === bestD && order < bestOrder)) { best = other; bestD = d; bestOrder = order; }
    }
    return best;
  };
  Village.prototype.acquireHostile = function (unit, range, observer = unit, urgent = false) {
    const world = this.world || this;
    if (!world._combatIndexActive) return world.nearestHostile(unit, range);
    const now = world._hostileSearchClock, stats = world.hostileSearchStats();
    if (!world._hostileWatches) { world._hostileWatches = new WeakMap(); world._hostileWake = new WeakSet(); }
    let watch = world._hostileWatches.get(observer);
    if (!watch) {
      const serial = observer.id ?? (Math.floor(observer.x) * 31 + Math.floor(observer.y) * 17 + (observer.team === "rival" ? 3 : 0));
      const phase = ((serial % watchSlots) + watchSlots) % watchSlots * watchPeriod / watchSlots;
      watch = { next: Math.floor(now / watchPeriod) * watchPeriod + phase };
      world._hostileWatches.set(observer, watch);
    }
    urgent = urgent || world._hostileWake.has(observer);
    if (!urgent && now + 1e-9 < watch.next) { stats.deferred++; return null; }
    if (urgent) { stats.urgent++; world._hostileWake.delete(observer); }
    // Avança para a próxima janela; não executa buscas acumuladas após quadros longos.
    if (watch.next <= now + 1e-9) watch.next += (Math.floor((now + 1e-9 - watch.next) / watchPeriod) + 1) * watchPeriod;
    return world.nearestHostile(unit, range);
  };
  const damage = Village.prototype.damage;
  Village.prototype.damage = function (target, amount, from, angle) {
    const world = this.world || this;
    if (world._hostileWake && world.isAlive(target)) world._hostileWake.add(target);
    return damage.call(this, target, amount, from, angle);
  };
  const combat = Village.prototype.updateCombat, updateUnit = Village.prototype.updateUnit;
  Village.prototype.updateCombat = function (dt) {
    this._hostileSearchClock = (this._hostileSearchClock || 0) + Math.max(0, dt);
    const stats = this.hostileSearchStats(); stats.steps++; stats.stepSearches = 0;
    this.rebuildCombatIndex(); this._combatIndexActive = true;
    try { return combat.call(this, dt); } finally { this._combatIndexActive = false; }
  };
  Village.prototype.updateUnit = function (unit, dt) {
    const result = updateUnit.call(this, unit, dt);
    if (this._combatIndexActive) this.combatSectors.move(unit);
    return result;
  };
  Village.prototype.separateUnits = function (dt) {
    const list=this.units,grid=this.separationGrid||(this.separationGrid=new SeparationGrid());grid.rebuild(list);
    const stats=this.separationStats||(this.separationStats={steps:0,pairs:0,pushes:0,queries:0,stepPairs:0,peakStepPairs:0});
    stats.steps++;stats.stepPairs=0;
    for(let i=0;i<list.length;i++){
      const a=list[i];let after=i,bounds=grid.bounds(a),cursor=0;grid.collect(bounds,after);stats.queries++;
      while(cursor<grid.candidates.length){
        const j=grid.candidates[cursor++],b=list[j];after=j;stats.pairs++;stats.stepPairs++;
        const dx=a.x-b.x,dy=a.y-b.y,d2=dx*dx+dy*dy;
        if(d2>.2||d2<1e-8)continue;
        const d=Math.sqrt(d2),push=(.45-d)*.5*Math.min(1,dt*8),px=dx/d*push,py=dy/d*push;
        const ax=a.x,ay=a.y,bx=b.x,by=b.y;
        if(!this.blocked(Math.floor(a.x+px),Math.floor(a.y+py))){a.x+=px;a.y+=py;}
        if(!this.blocked(Math.floor(b.x-px),Math.floor(b.y-py))){b.x-=px;b.y-=py;}
        stats.pushes++;grid.move(i);grid.move(j);
        if(this._combatIndexActive){if(a.x!==ax||a.y!==ay)this.combatSectors.move(a);if(b.x!==bx||b.y!==by)this.combatSectors.move(b);}
        const left=Math.floor((a.x-.45)*2),right=Math.floor((a.x+.45)*2),top=Math.floor((a.y-.45)*2),bottom=Math.floor((a.y+.45)*2);
        // Se a caixa de setores não mudou, todos os próximos pares já estão na lista.
        if(left!==bounds[0]||right!==bounds[1]||top!==bounds[2]||bottom!==bounds[3]){
          bounds[0]=left;bounds[1]=right;bounds[2]=top;bounds[3]=bottom;grid.collect(bounds,after);cursor=0;stats.queries++;
        }
      }
    }
    stats.peakStepPairs=Math.max(stats.peakStepPairs,stats.stepPairs);
  };
})();

// HTML é comparado com o último valor solicitado; o navegador pode normalizar a string.
const uiHTMLValues = new WeakMap(),uiAttributeValues=new WeakMap();
let uiDOMRevision=0;
const interfaceStats={refreshes:0,panelUpdates:0,panelSkips:0,economyUpdates:0,economySkips:0,writes:0,writeSkips:0,htmlWrites:0,attributeWrites:0,classWrites:0,styleWrites:0,pollSkips:0};
const uiSnapshots=new Map();
function uiChanged(key,values){const old=uiSnapshots.get(key);if(old&&old.length===values.length&&values.every((v,i)=>Object.is(v,old[i])))return false;uiSnapshots.set(key,values);return true;}
function uiInvalidate(key){uiSnapshots.delete(key);}
function uiWrite(element,property,value){
  if(!element)return false;
  if(property==="innerHTML"){
    const text=String(value);if(uiHTMLValues.get(element)===text){interfaceStats.writeSkips++;return false;}
    element.innerHTML=text;uiHTMLValues.set(element,text);uiDOMRevision++;interfaceStats.htmlWrites++;
  }else{
    const next=property==="textContent"?String(value):value;
    if(Object.is(element[property],next)){interfaceStats.writeSkips++;return false;}element[property]=next;
  }
  interfaceStats.writes++;return true;
}
function uiAttr(element,name,value){
  if(!element)return;value=String(value);let cache=uiAttributeValues.get(element);if(!cache){cache=new Map();uiAttributeValues.set(element,cache);}
  const previous=element.getAttribute?element.getAttribute(name):cache.get(name);
  if(previous===value)return;element.setAttribute(name,value);cache.set(name,value);interfaceStats.attributeWrites++;
}
function uiClass(element,name,enabled){if(!element)return;enabled=Boolean(enabled);if(element.classList.contains(name)!==enabled){element.classList.toggle(name,enabled);interfaceStats.classWrites++;}}
function uiStyle(element,name,value){if(element&&element.style[name]!==value){element.style[name]=value;interfaceStats.styleWrites++;}}
let uiBatchDepth=0;const uiPendingPulses=new Set();
function uiBeginBatch(){uiBatchDepth++;}
function uiEndBatch(){
  if(--uiBatchDepth)return;
  // Primeiro todas as classes; só depois consulta as animações, sem intercalar DOM.
  for(const element of uiPendingPulses)element.classList.add("pulse");
  for(const element of uiPendingPulses)if(element.getAnimations)for(const animation of element.getAnimations())if(animation.animationName==="pulse")animation.currentTime=0;
  uiPendingPulses.clear();
}
function uiPulse(element){if(uiBatchDepth)uiPendingPulses.add(element);else uiPulseNow(element);}
function uiPulseNow(element) {
  element.classList.add("pulse");
  // Reinicia exatamente a animação CSS existente sem forçar cálculo de layout.
  if (element.getAnimations) for (const animation of element.getAnimations()) {
    if (animation.animationName === "pulse") animation.currentTime = 0;
  }
}

"use strict";
// Intensidade cresce no tempo de jogo; a quantidade ativa permanece limitada.
function enemyAttackProfile(seconds){
  const level=1+Math.floor(Math.max(0,seconds-240)/180);
  return {level,waveUnits:Math.min(36,8+level*3),armyCap:Math.min(55,24+level*4),minimumArmy:Math.max(4,6-Math.floor((level-1)/2)),raidInterval:30+70/(1+(level-1)*.25),assaultSeconds:Math.min(75,40+(level-1)*4),commandInterval:Math.max(4,8-Math.floor((level-1)/2))};
}

// V110: INUNDAÇÃO FATIADA — "até onde se chega andando" sem travar o quadro.
// Antes, a IA fazia isso de uma vez (o mapa inteiro, 9–15 ms num quadro só = travadinha).
// Agora avança em pedaços de até IA_FATIA_MS por chamada; step(Infinity) faz tudo de uma vez.
// corner=true: mesma regra do caminho dos aldeões (8 direções, sem cortar quina).
const IA_FATIA_MS = .6;
class SlicedFlood {
  constructor(village, starts, corner = false) {
    this.v = village; this.corner = corner; this.done = false;
    this.map = new Uint8Array(SIZE * SIZE); this.queue = new Int32Array(SIZE * SIZE); this.head = 0; this.tail = 0;
    for (const [x, y] of starts) { if (!inside(x, y)) continue; const i = indexOfTile(x, y); if (!this.map[i]) { this.map[i] = 1; this.queue[this.tail++] = i; } }
  }
  step(ms = IA_FATIA_MS) {
    if (this.done) return true;
    const passoOnline = typeof Lockstep !== "undefined" && Lockstep.dentro;
    const v = this.v, map = this.map, q = this.queue, corner = this.corner;
    const end = passoOnline || ms === Infinity ? Infinity : performance.now() + ms;
    // A grade limita as expansões de uma inundação na simulação online.
    const limite = passoOnline ? map.length : Infinity;
    let n = 0;
    while (this.head < this.tail && n < limite) {
      const i = q[this.head++], x = i % SIZE, y = (i / SIZE) | 0;
      for (const [dx, dy] of STEPS) {
        const xx = x + dx, yy = y + dy;
        if (!inside(xx, yy)) continue;
        const j = indexOfTile(xx, yy);
        if (map[j] || v.blocked(xx, yy)) continue;
        if (corner && dx && dy && (v.blocked(xx, y) || v.blocked(x, yy))) continue;
        map[j] = 1; q[this.tail++] = j;
      }
      if ((++n & 31) === 0 && end !== Infinity && performance.now() >= end) return false;
    }
    this.done = this.head === this.tail; return this.done;
  }
  has(x, y) { return inside(x, y) && this.map[indexOfTile(x, y)] === 1; }
}

// Índice de fotografias de um ciclo estratégico, separado do combate em tempo real.
class AIProximity {
  constructor(){this.cells=new Map();this.pool=[];}
  rebuild(items){
    for(const cell of this.cells.values()){cell.length=0;this.pool.push(cell);}this.cells.clear();
    for(const item of items){const key=Math.floor(item.x/14)+Math.floor(item.y/14)*1024;
      let cell=this.cells.get(key);if(!cell){cell=this.pool.pop()||[];this.cells.set(key,cell);}cell.push(item);}
  }
  *near(x,y,radius){
    for(let cy=Math.floor((y-radius)/14);cy<=Math.floor((y+radius)/14);cy++)for(let cx=Math.floor((x-radius)/14);cx<=Math.floor((x+radius)/14);cx++){
      const cell=this.cells.get(cx+cy*1024);if(cell)yield*cell;
    }
  }
}

// Cada aldeia usa a mesma simulação econômica, com estoques, filas e aldeões próprios.
// Só o terreno, os recursos finitos, as tropas e o combate são compartilhados.
(() => {
  const original = {};
  for (const key of ["update", "spawn", "placeBuilding", "makeUnit", "blocked", "hostileTo", "nearestHostile", "kill", "damage", "updateUnit", "spawnSquad"])
    original[key] = Village.prototype[key];
  const teamOf = target => target.team || "jogador";
  // Aldeões da capital: os das províncias e das caravanas obedecem aos governadores (politica/governadores.js).
  const capitalWorkers = b => b.workers.filter(a => !a.province && !a.caravan && !a.prospecting && !a.campaign); // V36: aldeões de campanha servem ao dossiê
  const center = b => [b.x + (b.size || 0) / 2, b.y + (b.size || 0) / 2];

  Village.prototype.startRival = function () {
    this.team = "jogador";
    const rival = new Village(() => {}, { empty: true });
    this.rival = rival;
    rival.team = "rival";
    rival.world = this;
    rival.opponent = this;
    this.opponent = rival;
    rival.nodes = this.nodes;
    rival.occ = this.occ;
    rival.forest = this.forest;
    rival.units = this.units;
    rival.squads = this.squads;
    rival.effects = this.effects;
    rival.removed = this.removed;
    // A economia rival nunca simula o combate nem os animais uma segunda vez.
    rival.updateCombat = () => {};
    rival.updateHerds = () => {};
    rival.sound = () => {};
    const setup = (v, x, y) => {
      Object.assign(v.hall, { x, y, size: HALL_SIZE, team: v.team, isBuilding: true, isHall: true, maxHp: v.level.hp });
      for (let yy = y - 13; yy <= y + 16; yy++) for (let xx = x - 13; xx <= x + 16; xx++) {
        const key = indexOfTile(xx, yy);
        if (inside(xx, yy)) { this.nodes.delete(key); this.forest[key] = .35; }
      }
      // Mesmo abastecimento inicial nas duas pontas, sem gerar renda gratuita.
      for (const [type, dx, dy, count] of [["comida", 7, -3, 10], ["ouro", -5, 5, 5], ["pedra", 8, 8, 5], ["madeira", -7, -6, 28], ["madeira", 8, -8, 28]]) {
        for (let i = 0; i < count; i++) {
          const xx = x + dx + i % 4, yy = y + dy + Math.floor(i / 4);
          this.nodes.set(indexOfTile(xx, yy), { type, x: xx, y: yy, amount: RESOURCE[type].amount });
        }
      }
      v.workers.length = 0;
      for (let i = 0; i < 3; i++) v.spawn([x + 5, y + i]);
    };
    setup(this, 18, 18);
    setup(rival, SIZE - 22, SIZE - 22);
    this.units = this.units.filter(u => [this.hall, rival.hall].every(h => distanceSq(u.x, u.y, h.x + 2, h.y + 2) > 24 ** 2));
    rival.units = this.units;
    // Reabre conexões do terreno depois de posicionar as bases.
    this.carveTrails();
    this.ai = new RivalCommander(this, rival);
    Object.defineProperty(rival, "soldiers", { get: () => this.units.filter(u => u.team === "rival").length });
    rival.makeUnit = (type, team, x, y) => this.makeUnit(type, team, x, y);
    return rival;
  };

  Village.prototype.spawn = function (point) {
    const w = original.spawn.call(this, point);
    w.team = this.team || "jogador";
    w.isWorker = true;
    w.owner = this;
    return w;
  };
  Village.prototype.placeBuilding = function (...args) {
    const b = original.placeBuilding.apply(this, args);
    if (typeof b === "object") Object.assign(b, { team: this.team || "jogador", owner: this, isBuilding: true });
    return b;
  };
  Village.prototype.blocked = function (x, y) {
    const h = this.opponent?.hall;
    return Boolean(h && !h.dead && x >= h.x && x < h.x + HALL_SIZE && y >= h.y && y < h.y + HALL_SIZE) || original.blocked.call(this, x, y);
  };
  Village.prototype.targetPoint = function (x, y, target) {
    return target.isBuilding ? { x: clamp(x, target.x, target.x + target.size), y: clamp(y, target.y, target.y + target.size) } : target;
  };
  Village.prototype.targetDistanceSq = function (x, y, target) {
    const p = this.targetPoint(x, y, target);
    return distanceSq(x, y, p.x, p.y);
  };
  Village.prototype.combatBuildings = function () {
    return [this.hall, ...this.buildings, ...(this.rival ? [this.rival.hall, ...this.rival.buildings] : []), ...(this.gnomes ? [this.gnomes.hall,...this.gnomes.buildings] : []), ...(this.gnomes2 ? [this.gnomes2.hall,...this.gnomes2.buildings] : [])].filter(b => !b.dead);
  };
  Village.prototype.hostileTo = function (unit, other) {
    if (unit === other || teamOf(unit) === teamOf(other)) return false;
    const root=this.world||this;
    if(teamOf(unit)==="gnomos2"||teamOf(other)==="gnomos2"){ // V181 PvP: Comandante do jogador 2
      const team=teamOf(unit)==="gnomos2"?teamOf(other):teamOf(unit);
      if(team==="rival")return root.gnomes2?.relation==="hostil";
      return ["jogador","fera","inimigo"].includes(team);
    }
    if(teamOf(unit)==="gnomos"||teamOf(other)==="gnomos"){
      const team=teamOf(unit)==="gnomos"?teamOf(other):teamOf(unit);
      if(team==="jogador")return root.gnomes?.relation==="hostil";
      return ["rival","fera","inimigo"].includes(team);
    }
    if (unit.team === "jogador") return ["rival", "fera", "inimigo"].includes(teamOf(other));
    if (unit.team === "rival") return ["jogador", "fera", "inimigo"].includes(teamOf(other));
    return ["jogador", "rival"].includes(teamOf(other));
  };
  Village.prototype.nearestHostile = function (unit, range) {
    let best = null, bestD = range ** 2;
    const candidates = [...this.units, ...this.workers, ...(this.rival?.workers || []), ...this.combatBuildings()];
    for (const t of candidates) {
      if (!this.isAlive(t) || !this.hostileTo(unit, t)) continue;
      const d = distanceSq(unit.x, unit.y, t.x, t.y);
      if (d < bestD) { best = t; bestD = d; }
    }
    return best;
  };
  Village.prototype.damage = function (target, amount, from, angle) {
    if (from) target.lastAttackerTeam = from.team;
    if (from && typeof Bussolas !== "undefined") Bussolas.ataque(this, target, from); // V143: bússola vermelha
    if (target.isBuilding) {
      if (!this.isAlive(target)) return;
      target.hp -= amount;
      target.hitAt = this.time;
      this.effect(target.x, target.y, "−" + amount, "#ff8a73", 42);
      if (target.hp <= 0) this.kill(target, angle);
      return;
    }
    return original.damage.call(this, target, amount, from, angle);
  };
  Village.prototype.kill = function (target, angle) {
    if (target.isBuilding) {
      target.hp = 0;
      target.dead = true;
      if (target.isHall && target.owner?.isGnomeFaction) { target.owner.lose(); this.fx.push({kind:"boom",x:target.x,y:target.y}); return; }
      if (target.isHall) {
        this.result = target.team === "rival" ? "Vitória! Você destruiu o Centro da Cidade rival." : "Derrota. Seu Centro da Cidade foi destruído.";
        this.onMessage(this.result);
      } else {
        const owner = target.owner || this;
        // Destruição perde os recursos investidos e os treinos pagos; sem reembolso.
        target.queue.length = 0;
        target.started = true;
        owner.removeBuilding(target);
        if (target.farmer) owner.clear(target.farmer);
      }
      this.fx.push({ kind: "boom", x: target.x, y: target.y });
      return;
    }
    if (target.isWorker && target.owner && target.owner !== this) {
      const owner = target.owner;
      owner.clear(target);
      target.hp = 0; target.dead = true;
      owner.workers = owner.workers.filter(w => w !== target);
      this.corpses.push({ x: target.x, y: target.y, kind: "aldeao", team: target.team, face: 1, time: this.time, angle });
      if (typeof Lockstep !== "undefined" && Lockstep.ativo) this.avisoDeCombate(target, "Um aldeão foi morto!");
      return;
    }
    // O saque de acampamento pertence à aldeia que o destruiu.
    if (target.camp && target.lastAttackerTeam === "rival") {
      const camp = target.camp;
      target.camp = null;
      original.kill.call(this, target, angle);
      target.camp = camp;
      if (!this.units.some(u => u.camp === camp)) {
        this.rival.pay({ ouro: 100 }, true);
        if (typeof Lockstep !== "undefined" && Lockstep.ativo) this.avisoDeCombate({ team: "rival" }, "Acampamento de bandidos destruído! Saque: 100 de ouro.");
      }
      return;
    }
    return original.kill.call(this, target, angle);
  };
  Ganchos.camada(Village.prototype, "update", "ia:rival-e-ia", () => function (dt) {
    if (this.result) return;
    original.update.call(this, dt);
    if (this.rival && !this.result) {
      this.rival.units = this.units;
      this.rival.squads = this.squads;
      original.update.call(this.rival, dt);
      this.squads = this.rival.squads;
      const auditAI=typeof AuditBot!=="undefined"&&AuditBot.active;
      const auditAIStart=auditAI?performance.now():0;
      this.ai.update(dt);
      if(auditAI)AuditBot.measure("ai",performance.now()-auditAIStart);
    }
    this.hall.maxHp = this.level.hp;
    if (this.rival) this.rival.hall.maxHp = this.rival.level.hp;
  });

  class RivalCommander {
    constructor(world, base) {
      this.world = world;
      this.base = base;
      this.thinkIn = 0;
      this.commandIn = 0;
      this.mode = "Desenvolvendo a aldeia";
      this.memory = new Map();
      this.plan = "arqueiros";
      this.attacking = false;
      this.raids = 0;this.attackProfile=enemyAttackProfile(world.time);this.attackLevel=this.attackProfile.level;
      this.nextRaidAt=240;this.raidSquads=new Set();this.raidEngagedAt=null;this.counterReadyAt=Infinity;this.counterLockUntil=0;
      this.stats={slices:0,peakFrameSlices:0,visibilityChecks:0,commandChecks:0,buildSites:0,pathSlices:0,events:0};
      this.observeGrid=new AIProximity();this.armyGrid=new AIProximity();this.wakeCooldown=0;
    }
    build(kind) {const work=this.buildSteps(kind);let step;do{step=work.next();}while(!step.done);return step.value;}
    *buildSteps(kind) {
      const b=this.base,w=this.world,spec=BUILDINGS[kind];
      const allowed=()=>!b.buildRequirement(kind)&&!(this.savingUpgrade&&!["casa","fazenda","moinho"].includes(kind))&&b.canPay(b.buildingCost(kind))&&b.buildings.filter(s=>!s.done&&!s.province).length<2;
      if(!allowed())return false;
      // V73: primeiro quem não está numa jazida; quem cobre as 3 etapas fica por último
      const workers=(typeof jzSpareFirst==="function"?jzSpareFirst:l=>l)(capitalWorkers(b).filter(a=>a.state!=="construindo"&&a.task!=="construir"&&!a.cargo));
      const available=a=>!a.dead&&b.workers.includes(a)&&a.state!=="construindo"&&a.task!=="construir"&&!a.cargo;
      if(!workers.length)return false;
      for(let radius=6;radius<=22;radius+=4)for(let n=0;n<12;n++){
        yield;if(!allowed())return false;this.stats.buildSites++;
        const a=n*Math.PI/6,x=Math.round(b.hall.x+1+Math.cos(a)*radius),y=Math.round(b.hall.y+1+Math.sin(a)*radius);
        if(x<3||y<3||x+spec.size>=SIZE-3||y+spec.size>=SIZE-3||b.placementProblem(x,y,spec.size))continue;
        const exits=b.around(x,y,spec.size);if(exits.length<spec.size*3)continue;
        const reachable=[];
        for(const worker of workers){
          if(!available(worker))continue;
          // Memória exclusiva: uma consulta síncrona da economia não corrompe este A*.
          if(!this.buildRoutes)this.buildRoutes=new RouteWorkspace();
          let route=null;
          for(;;){
            if(!available(worker))break;
            const revision=typeof navigationRevisionOf==="function"?navigationRevisionOf(b):b.nodes.revision+":"+(w.navigationRevision||0),sx=Math.floor(worker.x),sy=Math.floor(worker.y);
            const search=this.buildRoutes.searchSteps(b,sx,sy,exits);let step,stale=false;
            do{
              step=search.next();this.stats.pathSlices++;if(step.done)break;yield;
              const current=typeof navigationRevisionOf==="function"?navigationRevisionOf(b):b.nodes.revision+":"+(w.navigationRevision||0);
              if(current!==revision||Math.floor(worker.x)!==sx||Math.floor(worker.y)!==sy||!available(worker)){stale=true;break;}
            }while(!step.done);
            if(stale)continue;route=step.value;break;
          }
          if(route&&available(worker))reachable.push(worker);
          if(reachable.length>=(kind==="casa"?1:2))break;
        }
        if(!reachable.length||!allowed()||b.placementProblem(x,y,spec.size))continue;
        const actual=reachable.filter(available);if(!actual.length)continue;
        return typeof b.placeBuilding(kind,x,y,actual.slice(0,kind==="casa"?1:2))==="object";
      }
      return false;
    }
    updateAttackLevel(){
      const level=1+Math.floor(Math.max(0,this.world.time-240)/180);
      if(level!==this.attackLevel){this.attackProfile=enemyAttackProfile(this.world.time);this.attackLevel=level;}
      return this.attackProfile;
    }
    noteAggression(target,from){
      if(!from||from.team!=="jogador"||!this.world.isAlive(from))return;
      this.lastAggressor=from;
      if(distanceSq(target.x,target.y,this.base.hall.x+2,this.base.hall.y+2)<25**2&&this.world.time>=this.counterLockUntil){
        this.counterReadyAt=this.world.time+10;this.counterLockUntil=this.world.time+90;
      }
    }
    beginFrame(){this.frameManaged=true;this.frameSlices=0;this.frameDeadline=null;}
    wake(kind){this.stats.events++;if(kind==="combat")this.commandWake=true;else this.thinkIn=0;}
    update(dt) {
      this.updateAttackLevel();this.thinkIn-=dt;this.commandIn-=dt;this.wakeCooldown-=dt;
      if(this.commandWake&&this.wakeCooldown<=0){this.commandWake=false;this.commandIn=0;this.wakeCooldown=1.2;}
      if(this.thinkIn<=0&&!this.decisionJob){this.thinkIn=3;this.decisionJob=this.decisionSteps();}
      if(this.commandIn<=0&&!this.commandJob){this.commandIn=this.attackProfile.commandInterval;this.commandJob=this.commandSteps();}
      const limit=this.frameManaged?6-this.frameSlices:6;
      const passoOnline=typeof Lockstep!=="undefined"&&Lockstep.dentro;
      const deadline=passoOnline?Infinity:this.frameManaged?(this.frameDeadline??(this.frameDeadline=performance.now()+1.2)):performance.now()+1.2;
      if(limit<=0||(!passoOnline&&performance.now()>=deadline))return;
      let slices=0;
      for(;slices<limit;slices++){
        this.jobTurn=!this.jobTurn;
        const key=this.jobTurn?(this.commandJob?"commandJob":"decisionJob"):(this.decisionJob?"decisionJob":"commandJob");
        const job=this[key];if(!job)break;
        if(job.next().done)this[key]=null;
        if(!passoOnline&&performance.now()>=deadline){slices++;break;}
      }
      if(this.frameManaged)this.frameSlices+=slices;
      this.stats.slices+=slices;this.stats.peakFrameSlices=Math.max(this.stats.peakFrameSlices,this.frameManaged?this.frameSlices:slices);
    }
    // Entradas síncronas para diagnóstico: preservam a ordem das decisões.
    decide(){for(const _ of this.decisionSteps()){}}
    command(){for(const _ of this.commandSteps()){}}
    observe(){for(const _ of this.observeSteps()){}}
    *observeSteps(){
      const w=this.world,b=this.base,time=w.time;
      const eyes=[...b.workers,...w.units.filter(u=>u.team==="rival"),b.hall].map(e=>({x:e.x,y:e.y}));
      const enemies=w.units.filter(u=>u.team==="jogador").map(u=>({unit:u,x:u.x,y:u.y}));
      this.observeGrid.rebuild(eyes);
      for(let i=0;i<enemies.length;i++){
        if(i%8===0)yield;const e=enemies[i];
        for(const eye of this.observeGrid.near(e.x,e.y,14)){
          this.stats.visibilityChecks++;
          if(distanceSq(eye.x,eye.y,e.x,e.y)<14**2){this.memory.set(e.unit.id,{type:e.unit.type,time});break;}
        }
      }
      for(const [id,seen]of this.memory)if(w.time-seen.time>180)this.memory.delete(id);
      const counts={cavalaria:0,arqueiro:0,infantaria:0,cerco:0};
      for(const seen of this.memory.values())counts[UNIT_TYPES[seen.type].cls]++;
      this.plan=counts.cavalaria>counts.arqueiro&&counts.cavalaria>counts.infantaria?"lanceiros":counts.arqueiro>counts.infantaria?"dardeiros":counts.cerco?"cavaleiros":"arqueiros";
    }
    *decisionSteps() {
      const b = this.base, w = this.world;
      this.updateAttackLevel();
      yield* this.observeSteps();
      yield;
      this.savingUpgrade = Boolean(b.nextLevel && !b.hall.upgrading && capitalWorkers(b).length >= Math.min(24, 8 + b.hall.level * 2) && w.time >= (this.statePlan?.upgradeAt(b.hall.level) ?? b.hall.level * 360)); // V35: corre até o nível 3
      // Conselho (politica/conselho.js): em contenção ou guerra com exército abaixo do necessário, a tropa vem antes da melhoria.
      if (this.savingUpgrade && this.politics?.armyFirst()) this.savingUpgrade = false;
      let known=null,length=-1;const counts=new Map();
      const count=kind=>{if(known!==b.buildings||length!==b.buildings.length){known=b.buildings;length=known.length;counts.clear();for(const site of known)if(!site.province)counts.set(site.kind,(counts.get(site.kind)||0)+1);}return counts.get(kind)||0;};
      let armyList=null,armyLength=-1,soldierCount=0;
      const soldiers=()=>{if(armyList!==w.units||armyLength!==w.units.length){armyList=w.units;armyLength=armyList.length;soldierCount=0;for(const u of armyList)if(u.team==="rival"&&!u.squad?.province)soldierCount++;}return soldierCount;};
      const unfinished = b.buildings.find(s => !s.done && !s.province);
      if (unfinished && !capitalWorkers(b).some(a => a.target === unfinished && a.task === "construir")) {
        const worker = (typeof jzSpareFirst==="function"?jzSpareFirst:l=>l)(capitalWorkers(b)).find(a => !a.cargo && a.task !== "construir");
        if (worker) b.sendToBuild(worker, unfinished);
      }
      if (b.population + 4 >= b.popCap && !b.buildings.some(s => s.kind === "casa" && !s.done)) (yield* this.buildSteps("casa"));
      yield;
      const workerGoal = this.politics?.dossier ? Math.min(70, 12 + b.hall.level * 4 + this.politics.dossier.villages() * 4) : Math.min(32, 12 + b.hall.level * 4); // V36: sem teto, cresce com as vilas
      // Aldeão custa só comida e o avanço de nível não usa comida: a reserva não precisa travar o treino.
      if (capitalWorkers(b).length + b.hall.queue < workerGoal && b.hall.queue < 1 && b.population < b.popCap && !b.hall.upgrading && !this.statePlan?.rushUpgrade()) b.train(); // V35: fila livre para a melhoria
      if (capitalWorkers(b).length >= 5 && !count("quartel")) (yield* this.buildSteps("quartel"));
      yield;
      if (capitalWorkers(b).length >= 9 && !count("moinho")) (yield* this.buildSteps("moinho"));
      yield;
      if (capitalWorkers(b).length >= 12 && !count("cavalarica")) (yield* this.buildSteps("cavalarica"));
      yield;
      if (soldiers() >= 10 && !count("torre")) (yield* this.buildSteps("torre"));
      yield;
      if (soldiers() >= 12 && !count("fundicao")) (yield* this.buildSteps("fundicao"));
      yield;
      if (capitalWorkers(b).length >= (this.statePlan && b.hall.level < CAMP_BONUS.minLevel ? 6 : 8) && b.nextLevel && !b.hall.queue && !b.hall.upgrading && b.canPay(b.nextLevel.cost)) b.upgrade();
      if (b.hall.upgrading && b.buildersOf(b.hall) < 2) {
        for (const worker of (typeof jzSpareFirst==="function"?jzSpareFirst:l=>l)(capitalWorkers(b).filter(a => a.task !== "construir" && !a.cargo)).slice(0, 2 - b.buildersOf(b.hall))) b.sendToBuild(worker, b.hall);
      }
      const foodNear = b.nearestResource("comida", b.hall.x, b.hall.y, 24);
      if (!foodNear && count("moinho") && count("fazenda") < Math.max(4, capitalWorkers(b).length / 3)) (yield* this.buildSteps("fazenda"));
      yield;
      for (const farm of b.buildings.filter(s => s.kind === "fazenda" && s.done && !s.province)) {
        yield; if(farm.dead||!b.buildings.includes(farm))continue;
        if (farm.exhausted && b.canPay(FARM.reseed)) b.reseedFarm(farm);
        if (!farm.exhausted && (!farm.farmer || farm.farmer.dead)) b.idleFarmerFor(farm);
      }
      // Reserve para a próxima compra: recursos mais escassos recebem mais aldeões.
      const need = { comida: 300, madeira: 300, ouro: 150, pedra: b.hall.level < 5 ? 150 : 40 };
      for (const [t, amount] of Object.entries(SQUADS[this.plan].cost)) need[t] += amount;
      if (this.savingUpgrade && b.nextLevel) for (const [t, amount] of Object.entries(b.nextLevel.cost)) need[t] += amount * 2;
      const assigned=Object.fromEntries(TYPES.map(t=>[t,0]));
      for(const worker of capitalWorkers(b))if(worker.task==="coletar"&&worker.target?.type in assigned)assigned[worker.target.type]++;
      // Planejador econômico (politica/economia.js): os alvos de aldeões por recurso mandam primeiro.
      const plan = this.politics?.planner?.capital.last;
      const old = t => need[t] / (b.stock[t] + 60) / (assigned[t] + 1);
      const weight = t => old(t) * (plan ? 1 + clamp(plan.targets[t] - assigned[t], -2, 4) * .25 : 1);
      const priorities = () => [...TYPES].sort((a, c) => weight(c) - weight(a));
      for (const worker of capitalWorkers(b)) {
        yield;
        if (worker.dead || !b.workers.includes(worker)) continue;
        if (worker.state !== "ocioso" && worker.state !== "armazem_cheio") continue;
        if (worker.cargo) { b.sendToHall(worker, "entregar"); continue; }
        for (const t of priorities()) {
          const node = b.nearestResource(t, worker.x, worker.y, 50);
          if (node && b.gather(worker, node)) { assigned[t]++; break; }
        }
      }
      // Rebalanceia um coletor por decisão, preservando as entregas em andamento.
      const preferred = priorities()[0];
      const excess = (typeof jzSpareFirst==="function"?jzSpareFirst:l=>l)(capitalWorkers(b)).find(a => a.state === "coletando" && !a.cargo && a.target?.type !== preferred && assigned[a.target?.type] > 2 && b.stock[a.target.type] > need[a.target.type]);
      if (excess) {
        const node = b.nearestResource(preferred, excess.x, excess.y, 50);
        if (node) b.gather(excess, node);
      }
      if (!this.savingUpgrade && soldiers() < this.attackProfile.armyCap) for (const site of b.buildings) {
        yield;
        // Quartéis de província pertencem ao governador da província (politica/governadores.js).
        if (site.province || site.dead || !b.buildings.includes(site) || !site.done || site.queue.length || !BUILDINGS[site.kind].trains) continue;
        const options = site.kind === "quartel" ? [this.plan, "espadachins", "arqueiros", "lanceiros", "dardeiros"]
          : site.kind === "cavalarica" ? ["cavaleiros", "batedores"] : ["bombarda", "catapulta"];
        // Tesouro de guerra (politica/guerra.js): treino não gasta a reserva da campanha.
        const chest = this.war?.reserve() || {}, payKeeping = c => Object.entries(c).every(([t, v]) => b.stock[t] - (chest[t] || 0) >= v);
        const key = options.find(k => SQUADS[k] && !b.squadRequirement(k) && BUILDINGS[site.kind].trains.includes(k) && payKeeping(SQUADS[k].cost) && b.population + SQUADS[k].count <= b.popCap && soldiers()+b.buildings.reduce((n,s)=>n+(s.queue||[]).reduce((a,k)=>a+(SQUADS[squadOrderKey(k)]?.count||0),0),0)+SQUADS[k].count<=this.attackProfile.armyCap);
        if (key) b.trainSquad(site, key);
      }
      if (!this.governor) this.mode = (this.attacking ? "Atacando" : "Desenvolvendo e reunindo tropas")+" · ataque nível "+this.attackLevel;
    }
    *commandSteps() {
      const w = this.world, b = this.base,profile=this.updateAttackLevel();
      const snapshot=w.units.map(u=>({unit:u,x:u.x,y:u.y,team:u.team,hp:u.hp,type:u.type}));
      const army=[],armyPoints=[],threats=[],players=[];let armyPower=0;
      const power=u=>u.hp*(UNIT_TYPES[u.type].attack+3)/10;
      for(let i=0;i<snapshot.length;i++){
        if(i%32===0)yield;const u=snapshot[i];
        if(u.team==="rival"){army.push(u.unit);armyPoints.push(u);armyPower+=power(u);}
        if(u.team==="jogador")players.push(u);
        if(w.hostileTo({team:"rival"},u.unit)&&distanceSq(u.x,u.y,b.hall.x+2,b.hall.y+2)<25**2)threats.push(u.unit);
      }
      this.armyGrid.rebuild(armyPoints);const localEnemies=[];let localPower=0;
      for(let i=0;i<players.length;i++){
        if(i%8===0)yield;const u=players[i];
        for(const ally of this.armyGrid.near(u.x,u.y,12)){
          this.stats.commandChecks++;
          if(distanceSq(ally.x,ally.y,u.x,u.y)<12**2){localEnemies.push(u.unit);localPower+=power(u);break;}
        }
      }
      const outmatched = localPower > armyPower * 1.5;
      const raidExpired=this.attacking&&(w.time>=this.raidDeadline||(this.raidEngagedAt!==null&&w.time-this.raidEngagedAt>=profile.assaultSeconds));
      if(this.attacking&&(army.length<4||outmatched||raidExpired||!army.some(u=>this.raidSquads.has(u.squad)))){
        this.attacking=false;this.raidSquads.clear();this.nextRaidAt=w.time+profile.raidInterval;this.raidEngagedAt=null;
      }
      const counter=Number.isFinite(this.counterReadyAt)&&w.time>=this.counterReadyAt;
      if(!this.attacking&&!outmatched&&!threats.length&&army.length>=profile.minimumArmy&&(w.time>=this.nextRaidAt||counter)){
        this.raidSquads.clear();let committed=0;
        // Uma tropa fica guardando a região de recursos que o estrategista quer dominar.
        // Guarnições e emboscadas (bloco de exércitos) não saem nas expedições.
        const reserved=this.armies?.reserved()||new Set();
        for(const u of army){const group=u.squad;if(!group||reserved.has(group)||this.raidSquads.has(group))continue;
          const live=group.members.filter(v=>!v.dead&&v.team==="rival").length;
          if(live&&committed+live<=profile.waveUnits){this.raidSquads.add(group);committed+=live;}
        }
        if(this.raidSquads.size){this.attacking=true;this.raids++;this.raidDeadline=w.time+420;this.raidEngagedAt=null;this.counterReadyAt=Infinity;}
      }
      if(this.attacking&&this.raidEngagedAt===null&&army.some(u=>this.raidSquads.has(u.squad)&&u.target&&w.isAlive(u.target)&&w.targetDistanceSq(u.x,u.y,u.target)<16**2))this.raidEngagedAt=w.time;
      const targets = [...w.workers, ...w.buildings, w.hall,...(w.gnomes&&!w.gnomes.lost?[...w.gnomes.workers,...w.gnomes.buildings,w.gnomes.hall]:[])].filter(t => w.isAlive(t));
      const squadList = [...new Set(army.map(u => u.squad).filter(Boolean))];
      for (const [i, squad] of squadList.entries()) {
        yield;
        if (!squad.members.length) continue;
        const [cx, cy] = w.squadCenter(squad);
        const liveThreats = threats.filter(t => w.isAlive(t));
        if (liveThreats.length) {
          const target = liveThreats.reduce((a, t) => distanceSq(cx, cy, t.x, t.y) < distanceSq(cx, cy, a.x, a.y) ? t : a);
          if(squad.members.some(u=>u.target!==target))w.attackWith(squad, target); this.mode = "Defendendo a base · ataque nível "+profile.level;
          squad.defendUntil = w.time + 8;
        } else if (this.armies?.owns(squad)) {
          // Expedições, guarnições e emboscadas marcham em bloco (ia-exercitos.js).
        } else if (this.attacking&&this.raidSquads.has(squad)) {
          const close = localEnemies.filter(t => w.isAlive(t) && distanceSq(cx, cy, t.x, t.y) < 14 ** 2);
          // Sem inimigo perto, a expedição mira a economia do jogador (estrategista) antes do alvo mais próximo.
          const economic = !close[0] && this.strategy ? this.strategy.raidTarget(cx, cy) : null;
          const enemy = close[0] || economic || targets.filter(t => w.isAlive(t)).reduce((a, t) => !a || distanceSq(cx, cy, ...center(t)) < distanceSq(cx, cy, ...center(a)) ? t : a, null);
          if (enemy && squad.members.some(u => u.target !== enemy)) w.attackWith(squad, enemy);
        } else {
          // Guarda a região de recursos escolhida pelo estrategista; sem região, fica atrás do Centro.
          const post = this.strategy?.guardPost(i);
          const gx = post ? post[0] : b.hall.x - 4 - i % 3 * 2, gy = post ? post[1] : b.hall.y - 4 - Math.floor(i / 3) * 2;
          if (distanceSq(cx, cy, gx, gy) > 9 && squad.members.some(u=>u.order?.kind!=="move"||!u._navMove||distanceSq(...u._navMove,gx,gy)>1)) w.moveSquad(squad, gx, gy);
        }
      }
    }
  }
  Object.assign(Village.prototype,{makeEconomicCommander(base){return new RivalCommander(this,base);}});
  const damageEvent=Village.prototype.damage,killEvent=Village.prototype.kill,completeEvent=Village.prototype.completeHouse;
  Village.prototype.damage=function(target,amount,from,angle){
    const world=this.world||this;if(amount>0&&target.team==="rival"&&world.isAlive(target)){world.ai?.noteAggression(target,from);world.ai?.wake("combat");}
    return damageEvent.call(this,target,amount,from,angle);
  };
  Village.prototype.kill=function(target,angle){
    const world=this.world||this;if(target.team==="rival"&&(target.isBuilding||target.isWorker))world.ai?.wake("economy");
    return killEvent.call(this,target,angle);
  };
  Village.prototype.completeHouse=function(site){const result=completeEvent.call(this,site);if(this.world)this.world.ai?.wake("economy");return result;};

})();

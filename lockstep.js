"use strict";
// Multiplayer — etapa 1: simulação determinística (lockstep).
// Numa partida online cada computador roda o jogo inteiro e só as ORDENS viajam pela rede.
// Para os dois mundos ficarem idênticos, cada passo da simulação:
//   · dura sempre PASSO segundos (não depende do FPS);
//   · usa um sorteio com semente combinada (Math.random só é trocado DENTRO do passo,
//     então partículas, nuvens e menus continuam com o sorteio normal);
//   · enxerga um relógio congelado (performance.now / Date.now), para que filas de caminho
//     e a IA trabalhem por contagem e não pelo tempo da máquina;
//   · aplica as ordens do turno antes de andar.
// Lockstep.hash(mundo) resume o estado; se os dois lados derem hashes diferentes, dessincronizou.
// Time de quem está nesta tela: globalThis.EQUIPE_LOCAL ("rival" para o jogador 2 do PvP). Só para a TELA, nunca para a simulação.
// V182: sorteio do navegador para som, tela e enfeites — nunca o da partida (senão cada computador gasta diferente)
const sorteioDaTela = Math.random.bind(Math);
const Lockstep = (() => {
  const PASSO = 0.05;            // 20 passos por segundo de jogo
  const PASSOS_POR_TURNO = 2;    // o servidor fecha um turno a cada 100 ms

  // mulberry32: rápido, 32 bits, igual em qualquer navegador (só inteiros)
  function gerador(semente) {
    let a = semente >>> 0;
    const f = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    f.estado = () => a >>> 0; f.restaurar = s => { a = s >>> 0; };
    return f;
  }

  const estado = { ativo: false, semente: 0, sorte: null, passo: 0, dentro: false };

  function sementeDaURL() {
    if (typeof LOCKSTEP_SEMENTE !== "undefined" && Number.isFinite(+LOCKSTEP_SEMENTE)) return +LOCKSTEP_SEMENTE >>> 0;
    try { const m = typeof location !== "undefined" && /[?&]semente=(\d+)/.exec(location.search || ""); return m ? (+m[1] >>> 0) : null; } catch (e) { return null; }
  }

  function ativar(semente) {
    estado.ativo = true; estado.semente = semente >>> 0; estado.sorte = gerador(estado.semente); estado.passo = 0;
  }

  // ECMAScript permite aproximações diferentes nestas operações. No PvP usamos
  // as mesmas aproximações em JS, desde a geração do mapa até cada passo.
  // As operações básicas e sqrt têm resultado definido em precisão binária 64.
  const pi = Math.PI, meioPi = pi / 2, quartoPi = pi / 4;
  const ln2 = 0.6931471805599453;
  function seno(x) {
    if (x === 0) return x;
    let a = x % (2 * pi);
    if (a > pi) a -= 2 * pi;
    if (a < -pi) a += 2 * pi;
    if (a > meioPi) a = pi - a;
    if (a < -meioPi) a = -pi - a;
    const z = -a * a;
    let termo = a, soma = a;
    for (let n = 2; n <= 20; n += 2) { termo *= z / (n * (n + 1)); soma += termo; }
    return soma;
  }
  function angulo(y, x) {
    if (Number.isNaN(x) || Number.isNaN(y)) return NaN;
    const negativo = y < 0 || Object.is(y, -0);
    if (y === 0) return x < 0 || Object.is(x, -0) ? (negativo ? -pi : pi) : y;
    if (x === 0) return negativo ? -meioPi : meioPi;
    const ax = Math.abs(x), ay = Math.abs(y);
    const inverter = ay > ax;
    let z = ax === Infinity && ay === Infinity ? 1 : inverter ? ax / ay : ay / ax;
    // Redução a |z| <= tan(pi/8) para a série de arctangente.
    const reduzir = z > 0.41421356237309503;
    if (reduzir) z = (z - 1) / (z + 1);
    let termo = z, a = z;
    for (let n = 3; n <= 39; n += 2) { termo *= -z * z; a += termo / n; }
    if (reduzir) a += quartoPi;
    if (inverter) a = meioPi - a;
    if (x < 0) a = pi - a;
    return negativo ? -a : a;
  }
  function exponencial(x) {
    if (x > 709.782712893384) return Infinity;
    if (x < -745.1332191019411) return 0;
    if (Number.isNaN(x)) return NaN;
    const n = Math.round(x / ln2), r = x - n * ln2;
    let termo = 1, soma = 1;
    for (let i = 1; i <= 16; i++) { termo *= r / i; soma += termo; }
    if (n > 1023) return soma * (2 ** 1023) * 2;
    if (n < -1022) return soma * (2 ** (n + 1022)) * (2 ** -1022);
    return soma * (2 ** n);
  }
  function potencia(x, y) {
    if (y === 2) return x * x;
    if (y === 0.5) return Math.sqrt(x);
    if (y === 0 || x === 1) return 1;
    if (x === 0) return y > 0 ? 0 : Infinity;
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0) return x ** y;
    if (Number.isSafeInteger(y) && Math.abs(y) <= 32) {
      let r = 1;
      for (let i = 0; i < Math.abs(y); i++) r *= x;
      return y < 0 ? 1 / r : r;
    }
    // log(x) pela série de atanh em mantissa reduzida a [1, 2).
    let n = 0;
    while (x >= 2) { x /= 2; n++; }
    while (x < 1) { x *= 2; n--; }
    const z = (x - 1) / (x + 1);
    let termo = z, soma = z;
    for (let i = 3; i <= 35; i += 2) { termo *= z * z; soma += termo / i; }
    return exponencial(y * (2 * soma + n * ln2));
  }
  function hipotenusa(...valores) {
    let max = 0;
    for (const v of valores) {
      if (Math.abs(v) === Infinity) return Infinity;
      max = Math.max(max, Math.abs(v));
    }
    if (!max) return max;
    let soma = 0;
    for (const v of valores) { const r = v / max; soma += r * r; }
    return max * Math.sqrt(soma);
  }
  const matematicaPvP = {
    sin: seno, cos: x => seno(meioPi - (x % (2 * pi))),
    atan2: angulo, exp: exponencial, pow: potencia, hypot: hipotenusa
  };
  const operacoesPvP = Object.keys(matematicaPvP);

  // Roda fn com o sorteio da partida e o relógio congelado; devolve o que fn devolver.
  function executar(fn) {
    if (!estado.ativo || estado.dentro) return fn();
    const M = Math, mr = M.random, perf = typeof performance !== "undefined" ? performance : null, pn = perf && perf.now, dn = Date.now;
    const operacoesOriginais = operacoesPvP.map(chave => M[chave]);
    for (const chave of operacoesPvP) M[chave] = matematicaPvP[chave];
    const congelado = estado.passo * PASSO * 1000;
    estado.dentro = true; M.random = estado.sorte;
    if (typeof LOCKSTEP_ESPIAR_PASSO !== "undefined" && estado.passo >= LOCKSTEP_ESPIAR_PASSO && estado.passo < LOCKSTEP_ESPIAR_PASSO + 60) { const rec = (globalThis.__chamadas || (globalThis.__chamadas = {}))[estado.passo] = []; M.random = () => { rec.push(new Error().stack.split("\n").slice(2, 6).map(l => l.trim().replace(/\(?https?:\/\/[^/]+\/aldeia\.js:(\d+):\d+\)?/, "@$1")).join(" < ")); return estado.sorte(); }; }
    try { if (perf) perf.now = () => congelado; } catch (e) { /* somente leitura */ }
    Date.now = () => 1700000000000 + congelado;
    try { return fn(); }
    finally {
      M.random = mr; Date.now = dn;
      operacoesPvP.forEach((chave, i) => { M[chave] = operacoesOriginais[i]; });
      try { if (perf) { if (pn && Object.prototype.hasOwnProperty.call(perf, "now")) delete perf.now; if (perf.now !== pn) perf.now = pn; } } catch (e) { /* ok */ }
      estado.dentro = false;
    }
  }

  // Cria o mundo da partida com a semente (mesmo mapa, mesmas ovelhas, mesmo ouro nos dois lados).
  function mundo(criar) {
    return executar(criar);
  }

  // ---------------------------------------------------------------- ordens
  // Ordens são dados puros (vão pela rede). Tudo é achado por id ou coordenada.
  const acharAldeoes = (v, ids) => (ids || []).map(id => v.workers.find(w => w.id === id)).filter(Boolean);
  const acharPredio = (v, id) => v.buildings.find(b => b.id === id && !b.dead);
  const acharEsquadrao = (v, id) => (v.squads || []).find(s => s.id === id);
  const esquadroes = (v, id) => id === "todos" ? (v.squads || []).filter(s => s.team !== "rival" && s.members?.length) : [acharEsquadrao(v, id)].filter(Boolean);
  const acharNo = (v, x, y) => { for (const n of v.nodes.values()) if (n.x === x && n.y === y && n.amount > 0) return n; return null; };
  function acharAlvo(v, a) {
    if (!a) return null;
    if (a.tipo === "u") return v.units.find(u => u.id === a.id && !u.dead) || null;
    const lado = a.lado === "gnomos" ? v.gnomes : v.rival;
    if (!lado) return null;
    if (a.tipo === "centro") return lado.hall;
    if (a.tipo === "b") return lado.buildings.find(b => b.id === a.id && !b.dead) || null;
    return null;
  }
  let premiosDoPasso = null;
  function confirmarPremio(id, entregue) {
    if (premiosDoPasso) premiosDoPasso.push([id, entregue]);
    else Lockstep.aoPremioCasa?.(id, entregue);
  }
  const ORDENS = {
    treinarAldeao: (v) => v.train(),
    melhorarCentro: (v) => v.upgrade(),
    coletar: (v, o) => { const n = acharNo(v, o.x, o.y); if (n) for (const w of acharAldeoes(v, o.aldeoes)) v.gather(w, n); },
    andar: (v, o) => { for (const w of acharAldeoes(v, o.aldeoes)) v.walk(w, [[o.x, o.y]]); },
    casaCampeonato(v, o) {
      const lado = o.j === 1 ? v : o.j === 2 ? v.rival : null;
      const perto = lado && distanceSq(o.x, o.y, lado.hall.x, lado.hall.y) <= 12 ** 2;
      const casa = perto ? lado.placeBuilding("casa", o.x, o.y, [], true, false, true) : null;
      const colocada = Boolean(casa && typeof casa === "object");
      if (colocada) { casa.hp = casa.maxHp; lado.completeHouse(casa); }
      confirmarPremio(o.id, colocada);
      return colocada;
    },
    kitCampeonato(v, o) {
      const lado = o.j === 1 ? v : o.j === 2 ? v.rival : null;
      let entregue = false;
      if (lado && !lado.hall.dead && o.recursos) {
        for (const [tipo, valor] of Object.entries(o.recursos)) lado.stock[tipo] += valor;
        entregue = true;
      } else if (lado && !lado.hall.dead && o.tropa && lado.population + SQUADS[o.tropa].count <= lado.popCap &&
        lado.around(lado.hall.x, lado.hall.y, HALL_SIZE).length) {
        lado.spawnSquad({ x: lado.hall.x, y: lado.hall.y, size: HALL_SIZE }, o.tropa);
        entregue = true;
      }
      confirmarPremio(o.id, entregue);
      return entregue;
    },
    construir: (v, o) => { const b = v.placeBuilding(o.tipo, o.x, o.y, [], true); if (b && typeof b === "object") for (const w of acharAldeoes(v, o.aldeoes)) v.sendToBuild(w, b); return b; },
    ajudarObra: (v, o) => { const b = acharPredio(v, o.predio); if (b) for (const w of acharAldeoes(v, o.aldeoes)) v.sendToBuild(w, b); },
    treinarTropa: (v, o) => { const b = acharPredio(v, o.predio); if (b) v.trainSquad(b, o.tropa); },
    moverTropa: (v, o) => { for (const s of esquadroes(v, o.esquadrao)) v.moveSquad(s, o.x, o.y); },
    atacar: (v, o) => { const alvo = acharAlvo(v, o.alvo); if (alvo) for (const s of esquadroes(v, o.esquadrao)) v.attackWith(s, alvo); },
    pararTropa: (v, o) => { for (const s of esquadroes(v, o.esquadrao)) v.stopSquad(s); }
  };
  function aplicar(v, ordem, emPartida = false) {
    // Rotas antigas permanecem para testes/solo; não são uma entrada de rede.
    if (ordem && ordem.j !== undefined && ordem.t !== "chamar" && ordem.t !== "casaCampeonato" && ordem.t !== "kitCampeonato") return false;
    const f = Object.prototype.hasOwnProperty.call(ORDENS, ordem && ordem.t) ? ORDENS[ordem.t] : null;
    if (!f) return false;
    if (emPartida) return f(v, ordem) !== false;
    try { return f(v, ordem) !== false; } catch (e) { if (typeof console !== "undefined") console.warn("ordem falhou", ordem.t, e); return false; }
  }

  // Um passo da simulação: zera as cotas por passo (caminhos e IA), aplica ordens, anda PASSO s.
  function passo(v, ordens = [], aoFalhar = null) {
    if (typeof LOCKSTEP_DEPURAR !== "undefined" && LOCKSTEP_DEPURAR && estado.ultimoResumo) { // depuração: o mundo mudou fora da simulação?
      const agora = resumo(v); if (agora !== estado.ultimoResumo) { const a = estado.ultimoResumo.split("|"), b = agora.split("|"); let i = 0; while (i < a.length && a[i] === b[i]) i++;
        (globalThis.__fora || (globalThis.__fora = [])).push("passo " + estado.passo + ": " + a.slice(Math.max(0, i - 6), i + 1).join("|") + " -> " + b[i] + " | ultimo evento: " + (globalThis.__ultimoEvento || "?")); } }
    const r = passo0(v, ordens, aoFalhar);
    if (r && typeof LOCKSTEP_DEPURAR !== "undefined" && LOCKSTEP_DEPURAR) estado.ultimoResumo = resumo(v);
    return r;
  }
  function passo0(v, ordens, aoFalhar) {
    let onde = "preparação";
    try {
      return executar(() => {
        globalThis.POCAO_TIME = undefined; // nada da tela vaza para a simulação
        if (v.navigationQueue) v.navigationQueue().beginFrame();
        if (v.ai && v.ai.beginFrame) v.ai.beginFrame();
        for (const o of ordens) {
          onde = "ordem " + (o?.t === "chamar" ? o.m : o?.t);
          aplicar(v, o, Boolean(aoFalhar));
        }
        onde = "update";
        if (aoFalhar) v.update(PASSO);
        else {
          try { v.update(PASSO); } catch (e) { erroNoPasso(onde, e); }
        }
        if (typeof LOCKSTEP_DEPURAR !== "undefined" && LOCKSTEP_DEPURAR && estado.passo < 400) (globalThis.__trilha || (globalThis.__trilha = [])).push(estado.sorte.estado() + ":" + v.units.filter(u => u.team === "fera").map(u => u.x.toFixed(4) + "," + u.y.toFixed(4)).join(";"));
        estado.passo++;
        return true;
      });
    } catch (e) {
      if (!aoFalhar) throw e;
      erroNoPasso(onde, e, aoFalhar);
      return false;
    }
  }

  const errosSim = { total: 0, vistos: new Map() };
  function erroNoPasso(onde, e, aoFalhar) {
    errosSim.total++;
    const msg = onde + ": " + String(e && e.message || e).slice(0, 120), n = (errosSim.vistos.get(msg) || 0) + 1;
    errosSim.vistos.set(msg, n);
    if (aoFalhar) aoFalhar(Object.freeze({ passo: estado.passo, msg }));
    if (n === 1 && typeof console !== "undefined") console.error("Erro na simulação (passo " + estado.passo + "):", e);
    if (aoFalhar || n === 1) {
      try { Lockstep.aoErro?.(estado.passo, msg); } catch (x) { /* diagnóstico não altera o estado da partida */ }
    }
  }
  // ---------------------------------------------------------------- resumo do estado
  function fnv(texto) {
    let h = 0x811c9dc5;
    for (let i = 0; i < texto.length; i++) { h ^= texto.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(16).padStart(8, "0");
  }
  // Esquema explícito: apenas dados da simulação, nunca o objeto inteiro da tela.
  // A ordem dos arrays/Map/Set é preservada, pois decide desempates da simulação.
  const HASH_SCHEMA = 2;
  const propriedade = Object.getOwnPropertyDescriptor, chaves = Object.keys, ehArray = Array.isArray;
  const CAMPOS_NO = ["x","y","type","kind","amount","initialAmount","alchemyRemaining","dead"];
  const CAMPOS_ENTIDADE = (`id type kind team x y vx vy hp maxHp dead isWorker isBuilding isHall
    level size task state target route goal order arrival cargo cargoType carryMax campaignCargo
    travel lastTrip profession roleFarm workSlot fieldGoal fieldWait farmer jobReservation
    done started progress queue training upgrading workerOrders paidCost rally cooldown anim pending pendingThrow
    food growth exhausted stored animals reserved pecLevel pecUpgrade pecSlaughter pecTimer boatQueue boatTraining landing
    stance guardPoint guardReturning guardEngaged guardRetry guardIgnored guardIgnoreUntil returning repath retarget home wander
    patrol squad formation breach breachDone waterBlocked waterRetryAt slow lastAim lastAttackerTeam camp
    _navigationPending _navigationFailed _navMove _navWalk _navReturnTargets _navFailure
    moveIntent walkIntent motionWatch motionRetryAfter motionChaseBlocked chaseMotionTries chaseMotionTarget
    refuge refugeSlot refugeDanger refugeRetry refugeAntes refugeSafeSince noCentro post _dropTarget _waitPost transport carrying
    alchemyJob alchemyBag pecJob gnomo embarked boat dockId school auto castTime
    _frozen _congelado _rooted _shock _fury _haste _hiddenUntil _poison _poisonIn _queima _queimaDe _queimaTick
    _healAt _inHeal _aguaAcc _fogoAcc _molhado _arrastado _empurrado _sink _sinkAt _sinkSlow _sinkSpeed _noCubo
    fantasma fantasmaDesde fantasmaAte hpScale _amarrado _canalizando
    members points index dir retry _geloVez _ondaPronta _cuboPronto _jorro`).split(/\s+/).filter(Boolean);
  const CAMPOS_VILA = (`time team stock total usouMadeireiraTutorial nextBuildingId nextUnitId nextBoatId nextPatrolId
    pocaoSeq whirlSeq navigationRevision waterSeed result coins relation lost saleStock harvested sold consumed
    sourceAfter sourceSeen renasceEm thinkAfter postsAfter motionRepairTick motionRepairs`).split(/\s+/).filter(Boolean);
  const CAMPOS_EFEITO = (`id kind type team x y x0 y0 x1 y1 z0 t t0 thrown start end nextPulse pulses dur done fim target alvo shooter spec hit damage
    fromTower radius range ox oy dx dy W H alcance dano quem atingidos presos sumidos fantasmas squad
    chega golpe ultimo proximo afundando engolidos dentro de desde ate u d a b w phase left finished
    energia fase prog origem origens seed comidos arrastados quebrou`).split(/\s+/).filter(Boolean);
  const LISTAS_EFEITO = ['projectiles','potionZones','whirls','raios','raizes','areias','nevoas','gelos','venenos','rebelioes','amarras','ondas','fogos','cubos','buracosCubo','pecJobs'];
  function campos(obj, nomes) {
    const out = {};
    if (!obj) return out;
    for (const k of nomes) {
      const d = propriedade(obj,k);
      if (d && 'value' in d && typeof d.value !== 'function') out[k] = d.value;
    }
    return out;
  }
  // V193: parte = nome de uma parte (diagnóstico); sem parte, o resumo inteiro (o que vai para o hash).
  const NOMES_PARTES = ['esquema','semente','passo','sorteio','vilas','tropas','grupos','ovelhas','rebanhos','barcos','cardumes','recursos','revisaoRecursos','caminhos','efeitos','terreno'];
  function resumo(v, parte) {
    const refs = new Map(), lados = [[v,'J'],[v.rival,'R'],[v.gnomes,'G'],[v.gnomes2,'G2']];
    const registrar = (o,nome) => { if (o && typeof o === 'object' && !refs.has(o)) refs.set(o,nome); };
    const lista = (xs,nome) => { let i=0; for (const x of xs || []) registrar(x,nome+':'+(x.id ?? i)+':'+i++); };
    for (const [w,nome] of lados) if (w) {
      registrar(w,nome); registrar(w.hall,nome+':centro'); lista(w.workers,nome+':aldeao'); lista(w.buildings,nome+':predio'); lista(w.patrols,nome+':ronda');
    }
    lista(v.units,'tropa'); lista(v.squads,'grupo'); lista(v.sheep,'ovelha'); lista(v.herds,'rebanho'); lista(v.boats,'barco'); lista(v.fishSchools,'cardume');
    for (const [k,n] of v.nodes || []) registrar(n,'recurso:'+k);
    const projetar = xs => Array.from(xs || [],o=>campos(o,CAMPOS_ENTIDADE));
    const estoque = (w,k,defs) => w[k] || Object.fromEntries(Object.keys(defs || {}).map(t=>[t,0]));
    const vila = (w,nome) => {
      if (!w) return [nome,null];
      const data = campos(w,CAMPOS_VILA);
      // As consultas dos painéis criam esses estoques vazios. A presença do cache não é uma diferença.
      data.potions = w.potions || Object.fromEntries(Object.keys(typeof POCOES !== 'undefined' ? POCOES.tipos : {}).map(k=>[k,w.world || w.isGnomeFaction ? 0 : POCOES.inicialTeste || 0]));
      data.ingredients = estoque(w,'ingredients',typeof ALQUIMIA !== 'undefined' ? ALQUIMIA.materiais : {});
      return [nome,data,campos(w.hall,CAMPOS_ENTIDADE),projetar(w.workers),projetar(w.buildings),projetar(w.patrols)];
    };
    const nav = v.navigation;
    const job = j => j ? campos(j,['owner','entity','targets','kind','domain','priority','target','revision','signature','serial','sx','sy']) : null;
    const navegacao = nav ? {
      clock:nav.clock,serial:nav.serial,urgentRun:nav.urgentRun,current:job(nav.current),
      jobs:Array.from(nav.jobs || [],([u,j])=>[u,job(j)]),
      lanes:(nav.lanes || []).map((lane,i)=>lane.slice(nav.heads[i]).filter(j=>nav.jobs.get(j.entity)===j).map(job))
    } : {clock:0,serial:0,urgentRun:0,current:null,jobs:[],lanes:[[],[]]};
    // Confere as células lidas pelas regras de movimento, construção e navegação naval.
    // As grades inteiras são inteiros: a codificação direta evita materializar milhares de objetos.
    const terreno = {
      agua: v.water?.wet?.join(',') ?? null,
      regioesAquaticas: v.aquatic?.labels?.join(',') ?? null,
      tamanhosAquaticos: v.aquatic?.groups?.map(g => [g.id, g.tiles.length]) ?? null,
      ocupacao: v.occ ? [...v.occ].sort(([a], [b]) => a - b) : null,
    };
    const dados = [HASH_SCHEMA,estado.semente,estado.passo,estado.sorte?.estado() ?? null,
      lados.map(([w,n])=>vila(w,n)),projetar(v.units),projetar(v.squads),projetar(v.sheep),
      Array.from(v.herds || [],h=>campos(h,['id','x','y','goal','state','timer','wander','members'])),
      projetar(v.boats),Array.from(v.fishSchools || [],f=>campos(f,['id','x','y','amount','initialAmount','component','angle','rx','ry'])),
      Array.from(v.nodes || [],([k,n])=>[k,CAMPOS_NO.map(c=>propriedade(n,c)?.value)]),
      v.nodes?.revision ?? null,navegacao,
      LISTAS_EFEITO.map(k=>[k,Array.from(v[k] || [],e=>campos(e,CAMPOS_EFEITO))]),terreno];
    // Codificação estável com referências e ciclos. Não chama getters nem percorre funções/DOM/canvas.
    let vistos = new Map();
    function codificar(x) {
      if (x === null) return null;
      if (typeof x === 'undefined') return ['$undefined'];
      if (typeof x === 'number') return Number.isFinite(x) ? (Object.is(x,-0) ? ['$numero','-0'] : x) : ['$numero',String(x)];
      if (typeof x !== 'object') return typeof x === 'function' ? ['$funcao'] : x;
      if (refs.has(x)) return ['$ref',refs.get(x)];
      if (vistos.has(x)) return ['$ciclo',vistos.get(x)];
      vistos.set(x,vistos.size);
      if (ehArray(x)) return x.map(codificar);
      if (x instanceof Map) return ['$map',Array.from(x,([k,y])=>[codificar(k),codificar(y)])];
      if (x instanceof Set) return ['$set',Array.from(x,codificar)];
      if (ArrayBuffer.isView(x)) return ['$array',x.constructor.name,Array.from(x,codificar)];
      // Alvo que já saiu das listas (morto/embarcado): identifica sem trazer caches de desenho.
      const entity = 'hp' in x && ('id' in x || x.isBuilding || x.isWorker);
      const obj = entity ? campos(x,CAMPOS_ENTIDADE) : x;
      return ['$obj',chaves(obj).sort().flatMap(k=>{
        const d=propriedade(obj,k);
        return d && 'value' in d && typeof d.value !== 'function' && !['eventos','face','step','renderSprite','_hpShown'].includes(k) ? [[k,codificar(d.value)]] : [];
      })];
    }
    if (parte === '*') { const out = {}; NOMES_PARTES.forEach((n,i) => { vistos = new Map(); out[n] = JSON.stringify(codificar(dados[i])); }); return out; }
    if (parte !== undefined) { const i = NOMES_PARTES.indexOf(parte); return i < 0 ? '' : JSON.stringify(codificar(dados[i])); }
    return JSON.stringify(codificar(dados));
  }
  // V193: cópia do estado (último recurso quando dois aparelhos não se alinham nem refazendo a partida).
  // Os DOIS adotam a mesma cópia: o que não cabe numa cópia (buscas de caminho pela metade, caches)
  // se perde igual nos dois, e a partida segue idêntica dali em diante.
  const estadoDePartida = new WeakMap();
  const TIPOS_FOTO = new Map([Uint8Array, Uint8ClampedArray, Uint16Array, Uint32Array,
    Int8Array, Int16Array, Int32Array, Float32Array, Float64Array].map(Tipo => [Tipo.name, Tipo]));
  function foto(v) {
    if (typeof Salvar === "undefined") throw new Error("sem Salvar");
    if (estadoDePartida.get(v)?.falha) throw new Error("estado da partida incompleto");
    const nav = v.navigation;
    const nos = executar(() => Salvar.serializar(v));
    for (const no of nos) if (no.t === "ta") no.v = Array.from(no.v, valor => {
      if (Object.is(valor, -0)) return "-0";
      return Number.isFinite(valor) ? valor : String(valor);
    });
    return { esquema: HASH_SCHEMA, semente: estado.semente, passo: estado.passo, sorte: estado.sorte ? estado.sorte.estado() : 0,
      nav: nav ? { clock: nav.clock, serial: nav.serial } : null, nos };
  }
  function adotar(v, f) {
    if (!f || f.esquema !== HASH_SCHEMA || f.semente !== estado.semente ||
        !Number.isSafeInteger(f.passo) || f.passo < 0 || !Array.isArray(f.nos)) return false;
    const nos = [];
    for (const no of f.nos) {
      if (no?.t !== "ta" || ArrayBuffer.isView(no.v)) { nos.push(no); continue; }
      const Tipo = TIPOS_FOTO.get(no.c);
      if (!Tipo || !no.v || typeof no.v !== "object") return false;
      // Cópias anteriores ao formato de array JSON guardavam índices como chaves de objeto.
      const valores = Array.isArray(no.v) ? no.v : Object.values(no.v);
      nos.push({ ...no, v: Tipo.from(valores) });
    }
    const passoAnterior = estado.passo, sorteAnterior = estado.sorte?.estado();
    estado.passo = f.passo; estado.sorte?.restaurar(f.sorte);
    try {
      executar(() => {
        Salvar.restaurar(nos, v);
        // fila de caminhos nova, com o mesmo relógio: buscas pela metade recomeçam iguais nos dois
        v.combatSectors = null; // grade de combate refeita do zero nos dois (o contador dela não vai na cópia)
        for (const w of [v, v.rival, v.gnomes, v.gnomes2]) for (const e of [...((w && w.workers) || []), ...(w === v ? v.units || [] : [])]) delete e._sectorStamp;
        v.navigation = null; const q = v.navigationQueue ? v.navigationQueue() : null;
        if (q && f.nav) { q.clock = f.nav.clock; q.serial = f.nav.serial; }
        for (const w of [v, v.rival, v.gnomes, v.gnomes2]) for (const e of (w && w.workers) || []) reabrir(w, e);
        for (const u of v.units || []) if (u._navigationPending) { u._navigationPending = false; u._navigationFailed = false; }
      });
    } catch (e) {
      estado.passo = passoAnterior; estado.sorte?.restaurar(sorteAnterior);
      throw e;
    }
    estado.sorte?.restaurar(f.sorte);
    const partida = estadoDePartida.get(v);
    if (partida?.falha) partida.passoAdotado = f.passo;
    return true;
  }
  function reabrir(dono, e) { // quem esperava um caminho pede de novo (como ao carregar um save)
    if (!e._navigationPending) return;
    e._navigationPending = false; if (e.goal && !(e.route && e.route.length)) e._navigationFailed = false;
    if (e.route && e.route.length) return;
    const t = e.target;
    try {
      if (e.task === "coletar" && t && t.amount > 0 && dono.gather(e, t)) return;
      if (e.task === "construir" && t && !t.dead && dono.sendToBuild(e, t)) return;
    } catch (err) { /* segue ocioso */ }
    if (e.state === "andando") e.state = "ocioso";
  }
  // Diagnóstico: hash curto de cada parte do estado. Quando dois aparelhos divergem, mostra ONDE.
  function partes(v) { const t = resumo(v, '*'), out = {}; for (const k of Object.keys(t)) out[k] = fnv(t[k]); return out; }
  function parteTexto(v, nome) { return resumo(v, nome); }
  function hashTexto(texto) {
    const imul=Math.imul;let a=0x811c9dc5,b=0x9e3779b9;
    for(let i=0;i<texto.length;i++){const c=texto.charCodeAt(i);a=imul(a^c,0x01000193);b=imul(b^c,0x85ebca6b);}
    return 'ls2:'+(a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');
  }
  function hash(v) { return hashTexto(resumo(v)); }
  // V193: o mesmo trabalho de um hash, mas guardando o hash de cada parte (vai junto para o servidor:
  // se os aparelhos divergirem, o servidor e o diagnóstico dizem QUAL parte separou).
  function hashEPartes(v) {
    const t = resumo(v, '*'), partes = {}; let junto = '';
    for (const k of NOMES_PARTES) { partes[k] = fnv(t[k]); junto += k + '=' + t[k] + '\n'; }
    return { h: hashTexto(junto), partes };
  }

  // ---------------------------------------------------------------- partida em rede
  // Recebe os turnos do servidor e anda a simulação só até onde já tem ordens.
  // Turno n cobre os passos n*2 e n*2+1; as ordens do turno entram no primeiro deles.
  // A cada HASH_A_CADA passos, manda o resumo do estado para o servidor conferir.
  const HASH_A_CADA = 40;
  function partida(v, { enviarHash = null, aoAvancar = null, aoResultado = null } = {}) {
    const turnos = new Map(); let ultimo = -1, interrompida = false;
    const situacao = { falha: null, passoAdotado: null };
    estadoDePartida.set(v, situacao);
    const impedirAvanco = falha => { situacao.falha = falha; };
    const ate = () => Math.min((ultimo + 1) * PASSOS_POR_TURNO, p.limiteAlinhamento ?? Infinity);
    const p = {
      // V183: só conta como recebido até o último turno CONTÍNUO (um turno que falta nunca vira "turno vazio")
      receber(n, ordens) { if (interrompida || n <= ultimo || turnos.has(n)) return; turnos.set(n, ordens || []); while (turnos.has(ultimo + 1)) ultimo++; },
      get passosDisponiveis() { return interrompida || p.espera || situacao.falha ? 0 : Math.max(0, ate() - estado.passo); },
      get falhaSimulacao() { return situacao.falha; },
      get turnoRecebido() { return ultimo; },
      interromper() { interrompida = true; },
      // V193: a partida passou a valer a partir de uma cópia do estado (turno n já está dentro dela)
      // (turnos depois da cópia que já chegaram continuam guardados; os de antes ficam dentro dela)
      base(n) {
        if (!Number.isSafeInteger(n) || n < -1) return false;
        if (situacao.falha && situacao.passoAdotado !== (n + 1) * PASSOS_POR_TURNO) return false;
        for (const k of turnos.keys()) if (k <= n) turnos.delete(k);
        ultimo = n;
        while (turnos.has(ultimo + 1)) ultimo++;
        situacao.falha = null; situacao.passoAdotado = null;
        return true;
      },
      espera: false, // V193: enquanto adota uma cópia do estado, não anda
      limiteAlinhamento: null, // em passos; mantém os turnos recebidos enquanto aguarda a confirmação
      get interrompida() { return interrompida; },
      // O prazo de CPU só divide o trabalho entre quadros. Cada passo continua determinístico.
      avancar(limite = 6, prazo = Infinity) {
        if (interrompida || p.espera || situacao.falha) return 0;
        let feitos = 0;
        const fim = ate();
        while (feitos < limite && estado.passo < fim && (prazo === Infinity || feitos === 0 || performance.now() < prazo)) {
          const n = Math.floor(estado.passo / PASSOS_POR_TURNO), primeiro = estado.passo % PASSOS_POR_TURNO === 0;
          const ordens = primeiro ? (turnos.get(n) || []) : [];
          const jaTerminou = Boolean(v.result);
          const premios = [];
          let concluiu;
          premiosDoPasso = premios;
          try { concluiu = passo(v, ordens, impedirAvanco); }
          finally { premiosDoPasso = null; }
          if (!concluiu) break;
          if (primeiro) turnos.delete(n);
          feitos++;
          for (const [id, entregue] of premios) Lockstep.aoPremioCasa?.(id, entregue);
          if (!jaTerminou && v.result && aoResultado) aoResultado(estado.passo, /^Vitória/.test(v.result) ? 1 : 2);
          if (estado.passo % HASH_A_CADA === 0) {
            if (typeof LOCKSTEP_DEPURAR !== "undefined" && LOCKSTEP_DEPURAR) (globalThis.__resumos || (globalThis.__resumos = {}))[estado.passo] = resumo(v);
            if (enviarHash) { const r = hashEPartes(v); enviarHash(estado.passo, r.h, r.partes); }
          }
        }
        if (feitos && aoAvancar) aoAvancar(feitos);
        return feitos;
      }
    };
    return p;
  }

  // Partida online pedida pela URL (?semente=...): liga já, antes do mundo ser criado.
  { const s = sementeDaURL(); if (s !== null) ativar(s); }

  return {
    partidaAtual: null,
    PASSO, PASSOS_POR_TURNO, HASH_A_CADA, HASH_SCHEMA, gerador, partida, ativar, executar, mundo, passo, aplicar, hash, resumo, partes, parteTexto, hashEPartes, NOMES_PARTES, foto, adotar, ORDENS,
    get ativo() { return estado.ativo; }, get dentro() { return estado.dentro; }, get semente() { return estado.semente; }, get numeroPasso() { return estado.passo; },
    sorteEstado: () => estado.sorte && estado.sorte.estado(), errosSim, aoErro: null
  };
})();

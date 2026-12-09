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

  // Roda fn com o sorteio da partida e o relógio congelado; devolve o que fn devolver.
  function executar(fn) {
    if (!estado.ativo || estado.dentro) return fn();
    const M = Math, mr = M.random, perf = typeof performance !== "undefined" ? performance : null, pn = perf && perf.now, dn = Date.now;
    const congelado = estado.passo * PASSO * 1000;
    estado.dentro = true; M.random = estado.sorte;
    if (typeof LOCKSTEP_ESPIAR_PASSO !== "undefined" && estado.passo >= LOCKSTEP_ESPIAR_PASSO && estado.passo < LOCKSTEP_ESPIAR_PASSO + 60) { const rec = (globalThis.__chamadas || (globalThis.__chamadas = {}))[estado.passo] = []; M.random = () => { rec.push(new Error().stack.split("\n").slice(2, 6).map(l => l.trim().replace(/\(?https?:\/\/[^/]+\/aldeia\.js:(\d+):\d+\)?/, "@$1")).join(" < ")); return estado.sorte(); }; }
    try { if (perf) perf.now = () => congelado; } catch (e) { /* somente leitura */ }
    Date.now = () => 1700000000000 + congelado;
    try { return fn(); }
    finally {
      M.random = mr; Date.now = dn;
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
  const ORDENS = {
    treinarAldeao: (v) => v.train(),
    melhorarCentro: (v) => v.upgrade(),
    coletar: (v, o) => { const n = acharNo(v, o.x, o.y); if (n) for (const w of acharAldeoes(v, o.aldeoes)) v.gather(w, n); },
    andar: (v, o) => { for (const w of acharAldeoes(v, o.aldeoes)) v.walk(w, [[o.x, o.y]]); },
    construir: (v, o) => { const b = v.placeBuilding(o.tipo, o.x, o.y, [], true); if (b && typeof b === "object") for (const w of acharAldeoes(v, o.aldeoes)) v.sendToBuild(w, b); return b; },
    ajudarObra: (v, o) => { const b = acharPredio(v, o.predio); if (b) for (const w of acharAldeoes(v, o.aldeoes)) v.sendToBuild(w, b); },
    treinarTropa: (v, o) => { const b = acharPredio(v, o.predio); if (b) v.trainSquad(b, o.tropa); },
    moverTropa: (v, o) => { for (const s of esquadroes(v, o.esquadrao)) v.moveSquad(s, o.x, o.y); },
    atacar: (v, o) => { const alvo = acharAlvo(v, o.alvo); if (alvo) for (const s of esquadroes(v, o.esquadrao)) v.attackWith(s, alvo); },
    pararTropa: (v, o) => { for (const s of esquadroes(v, o.esquadrao)) v.stopSquad(s); }
  };
  function aplicar(v, ordem) {
    const f = ORDENS[ordem && ordem.t];
    if (!f) return false;
    try { f(v, ordem); return true; } catch (e) { if (typeof console !== "undefined") console.warn("ordem falhou", ordem.t, e); return false; }
  }

  // Um passo da simulação: zera as cotas por passo (caminhos e IA), aplica ordens, anda PASSO s.
  function passo(v, ordens = []) {
    if (typeof LOCKSTEP_DEPURAR !== "undefined" && LOCKSTEP_DEPURAR && estado.ultimoResumo) { // depuração: o mundo mudou fora da simulação?
      const agora = resumo(v); if (agora !== estado.ultimoResumo) { const a = estado.ultimoResumo.split("|"), b = agora.split("|"); let i = 0; while (i < a.length && a[i] === b[i]) i++;
        (globalThis.__fora || (globalThis.__fora = [])).push("passo " + estado.passo + ": " + a.slice(Math.max(0, i - 6), i + 1).join("|") + " -> " + b[i] + " | ultimo evento: " + (globalThis.__ultimoEvento || "?")); } }
    const r = passo0(v, ordens);
    if (typeof LOCKSTEP_DEPURAR !== "undefined" && LOCKSTEP_DEPURAR) estado.ultimoResumo = resumo(v);
    return r;
  }
  function passo0(v, ordens = []) {
    return executar(() => {
      globalThis.POCAO_TIME = undefined; // nada da tela vaza para a simulação
      if (v.navigationQueue) v.navigationQueue().beginFrame();
      if (v.ai && v.ai.beginFrame) v.ai.beginFrame();
      for (const o of ordens) aplicar(v, o);
      v.update(PASSO);
      if (Lockstep.aoPasso) Lockstep.aoPasso(v); // regras que andam junto com a simulação (ex.: missões do PvP)
      if (typeof LOCKSTEP_DEPURAR !== "undefined" && LOCKSTEP_DEPURAR && estado.passo < 400) (globalThis.__trilha || (globalThis.__trilha = [])).push(estado.sorte.estado() + ":" + v.units.filter(u => u.team === "fera").map(u => u.x.toFixed(4) + "," + u.y.toFixed(4)).join(";"));
      estado.passo++;
    });
  }

  // ---------------------------------------------------------------- resumo do estado
  function fnv(texto) {
    let h = 0x811c9dc5;
    for (let i = 0; i < texto.length; i++) { h ^= texto.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(16).padStart(8, "0");
  }
  function resumo(v) {
    const p = [];
    const lado = (w, rot) => {
      if (!w) return;
      p.push(rot, w.time, JSON.stringify(w.stock), w.hall.level, w.hall.hp, w.hall.queue, w.hall.training, w.hall.progress);
      for (const a of w.workers) p.push("w", a.id, a.x, a.y, a.hp, a.cargo, a.state);
      for (const b of w.buildings) p.push("b", b.id, b.kind, b.hp, b.progress, b.done ? 1 : 0, (b.queue || []).length);
    };
    lado(v, "J"); lado(v.rival, "R"); lado(v.gnomes, "G"); lado(v.gnomes2, "G2");
    if (v.water) p.push("agua", v.waterSeed);
    for (const u of v.units) p.push("u", u.id, u.team, u.type, u.x, u.y, u.hp);
    let recursos = 0; for (const n of v.nodes.values()) recursos += n.amount;
    p.push("n", recursos, (v.sheep || []).length);
    return p.join("|");
  }
  const hash = v => fnv(resumo(v));

  // ---------------------------------------------------------------- partida em rede
  // Recebe os turnos do servidor e anda a simulação só até onde já tem ordens.
  // Turno n cobre os passos n*2 e n*2+1; as ordens do turno entram no primeiro deles.
  // A cada HASH_A_CADA passos, manda o resumo do estado para o servidor conferir.
  const HASH_A_CADA = 40;
  function partida(v, { enviarHash = null, aoAvancar = null } = {}) {
    const turnos = new Map(); let ultimo = -1;
    const p = {
      // V183: só conta como recebido até o último turno CONTÍNUO (um turno que falta nunca vira "turno vazio")
      receber(n, ordens) { if (n <= ultimo || turnos.has(n)) return; turnos.set(n, ordens || []); while (turnos.has(ultimo + 1)) ultimo++; },
      get passosDisponiveis() { return (ultimo + 1) * PASSOS_POR_TURNO - estado.passo; },
      get turnoRecebido() { return ultimo; },
      // anda no máximo `limite` passos (atrasado, alcança aos poucos sem travar a tela)
      avancar(limite = 6) {
        let feitos = 0;
        while (feitos < limite && estado.passo < (ultimo + 1) * PASSOS_POR_TURNO) {
          const n = Math.floor(estado.passo / PASSOS_POR_TURNO), primeiro = estado.passo % PASSOS_POR_TURNO === 0;
          const ordens = primeiro ? (turnos.get(n) || []) : [];
          if (primeiro) turnos.delete(n);
          passo(v, ordens); feitos++;
          if (estado.passo % HASH_A_CADA === 0) {
            if (typeof LOCKSTEP_DEPURAR !== "undefined" && LOCKSTEP_DEPURAR) (globalThis.__resumos || (globalThis.__resumos = {}))[estado.passo] = resumo(v);
            if (enviarHash) enviarHash(estado.passo, hash(v));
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
    PASSO, PASSOS_POR_TURNO, HASH_A_CADA, gerador, partida, ativar, executar, mundo, passo, aplicar, hash, resumo, ORDENS,
    get ativo() { return estado.ativo; }, get dentro() { return estado.dentro; }, get semente() { return estado.semente; }, get numeroPasso() { return estado.passo; },
    sorteEstado: () => estado.sorte && estado.sorte.estado()
  };
})();

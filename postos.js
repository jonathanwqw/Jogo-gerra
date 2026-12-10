"use strict";
// =========================================================
// Aldeia CC — V89: POSTOS DE COLETA OBRIGATÓRIOS
// - Madeira só com Madeireira; pedra só com Pedreira; ouro só com Mina (nova).
// - Até 5 aldeões por posto. Ao coletar, o aldeão vai para o posto do tipo com vaga
//   mais perto da fonte; sem posto (ou todos cheios) a ordem é recusada com aviso.
// - O coletor entrega no SEU posto (não no Centro). Cada posto guarda até 150.
// - Posto com 150: 3 carregadores levam tudo ao Centro (50 cada) — aldeões ociosos
//   primeiro; faltando, os do próprio posto; sem 3 disponíveis, avisa e a produção
//   para (posto cheio) até haver carregadores. Um ícone de entrega acompanha o trio.
// - Custos: Madeireira 90 de madeira; Pedreira e Mina 90 de madeira + 20 de ouro.
//   Liberados desde o nível 1 do Centro (sem eles não há como coletar).
// - Jazidas continuam (destaque e painel), sem limite próprio: vale o do posto.
// - Vila do jogador: só aviso. Rival e províncias constroem o posto que falta.
// =========================================================
const POSTO = { slots: 5, cap: 150, carriers: 3, retry: 5, semPosto: .5,
  kindOf: { madeira: "madeireira", pedra: "pedreira", ouro: "mina" },
  nome: { madeireira: "Madeireira", pedreira: "Pedreira", mina: "Mina" } };

// (custos e a Mina ficam em acampamentos.js, que carrega antes do menu de construção)
// jazida sem limite próprio: vale o limite do posto
if (typeof jazidaSlots === "function") jazidaSlots = () => Infinity;
const isPost = b => Boolean(b && BUILDINGS[b.kind]?.post);
const postAlive = (v, b) => isPost(b) && b.done && !b.dead && v.buildings.includes(b);
const postWorks = (w, b) => !w.dead && w.post === b && !w.transport && (w.state === "posto_cheio" || (w.task === "coletar" && w.target?.type === BUILDINGS[b.kind].post));
function postWorkers(v, b) { return v.workers.filter(w => postWorks(w, b)); }
// aldeões de campanha, caravana e província seguem a logística própria (acampamento + caravana)
function postEnforced(v, w) { return !w.campaign && !w.caravan && !w.prospecting && !w.province && v.workers.includes(w); }
function postsOf(v, type) { return v.buildings.filter(b => postAlive(v, b) && BUILDINGS[b.kind].post === type); }
function postPlayer(v) { return (!v.world && v.team !== "rival") || Boolean(v.humano); } // V179: no PvP a vila de lá é de gente

(() => {
  const P = Village.prototype, gather = P.gather, drop = P.dropSiteFor, deposit = P.deposit, updateWorker = P.updateWorker, clear = P.clear;
  // A preferência de posto faz parte da ordem do aldeão.
  P.coletarNoPosto = function (w, post) {
    if (!w || w.dead || w.transport || !postEnforced(this, w) || !postAlive(this, post)) return false;
    const atuais = postWorkers(this, post);
    if (atuais.includes(w)) return true;
    if (atuais.length >= POSTO.slots) return false;
    const node = this.nearestResource(BUILDINGS[post.kind].post, post.x + 1, post.y + 1, 14);
    if (!node) return false;
    const anterior = w.post;
    w.post = post;
    if (this.gather(w, node)) return true;
    w.post = anterior;
    return false;
  };
  // ---------- coleta: precisa de posto com vaga ----------
  P.gather = function (w, node) {
    const type = node?.type;
    if (!node || node.amount <= 0 || !POSTO.kindOf[type] || node.kind === "ovelha" || !postEnforced(this, w)) { if (node && !POSTO.kindOf[type]) w.post = null; return gather.call(this, w, node); }
    let post = postAlive(this, w.post) && BUILDINGS[w.post.kind].post === type && (postWorkers(this, w.post).includes(w) || postWorkers(this, w.post).length < POSTO.slots) ? w.post : null;
    if (!post) {
      let bd = Infinity;
      for (const b of postsOf(this, type)) {
        if (postWorkers(this, b).length >= POSTO.slots) continue;
        const d = distanceSq(b.x + 1, b.y + 1, node.x, node.y); if (d < bd) { bd = d; post = b; }
      }
    }
    if (!post) {
      // V92: sem posto (ou todos cheios) o aldeão coleta assim mesmo, com metade da carga,
      // e entrega no Centro. O aviso fica guardado para a interface; o Rival ainda planeja o posto.
      const kind = POSTO.kindOf[type], any = postsOf(this, type).length;
      this.gatherNote = (any ? (any > 1 ? POSTO.nome[kind] + "s cheias" : POSTO.nome[kind] + " cheia") + " (5/5)" : "Sem " + POSTO.nome[kind].toLowerCase())
        + ": coletando com metade da carga. Com o posto, a carga é cheia.";
      this.postNeeded?.(type, node, w);
      w.post = null;
      return gather.call(this, w, node);
    }
    const before = w.post; w.post = post;
    const ok = gather.call(this, w, node);
    if (!ok) w.post = before;
    return ok;
  };
  // ---------- entrega: no posto do coletor ----------
  P.dropSiteFor = function (w) {
    const type = w.cargoType;
    if (w.carrying || !POSTO.kindOf[type] || !postEnforced(this, w)) { const s = w.carrying ? { x: this.hall.x, y: this.hall.y, size: HALL_SIZE } : drop.call(this, w); w._dropTarget = s; return s; }
    const post = postAlive(this, w.post) && BUILDINGS[w.post.kind].post === type ? w.post : null;
    let s = post || drop.call(this, w);
    if (!post && isPost(s)) s = { x: this.hall.x, y: this.hall.y, size: HALL_SIZE }; // V92: sem posto, entrega no Centro
    w._dropTarget = s; return s;
  };
  P.deposit = function (w) {
    const site = w._dropTarget;
    if (!w.carrying && postEnforced(this, w) && postAlive(this, site) && w.cargo > 0 && w.cargoType === BUILDINGS[site.kind].post) {
      const amt = Math.min(w.cargo, Math.max(0, POSTO.cap - (site.stored || 0)));
      if (amt > 0) {
        site.stored = (site.stored || 0) + amt; w.cargo -= amt;
        if(typeof architectureOf === "function") architectureOf(this).bus.emit("recurso.recebido-no-posto", {type:w.cargoType,amount:amt,team:w.team??this.team??null});
        this.effect(w.x, w.y, "+" + Math.round(amt), RESOURCE[w.cargoType].color, 40);
        this.sound(w.cargoType === "madeira" ? "woodDeposit" : "deposit", w.x, w.y, "w" + w.id);
      }
      if (w.cargo > 1e-6) { w.state = "posto_cheio"; w._waitPost = site; return; }
      w.cargo = 0; w.cargoType = null; w._waitPost = null;
      return deposit.call(this, w); // sem carga: volta a coletar como sempre
    }
    return deposit.call(this, w);
  };
  // ---------- chegadas dos carregadores ----------
  const arrive = P.arriveCustom;
  P.arriveCustom = function (w, action) {
    const t = w.transport;
    if (action === "transporte-buscar" && t) {
      const post = t.post;
      if (postAlive(this, post)) {
        const amt = Math.min(t.share, post.stored || 0); post.stored = (post.stored || 0) - amt;
        if (w.cargoType !== t.type) { w.cargo = 0; w.cargoType = t.type; }
        w.cargo += amt; w.carrying = true; t.phase = "levar";
        if (this.walk(w, this.around(this.hall.x, this.hall.y, HALL_SIZE), "transporte-levar")) { w.state = "entregando"; return true; }
      }
      endTransport(this, w); return true;
    }
    if (action === "transporte-levar" && t) {
      const type = w.cargoType, amount = this.creditDelivery(w, type);
      if (amount > 0) {
        this.total[type] += amount; this.deliveries.push({ time: this.time, type, amount });
        if (typeof architectureOf === "function") architectureOf(this).bus.emit("recurso.entregue", { id: w.id, type, amount, team: w.team ?? null });
        this.effect(w.x, w.y, "+" + Math.round(amount), RESOURCE[type].color, 48);
        this.sound(type === "ouro" ? "coin" : type === "madeira" ? "woodDeposit" : "deposit", w.x, w.y, "w" + w.id);
      }
      w.cargo -= amount;
      if (w.cargo > 1e-6) { w.transport = null; w.task = null; w.target = null; w.state = "armazem_cheio"; finishGroup(t); return true; }
      w.cargo = 0; w.cargoType = null; w.carrying = false;
      endTransport(this, w); return true;
    }
    return arrive ? arrive.call(this, w, action) : false;
  };
  function finishGroup(t) { t.group.left = t.group.left.filter(c => c.transport && c.transport.group === t.group); if (!t.group.left.length) t.post.transport = null; }
  function endTransport(v, w) {
    const t = w.transport; w.transport = null; w.carrying = w.cargo > 1e-6; w.task = null; w.target = null;
    if (t) finishGroup(t);
    if (t && t.wasWorker && postAlive(v, t.post)) {
      const node = v.nearestResource(t.type, t.post.x + 1, t.post.y + 1, 14);
      if (node && v.gather(w, node)) return;
    }
    // quem foi chamado de outra tarefa de coleta volta para ela
    if (t && t.resume && t.resume.amount > 0 && v.gather(w, t.resume)) return;
    clear.call(v, w);
  }
  // ---------- V91: acabou a árvore/pedra/ouro, o próximo é o mais perto do POSTO ----------
  // (o motor procurava perto do recurso esgotado, e o coletor ia se afastando do posto)
  const nearest = P.nearestResource;
  P.nearestResource = function (type, x, y, range) {
    const post = this._postAnchor;
    if (post && BUILDINGS[post.kind]?.post === type && postAlive(this, post)) {
      const node = nearest.call(this, type, post.x + 1, post.y + 1, 14);
      if (node) return node;
    }
    return nearest.call(this, type, x, y, range);
  };
  // ---------- quem está esperando o posto esvaziar ----------
  P.updateWorker = function (w, dt) {
    const prev = this._postAnchor, half = this._halfLoad, type = w.target?.type;
    this._postAnchor = postEnforced(this, w) && postAlive(this, w.post) ? w.post : null;
    this._halfLoad = Boolean(POSTO.kindOf[type] && postEnforced(this, w) && !w.carrying && !(postAlive(this, w.post) && BUILDINGS[w.post.kind].post === type));
    try { return waiting.call(this, w, dt); } finally { this._postAnchor = prev; this._halfLoad = half; }
  };
  // V92: sem posto, metade da carga
  const carry = P.carryCapacity;
  P.carryCapacity = function (type) { const c = carry.call(this, type); return this._halfLoad && POSTO.kindOf[type] ? Math.round(c * POSTO.semPosto * 100) / 100 : c; };
  function waiting(w, dt) {
    if (w.transport && w.task !== "transportar") { const t = w.transport; w.transport = null; finishGroup(t); }
    if (w.state === "posto_cheio") {
      const site = w._waitPost;
      if (!postAlive(this, site)) { w.state = "ocioso"; w._waitPost = null; if (w.cargo > 0 && this.sendToHall(w, "entregar", true)) return; this.clear(w); return; }
      if ((site.stored || 0) < POSTO.cap - .5) { w._dropTarget = site; this.deposit(w); }
      return;
    }
    return updateWorker.call(this, w, dt);
  }
  P.clear = function (w) {
    if (w.transport) { const t = w.transport; w.transport = null; finishGroup(t); }
    if (w.state === "posto_cheio") w._waitPost = null;
    return clear.call(this, w);
  };
  // ---------- transporte: posto cheio chama 3 carregadores ----------
  function dispatch(v) {
    for (const post of v.buildings) {
      if (!postAlive(v, post) || (post.stored || 0) < POSTO.cap - .5 || post.transport) continue;
      if (post.retryAt && v.time < post.retryAt) continue;
      const type = BUILDINGS[post.kind].post, cx = post.x + 1, cy = post.y + 1;
      const idle = v.workers.filter(w => !w.dead && w.state === "ocioso" && !w.task && !w.transport && postEnforced(v, w) && !(w.cargo > 0 && w.cargoType !== type))
        .sort((a, b) => distanceSq(a.x, a.y, cx, cy) - distanceSq(b.x, b.y, cx, cy));
      const own = v.workers.filter(w => postWorks(w, post))
        .sort((a, b) => distanceSq(a.x, a.y, cx, cy) - distanceSq(b.x, b.y, cx, cy));
      // depois de ociosos e do próprio posto: qualquer aldeão trabalhando (menos obra e outros carregadores)
      const busy = v.workers.filter(w => !w.dead && !w.transport && w.task && w.task !== "construir" && w.state !== "ocioso" && postEnforced(v, w) && !own.includes(w) && !(w.cargo > 0 && w.cargoType !== type))
        .sort((a, b) => distanceSq(a.x, a.y, cx, cy) - distanceSq(b.x, b.y, cx, cy));
      const pick = [...idle, ...own, ...busy].slice(0, POSTO.carriers);
      if (pick.length < POSTO.carriers) {
        if (!post.paused) {
          post.paused = true;
          const msg = POSTO.nome[post.kind] + " cheia (150): faltam aldeões para levar a carga ao Centro (são 3). A produção parou.";
          v.gatherProblem = msg; if (postPlayer(v)) v.onMessage(msg);
        }
        post.retryAt = v.time + POSTO.retry; continue;
      }
      post.paused = false; post.retryAt = 0;
      const group = { post, type, left: [] }, share = (post.stored || 0) / POSTO.carriers;
      for (const c of pick) {
        const wasWorker = c.post === post, resume = !wasWorker && c.task === "coletar" && c.target?.amount > 0 ? c.target : null;
        if (c.state === "posto_cheio") c.state = "ocioso";
        c.transport = { post, type, share, wasWorker, resume, group, phase: "buscar" };
        c.task = "transportar"; c.target = post; c.workSlot = null;
        if (v.walk(c, v.around(post.x, post.y, post.size), "transporte-buscar")) group.left.push(c);
        else { c.transport = null; c.task = null; c.target = null; }
      }
      if (group.left.length) post.transport = group; else post.retryAt = v.time + POSTO.retry;
    }
  }
  Ganchos.camada(Village.prototype, "update", "postos:despacho", update => function (dt) {
    const out = update.call(this, dt);
    if (this.world) return out;
    for (const v of [this, this.rival]) {
      if (!v) continue;
      v._postTick = (v._postTick || 0) + dt;
      if (v._postTick >= .5) { v._postTick = 0; try { dispatch(v); if (!postPlayer(v)) v.planPosts(); } catch (e) { /* nunca trava o jogo */ } }
    }
    return out;
  });
  // ---------- Rival e províncias: constroem o posto que falta ----------
  // a recusa vira uma necessidade lembrada; o posto sai assim que houver recursos
  const AI_MAX = { madeireira: 3, pedreira: 2, mina: 2 };
  P.postNeeded = function (type, node) {
    if (postPlayer(this)) return;
    if (this.buildings.filter(b => b.kind === POSTO.kindOf[type] && !b.dead).length >= AI_MAX[POSTO.kindOf[type]]) return;
    const need = this._postNeed || (this._postNeed = {});
    need[type] = { x: node.x, y: node.y, until: this.time + 90 };
  };
  P.planPosts = function () {
    // posto parado (cheio, sem 3 para carregar): a IA tira gente de outra tarefa até ter 3 no posto
    for (const post of this.buildings) {
      if (!post.paused || !postAlive(this, post)) continue;
      const type = BUILDINGS[post.kind].post, have = postWorkers(this, post).length, cx = post.x + 1, cy = post.y + 1;
      const extra = this.workers.filter(w => !w.dead && postEnforced(this, w) && !w.transport && w.task !== "construir" && !(w.task === "coletar" && POSTO.kindOf[w.target?.type]) && w.state !== "posto_cheio")
        .sort((a, b) => distanceSq(a.x, a.y, cx, cy) - distanceSq(b.x, b.y, cx, cy));
      const node = this.nearestResource(type, cx, cy, 14);
      for (const w of extra.slice(0, Math.max(0, POSTO.carriers - have))) { w.post = post; if (node) this.gather(w, node); }
      post.retryAt = 0;
    }
    const need = this._postNeed; if (!need) return;
    for (const type of Object.keys(need)) {
      const n = need[type], kind = POSTO.kindOf[type];
      if (this.time > n.until) { delete need[type]; continue; }
      const site = this.buildings.find(b => b.kind === kind && !b.done && !b.dead);
      const builder = () => this.workers.filter(w => !w.dead && postEnforced(this, w) && !w.transport && w.task !== "construir" && !(w.task === "coletar" && POSTO.kindOf[w.target?.type]))
        .sort((a, b) => (a.state === "ocioso" ? 0 : 1) - (b.state === "ocioso" ? 0 : 1) || distanceSq(a.x, a.y, n.x, n.y) - distanceSq(b.x, b.y, n.x, n.y))[0];
      // conta também quem ainda está a caminho da obra (senão manda gente nova a cada meio segundo)
      if (site) { if (this.workers.filter(w => !w.dead && w.task === "construir" && w.target === site).length < 2) { const w = builder(); if (w) this.sendToBuild(w, site); } continue; }
      if (!this.canPay(BUILDINGS[kind].cost) || this.buildRequirement?.(kind)) continue;
      let best = null, bd = Infinity;
      for (let r = 2; r <= 6 && !best; r++) for (let y = n.y - r; y <= n.y + r; y++) for (let x = n.x - r; x <= n.x + r; x++) {
        if (!inside(x, y) || !inside(x + 1, y + 1) || this.placementProblem(x, y, 2, kind)) continue;
        const d = distanceSq(x + 1, y + 1, n.x, n.y); if (d < bd) { bd = d; best = [x, y]; }
      }
      if (!best) { delete need[type]; continue; }
      const w = builder(), b = this.placeBuilding(kind, best[0], best[1], w ? [w] : []);
      if (typeof b === "object" && b) { if (w) this.sendToBuild(w, b); delete need[type]; }
    }
  };
})();


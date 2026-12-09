"use strict";
// =========================================================
// V42 — COORDENAÇÃO: Tesoureiro, coleta e campanhas (entrega 3 do plano)
// 1. PREVISÃO DO TESOUREIRO — por recurso da Fortaleza:
//      livre (estoque − cofre), nas mãos (carga dos aldeões da capital),
//      em carroças rumo à capital, e renda medida nas entregas.
//    A produção prevista NÃO conta de novo o que já está nas mãos:
//      previsto(H) = livre + carroças + max(nas mãos, renda × H).
//    eta(custo) responde "dá para pagar agora ou em quanto tempo?".
//    O crédito só é pedido para o que não chega em 90 s pela previsão,
//    descontando empréstimos já a caminho. Carroça perdida sai da previsão
//    (a lista de carroças é lida na hora).
// 2. ORDENS DE COLETA COM TEMPO PARA PRODUZIR — o assistente de economia
//    registra para onde mandou cada aldeão e não o remaneja antes de um
//    ciclo de entrega (60 s), salvo fonte esgotada ou aldeão parado.
// 3. COLETA DA CAMPANHA COORDENADA — a cada 15 s a campanha mede o próprio
//    ritmo (caixa por segundo), calcula a renda de um coletor naquela fonte
//    (mesma conta do planejador: carga ÷ (coleta + ida e volta)) e decide:
//      • no prazo → segue;
//      • atrasada e a capital tem folga → REFORÇA (mais coletores);
//      • atrasada sem folga, mas o caixa já paga uma tropa útil (60% da
//        meta) → MARCHA COM O QUE DÁ (meta ajustada ao que foi pago);
//      • atrasada e sem tropa útil → espera o prazo (registra o motivo).
// Tudo fica no diagnóstico (dossier.diagnostico()).
// =========================================================
const COORD = { every: 15, credit: 90, orderCycle: 60, march: .6, minHome: 14, extraMax: 6 };

(() => {
  // ---------- Carroças: o que está a caminho de cada destino ----------
  CaravanService.prototype.inTransit = function (dest = "capital") {
    const out = qty();
    for (const c of this.list) if (c.to === dest && !c.carrier?.dead) for (const [k, v] of Object.entries(c.load)) out[k] += v;
    return out;
  };

  // ---------- 1. Previsão do Tesoureiro ----------
  const T = RivalTreasuryAssistant.prototype;
  T.inHands = function (k) {
    const b = this.engine.base;
    return b.workers.reduce((n, a) => n + (!a.dead && !a.province && !a.caravan && !a.campaignCargo && !a.campaign && a.cargoType === k ? a.cargo || 0 : 0), 0);
  };
  T.outlook = function (k, H = COORD.credit) {
    const G = this.engine.governors, free = this.free[k] ?? 0;
    // V45: com o Estrategista, só as carroças que chegam no horizonte (com espaço no armazém e tempo aprendido).
    const carts = this.cartsProvider ? (this.cartsProvider(Math.max(H, 45))[k] || 0) : G ? G.caravans.inTransit("capital")[k] : 0;
    const hands = this.inHands(k), rate = Math.max(0, this.income[k] || 0);
    return { livre: free, nasMaos: hands, carrocas: carts, renda: rate, previsto: free + carts + Math.max(hands, rate * H) };
  };
  // Tempo até pagar o custo (0 = já paga; Infinity = sem renda).
  T.eta = function (cost) {
    let worst = 0;
    for (const [k, v] of Object.entries(cost || {})) {
      const o = this.outlook(k, 0), have = o.livre + o.carrocas + o.nasMaos;
      if (have >= v) continue;
      worst = Math.max(worst, o.renda > 1e-3 ? (v - have) / o.renda : Infinity);
    }
    return worst;
  };
  const creditNeed = T.creditNeed;
  T.creditNeed = function (lack) {
    const D = this.engine.dossier, pend = qty();
    for (const L of D?.loans || []) if (!L.paid && !L.failed && L.receivedAt === undefined) pend[L.type] += L.amount;
    const out = {}, why = {};
    for (const [k, v] of Object.entries(lack)) {
      const o = this.outlook(k), short = v - (o.previsto - o.livre) - pend[k];   // o que a previsão não cobre em 90 s
      if (short > 0) { out[k] = Math.ceil(short); why[k] = "pedir " + Math.ceil(short); }
      else why[k] = "esperar (" + Math.round(o.nasMaos) + " nas mãos, " + Math.round(o.carrocas) + " em carroças, " + o.renda.toFixed(2) + "/s)";
    }
    this.decision = { at: Math.round(this.engine.world.time), lack: { ...lack }, decisao: why };
    void creditNeed;
    return out;
  };
  const review = T.review;
  T.review = function () {
    review.call(this);
    this.view = Object.fromEntries(TYPES.map(k => { const o = this.outlook(k); return [k, { livre: Math.round(o.livre), nasMaos: Math.round(o.nasMaos), carrocas: Math.round(o.carrocas), renda: +o.renda.toFixed(2), em90s: Math.round(o.previsto) }]; }));
    const inv = this.engine.dossier?.policy.investment;
    this.investEta = inv ? this.eta(inv.cost) : null;
  };

  // ---------- 2. Ordens de coleta com tempo para produzir ----------
  const E = RivalEconomyAssistant.prototype;
  const help = E.help;
  E.help = function (treasury) {
    const { base, world } = this.engine, t = world.time;
    // Quem recebeu ordem há menos de um ciclo fica fora da lista de doadores (salvo parado ou fonte esgotada).
    const locked = base.workers.filter(a => a.econOrderAt !== undefined && t - a.econOrderAt < COORD.orderCycle && a.state !== "ocioso" && a.target?.amount > 0);
    const saved = locked.map(a => [a, a.prospecting]);
    for (const a of locked) a.prospecting = true;          // a lista de candidatos ignora "prospecting"
    const before = new Map(base.workers.map(a => [a, a.target]));
    try { help.call(this, treasury); }
    finally { for (const [a, p] of saved) a.prospecting = p; }
    for (const a of base.workers) if (before.has(a) && before.get(a) !== a.target && a.task === "coletar") { a.econOrderAt = t; a.econOrderType = a.target?.type; }
  };

  // ---------- 3. Coleta da campanha coordenada ----------
  const D = Dossier.prototype;
  D.sourceTrip = function (f) {
    const b = this.base, drop = f.camp?.isBuilding && !f.camp.dead ? f.camp : b.dropSiteFor({ x: f.region.x, y: f.region.y, cargoType: f.type });
    return Math.hypot(drop.x + (drop.size || HALL_SIZE) / 2 - f.region.x, drop.y + (drop.size || HALL_SIZE) / 2 - f.region.y);
  };
  D.perCollector = function (f) {
    const rate = RESOURCE[f.type].rate, cap = this.base.carryCapacity(f.type);
    return cap / (cap / rate + 2 * this.sourceTrip(f) / WORKER.speed);
  };
  D.coordinate = function (c) {
    const w = this.world, t = w.time, b = this.base;
    const k = c.coord || (c.coord = { at: t, got: {}, rate: {}, log: [] });
    if (t - k.at < COORD.every) return;
    const dt = t - k.at; k.at = t;
    const left = Math.max(1, DOSSIE.collectTimeout - (t - c.since));
    let late = [], eta = 0;
    for (const f of c.fontes) {
      const got = (c.fund[f.type] || 0) + this.spentOn(c, f.type), prev = k.got[f.type] ?? got;
      const measured = Math.max(0, got - prev) / dt;
      k.rate[f.type] = k.rate[f.type] === undefined ? measured : k.rate[f.type] * .5 + measured * .5;
      k.got[f.type] = got;
      const remaining = Math.max(0, f.quota - got);
      if (!remaining || this.left(f.region) < 100) continue;
      const ws = b.workers.filter(a => a.campaign === c && a.campaignType === f.type && !a.dead).length;
      const per = this.perCollector(f), rate = Math.max(k.rate[f.type], ws * per * .5);
      const e = rate > 1e-3 ? remaining / rate : Infinity;
      eta = Math.max(eta, e);
      // Margem (histerese): só vira "atrasada" com 10% de folga, e só volta ao prazo com 10% de sobra.
      const wasLate = k.late?.has(f.type), isLate = wasLate ? e > left * .9 : e > left * 1.1;
      if (isLate) late.push({ f, remaining, need: Math.ceil(remaining / (per * left)), ws });
    }
    k.eta = eta; k.left = left; k.late = new Set(late.map(x => x.f.type));
    let decision = "no prazo";
    if (late.length) {
      const capital = b.workers.filter(a => !a.dead && !a.province && !a.caravan && !a.prospecting && !a.campaign).length;
      const extra = late.reduce((n, x) => n + Math.max(0, x.need - x.ws), 0);
      const affordable = this.affordableUnits(c);
      if (capital > COORD.minHome && (c.extraWorkers || 0) < COORD.extraMax && extra > 0) {
        c.extraWorkers = Math.min(COORD.extraMax, (c.extraWorkers || 0) + Math.min(3, extra));
        c.shareBoost = Math.min(.2, (c.shareBoost || 0) + .05);
        decision = "reforçar coleta (+" + c.extraWorkers + " coletores; capital com " + capital + " aldeões)";
      } else if (affordable >= Math.max(3, c.meta * COORD.march)) {
        const meta = c.meta;
        c.meta = affordable;
        decision = "marchar com o que dá (" + affordable + " de " + meta + " soldados pagos)";
        this.releaseWorkers(c); c.state = "recrutar"; c.since = t;
      } else decision = "atrasada sem folga: segue até o prazo (" + affordable + " soldados pagáveis)";
    }
    if (decision !== k.decision) { k.decision = decision; k.log.push({ t: Math.round(t), decisao: decision, eta: Number.isFinite(eta) ? Math.round(eta) : null, prazo: Math.round(left) }); if (k.log.length > 20) k.log.shift(); }
  };
  // Soldados que o caixa já pagou (nascidos + na fila) + o que o caixa atual ainda compra.
  D.affordableUnits = function (c) {
    const fund = { ...c.fund };
    let n = this.campaignUnits(c) + this.orders(c).reduce((s, o) => s + SQUADS[o.key].count, 0);
    for (let guard = 0; guard < 40; guard++) {
      const key = c.order.find(k => Object.entries(SQUADS[k].cost).every(([r, v]) => fund[r] >= v));
      if (!key) break;
      for (const [r, v] of Object.entries(SQUADS[key].cost)) fund[r] -= v;
      n += SQUADS[key].count;
    }
    return n;
  };
  const tendCampaign = D.tendCampaign;
  D.tendCampaign = function (c) {
    if (c.state === "coletar" && c.guard && !c.guard.dead) this.coordinate(c);
    if (c.state === "fechada" || !this.campaigns.includes(c)) return;
    return tendCampaign.call(this, c);
  };

  // ---------- Resumo ----------
  const summary = RivalStaff.prototype.summary;
  RivalStaff.prototype.summary = function () {
    const s = summary.call(this);
    s.previsao = this.treasury.view; s.decisaoCredito = this.treasury.decision; s.investimentoEm = this.treasury.investEta;
    return s;
  };
})();

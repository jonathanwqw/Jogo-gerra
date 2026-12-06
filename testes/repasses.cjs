"use strict";
const {boot} = require("./interface.cjs");
boot().run(`(() => {
  const v = village, r = v.rival, p = v.ai.politics, d = p.dossier;
  const office = p.governors, service = office.caravans;
  const warehouse = r.level.storage;

  // A primeira parte da carga vem de antes da atribuição à campanha.
  const worker = r.workers[0], campaign = { id: 90, state: "coletar", fund: qty(), fontes: [], squads: new Set(), spent: 0 };
  const node = [...r.nodes.values()].find(n => n.type === "madeira");
  campaign.fontes.push({type: "madeira", region: {nodes: [node]}});
  worker.campaign = campaign;
  worker.cargo = 2;
  worker.cargoType = "madeira";
  worker.task = "coletar";
  worker.target = node;
  worker.state = "coletando";
  r.updateWorker(worker, 1);
  const gathered = worker.cargo - 2;
  assert(gathered > 0 && worker.campaignCargo?.amount > 0, "somente a madeira extraída na fonte foi identificada");
  r.stock.madeira = warehouse;
  r.deposit(worker);
  assert(Math.abs(campaign.fund.madeira - gathered) < 1e-7);
  assert.equal(r.stock.madeira, warehouse);
  assert(Math.abs(worker.cargo - 2) < 1e-7);
  r.stock.madeira -= 2;
  r.deposit(worker);
  assert.equal(r.stock.madeira, warehouse);

  const governor = {
    name: "Teste", core: [r.hall.x + 12, r.hall.y], t: {}, stats: {lostCaravans: 0, colonists: 0}, province: {name: "Vila"},
    bank: {comida: 100, madeira: 200, ouro: 100, pedra: 200},
    surplus() { return this.bank; },
    credit(k, amount) { this.bank[k] += amount; },
    workers() { return r.workers.filter(a => a.province === this.t && !a.dead); },
    squads() { return []; }
  };
  office.list.push(governor);
  worker.campaign = null;
  worker.province = governor.t;
  worker.cargo = 3;
  worker.cargoType = "madeira";
  worker.task = null;
  const wood = governor.bank.madeira;
  r.deposit(worker);
  assert.equal(governor.bank.madeira, wood + 3, "vila recebe com depósito da capital cheio");

  r.hall.level = 5;
  r.hall.upgrading = false;
  r.stock.comida = 500;
  const hall = r.hall;
  assert(r.train(), "treino comum na frente da fila");
  const food = r.stock.comida;
  office.deliver({type: "PEDIDO_COLONOS", governador: governor.name});
  assert.equal(hall.queue, 2);
  assert.equal(r.stock.comida, food);
  assert.equal(governor.bank.comida, 100-r.trainingCost().comida);
  let prev = r.workers.length;
  hall.training = WORKER.time;
  r.update(.05);
  assert.equal(r.workers.length, prev + 1);
  assert(!r.workers.at(-1).province, "aldeão comum nasce antes do colono");
  r.cancelTrain();
  assert.equal(governor.bank.comida, 100, "cancelamento devolve à vila");
  assert.equal(r.stock.comida, food);

  const site = {done: true, kind: "quartel", x: r.hall.x + 5, y: r.hall.y, size: 3, queue: [], training: 0};
  r.buildings.push(site);
  r.stock.madeira = 600;
  r.stock.comida = 600;
  assert.equal(r.trainSquad(site, "dardeiros"), null);
  const capital = {...r.stock};
  campaign.fund.madeira = 400;
  campaign.fund.comida = 400;
  campaign.received = {...campaign.fund};
  campaign.order = ["dardeiros"]; campaign.meta = 5;
  // A primeira ordem pode consumir todas as vagas que a campanha precisa.
  for (let i = 0; i < 3; i++) r.buildings.push({ done: true, kind: "casa", x: 1, y: 1, size: 2 });
  d.campaigns.push(campaign);
  d.recruit(campaign);
  assert.equal(site.queue.length, 2);
  assert.deepEqual(r.stock, capital);
  assert.equal(d.campaignUnits(campaign), 0, "treino enfileirado não conta como soldado");
  const forceSpawn = () => { site.training = 999; r.updateBarracks(.05); return r.squads.at(-1); };
  assert(!forceSpawn().campaign, "ordem comum não recebe o vínculo da campanha");
  assert.equal(forceSpawn().campaign, campaign, "pedido pago pela campanha nasce ligado à campanha");
  assert.equal(p.staff.auditor.check().length, 0);
  campaign.fund.ouro = -1;
  assert(p.staff.auditor.check().some(i => i.includes("ouro")));
  campaign.fund.ouro = 0;

  campaign.meta = 10;
  d.recruit(campaign);
  assert.equal(site.queue.length, 1);
  const fundBefore = campaign.fund.madeira;
  const refund = site.queue[0].cost.madeira;
  r.removeBuilding(site);
  assert.equal(campaign.fund.madeira, fundBefore + refund);
  assert.deepEqual(r.stock, capital, "demolição não devolve recurso de campanha à capital");

  const blocked = {...campaign, id: 91, fund: {...campaign.fund}, squads: new Set(), state: "dominar", since: v.time - DOSSIE.guardWait - 1, guard: null};
  const original = d.A.freeSquads;
  d.A.freeSquads = () => [];
  d.campaigns.push(blocked);
  r.stock.madeira = r.level.storage;
  const leftInFund = blocked.fund.madeira;
  d.tendCampaign(blocked);
  d.A.freeSquads = original;
  assert.equal(blocked.how, "sem guarnição");
  assert.equal(d.returns.madeira, leftInFund, "saldo aguarda espaço quando a campanha fecha");
  r.stock.madeira -= leftInFund;
  d.creditReturns();
  assert.equal(d.returns.madeira, 0);
  assert.equal(r.stock.madeira, r.level.storage);

  worker.trip = null;
  const loanBefore = r.stock.ouro;
  assert(d.borrow({ouro: 90}, "obra"), "empréstimo enviado");
  assert.equal(d.loans[0].receivedAt, undefined);
  assert.equal(r.stock.ouro, loanBefore);
  const loan = service.list.find(c => c.kind === "EMPRESTIMO");
  loan.carrier.x = 5; loan.carrier.y = 5;
  v.time += GOVERNORS.caravanTimeout + 1;
  service.update();
  assert(loan.returning, "carroça atrasada retorna por estrada");
  assert.equal(r.stock.ouro, loanBefore, "carroça atrasada não credita à distância");
  assert.equal(d.loans[0].receivedAt, undefined);
  service.arrive(loan);
  assert(d.loans[0].failed, "carroça retornada não cria dívida");
  assert.equal(governor.bank.ouro, 100);

  assert(d.borrow({ouro: 90}, "obra novamente"));
  const delivered = service.list.find(c => c.kind === "EMPRESTIMO");
  const obligation = d.loans.at(-1);
  r.stock.ouro = r.level.storage;
  assert.equal(service.arrive(delivered), false, "depósito cheio preserva carga na carroça");
  r.stock.ouro -= 100;
  assert(service.arrive(delivered));
  assert.equal(obligation.receivedAt, v.time);
  assert.equal(service.arrive(delivered), false, "chegada repetida não credita duas vezes");
  v.time += DOSSIE.loanAfter;
  d.repayLoans();
  const payment = service.list.find(c => c.kind === "PAGAMENTO");
  assert(payment && obligation.repaying && !obligation.paid, "enviar pagamento ainda não quita");
  service.arrive(payment);
  assert(obligation.paid && !obligation.repaying, "entrega efetiva quita a dívida");
  const donor = r.workers.find(a => !a.province && !a.caravan && !a.trip);
  assert(donor);
  donor.cargo = 0; donor.cargoType = null; donor.campaign = null; r.clear(donor);
  d.policy.investment = {id: "quartel", cost: {madeira: 900}};
  r.stock.madeira = 200;
  p.staff.treasury.deposited.madeira = 100;
  p.staff.treasury.review();
  assert(p.staff.treasury.income.madeira > 0 && p.staff.treasury.lack.madeira === 700);
  { // V89: coleta de madeira exige madeireira com vaga
    const t = r.nearestResource("madeira", donor.x, donor.y); r.stock.madeira += 90;
    let sp = null; for (let k = 2; k < 9 && !sp; k++) for (let yy = t.y - k; yy <= t.y + k && !sp; yy++) for (let xx = t.x - k; xx <= t.x + k; xx++) if (!r.placementProblem(xx, yy, 2, "madeireira")) { sp = [xx, yy]; break; }
    const cp = r.canPay; r.canPay = () => true; const mb = r.placeBuilding("madeireira", sp[0], sp[1], [], true); r.canPay = cp; assert.equal(typeof mb, "object", "madeireira do teste: " + mb + " " + JSON.stringify(r.stock)); r.completeHouse(mb); r.stock.madeira = 200;
  }
  const beforeHelp = p.staff.economy.assigned;
  p.staff.economy.help(p.staff.treasury);
  assert.equal(p.staff.economy.assigned, beforeHelp + 1, "assistente deu ordem real de coleta");
  assert(p.staff.treasury.creditNeed({madeira: .001}).madeira === undefined, "renda esperada evita empréstimo desnecessário");
  p.model.estimate ||= {t: v.time};
  p.model.forecast ||= {armyPower: 10, horizon: 480};
  p.budget();
  assert.equal(Object.values(p.treasury).reduce((a, b) => a + b, 0),
    Math.floor(Object.values(r.stock).reduce((a, b) => a + b, 0)), "envelopes somam o orçamento disponível");
  console.log("REPASSES V38 OK");
})()`);

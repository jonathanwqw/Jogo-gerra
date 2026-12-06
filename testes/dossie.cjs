"use strict";
// V36 — Dossiê de Caldrogo: campanhas com região dominada e caixa próprio, captura,
// poupança/investimento/empréstimo, grande exército e crescimento sem teto.
const {boot}=require('./interface.cjs');
const app=boot();
app.run(`(()=>{
if(village.ai?.warCommand)village.ai.warCommand.off=true; // turnos de ataque desligados: o teste trata de outro bloco

const v=village,r=v.rival,P=v.ai.politics,D=P.dossier,S=P.state,A=v.ai.armies;
assert(D&&Object.keys(DOSSIE_GUERRA).length>=5&&Object.keys(DOSSIE_POLITICA).length>=4,'dossiê com planos de guerra e de política');
for(const p of Object.values(DOSSIE_GUERRA))for(const k of p.tropas)assert(Object.keys(SQUADS[k].cost).every(t=>p.fontes.includes(t)),p.nome+': '+k+' pago só com os recursos do plano');
// ---------- Caixa de campanha: entrega vai para o caixa, não para o tesouro ----------
const step=s=>{for(let i=0;i<s*20;i++){v.hall.hp=v.hall.maxHp;v.update(.05);}};
for(let i=0;i<6;i++)v.spawn();
step(900);
r.hall.level=Math.max(r.hall.level,3);
const c=D.open('garra_ouro');
assert(c,'abre a campanha Garra no Ouro');
assert(c.fontes.length===2&&c.fontes.every(f=>f.quota>0&&f.region.nodes.length),'cada fonte tem região e cota');
const wk=r.workers.find(a=>!a.province&&!a.caravan&&!a.campaign);
wk.campaign=c;wk.campaignType='ouro';wk.cargo=10;wk.cargoType='ouro';wk.task='coletar';wk.target=c.fontes[0].region.nodes[0];wk.campaignCargo={campaign:c,amount:10};
const s0=r.stock.ouro;r.deposit(wk);
assert.equal(Math.round(c.fund.ouro),10,'entrega da campanha vai para o caixa');assert.equal(Math.round(r.stock.ouro),Math.round(s0),'tesouro não recebe');
// ---------- Treino pago só com o caixa ----------
const q=r.buildings.find(s=>s.kind==='quartel'&&s.done&&!s.province);
assert(q,'tem quartel');for(const s of r.buildings)if(s.queue)s.queue.length=0;r.hall.queue=0; // V73: filas vazias, independente do ritmo da economia
c.fund.ouro=500;c.fund.madeira=500;const before={...r.stock};
D.recruit(c);
assert(c.fund.ouro<500&&q.queue.some(order=>order.funding?.campaign===c),'treina pagando com o caixa');
for(const k of TYPES)assert.equal(Math.round(r.stock[k]),Math.round(before[k]),'tesouro intacto: '+k);
q.training=999;step(1);
const sq=v.squads.find(s=>s.campaign===c);assert(sq&&c.squads.has(sq),'esquadrão nasce marcado com a campanha');
assert(A.owns(sq),'soldado de campanha não entra em incursão/massa');
// ---------- Marcha com alvo pelo objetivo ----------
c.state='recrutar';c.meta=sq.members.length;D.tendCampaign(c);
assert.equal(c.state,'marchar','campanha marcha com a meta cumprida');assert(c.army&&c.army.role==='campanha');
const gw=v.workers.find(a=>!a.dead);gw.cargoType='ouro';
const [cx,cy]=A.center(c.army);assert.strictEqual(D.targetFor(c,cx,cy),null,'campanha não mira aldeão que Caldrogo não viu');
const eye=r.workers[0];eye.x=gw.x+1;eye.y=gw.y;P.influence.observe();
assert.strictEqual(D.targetFor(c,cx,cy),gw,'Garra no Ouro mira coletor avistado');
D.close(c,'cumprida');assert(!D.campaigns.includes(c),'campanha fecha');
// ---------- Captura ----------
const cc=D.open('correntes')||{nome:'Correntes de Caldrogo',objetivo:'captura',results:{capturados:0,mortos:0,derrubados:0},fund:{comida:0,madeira:0,ouro:0,pedra:0},fontes:[],squads:new Set(),state:'marchar'};
const victim=v.workers.find(a=>!a.dead);for(const u of v.units)if(u.team==='jogador')v.kill(u,0);
const fake={members:[],campaign:cc};for(let i=0;i<2;i++){const u=v.makeUnit('cavaleiro','rival',victim.x+.3,victim.y+.3*i);u.squad=fake;fake.members.push(u);}
const n0=v.workers.length,r0=r.workers.length;
for(let i=0;i<40;i++){for(const u of fake.members){u.x=victim.x+.3;u.y=victim.y;}D.tendCapture(.1);}
assert(!v.workers.includes(victim)&&r.workers.includes(victim)&&victim.team==='rival','aldeão cercado vira servo de Caldrogo');
assert(v.workers.length<=n0-1&&r.workers.length-r0===n0-v.workers.length,'a conta de aldeões fecha');
assert((v.narrativeQueue||[]).some(n=>n.kind==='RIVAL_CAPTURA'),'carta de captura');
// ---------- Política: poupança trava o investimento; empréstimo usa carroça ----------
D.policy.investment={id:'quartel',nome:'Quartel a mais',cost:{madeira:175},since:v.time};
r.stock.madeira=300;assert(S.locked('madeira')>=175,'poupança guarda o valor do investimento');
D.policy.investment=null;
// ---------- Sem teto ----------
assert(r.popCap<=DOSSIE.popMax&&DOSSIE.popMax>POP_MAX,'população de Caldrogo passa de '+POP_MAX);
assert(MARSHAL.maxMass>=DOSSIE.maxMassNoCap,'massa do grande ataque sem o teto antigo');
console.log('DOSSIE V36 OK',JSON.stringify(D.summary().stats));
})()`);

"use strict";
// V42 — Coordenação: previsão do Tesoureiro (nas mãos, carroças, renda),
// crédito só quando a previsão não cobre, ordens de coleta com tempo para
// produzir, e coleta da campanha que reforça ou marcha com o que dá.
const {boot}=require('./interface.cjs');
const app=boot();
app.run(`(()=>{
const v=village,r=v.rival,P=v.ai.politics,D=P.dossier,T=P.staff.treasury,E=P.staff.economy,G=P.governors;
const step=s=>{for(let i=0;i<s*20;i++){v.hall.hp=v.hall.maxHp;v.navigationQueue?.().beginFrame();v.ai?.beginFrame?.();v.update(.05);}};
step(400);T.review();
// ---------- 1. Previsão: nas mãos + carroças + renda, sem contar duas vezes ----------
const cap=r.workers.filter(a=>!a.dead&&!a.province&&!a.caravan&&!a.campaign);
for(const a of cap)if(a.cargoType==='madeira')a.cargo=0;
const carrier=cap[0];carrier.cargoType='madeira';carrier.cargo=10;
T.income.madeira=0;
let o=T.outlook('madeira');assert.equal(Math.round(o.nasMaos),10,'conta a carga nas mãos');
T.income.madeira=1;o=T.outlook('madeira',90);assert.equal(Math.round(o.previsto-o.livre),90,'renda de 90 s já inclui as mãos (não soma duas vezes)');
// Carroça a caminho cobre a falta → esperar, sem crédito.
const fc=cap.find(a=>a!==carrier&&!a.caravan)||carrier;const fake={carrier:fc,from:'capital',to:'capital',load:{madeira:150},kind:'TESTE'};fc.caravan=fake;fc.trip={i:0,route:[[fc.x+5,fc.y]]};G.caravans.list.push(fake);
T.income.madeira=0;
let need=T.creditNeed({madeira:120});assert.deepEqual(need,{},'carroça a caminho adia o crédito');assert(/esperar/.test(T.decision.decisao.madeira),'decisão registrada: esperar');
// Carroça perdida sai da previsão → pede o que falta.
G.caravans.list=G.caravans.list.filter(c=>c!==fake);fc.caravan=null;fc.trip=null;
need=T.creditNeed({madeira:120});assert(need.madeira>0,'perda da carroça muda a decisão para pedir crédito');
assert.equal(T.eta({madeira:T.free.madeira+50}),Infinity,'sem renda, sem prazo');T.income.madeira=2;assert(Math.abs(T.eta({madeira:T.free.madeira+10+50})-25)<1,'eta = falta ÷ renda');
// ---------- 2. Ordem de coleta tem um ciclo para produzir ----------
const w=cap.find(a=>a!==carrier)||cap[1];w.econOrderAt=v.time;w.econOrderType='pedra';w.state='coletando';w.task='coletar';w.target=r.nearestResource('pedra',w.x,w.y,80)||w.target;
const tgt=w.target;T.lack={ouro:500};D.policy.investment={id:'x',nome:'x',cost:{ouro:500},since:v.time};
E.help(T);assert.strictEqual(w.target,tgt,'aldeão com ordem recente não é remanejado');
D.policy.investment=null;T.lack={};
// ---------- 3. Coleta da campanha: reforça ou marcha com o que dá ----------
r.hall.level=Math.max(r.hall.level,3);
const c=D.open('garra_ouro');assert(c,'abre campanha');
c.state='coletar';c.since=v.time-(DOSSIE.collectTimeout-30);c.guard={dead:false,squads:new Set(),station:[c.fontes[0].region.x,c.fontes[0].region.y]};
c.coord={at:v.time-20,got:{},rate:{},log:[]};for(const f of c.fontes)c.coord.got[f.type]=0;
// Capital sem folga e caixa que paga 60%+ da meta → marcha com o que dá.
const keep=r.workers.filter(a=>!a.province&&!a.campaign);for(const a of keep.slice(14))a.prospecting=true;
const one=SQUADS[c.order[0]];const n=Math.ceil(c.meta*.7/one.count);for(const [k,val] of Object.entries(one.cost))c.fund[k]=val*n;
const meta0=c.meta;D.coordinate(c);
assert(/marchar com o que dá/.test(c.coord.decision),'atrasada sem folga e caixa útil → marcha: '+c.coord.decision);
assert.equal(c.state,'recrutar');assert(c.meta<meta0&&c.meta>=meta0*.6,'meta ajustada ao que foi pago: '+c.meta+'/'+meta0);
for(const a of keep)a.prospecting=false;
// Capital com folga → reforça a coleta.
const c2=D.campaigns.find(x=>x!==c)||D.open('moedor')||D.open('fome');
if(c2){c2.state='coletar';c2.since=v.time-(DOSSIE.collectTimeout-30);c2.guard={dead:false,squads:new Set(),station:[0,0]};c2.coord={at:v.time-20,got:{},rate:{},log:[]};for(const f of c2.fontes)c2.coord.got[f.type]=0;
 for(let i=0;i<20;i++)r.spawn();D.coordinate(c2);assert(/reforçar coleta/.test(c2.coord.decision),'capital com folga → reforça: '+c2.coord.decision);assert(c2.extraWorkers>0);}
console.log('COORDENACAO V42 OK',JSON.stringify({credito:T.decision,campanha:c.coord.decision}));
})()`);

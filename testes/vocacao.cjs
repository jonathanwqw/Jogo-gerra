"use strict";
// V44 — Vocação das vilas: mineira/madeireira exportam cedo o próprio recurso;
// fronteira faz quartel e atalaia primeiro e retém tributo até a guarnição;
// alerta quando invadida; jazida esgotada troca a vocação.
const {boot}=require('./interface.cjs');
const app=boot();
app.run(`(()=>{
const v=village,r=v.rival,P=v.ai.politics,G=P.governors;
const step=s=>{for(let i=0;i<s*20;i++){v.hall.hp=v.hall.maxHp;v.navigationQueue?.().beginFrame();v.ai?.beginFrame?.();v.update(.05);}};
let g=null;for(let k=0;k<70&&!g;k++){step(30);g=G.list[0];}
assert(g,'uma vila foi fundada');
assert(['mineira','madeireira','fronteira'].includes(g.role),'vila recebe vocação: '+g.role);
// ---------- Mineira: exporta cedo e o próprio recurso vai primeiro ----------
g.role='mineira';g.alertUntil=0;g.t.invadedAt=-999;
const type=g.t.type;for(const k of TYPES)g.bank[k]=GOVERNORS.reserve[k];g.bank[type]+=600;
const before=G.caravans.list.length;g.tributeAt=-999;g.payTribute();
const car=G.caravans.list[G.caravans.list.length-1];
assert(G.caravans.list.length>before&&car.kind==='TRIBUTO','mineira manda tributo');
assert.equal(Object.keys(car.load)[0],type,'recurso da vocação vai primeiro');
assert(Math.abs(car.load[type]-Math.min(GOVERNORS.load,Math.floor(600*.65)))<=1,'mineira exporta 65% da sobra: '+car.load[type]);
assert(g.armyGoal()<GOVERNORS.armyGoal+ (g.extraSoldiers||0),'mineira tem guarnição menor');
// ---------- Fronteira: defesa primeiro, tributo retido ----------
g.role='fronteira';
for(const s of g.buildings())if(['quartel','torre'].includes(s.kind))s.dead=true;
const next=g.nextBuild();const camp=CAMP_FOR[g.t.type];
assert(next===camp||next==='madeireira'||next==='casa'||next==='quartel'||next==='torre','fronteira: posto/casa/quartel/atalaia antes do resto ('+next+')');
if(g.buildings('casa').length&&g.buildings(camp).length&&(type==='madeira'||g.buildings('madeireira').length||!r.nearestResource('madeira',g.core[0],g.core[1],14)))assert.equal(next,'quartel','fronteira faz quartel antes de moinho/fazendas');
for(const s of g.buildings())if(['quartel','torre'].includes(s.kind))s.dead=false;
assert(g.armyGoal()>=GOVERNORS.armyGoal+8,'fronteira tem guarnição maior');
const n0=G.caravans.list.length;g.bank[type]+=600;g.payTribute();
if(g.soldiers()<g.armyGoal())assert.equal(G.caravans.list.length,n0,'fronteira retém tributo até a guarnição completa');
// ---------- Alerta quando invadida ----------
g.role='mineira';g.roleAt=-999;g.t.invadedAt=v.time;g.reviewRole();
assert.equal(g.role,'fronteira','invadida → alerta (fronteira)');assert(/alerta/.test(g.roleWhy));
g.t.invadedAt=-999;g.alertUntil=v.time-1;g.roleAt=-999;g.reviewRole();
assert.notEqual(g.roleWhy,'em alerta: invadida há pouco','alerta passa');
// ---------- Jazida esgotada: vocação pelo novo recurso ----------
g.t.type='madeira';g.roleAt=-999;g.reviewRole();
if(g.role!=='fronteira')assert.equal(g.role,'madeireira','recurso novo → nova vocação');
assert(g.roleLog.length>=2,'mudanças registradas');
const s=G.summary()[0];assert(s.vocacao&&s.metaExercito>0,'resumo mostra vocação');
console.log('VOCACAO V44 OK',JSON.stringify({vocacao:s.vocacao,mudancas:g.roleLog.map(x=>x.para)}));
})()`);

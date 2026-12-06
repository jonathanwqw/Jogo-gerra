"use strict";
// V25 — motor político de Caldrogo: influência, previsão (Lanchester), utilidade,
// províncias, doutrinas, recuo calculado e o roteiro das partidas longas.
const {boot}=require('./interface.cjs');
const app=boot();
app.run(`(()=>{
if(village.ai?.warCommand)village.ai.warCommand.off=true; // turnos de ataque desligados: o teste trata de outro bloco

const v=village,r=v.rival,ai=v.ai,P=ai.politics;
assert(P&&P.influence&&P.model&&P.provinces&&ai.blocks.politica===P,'motor político ligado');
const run=s=>{for(let i=0;i<s*20;i++)v.update(.05);};
run(3);
// ---------- Mapa de influência ----------
P.influence.update();
const I=P.influence;assert(I.at(I.control,r.hall.x+2,r.hall.y+2)>3,'perto da Fortaleza é de Caldrogo');assert(I.at(I.control,v.hall.x+2,v.hall.y+2)<-3,'perto do rei é do rei');
const far=v.makeUnit('espadachim','jogador',v.hall.x+6,v.hall.y+6);P.influence.observe();assert(!I.seen.has(far),'Caldrogo não enxerga tropa longe dele (sem trapaça)');
const near=v.makeUnit('espadachim','jogador',r.hall.x-4,r.hall.y+2);P.influence.observe();assert(I.seen.has(near),'tropa perto da Fortaleza é vista');
near.hp=0;v.kill(near,0);far.hp=0;v.kill(far,0);
// ---------- Lanchester ----------
const mk=(n,type,team)=>Array.from({length:n},()=>({type,hp:UNIT_TYPES[type].hp,team}));
assert(lanchesterRatio(mk(10,'espadachim'),mk(5,'espadachim'))>3.5,'dobro de homens ≈ quatro vezes a força (lei quadrática)');
assert(Math.abs(lanchesterRatio(mk(5,'lanceiro'),mk(5,'lanceiro'))-1)<.01,'iguais empatam');
// ---------- Utilidade ----------
assert.equal(utilityScore([1,0,1]),0,'uma consideração zero veta a opção');
const best=utilityPick([{id:'a',considerations:[.2,.3]},{id:'b',considerations:[.9,.8]}],0);assert.equal(best.id,'b');
// ---------- Previsão e contenção ----------
v.time=600;P.model.update();const f1=P.model.forecast;v.time=1200;P.model.update();const f2=P.model.forecast;
assert(f2.workers>=f1.workers&&f2.armyPower>=f1.armyPower,'previsão cresce com o tempo');
for(const u of [...v.units])if(u.team==='rival'){u.hp=0;v.kill(u,0);}
const c=P.model.containment();assert(c.gap>0&&c.units>0&&c.cost>0,'sem exército, Caldrogo calcula o que falta para deter o rei');
// ---------- Doutrina ----------
P.plan={need:100,mine:20,units:20,cost:4000};P.model.estimate.armyPower=60;P.doctrineAt=-999;P.history=[{id:'crescimento',t:0}];P.doctrine='crescimento';
v.narrativeQueue=[];P.chooseDoctrine();assert(['contencao','guerra','expansao','engano'].includes(P.doctrine)&&P.doctrine!=='guerra','muito atrás do rei: não declara guerra ('+P.doctrine+')');
P.plan={need:30,mine:90,units:0,cost:0};P.model.estimate.armyPower=10;P.doctrineAt=-999;r.hall.level=4;v.time=2000;P.chooseDoctrine();assert.equal(P.doctrine,'guerra','muito à frente: guerra');
assert(v.narrativeQueue.some(n=>n.kind==='RIVAL_DOUTRINA'),'doutrina anunciada');
P.applyWar();assert(ai.attackProfile.raidInterval<=ai.attackProfile._baseRaid,'guerra encurta o intervalo das expedições');
P.plan={need:100,mine:40,units:8,cost:2000};r.workers.length>=12||r.workers.push(...Array.from({length:12},()=>r.spawn()));assert(P.armyFirst(),'em guerra atrás da previsão, tropa antes da melhoria');
// ---------- Tesouro ----------
r.stock.madeira=1000;r.stock.pedra=500;r.stock.ouro=300;r.stock.comida=600;P.budget();
assert(P.treasury.exercito>P.treasury.economia,'guerra: envelope do exército maior');assert(P.canSpend('defesa',{pedra:125,madeira:25}));
// ---------- Províncias ----------
ai.treasurer&&ai.treasurer.known.fill(1);ai.strategy.surveyIn=0;for(const _ of ai.strategy.surveySteps()){}
const X=ai.expansion;X.nextAt=0;X.territories.length=0;v.time=Math.max(v.time,800);P.doctrine='expansao';
for(let i=0;i<4;i++){const g={id:7000+i,key:'lanceiros',name:'L',members:[]};for(let j=0;j<5;j++){const u=v.makeUnit('lanceiro','rival',r.hall.x-6+i,r.hall.y-6+j*.4);u.squad=g;g.members.push(u);}v.squads.push(g);}
ai.governor.posture='expandir';P.influence.update();P.war.phase='recrutar';P.planner.economies().forEach(e=>e.plan());P.planner.propose();assert(P.planner.proposals.length,'agrimensores propõem');X.claim();
const prov=X.territories.find(t=>t.province);assert(prov,'funda uma província escolhida por utilidade');assert(prov.province.name&&prov.garrison,'província com nome e guarnição: '+prov.province.name);
assert(v.narrativeQueue.some(n=>n.kind==='RIVAL_MARCHA_REGIAO'&&n.provincia===prov.province.name));
prov.state='held';r.hall.level=3;r.stock.madeira=1000;r.stock.pedra=600;r.stock.ouro=300;P.budget(); // V89: pedreira/mina custam 20 de ouro
for(const a of r.workers){a.cargo=0;a.task=null;a.state='ocioso';}
for(const s of r.buildings)if(!s.done&&!s.dead)r.completeHouse(s); // V89: postos do planejador já terminados
const dev0=prov.province.dev;for(let k=0;k<4;k++)P.provinces.develop(prov);assert(prov.province.dev>dev0,'o Estado investe e a província sobe de nível: '+prov.province.dev);
// ---------- Recuo calculado (Lanchester na marcha) ----------
const A=ai.armies;const sq={id:7100,key:'arqueiros',name:'A',members:[]};for(let j=0;j<2;j++){const u=v.makeUnit('arqueiro','rival',60,60+j*.5);u.squad=sq;sq.members.push(u);}v.squads.push(sq);
for(let k=0;k<12;k++)v.makeUnit('cavaleiro','jogador',63+k%4*.6,60+Math.floor(k/4)*.6);
for(const a of A.armies)if(a.role==='emboscada')A.dissolve(a);
const exp=A.form([sq],'expedicao',{objective:v.hall});exp.state='marchando';ai.attacking=true;ai.raidSquads=new Set([sq]);
A.clock=0;A.update(.05);assert(exp.dead,'conta ruim: o exército recua');assert(!ai.attacking);assert(v.narrativeQueue.some(n=>n.kind==='RIVAL_RECUO_CALCULADO'),'Caldrogo explica o recuo');
console.log('POLÍTICA: influência honesta / Lanchester / utilidade / previsão e contenção / doutrina por utilidade / tesouro por envelopes / província '+prov.province.name+' nível '+prov.province.dev+' / recuo calculado OK');
})()`);

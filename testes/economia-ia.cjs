"use strict";
// V28 — planejador econômico das bases de Caldrogo, migração, caravanas do plano,
// propostas de vila, mapa sem bandidos e tropas que enxergam feras.
const {boot}=require('./interface.cjs');
const app=boot();
app.run(`(()=>{
const v=village,r=v.rival,ai=v.ai,P=ai.politics,G=P.governors,A=ai.armies,X=ai.expansion,E=P.planner;
assert(E&&E.capital,'planejador econômico ligado');
assert(!v.units.some(u=>u.type==='bandido'||u.type==='saqueador'),'nenhum bandido espalhado pelo mapa');
const run=s=>{for(let i=0;i<s*20;i++)v.update(.05);};
run(3);
const Q=()=>(v.narrativeQueue||[]).map(n=>n.kind);
// ---------- Contas da Fortaleza ----------
r.stock.madeira=50;r.stock.pedra=50;r.stock.ouro=20;r.stock.comida=60;
const cp=E.capital.plan();
for(const k of TYPES){assert(cp.need[k]>0,'precisa de '+k);assert(cp.deficit[k]>=0);}
assert(cp.perWorker.madeira>0&&cp.perWorker.madeira<RESOURCE.madeira.rate,'renda por aldeão desconta a caminhada: '+cp.perWorker.madeira);
assert(cp.required>0&&cp.targets.madeira>0,'quantos aldeões manter na madeira: '+cp.targets.madeira);
// ---------- Vila: o que falta construir vira demanda ----------
const hx=r.hall.x+2,hy=r.hall.y+2;
const node=[...v.nodes.values()].filter(n=>n.type==='madeira'&&n.amount>0&&Math.hypot(n.x-hx,n.y-hy)>22&&Math.hypot(n.x-hx,n.y-hy)<38).sort((a,b)=>Math.hypot(a.x-hx,a.y-hy)-Math.hypot(b.x-hx,b.y-hy))[0];
const nodes=[...v.nodes.values()].filter(n=>n.type==='madeira'&&n.amount>0&&Math.hypot(n.x-node.x,n.y-node.y)<6);
const sq={id:9200,key:'lanceiros',name:'L',members:[]};for(let j=0;j<5;j++){const u=v.makeUnit('lanceiro','rival',node.x+1,node.y+1+j*.3);u.squad=sq;sq.members.push(u);}v.squads.push(sq);
const t={type:'madeira',x:node.x,y:node.y,nodes,amount:2000,dHome:30,dPlayer:150,state:'held',claimedAt:v.time,heldAt:v.time,id:1,province:{name:'Mata Negra',dev:1,quota:4,founded:v.time}};
t.garrison=A.form([sq],'guarnicao',{station:[node.x,node.y],territory:t});X.territories.push(t);
r.hall.level=4;for(let i=0;i<20;i++)r.spawn();r.stock.madeira=900;r.stock.comida=600;
G.clock=0;G.update(.1);const g=G.of(t);assert(g,'vila com governador');
E.economies();const ve=E.of(g);const vp=ve.plan();
assert(vp.need.madeira>=BUILDINGS.madeireira.cost.madeira+HOUSE.cost.madeira,'a vila sabe quanta madeira as obras pedem: '+Math.round(vp.need.madeira));
assert(vp.need.comida>=WORKER.cost*10,'e quanta comida para os colonos que faltam');
assert.equal(vp.perWorker.madeira,0,'sem posto da vila, a madeira dela ainda não rende');
assert(vp.unmet.madeira>0,'falta que só caravana resolve');
// ---------- Caravana do plano: quem sobra manda para quem falta ----------
E.caravanAt=-999;E.capital.plan();const before=G.caravans.list.length;E.ship();
assert(G.caravans.list.length>before&&G.caravans.list.some(c=>c.kind==='PLANO'||c.kind==='SUBSIDIO'),'caravana de madeira para a vila');
// ---------- Com posto pronto, a renda aparece e os alvos mandam ----------
const camp=r.placeBuilding('madeireira',Math.round(node.x)+2,Math.round(node.y)+2,[],true);
if(typeof camp==='object'){camp.province=t;camp.done=true;camp.progress=1;g.bank.madeira=0;const p2=ve.plan();assert(p2.perWorker.madeira>0,'posto pronto: madeira rende na vila');assert(p2.targets.madeira>0,'alvo de lenhadores na vila: '+p2.targets.madeira);
  assert.equal(g.wantedType(),'madeira','ocioso da vila vai para onde falta');}
// ---------- Migração: demanda da vila subiu, a Fortaleza manda gente ----------
for(const a of r.workers)if(!a.province)a.cargo=0;
E.capital.plan();E.capital.last.required=2;ve.last.required=25;ve.last.workers=g.workers().length;E.migrateAt=-999;
const n0=r.workers.filter(a=>a.province===t).length;E.migrate();
assert(r.workers.filter(a=>a.province===t).length>n0,'aldeões da Fortaleza migram para a vila');assert(Q().includes('RIVAL_MIGRACAO'));
// ---------- Propostas de vila (agrimensores) ----------
ai.treasurer&&ai.treasurer.known.fill(1);ai.strategy.surveyIn=0;for(const _ of ai.strategy.surveySteps()){}P.influence.update();E.propose();
assert(E.proposals.length>0,'agrimensores propõem regiões');const pr=E.proposals[0];
assert(pr.amount>=1200&&pr.guard>=5&&pr.score>0,'proposta com quantidade, guarda e nota: '+Math.round(pr.amount)+' / '+pr.guard);
for(let k=1;k<E.proposals.length;k++)assert(E.proposals[k-1].score>=E.proposals[k].score,'ordenadas pela nota');
// fundação usa a proposta e anuncia com números
X.territories.length=0;X.nextAt=0;P.doctrine='expansao';ai.governor.posture='expandir';
for(let i=0;i<4;i++){const s={id:9300+i,key:'espadachins',name:'E',members:[]};for(let j=0;j<5;j++){const u=v.makeUnit('espadachim','rival',hx-6+i,hy-6+j*.4);u.squad=s;s.members.push(u);}v.squads.push(s);}
v.time=Math.max(v.time,900);X.claim();
const ev=(v.narrativeQueue||[]).find(n=>n.kind==='RIVAL_PROPOSTA_VILA');
if(X.territories.some(t=>t.region)){assert(ev&&ev.quantidade>0&&ev.guarda>=5,'Caldrogo anuncia a proposta com números');}
// ---------- Relatório econômico interceptável ----------
E.reportAt=-999;E.report();const rep=G.post.log.find(m=>m.type==='RELATORIO_ECONOMICO');assert(rep,'governador manda relatório econômico');
assert(/aldeões e precisa de/.test(G.post.text(rep)),'texto do relatório com números: '+G.post.text(rep));
// ---------- Tropas enxergam feras no caminho ----------
const wolf=v.makeUnit('lobo','fera',hx-20,hy-20);const near=A.enemiesNear(hx-20,hy-21,5);assert(near.includes(wolf),'feras no caminho são vistas pela tropa da IA');
console.log('ECONOMIA IA: contas da Fortaleza (precisa, renda por aldeão com caminhada, alvos) / vila sabe o que as obras pedem / caravana do plano / posto libera renda / ocioso vai onde falta / migração / propostas dos agrimensores / anúncio com números / relatório interceptável / sem bandidos, feras vistas OK');
})()`);

"use strict";
// V29 — terra e guerra: onde vale conquistar, e o Estado-Maior que poupa,
// recruta, concentra e ataca em massa.
const {boot}=require('./interface.cjs');
const app=boot();
app.run(`(()=>{
const v=village,r=v.rival,ai=v.ai,P=ai.politics,W=P.war,A=ai.armies,G=P.governors,X=ai.expansion;
assert(W&&ai.war===W&&W.reach,'Estado-Maior ligado');
const run=s=>{for(let i=0;i<s*20;i++)v.update(.05);};
run(3);
const Q=()=>(v.narrativeQueue||[]).map(n=>n.kind);
// ---------- Onde o rei alcança por terra ----------
W.reach.update(true);
assert(W.reach.reaches(v.hall.x+5,v.hall.y+2),'o rei alcança a própria aldeia');
const wet=(()=>{const wt=v.water?.wet;if(!wt)return null;for(let i=0;i<wt.length;i++){const x=i%SIZE,y=(i/SIZE)|0;let all=true;for(let dy=-3;dy<=3&&all;dy++)for(let dx=-3;dx<=3&&all;dx++)if(!inside(x+dx,y+dy)||!wt[indexOfTile(x+dx,y+dy)])all=false;if(all)return [x,y];}return null;})();
if(wet)assert(!W.reach.reaches(wet[0],wet[1]),'meio da água: o rei não alcança');
// ---------- Propostas: só longe da Fortaleza, alcançável pelo rei, sem encostar nele ----------
ai.treasurer&&ai.treasurer.known.fill(1);ai.strategy.surveyIn=0;for(const _ of ai.strategy.surveySteps()){}P.influence.update();P.planner.economies().forEach(e=>e.plan());P.planner.propose();
assert(P.planner.proposals.length>0,'há propostas');
for(const p of P.planner.proposals){assert(p.dHome>=LAND.home*LAND.factor,'vila a 2x a área da Fortaleza: '+Math.round(p.dHome));assert(p.dPlayer>=LAND.minPlayer,'não encosta no rei');assert(W.reach.regionReachable(p),'só o que o rei disputa');assert(p.guard>=6&&p.guard<=10,'guarda de fundação do lado do rei (6 a 10)');}
// ---------- Tesouro de guerra ----------
W.phase='poupar';r.hall.level=3;const keep=W.reserve();assert(TYPES.every(k=>!keep[k]),'V46: sem tesouro de guerra trancando recurso');
// V46: o treino não respeita mais um tesouro de guerra (não há recurso trancado).
// ---------- Sem ataques aos pingos ----------
ai.nextRaidAt=0;ai.attacking=false;ai.marshal.clock=0;ai.marshal.update(.1);assert(ai.nextRaidAt>=v.time+29,'ofensiva é do Marechal: nada de expedições pequenas do comandante');
// ---------- Recrutar → concentrar (com excedente das vilas) → atacar ----------
for(const u of [...v.units])if(u.team==='rival'){u.hp=0;v.kill(u,0);}
const hx=r.hall.x+2,hy=r.hall.y+2;
const mk=(x,y,key,type)=>{const s={id:20000+v.squads.length,key,name:key,members:[]};for(let j=0;j<5;j++){const u=v.makeUnit(type,'rival',x+j%3*.5,y+Math.floor(j/3)*.5);u.squad=s;s.members.push(u);}v.squads.push(s);return s;};
const caps=[0,1,2].map(i=>mk(hx-8-i*2,hy-8,'lanceiros','lanceiro'));
// uma vila com 3 esquadrões: guarda 8, o resto vai para a concentração
const node=[...v.nodes.values()].filter(n=>n.amount>0&&Math.hypot(n.x-hx,n.y-hy)>25&&Math.hypot(n.x-hx,n.y-hy)<40)[0];
const t={type:node.type,x:node.x,y:node.y,nodes:[node],amount:2000,dHome:30,dPlayer:140,state:'held',claimedAt:v.time,heldAt:v.time,id:1,province:{name:'Mata Negra',dev:1,quota:4,founded:v.time}};
const vs=[0,1,2].map(i=>mk(node.x+1+i,node.y+1,'espadachins','espadachim'));t.garrison=A.form(vs,'guarnicao',{station:[node.x,node.y],territory:t});X.territories.push(t);
r.stock.madeira=500;G.clock=0;G.update(.1);const g=G.of(t);assert(g&&vs.every(s=>s.province===t),'vila com guarnição própria');
const f=W.forces();assert(f.spare.length>=1&&f.spare.length<=2,'excedente da vila além da guarda de 8: '+f.spare.length);assert.equal(f.units,15+f.spare.length*5,'forças = capital + excedente');
// (as fases agora são do Marechal — testes/marechal.cjs; aqui o ponto de reunião e a marcha do excedente)
W.muster=W.musterPoint();assert(Math.hypot(W.muster[0]-g.core[0],W.muster[1]-g.core[1])<1,'ponto de reunião na vila mais avançada');
W.assemble(W.forces());assert(f.spare.every(x=>x.s.province===null&&x.s.mustered),'excedente da vila deixa a guarnição e marcha para a reunião');
W.setPhase('atacar',{tropas:f.units,meta:16});const wave=f.units;
// ---------- As cartas contam ----------
// cartas removidas do jogo
console.log('GUERRA IA: alcance do rei por terra / vilas a 2x da Fortaleza, do lado do rei / tesouro de guerra / sem ataques aos pingos / excedente das vilas / ponto de reunião avançado / grande ataque com '+wave+' soldados OK');
})()`);

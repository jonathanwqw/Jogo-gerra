"use strict";
// V35 — Plano de Estado de Caldrogo: bônus de partida, reserva de contenção, cofre/celeiro,
// plano de expansão, planos de contingência e matas em grupos.
const {boot}=require('./interface.cjs');
const app=boot();
app.run(`(()=>{
const v=village,r=v.rival,P=v.ai.politics,S=P.state;
// ---------- Bônus de partida: só Caldrogo ----------
for(const k of TYPES)assert.equal(r.stock[k],Math.min(r.level.storage,RESOURCE[k].initial+500),'V37: Caldrogo começa com +500 de '+k);
for(const k of TYPES)assert.equal(v.stock[k],RESOURCE[k].initial+START_BONUS,'V92: o rei começa com +200: '+k);assert.equal(START_BONUS,200);
// ---------- Matas: grupos perto de cada base, espelhados ----------
const trees=(x,y,R)=>{let n=0;for(let yy=y-R;yy<=y+R;yy++)for(let xx=x-R;xx<=x+R;xx++){const q=inside(xx,yy)&&v.nodes.get(indexOfTile(xx,yy));if(q&&q.type==='madeira'&&Math.hypot(xx-x,yy-y)<=R)n++;}return n;};
const k=SIZE/160;
for(const [gx,gy] of [[50*k,30*k],[30*k,50*k]]){const a=trees(Math.round(gx),Math.round(gy),4),b=trees(Math.round(SIZE-gy),Math.round(SIZE-gx),4);assert(a>=6&&b>=6,'mata perto de cada base: '+a+'/'+b);}
// ---------- Cofre e celeiro ----------
r.hall.level=3;r.stock.ouro=400;r.stock.madeira=400;
const lockG=S.locked('ouro');assert(lockG>0&&lockG<=S.savingsTarget('ouro'),'cofre de ouro trancado: '+lockG);
assert(!r.canPay({ouro:400-lockG+1}),'não gasta o ouro do cofre');assert(r.canPay({ouro:400-lockG}),'gasta o que está fora do cofre');
assert(r.canPay(HOUSE.cost)&&r.canPay(FARM.reseed),'casa e replantio não esbarram no cofre');
const war=P.war.reserve();assert(!war.ouro,'V46: treino de tropas não espera o cofre');
r.hall.level=1;
// ---------- Corrida ao nível 3 ----------
assert.equal(S.upgradeAt(1),110);assert.equal(S.upgradeAt(3),1080);
// ---------- Simulação: contenção e plano de expansão ----------
const step=s=>{for(let i=0;i<s*20;i++){v.hall.hp=v.hall.maxHp;v.update(.05);}};
// V89: com os postos obrigatórios (recurso chega ao Centro em cargas de 150) o Rival sobe mais devagar:
// nível 3 entre ~1.250 e ~1.800 s (antes: 955 s). O teste aceita até 2.000 s.
for(let k=0;k<40&&r.hall.level<3;k++)step(50);
assert(r.hall.level>=3,'Fortaleza chega ao nível 3 (até 2.000 s): nível '+r.hall.level);
for(let k=0;k<30&&!(S.containSize()>=3&&S.containment.army.containment);k++)step(10); // tempo para montar a reserva depois do nível 3
assert(S.containSize()>=3&&S.containment.army.containment,'reserva de contenção montada: '+S.containSize());
assert(!P.war.forces().capital.some(s=>S.containment.army.squads.has(s)),'reserva de contenção fora do grande exército');
const terr=v.ai.expansion.territories.filter(t=>t.province&&(t.state==='held'||t.state==='reivindicando')).length;
assert(terr>=1||S.expansion.queue.length>0,'plano de expansão: fila de vilas ou vila fundada');
// ---------- Contingência: cerco ----------
const [hx,hy]=[r.hall.x+2,r.hall.y+2];const inv=[];for(let i=0;i<18;i++)inv.push(v.makeUnit('espadachim','jogador',hx-9+(i%6),hy-9+Math.floor(i/6)));
for(const u of inv)v.attackWith({members:[u]},r.hall);
step(6);
assert.equal(S.contingency.active,'cerco','cerco dispara o plano B');
assert.deepEqual(P.war.reserve(),{},'cerco abre o tesouro');assert(TYPES.every(k=>S.locked(k)===0),'cerco abre o cofre');
step(90);
assert(inv.filter(u=>!u.dead).length<=4,'a Fortaleza aguenta o cerco: '+inv.filter(u=>!u.dead).length+' invasores');
for(const u of inv)if(!u.dead)v.kill(u,0);step(40);
assert.equal(S.contingency.active,null,'cerco termina quando a área se acalma');
// ---------- Contingência: colapso ----------
const cap=r.workers.filter(a=>!a.province&&!a.caravan);for(const a of cap.slice(0,cap.length-3))v.kill(a,0);
r.stock.comida=Math.max(r.stock.comida,200);step(9);
assert.equal(S.contingency.active,'colapso','colapso dispara o celeiro');assert(r.hall.queue>=1,'treina aldeões');
const Q=(v.narrativeQueue||[]).map(n=>n.kind);
for(const k of ['RIVAL_CONTINGENCIA_CERCO','RIVAL_CONTINGENCIA_COLAPSO'])assert(Q.includes(k),'carta: '+k);
// cartas removidas do jogo
console.log('ESTADO V35 OK',JSON.stringify(S.summary()));
})()`);

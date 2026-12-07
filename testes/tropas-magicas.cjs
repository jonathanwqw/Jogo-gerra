"use strict";
// V155: Geleiros (4, bolinha de gelo a cada 5 s, revezando, congela 2 s) e
// Druidas (2, raízes seguram os 3 mais perto por 10 s; apanhou → solta; amarrado leva +10%).
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
const sons=[];Village.prototype.sound=function(k){sons.push(k);};
const v=village;if(v.ai)v.ai.update=()=>{};
assert.equal(SQUADS.geleiros.count,4);assert.equal(SQUADS.druidas.count,2);
assert.equal(UNIT_TYPES.geleiro.reload,5);assert.equal(UNIT_TYPES.geleiro.projectile,'bolaGelo');assert.equal(UNIT_TYPES.druida.projectile,'raizes');
let P=null;for(let r=10;r<45&&!P;r++)for(let a=0;a<16&&!P;a++){const x=Math.round(v.hall.x+2+Math.cos(a/16*6.283)*r),y=Math.round(v.hall.y+2+Math.sin(a/16*6.283)*r);let ok=true;for(let dx=-8;dx<=9;dx++)for(let dy=-4;dy<=4;dy++)if(!inside(x+dx,y+dy)||v.blocked(x+dx,y+dy))ok=false;if(ok)P=[x+.5,y+.5];}
assert(P,'lugar aberto');
const fixa=us=>{for(const u of us){u.x=u.home[0];u.y=u.home[1];}};
const passo=(s,f)=>{for(let i=0;i<Math.round(s*20);i++){f?.();v.hall.hp=v.hall.maxHp;v.navigationQueue?.().beginFrame();v.update(.05);}};

// ---------------- GELEIROS
const sqG=TropasMagicas.tropa(v,'geleiros',4,-1);assert.equal(sqG.members.length,4);
sqG.members.forEach((u,i)=>{u.x=P[0]-5;u.y=P[1]-1.5+i;u.home=[u.x,u.y];u.guardPoint=null;u.route=[];u.goal=null;u.cooldown=0;});
const alvo=v.makeUnit('espadachim','rival',P[0],P[1]);alvo.home=[P[0],P[1]];alvo.hp=alvo.maxHp=999;
const tiros=[];const shoot0=v.shoot;v.shoot=function(u,t,spec,...r){if(spec.projectile==='bolaGelo')tiros.push([v.time,u.id]);return shoot0.call(this,u,t,spec,...r);};
let congelouEm=null,durou=0;
passo(12,()=>{fixa(sqG.members);fixa([alvo]);alvo.hp=999;if(alvo._congelado>v.time){if(congelouEm===null)congelouEm=v.time;}});
v.shoot=shoot0;
assert(tiros.length>=6,'jogaram várias bolinhas: '+tiros.length);
for(let i=1;i<tiros.length;i++)assert(tiros[i][0]-tiros[i-1][0]>=GELEIRO.vezEntre-.06,'nunca dois ao mesmo tempo: '+JSON.stringify(tiros));
const porUm={};for(const [t,id] of tiros)(porUm[id]||(porUm[id]=[])).push(t);
assert.equal(Object.keys(porUm).length,4,'os 4 jogam');
for(const ts of Object.values(porUm))for(let i=1;i<ts.length;i++)assert(ts[i]-ts[i-1]>=4.9,'cada um a cada 5 s');
assert(congelouEm!==null,'a bolinha congela');
assert(sons.includes('pocaoGelo'),'som do gelo');
// congelado: 2 s parado e sem atacar
const z=v.makeUnit('espadachim','rival',P[0]+3,P[1]+3);TropasMagicas.congelar(v,z);const zx=z.x;
assert(z._congelado-v.time>1.95&&z._congelado-v.time<=2.01);assert(z.cooldown>=2);
z.goal=[z.x+3,z.y];z.route=[];v.moveUnit(z,.5,1,0);assert.equal(z.x,zx,'congelado não anda');

// ---------------- DRUIDAS
for(const u of [...sqG.members,alvo,z])u.dead=true;v.units=v.units.filter(u=>!u.dead);v.projectiles=[];
const sqD=TropasMagicas.tropa(v,'druidas',2,1);assert.equal(sqD.members.length,2);
const [d1,d2]=sqD.members;d1.x=P[0]-3;d1.y=P[1];d2.x=P[0]-30;d2.y=P[1]-30;for(const d of sqD.members){d.home=[d.x,d.y];d.guardPoint=null;d.route=[];d.goal=null;d.cooldown=0;}
// V160: 1 (o mais perto do Druida) + até 4 em volta DELE, num raio de 60% do alcance da Bombarda
const ini=[[0,0],[.8,1],[1.2,-1],[2.2,.3],[-.6,2],[3,2.6],[8.5,0]].map(([dx,dy])=>{const e=v.makeUnit('espadachim','rival',P[0]+dx,P[1]+dy);e.home=[e.x,e.y];e.cooldown=99;return e;});
const R=UNIT_TYPES.bombarda.range*.6;assert(Math.abs(R-7.2)<1e-9);
const primeiroE=ini[0],doPrimeiro=e=>Math.hypot(e.x-primeiroE.x,e.y-primeiroE.y);
const ordem=ini.slice(1).sort((a,b)=>doPrimeiro(a)-doPrimeiro(b));ordem.unshift(primeiroE);
assert(TropasMagicas.lancar(v,d1,ini[0]),'lança');
assert.equal(v.amarras.length,5,'1 + 4 presos');
const presos=v.amarras.map(a=>a.u);assert.equal(presos[0],primeiroE,'o primeiro é o mais perto do Druida');
assert(ordem.slice(1,5).every(e=>presos.includes(e)),'os 4 mais perto do primeiro');assert(!presos.includes(ordem[5]),'o 6º fica solto');assert(!presos.includes(ini[6]),'longe do primeiro (8,5 > 7,2) fica solto');
assert(v.amarras.slice(1).every(a=>a.ox===primeiroE.x&&a.oy===primeiroE.y&&a.chega>v.amarras[0].chega),'as raízes pulam do primeiro');
passo(1.8,()=>{fixa([d1]);});
assert(v.amarras.every(a=>a.preso),'as raízes chegaram e seguraram');
const e0=presos[0],x0=e0.x;e0.goal=[e0.x+3,e0.y];v.moveUnit(e0,.5,1,0);assert.equal(e0.x,x0,'preso não anda');
// +10% em quem está amarrado
const hpA=e0.hp;v.damage(e0,10,null,0);assert.equal(hpA-e0.hp,11,'amarrado leva +10%');
const hpL=ordem[5].hp;v.damage(ordem[5],10,null,0);assert.equal(hpL-ordem[5].hp,10,'solto leva o normal');
// segura por 10 s e solta sozinho
passo(8,()=>{fixa([d1]);for(const e of presos)e.hp=e.maxHp;});
assert(v.amarras.some(a=>!a.fim),'ainda segurando antes de 10 s');
passo(2.5,()=>{fixa([d1]);for(const e of presos)e.hp=e.maxHp;});
assert(!(v.amarras||[]).some(a=>!a.fim&&a.d===d1),'soltou depois de 10 s');
assert(presos.every(e=>!(e._amarrado>v.time)),'ninguém amarrado');
// apanhou → solta na hora
d1.cooldown=0;assert(TropasMagicas.lancar(v,d1,ini[0]));passo(1.2,()=>{fixa([d1]);});
assert(v.amarras.some(a=>a.preso&&!a.fim));
v.damage(d1,1,ordem[5],0);
assert(!v.amarras.some(a=>a.d===d1&&!a.fim),'o Druida apanhou e soltou');assert(!d1._canalizando);
passo(.2,()=>{fixa([d1]);});assert(presos.every(e=>!(e._amarrado>v.time)),'soltos');
// desenho
const c=document.createElement('canvas').getContext('2d');
for(const tp of ['geleiro','druida'])for(const a of [0,.1,.25,.4,.6,1.2])drawHuman(c,{type:tp,team:'jogador',id:1,step:0},1,{attacking:true,anim:a});
drawProjectile(c,{kind:'bolaGelo',x0:1,y0:1,z0:14,x1:4,y1:4,t:.1,dur:.5,arc:16,team:'jogador'});
d1.cooldown=0;TropasMagicas.lancar(v,d1,ini[0]);passo(1.8,()=>{fixa([d1]);});TropasMagicas.congelar(v,ordem[5]);
const view={village:v};TropasMagicasVisual.preparar(view);passo(.1);TropasMagicasVisual.preparar(view);
const ds=v.decos.filter(d=>d.magica);assert(ds.some(d=>d.magica==='caminho')&&ds.some(d=>d.magica.startsWith('enrolo'))&&ds.some(d=>d.magica==='gelo'),'camadas: '+ds.map(d=>d.magica));
for(const d of ds)d.draw(c);TropasMagicasVisual.particulas(c,view);
assert(TropasMagicasVisual.parts.length>20,'partículas');
}`);
console.log('TROPAS MÁGICAS: 4 geleiros revezando (um a cada 1,25 s, cada um a cada 5 s) / congela 2 s / druida prende 1 + 4 em volta (60% da Bombarda) / 10 s / +10% amarrado / apanhou solta / desenho e partículas OK');

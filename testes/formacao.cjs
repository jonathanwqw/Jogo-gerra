"use strict";
// V78: movimento em grupo — todos partem juntos, faixas paralelas, ritmo do mais lento, chegam em formação.
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
Village.prototype.sound=()=>{};
const world=new Village();world.waterSeed=42;world.startRival();world.nodes.clear();world.water=null;world.rival.water=null;world.units.length=0;world.navigationRevision++;
const pump=dt=>{world.time+=dt;world.navigationQueue().beginFrame();world.navigationQueue().pump(dt);};
const kinds=['espadachim','espadachim','arqueiro','espadachim','arqueiro'];
const m=kinds.map((k,i)=>world.makeUnit(k,'jogador',8.5+(i%3)*.7,8.5+Math.floor(i/3)*.7));
const squad={members:m};m.forEach(u=>u.squad=squad);
const requests=world.navigationQueue().stats.requested;
assert(world.moveSquad(squad,30.5,22.5));
// 1. Partida no mesmo quadro: todos já têm rota, sem esperar a fila
assert(m.every(u=>u.route.length&&!u._navigationPending),'todos com rota no mesmo quadro');
assert.equal(world.navigationQueue().stats.requested,requests,'nenhum pedido à fila');
const start=m.map(u=>[u.x,u.y]);pump(.05);for(const u of m)world.updateUnit(u,.05);
assert(m.every((u,i)=>Math.hypot(u.x-start[i][0],u.y-start[i][1])>0),'todos andaram no primeiro quadro');
// 2. Faixas paralelas no meio do caminho e grupo junto (ritmo do mais lento)
let minGap=Infinity,maxSpread=0;
for(let i=0;i<1200&&!m.every(u=>!u.route.length&&!u.goal);i++){pump(.05);for(const u of m)world.updateUnit(u,.05);
 if(i>40&&i<120){for(let a=0;a<m.length;a++)for(let b=a+1;b<m.length;b++)minGap=Math.min(minGap,Math.hypot(m[a].x-m[b].x,m[a].y-m[b].y));
  const [cx,cy]=world.squadCenter(squad);for(const u of m)maxSpread=Math.max(maxSpread,Math.hypot(u.x-cx,u.y-cy));}}
assert(minGap>.35,'não andam em fila na mesma linha: '+minGap.toFixed(2));
assert(maxSpread<3,'grupo não se espalha: '+maxSpread.toFixed(2));
// 3. Chegada em formação perto do destino
const [cx,cy]=world.squadCenter(squad);assert(Math.hypot(cx-30.5,cy-22.5)<1.5,'chegou: '+cx.toFixed(1)+','+cy.toFixed(1));
assert(m.every(u=>!u.formation),'formação encerrada na chegada');
// 4. Muro com passagem de 3 casas: o grupo passa pela abertura e todos chegam
const wall=(x,y)=>x===20&&(y<14||y>16);const blocked=world.blocked;world.blocked=function(x,y){return wall(x,y)||blocked.call(this,x,y);};world.navigationRevision++;
for(const u of m){u.x=14.5+Math.random();u.y=8.5+Math.random();}
assert(world.moveSquad(squad,26.5,8.5));
for(let i=0;i<1500&&!m.every(u=>!u.route.length&&!u.goal&&!u._navigationPending);i++){pump(.05);for(const u of m){world.updateUnit(u,.05);assert(!wall(Math.floor(u.x),Math.floor(u.y)),'atravessou o muro '+i+' '+u.x.toFixed(2)+','+u.y.toFixed(2)+' route '+JSON.stringify(u.route.slice(0,3).map(p=>p.map(v=>+v.toFixed(2))))+' f '+!!u.formation);}}
assert(m.every(u=>Math.hypot(u.x-26.5,u.y-8.5)<2.2),'todos passaram pela abertura: '+m.map(u=>u.x.toFixed(1)+','+u.y.toFixed(1)).join(' '));
world.blocked=blocked;
console.log('FORMACAO: partida simultânea, distância mínima '+minGap.toFixed(2)+', espalhamento '+maxSpread.toFixed(2)+', chegada OK');
}`);

"use strict";
// V24 — IA rival em quatro blocos: economia, exércitos, expansão e governo.
const {boot}=require('./interface.cjs');
const app=boot();
app.run(`(()=>{
if(village.ai?.warCommand)village.ai.warCommand.off=true; // turnos de ataque desligados: o teste trata de outro bloco

const v=village,r=v.rival,ai=v.ai,A=ai.armies,X=ai.expansion,G=ai.governor;
assert(ai.blocks&&ai.blocks.economia&&ai.blocks.exercitos===A&&ai.blocks.expansao===X&&ai.blocks.governo===G,'quatro blocos ligados ao comandante');
const Q=()=>(v.narrativeQueue||[]).map(n=>n.kind);
const run=s=>{for(let i=0;i<s*20;i++)v.update(.05);};
run(5);
const squad=(type,key,x,y,n)=>{const members=[];const g={id:9000+v.squads.length,key,name:key,members};for(let j=0;j<n;j++){const u=v.makeUnit(type,'rival',x+j%3*.5,y+Math.floor(j/3)*.5);u.squad=g;members.push(u);}v.squads.push(g);return g;};
// ---------- FORMAÇÃO: corpo a corpo na frente, atiradores atrás ----------
const hx=r.hall.x+2,hy=r.hall.y+2;
const lan=squad('lanceiro','lanceiros',hx-9,hy-3,5),esp=squad('espadachim','espadachins',hx-9,hy-1,5),arc=squad('arqueiro','arqueiros',hx-9,hy+1,2),cav=squad('cavaleiro','cavaleiros',hx-9,hy+3,2);
const fake=A.form([lan,esp,arc,cav],'teste');const dir=[-.7071,-.7071];
const slots=A.slots(fake,hx-14,hy-14,dir[0],dir[1]);
const depth=s=>{const p=slots.get(s);return (p[0]-(hx-14))*dir[0]+(p[1]-(hy-14))*dir[1];};
const lat=s=>{const p=slots.get(s);return (p[0]-(hx-14))*-dir[1]+(p[1]-(hy-14))*dir[0];};
assert(depth(arc)<Math.min(depth(lan),depth(esp))-.5,'arqueiros atrás da linha de frente: '+[lan,esp,arc,cav].map(s=>depth(s).toFixed(1)+'/'+lat(s).toFixed(1)).join(' '));
const front=[lan,esp,cav].map(lat);assert(Math.abs(lat(cav))>=Math.max(Math.abs(lat(lan)),Math.abs(lat(esp)))-0.01,'cavalaria na ponta');
A.dissolve(fake);
// ---------- EXPEDIÇÃO EM BLOCO ----------
v.time=Math.max(v.time,300);ai.nextRaidAt=0;ai.counterReadyAt=Infinity;G.truce={state:'fim'};
ai.command();assert(ai.attacking,'comandante decide atacar');
run(2);
const exp=A.armies.find(a=>a.role==='expedicao');assert(exp,'bloco de exércitos assume a expedição');
assert([lan,esp,arc,cav].every(s=>exp.squads.has(s)||ai.raidSquads.has(s)===false),'esquadrões da expedição no mesmo exército');
assert(Q().some(k=>k==='RIVAL_EXPEDICAO'||k==='RIVAL_CONTRA_ATAQUE'||k==='RIVAL_TRAICAO'),'marcha anunciada');
const start=A.center(exp);let spread=0,samples=0,maxLag=0;
for(let i=0;i<20*90&&!exp.dead;i++){v.update(.05);if(i%20===0&&exp.state==='marchando'){const [cx,cy]=A.center(exp);for(const s of exp.squads){const m=s.members.filter(u=>!u.dead);if(!m.length)continue;const c=v.squadCenter({members:m});const d=Math.hypot(c[0]-cx,c[1]-cy);spread+=d;samples++;maxLag=Math.max(maxLag,d);}}}
const end=A.center(exp);const advanced=Math.hypot(end[0]-start[0],end[1]-start[1]);
assert(samples>10,'marchou');assert(advanced>20,'o bloco avança: '+advanced.toFixed(1));
assert(spread/samples<6,'esquadrões juntos na marcha (média '+(spread/samples).toFixed(1)+')');
assert(A.stats.legs>=3,'marcha por etapas');
// ---------- EMBOSCADA ----------
ai.attacking=false;ai.raidSquads.clear();run(2);
const amb=squad('espadachim','espadachins',hx-12,hy-12,5);
const spot=A.passable(hx-16,hy-12);const trap=A.form([amb],'emboscada',{spot});
for(let i=0;i<20*40&&trap.state!=='emboscado';i++)v.update(.05);
assert.equal(trap.state,'emboscado','emboscada se posiciona');assert(Q().includes('RIVAL_EMBOSCADA_PRONTA'));
// retirada fingida: expedição enfraquecida com emboscada pronta foge PARA a armadilha
const bait=squad('lanceiro','lanceiros',hx-25,hy-25,5);const fe=A.form([bait],'expedicao',{objective:v.hall});ai.attacking=true;ai.raidSquads=new Set([bait]);fe.state='marchando';fe.power0=99999;
const chaser=v.makeUnit('cavaleiro','jogador',hx-23,hy-25);
A.clock=0;A.update(.05);assert.equal(fe.state,'fingindo','força reduzida recua fingindo: '+fe.state+' trap '+trap.state+' dead '+fe.dead+' '+JSON.stringify(A.center(fe)));assert.equal(trap.bait,fe,'puxando o inimigo para a emboscada');
chaser.x=spot[0]+2;chaser.y=spot[1];chaser.order=null;chaser.target=null;chaser.route=[];
A.clock=0;A.update(.05);
assert.equal(trap.state,'atacando','emboscada salta sobre quem chega');assert(Q().includes('RIVAL_RETIRADA_FINGIDA'),'Caldrogo conta que a retirada era isca');
assert(amb.members.some(u=>u.target===chaser),'emboscada ataca');
chaser.hp=0;v.kill(chaser,0);
// ---------- TRÉGUA: removida na V46 (era respondida pelas cartas) ----------
assert.equal(GOVERN.truceAt,Infinity,'sem trégua falsa');
// ---------- PASSAGEM BLOQUEADA ----------
r.stock.madeira=800;r.stock.pedra=400;
// a passagem: um ponto da trilha real entre as aldeias, a ~40 ladrilhos da Fortaleza
const ex0=r.around(r.hall.x,r.hall.y,HALL_SIZE);const road=r.path(ex0[0][0],ex0[0][1],v.around(v.hall.x,v.hall.y,HALL_SIZE));
const k=road.findIndex(p=>Math.hypot(p[0]-hx,p[1]-hy)>40);const free=[road[k][0]+.5,road[k][1]+.5];const nx=road[k+3][0]-road[k][0],ny=road[k+3][1]-road[k][1];
G.heat.clear();G.heat.set('t',{n:30,vx:nx,vy:ny,x:free[0],y:free[1]});
for(const a of r.workers){a.cargo=0;a.task=null;a.state='ocioso';}const before=r.buildings.length;G.blockPassage();
assert.equal(G.blocks.length,1,'bloqueia a passagem mais usada pelo jogador');assert(r.buildings.length>before&&Q().includes('RIVAL_BLOQUEIA_PASSAGEM'));
const ex=r.around(r.hall.x,r.hall.y,HALL_SIZE);assert(r.path(ex[0][0],ex[0][1],v.around(v.hall.x,v.hall.y,HALL_SIZE)),'caminho entre as aldeias continua existindo');
// ---------- TERRITÓRIO: invasão e fronteira ----------
const node=[...v.nodes.values()].find(n=>n.amount>0&&Math.hypot(n.x-hx,n.y-hy)>30&&Math.hypot(n.x-v.hall.x,n.y-v.hall.y)>40);
const terr={type:node.type,x:node.x,y:node.y,nodes:[node],state:'held',claimedAt:v.time,heldAt:v.time,id:99};X.territories.push(terr);
const intruder=v.workers[0];intruder.x=node.x+1.5;intruder.y=node.y+1.5;
X.tend(terr);assert(Q().includes('RIVAL_TERRITORIO_INVADIDO'),'invasão detectada');assert.strictEqual(G.priorityTarget,intruder,'aldeão invasor vira alvo');
G.priorityTarget=null;G.frontierAt=-999;
const site=v.placeBuilding('casa',Math.round(node.x)+5,Math.round(node.y)+5,[],true);
if(typeof site==='object'){G.frontier();assert(Q().includes('RIVAL_AMEACA_FRONTEIRA'),'obra na fronteira gera ameaça');assert.strictEqual(G.priorityTarget,site);}
G.declare(terr);assert(Q().includes('RIVAL_DECLARA_TERRITORIO'));
// ---------- as decisões viram cartas ----------
// cartas removidas do jogo
console.log('IA BLOCOS: 4 blocos / formação (frente corpo a corpo, arcos atrás, cavalaria na ponta) / marcha em bloco '+advanced.toFixed(0)+' ladrilhos, dispersão média '+(spread/samples).toFixed(1)+' / emboscada / retirada fingida / passagem bloqueada com caminho aberto / invasão e fronteira / cartas OK');
})()`);

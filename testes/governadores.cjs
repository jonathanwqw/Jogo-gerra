"use strict";
// V27 — províncias como vilas de verdade: governador, colonos, caravanas,
// banco próprio (nada inventado), obras da vila, exército da vila.
const {boot}=require('./interface.cjs');
const app=boot();
app.run(`(()=>{
const v=village,r=v.rival,ai=v.ai,P=ai.politics,G=P.governors,A=ai.armies,X=ai.expansion;
assert(G&&G.post&&G.caravans,'gabinete com correio e caravanas');
const run=s=>{for(let i=0;i<s*20;i++)v.update(.05);};
run(3);
const Q=()=>(v.narrativeQueue||[]).map(n=>n.kind);
const total=()=>TYPES.reduce((s,k)=>s+r.stock[k],0)+G.list.reduce((s,g)=>s+g.bankTotal(),0)+G.caravans.list.reduce((s,c)=>s+Object.values(c.load).reduce((a,b)=>a+b,0),0);
// ---------- Província guardada a ~30 da Fortaleza ----------
const hx=r.hall.x+2,hy=r.hall.y+2;
const node=[...v.nodes.values()].filter(n=>n.type==='madeira'&&n.amount>0&&Math.hypot(n.x-hx,n.y-hy)>22&&Math.hypot(n.x-hx,n.y-hy)<38).sort((a,b)=>Math.hypot(a.x-hx,a.y-hy)-Math.hypot(b.x-hx,b.y-hy))[0];
assert(node,'mata a ~30 da Fortaleza');
const nodes=[...v.nodes.values()].filter(n=>n.type==='madeira'&&n.amount>0&&Math.hypot(n.x-node.x,n.y-node.y)<6);
const sq={id:8000,key:'lanceiros',name:'L',members:[]};for(let j=0;j<5;j++){const u=v.makeUnit('lanceiro','rival',node.x+1,node.y+1+j*.3);u.squad=sq;sq.members.push(u);}v.squads.push(sq);
const t={type:'madeira',x:node.x,y:node.y,nodes,amount:2000,dHome:Math.hypot(node.x-hx,node.y-hy),dPlayer:150,state:'held',claimedAt:v.time,heldAt:v.time,id:1,province:{name:'Mata Negra',dev:1,quota:4,founded:v.time}};
t.garrison=A.form([sq],'guarnicao',{station:[node.x,node.y],territory:t});X.territories.push(t);
r.hall.level=4;for(let i=0;i<14;i++)r.spawn();
r.stock.madeira=900;r.stock.pedra=400;r.stock.comida=600;r.stock.ouro=300;P.focus=true;
const before=total();
G.clock=0;G.update(.1);
const g=G.of(t);assert(g&&g.name&&g.core,'governador nomeado com núcleo da vila');assert(Q().includes('RIVAL_GOVERNADOR_NOMEADO'));
assert(sq.province===t&&A.reserved().has(sq),'guarnição obedece ao governador, fora das expedições');
const colonists=r.workers.filter(a=>a.province===t);assert(colonists.length>=2,'primeiros colonos saem da capital: '+colonists.length);
assert(colonists.every(a=>a.trip),'colonos viajam por rota calculada em trechos');
const sub=G.caravans.list.find(c=>c.to===g);assert(sub&&sub.carrier.caravan===sub,'subsídio vai de carroça, carregado por um aldeão');
assert.equal(g.bankTotal(),0,'o banco só recebe quando a carroça chega');
assert(Math.abs(total()-before)<1e-6,'nada criado nem perdido: só mudou de lugar');
// a carroça anda pelo mapa
const c0=[sub.carrier.x,sub.carrier.y];run(20);assert(Math.hypot(sub.carrier.x-c0[0],sub.carrier.y-c0[1])>3||!G.caravans.list.includes(sub),'carroça em movimento');
G.caravans.arrive(sub);assert(g.bank.madeira>0,'carroça entregue: madeira no banco da vila');assert(sub.carrier.province===t,'o carregador fica como colono');
// carroça destruída: carga perdida (o rei pode atacar as estradas)
r.stock.madeira=Math.max(r.stock.madeira,200); // V89: a madeira da capital chega em cargas de 150 dos postos
const lostBefore=total();const c2=G.caravans.send('capital',g,{madeira:50},'SUBSIDIO');assert(c2);
c2.carrier.hp=0;v.kill(c2.carrier,0);G.caravans.update();
assert(!G.caravans.list.includes(c2)&&G.caravans.stats.lost>=1,'carregador morto: carga perdida');assert(Math.abs(total()-(lostBefore-50))<1e-6,'a carga sumiu com a carroça, sem ser recriada');assert(Q().includes('RIVAL_CARAVANA_PERDIDA'));
// ---------- Banco: só o que os aldeões DA VILA entregam ----------
const wk=colonists[0];const s0=r.stock.madeira,b0=g.bank.madeira;wk.task='coletar';wk.target=node;wk.cargo=10;wk.cargoType='madeira';r.deposit(wk);
assert.equal(Math.round(g.bank.madeira-b0),10,'carga da vila vai para o banco dela');assert.equal(Math.round(r.stock.madeira),Math.round(s0),'Fortaleza não recebe');
const home=r.workers.find(a=>!a.province&&!a.caravan);const s1=r.stock.madeira;home.task='coletar';home.target=r.nearestResource('madeira',hx,hy,20);home.cargo=10;home.cargoType='madeira';r.deposit(home);assert(r.stock.madeira>s1,'aldeão da capital entrega para a Fortaleza');
// ---------- A capital não comanda a vila ----------
const capital=r.workers.filter(a=>!a.province&&!a.caravan).length;assert(capital<r.workers.length,'aldeões da vila fora da conta da capital');
// ---------- Obras da vila, pagas pelo banco ----------
const already=g.buildings('madeireira')[0];assert(already||g.nextBuild()==='madeireira','primeira obra: o posto de coleta ('+g.nextBuild()+')');
for(const a of r.workers.filter(a=>a.province===t)){a.trip=null;a.x=g.core[0]+Math.random();a.y=g.core[1]+Math.random();a.state='ocioso';a.task=null;a.route=[];}
g.bank.madeira=400;g.bank.comida=300;const capStock={...r.stock};
let camp=already;if(!camp){const bank0=g.bank.madeira;g.spend(BUILDINGS.madeireira.cost,()=>g.place('madeireira'));camp=g.buildings('madeireira')[0];assert(camp&&camp.province===t,'posto da vila construído');assert(g.bank.madeira<bank0,'gasto no banco da vila');}
assert.equal(Math.round(r.stock.madeira),Math.round(capStock.madeira),'pago pelo banco da vila, não pela Fortaleza');
camp.done=true;camp.progress=1;
// trabalho: com posto pronto, coleta e entrega perto
g.manageWorkers();assert(g.workers().some(a=>a.task==='coletar'&&a.target?.type==='madeira'),'aldeões da vila coletam com entrega perto');
assert.equal(g.nextBuild(),'casa','depois do posto: casas');
// ---------- Colonos pagos pela vila ----------
r.hall.level=5;r.hall.queue=0;for(let k=0;k<4;k++){const h=r.placeBuilding('casa',Math.round(hx)-14+k*3,Math.round(hy)+10,[],true);if(typeof h==='object'){h.done=true;h.progress=1;}}
const q0=r.hall.queue;g.bank.comida=200;r.hall.upgrading=false;G.post.send(g.name,'capital','PEDIDO_COLONOS',{governador:g.name,provincia:'Mata Negra',at:g.core});
assert(r.hall.queue>q0&&G.pendingColonists(g)>=1,'capital treina colono pago pela vila (pop '+r.population+'/'+r.popCap+')');
const n0=g.workers().length;r.hall.training=WORKER.time;r.update(.05);assert(g.workers().length>n0,'o aldeão nascido vai morar na vila');
// ---------- Quartel e exército da vila ----------
const bar=r.placeBuilding('quartel',Math.round(g.core[0])+3,Math.round(g.core[1])+3,[],true);
if(typeof bar==='object'){bar.province=t;bar.done=true;bar.progress=1;g.bank.comida=800;g.bank.madeira=800;
 r.stock.comida=0;const qq=bar.queue.length;g.spend(SQUADS.lanceiros.cost,()=>r.trainSquad(bar,'lanceiros')===null);assert(bar.queue.length>qq,'vila treina tropa com o próprio banco');
 const born=r.spawnSquad?r.spawnSquad(bar,'lanceiros'):null;if(born){assert(born.province===t,'tropa nascida na vila pertence à vila');G.adopt(g);assert(t.garrison.squads.has(born));}}
// ---------- Vila completa ----------
const m=g.milestones();assert('casas' in m&&'fazendas' in m&&'exercito' in m&&'aldeoes' in m,'critérios: casas, moinho+4 fazendas, quartel, 15+ soldados, 30+ aldeões');
assert(!g.complete(),'ainda não está completa');
// ---------- Jazida acabou: a vila continua ----------
for(const n of t.nodes)n.amount=0;X.tend(t);assert(t.state==='held','vila não morre com a jazida inicial');assert(t.nodes.length>0,'explora o entorno: '+t.type);
// ---------- Mensageiro interceptado ----------
const spy=v.makeUnit('batedor','jogador',g.core[0]+3,g.core[1]);G.post.lastIntercept=-999;G.post.send(g.name,'capital','PEDIDO_REFORCO',{governador:g.name,provincia:'Mata Negra',at:g.core});
const ic=(v.narrativeQueue||[]).find(n=>n.kind==='MENSAGEM_INTERCEPTADA');assert(ic&&/Mata Negra/.test(ic.mensagem),'mensagem interceptada');
// cartas removidas do jogo
console.log('VILAS: '+g.name+' em Mata Negra / colonos da capital por rota em trechos / subsídio em carroça (nada inventado) / carroça destruída perde a carga / banco só da vila / capital não comanda a vila / posto e obras pagos pelo banco / coleta com entrega perto / colono pago pela vila nasce e vai morar nela / quartel e tropa da vila / critérios de vila completa / vila sobrevive à jazida / interceptação OK');
})()`);

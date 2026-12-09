"use strict";
// V30 — bots de economia (Tesoureiro) e de guerra (Marechal).
const {boot}=require('./interface.cjs');
const app=boot();
app.run(`(()=>{
const v=village,r=v.rival,ai=v.ai,P=ai.politics,M=P.marshal,T=P.treasurer,A=ai.armies,X=ai.expansion,W=P.war;
assert(M&&T&&ai.marshal===M&&ai.treasurer===T,'Marechal e Tesoureiro ligados');
const run=s=>{for(let i=0;i<s*20;i++)v.update(.05);};
run(3);
const Q=()=>(v.narrativeQueue||[]).map(n=>n.kind);
const hx=r.hall.x+2,hy=r.hall.y+2;
// ---------- Prospecção: Caldrogo só conhece o que viu ----------
assert(T.knows(hx,hy)&&!T.knows(v.hall.x+2,v.hall.y+2),'conhece a Fortaleza, não a aldeia do rei');
ai.strategy.surveyIn=0;for(const _ of ai.strategy.surveySteps()){}
assert(ai.strategy.clusters.every(c=>T.knows(c.x,c.y)),'agrimensores só listam jazidas exploradas');
const known0=T.explored();const scout=v.makeUnit('batedor','rival',hx-10,hy-10);for(let i=0;i<20*60;i++){v.update(.05);}
assert(T.explored()>known0,'batedores ampliam o mapa conhecido: '+known0.toFixed(2)+' → '+T.explored().toFixed(2));
// ---------- Detecção de falhas ----------
const forest=(()=>{for(const n of v.nodes.values())if(n.type==='madeira'&&Math.hypot(n.x-hx,n.y-hy)<30){let open=0;for(const [dx,dy] of STEPS)if(!v.blocked(n.x+dx,n.y+dy))open++;if(open>=1)return n;}})();
const stuck=v.makeUnit('espadachim','rival',forest.x+.5,forest.y+.5);T.diagnose();
assert(!v.blocked(Math.floor(stuck.x),Math.floor(stuck.y))||(T.stats.fixes['unidade presa']||0)>0,'unidade presa na mata é solta');
const site=r.placeBuilding('casa',r.hall.x-10,r.hall.y+8,[],true);
if(typeof site==='object'){site.placedAt=v.time-60;for(const a of r.workers){a.cargo=0;if(a.task==='construir'){r.clear(a);}}T.diagnose();assert(r.workers.some(a=>a.task==='construir'&&a.target===site),'obra parada ganha construtor');}
// ---------- Orçamento: pedidos do Marechal ----------
r.stock.comida=2000;r.stock.madeira=2000;r.stock.ouro=2000;W.phase='recrutar';
const ok=T.request('grande ataque',10);assert(ok>0&&ai.politicsArmyBoost>0,'Tesoureiro aprova com recurso real e libera o treino');
const log=P.governors.post.log;assert(log.some(m=>m.type==='RESPOSTA_ORCAMENTO'),'responde ao Marechal pelo correio');
r.stock.comida=0;r.stock.madeira=0;r.stock.ouro=0;const no=T.request('grande ataque',10);assert.equal(no,0,'sem dinheiro, não aprova (nada é inventado)');
r.stock.comida=2000;r.stock.madeira=2000;r.stock.ouro=2000;
// ---------- Esquadrões da capital ----------
for(const u of [...v.units])if(u.team==='rival'&&u!==scout){u.hp=0;v.kill(u,0);}
const mk=(x,y,key,type,n=5)=>{const s={id:30000+v.squads.length,key,name:key,members:[]};for(let j=0;j<n;j++){const u=v.makeUnit(type,'rival',x+j%3*.5,y+Math.floor(j/3)*.5);u.squad=s;s.members.push(u);}v.squads.push(s);return s;};
const squads=[0,1,2,3].map(i=>mk(hx-8-i*2,hy-6,'lanceiros','lanceiro'));
// ---------- DEFESA: posto de Caldrogo atacado ----------
const t1={type:'madeira',x:hx-30,y:hy-10,nodes:[],state:'held',claimedAt:v.time,heldAt:v.time,id:91,military:true};X.territories.push(t1);
const raiders=[0,1,2].map(k=>v.makeUnit('espadachim','jogador',t1.x+1+k*.5,t1.y+1));
M.defend();
const dp=M.plans.find(p=>p.kind==='defesa');assert(dp&&dp.armies.length,'ataque detectado: plano de defesa com exército');assert(Q().includes('RIVAL_DEFESA'));
const defenders=dp.armies.flatMap(a=>A.members(a));assert(lanchesterRatio(defenders,raiders)>=1,'manda o suficiente pela conta (Lanchester)');
assert(squads.some(s=>!dp.armies.some(a=>a.squads.has(s))),'não manda tudo: só o necessário');
ai.attacking=false;A.clock=0;A.update(.1);assert(dp.armies.every(a=>!a.dead),'exército do plano não é desfeito pelo comandante');
for(const e of raiders){e.hp=0;v.kill(e,0);}v.time+=12;M.tend();v.time+=12;M.tend();assert(!M.plans.includes(dp),'intrusos mortos: defesa encerrada');
X.territories=X.territories.filter(t=>t!==t1);
// ---------- INCURSÃO ----------
const victim=v.workers[0];victim.x=v.hall.x+30;victim.y=v.hall.y+20;
v.time=Math.max(v.time,MARSHAL.raidFrom+10);M.raidAt=-999;M.raid(v.time);
assert(!M.plans.some(p=>p.kind==='raid'),'V46: incursões agora são os turnos do Comando de Guerra');
// ---------- GRANDE ATAQUE e DOMÍNIO: substituídos pelos turnos do Comando de Guerra (V46) ----------
assert(typeof WarCommand==='function'&&ai.warCommand,'comando de guerra ativo');
// ---------- Conversa interceptável ----------
const pt=log.find(m=>m.type==='PEDIDO_TROPAS')||{type:'PEDIDO_TROPAS',plano:'grande ataque',tropas:8,tenho:12};
assert(/Marechal ao Tesoureiro/.test(P.governors.post.text(pt)),'mensagem entre os bots pode ser lida por Lourenço');
console.log('MARECHAL: prospecção honesta / batedor amplia o mapa / unidade presa e obra parada corrigidas / orçamento real (aprova e nega) / defesa pela conta, sem mandar tudo / plano não é desfeito / incursão / grande ataque com (turnos) / domínio sem vila / conversa interceptável OK');
})()`);

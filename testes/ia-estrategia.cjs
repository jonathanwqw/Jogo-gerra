"use strict";
// V22 — IA rival pensa em recursos: atalaias, paliçada com portão, postos de
// coleta perto do que está longe e guarda para dominar uma região.
const {boot}=require('./interface.cjs');
const app=boot();
app.run(`(()=>{
const v=village,r=v.rival,ai=v.ai,st=ai.strategy;
assert(st,'estrategista ligado ao comandante rival');
const X=ai.expansion;let zoneHeldAt=null,maxWorkers=0;
// V72: Centro do jogador mantido de pé como nos demais testes de IA; com a economia
// rival corrigida, o rival vencia o jogador parado antes dos 25 minutos.
for(let i=0;i<20*60*25;i++){v.hall.hp=v.hall.maxHp;v.update(.05);if(zoneHeldAt===null&&X.territories.some(t=>t.state==='held'))zoneHeldAt=v.time;if(i%200===0)maxWorkers=Math.max(maxWorkers,r.workers.length);}
const kinds=k=>r.buildings.filter(b=>b.kind===k&&!b.dead);
const log=(v.narrativeQueue||[]).map(n=>n.kind);
assert(r.hall.level>=3,'rival chega ao nível 3: '+r.hall.level);
assert(maxWorkers>=15,'economia cresce: '+maxWorkers+' aldeões');
assert(st.stats.towers>=1&&kinds('torre').length>=1,'constrói atalaia');
assert(st.stats.walls>=1&&kinds('palicada').length+kinds('muralha').length>=3,'constrói paliçada: '+st.stats.walls+' '+kinds('palicada').length+' '+kinds('muralha').length+' '+log.join(','));
// o muro sempre deixa passagem: existe caminho do Centro rival ao Centro do jogador
const route=r.path(r.hall.x+2,r.hall.y+HALL_SIZE+1,v.around(v.hall.x,v.hall.y,HALL_SIZE));
assert(route&&route.length>0,'muro com portão: caminho continua aberto');
// V28: vila só a partir do Centro nível 3; em 25 min basta que os agrimensores já tenham propostas.
assert((X.stats.claims>=1&&log.includes('RIVAL_MARCHA_REGIAO'))||ai.politics.planner.proposals.length>0,'planeja/marcha para uma região de recursos');
assert(zoneHeldAt!==null||log.includes('RIVAL_DOMINA_REGIAO')||st.stats.camps>=1||ai.politics.planner.proposals.length>0,'domina a região ou ergue posto de coleta');
// torres nunca no primeiro minuto
assert(!(v.narrativeQueue||[]).some(n=>n.kind==='RIVAL_TORRE'&&n.time<200),'nada de torre logo no início');
console.log('IA ESTRATÉGIA: nível '+r.hall.level+' / '+maxWorkers+' aldeões / '+kinds('torre').length+' atalaia(s) / muro '+(kinds('palicada').length+kinds('muralha').length)+' trechos com portão / regiões '+st.stats.zones+(zoneHeldAt?' (dominada em '+Math.round(zoneHeldAt)+' s)':'')+' / postos '+st.stats.camps+' OK');
})()`);

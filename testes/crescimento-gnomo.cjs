'use strict';
const {boot}=require('./interface.cjs');const a=boot();
a.run(`{
 const v=village;if(v.ai)v.ai.update=()=>{};v.units=v.units.filter(u=>u.team==='jogador');v.rival.units=v.units;
 const g=VilaGnoma.ensure(v,null,'aliados');assert(g,v.gnomeSetupError);
 for(let i=0;i<9000&&!g.lost;i++){v.navigationQueue().beginFrame();v.hall.hp=v.hall.maxHp;v.update(.1);}
 assert(!g.lost);assert(g.workers.length>3,'crescimento de moradores '+g.workers.length);assert(g.buildings.some(b=>b.kind==='casa'&&b.done),'casas próprias prontas');
 assert(g.hall.level>=2,'Centro melhora com coleta real: '+JSON.stringify({level:g.hall.level,stock:g.stock,workers:g.workers.length,buildings:g.buildings.map(b=>[b.kind,b.done]),states:g.workers.map(w=>[w.state,w.task,w.cargo,w.target?.type])}));
 for(const t of TYPES){assert(g.harvested[t]>0,'coleta real de '+t);assert(Math.abs(g.harvested[t]-g.saleStock[t]-g.sold[t]-g.consumed[t])<1e-4);}
 assert(!v.units.some(u=>u.team==='gnomos'),'nenhuma tropa de defesa');
 console.log('CRESCIMENTO GNOMO: 15 minutos / '+g.workers.length+' moradores / Centro '+g.hall.level+' / '+g.buildings.length+' construções / coleta dos quatro ingredientes / mesmas regras de treino, obra e melhoria / nenhum exército OK');
}`);

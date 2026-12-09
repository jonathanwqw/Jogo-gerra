"use strict";
// Refúgio dos aldeões, usando o relógio da simulação.
(() => {
  const P=Village.prototype, updateWorker=P.updateWorker, walk=P.walk;
  const key=(x,y)=>Math.floor(x)+','+Math.floor(y);
  function threat(v,w){
    const root=v.world||v, radius=WORKER.los, team=w.team||v.team||'jogador';
    const observer=w.team?w:{x:w.x,y:w.y,team};
    // O índice de combate já é reconstruído pelo motor a cada passo.
    const candidates=root.combatSectors ? root.combatSectors.near(w.x,w.y,radius) : root.units;
    for(const e of candidates){
      if(!e||e.dead||e.isWorker||(e.isBuilding&&(e.kind!=='torre'||!e.done)))continue;
      if(!root.hostileTo(observer,e))continue;
      if(root.targetDistanceSq(w.x,w.y,e)<=radius*radius)return true;
    }
    return false;
  }
  function refugeSlot(v,w){
    const h=v.hall, occupied=new Set();
    for(const a of v.workers)if(a!==w&&!a.dead){
      if(a.refugeSlot&&a.refuge)occupied.add(key(...a.refugeSlot));
      if(!a.route.length&&!a._navigationPending)occupied.add(key(a.x,a.y));
      if(a.task==='coletar'&&a.workSlot)occupied.add(key(...a.workSlot));
    }
    const size=h.size||HALL_SIZE, cx=h.x+size/2;
    // Porta na face frontal (+y); fila em células distintas, alargando se necessário.
    for(let row=0;row<5;row++){
      let best=null,d=Infinity;
      for(let x=h.x-1-row;x<=h.x+size+row;x++){
        const y=h.y+size+row;
        if(!inside(x,y)||v.blocked(x,y)||occupied.has(key(x,y)))continue;
        const score=Math.abs(x+.5-cx)*2+Math.hypot(x+.5-w.x,y+.5-w.y)*.05;
        if(score<d){best=[x,y];d=score;}
      }
      if(best)return best;
    }
    return v.around(h.x,h.y,size).find(([x,y])=>!occupied.has(key(x,y)))||null;
  }
  // V171: antes de fugir, guarda o que o aldeão fazia (para voltar quando sair do Centro)
  function lembrar(w){
    if(w.refugeAntes)return;
    const t=w.target;
    w.refugeAntes={task:w.task,target:t,post:w.post||null,node:w.task==='coletar'&&t&&t.amount>0?t:null,
      obra:w.task==='construir'&&t&&!t.dead?t:null,fazenda:w.task==='cultivar'&&t&&!t.dead?t:null};
  }
  function shelter(v,w){
    if(!w.refuge){
      lembrar(w);
      if(w.pecJob&&typeof finishPec==='function')finishPec(v,w.pecJob,false);
      v.clear(w);w.refuge=true;w.refugeSlot=null;w.refugeRetry=0;
    }
    w.state='refugiado';w.task='refugio';w.target=null;
    const slot=refugeSlot(v,w);
    if(!slot){w.refugeRetry=v.time+1;return;}
    w.refugeSlot=slot;w.refugeRetry=v.time+1;
    w._refugeInternal=true;
    try{walk.call(v,w,[slot],'refugio');}finally{w._refugeInternal=false;}
    w.task='refugio';w.state='fugindo';
  }
  P.walk=function(w,targets,arrival){
    if(w.refuge&&!w._refugeInternal&&arrival!=='refugio'){
      if(w.refugeDanger)return false;
      // O jogador sai do refúgio com nova ordem, quando não há ameaça próxima.
      if((this.team||'jogador')==='jogador'&&!this.manualWorkOrder)return false;
      w.refuge=false;w.refugeSlot=null;w.refugeRetry=0;
    }
    return walk.call(this,w,targets,arrival);
  };
  P.updateWorker=function(w,dt){
    const root=this.world||this;
    if(w.dead)return;
    if(this.hall.dead){if(w.noCentro){w.noCentro=false;w.embarked=false;w.refuge=false;}return updateWorker.call(this,w,dt);}
    const recentlyHit=Number.isFinite(w.threatAt)&&root.time-w.threatAt<2;
    if(w.visionNext==null||this.time>=w.visionNext||recentlyHit&&!w.refuge){
      w.visionNext=this.time+.35+(w.id%5)*.025;
      w.refugeDanger=recentlyHit||threat(this,w);
      if(w.refugeDanger){w.refugeSafeSince=null;if(!w.refuge)shelter(this,w);}
      else if(w.refugeSafeSince==null)w.refugeSafeSince=this.time;
    }
    if(!w.refuge)return updateWorker.call(this,w,dt);
    if(w.noCentro)return;   // V171: está dentro do Centro, esperando a ordem de sair
    if(w._navigationPending)return;
    const slot=w.refugeSlot;
    if(slot&&w.route.length){
      // Reutiliza deslocamento normal; a chegada "refugio" é tratada abaixo.
      updateWorker.call(this,w,dt);
      if(w.route.length||w._navigationPending){w.task='refugio';w.state='fugindo';return;}
    }
    if(slot&&Math.hypot(w.x-slot[0]-.5,w.y-slot[1]-.5)<.4){
      w.task='refugio';w.state='refugiado';w.arrival=null;
      // V171: chegou na porta: ENTRA no Centro (some do mapa e os inimigos não o acham mais)
      if(!w.noCentro&&((this.team||'jogador')==='jogador'||this.humano)&&!this.isGnomeFaction){w.noCentro=true;w.embarked=true;w.route=[];w.goal=null;w.x=slot[0]+.5;w.y=slot[1]+.5;}
      // A IA pode voltar a trabalhar após 5 s seguros. Jogador aguarda ordem.
      if((((this.team||'jogador')==='rival'&&!this.humano)||this.isGnomeFaction)&&!w.refugeDanger&&this.time-(w.refugeSafeSince??this.time)>=5){w.refuge=false;w.refugeSlot=null;w.noCentro=false;w.embarked=false;w.refugeAntes=null;this.clear(w);}
      return;
    }
    if(this.time>=(w.refugeRetry||0))shelter(this,w);
  };
  // V171: "Retirar aldeões" — todos saem do Centro (e da fila da porta) e voltam ao que faziam antes
  Object.assign(P,{abrigados:function(){return this.workers.filter(w=>!w.dead&&w.refuge);}});
  Object.assign(P,{retirarAldeoes:function(){
    let n=0;const v=this;
    for(const w of v.abrigados()){
      const a=w.refugeAntes;
      w.refuge=false;w.refugeSlot=null;w.refugeRetry=0;w.noCentro=false;w.embarked=false;w.refugeAntes=null;
      w.refugeDanger=false;w.refugeSafeSince=v.time;w.visionNext=v.time+3;   // 3 s para sair sem voltar correndo
      v.clear(w);w.state='ocioso';w.task=null;n++;
      if(!a)continue;
      if(a.node&&a.node.amount>0){if(a.post)w.post=a.post;if(v.gather(w,a.node))continue;}
      if(a.obra&&!a.obra.dead&&!a.obra.done&&v.sendToBuild(w,a.obra))continue;
      if(a.fazenda&&!a.fazenda.dead&&typeof v.assignFarm==='function'){try{v.assignFarm(w,a.fazenda);continue;}catch(_){}}
    }
    return n;
  }});
  // V72: sem separação geral entre aldeões; eles podem se sobrepor andando ou
  // parados. Na coleta, árvore, pedra e ouro têm um aldeão por vez (mundo.js,
  // gather). O refúgio continua com posições próprias na frente do Centro.
})();

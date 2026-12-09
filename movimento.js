"use strict";

const MOVEMENT_LABELS={calculando:"Calculando caminho",andando:"Em deslocamento",recuperando:"Corrigindo caminho",chegou:"Chegou ao destino",sem_caminho:"Sem caminho até o destino",parado:"Parado"};
function motionDestination(route,fallback){return route?.length?route[route.length-1].slice():fallback;}
function motionProgress(entity,dt,destination){
  let watch=entity.motionWatch;
  if(!watch)watch=entity.motionWatch={x:entity.x,y:entity.y,time:0,d:Infinity};
  watch.time+=dt;
  if(entity._navigationPending){watch.x=entity.x;watch.y=entity.y;watch.time=0;watch.d=Infinity;return false;}
  if(watch.time<1.2+(entity.id%5)*.09)return false;
  const distance=destination?Math.hypot(entity.x-destination[0],entity.y-destination[1]):Infinity;
  const moved=Math.hypot(entity.x-watch.x,entity.y-watch.y),progress=Number.isFinite(watch.d)?watch.d-distance:0;
  const stuck=moved<.07&&!(progress>.05);
  watch.x=entity.x;watch.y=entity.y;watch.d=distance;watch.time=0;return stuck;
}
function motionRepairSlot(owner){
  const world=owner.world||owner,key=Math.floor(world.time*10);
  if(world.motionRepairTick!==key){world.motionRepairTick=key;world.motionRepairs=0;}
  if(world.motionRepairs>=2)return false;world.motionRepairs++;return true;
}
function motionRecord(entity,x,y,step){
  const dx=entity.x-x,dy=entity.y-y,d=Math.hypot(dx,dy);entity.motionMoving=d>1e-5;
  if(entity.motionMoving){entity.motionHeading=Math.atan2(dy,dx);if(Math.abs(dx-dy)>.00001)entity.face=dx-dy>0?1:-1;}
  else {if(step!==undefined)entity.step=step;entity.vx=0;entity.vy=0;}
  return d;
}
(() => {
  const move=Village.prototype.orderMove,walk=Village.prototype.walk,workerUpdate=Village.prototype.updateWorker,unitUpdate=Village.prototype.updateUnit;
  const clear=Village.prototype.clear,stop=Village.prototype.stopSquad,attack=Village.prototype.attackWith;
  function retryUnit(owner,u){
    const intent=u.moveIntent;if(!intent||!motionRepairSlot(owner))return;
    if(intent.tries>=3){owner.cancelNavigation(u);u.route=[];u.goal=null;u.order=null;u.vx=u.vy=0;intent.status="sem_caminho";return;}
    intent.tries++;intent.status="recuperando";u.motionRetrying=true;
    try{owner.orderMove(u,...intent.requested);}finally{u.motionRetrying=false;}
  }
  function retryWorker(owner,w){
    const intent=w.walkIntent;if(!intent||!motionRepairSlot(owner))return;
    if(intent.tries>=3){owner.clear(w);w.motionStatus="sem_caminho";w.motionRetryAfter=owner.time+5;return;}
    intent.tries++;w.motionStatus="recuperando";w.motionRetrying=true;
    try{owner.walk(w,intent.targets,intent.arrival);}finally{w.motionRetrying=false;}
  }
  Village.prototype.orderMove=function(u,gx,gy){
    if(!Number.isFinite(gx)||!Number.isFinite(gy))return false;
    const intent=u.motionRetrying&&u.moveIntent?u.moveIntent:{requested:[gx,gy],destination:null,tries:0,status:"calculando"};
    u.motionChaseBlocked=null;u.moveIntent=intent;u.motionStatus=intent.status;u.motionWatch=null;const accepted=move.call(this,u,gx,gy);
    const job=this.navigationQueue().jobs.get(u);
    if(accepted&&job){const apply=job.apply;job.apply=(route,revision)=>{apply(route,revision);if(u.moveIntent!==intent)return;intent.destination=u.goal?.slice()||motionDestination(route,null);intent.status=route?"andando":"sem_caminho";u.motionStatus=intent.status;};}
    else if(!accepted)intent.status="sem_caminho";
    return accepted;
  };
  Village.prototype.walk=function(w,targets,arrival){
    const intent=w.motionRetrying&&w.walkIntent?w.walkIntent:{targets:targets.map(p=>p.slice()),arrival,tries:0,destination:null};
    w.walkIntent=intent;w.motionWatch=null;w.motionStatus="calculando";w.motionRetryAfter=0;
    const accepted=walk.call(this,w,targets,arrival),job=this.navigationQueue().jobs.get(w);
    if(accepted&&job){const apply=job.apply;job.apply=(route,revision)=>{
      // Não aceita uma rota que terminou em outro alvo por engano.
      const last=route?.at(-1);if(last&&!intent.targets.some(p=>Math.floor(p[0])===Math.floor(last[0])&&Math.floor(p[1])===Math.floor(last[1])))route=null;
      intent.destination=motionDestination(route,null);apply(route,revision);
      if(route)w.motionStatus="andando";else {w.motionStatus="sem_caminho";w.motionRetryAfter=this.time+5;}
    };}else if(!accepted)w.motionStatus="sem_caminho";
    return accepted;
  };
  Village.prototype.clear=function(w){const result=clear.call(this,w);w.walkIntent=null;w.motionWatch=null;w.motionMoving=false;w.motionStatus="parado";return result;};
  Village.prototype.updateWorker=function(w,dt){
    const x=w.x,y=w.y,expected=Boolean(w.route.length||w._navigationPending||w.fieldGoal),intent=w.walkIntent;
    if(intent&&!w._navigationPending&&!w.route.length&&w.arrival&&intent.destination&&Math.hypot(w.x-intent.destination[0],w.y-intent.destination[1])>.7){retryWorker(this,w);w.motionMoving=false;return;}
    const result=workerUpdate.call(this,w,dt),d=motionRecord(w,x,y);
    if(d>0)w.walkPhase=(w.walkPhase||0)+d*13/WORKER.speed;
    if(expected&&w.walkIntent&&!w._navigationPending&&motionProgress(w,dt,w.walkIntent.destination))retryWorker(this,w);
    else if(!expected)w.motionWatch=null;
    return result;
  };
  Village.prototype.updateUnit=function(u,dt){
    const x=u.x,y=u.y,step=u.step;
    const hold=u.motionChaseBlocked;
    if(hold){
      const aim=this.isAlive(hold.target)?this.targetPoint(u.x,u.y,hold.target):null;
      if(!aim||u.target!==hold.target||this.time>=hold.until||navigationRevisionOf(this)!==hold.revision||Math.floor(aim.x)!==hold.x||Math.floor(aim.y)!==hold.y||Math.hypot(u.x-aim.x,u.y-aim.y)<=militarySpec(this,u).range+.25)u.motionChaseBlocked=null;
      else {u.vx=u.vy=0;u.motionMoving=false;u.cooldown=Math.max(0,u.cooldown-dt);u.anim+=dt;return;}
    }
    if(u.moveIntent?.status==="sem_caminho"){u.motionStatus="sem_caminho";u.moveIntent=null;}
    const result=unitUpdate.call(this,u,dt);motionRecord(u,x,y,step);if(u.motionMoving&&u.target)u.motionStatus="andando";
    if(u.target||u.returning)u.moveIntent=null;
    const intent=u.moveIntent;
    if(intent&&intent.status!=="sem_caminho"&&intent.status!=="chegou"&&!u._navigationPending){
      if(!u.route.length&&!u.goal){
        if(intent.destination&&Math.hypot(u.x-intent.destination[0],u.y-intent.destination[1])<=.65){intent.status="chegou";u.motionWatch=null;u.vx=u.vy=0;}
        else if(intent.destination)retryUnit(this,u);
      }else if(motionProgress(u,dt,intent.destination))retryUnit(this,u);
    }else if(u.target&&!u._navigationPending&&(u.route.length||u.goal)){
      if(u.chaseMotionTarget!==u.target){u.chaseMotionTarget=u.target;u.chaseMotionTries=0;}
      const aim=this.targetPoint(u.x,u.y,u.target),reach=militarySpec(this,u).range+.3;
      if(Math.hypot(u.x-aim.x,u.y-aim.y)>reach&&motionProgress(u,dt,[aim.x,aim.y])&&motionRepairSlot(this)){
        const tries=u.chaseMotionTries||0;
        if(tries>=3){u.route=[];u.goal=null;u.vx=u.vy=0;u.motionMoving=false;u.motionStatus="sem_caminho";u.motionChaseBlocked={target:u.target,until:this.time+2,revision:navigationRevisionOf(this),x:Math.floor(aim.x),y:Math.floor(aim.y)};u.chaseMotionTries=0;}
        else {u.chaseMotionTries=tries+1;this.cancelNavigation(u);u.route=[];u.goal=null;u.repath=0;u._navFailure=null;u._navigationFailed=false;}
      }
    }else u.motionWatch=null;
    return result;
  };
  Village.prototype.stopSquad=function(group){for(const u of group.members){u.motionChaseBlocked=null;u.moveIntent=null;u.motionStatus="parado";u.motionWatch=null;u.motionMoving=false;u.vx=u.vy=0;}return stop.call(this,group);};
  Village.prototype.attackWith=function(group,...args){for(const u of group.members){u.motionChaseBlocked=null;u.moveIntent=null;u.motionStatus="andando";u.motionWatch=null;u.chaseMotionTries=0;}return attack.call(this,group,...args);};
})();

function troopMovementSummary(members){
  if(members.some(u=>u.motionChaseBlocked))return "Aguardando caminho até o alvo";
  if(members.some(u=>u.target))return "Em combate";
  if(members.some(u=>u._navigationPending))return "Calculando caminho";
  if(members.some(u=>u.moveIntent?.status==="recuperando"))return "Corrigindo caminho";
  if(members.some(u=>u.moveIntent?.status==="sem_caminho"||u.motionStatus==="sem_caminho"))return "Parte do grupo sem caminho";
  if(members.some(u=>u.route.length||u.goal))return "Marchando";
  if(members.length&&members.every(u=>u.moveIntent?.status==="chegou"))return "Chegaram ao destino";
  return "Em guarda";
}

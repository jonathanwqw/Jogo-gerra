"use strict";

// Uma fila de movimentos por mundo. Consultas de viabilidade continuam síncronas.
function navigationRevisionOf(v) {
  const world=v.world||v,a=world.hall,b=world.rival?.hall,n=v.nodes.revision,r=world.navigationRevision||0;
  const c=v._navigationRevisionCache;
  if(c&&c.nodes===v.nodes&&c.n===n&&c.r===r&&c.ax===a?.x&&c.ay===a?.y&&c.ad===Boolean(a?.dead)&&c.bx===b?.x&&c.by===b?.y&&c.bd===Boolean(b?.dead))return c.key;
  const key=[n,r,...[a,b].filter(Boolean).flatMap(h=>[h.x,h.y,h.dead||false])].join(":");
  v._navigationRevisionCache={nodes:v.nodes,n,r,ax:a?.x,ay:a?.y,ad:Boolean(a?.dead),bx:b?.x,by:b?.y,bd:Boolean(b?.dead),key};return key;
}

class NavigationQueue {
  constructor(world) {
    this.world=world;this.jobs=new Map();this.lanes=[[],[]];this.heads=[0,0];this.current=null;this.serial=0;this.clock=0;this.workspaces=new Map();this.urgentRun=0;
    this.stats={requested:0,merged:0,cancelled:0,completed:0,failed:0,restarted:0,quanta:0,peakQuanta:0,peakPending:0};
  }
  workspace(domain,owner) {
    if(!this.workspaces.has(domain)){
      const sync=domain==="water"?this.world.boatRoutes:(this.world.routes||(this.world.routes=new RouteWorkspace()));
      const work=new RouteWorkspace();
      if(sync){work.cache=sync.cache;work.heuristicMaps=sync.heuristicMaps;work.revision=sync.revision;}
      this.workspaces.set(domain,work);
    }
    return this.workspaces.get(domain);
  }
  cancel(entity) {
    const job=this.jobs.get(entity);
    if(job){this.jobs.delete(entity);entity._navigationPending=false;this.stats.cancelled++;}
  }
  request(owner,entity,targets,options) {
    if(!targets.length||!inside(Math.floor(entity.x),Math.floor(entity.y)))return false;
    const revision=navigationRevisionOf(owner),signature=options.kind+":"+targets.map(p=>p.join(",")).join(";");
    const old=this.jobs.get(entity);
    if(old&&old.signature===signature&&old.target===options.target&&old.priority===options.priority&&old.revision===revision){old.apply=options.apply;old.valid=options.valid;this.stats.merged++;return true;}
    this.cancel(entity);
    const job={owner,entity,targets:targets.map(p=>p.slice()),...options,revision,signature,serial:++this.serial,iterator:null};
    this.jobs.set(entity,job);entity._navigationPending=true;this.lanes[job.priority===0?0:1].push(job);
    this.stats.requested++;this.stats.peakPending=Math.max(this.stats.peakPending,this.jobs.size);
    // Novas ordens substituem as antigas; não acumulam mensagens de arrasto.
    if(this.lanes[0].length+this.lanes[1].length>this.jobs.size*2+64)this.compact();
    return true;
  }
  compact() {
    for(let lane=0;lane<2;lane++){
      this.lanes[lane]=this.lanes[lane].slice(this.heads[lane]).filter(j=>this.jobs.get(j.entity)===j);this.heads[lane]=0;
    }
  }
  live(job) {return this.jobs.get(job.entity)===job&&!job.entity.dead&&(!job.valid||job.valid());}
  pick() {
    // Oito trabalhos prioritários no máximo antes de dar vez à fila normal.
    const preferred=this.urgentRun>=8?1:0;
    for(const lane of [preferred,1-preferred]){
      while(this.heads[lane]<this.lanes[lane].length){
        const job=this.lanes[lane][this.heads[lane]++];
        if(this.live(job)){this.urgentRun=lane===0?this.urgentRun+1:0;return job;}
        if(this.jobs.get(job.entity)===job)this.cancel(job.entity);
      }
    }
    return null;
  }
  beginFrame(){this.frameManaged=true;this.frameQuanta=0;this.frameDeadline=null;}
  pump(dt) {
    this.clock+=Math.max(0,dt);
    const limit=this.frameManaged?16-this.frameQuanta:16;
    const passoOnline=typeof Lockstep!=="undefined"&&Lockstep.dentro;
    // Cada turno online avança a mesma quantidade de trabalho, em qualquer aparelho.
    const deadline=passoOnline?Infinity:this.frameManaged?(this.frameDeadline??(this.frameDeadline=performance.now()+2)):performance.now()+2;
    if(limit<=0||(!passoOnline&&performance.now()>=deadline))return;
    let quanta=0,finished=0;
    while(quanta<limit&&finished<32){
      let job=this.current;
      if(job&&!this.live(job)){if(this.jobs.get(job.entity)===job)this.cancel(job.entity);this.current=null;job=null;}
      if(!job){job=this.pick();if(!job)break;this.current=job;}
      const revision=navigationRevisionOf(job.owner);
      if(job.iterator&&revision!==job.revision){job.iterator=null;this.stats.restarted++;}
      if(!job.iterator){
        job.revision=revision;job.sx=Math.floor(job.entity.x);job.sy=Math.floor(job.entity.y);
        job.iterator=this.workspace(job.domain,job.owner).searchSteps(job.owner,job.sx,job.sy,job.targets);
      }
      const step=job.iterator.next();quanta++;
      if(step.done){
        let route=step.value;
        if(route){
          // A unidade pode ter continuado um trecho antigo enquanto o A* trabalhava.
          const x=Math.floor(job.entity.x),y=Math.floor(job.entity.y);
          const at=route.findIndex(p=>Math.floor(p[0])===x&&Math.floor(p[1])===y);
          if(at<0){job.iterator=null;this.stats.restarted++;continue;}
          route=route.slice(at);
        }
        this.jobs.delete(job.entity);job.entity._navigationPending=false;this.current=null;
        this.stats.completed++;if(!route)this.stats.failed++;finished++;
        job.apply(route,job.revision);
      }
      if(!passoOnline&&performance.now()>=deadline)break;
    }
    if(this.frameManaged)this.frameQuanta+=quanta;
    this.stats.quanta+=quanta;this.stats.peakQuanta=Math.max(this.stats.peakQuanta,quanta);
    if(this.heads.some((n,i)=>n>64&&n>this.lanes[i].length/2))this.compact();
  }
}

Object.assign(Village.prototype,{
  navigationQueue(){const world=this.world||this;return world.navigation||(world.navigation=new NavigationQueue(world));},
  cancelNavigation(entity){(this.world||this).navigation?.cancel(entity);},
  queueChaseRoute(unit,target,aim,targets){
    unit._navigationFailed=false;
    this.navigationQueue().request(this,unit,targets,{kind:"chase",domain:"land",priority:1,target,
      valid:()=>{const point=this.targetPoint(unit.x,unit.y,target);return unit.target===target&&this.isAlive(target)&&!unit.returning&&distanceSq(point.x,point.y,aim.x,aim.y)<=2.25;},
      apply:(route,revision)=>{
        unit.route=route?route.slice(1):[];unit.goal=route?[aim.x,aim.y]:null;unit._navChecked=revision;
        unit._navigationFailed=!route;
        unit._navFailure=route?null:{revision,target,x:Math.floor(aim.x),y:Math.floor(aim.y),until:this.navigationQueue().clock+.75};
      }});
  },
  queueGuardRoute(unit,targets){
    this.navigationQueue().request(this,unit,targets,{kind:"guard-return",domain:"land",priority:1,
      valid:()=>unit.guardReturning,apply:(route,revision)=>{unit.route=route?route.slice(1):[];unit.goal=route?unit.guardPoint.slice():null;unit._navChecked=revision;}});
  },
  queueReturnRoute(unit,targets){
    unit._navReturnTargets=targets;
    this.navigationQueue().request(this,unit,targets,{kind:"return",domain:"land",priority:1,
      valid:()=>unit.returning,apply:(route,revision)=>{unit.route=route?route.slice(1):[];unit.goal=null;unit._navChecked=revision;}
    });
  },
  chaseRouteReady(unit,target,aim){
    const failure=unit._navFailure;
    if(!failure)return true;
    const ready=failure.target!==target||failure.revision!==navigationRevisionOf(this)||failure.x!==Math.floor(aim.x)||failure.y!==Math.floor(aim.y)||this.navigationQueue().clock>=failure.until;
    if(ready){unit._navFailure=null;unit._navigationFailed=false;}return ready;
  },
  navigationRouteValid(entity){
    const revision=navigationRevisionOf(this);if(entity._navChecked===revision)return true;
    let x=Math.floor(entity.x),y=Math.floor(entity.y);
    for(const p of entity.route){
      const nx=Math.floor(p[0]),ny=Math.floor(p[1]);
      if((nx!==x||ny!==y)&&(this.blocked(nx,ny)||(nx!==x&&ny!==y&&(this.blocked(nx,y)||this.blocked(x,ny)))))return false;
      x=nx;y=ny;
    }
    entity._navChecked=revision;return true;
  }
});

(() => {
  const combat=Village.prototype.updateCombat,clear=Village.prototype.clear,updateWorker=Village.prototype.updateWorker;
  Village.prototype.updateCombat=function(dt){const result=combat.call(this,dt);if(!this.world){const audit=typeof AuditBot!=="undefined"&&AuditBot.active,t=audit?performance.now():0;this.navigationQueue().pump(dt);if(audit)AuditBot.measure("navigation",performance.now()-t);}return result;};
  Village.prototype.clear=function(worker){this.cancelNavigation(worker);worker._navWalk=null;return clear.call(this,worker);};
  Village.prototype.walk=function(worker,targets,arrival){
    if(!targets.length)return false;
    worker.route=[];worker.arrival=arrival;worker.travel=0;worker.state=arrival==="entregar"?"entregando":"andando";
    worker._navWalk={targets:targets.map(p=>p.slice()),arrival};
    return this.navigationQueue().request(this,worker,targets,{kind:"worker",domain:"land",priority:this.manualWorkOrder?0:1,
      valid:()=>this.workers.includes(worker),apply:(route,revision)=>{
        if(route){worker.route=route;worker._navChecked=revision;}
        else {this.clear(worker);this.onMessage("Não há caminho até o destino do trabalhador.");}
      }});
  };
  Village.prototype.updateWorker=function(worker,dt){
    if(worker._navigationPending)return;
    if(worker.route.length&&!this.navigationRouteValid(worker)&&worker._navWalk){this.walk(worker,worker._navWalk.targets,worker._navWalk.arrival);return;}
    return updateWorker.call(this,worker,dt);
  };
  Village.prototype.orderMove=function(unit,gx,gy){
    const tx=Math.floor(gx),ty=Math.floor(gy);if(!inside(tx,ty))return false;
    const targets=this.blocked(tx,ty)?this.around(tx,ty):[[tx,ty]];if(!targets.length)return false;
    unit.target=null;unit.pending=false;unit.returning=false;unit.guardReturning=false;unit.guardEngaged=false;unit.guardPoint=[unit.x,unit.y];unit.waterBlocked=false;unit.route=[];unit.goal=null;unit._navigationFailed=false;unit._navFailure=null;
    unit.order={kind:"move"};unit._navMove=[gx,gy];
    return this.navigationQueue().request(this,unit,targets,{kind:"move",domain:"land",priority:unit.team==="jogador"?0:1,
      valid:()=>unit.order?.kind==="move"&&!unit.target,
      apply:(route,revision)=>{unit.route=route?route.slice(1):[];unit.goal=route&&!this.blocked(tx,ty)?[gx,gy]:null;unit._navChecked=revision;if(!route){unit.order=null;unit._navMove=null;unit.guardPoint=[unit.x,unit.y];}}
    });
  };
  const attack=Village.prototype.attackWith,stop=Village.prototype.stopSquad;
  Village.prototype.attackWith=function(squad,...args){for(const u of squad.members){this.cancelNavigation(u);u._navFailure=null;u._navigationFailed=false;u._navMove=null;}return attack.call(this,squad,...args);};
  Village.prototype.stopSquad=function(squad){for(const u of squad.members){this.cancelNavigation(u);u._navMove=null;u._navFailure=null;u._navigationFailed=false;}return stop.call(this,squad);};
  const move=Village.prototype.moveUnit,updateUnit=Village.prototype.updateUnit;
  Village.prototype.moveUnit=function(unit,dt,speed,stopAt){
    if(unit._navigationPending&&!unit.route.length)return;
    if(unit.route.length&&!this.navigationRouteValid(unit)){
      if(unit.order?.kind==="move"&&unit._navMove)this.orderMove(unit,...unit._navMove);
      else if(unit.returning&&unit._navReturnTargets)this.queueReturnRoute(unit,unit._navReturnTargets);
      else {this.cancelNavigation(unit);unit.route=[];unit.goal=null;unit.repath=0;}
      return;
    }
    if(!unit._navigationPending&&!unit.route.length&&unit.goal&&!this.clearLine(unit.x,unit.y,...unit.goal)){
      if(unit.order?.kind==="move"&&unit._navMove)this.orderMove(unit,...unit._navMove);
      else {unit.goal=null;unit.repath=0;}
      return;
    }
    // Não entra numa linha direta ao acabar um trecho antigo enquanto aguarda o novo.
    const goal=unit.goal;if(unit._navigationPending)unit.goal=null;
    const result=move.call(this,unit,dt,speed,stopAt);
    if(unit._navigationPending)unit.goal=goal;return result;
  };
  Village.prototype.updateUnit=function(unit,dt){
    const job=(this.world||this).navigation?.jobs.get(unit);
    if(job&&!this.navigationQueue().live(job))this.cancelNavigation(unit);
    return updateUnit.call(this,unit,dt);
  };
  if(Village.prototype.routeBoat){
    Village.prototype.routeBoat=function(boat,x,y,state){
      const tx=Math.floor(x),ty=Math.floor(y);if(!inside(tx,ty)||!this.water.waterAt(tx,ty))return false;
      // Componentes diferentes nunca têm caminho; não aceita a ordem impossível.
      if(this.aquatic.labels[indexOfTile(tx,ty)]!==this.aquatic.labels[indexOfTile(Math.floor(boat.x),Math.floor(boat.y))])return false;
      boat.route=[];boat.castTime=0;boat.state=state;
      const enviada=this.navigationQueue().request(this.boatTerrain,boat,[[tx,ty]],{kind:"boat",domain:"water",priority:0,
        valid:()=>this.boats.includes(boat),apply:route=>{boat.route=route?route.slice(1):[];if(!route){boat.state="parado";boat.auto=false;}}
      });
      if(enviada&&state==="indo")boat.auto=false;
      return enviada;
    };
    const stopBoat=Village.prototype.stopFishingBoat;
    Village.prototype.stopFishingBoat=function(boat){this.cancelNavigation(boat);return stopBoat.call(this,boat);};
  }
})();

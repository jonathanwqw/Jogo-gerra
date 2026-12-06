"use strict";
// Executado depois de todos os registros de conteúdo e antes da primeira aldeia.
ContentDefinitions.register('unit',UNIT_TYPES);
ContentDefinitions.register('building',BUILDINGS);
ContentDefinitions.register('squad',SQUADS);
ContentDefinitions.register('worker',{aldeao:WORKER});
function architectureOf(v){const world=v.world||v;if(!world.architectureV49){const bus=new GameEventBus();world.architectureV49={bus,lifecycle:new EntityLifecycle(world,bus)};}return world.architectureV49;}
(()=>{
 const p=Village.prototype, kill=p.kill, remove=p.removeBuilding, complete=p.completeHouse;
 p.kill=function(entity,...args){const a=architectureOf(this);if(a.lifecycle.closed.has(entity))return;const result=kill.call(this,entity,...args);if(entity.dead)a.lifecycle.close(entity,entity.isBuilding?'building':entity.isWorker?'worker':'unit');return result;};
 p.removeBuilding=function(entity,...args){const existed=this.buildings.includes(entity);const result=remove.call(this,entity,...args);if(existed&&!this.buildings.includes(entity))architectureOf(this).lifecycle.close(entity,'building');return result;};
 p.completeHouse=function(entity,...args){const was=entity.done;const result=complete.call(this,entity,...args);if(!was&&entity.done)architectureOf(this).bus.emit('construcao.concluida',{id:entity.id??null,kind:entity.kind,team:entity.team??null});return result;};
 Ganchos.camada(Village.prototype, "update", "arquitetura-v49:eventos", update => function (dt) {const result=update.call(this,dt);if(!this.world){const a=architectureOf(this);a.lifecycle.flush();a.bus.flush();}return result;});
})();

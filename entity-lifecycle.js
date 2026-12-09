"use strict";
class EntityLifecycle {
  constructor(world,bus){this.world=world;this.bus=bus;this.closed=new WeakSet();this.pending=[];this.cleanups=new WeakMap();}
  own(entity,fn){if(this.closed.has(entity))throw Error('Entidade encerrada');let set=this.cleanups.get(entity);if(!set)this.cleanups.set(entity,set=new Set());set.add(fn);return ()=>set.delete(fn);}
  close(entity,category){if(!entity||this.closed.has(entity))return false;this.closed.add(entity);this.world.cancelNavigation?.(entity);this.world._hostileWake?.delete(entity);const index=this.world.combatSectors;if(index){const key=index.membership.get(entity);index.cells.get(key)?.delete(entity);index.membership.delete(entity);index.order.delete(entity);}this.bus.cancelOwner(entity);this.pending.push([entity,category]);return true;}
  flush(){const batch=this.pending;this.pending=[];for(const [entity,category] of batch){const set=this.cleanups.get(entity);this.cleanups.delete(entity);if(set)for(const fn of set)try{fn();}catch(e){this.bus.errors++;}this.bus.emit('entidade.removida',{id:entity.id??null,category,team:entity.team??null},true);}}
}

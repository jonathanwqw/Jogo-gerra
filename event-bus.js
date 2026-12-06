"use strict";
class GameEventBus {
  constructor(){this.listeners=new Map();this.queue=[];this.errors=0;}
  subscribe(type,fn,owner=null){let set=this.listeners.get(type);if(!set)this.listeners.set(type,set=new Set());const sub={fn,owner};set.add(sub);return ()=>{set.delete(sub);if(!set.size&&this.listeners.get(type)===set)this.listeners.delete(type);};}
  cancelOwner(owner){for(const [type,set] of this.listeners){for(const sub of set)if(sub.owner===owner)set.delete(sub);if(!set.size)this.listeners.delete(type);}}
  emit(type,data,immediate=false){if(!this.listeners.has(type))return;const event=Object.freeze({...data});if(immediate)this.dispatch(type,event);else this.queue.push([type,event]);}
  dispatch(type,data){const set=this.listeners.get(type);if(set)for(const sub of [...set])if(set.has(sub))try{sub.fn(data);}catch(e){this.errors++;}}
  flush(){const batch=this.queue;this.queue=[];for(const [type,data] of batch)this.dispatch(type,data);}
}

"use strict";
// Infraestrutura opt-in: nenhum objeto de gameplay migra sem medição.
class TemporaryObjectPool {
  constructor({limit=128,create=()=>({}),reset}){if(!Number.isInteger(limit)||limit<0||typeof reset!=='function')throw Error('Pool inválido');this.limit=limit;this.create=create;this.reset=reset;this.free=[];this.meta=new WeakMap();}
  acquire(prepare){const value=this.free.pop()||this.create();const old=this.meta.get(value);const generation=(old?.generation||0)+1;this.meta.set(value,{generation,active:true});try{prepare(value);}catch(e){this.release(value,generation);throw e;}return {value,generation};}
  valid(value,generation){const m=this.meta.get(value);return !!m&&m.active&&m.generation===generation;}
  release(value,generation){if(!this.valid(value,generation))return false;this.meta.get(value).active=false;this.reset(value);if(this.free.length<this.limit)this.free.push(value);return true;}
}

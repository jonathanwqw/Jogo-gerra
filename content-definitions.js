"use strict";
const ContentDefinitions = (()=>{
  const entries=new Map();
  function freeze(o,seen=new WeakSet()){if(o&&typeof o==='object'&&!seen.has(o)){seen.add(o);for(const v of Object.values(o))freeze(v,seen);Object.freeze(o);}return o;}
  function register(group,table){for(const [key,value] of Object.entries(table)){const id=group+':'+key;if(entries.has(id))throw Error('Definição duplicada '+id);entries.set(id,freeze(value));}Object.freeze(table);}
  return Object.freeze({register,get(id){if(!entries.has(id))throw Error('Definição desconhecida '+id);return entries.get(id);},ids:()=>Array.from(entries.keys())});
})();

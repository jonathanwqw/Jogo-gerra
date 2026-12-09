'use strict';
// Admission control: no stale queued frames; callers retain synchronous fallback.
const ParallelScheduler=(()=>{
 const now=()=>performance.now();
 const cores=Number(globalThis.navigator?.hardwareConcurrency)||2;
 const ceiling=cores>=4?2:1;
 let limit=1, good=0, lastSprite=-Infinity, cooldown=0;
 const active=new Map(), metrics={accepted:0,denied:0,completed:0,failed:0,peak:0};
 const costs={coast:30,sprite:15};
 // V72: canStart é só consulta. Antes gravava a preferência de sprites a cada
 // consulta (feita por unidade e por quadro), bloqueando a costa indefinidamente.
 // A preferência de 80 ms agora começa quando um sprite é de fato pedido.
 function canStart(kind){const t=now();
 return !globalThis.document?.hidden&&!active.has(kind)&&active.size<limit&&!(kind==='coast'&&limit===1&&t-lastSprite<80);}
 function acquire(kind){if(kind==='sprite')lastSprite=now();if(!canStart(kind)){metrics.denied++;return null;}const token={kind,start:now()};active.set(kind,token);metrics.accepted++;metrics.peak=Math.max(metrics.peak,active.size);return token;}
 function release(token,ok=true){if(!token||active.get(token.kind)!==token)return;active.delete(token.kind);const t=now(),elapsed=t-token.start;costs[token.kind]=costs[token.kind]*.8+elapsed*.2;
 if(ok){metrics.completed++;if(elapsed<80&&++good>=8&&t>=cooldown){limit=ceiling;good=0;}}else metrics.failed++;
 if(!ok||elapsed>150){limit=1;good=0;cooldown=t+5000;}}
 return Object.freeze({canStart,acquire,release,stats:()=>({...metrics,cores,ceiling,limit,active:active.size,costMs:{...costs}})});
})();

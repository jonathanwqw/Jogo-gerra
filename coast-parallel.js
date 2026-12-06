"use strict";
// One bounded background task; preferred visible frames retain synchronous priority.
const CoastParallel=(()=>{
 let lease=null;
 let idle=null,worker=null,pending=null,serial=0,disabled=false,completed=0,failures=0;
 const supported=()=>typeof Worker==='function'&&typeof OffscreenCanvas==='function'&&typeof ImageBitmap==='function';
 function stop(failed=false){if(lease){ParallelScheduler.release(lease,!failed);lease=null;}if(idle!==null){clearTimeout(idle);idle=null;}if(pending){clearTimeout(pending.timer);pending=null;}if(worker){worker.terminate();worker=null;}if(failed){disabled=true;failures++;}}
 function receive({data}){
  const images=data.images||[];
  try{
   if(!pending||data.id!==pending.id)return;
   const {atlas,frame}=pending;clearTimeout(pending.timer);pending=null;
   if(data.error||data.frame!==frame||images.length!==atlas.names.length||images.some(b=>b.width!==96||b.height!==64))throw Error('resultado inválido');
   if(!atlas.ready[frame]){for(let i=0;i<images.length;i++)atlas.layers.get(atlas.names[i]).getContext('2d').drawImage(images[i],(frame%8)*96,Math.floor(frame/8)*64);atlas.finishFrame(frame);completed++;}
   if(lease){ParallelScheduler.release(lease);lease=null;}
   if(atlas.built===atlas.frames)stop();else idle=setTimeout(()=>stop(),5000);
  }catch(e){stop(true);}finally{for(const b of images)if(b&&typeof b.close==='function')b.close();}
 }
 function schedule(atlas){
  if(disabled||!supported())return false;
  if(pending)return pending.atlas===atlas;
  const frame=atlas.ready.findIndex(x=>!x);if(frame<0)return false;
  if(typeof ParallelScheduler!=="undefined"){lease=ParallelScheduler.acquire("coast");if(!lease)return false;}
  try{if(idle!==null){clearTimeout(idle);idle=null;}if(!worker){worker=new Worker('coast-worker.js');worker.onmessage=receive;worker.onerror=()=>stop(true);worker.onmessageerror=()=>stop(true);}
   const id=++serial;pending={id,atlas,frame,timer:setTimeout(()=>stop(true),3000)};worker.postMessage({id,frame});return true;
  }catch(e){stop(true);return false;}
 }
 if(typeof addEventListener==='function')addEventListener('pagehide',()=>stop());
 return Object.freeze({schedule,stop:()=>stop(),stats:()=>({supported:supported(),disabled,pending:!!pending,completed,failures})});
})();

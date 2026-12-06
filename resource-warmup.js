'use strict';
// Warm only the current renderer, one bounded idle slice at a time.
const ResourceWarmup=(()=>{
 let generation=0,scheduled=0,finished=0,active=null;
 function coast(renderer){
  if(typeof requestIdleCallback!=='function')return;
  const token=++generation;active=renderer;
  function step(deadline){
   if(token!==generation||active!==renderer)return;
   if(document.hidden){active=null;return;}
   if(deadline.timeRemaining()<4){requestIdleCallback(step);return;}
   if(!renderer.coastAtlas)renderer.coastAtlas=new CoastWaveAtlas();
   const atlas=renderer.coastAtlas;
   if(atlas.built===atlas.frames){finished++;active=null;return;}
   atlas.advance(performance.now()+Math.min(2,deadline.timeRemaining()));
   setTimeout(()=>{if(token===generation)requestIdleCallback(step);},80);
  }
  scheduled++;requestIdleCallback(step);
 }
 if(typeof addEventListener==='function')addEventListener('pagehide',()=>{generation++;active=null;});
 return Object.freeze({coast,cancel(){generation++;active=null;},stats:()=>({scheduled,finished,active:!!active})});
})();

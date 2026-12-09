"use strict";
// Seconds of simulation, monotonic milliseconds at the boundary. Semi-fixed
// substeps preserve smooth motion at normal FPS, while bounding catch-up work.
const GameClock=(()=>{
 const MAX_STEP=.05, MAX_REAL=.25, MAX_STEPS=16, BUDGET_MS=8, EPS=1e-9;
 function create(initial=performance.now(), measure=()=>performance.now()){
  let last=initial,debt=0,dropped=0,steps=0,frames=0,budgetStops=0,advanced=0,lastDelta=0;
  function reset(now){dropped+=debt;debt=0;last=now;lastDelta=0;}
  function tick(now,speed,blocked,update){
   if(!Number.isFinite(now)||now<last)return 0;
   if(blocked){reset(now);return 0;}
   const raw=(now-last)/1000;last=now;frames++;
   const rate=Number.isFinite(speed)?Math.max(0,Math.min(8,speed)):1;
   const elapsed=Math.min(raw,MAX_REAL);dropped+=(raw-elapsed)*rate;
   const cap=Math.max(.25,MAX_REAL*rate+.2);
   debt+=elapsed*rate;if(debt>cap){dropped+=debt-cap;debt=cap;}
   const start=measure();let count=0,used=0;
   while(debt>EPS&&count<MAX_STEPS){
    if(count&&measure()-start>=BUDGET_MS){budgetStops++;break;}
    const dt=Math.min(debt,MAX_STEP);update(dt);debt-=dt;used+=dt;count++;
   }
   if(debt<EPS)debt=0;steps+=count;advanced+=used;lastDelta=used;return used;
  }
  return Object.freeze({tick,reset,stats:()=>({frames,steps,advancedSeconds:advanced,debtSeconds:debt,droppedSeconds:dropped,budgetStops,lastDelta,stepLimit:MAX_STEP,budgetMs:BUDGET_MS})});
 }
 return Object.freeze({create});
})();

"use strict";
(() => {
  const scenes=[],byId=id=>document.getElementById(id),layers=new Set([...document.querySelectorAll('[data-layer]')].map(input=>input.dataset.layer));
  let elapsed=0,paused=false,last=performance.now(),lastReport=0,night=false;
  for(const card of document.querySelectorAll('.scene')){
    const world=new Village(()=>{},{empty:true});world.hall.x=120;world.hall.y=120;world.water=createCoastTestWater(card.dataset.shape);
    const canvas=card.querySelector('canvas'),mini=document.createElement('canvas');mini.width=180;mini.height=100;
    const view=new VillageMap(canvas,mini,world);view.resize();view.scale=1;view.centerOn(card.dataset.shape==='inlet'?83:80,80);view.coastLayers=layers;
    view.waterRenderer=new WaterRenderer(view);view.waterRenderer.coastPilot=new CoastPilot(world.water,{x:80,y:80},true);
    const scene={view,world,canvas,card,visible:true,dirty:true,draws:0,totalMs:0,maxMs:0,home:[card.dataset.shape==='inlet'?83:80,80]};scenes.push(scene);
    let drag=null;canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);});
    canvas.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;view.pan(e.clientX-drag.x,e.clientY-drag.y);drag.x=e.clientX;drag.y=e.clientY;scene.dirty=true;});
    const stop=e=>{if(drag?.id===e.pointerId)drag=null;};canvas.addEventListener('pointerup',stop);canvas.addEventListener('pointercancel',stop);
    new ResizeObserver(()=>{view.resize();scene.dirty=true;}).observe(canvas);
    if(typeof IntersectionObserver!=='undefined')new IntersectionObserver(entries=>{scene.visible=entries[0].isIntersecting;if(scene.visible)scene.dirty=true;}).observe(card);
  }
  function pause(value){paused=value;byId('pause').textContent=paused?'Retomar':'Pausar';}
  byId('pause').addEventListener('click',()=>pause(!paused));
  byId('reset').addEventListener('click',()=>{for(const s of scenes){s.view.centerOn(...s.home);s.dirty=true;}});
  byId('night').addEventListener('change',e=>{night=e.target.checked;for(const s of scenes)s.dirty=true;});
  byId('zoom').addEventListener('change',e=>{for(const s of scenes){s.view.scale=Number(e.target.value);s.dirty=true;}});
  byId('time').addEventListener('input',e=>{pause(true);elapsed=Number(e.target.value);for(const s of scenes)s.dirty=true;});
  for(const input of document.querySelectorAll('[data-layer]'))input.addEventListener('change',()=>{if(input.checked)layers.add(input.dataset.layer);else layers.delete(input.dataset.layer);for(const s of scenes){s.view.waterRenderer.foamKey='';s.dirty=true;}});
  function frame(now){
    const dt=Math.min(.1,Math.max(0,(now-last)/1000));last=now;if(!paused)elapsed+=dt;
    for(const s of scenes){
      if(!s.visible)continue;
      const warming=!s.view.waterRenderer.coastAtlas||s.view.waterRenderer.coastAtlas.built<32||[...s.view.chunks.values()].some(chunk=>!chunk.ready);
      if(paused&&!s.dirty&&!warming)continue;
      const begin=performance.now(),v=s.view,ctx=v.ctx;s.world.time=(night?720:0)+elapsed;activeVisualView=v;
      ctx.setTransform(v.dpr,0,0,v.dpr,0,0);ctx.clearRect(0,0,v.width,v.height);ctx.translate(v.rect.x-v.camera.x*v.scale,v.rect.y-v.camera.y*v.scale);ctx.scale(v.scale,v.scale);
      v.drawGround(ctx,false);ctx.setTransform(v.dpr,0,0,v.dpr,0,0);drawEnvironment(v);
      const cost=performance.now()-begin;s.totalMs+=cost;s.maxMs=Math.max(s.maxMs,cost);s.draws++;s.dirty=false;
    }
    if(now-lastReport>250){lastReport=now;const phase=elapsed%4,label=phase.toFixed(2).replace('.',',')+' s';if(byId('clock').textContent!==label)byId('clock').textContent=label;if(!paused)byId('time').value=phase;
      for(const s of scenes){const ready=s.view.waterRenderer.coastAtlas?.built||0;const output=s.card.querySelector('output'),text=ready<32?'Preparando camadas: '+ready+'/32 quadros':!s.draws?(paused?'Em pausa · camadas prontas':'Fora da tela'):'CPU de desenho: '+(s.totalMs/s.draws).toFixed(2)+' ms · pico '+s.maxMs.toFixed(2)+' ms';if(output.textContent!==text)output.textContent=text;s.totalMs=0;s.maxMs=0;s.draws=0;}
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();

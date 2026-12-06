"use strict";
// Visual-only sprites, native 96x96 pixels, 2 world units per pixel.
// The 2x2 logical footprint, construction animation and rules stay unchanged.
const HouseV60 = (() => {
  const originalDraw = drawHouse, originalWindows = buildingWindows;
  const images = new Array(4), windowCache = new WeakMap();
  const walls = [23,30,38,46], peaks = [44,55,65,76];
  const stage = level => Math.max(1, Math.min(4, Math.floor(Number(level) || 1)));
  function load() {
    if (typeof Image !== 'function') return;
    for (let i=0;i<4;i++) if (!images[i]) {
      const img = new Image(); images[i]=img;
      img.src = `sprites/casas/casa-${i+1}.png`;
    }
  }
  function ready(n) { const img=images[n-1]; return Boolean(img && img.complete && img.naturalWidth===96 && img.naturalHeight===96); }
  function ownerOf(b) { return b.owner || (b.team === 'rival' ? activeVisualView?.village?.rival : activeVisualView?.village); }
  function windows(b,n) {
    const cached=windowCache.get(b);
    if(cached && cached.n===n && cached.x===b.x && cached.y===b.y) return cached.windows;
    const edge=n>=3?1.81:1.77;
    const list=[{x:b.x+(n>=3?.35:.39),y:b.y+edge,z:n>=3?19:14,width:.36,height:n>=3?10:8,side:false,r:55},
      {x:b.x+edge,y:b.y+(n>=3?.49:.51),z:n>=3?26:16,width:.38,height:n>=3?10:8,side:true,r:63}];
    if(n===4)list.push({x:b.x+edge,y:b.y+1.15,z:26,width:.38,height:10,side:true,r:55});
    for(const light of list){[light.px,light.py]=project(light.side?light.x:light.x+light.width/2,light.side?light.y+light.width/2:light.y,light.z);}
    windowCache.set(b,{n,x:b.x,y:b.y,windows:list});return list;
  }
  buildingWindows=function(b,level){
    const n=stage(level);
    if(b.isHall || b.kind!=='casa' || !ready(n))return originalWindows(b,level);
    return windows(b,n);
  };
  drawHouse=function(ctx,b,ghost=null){
    const n=stage(ownerOf(b)?.hall?.level);
    if((!b.done&&!ghost) || !ready(n)) return originalDraw(ctx,b,ghost);
    const [px,py]=project(b.x,b.y), [cx,cy]=project(b.x+1,b.y+1);
    if(ghost)polygon(ctx,diamond(b.x,b.y,2),ghost==='ok'?'#9fe08a55':'#ff7a6655',ghost==='ok'?'#c9f7a8':'#ff9c88',2);
    else oval(ctx,cx+6,cy+7,58,21,'#41452b58');
    ctx.save();
    if(ghost)ctx.globalAlpha=.62;
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(images[n-1],px-96,py-104,192,192);
    ctx.restore();
    if(!ghost)drawBuildingEmission(ctx,b,n);
    const a=n>=3?.05:.10, e=n>=3?1.94:1.90;
    const points=diamond(b.x,b.y,2).concat(diamond(b.x+a,b.y+a,e-a,e-a,walls[n-1]+2),[project(b.x+1,b.y+a,peaks[n-1]),project(b.x+1,b.y+e,peaks[n-1])]);
    if(n>=2)points.push(project(b.x+1.3,b.y+.6,peaks[n-1]+9));
    return hullShape(points);
  };
  load();
  return Object.freeze({load,stage,ready,stats:()=>({loaded:images.filter((_,i)=>ready(i+1)).length,total:4,nativeWidth:96,nativeHeight:96})});
})();

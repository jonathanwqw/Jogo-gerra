"use strict";

// Sprites independentes, construídos uma vez: areia, sombra submersa, lâmina d'água,
// espuma residual, crista de espuma e reflexos de superfície. Um relógio sincroniza tudo.
class WaterSpriteAtlas {
  constructor() { this.frames=32;this.columns=8;this.size=128;this.layers=new Map();this.make(); }
  canvas(w,h){const c=document.createElement("canvas");c.width=w;c.height=h;return c;}
  fadeEnds(ctx,w,h){ctx.globalCompositeOperation="destination-in";const g=ctx.createLinearGradient(0,0,w,0);g.addColorStop(0,"#fff0");g.addColorStop(.075,"#fff");g.addColorStop(.925,"#fff");g.addColorStop(1,"#fff0");ctx.fillStyle=g;ctx.fillRect(0,0,w,h);ctx.globalCompositeOperation="source-over";}
  make(){
    const W=this.size,H=this.size;
    for(const name of ["sand","shadow"]){const c=this.canvas(W,H),ctx=c.getContext("2d"),g=ctx.createLinearGradient(0,0,0,H);
      if(name==="sand"){
        g.addColorStop(0,"#d8c99500");g.addColorStop(.14,"#d8c995b3");g.addColorStop(.31,"#dbc996f5");g.addColorStop(.48,"#c4b688fa");g.addColorStop(.61,"#a4b59bbb");g.addColorStop(.8,"#6ba8a04d");g.addColorStop(1,"#6ba8a000");
      }else{g.addColorStop(0,"#123d4400");g.addColorStop(.48,"#123d4400");g.addColorStop(.61,"#123d444a");g.addColorStop(.76,"#154b4c29");g.addColorStop(1,"#154b4c00");}
      ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
      if(name==="sand")for(let i=0;i<180;i++){const x=hash(i+33,11)*W,y=17+hash(i+7,97)*62;ctx.fillStyle=i%3?"#88794d24":"#fff0bc47";ctx.fillRect(x,y,.8+(i%2)*.5,.7);}
      this.fadeEnds(ctx,W,H);this.layers.set(name,c);
    }
    for(const name of ["wash","foamBack","foamFront"]){
      const atlas=this.canvas(W*this.columns,H*4),actx=atlas.getContext("2d");
      for(let f=0;f<this.frames;f++){
        const frame=this.canvas(W,H),ctx=frame.getContext("2d"),theta=f/this.frames*Math.PI*2,run=.5-.5*Math.cos(theta),crest=82-run*39;
        if(name==="wash"){
          const g=ctx.createLinearGradient(0,crest-7,0,H);g.addColorStop(0,"#9fd8c400");g.addColorStop(.12,"rgba(109,185,173,"+(.2+run*.15)+")");g.addColorStop(.55,"#448e9b28");g.addColorStop(1,"#38778800");ctx.fillStyle=g;ctx.fillRect(0,crest-7,W,H-crest+7);
          ctx.strokeStyle="rgba(185,224,202,"+(.12+run*.15)+")";ctx.lineWidth=2;ctx.beginPath();
          for(let x=0;x<=W;x+=4){const y=crest+6+Math.sin(x/W*Math.PI*2+theta)*2;if(!x)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.stroke();
        }else{
          const back=name==="foamBack",offset=back?13:0,alpha=back?.1+run*.18:.29+run*.6;
          const stroke=(width,opacity)=>{ctx.beginPath();for(let x=0;x<=W;x+=3){const y=crest+offset+Math.sin(x/W*Math.PI*2+theta*.4)*1.7;if(!x)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.lineWidth=width;ctx.strokeStyle="rgba(240,250,226,"+opacity+")";ctx.stroke();};
          if(!back)stroke(14,alpha*.15);stroke(back?2.5:6.2,alpha);if(!back)stroke(1.9,alpha*.8);
          for(let n=0;n<14;n++){const x=(n+.5)/14*W,y=crest+offset+3+hash(n+17,5)*10;ctx.beginPath();ctx.ellipse(x,y,1+hash(n,6)*1.4,.7+hash(n,19),0,0,Math.PI*2);ctx.fillStyle="rgba(239,249,222,"+(alpha*(.22+hash(n,12)*.25))+")";ctx.fill();}
        }
        this.fadeEnds(ctx,W,H);actx.drawImage(frame,(f%this.columns)*W,Math.floor(f/this.columns)*H);
        frame.width=0;frame.height=0;
      }
      this.layers.set(name,atlas);
    }
    const surface=this.canvas(256,128),sctx=surface.getContext("2d");
    for(let n=0;n<40;n++){
      const x=hash(n+3,17)*256,y=hash(n+29,31)*128,length=8+hash(n+61,47)*30;
      sctx.beginPath();sctx.moveTo(x,y);sctx.bezierCurveTo(x+length*.25,y-2,x+length*.7,y+2,x+length,y);sctx.strokeStyle=n%3?"#c7e3d729":"#183f4d21";sctx.lineWidth=n%3?1.1:1.7;sctx.stroke();
    }
    this.layers.set("surface",surface);
    const flow=this.canvas(64,24),fctx=flow.getContext("2d");
    for(let n=0;n<3;n++){fctx.beginPath();fctx.moveTo(8+n*3,5+n*6);fctx.quadraticCurveTo(31,1+n*6,54-n*4,6+n*6);fctx.strokeStyle=n===1?"#d7ede066":"#aacfc53d";fctx.lineWidth=n===1?1.3:1;fctx.stroke();}this.layers.set("flow",flow);
  }
  strip(ctx,name,segment,frame=0){
    const W=this.size,H=this.size,atlas=this.layers.get(name),[x,y]=project(...segment.p),[qx,qy]=project(...segment.q),[nx,ny]=project(segment.nx,segment.ny);
    // v=0 é areia seca, v=1 é água: o sprite ocupa 1,8 tiles normais à margem.
    ctx.save();ctx.transform((qx-x)*1.06/W,(qy-y)*1.06/W,nx*1.8/H,ny*1.8/H,x-(qx-x)*.03-nx*.9,y-(qy-y)*.03-ny*.9);
    const animated=name==="wash"||name==="foamBack"||name==="foamFront";
    ctx.drawImage(atlas,animated?(frame%this.columns)*W:0,animated?Math.floor(frame/this.columns)*H:0,W,H,0,0,W,H);ctx.restore();
  }
}

// Ciclo costeiro: a água avança, quebra, deixa espuma e a areia seca depois.
function coastWaveState(phase){
  const p=((phase%1)+1)%1,smooth=(a,b,v)=>{const k=clamp((v-a)/(b-a),0,1);return k*k*(3-2*k);};
  const advance=smooth(.08,.62,p),retreat=smooth(.62,.98,p),run=advance*(1-retreat);
  return {phase:p,run,front:.9-.55*run,swell:.94-.5*smooth(.02,.55,p),
    swellAlpha:smooth(.01,.13,p)*(1-smooth(.52,.69,p)),
    breaking:smooth(.28,.49,p)*(1-smooth(.64,.83,p)),
    residual:smooth(.46,.63,p)*(1-smooth(.77,1,p)),
    residualY:.37+.24*retreat,wet:.12+.65*smooth(.2,.58,p)*(1-smooth(.73,1,p))};
}
class CoastPilot {
  constructor(water,point,all=false){
    this.all=all;this.center=null;this.inner=12;this.outer=18;this.weights=new WeakMap();this.geometry=new WeakMap();this.sandGeometry=new WeakMap();
    const points=new Map(),key=p=>p[0].toFixed(5)+","+p[1].toFixed(5);
    for(const seg of water.segments)for(const p of [seg.p,seg.q]){const k=key(p);let sum=points.get(k);if(!sum){sum={x:0,y:0};points.set(k,sum);}sum.x+=seg.nx;sum.y+=seg.ny;}
    for(const seg of water.segments){
      const normal=p=>{const sum=points.get(key(p)),length=Math.hypot(sum.x,sum.y);return length>1e-6?[sum.x/length,sum.y/length]:[seg.nx,seg.ny];};
      const pn=normal(seg.p),qn=normal(seg.q),dx=(seg.q[0]-seg.p[0])*.02,dy=(seg.q[1]-seg.p[1])*.02; // V77: sobra mínima nas emendas
      const quad=[project(seg.p[0]-dx-pn[0]*1.1,seg.p[1]-dy-pn[1]*1.1),project(seg.q[0]+dx-qn[0]*1.1,seg.q[1]+dy-qn[1]*1.1),project(seg.q[0]+dx+qn[0]*1.1,seg.q[1]+dy+qn[1]*1.1),project(seg.p[0]-dx+pn[0]*1.1,seg.p[1]-dy+pn[1]*1.1)];
      this.geometry.set(seg,quad);const t=(1-1.8/2.2)/2,blend=(a,b)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
      this.sandGeometry.set(seg,[blend(quad[0],quad[3]),blend(quad[1],quad[2]),blend(quad[2],quad[1]),blend(quad[3],quad[0])]);
    }
    if(all)return;
    let nearest=Infinity;
    for(const seg of water.segments){
      if(Math.min(seg.x,seg.y,SIZE-seg.x,SIZE-seg.y)>13)continue;
      const wx=clamp(Math.floor(seg.x+seg.nx*.8),0,SIZE-1),wy=clamp(Math.floor(seg.y+seg.ny*.8),0,SIZE-1);
      if(water.lakeMask[indexOfTile(wx,wy)])continue;
      const d=distanceSq(seg.x,seg.y,point.x,point.y);if(d<nearest){nearest=d;this.center={x:seg.x,y:seg.y};}
    }
    if(!this.center)return;
    for(const seg of water.segments){
      if(Math.min(seg.x,seg.y,SIZE-seg.x,SIZE-seg.y)>13)continue;
      const x=clamp(Math.floor(seg.x+seg.nx*.8),0,SIZE-1),y=clamp(Math.floor(seg.y+seg.ny*.8),0,SIZE-1);if(water.lakeMask[indexOfTile(x,y)])continue;
      const d=Math.hypot(seg.x-this.center.x,seg.y-this.center.y),t=clamp((this.outer-d)/(this.outer-this.inner),0,1);
      if(t)this.weights.set(seg,t*t*(3-2*t));
    }
  }
  weight(segment){return this.all?1:this.weights.get(segment)||0;}
}
function paintCoastRibbon(ctx,atlas,sx,sy,W,H,quad){
  const [p,q,r,s]=quad;
      const triangle=(one,two,three,a,b,c,d)=>{
        ctx.save();ctx.beginPath();ctx.moveTo(...one);ctx.lineTo(...two);ctx.lineTo(...three);ctx.closePath();ctx.clip();ctx.transform(a,b,c,d,p[0],p[1]);ctx.drawImage(atlas,sx,sy,W,H,0,0,W,H);ctx.restore();
      };
      // Uma margem reta usa uma única transformação; curvas unem as normais dos vértices.
      if(Math.abs(p[0]+r[0]-q[0]-s[0])+Math.abs(p[1]+r[1]-q[1]-s[1])<1e-5){ctx.save();ctx.transform((q[0]-p[0])/W,(q[1]-p[1])/W,(s[0]-p[0])/H,(s[1]-p[1])/H,p[0],p[1]);ctx.drawImage(atlas,sx,sy,W,H,0,0,W,H);ctx.restore();}
      else {triangle(p,q,r,(q[0]-p[0])/W,(q[1]-p[1])/W,(r[0]-q[0])/H,(r[1]-q[1])/H);triangle(p,r,s,(r[0]-s[0])/W,(r[1]-s[1])/W,(s[0]-p[0])/H,(s[1]-p[1])/H);}
}
class CoastWaveAtlas {
  constructor(){
    this.frames=32;this.columns=8;this.width=96;this.height=64;this.layers=new Map();this.ready=new Uint8Array(this.frames);this.built=0;this.cursor=0;
    this.names=["wetSand","waveShadow","wash","waveLight","foamBack","foamFront"];
    for(const name of this.names){const canvas=document.createElement("canvas");canvas.width=this.width*this.columns;canvas.height=this.height*4;this.layers.set(name,canvas);}
    this.tile=document.createElement("canvas");this.tile.width=this.width;this.tile.height=this.height;
  }
  advance(deadline,preferred=[]){
    for(const frame of preferred)if(!this.ready[frame]&&performance.now()<=deadline)this.buildFrame(frame);
    if(this.built===this.frames)return;
    if(typeof CoastParallel!=="undefined"&&CoastParallel.schedule(this))return;
    while(this.built<this.frames&&performance.now()<=deadline){const f=this.cursor++%this.frames;if(!this.ready[f])this.buildFrame(f);}
  }
  buildFrame(frame){
    if(this.ready[frame])return;
    CoastFrameKernel.draw(this,frame);this.finishFrame(frame);
  }
  finishFrame(frame){
    if(this.ready[frame])return;
    this.ready[frame]=1;this.built++;
    if(typeof MediaMonitor!=="undefined"&&MediaMonitor.enabled)MediaMonitor.add("waterFrames");
  }
  strip(ctx,name,seg,frame,quad){
    const W=this.width,H=this.height,atlas=this.layers.get(name),sx=(frame%this.columns)*W,sy=Math.floor(frame/this.columns)*H;
    if(quad){paintCoastRibbon(ctx,atlas,sx,sy,W,H,quad);return;}
    this.stripFlat(ctx,name,seg,frame);
  }
  stripFlat(ctx,name,seg,frame){
    const W=this.width,H=this.height,[x,y]=project(...seg.p),[qx,qy]=project(...seg.q),[nx,ny]=project(seg.nx,seg.ny);
    ctx.save();ctx.transform((qx-x)*1.18/W,(qy-y)*1.18/W,nx*2.2/H,ny*2.2/H,x-(qx-x)*.09-nx*1.1,y-(qy-y)*.09-ny*1.1);
    ctx.drawImage(this.layers.get(name),(frame%this.columns)*W,Math.floor(frame/this.columns)*H,W,H,0,0,W,H);ctx.restore();
  }
}

class WaterRenderer {
  constructor(view){this.view=view;this.water=view.village.water;this.atlas=new WaterSpriteAtlas();this.shoreCache=new Map();this.frame=0;this.maskKey="";this.stats={maskBuilds:0,shoreBuilds:0,foamRenders:0,coastFrames:0};
    const hall=view.village.hall;this.coastPilot=new CoastPilot(this.water,{x:hall.x+2,y:hall.y+2});
    if(typeof ResourceWarmup!=="undefined")ResourceWarmup.coast(this);
    this.planMask=document.createElement("canvas");this.planMask.width=SIZE;this.planMask.height=SIZE;const mask=this.planMask.getContext("2d");mask.fillStyle="#fff";for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++)if(this.water.wet[indexOfTile(x,y)])mask.fillRect(x,y,1,1);}
  visibleTileBounds(pad=2){
    const v=this.view,[l,t]=v.worldAt(0,0),[r,b]=v.worldAt(v.width,v.height),corners=[[l,t],[r,t],[l,b],[r,b]].map(p=>unproject(...p));
    return {left:Math.max(0,Math.floor(Math.min(...corners.map(p=>p[0])))-pad),right:Math.min(SIZE-1,Math.ceil(Math.max(...corners.map(p=>p[0])))+pad),top:Math.max(0,Math.floor(Math.min(...corners.map(p=>p[1])))-pad),bottom:Math.min(SIZE-1,Math.ceil(Math.max(...corners.map(p=>p[1])))+pad)};
  }
  background(ctx){
    const v=this.view,[l,t]=v.worldAt(0,0),[r,b]=v.worldAt(v.width,v.height);
    ctx.fillStyle="#245b6a";ctx.fillRect(l-2,t-2,r-l+4,b-t+4);
    const image=this.atlas.layers.get("surface"),offset=v.village.time*1.5;
    if(!this.oceanPattern)this.oceanPattern=ctx.createPattern(image,"repeat");
    ctx.save();ctx.translate(offset,offset*.25);ctx.globalAlpha=.6;ctx.fillStyle=this.oceanPattern;
    ctx.fillRect(l-offset-2,t-offset*.25-2,r-l+4,b-t+4);ctx.restore();
  }

  ensureMask(bounds){
    const v=this.view,key=[v.width,v.height,v.camera.x,v.camera.y,v.scale,this.water.seed].join(":");if(this.maskKey===key)return;
    this.maskKey=key;this.stats.maskBuilds++;
    if(!this.mask){this.mask=document.createElement("canvas");this.surface=document.createElement("canvas");}
    const width=Math.max(1,Math.ceil(v.width*.5)),height=Math.max(1,Math.ceil(v.height*.5));
    if(this.mask.width!==width||this.mask.height!==height){this.mask.width=width;this.mask.height=height;this.surface.width=width;this.surface.height=height;}
    const ctx=this.mask.getContext("2d");ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,width,height);
    ctx.setTransform(TILE_X*v.scale*.5,TILE_Y*v.scale*.5,-TILE_X*v.scale*.5,TILE_Y*v.scale*.5,(v.rect.x-v.camera.x*v.scale)*.5,(v.rect.y-v.camera.y*v.scale)*.5);
    ctx.imageSmoothingEnabled=false;ctx.drawImage(this.planMask,0,0);ctx.imageSmoothingEnabled=true;
  }

  movingSurface(bounds){
    const v=this.view;this.ensureMask(bounds);const canvas=this.surface,ctx=canvas.getContext("2d"),time=v.village.time;
    const surfaceKey=this.maskKey+":"+Math.floor(time*8);
    if(this.surfaceFrameKey!==surfaceKey){
    ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation="source-over";ctx.clearRect(0,0,canvas.width,canvas.height);
    const texture=this.atlas.layers.get("surface"),drift=time*.8,scale=Math.max(.2,v.scale)*.5;
    const w=256*scale,h=128*scale,ox=((v.rect.x-v.camera.x*v.scale)*.5+drift*scale)%w,oy=((v.rect.y-v.camera.y*v.scale)*.5+drift*.23*scale)%h;
    if(!this.surfacePattern)this.surfacePattern=ctx.createPattern(texture,"repeat");
    ctx.setTransform(scale,0,0,scale,ox,oy);ctx.fillStyle=this.surfacePattern;ctx.fillRect(-ox/scale,-oy/scale,canvas.width/scale,canvas.height/scale);ctx.setTransform(1,0,0,1,0,0);
    ctx.save();ctx.setTransform(v.scale*.5,0,0,v.scale*.5,(v.rect.x-v.camera.x*v.scale)*.5,(v.rect.y-v.camera.y*v.scale)*.5);
    const sprite=this.atlas.layers.get("flow");
    for(const stream of this.water.streams){
      for(let n=0;n<Math.ceil(stream.length/4);n++){
        const distance=(time*.7+n*4)%stream.length,points=stream.points;let left=0,right=points.length-1;
        while(left+1<right){const mid=(left+right)>>1;if(points[mid].s<distance)left=mid;else right=mid;}
        const a=points[left],b=points[right],f=(distance-a.s)/Math.max(.001,b.s-a.s),x=a.x+(b.x-a.x)*f,y=a.y+(b.y-a.y)*f;
        if(x<bounds.left||x>bounds.right||y<bounds.top||y>bounds.bottom)continue;
        const tile=indexOfTile(Math.floor(x),Math.floor(y));if(this.water.lakeMask[tile])continue;
        const [px,py]=project(x,y),[dx,dy]=project(b.x-a.x,b.y-a.y);
        ctx.save();ctx.translate(px,py);ctx.rotate(Math.atan2(dy,dx));ctx.globalAlpha=.55;ctx.drawImage(sprite,-14,-5,28,10);ctx.restore();
      }
    }
    ctx.restore();ctx.globalCompositeOperation="destination-in";ctx.drawImage(this.mask,0,0);ctx.globalCompositeOperation="source-over";
    this.surfaceFrameKey=surfaceKey;this.stats.surfaceBuilds=(this.stats.surfaceBuilds||0)+1;
    }
    const target=v.ctx;target.save();target.setTransform(v.dpr,0,0,v.dpr,0,0);target.drawImage(canvas,0,0,v.width,v.height);target.restore();
  }
  makeShoreChunk(key,segments){
    this.shoreGeometryRevision=(this.shoreGeometryRevision||0)+1;this.stats.shoreBuilds++;
    const [cx,cy]=key.split(",").map(Number),b=chunkBounds(cx,cy),pad=58;
    const bounds={left:b.left-pad,top:b.top-pad,right:b.right+pad,bottom:b.bottom+pad};
    const canvas=document.createElement("canvas");canvas.width=Math.ceil((bounds.right-bounds.left)*.5);canvas.height=Math.ceil((bounds.bottom-bounds.top)*.5);
    const ctx=canvas.getContext("2d");ctx.scale(.5,.5);ctx.translate(-bounds.left,-bounds.top);
    // V77: as fitas por trecho se sobrepunham 9% nas emendas e marcavam listras
    // ("dentes") a cada losango; agora a sobra é mínima (2%).
    for(const layer of ["sand","shadow"])for(const seg of segments){
      const weight=this.coastPilot.weight(seg);
      if(weight<1){ctx.globalAlpha=1-weight;this.atlas.strip(ctx,layer,seg);}
      if(weight>0){ctx.globalAlpha=weight;paintCoastRibbon(ctx,this.atlas.layers.get(layer),0,0,this.atlas.size,this.atlas.size,this.coastPilot.sandGeometry.get(seg));}
      ctx.globalAlpha=1;
    }
    return {canvas,bounds,used:this.frame};
  }
  draw(ctx){
    this.frame++;this.shoreFramePending=false;const v=this.view,bounds=this.visibleTileBounds(4),groups=[];
    this.movingSurface(bounds);const deadline=performance.now()+2;
    const [vl,vt]=v.worldAt(0,0),[vr,vb]=v.worldAt(v.width,v.height);
    for(let cy=Math.floor(bounds.top/16);cy<=Math.floor(bounds.bottom/16);cy++)for(let cx=Math.floor(bounds.left/16);cx<=Math.floor(bounds.right/16);cx++){
      const box=chunkBounds(cx,cy);if(box.right<vl-80||box.left>vr+80||box.bottom<vt-80||box.top>vb+80)continue;
      const key=cx+","+cy,segments=this.water.shoreSectors.get(key);if(!segments)continue;
      let cached=this.shoreCache.get(key);
      if(!cached&&performance.now()<=deadline){cached=this.makeShoreChunk(key,segments);this.shoreCache.set(key,cached);}
      if(!cached){this.shoreFramePending=true;continue;}cached.used=this.frame;groups.push(segments);
      const b=cached.bounds;ctx.drawImage(cached.canvas,b.left,b.top,b.right-b.left,b.bottom-b.top);
    }
    // Um quadro de espuma tem 1/8 s. Reutiliza o composto entre quadros e na pausa.
    const phase=Math.floor(v.village.time*8)%this.atlas.frames;
    const preferred=[];
    for(const segments of groups)for(const seg of segments)if(this.coastPilot.weight(seg)>0){const [x,y]=project(seg.x,seg.y);if(Math.abs(x-v.camera.x)<=v.rect.x/v.scale+95&&Math.abs(y-v.camera.y)<=v.rect.y/v.scale+95){const frame=(phase+Math.floor(seg.phase*32))%32;if(!preferred.includes(frame))preferred.push(frame);}}
    if(preferred.length){if(!this.coastAtlas)this.coastAtlas=new CoastWaveAtlas();this.coastAtlas.advance(deadline,preferred);this.stats.coastFrames=this.coastAtlas.built;}
    const coastRevision=this.coastAtlas?.built||0;
    const foamKey=[phase,coastRevision,v.camera.x,v.camera.y,v.scale,v.width,v.height,groups.length,this.shoreGeometryRevision||0].join(":");
    if(this.foamKey!==foamKey){
      this.stats.foamRenders++;
      if(!this.foamCanvas)this.foamCanvas=document.createElement("canvas");
      const foamWidth=Math.ceil(v.width),foamHeight=Math.ceil(v.height);
      if(this.foamCanvas.width!==foamWidth||this.foamCanvas.height!==foamHeight){this.foamCanvas.width=foamWidth;this.foamCanvas.height=foamHeight;}
      const foam=this.foamCanvas.getContext("2d");foam.setTransform(1,0,0,1,0,0);foam.clearRect(0,0,this.foamCanvas.width,this.foamCanvas.height);
      foam.setTransform(v.scale,0,0,v.scale,v.rect.x-v.camera.x*v.scale,v.rect.y-v.camera.y*v.scale);
      for(const layer of ["wash","foamBack","foamFront"])for(const segments of groups)for(const seg of segments){
        const [x,y]=project(seg.x,seg.y);if(Math.abs(x-v.camera.x)>v.rect.x/v.scale+95||Math.abs(y-v.camera.y)>v.rect.y/v.scale+95)continue;
        const frame=(phase+Math.floor(seg.phase*this.atlas.frames))%this.atlas.frames,weight=this.coastAtlas?.ready[frame]?this.coastPilot.weight(seg):0;
        if(weight<1){foam.globalAlpha=1-weight;this.atlas.strip(foam,layer,seg,frame);foam.globalAlpha=1;}
      }
      if(this.coastAtlas)for(const layer of this.coastAtlas.names.filter(name=>!v.coastLayers||v.coastLayers.has(name)))for(const segments of groups)for(const seg of segments){
        const weight=this.coastPilot.weight(seg);if(!weight)continue;
        const [x,y]=project(seg.x,seg.y);if(Math.abs(x-v.camera.x)>v.rect.x/v.scale+95||Math.abs(y-v.camera.y)>v.rect.y/v.scale+95)continue;
        const frame=(phase+Math.floor(seg.phase*32))%32;if(!this.coastAtlas.ready[frame])continue;
        foam.globalAlpha=weight;this.coastAtlas.strip(foam,layer,seg,frame,this.coastPilot.geometry.get(seg));foam.globalAlpha=1;
      }
      this.foamKey=foamKey;
    }
    ctx.save();ctx.setTransform(v.dpr,0,0,v.dpr,0,0);ctx.drawImage(this.foamCanvas,0,0);ctx.restore();
    const limit=Math.max(24,groups.length);
    if(this.shoreCache.size>limit){const old=[...this.shoreCache].filter(([,c])=>c.used!==this.frame).sort((a,b)=>a[1].used-b[1].used);for(const [key,c]of old){if(this.shoreCache.size<=limit)break;this.shoreCache.delete(key);c.canvas.width=0;c.canvas.height=0;}}
  }
}

(() => {
  const look=computeTileLook;
  computeTileLook=function(village,x,y){
    if(!village.water)return look(village,x,y);
    const water=village.water,tile=indexOfTile(x,y),random=hash(x,y);
    if(water.wet[tile]){
      const fresh=water.lakeMask[tile],edge=Math.min(x,y,SIZE-1-x,SIZE-1-y);
      const depth=Math.min(1,Math.max(Math.max(0,-water.field[tile])/6,fresh?0:1-edge/4));
      return {color:mix(fresh?"#67aaa0":"#69b3aa",fresh?"#2b757e":"#245b6a",depth),stroke:null,random,water:true,sand:false};
    }
    const distance=water.distanceToWater[tile];
    // V75: perto da água o losango é grama; a areia é desenhada como faixa contínua
    // do campo da água por cima (costa-suave.js), alinhada à linha da praia.
    return look(village,x,y);
  };
  Ganchos.camada(globalThis, "paintTile", "agua-visual:agua", paint => function (ctx,village,x,y) {
    if(village.water?.wet[indexOfTile(x,y)]){
      const water=village.water,fresh=water.lakeMask[indexOfTile(x,y)],cx=x+.5,cy=y+.5;
      const depth=(px,py)=>Math.min(1,Math.max(0,-water.sample(px,py)/6,fresh?0:1-(Math.min(px,py,SIZE-px,SIZE-py)-.5)/4));
      const center=depth(cx,cy),gx=depth(cx+.3,cy)-depth(cx-.3,cy),gy=depth(cx,cy+.3)-depth(cx,cy-.3);
      const sx=(gx-gy)/(TILE_X*1.2),sy=(gx+gy)/(TILE_Y*1.2),magnitude=sx*sx+sy*sy;
      let fill=tileLook(village,x,y).color;
      if(magnitude>1e-9){
        const [px,py]=project(cx,cy),low=Math.max(0,center-.25),high=Math.min(1,center+.25);
        const g=ctx.createLinearGradient(px+sx*(low-center)/magnitude,py+sy*(low-center)/magnitude,px+sx*(high-center)/magnitude,py+sy*(high-center)/magnitude);
        g.addColorStop(0,mix(fresh?"#67aaa0":"#69b3aa",fresh?"#2b757e":"#245b6a",low));
        g.addColorStop(1,mix(fresh?"#67aaa0":"#69b3aa",fresh?"#2b757e":"#245b6a",high));fill=g;
      }
      polygon(ctx,diamond(x-.01,y-.01,1.02),fill);return;
    }
    return paint(ctx,village,x,y);
  });
  Ganchos.camada(VillageMap.prototype, "drawGround", "agua-visual:costa", ground => function (ctx,far) {
    if(!this.village.water)return ground.call(this,ctx,far);
    if(!this.waterRenderer||this.waterRenderer.water!==this.village.water){this.waterRenderer=new WaterRenderer(this);this.waterGroundKey="";}
    const renderer=this.waterRenderer,key=[this.width,this.height,this.dpr,this.camera.x,this.camera.y,this.scale,far,[...(this.coastLayers||[])].join(","),this.village.nodes.revision,this.village.water.seed,Math.floor(this.village.time*8),renderer.shoreGeometryRevision||0,renderer.coastAtlas?.built||0].join(":");
    if(!this.waterGroundFrame)this.waterGroundFrame=document.createElement("canvas");
    const warming=this.terrainPending||renderer.shoreFramePending; // V98: atlas incompleto não força refazer todo quadro (a chave já inclui coastAtlas.built)
    if(this.waterGroundKey!==key||warming||this.village.removed.length){
      const canvas=this.waterGroundFrame,w=Math.ceil(this.width*this.dpr),h=Math.ceil(this.height*this.dpr);
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      const paint=canvas.getContext("2d");paint.setTransform(1,0,0,1,0,0);paint.clearRect(0,0,w,h);
      paint.setTransform(this.scale*this.dpr,0,0,this.scale*this.dpr,(this.rect.x-this.camera.x*this.scale)*this.dpr,(this.rect.y-this.camera.y*this.scale)*this.dpr);
      const target=this.ctx;this.ctx=paint;
      try{renderer.background(paint);ground.call(this,paint,far);renderer.draw(paint);}finally{this.ctx=target;}
      this.waterGroundKey=key;renderer.stats.compositeBuilds=(renderer.stats.compositeBuilds||0)+1;
    }else renderer.stats.compositeHits=(renderer.stats.compositeHits||0)+1;
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(this.waterGroundFrame,0,0);ctx.restore();
  });
})();

"use strict";
const fishingSprites = new Map();
function fishSprite(){
  if(fishingSprites.has("fish"))return fishingSprites.get("fish");
  const c=document.createElement("canvas");c.width=44;c.height=20;const ctx=c.getContext("2d");
  polygon(ctx,[[6,10],[0,3],[0,17]],"#8db6bd","#335c68",1);
  oval(ctx,23,10,17,6,"#c1d8d4","#3f7080",1);
  polygon(ctx,[[17,5],[23,0],[27,5]],"#719ca5");
  line(ctx,[[12,8],[29,7],[35,10]],"#edf2d9",1.5);oval(ctx,34,9,1.2,1.2,"#253b41");
  fishingSprites.set("fish",c);return c;
}
function schoolOutline(ctx,school,fill,stroke,width=1){
  const points=[];for(let i=0;i<40;i++){const t=i/40*Math.PI*2,dx=Math.cos(t)*school.rx,dy=Math.sin(t)*school.ry;
    points.push(project(school.x+dx*Math.cos(school.angle)-dy*Math.sin(school.angle),school.y+dx*Math.sin(school.angle)+dy*Math.cos(school.angle)));}
  polygon(ctx,points,fill,stroke,width);
}
function drawFishSchools(view,selection){
  const world=view.village,ctx=view.ctx;if(!world.fishSchools)return;
  for(const s of world.fishSchools){
    if(s.amount<=0||!view.visibleAt(s.x,s.y))continue;
    const chosen=selection?.kind==="fish"&&selection.fish===s;
    schoolOutline(ctx,s,chosen?"#a9e7cf25":"#96dcca0d",chosen?"#eddfaa":"#acdcd559",chosen?1.7:1);
    const fish=fishSprite();
    for(let i=0;i<7;i++){
      const phase=world.time*.35+hash(s.id+i,31)*Math.PI*2;
      const along=(hash(i+s.id,37)-.5)*s.rx*1.55+Math.sin(phase)*.25,across=(hash(i+s.id,83)-.5)*s.ry;
      const x=s.x+along*Math.cos(s.angle)-across*Math.sin(s.angle),y=s.y+along*Math.sin(s.angle)+across*Math.cos(s.angle),[px,py]=project(x,y);
      ctx.save();ctx.globalAlpha=.55+(i%3)*.16;ctx.translate(px,py);if(i%2)ctx.scale(-1,1);ctx.drawImage(fish,-14,-6,28,12);ctx.restore();
    }
    const [x,y]=project(s.x,s.y);
    ctx.save();ctx.setLineDash([8,7]);oval(ctx,x,y+3,41,13,null,chosen?"#d8f2deaa":"#c1e8d54d",1);ctx.restore();
    if(chosen){ctx.font="800 14px 'Alegreya Sans',system-ui";ctx.textAlign="center";ctx.lineWidth=3;ctx.strokeStyle="#233d42";ctx.fillStyle="#f5e5b4";const text="Cardume · "+Math.ceil(s.amount);ctx.strokeText(text,x,y-29);ctx.fillText(text,x,y-29);}
  }
}
function boatSprite(direction){
  const key="boat"+direction;if(fishingSprites.has(key))return fishingSprites.get(key);
  const sprite=makeSprite(128,132,64,102,(ctx,x,y)=>{
    const angle=direction/8*Math.PI*2,theta=Math.atan2(Math.sin(angle)/.55,Math.cos(angle)),c=Math.cos(theta),s=Math.sin(theta);
    const p=(u,v,z=0)=>[x+u*c-v*s,y+(u*s+v*c)*.55-z];
    const outline=[[-33,-5],[-22,-12],[19,-11],[36,0],[19,11],[-22,12],[-33,5]];
    const colors=["#5b3726","#785036","#94633c"];
    const faces=outline.map((a,i)=>{const b=outline[(i+1)%outline.length];return {a,b,depth:(p(...a)[1]+p(...b)[1])/2};}).sort((a,b)=>a.depth-b.depth);
    // Quilha, costado com espessura e convés permanecem em perspectiva.
    for(const {a,b,depth}of faces){polygon(ctx,[p(a[0]*.87,a[1]*.72,-1),p(b[0]*.87,b[1]*.72,-1),p(...b,9),p(...a,9)],colors[depth>y?0:2],"#382d25",1);}
    polygon(ctx,outline.map(a=>p(...a,9)),"#c49c65","#eed39b",1.5);
    polygon(ctx,outline.map(a=>p(a[0]*.88,a[1]*.73,9.5)),"#a27b4c","#66492e",1);
    for(let u=-25;u<=23;u+=5)line(ctx,[p(u,-7,10),p(u,7,10)],"#765233",.8);
    for(const v of [-8,8])line(ctx,[p(-25,v,11),p(20,v,11)],"#e0b67b",1.2);
    // Bancos e caixa de peixe.
    for(const u of [-20,13])polygon(ctx,[p(u-2,-9,13),p(u+2,-9,13),p(u+2,9,13),p(u-2,9,13)],"#d3b078","#5c422c",.7);
    polygon(ctx,[p(17,-5,11),p(26,-5,11),p(26,-5,19),p(17,-5,19)],"#86623b","#4a3929",.8);
    polygon(ctx,[p(17,-5,19),p(26,-5,19),p(26,4,19),p(17,4,19)],"#c6a16b","#6a5135",.8);
    // Mastro, vela de lona com costuras e cabos de sustentação.
    line(ctx,[p(-1,0,10),p(-1,0,64)],"#4d3828",2.8);
    line(ctx,[p(-24,0,11),p(-1,0,62),p(29,0,11)],"#ac9670",.8);
    polygon(ctx,[p(-1,0,59),p(21,2,49),p(23,4,27),p(-1,0,25)],"#e7dbb6","#8e7b55",1);
    polygon(ctx,[p(-1,0,59),p(8,3,46),p(8,4,29),p(-1,0,25)],"#f4e9c9");
    for(const z of [35,45,53])line(ctx,[p(0,0,z+3),p(21,3,z)],"#c5b58f",.65);
    line(ctx,[p(-2,0,25),p(24,4,27)],"#745137",1.5);
    polygon(ctx,[p(-1,0,63),p(-12,0,60),p(-1,0,57)],"#547b9b","#354e64",.7);
    // Pescador de chapéu; cabeça e corpo ficam verticais ao girar o casco.
    const [fx,fy]=p(-20,0,13);
    polygon(ctx,[[fx-4,fy],[fx-4,fy-9],[fx+3,fy-10],[fx+5,fy]],"#607c8e","#344b57",.7);
    line(ctx,[[fx-4,fy-7],[fx-9,fy-3]],"#c3a077",2);line(ctx,[[fx+3,fy-7],[fx+8,fy-4]],"#c3a077",2);
    oval(ctx,fx,fy-13,3.1,3.6,"#d9b18a","#76553b",.6);oval(ctx,fx,fy-16,5.5,1.7,"#d8bf86","#786240",.6);
    // Rolo de rede e remo, sem partículas adicionais.
    const [rx,ry]=p(-9,7,13);oval(ctx,rx,ry,6,3.4,"#a9a790","#515f58",.7);
    for(let i=-3;i<=3;i+=2)line(ctx,[[rx+i,ry-2],[rx+i+2,ry+2]],"#ded6b4",.65);
    line(ctx,[p(-16,-8,12),p(9,-18,4)],"#8e693e",1.8);line(ctx,[p(8,-18,4),p(16,-21,3)],"#c1a473",3.6);
    return [[x-43,y-70],[x+43,y-70],[x+44,y+23],[x-44,y+23]];
  });fishingSprites.set(key,sprite);return sprite;
}
function drawDockGeometry(ctx,b,landing,ghost=null){
  const x=b.x,y=b.y,done=Boolean(ghost||b.done),progress=ghost?1:(b.progress||0),dx=landing?.dx||0,dy=landing?.dy??-1;
  const cx=x+1,cy=y+1,px=cx+dx*1.9,py=cy+dy*1.9;
  // Palafitas e píer acompanham o lado de água escolhido na construção.
  for(const side of [-.37,.37]){
    const nx=-dy*side,ny=dx*side;
    for(const t of [.8,2.25]){const a=cx+dx*t+nx,c=cy+dy*t+ny;line(ctx,[project(a,c,-9),project(a,c,9)],"#4b3828",3);}
  }
  orientedPrism(ctx,cx,cy,px,py,.94,3,8,["#6e5034","#88653f","#c19a65"],"#58412b");
  for(let n=0;n<10;n++){const t=.35+n*.2;line(ctx,[project(cx+dx*t-dy*.43,cy+dy*t+dx*.43,8.5),project(cx+dx*t+dy*.43,cy+dy*t-dx*.43,8.5)],"#7f603f",.8);}
  prism(ctx,x+.12,y+.12,1.76,1.76,0,7,["#776545","#917c52","#baa172"],"#625033");
  if(done||progress>.08){
    const h=done?38:38*clamp(progress/.72,0,1);
    for(const [a,c]of [[.25,.25],[1.75,.25],[.25,1.75],[1.75,1.75]])line(ctx,[project(x+a,y+c,7),project(x+a,y+c,7+h)],"#62432a",3.4);
    if(done||progress>.35){
      prism(ctx,x+.24,y+.24,1.5,.16,7,7+h*.65,["#805a36","#63452d","#a77c4b"],"#533c29");
      for(let i=0;i<8;i++)line(ctx,[project(x+.28+i*.2,y+.42,8),project(x+.28+i*.2,y+.42,7+h*.65)],"#b18b55",.8);
      line(ctx,[project(x+.25,y+1.75,7),project(x+1.75,y+1.75,7+h)],"#8e6840",1.8);
    }
  }
  if(done){
    prism(ctx,x+.35,y+.75,.4,.48,7,21,["#79512f","#5d4128","#b18a55"],"#523c28");
    const [rx,ry]=project(x+1.46,y+.78,13);oval(ctx,rx,ry,7,3,"#b9b18e","#6b715b",1);
    for(let n=-4;n<=4;n+=2)line(ctx,[[rx+n,ry-2],[rx+n+3,ry+2]],"#e3d6ab",.65);
  }
  if(done||progress>.7){
    const z=43,ridge=[project(x+.04,y+1,62),project(x+1.96,y+1,62)],edge=diamond(x-.04,y-.04,2.08,2.08,z);
    polygon(ctx,[edge[0],edge[1],ridge[1],ridge[0]],"#b78d51","#70502f",1.2);
    polygon(ctx,[edge[1],edge[2],ridge[1]],"#8a6337","#65472b",1.1);
    polygon(ctx,[edge[3],edge[2],ridge[1],ridge[0]],"#ddc18a","#82633c",1.2);
    for(let i=1;i<9;i++){const a=x+i*.22;line(ctx,[project(a,y-.04,z),project(a,y+1,62),project(a,y+2.04,z)],"#aa814c",.75);}
    // Lona azul na frente identifica a oficina naval.
    polygon(ctx,[project(x+.28,y+1.86,36),project(x+1.7,y+1.86,36),project(x+1.7,y+1.97,26),project(x+.28,y+1.97,26)],"#658c9d","#3a5965",.9);
  }
  if(done){
    const [fx,fy]=project(x+1.8,y+.3,45);line(ctx,[[fx,fy],[fx,fy-22]],"#5c432b",1.5);polygon(ctx,[[fx,fy-21],[fx+16,fy-17],[fx,fy-12]],"#537da0","#30465d",.7);
  }
  return [project(x-.15,y+2.15),project(x-.15,y-.15,70),project(x+2.15,y-.15,70),project(x+2.15,y-.15),project(x+2.15,y+2.15)];
}
function drawDock(ctx,b,ghost=null){
  const landing=b.landing||activeVisualView?.village.dockLanding(b.x,b.y,b.size);
  if(ghost){polygon(ctx,diamond(b.x,b.y,2),ghost==="ok"?"#9fe08a55":"#ff7a6655",ghost==="ok"?"#c9f7a8":"#ff9c88",2);ctx.save();ctx.globalAlpha=.65;const shape=drawDockGeometry(ctx,b,landing,ghost);ctx.restore();return shape;}
  if(!b.done)return drawDockGeometry(ctx,b,landing);
  const key="dock:"+(landing?.dx||0)+":"+(landing?.dy??-1);
  let sprite=fishingSprites.get(key);
  if(!sprite){sprite=makeSprite(260,230,130,135,(c,ax,ay)=>{c.save();c.translate(ax,ay);const shape=drawDockGeometry(c,{x:0,y:0,done:true},landing);c.restore();return shape.map(p=>[p[0]+ax,p[1]+ay]);});fishingSprites.set(key,sprite);}
  const [x,y]=project(b.x,b.y);ctx.drawImage(sprite.canvas,x-sprite.ax,y-sprite.ay,sprite.w,sprite.h);
  return sprite.shape.map(p=>[p[0]+x,p[1]+y]);
}
Ganchos.tipo(globalThis,"drawStructure","pescaria-visual:cais","cais",(ctx,b,ghost)=>drawDock(ctx,b,ghost)); // V103: gancho
function netSprite(frame){
  const key="net"+frame;if(fishingSprites.has(key))return fishingSprites.get(key);
  const c=document.createElement("canvas");c.width=128;c.height=70;const ctx=c.getContext("2d"),phase=frame/47;
  const smooth=k=>{k=clamp(k,0,1);return k*k*(3-2*k);},spread=Math.max(.1,smooth(phase/.22)*smooth((1-phase)/.2)),rx=47*spread,ry=20*spread;
  oval(ctx,65,39,rx+2,ry+1,"#173b4c27");
  ctx.save();ctx.beginPath();ctx.ellipse(64,34,rx,ry,0,0,Math.PI*2);ctx.clip();
  for(let x=-70;x<190;x+=8){line(ctx,[[x,2],[x+66,68]],"#e3d6ae9c",.9);line(ctx,[[x,68],[x+66,2]],"#e3d6ae9c",.9);}
  ctx.restore();oval(ctx,64,34,rx,ry,"#b9c7ac0b","#ddd0a2",1.2);
  for(let i=0;i<12;i++){const t=i/12*Math.PI*2;oval(ctx,64+Math.cos(t)*rx,34+Math.sin(t)*ry,1.8,1.4,i%2?"#c27b4b":"#e7d49b","#796549",.5);}
  fishingSprites.set(key,c);return c;
}
function drawFishingBoat(ctx,b,time,selected){
  const [x,y]=project(b.x,b.y),bob=Math.sin(time*2+b.id)*1.1;
  if(b.state==="pescando"&&b.school){
    const t=clamp(b.castTime/FISHING_BOAT.castTime,0,.999),deploy=clamp(t/.2,0,1)*clamp((1-t)/.18,0,1),[nx,ny]=project(b.school.x,b.school.y),cx=x+(nx-x)*deploy,cy=y+(ny-y)*deploy;
    const sprite=netSprite(Math.floor(t*47));
    line(ctx,[[x+4,y-3],[cx-18*deploy,cy+2]],"#c7bd93",1);line(ctx,[[x+4,y-3],[cx+18*deploy,cy+2]],"#c7bd9377",.8);
    ctx.drawImage(sprite,cx-64,cy-34);
    if(t>.82){const jump=Math.sin((t-.82)/.18*Math.PI)*14;ctx.drawImage(fishSprite(),x+9,y-15-jump,20,9);}
  }
  oval(ctx,x+3,y+6,33,11,"#173b4a55");
  if(selected)oval(ctx,x,y+3,36,14,"#b4dfd822","#f6dfa6",1.7);
  const [dx,dy]=project(Math.cos(b.heading),Math.sin(b.heading)),direction=(Math.round(Math.atan2(dy,dx)/(Math.PI*2)*8)+8)%8,sprite=boatSprite(direction);
  ctx.drawImage(sprite.canvas,x-sprite.ax,y-sprite.ay+bob,sprite.w,sprite.h);
  if(b.cargo>0){ctx.fillStyle="#223f43";ctx.fillRect(x-16,y-68,32,5);ctx.fillStyle="#e0c67f";ctx.fillRect(x-15,y-67,30*b.cargo/FISHING_BOAT.capacity,3);}
  if(daylightState(time).darkness>.1)drawLantern(ctx,x+9,y-8+bob);
}
function gullSprite(frame){
  const key="gull"+frame;if(fishingSprites.has(key))return fishingSprites.get(key);
  const c=document.createElement("canvas");c.width=40;c.height=30;const ctx=c.getContext("2d"),wing=Math.sin(frame/8*Math.PI*2)*7;
  line(ctx,[[20,17],[12,12-wing],[3,15-wing]],"#34464b",4);
  line(ctx,[[20,16],[12,10-wing],[3,13-wing]],"#eee9d3",3);
  line(ctx,[[20,17],[28,12-wing],[37,15-wing]],"#34464b",4);
  line(ctx,[[20,16],[28,10-wing],[37,13-wing]],"#eee9d3",3);
  oval(ctx,20,17,4,2.4,"#f0edda","#a5b9ba",.7);oval(ctx,23,15,2.6,2.6,"#faf0d7");line(ctx,[[25,15],[29,16]],"#c69a51",1.3);
  fishingSprites.set(key,c);return c;
}
function seagullPosition(bird,time){
  const s=bird.school,a=bird.phase+time*.26;return {x:s.x+Math.cos(a)*bird.radius,y:s.y+Math.sin(a)*bird.radius*.65,z:bird.height+Math.sin(a*1.7)*5,face:Math.cos(a)>0?1:-1};
}
function drawSeagulls(view,shadows=false){
  const world=view.village;if(!world.seagulls)return;
  for(const bird of world.seagulls){
    const p=seagullPosition(bird,world.time);if(!view.visibleAt(p.x,p.y))continue;
    const [x,y]=project(p.x,p.y,shadows?0:p.z);
    if(shadows){oval(view.ctx,x+8,y+9,8,3,"#12383e20");continue;}
    const sprite=gullSprite(Math.floor(world.time*5+bird.phase)%8);view.ctx.save();view.ctx.translate(x,y);view.ctx.scale(p.face,1);view.ctx.drawImage(sprite,-20,-15);view.ctx.restore();
  }
}
function drawFishingMinimap(view){
  const world=view.village;if(!world.fishSchools)return;
  const ctx=view.miniCtx,dot=2.7*view.dpr/view.miniScale;
  for(const s of world.fishSchools)if(s.amount>0)oval(ctx,...project(s.x,s.y),dot*1.5,dot*.62,"#b9e2e0","#2a626e",dot*.14);
  for(const b of world.boats)oval(ctx,...project(b.x,b.y),dot*.7,dot*.45,"#e2bd77","#375275",dot*.15);
}
(() => {
  Ganchos.camada(VillageMap.prototype, "drawGround", "pescaria-visual:cardumes", ground => function (ctx,far) {ground.call(this,ctx,far);drawFishSchools(this,this.currentSelection);drawSeagulls(this,true);});
  const sources=lightSources;
  lightSources=function(view){const list=sources(view);for(const b of view.village.boats||[]){if(!view.visibleAt(b.x,b.y))continue;const [x,y]=project(b.x,b.y);list.push({x:view.rect.x+(x+9-view.camera.x)*view.scale,y:view.rect.y+(y-8-view.camera.y)*view.scale,r:48*view.scale,kind:"lantern"});}return list;};
})();

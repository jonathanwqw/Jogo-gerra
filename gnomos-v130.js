"use strict";
// V130: gnoma com avental e tranças; criança com altura corporal dos aldeões.
// Mesmo PixelGrid dos aldeões; células de 4 px na pose 96x96, exibidas a 50%.
const GnomosV129=(()=>{
 const W=96,H=96,AX=48,AY=92,G=4,INK="#1a110b",LIMIT=192;
 const directions=["L","SE","S","SO","O","NO","N","NE"];
 const actions=["idle","walk","casca","ervas","poOuro","fungo","carryCasca","carryErvas","carryPoOuro","carryFungo","build"];
 const styles={
  gnomo:{coat:["#2b3d32","#435b45","#697e5d","#91a37a"],hat:["#3d442a","#636c3d","#899151"],beard:["#70756b","#b2b4a2","#dfdfc9"]},
  gnoma:{coat:["#3f3645","#66536b","#907a91","#afa0ab"],hat:["#443444","#725570","#987590"],braid:true},
  artesao:{coat:["#3e3028","#76573d","#9a7850","#b69a70"],hat:["#303936","#505b50","#75816b"],beard:["#716c5e","#b2aa92","#ddd3b6"]},
  crianca:{coat:["#334143","#536d69","#819588","#a2b39a"],hat:["#4a4432","#7a7148","#a39761"],child:true}
 };
 const cache=new Map();let builds=0;
 function paint(ctx,variant="gnomo",dir=2,action="idle",poseIndex=0){
  const st=styles[variant]||styles.gnomo,grid=new PixelGrid(W,H,G);dir=(dir%8+8)%8;poseIndex=(poseIndex%4+4)%4;
  const flip=[3,4,5].includes(dir)?-1:1,back=[5,6,7].includes(dir),profile=dir===0||dir===4,front=dir===2;
  const carrying=action.startsWith("carry"),walking=action==="walk"||carrying;
  const working=["casca","ervas","poOuro","fungo","build"].includes(action);
  const step=walking?[0,1,0,-1][poseIndex]:0,bob=walking&&poseIndex%2?-1:action==="idle"&&poseIndex===2?-1:0;
  const crouch=action==="ervas"||action==="fungo",kneel=crouch?[0,1,2,1][poseIndex]:0,child=st.child?1:0;
  const set=(x,y,c)=>grid.set(12+(st.child?Math.round(x*.6):x)*flip,y,c,1,INK);
  const rect=(x,y,w,h,c)=>{for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)set(xx,yy,c);};
  const line=(x,y,xx,yy,c)=>{let dx=Math.abs(xx-x),sx=x<xx?1:-1,dy=-Math.abs(yy-y),sy=y<yy?1:-1,e=dx+dy;for(;;){set(x,y,c);if(x===xx&&y===yy)break;const q=2*e;if(q>=dy){e+=dy;x+=sx;}if(q<=dx){e+=dx;y+=sy;}}};
  // Costas da carga: o cesto aparece na frente do desenho ao virar de costas.
  function basket(){
   const bx=back?-2:-6,by=13+bob;
   rect(bx,by,4,6,"#55432d");rect(bx+1,by+1,3,4,"#977953");line(bx,by+3,bx+3,by+3,"#bf9c67");
   const mat=action.slice(5);if(mat==="Ervas"){set(bx,by-1,"#536f3c");set(bx+1,by-2,"#8aab65");set(bx+2,by-1,"#678b4a");set(bx+3,by-2,"#9abb72");}
   else if(mat==="PoOuro"){set(bx+1,by,"#ceb66b");set(bx+2,by-1,"#e6cf84");set(bx+3,by,"#af9149");}
   else if(mat==="Fungo"){rect(bx,by-1,2,1,"#a89db5");rect(bx+2,by-2,2,1,"#c1b5c7");set(bx+2,by-1,"#d5cbbd");}
   else{rect(bx,by-1,1,3,"#9b7551");rect(bx+2,by-2,1,3,"#c09b6e");}
  }
  if(carrying&&!back)basket();
  // Passada: pernas opostas e sola plana, sem deslocar a âncora dos pés.
  const left=front||dir===6?-1:step,right=-left;
  rect(-3+step,21-Math.max(0,step),3,2,"#392b22");rect(1-step,21-Math.max(0,-step),3,2,"#30251e");
  rect(-3,18+kneel,3,3-kneel,"#635342");rect(1,18+kneel,3,3-kneel,"#4b4135");
  set(-3+step,22-Math.max(0,step),"#8b785d");set(2-step,22-Math.max(0,-step),"#695740");
  // Túnica, cinto e braços usam a mesma construção por células dos aldeões.
  const top=(st.child?16:12)+Math.min(1,kneel)+bob,belt=(st.child?19:17)+Math.min(1,kneel)+bob;
  for(let y=top;y<=belt+1;y++)for(let x=-4;x<=4;x++)set(x,y,st.coat[x<-1?2:x>2?0:1]);
  rect(-4,belt,9,1,"#382b20");if(!back)set(1,belt,"#b69c5b");else set(-1,belt,"#706047");
  const swing=walking?step:0;
  rect(-5,top+1,2,3,st.coat[2]);set(-5,top+4+Math.max(0,swing),"#d6a273");
  if(!working){rect(4,top+1,2,3,st.coat[0]);set(5,top+4+Math.max(0,-swing),"#bd885f");}
  if(st.braid){
   // Saia curta de trabalho e avental; as botas e a ferramenta continuam livres.
   for(let yy=belt+1;yy<=Math.min(20+bob,belt+3);yy++)for(let xx=-5;xx<=5;xx++)set(xx,yy,st.coat[xx<-1?2:xx>2?0:1]);
   if(!back){rect(-2,top+2,5,Math.max(1,Math.min(20+bob,belt+2)-(top+2)+1),"#a49378");
   rect(-1,top+2,3,1,"#c5b99a");set(0,belt,"#d0bd88");}else{set(-1,belt,"#a49378");set(1,belt,"#a49378");}
  }
  // Cabeça, orelhas e chapéu: frente, perfil, três quartos e costas distintos.
  const head=(st.child?13:8)+Math.min(1,kneel)+bob;
  rect(-2,head,5,5,back?"#775d43":"#d6a071");rect(-1,head+1,3,3,back?"#8c7050":"#e8b486");
  set(-3,head+2,"#ba865e");if(!profile)set(3,head+2,"#d4a077");
  if(back){rect(-2,head+2,5,2,"#66503a");set(-2,head+4,"#927754");set(2,head+4,"#554132");}
  else if(profile){set(2,head+1,"#241c15");set(3,head+2,"#edbd8a");set(4,head+2,"#d8a374");}
  else if(front){set(-1,head+1,"#271c14");set(1,head+1,"#271c14");set(0,head+2,"#f0bd8c");}
  else{set(0,head+1,"#291d15");set(2,head+1,"#291d15");set(2,head+2,"#eebc88");set(3,head+2,"#d7a273");}
  if(st.beard&&!back){for(let r=0;r<4;r++)for(let x=-2+Math.floor(r/2);x<=2-Math.floor(r/2);x++)set(x,head+4+r,st.beard[x<0?2:x>0?0:1]);set(0,head+7,st.beard[2]);if(profile){set(3,head+4,st.beard[1]);set(2,head+6,st.beard[2]);}}
  if(st.braid){
   for(const bx of (profile?[-3]:[-3,3]))for(let yy=head+2;yy<=head+7;yy++){
    set(bx+(yy%2?0:1),yy,back?(yy%2?"#92754d":"#b99a69"):(yy%2?"#ae8b5b":"#d7bc87"));
   }
  }
  const tip=back?(dir===6?0:2):profile?2:1,hatTop=(st.child?9:2)+Math.min(1,kneel)+bob;
  for(let y=hatTop;y<head;y++){
   const width=Math.min(4,Math.floor((y-hatTop)/1.2));for(let x=tip-width;x<=tip+width;x++)set(x,y,st.hat[x<tip?2:x===tip?1:0]);
  }
  for(let x=-5;x<=5;x++)set(x,head,st.hat[x<0?2:0]);
  if(back){set(dir===6?0:2,head-2,st.hat[0]);set(dir===6?0:2,head-1,"#a79b66");}
  // Coleta anima o corpo e as mãos; ferramentas não ficam balançando sobre um PNG parado.
  if(working){
   const handX=4,handY=top+3,angles={poOuro:[-2.4,-1.7,-.7,.15],build:[-2.2,-1.4,-.4,.2],casca:[-.6,-.1,.3,-.1],ervas:[.1,.5,.8,.4],fungo:[-.4,.2,.7,.2]};
   const a=angles[action][poseIndex],len=action==="poOuro"?4:action==="build"?4:3;
   const ex=Math.round(handX+Math.cos(a)*len),ey=Math.round(handY+Math.sin(a)*len);
   rect(4,top+1,2,2,st.coat[0]);line(5,top+2,handX,handY,"#d7a374");
   if(action==="ervas"){
    line(handX,handY,ex,ey,"#d7a374");set(ex,ey+1,"#627f45");set(ex-1,ey,"#94ae68");set(ex+1,ey,"#4b6937");
   }else{
    line(handX,handY,ex,ey,"#8b6a42");set(ex,ey,"#c1c7bb");
    if(action==="poOuro"){line(ex-2,ey,ex+2,ey,"#a9b2ad");set(ex+2,ey+1,"#d2d6c6");}
    else if(action==="build"){rect(ex-1,ey-1,3,2,"#929a91");set(ex+1,ey-1,"#c6c9b9");}
    else if(action==="casca"){set(ex,ey-1,"#d9ded0");set(ex-1,ey+1,"#a7845e");}
    else{set(ex+1,ey,"#c0b2c8");set(ex+1,ey+1,"#dad0bc");}
   }
   set(handX,handY,"#e3ae7e");
  }
  if(carrying&&back)basket();
  grid.paint(ctx,INK);return grid;
 }
 function frameCanvas(variant,dir,action,poseIndex){
  const key=[variant,dir,action,poseIndex].join(":"),hit=cache.get(key);if(hit){cache.delete(key);cache.set(key,hit);return hit;}
  if(typeof document==="undefined")return null;
  const c=document.createElement("canvas");c.width=W;c.height=H;paint(c.getContext("2d"),variant,dir,action,poseIndex);cache.set(key,c);builds++;
  while(cache.size>LIMIT)cache.delete(cache.keys().next().value);return c;
 }
 function direction(dx,dy,last=2){if(Math.hypot(dx,dy)<1e-5)return last;return (Math.round(Math.atan2(dy,dx)/(Math.PI/4))+8)%8;}
 function worldDirection(dx,dy,last){return direction((dx-dy)*TILE_X,(dx+dy)*TILE_Y,last);}
 const materialOf=w=>w.target?.material||w.alchemyJob?.material||w.alchemyBag?.material||({madeira:"casca",comida:"ervas",ouro:"poOuro",pedra:"fungo"}[w.cargoType||w.target?.type]);
 const carryOf=mat=>({casca:"carryCasca",ervas:"carryErvas",poOuro:"carryPoOuro",fungo:"carryFungo"}[mat]||"carryCasca");
 function state(w,time){
  let dir=w._gnomeDirection??2,moving=Boolean(w.motionMoving!==false&&w.route?.length),next=w.route?.find(p=>Math.hypot(p[0]-w.x,p[1]-w.y)>.02);
  if(next)dir=worldDirection(next[0]-w.x,next[1]-w.y,dir);
  else if(moving&&Number.isFinite(w.motionHeading))dir=worldDirection(Math.cos(w.motionHeading),Math.sin(w.motionHeading),dir);
  else if(w.target?.x!==undefined)dir=worldDirection(w.target.x+.5-w.x,w.target.y+.5-w.y,dir);
  w._gnomeDirection=dir;
  const material=materialOf(w);let action="idle",poseIndex=Math.floor(time*2+(w.id||0)*.31)%4;
  if(moving){action=(w.cargo>0||w.alchemyBag?.amount>0)?carryOf(material):"walk";poseIndex=Math.floor((((w.walkPhase??time*8)%(Math.PI*2))+Math.PI*2)%(Math.PI*2)/(Math.PI/2))%4;}
  else if(w.state==="construindo"){action="build";poseIndex=Math.floor(time*6+(w.id||0))%4;}
  else if(["coletando","alquimia_coletando","cultivando"].includes(w.state)){action=material||"ervas";poseIndex=Math.floor(time*6+(w.id||0))%4;}
  else if(w.cargo>0||w.alchemyBag?.amount>0){action=carryOf(material);poseIndex=0;}
  const variant=styles[w.gnomoTipo]?w.gnomoTipo:["gnomo","gnoma","artesao"][Math.abs(w.id||0)%3];
  return {dir,action,poseIndex,variant};
 }
 function draw(ctx,variant,dir,action,poseIndex,x,y,scale=.5){const c=frameCanvas(variant,dir,action,poseIndex);if(!c)return false;ctx.save();ctx.imageSmoothingEnabled=false;ctx.drawImage(c,Math.round(x-AX*scale),Math.round(y-AY*scale),W*scale,H*scale);ctx.restore();return true;}
 function drawWorker(ctx,w,time,x,y){const s=state(w,time);return draw(ctx,s.variant,s.dir,s.action,s.poseIndex,x,y);}
 function drawNPC(ctx,n,time){if(!styles[n.tipo])return false;const route=n.rota||[],next=route.find(p=>Math.hypot(p[0]-n.x,p[1]-n.y)>.02);let dir=n._gnomeDirection??2;if(next)dir=worldDirection(next[0]-n.x,next[1]-n.y,dir);n._gnomeDirection=dir;const [x,y]=project(n.x,n.y);return draw(ctx,n.tipo,dir,next?"walk":"idle",Math.floor(time*(next?6:2))%4,x,y);}
 return Object.freeze({W,H,AX,AY,G,actions,directions,styles,paint,draw,drawWorker,drawNPC,state,direction,worldDirection,stats:()=>({cached:cache.size,builds,limit:LIMIT,bytes:cache.size*W*H*4})});
})();

"use strict";
// Centro (casa principal) — mesmo 4x4 de sempre.
// V104: pixel art no MESMO estilo das casinhas (testes/gerar-centro-v104.py): imagem nativa
// 160 x 140, desenhada em 2x (1 pixel da arte = 2 do mundo, como as casas), dois andares
// (térreo de pedra, andar em enxaimel), telhado de palha, sineira e bandeira da equipe.
// Antes (V67): pintura em alta resolução que destoava das casinhas, com cópia base64 embutida.
const HallV67=(()=>{
  const original=drawHall, oldWindows=buildingWindows, images={}, failed={};
  const key=t=>t==='rival'?'rival':'jogador';
  // geometria da arte (a mesma do gerador): âncora do tile (0,0), alturas do telhado
  const W=160, H=140, AX=80, AY=68, EAVE=77, PEAK=124, TOP=160;
  const WINDOWS=[ // lado esquerdo (side:false) e direito (side:true), térreo e andar de cima
    {x:.75,y:3.58,z:22,width:.42,height:12,side:false},{x:2.88,y:3.58,z:22,width:.42,height:12,side:false},
    {x:1.17,y:3.7,z:60,width:.36,height:11,side:false},{x:2.55,y:3.7,z:60,width:.36,height:11,side:false},
    {x:3.58,y:.85,z:22,width:.42,height:12,side:true},{x:3.58,y:2.65,z:22,width:.42,height:12,side:true},
    {x:3.7,y:1.17,z:60,width:.36,height:11,side:true},{x:3.7,y:2.55,z:60,width:.36,height:11,side:true}];
  let startup;
  function load(){
    if(typeof Image!=='function')return Promise.resolve();
    if(startup)return startup;
    // falha de rede: uma nova tentativa; depois, o desenho vetorial antigo (o jogo segue)
    startup=Promise.all(['jogador','rival'].map(t=>new Promise(resolve=>{
      const im=images[t]=new Image(); let retry=false;
      im.onload=()=>resolve(im);
      im.onerror=()=>{if(!retry){retry=true;im.src='sprites/centro/centro-v104'+(t==='rival'?'-rival':'')+'.png?r=1';}else{failed[t]=true;console.error('Centro: imagem indisponível ('+t+')');resolve(null);}};
      im.src='sprites/centro/centro-v104'+(t==='rival'?'-rival':'')+'.png';
    })));
    return startup;
  }
  const ready=t=>Boolean(images[key(t)]?.complete&&images[key(t)].naturalWidth===W);
  const statusHeight=TOP+14;
  const lights=new WeakMap();
  buildingWindows=function(b,level){
    if(!b.isHall||!ready(b.team))return oldWindows(b,level);
    const c=lights.get(b); if(c&&c.x===b.x&&c.y===b.y)return c.list;
    const list=WINDOWS.map(w=>{const l={...w,x:b.x+w.x,y:b.y+w.y,r:60};[l.px,l.py]=project(l.side?l.x:l.x+l.width/2,l.side?l.y+l.width/2:l.y,l.z);return l;});
    lights.set(b,{x:b.x,y:b.y,list});return list;
  };
  drawHall=function(ctx,v){
    const b=v.hall,t=v.team||b.team;
    if(!ready(t)){
      if(typeof Image!=='function'||failed[key(t)])return original(ctx,v); // testes sem imagem / imagem indisponível
      return diamond(b.x,b.y,4); // carregando
    }
    const [px,py]=project(b.x,b.y),[cx,cy]=project(b.x+2,b.y+2);
    oval(ctx,cx+8,cy+10,118,44,'#41452b58');
    ctx.save();ctx.imageSmoothingEnabled=false;ctx.drawImage(images[key(t)],px-AX*2,py-AY*2,W*2,H*2);ctx.restore();
    if(typeof drawBuildingEmission==='function')drawBuildingEmission(ctx,b,b.level);
    return hullShape([...diamond(b.x,b.y,4),project(b.x+.1,b.y+.1,EAVE),project(b.x+3.9,b.y+.1,EAVE),project(b.x+3.9,b.y+3.9,EAVE),project(b.x+.1,b.y+3.9,EAVE),
      project(b.x+2,b.y+.15,PEAK),project(b.x+2,b.y+3.85,PEAK),project(b.x+1.8,b.y+1.75,TOP)]);
  };
  load();return Object.freeze({load,ready,statusHeight,width:W*2});
})();

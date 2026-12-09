"use strict";
// Somente as marcas da aba Tropas: uma caixa por grupo de origem selecionado.
const troopCardSprites=new Map();
function troopCardData(members){
  const first=members[0],spec=UNIT_TYPES[first.type];let reload=0,x=0,y=0;
  const ranged=Boolean(spec.projectile)&&!spec.melee;
  for(const u of members){x+=u.x;y+=u.y;
    if(ranged)reload+=clamp(1-Math.max(0,u.cooldown)/(militarySpec(activeVisualView?.village || (typeof village!=="undefined"?village:{}),u).reload||1),0,1);
  }
  return {type:first.type,count:members.length,name:spec.name,category:spec.cls==="cerco"?"CERCO":spec.mounted?"CAVALARIA":ranged?"TIRO À DISTÂNCIA":"INFANTARIA",reload:ranged?reload/members.length:null,x:x/members.length,y:y/members.length,height:spec.mounted?51:spec.cls==="cerco"?42:40};
}
function paintTroopCategory(ctx,type){
  const spec=UNIT_TYPES[type];ctx.strokeStyle="#faf9ee";ctx.fillStyle="#faf9ee";ctx.lineWidth=1.8;
  if(spec.cls==="cerco"){
    ctx.fillRect(3,13,14,4);ctx.beginPath();ctx.arc(6,19,2.2,0,Math.PI*2);ctx.arc(16,19,2.2,0,Math.PI*2);ctx.fill();
    line(ctx,[[8,13],[17,6]],"#faf9ee",4);line(ctx,[[5,15],[3,9]],"#faf9ee",1.5);
  }else if(spec.mounted){
    polygon(ctx,[[4,20],[5,10],[9,5],[15,7],[18,12],[13,13],[12,20]],"#faf9ee");oval(ctx,12,8,1,1,"#273238");
  }else if(spec.projectile){
    ctx.beginPath();ctx.arc(6,13,9,-1.13,1.13);ctx.stroke();line(ctx,[[10,5],[6,13],[10,21]],"#faf9ee",1);line(ctx,[[3,13],[19,13]],"#faf9ee",1.3);polygon(ctx,[[17,10],[21,13],[17,15]],"#faf9ee");
  }else if(type==="lanceiro"){
    line(ctx,[[4,22],[17,4]],"#faf9ee",2);polygon(ctx,[[14,4],[20,0],[19,7]],"#faf9ee");
  }else {
    polygon(ctx,[[7,17],[13,4],[17,1],[17,7],[10,19]],"#faf9ee");line(ctx,[[5,15],[13,20]],"#faf9ee",2);line(ctx,[[8,18],[5,23]],"#faf9ee",2.5);
  }
}
function troopCardSprite(data){
  const key=data.type+":"+data.count;let sprite=troopCardSprites.get(key);if(sprite)return sprite;
  const c=document.createElement("canvas");c.width=224;c.height=64;const ctx=c.getContext("2d");ctx.scale(2,2);
  ctx.fillStyle="#1d282bdc";ctx.fillRect(0,0,112,32);ctx.strokeStyle="#aab6ad";ctx.lineWidth=.8;ctx.strokeRect(.4,.4,111.2,31.2);
  ctx.fillStyle="#111a1ec9";ctx.fillRect(1,1,26,30);ctx.strokeStyle="#aab6ad70";ctx.beginPath();ctx.moveTo(27,1);ctx.lineTo(27,31);ctx.stroke();
  ctx.save();ctx.translate(2,2);paintTroopCategory(ctx,data.type);ctx.restore();
  ctx.fillStyle="#f7f6e9";ctx.font="800 10px 'Alegreya Sans',system-ui";ctx.textAlign="left";
  const label=data.name.toUpperCase();ctx.fillText(label,32,13,76);
  ctx.fillStyle="#b9c7c4";ctx.font="700 8px 'Alegreya Sans',system-ui";ctx.fillText("×"+data.count+" · "+data.category,32,25,76);
  troopCardSprites.set(key,c);if(troopCardSprites.size>48){const oldest=troopCardSprites.keys().next().value;troopCardSprites.get(oldest).width=0;troopCardSprites.delete(oldest);}
  return c;
}
function selectedTroopCards(view,selection){
  const picked=view.troopCardMembers;if(!picked?.size)return [];
  const selected=selection.kind==="squad"&&selection.fromTroopsPanel?new Set(selection.squad.members):null;
  if(!view.troopCardsOpen&&!selected)return [];
  const groups=new Map(),live=new Set(view.village.units);
  for(const u of picked){
    if(u.dead||u.team!==(globalThis.EQUIPE_LOCAL || "jogador")||!live.has(u)||(!view.troopCardsOpen&&!selected.has(u)))continue;
    const key=u.squad||u;let members=groups.get(key);if(!members){members=[];groups.set(key,members);}members.push(u);
  }
  return [...groups.values()].map(troopCardData);
}
function drawTroopCards(view,selection){
  const cards=selectedTroopCards(view,selection);view.troopCardStats=view.troopCardStats||{drawn:0,reloads:0};view.troopCardStats.drawn=0;view.troopCardStats.reloads=0;if(!cards.length)return;
  const ctx=view.ctx,placed=[];ctx.save();ctx.setTransform(view.dpr,0,0,view.dpr,0,0);
  for(const data of cards){
    if(!view.visibleAt(data.x,data.y))continue;
    const [px,py]=project(data.x,data.y),sx=view.rect.x+(px-view.camera.x)*view.scale,sy=view.rect.y+(py-view.camera.y)*view.scale-data.height*view.scale;
    if(sx<0||sx>view.width||sy<-45||sy>view.height+45)continue;
    const width=112,height=data.reload===null?32:37;
    const x=clamp(sx-width/2,3,Math.max(3,view.width-width-3));let y=Math.max(3,sy-height-5);
    for(let tries=0;tries<4&&placed.some(p=>x<p.x+width&&x+width>p.x&&y<p.y+p.h&&y+height>p.y);tries++)y-=height+3;
    y=Math.max(3,y);placed.push({x,y,h:height});
    const bodyY=y+(data.reload===null?0:5);
    if(data.reload!==null){ctx.fillStyle="#151c20";ctx.fillRect(x,y,width,4);ctx.fillStyle="#f1f3e8";ctx.fillRect(x+1,y+1,(width-2)*data.reload,2);ctx.strokeStyle="#b9c1b1";ctx.lineWidth=.6;ctx.strokeRect(x,y,width,4);view.troopCardStats.reloads++;}
    ctx.drawImage(troopCardSprite(data),x,bodyY,width,32);view.troopCardStats.drawn++;
  }
  ctx.restore();
}
(() => {
  Ganchos.camada(VillageMap.prototype, "draw", "tropas-status:fichas", draw => function (selection) {
    const marked=this.troopCardMembers,active=Boolean(marked?.size&&(this.troopCardsOpen||selection.fromTroopsPanel));
    const set=this.troopCardUnitSet||(this.troopCardUnitSet=new Set());set.clear();
    if(active){const current=selection.fromTroopsPanel?new Set(selection.squad?.members||[]):null;for(const u of marked)if(!u.dead&&(this.troopCardsOpen||current?.has(u)))set.add(u);}
    const result=draw.call(this,selection);drawTroopCards(this,selection);return result;
  });
  document.fonts?.ready.then(()=>troopCardSprites.clear());
})();

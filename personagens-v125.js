"use strict";
// PNG atlas: 4 poses por personagem, pés em y=92; desenho apenas, sem alterar IA.
const PersonagensV125 = (() => {
  const rows = Object.freeze({gnomo:0,artesao:1,gnoma:2,crianca:3,senhora:4,neta:5,bruxa:6,fada:7});
  const img = typeof Image !== "undefined" ? new Image() : null;
  if (img) img.src = "sprites/historia/personagens-v125.png";
  function draw(ctx,tipo,x,y,frame=0,face=1,scale=.5) {
    const row=rows[tipo];
    if(row===undefined || !img || !img.complete || !img.naturalWidth) return false;
    ctx.save();ctx.translate(Math.round(x),Math.round(y));
    ctx.scale(face<0?-1:1,1);ctx.imageSmoothingEnabled=false;
    ctx.drawImage(img,(Math.floor(frame)%4+4)%4*96,row*96,96,96,-48*scale,-92*scale,96*scale,96*scale);
    ctx.restore();return true;
  }
  function trabalho(ctx,x,y,face,frame,tool,cargo) {
    ctx.save();ctx.translate(x,y);ctx.scale(face<0?-1:1,1);
    if (tool) {
      ctx.translate(8,-14);ctx.rotate([-.8,-.2,.7,.2][frame%4]);
      ctx.fillStyle="#463323";ctx.fillRect(0,-13,2,17);
      ctx.fillStyle="#aeb7b7";
      if(tool==="pick"||tool==="scythe") {ctx.fillRect(-5,-14,12,2);ctx.fillRect(6,-13,2,4);}
      else if(tool==="hoe")ctx.fillRect(1,-14,6,3);
      else {ctx.fillRect(-3,-15,8,5);ctx.fillStyle="#dce0ce";ctx.fillRect(4,-15,2,5);}
    } else if(cargo) {
      ctx.fillStyle="#594733";ctx.fillRect(-12,-16,7,9);
      ctx.fillStyle=cargo;ctx.fillRect(-11,-15,5,5);
      ctx.fillStyle="#b59c6a";ctx.fillRect(-12,-11,7,2);
    }
    ctx.restore();
  }
  return Object.freeze({draw,rows,trabalho});
})();

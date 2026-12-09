"use strict";
const CoastFrameKernel=(()=>{
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const hash = (x, y) => {
  const n = Math.imul(x + 19, 374761393) + Math.imul(y + 61, 668265263);
  return ((Math.imul(n ^ (n >>> 13), 1274126177) >>> 0) % 10000) / 10000;
};
function coastWaveState(phase){
  const p=((phase%1)+1)%1,smooth=(a,b,v)=>{const k=clamp((v-a)/(b-a),0,1);return k*k*(3-2*k);};
  const advance=smooth(.08,.62,p),retreat=smooth(.62,.98,p),run=advance*(1-retreat);
  return {phase:p,run,front:.9-.55*run,swell:.94-.5*smooth(.02,.55,p),
    swellAlpha:smooth(.01,.13,p)*(1-smooth(.52,.69,p)),
    breaking:smooth(.28,.49,p)*(1-smooth(.64,.83,p)),
    residual:smooth(.46,.63,p)*(1-smooth(.77,1,p)),
    residualY:.37+.24*retreat,wet:.12+.65*smooth(.2,.58,p)*(1-smooth(.73,1,p))};
}
function draw(atlas,frame){
    const W=atlas.width,H=atlas.height,s=coastWaveState(frame/atlas.frames),theta=s.phase*Math.PI*2,ctx=atlas.tile.getContext("2d");
    const ripple=x=>Math.sin(x/W*Math.PI*2+theta)*1.1+Math.sin(x/W*Math.PI*4-theta)*.35;
    const curve=(y,width,color,alpha=1)=>{
      ctx.globalAlpha=alpha;ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
      for(let x=0;x<=W;x+=3){const yy=y+ripple(x);if(!x)ctx.moveTo(x,yy);else ctx.lineTo(x,yy);}ctx.stroke();ctx.globalAlpha=1;
    };
    for(const name of atlas.names){
      ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation="source-over";ctx.globalAlpha=1;ctx.clearRect(0,0,W,H);
      if(name==="wetSand"){
        const g=ctx.createLinearGradient(0,H*.29,0,H*.69);g.addColorStop(0,"#56766c00");g.addColorStop(.2,"rgba(71,111,96,"+(s.wet*.47)+")");g.addColorStop(.68,"rgba(76,118,106,"+(s.wet*.31)+")");g.addColorStop(1,"#467c7900");ctx.fillStyle=g;ctx.fillRect(0,H*.29,W,H*.4);
        curve(H*.39,1.2,"#c9d9aa",s.wet*.12);
      }else if(name==="waveShadow"){
        curve(H*s.swell+5,8,"#174e61",s.swellAlpha*.13);curve(H*s.swell+4,4,"#174d61",s.swellAlpha*.15);
      }else if(name==="wash"){
        const y=H*s.front,g=ctx.createLinearGradient(0,y-2,0,H);g.addColorStop(0,"#b3e0cc00");g.addColorStop(.13,"rgba(138,206,185,"+(s.run*.36)+")");g.addColorStop(.55,"rgba(74,151,158,"+(s.run*.19)+")");g.addColorStop(1,"#38778800");ctx.fillStyle=g;ctx.fillRect(0,y-2,W,H-y+2);curve(y+2,1.2,"#d4ebce",s.run*.3);
      }else if(name==="waveLight"){
        curve(H*s.swell,4.7,"#c5e7d6",s.swellAlpha*.16);curve(H*s.swell-1,1.3,"#d7eddb",s.swellAlpha*.3);
      }else if(name==="foamBack"){
        for(let i=0;i<11;i++){
          const x=(i+.25+hash(i,7)*.5)/11*W,y=H*s.residualY+hash(i+4,3)*7;
          ctx.globalAlpha=s.residual*(.14+hash(i+9,13)*.18);ctx.strokeStyle="#e2efdb";ctx.lineWidth=.8+hash(i+19,9)*.7;
          ctx.beginPath();ctx.ellipse(x,y,2+hash(i+17,13)*2.4,.5+hash(i+23,17),0,.1,Math.PI*1.4);ctx.stroke();
        }ctx.globalAlpha=1;
      }else{
        const y=H*s.front;curve(y,8,"#eef7df",s.breaking*.12);curve(y,3.6,"#edf5df",s.breaking*.7);curve(y-.7,1.1,"#fff9e8",s.breaking*.68);
        for(let i=0;i<17;i++){const x=(i+.5)/17*W,yy=y+ripple(x)+1+hash(i+2,23)*3.5;ctx.globalAlpha=s.breaking*(.15+hash(i+7,29)*.2);ctx.fillStyle="#f6f7dc";ctx.beginPath();ctx.ellipse(x,yy,.5+hash(i+5,3)*1.2,.4+hash(i+17,3)*.4,0,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;
      }
      ctx.globalCompositeOperation="destination-in";const fade=ctx.createLinearGradient(0,0,W,0);fade.addColorStop(0,"#fff0");fade.addColorStop(.1,"#fff");fade.addColorStop(.9,"#fff");fade.addColorStop(1,"#fff0");ctx.fillStyle=fade;ctx.fillRect(0,0,W,H);ctx.globalCompositeOperation="source-over";
      atlas.layers.get(name).getContext("2d").drawImage(atlas.tile,(frame%atlas.columns)*W,Math.floor(frame/atlas.columns)*H);
    }
}
return Object.freeze({draw});
})();

"use strict";
const {boot}=require('./interface.cjs');
const app=boot();
app.run(`{
const filtered=[],noop=()=>{};
class TestCanvas{
 constructor(w=1,h=1){this.width=w;this.height=h;this.clientWidth=180;this.clientHeight=100;const canvas=this;
 this.paint=new Proxy({canvas,measureText:t=>({width:String(t).length*7}),createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop}),getImageData:()=>({data:new Uint8ClampedArray(4)})},{get:(o,k)=>k in o?o[k]:noop,set:(o,k,v)=>{if(k==='filter'&&v!=='none')filtered.push([canvas,v,canvas.width,canvas.height]);o[k]=v;return true;}});
 }
 getContext(){return this.paint;}getBoundingClientRect(){return {x:0,y:0,width:1000,height:700};}
}
document.createElement=()=>new TestCanvas();devicePixelRatio=2;
const w=new Village();w.waterSeed=42;w.startRival();w.units.length=0;w.time=100;w.hall.level=4;
const canvas=new TestCanvas(1000,700),mini=new TestCanvas(180,100),v=new VillageMap(canvas,mini,w);v.resize();v.centerOn(26,25);
assert(canvas.width*canvas.height<=1600000+3000,'pixel budget');
for(let i=0;i<16;i++){const u=w.makeUnit(i%3?'espadachim':'arqueiro',i%2?'rival':'jogador',26+(i%2)*2,24+Math.floor(i/2)*.3);u.hp=u.maxHp=10000;u.hitAt=w.time;}
for(let i=0;i<180;i++){
 w.navigationQueue().beginFrame();w.ai.beginFrame();w.update(1/60);v.draw({kind:'none'});
 for(const c of v.chunks.values())if(!c.ready)advanceChunk(c,w,Infinity);
 if(v.waterRenderer.coastAtlas)v.waterRenderer.coastAtlas.advance(Infinity);
}
assert(filtered.length>0,'hit feedback was rendered');
assert(filtered.every(([c,f,width,height])=>c!==canvas&&width===160&&height===160),'no filter touches the map framebuffer');
assert(v.groundLayer.stats.hits>0,'reuse ground layer between animation frames');
assert(v.terrainFrameStats.hits>0,'reuse terrain while units move');
assert(v.waterRenderer.stats.surfaceBuilds<70,'water composition has bounded cadence');
const snapshot=JSON.stringify({units:w.units.map(u=>[u.x,u.y,u.hp]),stock:w.stock,time:w.time});
const terrain=v.terrainFrameStats.builds;
for(let i=0;i<40;i++)v.draw({kind:'none'});
assert.equal(JSON.stringify({units:w.units.map(u=>[u.x,u.y,u.hp]),stock:w.stock,time:w.time}),snapshot,'rendering cannot change combat');assert.equal(v.terrainFrameStats.builds,terrain);
const camera={...v.camera},scale=v.scale,time=w.time,ratio=v.dpr;
for(let i=0;i<700;i++)v.observeRenderFrame(.06);
assert(v.dpr<ratio);assert(v.dpr>=.75);assert.deepStrictEqual(v.camera,camera);assert.equal(v.scale,scale);assert.equal(w.time,time);
v.draw({kind:'none'});const panBuilds=v.groundLayer.stats.builds;v.pan(20,10);v.draw({kind:'none'});assert.equal(v.groundLayer.stats.builds,panBuilds,'arrastar pouco só desloca o chão pronto');v.pan(2000,0);v.draw({kind:'none'});assert(v.groundLayer.stats.builds>panBuilds,'fora da margem o chão é refeito');
v.scale*=1.2;v.draw({kind:'none'});w.time=750;v.draw({kind:'none'});
console.log('BATALHA: 16 unidades / efeitos dos golpes preservados / filtro restrito a 160×160 / terreno e água reutilizados / pausa / câmera / zoom / noite / orçamento de pixels / adaptação sem mudar a simulação OK');
console.log(JSON.stringify({terrain:v.terrainFrameStats,water:v.waterRenderer.stats,pixelRatio:v.dpr}));
}
`);

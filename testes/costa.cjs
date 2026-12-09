"use strict";
const assert=require('assert');
const {boot}=require('./interface.cjs');
const demo=boot(undefined,'costa-teste.html');
demo.run(`
for(let i=-100;i<=100;i++){
 const p=i/100,s=coastWaveState(p),repeat=coastWaveState(p+1);
 for(const k of Object.keys(s)){assert(Number.isFinite(s[k]));assert(s[k]>=0&&s[k]<=1);assert(Math.abs(s[k]-repeat[k])<1e-10);}
}
assert(coastWaveState(.55).front<coastWaveState(.1).front);
assert(coastWaveState(.9).front>coastWaveState(.65).front);
assert(coastWaveState(.55).breaking>coastWaveState(.1).breaking);
assert(coastWaveState(.85).residual>coastWaveState(.3).residual);
assert(coastWaveState(.85).wet>coastWaveState(.1).wet);
const atlas=new CoastWaveAtlas();atlas.advance(-Infinity);assert.equal(atlas.built,0);
atlas.advance(Infinity,[17]);assert.equal(atlas.built,32);atlas.advance(Infinity);assert.equal(atlas.built,32);
assert.equal(new Set(atlas.layers.values()).size,6);
assert.equal([...atlas.layers.values()].reduce((sum,c)=>sum+c.width*c.height*4,0),4718592);
for(const shape of ['straight','curve','inlet']){
 const water=createCoastTestWater(shape),before=Array.from(water.wet),field=Array.from(water.field),pilot=new CoastPilot(water,{x:80,y:80},true);
 assert(water.segments.length>0);
 for(const seg of water.segments){assert.equal(pilot.weight(seg),1);for(const p of pilot.geometry.get(seg))assert(p.every(Number.isFinite));}
 assert.deepStrictEqual(Array.from(water.wet),before);assert.deepStrictEqual(Array.from(water.field),field);
}
// Renderizar é somente visual: não muda o terreno nem a posição das unidades.
const w=new Village();w.waterSeed=42;w.startRival();const terrain=Array.from(w.water.wet),field=Array.from(w.water.field),workers=w.workers.map(u=>[u.x,u.y]);
const pilot=new CoastPilot(w.water,{x:w.hall.x+2,y:w.hall.y+2});assert(pilot.center);
const weights=w.water.segments.map(s=>pilot.weight(s));assert(weights.some(x=>x===1));assert(weights.some(x=>x>0&&x<1));assert(weights.some(x=>x===0));
for(const seg of w.water.segments)if(pilot.weight(seg)>0){assert(Math.hypot(seg.x-pilot.center.x,seg.y-pilot.center.y)<pilot.outer);assert(Math.min(seg.x,seg.y,SIZE-seg.x,SIZE-seg.y)<=13);}
const canvas=document.createElement('canvas'),mini=document.createElement('canvas'),view=new VillageMap(canvas,mini,w);view.resize();view.centerOn(pilot.center.x,pilot.center.y);
view.draw({kind:'none'});const r=view.waterRenderer;r.coastAtlas=new CoastWaveAtlas();r.coastAtlas.advance(Infinity);
const bounds=r.visibleTileBounds(4);
for(const [key,segs] of w.water.shoreSectors){const [x,y]=key.split(',').map(Number);if(x>=Math.floor(bounds.left/16)&&x<=Math.floor(bounds.right/16)&&y>=Math.floor(bounds.top/16)&&y<=Math.floor(bounds.bottom/16)&&!r.shoreCache.has(key))r.shoreCache.set(key,r.makeShoreChunk(key,segs));}
view.draw({kind:'none'});const foam=r.stats.foamRenders,mask=r.stats.maskBuilds;
view.draw({kind:'none'});assert.equal(r.stats.foamRenders,foam);assert.equal(r.stats.maskBuilds,mask);
w.time+=.13;view.draw({kind:'none'});assert(r.stats.foamRenders>foam);
const maskBefore=r.stats.maskBuilds;view.pan(20,10);view.draw({kind:'none'});assert(r.stats.maskBuilds>maskBefore);
const zoomMask=r.stats.maskBuilds;view.scale*=1.2;view.draw({kind:'none'});assert(r.stats.maskBuilds>zoomMask);
assert.deepStrictEqual(Array.from(w.water.wet),terrain);assert.deepStrictEqual(Array.from(w.water.field),field);assert.deepStrictEqual(w.workers.map(u=>[u.x,u.y]),workers);
`);
assert.equal(demo.doc.querySelectorAll('.scene').length,3);
const frame=()=>demo.context.nextFrame(performance.now()+1000);
frame();demo.doc.getElementById('pause').click();frame();assert.equal(demo.doc.getElementById('pause').textContent,'Retomar');
for(const [id,event,value]of [['night','change',true],['zoom','change','1.6'],['time','input','2.5']]){
 const el=demo.doc.getElementById(id);el.value=value;el.checked=value;el.listeners[event][0]({target:el});frame();
}
for(const el of demo.doc.querySelectorAll('[data-layer]')){el.checked=false;el.listeners.change[0]();frame();el.checked=true;el.listeners.change[0]();}
demo.doc.getElementById('reset').click();frame();
const canvas=demo.doc.querySelector('.scene').querySelector('canvas');canvas.listeners.pointerdown[0]({button:0,pointerId:1,clientX:100,clientY:100});canvas.listeners.pointermove[0]({pointerId:1,clientX:120,clientY:110});canvas.listeners.pointerup[0]({pointerId:1});frame();
console.log('COSTA: ciclo / 6 camadas independentes / orçamento do atlas / três margens / piloto limitado / terreno intacto / cache na pausa / relógio / câmera / zoom / controles OK');

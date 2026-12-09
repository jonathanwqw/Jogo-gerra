'use strict';
const {boot}=require('../interface.cjs');const app=boot();
app.run(`{
const seen=[], noop=()=>{};
const ctx=new Proxy({drawImage:(im,...args)=>seen.push([im.src,...args])},{get:(o,k)=>k in o?o[k]:noop,set:(o,k,v)=>(o[k]=v,true)});
Image=class{constructor(){this.complete=true;this.naturalWidth=256;this.naturalHeight=256;}};
ArcheryV64.load();assert.equal(ArcheryV64.stats().loaded,8);
const b={id:77,kind:'torre',size:5,x:10,y:12,owner:{hall:{level:1}},team:'jogador',done:true,progress:1,anim:9};
for(const team of ['jogador','rival'])for(let n=1;n<=4;n++){b.team=team;b.owner.hall.level=n;assert(drawStructure(ctx,b).length>=4);assert.equal(seen.at(-1)[0],'sprites/arqueiros/iso-'+n+(team==='rival'?'-rival':'')+'.png');assert.equal(ArcheryV64.arrowHeight(b),16);}
b.done=false;b.progress=.2;const before=seen.length;drawStructure(ctx,b);assert.equal(seen.length,before);drawStructure(ctx,b,'ok');assert.equal(seen.length,before+1);
assert.equal(BUILDINGS.torre.size,5);assert.equal(BUILDINGS.torre.hp,1020);assert.equal(TOWER_ATTACK.range,8);console.log('four levels / both teams / preview / original construction / no stats changes OK');
}`);

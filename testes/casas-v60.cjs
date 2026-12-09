'use strict';
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
const seen=[], noop=()=>{};
const ctx=new Proxy({drawImage:(im,...args)=>seen.push([im.src,...args])},{get:(o,k)=>k in o?o[k]:noop,set:(o,k,v)=>(o[k]=v,true)});
Image=class{constructor(){this.complete=true;this.naturalWidth=96;this.naturalHeight=96;}};
HouseV60.load();assert.equal(HouseV60.stats().loaded,4);
const owner={hall:{level:1}}, b={kind:'casa',x:10,y:12,done:true,progress:1,owner,size:2,team:'jogador'};
for(let n=1;n<=4;n++){owner.hall.level=n;const shape=drawHouse(ctx,b);assert(shape.length>=4);assert.equal(seen.at(-1)[0],'sprites/casas/casa-'+n+'.png');assert.deepStrictEqual(seen.at(-1).slice(1),[...project(b.x,b.y).map((v,i)=>v-[96,104][i]),192,192]);const ws=buildingWindows(b,n);assert.equal(ws.length,n===4?3:2);assert.strictEqual(buildingWindows(b,n),ws);}
const before=seen.length;b.done=false;b.progress=.2;drawHouse(ctx,b);assert.equal(seen.length,before,'construction uses original renderer');drawHouse(ctx,b,'ok');assert.equal(seen.length,before+1);assert.equal(seen.at(-1)[0],'sprites/casas/casa-4.png');
const rival={...b,done:true,owner:{hall:{level:2}},team:'rival'};drawHouse(ctx,rival);assert.equal(seen.at(-1)[0],'sprites/casas/casa-2.png');
assert.equal(HOUSE.size,2);assert.equal(HOUSE.pop,5);assert.equal(HOUSE.hp,550);assert.equal(HOUSE.cost.madeira,25);
console.log('4 stages / anchors / light geometry / ghost / unfinished house / rival / unmodified housing rules OK');
}`);

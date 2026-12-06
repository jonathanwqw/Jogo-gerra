'use strict';
const {boot}=require('../interface.cjs');const app=boot();
app.run(`{
const a=new Village(); a.stock.madeira=5000;a.stock.pedra=5000;
assert.equal(BUILDINGS.torre.size,5);assert.equal(HOUSE.size,2);
let site;for(let y=a.hall.y-10;y<a.hall.y+10&&!site;y++)for(let x=a.hall.x-10;x<a.hall.x+10&&!site;x++)if(!a.placementProblem(x,y,5,'torre'))site=[x,y];
assert(site,'local de construcao'); const b=a.placeBuilding('torre',...site,[],true);assert.equal(typeof b,'object');assert.equal(b.size,5);
for(let dy=0;dy<5;dy++)for(let dx=0;dx<5;dx++)assert.strictEqual(a.buildingAt(b.x+dx,b.y+dy),b);
assert(a.placementProblem(b.x+4,b.y+4,2,'casa'));
const c=ArcheryV64.center(b);assert.equal(c.x,b.x+2.5);assert.equal(c.y,b.y+2.5);
assert.equal(project(b.x+5,b.y+5)[1]-project(b.x,b.y)[1],160);
assert.equal(project(b.x+5,b.y)[0]-project(b.x,b.y+5)[0],320);
b.done=true;b.target={x:c.x+2,y:c.y,team:'rival'};a.isAlive=()=>true;let shot;a.shoot=(origin,target,spec,z)=>{shot={origin,spec,z};};a.updateTowers(.1);assert(shot);assert.equal(shot.origin.x,c.x);assert.equal(shot.origin.y,c.y);assert.equal(shot.spec.range,8);assert.equal(shot.spec.attack,5);
a.removeBuilding(b);for(let dy=0;dy<5;dy++)for(let dx=0;dx<5;dx++)assert(!a.buildingAt(b.x+dx,b.y+dy));console.log('5x5 occupation / no overlap / logical center / 2:1 grid / actual shot origin / removal OK');
}`);

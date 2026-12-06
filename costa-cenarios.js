"use strict";
// Geometrias de bancada; não alteram a geração ou os caminhos das partidas.
function createCoastTestWater(kind){
  const water=Object.create(Hydrology.prototype);
  Object.assign(water,{seed:42,field:new Float32Array(SIZE*SIZE),wet:new Uint8Array(SIZE*SIZE),lakeMask:new Uint8Array(SIZE*SIZE),distanceToWater:new Uint16Array(SIZE*SIZE),segments:[],shoreSectors:new Map(),lakes:[],streams:[],halls:[]});
  for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
    const px=x+.5,py=y+.5;
    water.field[indexOfTile(x,y)]=kind==="curve"?16-Math.hypot(px-96,py-80):px-80-(kind==="inlet"?6.5*Math.exp(-(((py-80)/4)**2)):0);
  }
  water.syncWet();water.computeDistances();water.buildShore();return water;
}

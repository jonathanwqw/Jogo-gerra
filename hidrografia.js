"use strict";

// Terreno aquático estático por semente; correnteza e arrebentação são animadas no renderer.
class Hydrology {
  constructor(seed, halls) {
    this.seed = seed >>> 0;
    this.halls = halls.map(h => ({ x: h.x + 2, y: h.y + 2 }));
    this.field = new Float32Array(SIZE * SIZE);
    this.wet = new Uint8Array(SIZE * SIZE);
    this.lakeMask = new Uint8Array(SIZE * SIZE);
    this.distanceToWater = new Uint16Array(SIZE * SIZE);
    this.lakes = []; this.streams = []; this.segments = []; this.shoreSectors = new Map();
    this.randomState = this.seed || 1;
    this.generate();
  }
  rand() { return (this.randomState = (Math.imul(this.randomState, 1664525) + 1013904223) >>> 0) / 4294967296; }
  noise(x, y) { return fbm(x, y, this.seed % 997 + 101); }
  // Bases e ÁREAS ESTRATÉGICAS (minas disputadas) ficam em terra firme.
  protected(x, y, margin = 18) {
    if (this.halls.some(h => distanceSq(x, y, h.x, h.y) < margin * margin)) return true;
    const extra = Math.max(0, margin - 18) * .6;
    return (globalThis.STRATEGIC_SITES || []).some(s => distanceSq(x, y, s.x, s.y) < (8 + extra) ** 2);
  }
  waterAt(x, y) { return !inside(x, y) || Boolean(this.wet[indexOfTile(x, y)]); }
  sample(x, y) {
    const xx = x - .5, yy = y - .5, ix = Math.floor(xx), iy = Math.floor(yy), fx = xx - ix, fy = yy - iy;
    const at = (a, b) => inside(a, b) ? this.field[indexOfTile(a, b)] : -8;
    return at(ix,iy)*(1-fx)*(1-fy)+at(ix+1,iy)*fx*(1-fy)+at(ix,iy+1)*(1-fx)*fy+at(ix+1,iy+1)*fx*fy;
  }
  syncWet() { for(let i=0;i<this.field.length;i++)this.wet[i]=this.field[i]<0?1:0; }
  landConnected() {
    const start = this.halls[0], sx=Math.floor(start.x+3), sy=Math.floor(start.y+3);
    const visited=new Uint8Array(SIZE*SIZE), queue=new Int32Array(SIZE*SIZE);
    let head=0,tail=0,total=0;
    for(let i=0;i<this.wet.length;i++)if(!this.wet[i])total++;
    const first=indexOfTile(sx,sy);if(this.wet[first])return false;
    queue[tail++]=first;visited[first]=1;
    while(head<tail){const tile=queue[head++],x=tile%SIZE,y=Math.floor(tile/SIZE);
      for(let n=0;n<4;n++){const nx=x+STEPS[n][0],ny=y+STEPS[n][1];if(!inside(nx,ny))continue;
        const next=indexOfTile(nx,ny);if(!visited[next]&&!this.wet[next]){visited[next]=1;queue[tail++]=next;}}
    }
    return tail===total;
  }
  generate() {
    for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
      const edge=Math.min(x+.5,y+.5,SIZE-x-.5,SIZE-y-.5);
      this.field[indexOfTile(x,y)]=edge-(5.5+this.noise(x/20,y/20)*3.6);
    }
    // V37: SEM LAGOS E SEM RIOS no interior — só o mar em volta da ilha.
    this.syncWet();
    for(let i=0;i<this.wet.length;i++)if(this.wet[i]&&Math.min(i%SIZE,Math.floor(i/SIZE),SIZE-1-i%SIZE,SIZE-1-Math.floor(i/SIZE))>10)this.lakeMask[i]=1;
    // Um alisamento leve arredonda as margens sem trocar a classificação de terreno dos centros dos tiles.
    const before=this.field.slice();
    for(let y=1;y<SIZE-1;y++)for(let x=1;x<SIZE-1;x++){
      const i=indexOfTile(x,y),average=(before[i]*4+before[i-1]+before[i+1]+before[i-SIZE]+before[i+SIZE])/8;
      this.field[i]=before[i]<0?Math.min(-.04,average):Math.max(.04,average);
    }
    this.syncWet();this.computeDistances();this.buildShore();
  }
  // V37: connect/channelPath/smoothPath (rios ligando lagos ao mar) apagados — o mapa não tem mais água no interior.
  computeDistances(){
    const q=new Int32Array(SIZE*SIZE);let head=0,tail=0;this.distanceToWater.fill(65535);
    for(let i=0;i<this.wet.length;i++)if(this.wet[i]){this.distanceToWater[i]=0;q[tail++]=i;}
    while(head<tail){const tile=q[head++],x=tile%SIZE,y=Math.floor(tile/SIZE);
      for(let n=0;n<4;n++){const nx=x+STEPS[n][0],ny=y+STEPS[n][1];if(!inside(nx,ny))continue;const k=indexOfTile(nx,ny);
        if(this.distanceToWater[k]>this.distanceToWater[tile]+1){this.distanceToWater[k]=this.distanceToWater[tile]+1;q[tail++]=k;}}
    }
  }
  buildShore(){
    const pairs={1:[[3,0]],2:[[0,1]],3:[[3,1]],4:[[1,2]],6:[[0,2]],7:[[3,2]],8:[[2,3]],9:[[0,2]],11:[[1,2]],12:[[3,1]],13:[[0,1]],14:[[3,0]]};
    for(let y=0;y<SIZE-1;y++)for(let x=0;x<SIZE-1;x++){
      const points=[[x+.5,y+.5],[x+1.5,y+.5],[x+1.5,y+1.5],[x+.5,y+1.5]],v=[this.field[indexOfTile(x,y)],this.field[indexOfTile(x+1,y)],this.field[indexOfTile(x+1,y+1)],this.field[indexOfTile(x,y+1)]];
      const mask=v.reduce((s,n,i)=>s+(n<0?1<<i:0),0);if(mask===0||mask===15)continue;
      const crossings=[];
      for(let e=0;e<4;e++){const n=(e+1)%4;if((v[e]<0)===(v[n]<0))continue;const t=v[e]/(v[e]-v[n]);crossings[e]=[points[e][0]+(points[n][0]-points[e][0])*t,points[e][1]+(points[n][1]-points[e][1])*t];}
      let edges=pairs[mask];
      if(mask===5)edges=v.reduce((a,b)=>a+b,0)<0?[[0,1],[2,3]]:[[3,0],[1,2]];
      if(mask===10)edges=v.reduce((a,b)=>a+b,0)<0?[[3,0],[1,2]]:[[0,1],[2,3]];
      for(const [a,b]of edges){const p=crossings[a],q=crossings[b],dx=q[0]-p[0],dy=q[1]-p[1],len=Math.hypot(dx,dy);if(len<.01)continue;
        const mx=(p[0]+q[0])/2,my=(p[1]+q[1])/2;let nx=-dy/len,ny=dx/len;
        if(this.sample(mx+nx*.18,my+ny*.18)>0){nx=-nx;ny=-ny;}
        const segment={p,q,nx,ny,x:mx,y:my,phase:(mx*.023+my*.017+(this.seed%997)/997)%1};
        this.segments.push(segment);const key=Math.floor(mx/16)+","+Math.floor(my/16);
        if(!this.shoreSectors.has(key))this.shoreSectors.set(key,[]);this.shoreSectors.get(key).push(segment);
      }
    }
  }
}

function freshWaterSeed(){
  if(typeof Lockstep!=="undefined"&&Lockstep.ativo)return (Math.random()*4294967296)>>>0; // multiplayer: a água sai da semente da partida
  if(globalThis.crypto?.getRandomValues){const values=new Uint32Array(1);globalThis.crypto.getRandomValues(values);return values[0];}
  return (Math.random()*4294967296)>>>0;
}

(() => {
  const start=Village.prototype.startRival,blocked=Village.prototype.blocked;
  Village.prototype.blocked=function(x,y){return Boolean(this.water&&inside(x,y)&&this.water.wet[indexOfTile(x,y)])||blocked.call(this,x,y);};
  Village.prototype.startRival=function(...args){const result=start.apply(this,args);this.generateWater(this.waterSeed??freshWaterSeed());return result;};
  Village.prototype.generateWater=function(seed){
    this.waterSeed=seed>>>0;this.water=new Hydrology(this.waterSeed,[this.hall,this.rival.hall]);this.rival.water=this.water;
    for(const node of [...this.nodes.values()])if(this.water.waterAt(node.x,node.y))this.nodes.delete(indexOfTile(node.x,node.y));
    this.repairWaterTrails();
    const relocate=entity=>{
      if(!this.water.waterAt(Math.floor(entity.x),Math.floor(entity.y)))return;
      const ox=Math.floor(entity.x),oy=Math.floor(entity.y);
      for(let r=1;r<SIZE;r++)for(let y=Math.max(1,oy-r);y<=Math.min(SIZE-2,oy+r);y++)for(let x=Math.max(1,ox-r);x<=Math.min(SIZE-2,ox+r);x++){
        if(Math.max(Math.abs(x-ox),Math.abs(y-oy))!==r||this.blocked(x,y))continue;
        const jitter=hash((entity.id||0)+x,y+37);
        entity.x=x+.28+jitter*.44;entity.y=y+.28+hash((entity.id||0)+y,x+71)*.44;if(entity.home)entity.home=[entity.x,entity.y];return;
      }
    };
    for(const entity of [...this.units,...this.sheep,...this.workers,...this.rival.workers])relocate(entity);
    for(const herd of this.herds)relocate(herd);
    for(const camp of this.camps||[])relocate(camp);
    this.navigationRevision=(this.navigationRevision||0)+1;this.tileLooks=null;
    return this.water;
  };
  Village.prototype.repairWaterTrails=function(){
    // Conecta bolsões terrestres cortando apenas árvores. Nunca abre pontes nem aterra água.
    const first=this.around(this.hall.x,this.hall.y,HALL_SIZE)[0],N=SIZE*SIZE;
    const dist=new Int32Array(N).fill(0x3fffffff),prev=new Int32Array(N).fill(-1),heap=[];
    const push=item=>{heap.push(item);for(let i=heap.length-1;i>0;){const p=(i-1)>>1;if(heap[p][0]<=heap[i][0])break;[heap[p],heap[i]]=[heap[i],heap[p]];i=p;}};
    const pop=()=>{const value=heap[0],last=heap.pop();if(heap.length){heap[0]=last;for(let i=0;;){let m=i,l=i*2+1,r=l+1;if(l<heap.length&&heap[l][0]<heap[m][0])m=l;if(r<heap.length&&heap[r][0]<heap[m][0])m=r;if(m===i)break;[heap[m],heap[i]]=[heap[i],heap[m]];i=m;}}return value;};
    const startTile=indexOfTile(...first);dist[startTile]=0;push([0,startTile]);
    while(heap.length){const [d,tile]=pop();if(d!==dist[tile])continue;const x=tile%SIZE,y=Math.floor(tile/SIZE);
      for(let n=0;n<4;n++){const nx=x+STEPS[n][0],ny=y+STEPS[n][1];if(!inside(nx,ny)||this.water.waterAt(nx,ny))continue;
        const k=indexOfTile(nx,ny),node=this.nodes.get(k);
        if((node&&node.type!=="madeira")||this.inHall(nx,ny)||this.rival.inHall(nx,ny)||this.buildingAt(nx,ny))continue;
        const next=d+(node?1:0);if(next>=dist[k])continue;dist[k]=next;prev[k]=tile;push([next,k]);}
    }
    const visited=new Uint8Array(N),components=[];
    for(let tile=0;tile<N;tile++){
      if(visited[tile]||this.blocked(tile%SIZE,Math.floor(tile/SIZE)))continue;
      const queue=[tile];visited[tile]=1;let best=tile;
      for(let i=0;i<queue.length;i++){const t=queue[i],x=t%SIZE,y=Math.floor(t/SIZE);if(dist[t]<dist[best])best=t;
        for(let n=0;n<4;n++){const nx=x+STEPS[n][0],ny=y+STEPS[n][1];if(!inside(nx,ny))continue;const k=indexOfTile(nx,ny);if(!visited[k]&&!this.blocked(nx,ny)){visited[k]=1;queue.push(k);}}}
      if(queue.length>=3&&dist[best]>0&&dist[best]<0x3fffffff)components.push(best);
    }
    components.sort((a,b)=>dist[a]-dist[b]);
    for(const target of components)for(let t=target;t!==-1;t=prev[t]){const node=this.nodes.get(t);if(node?.type==="madeira")this.nodes.delete(t);}
  };
  const move=Village.prototype.moveUnit,updateUnit=Village.prototype.updateUnit;
  Village.prototype.updateUnit=function(unit,dt){
    if(unit.waterBlocked&&this.time>=unit.waterRetryAt){unit.waterBlocked=false;unit.goal=null;unit.route=[];unit.repath=0;}
    return updateUnit.call(this,unit,dt);
  };
  Village.prototype.moveUnit=function(unit,dt,speed,stopAt){
    if(unit.waterBlocked&&this.time<unit.waterRetryAt)return;
    // Subpassos também protegem chamadas com dt maior que o passo normal do jogo.
    const steps=Math.max(1,Math.ceil(dt*speed/.22));let result;
    for(let i=0;i<steps;i++){
      const x=unit.x,y=unit.y,goal=unit.goal;
      result=move.call(this,unit,dt/steps,speed,stopAt);
      if(this.water&&this.water.waterAt(Math.floor(unit.x),Math.floor(unit.y))){
        unit.x=x;unit.y=y;unit.vx=0;unit.vy=0;unit.route=[];unit.goal=goal||[x,y];unit.waterBlocked=true;unit.waterRetryAt=this.time+.8;break;
      }
    }
    return result;
  };
  const orderMove=Village.prototype.orderMove,attack=Village.prototype.attackWith;
  Village.prototype.orderMove=function(unit,...args){unit.waterBlocked=false;return orderMove.call(this,unit,...args);};
  Village.prototype.attackWith=function(squad,...args){for(const unit of squad.members)unit.waterBlocked=false;return attack.call(this,squad,...args);};

})();

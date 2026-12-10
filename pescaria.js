"use strict";

BUILDINGS.cais = { minLevel: 2, name: "Cais", cost: { madeira: 150 }, time: 40, hp: 1400, pop: 0, size: 2 };

const FISHING_BOAT = { cost: { madeira: 75 }, time: 40, hp: 90, speed: 1.25, capacity: 30, castTime: 8, catch: 8, queueLimit: 3 };

function entitiesInSelectionRectangle(world, rect, mode, screenPoint) {
  const left=Math.min(rect.x0,rect.x1),right=Math.max(rect.x0,rect.x1),top=Math.min(rect.y0,rect.y1),bottom=Math.max(rect.y0,rect.y1);
  const list=mode==="troops"?world.units.filter(u=>u.team==="jogador"&&!u.dead):world.workers.filter(w=>!w.dead);
  return list.filter(entity=>{const [x,y]=screenPoint(entity);return x>=left&&x<=right&&y>=top&&y<=bottom;});
}
function selectedTroopGroup(units) {
  const members=[...new Set(units)].filter(u=>u.team==="jogador"&&!u.dead);
  return { id:"grupo-"+members.map(u=>u.id).join("-"),name:"Tropas selecionadas",members,selectionOnly:true,key:null };
}
function fishContains(spot,x,y,margin=1) {
  const dx=x-spot.x,dy=y-spot.y,c=Math.cos(spot.angle),s=Math.sin(spot.angle);
  return ((dx*c+dy*s)/(spot.rx*margin))**2+((-dx*s+dy*c)/(spot.ry*margin))**2<=1;
}
function waterComponents(water) {
  const labels=new Uint16Array(SIZE*SIZE),groups=[],queue=new Int32Array(SIZE*SIZE);let id=0;
  for(let first=0;first<labels.length;first++){
    if(!water.wet[first]||labels[first])continue;
    const group={id:++id,tiles:[],ocean:false};let head=0,tail=0;queue[tail++]=first;labels[first]=id;
    while(head<tail){const t=queue[head++],x=t%SIZE,y=Math.floor(t/SIZE);group.tiles.push(t);if(x===0||y===0||x===SIZE-1||y===SIZE-1)group.ocean=true;
      for(let n=0;n<4;n++){const nx=x+STEPS[n][0],ny=y+STEPS[n][1];if(!inside(nx,ny))continue;const k=indexOfTile(nx,ny);if(water.wet[k]&&!labels[k]){labels[k]=id;queue[tail++]=k;}}}
    groups.push(group);
  }
  return {labels,groups};
}

Object.assign(Village.prototype, {
  setupFishing() {
    this.boats=[];this.fishSchools=[];this.seagulls=[];this.nextBoatId=1;
    this.aquatic=waterComponents(this.water);this.boatRoutes=new RouteWorkspace();
    this.boatTerrain={nodes:new TerrainNodes(),hall:this.hall,rival:this.rival,navigationRevision:this.water.seed,blocked:(x,y)=>!inside(x,y)||!this.water.wet[indexOfTile(x,y)]};
    const seed=this.water.seed;
    for(const group of this.aquatic.groups){
      if(group.tiles.length<45)continue;
      const count=group.ocean?Math.min(18,Math.max(10,Math.floor(group.tiles.length/550))):Math.min(4,Math.max(1,Math.floor(group.tiles.length/180)));
      for(let tries=0,placed=0;placed<count&&tries<group.tiles.length*2;tries++){
        const k=Math.floor(hash(tries+seed%10007,group.id*79+31)*group.tiles.length),tile=group.tiles[k],x=tile%SIZE+.5,y=Math.floor(tile/SIZE)+.5;
        if(this.water.field[tile]>-1.05)continue;
        const gx=this.water.sample(x+.4,y)-this.water.sample(x-.4,y),gy=this.water.sample(x,y+.4)-this.water.sample(x,y-.4);
        const angle=Math.abs(gx)+Math.abs(gy)>.03?Math.atan2(gx,-gy):hash(tries,seed%997)*Math.PI;
        const spot={id:this.fishSchools.length+1,x,y,angle,rx:3.7+hash(tries+41,seed%997)*1.3,ry:1.05+hash(tries+67,seed%997)*.4,component:group.id,amount:1000+Math.floor(hash(tries+83,seed%997)*600),initialAmount:0};
        if(this.fishSchools.some(f=>distanceSq(x,y,f.x,f.y)<11**2))continue;
        let valid=true;
        for(let n=0;n<20;n++){
          const t=n/20*Math.PI*2,dx=Math.cos(t)*spot.rx,dy=Math.sin(t)*spot.ry,px=x+dx*Math.cos(angle)-dy*Math.sin(angle),py=y+dx*Math.sin(angle)+dy*Math.cos(angle);
          const xx=Math.floor(px),yy=Math.floor(py);if(!inside(xx,yy)||!this.water.wet[indexOfTile(xx,yy)]||this.aquatic.labels[indexOfTile(xx,yy)]!==group.id){valid=false;break;}
        }
        if(valid)for(let yy=Math.max(0,Math.floor(y-spot.rx-1));yy<=Math.min(SIZE-1,Math.ceil(y+spot.rx+1))&&valid;yy++)for(let xx=Math.max(0,Math.floor(x-spot.rx-1));xx<=Math.min(SIZE-1,Math.ceil(x+spot.rx+1));xx++)if(fishContains(spot,xx+.5,yy+.5)&&!this.water.wet[indexOfTile(xx,yy)]){valid=false;break;}
        if(!valid)continue;spot.initialAmount=spot.amount;this.fishSchools.push(spot);placed++;
      }
    }
    // Bandos pequenos e limitados: cada gaivota acompanha um cardume.
    for(let i=0;i<Math.min(24,this.fishSchools.length*2);i++)this.seagulls.push({id:i+1,school:this.fishSchools[Math.floor(i/2)%this.fishSchools.length],phase:hash(i+seed%997,29)*Math.PI*2,radius:2+hash(i+17,91)*2.7,height:48+hash(i+11,93)*35});
  },
  findFishingLanding() {
    if(this.fishingLanding)return this.fishingLanding;
    const candidates=[],cx=this.hall.x+2,cy=this.hall.y+2;
    const useful=new Set(this.fishSchools.filter(f=>f.amount>0).map(f=>f.component));
    for(let y=1;y<SIZE-1;y++)for(let x=1;x<SIZE-1;x++){
      if(!this.water.wet[indexOfTile(x,y)]||!useful.has(this.aquatic.labels[indexOfTile(x,y)]))continue;
      const d=distanceSq(x+.5,y+.5,cx,cy);if(d>48**2)continue;
      for(let n=0;n<4;n++){const lx=x+STEPS[n][0],ly=y+STEPS[n][1];if(!this.blocked(lx,ly))candidates.push({x:x+.5,y:y+.5,landX:lx,landY:ly,component:this.aquatic.labels[indexOfTile(x,y)],distance:d});}
    }
    candidates.sort((a,b)=>a.distance-b.distance);
    const start=this.around(this.hall.x,this.hall.y,4)[0];
    for(const point of candidates)if(this.path(...start,[[point.landX,point.landY]])){this.fishingLanding=point;return point;}
    return null;
  },
  dockLanding(x,y,size=BUILDINGS.cais.size) {
    const {water,aquatic}=this.world||this;
    if(!water||!aquatic)return null;
    const candidates=[];
    for(const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0]])for(let i=0;i<size;i++){
      const lx=dx===1?x+size-1:dx===-1?x:x+i,ly=dy===1?y+size-1:dy===-1?y:y+i;
      const wx=lx+dx,wy=ly+dy;if(!inside(wx,wy)||!water.waterAt(wx,wy))continue;
      const component=aquatic.labels[indexOfTile(wx,wy)];
      if(!aquatic.groups.some(g=>g.id===component&&g.tiles.length>=45))continue;
      candidates.push({x:wx+.5,y:wy+.5,landX:lx,landY:ly,component,dx,dy,distance:Math.abs(i-(size-1)/2)});
    }
    return candidates.sort((a,b)=>a.distance-b.distance)[0]||null;
  },
  fishingDock(dock) { return dock||this.buildings.find(b=>b.kind==="cais"&&b.done&&!b.dead); },
  trainFishingBoat(dock) {
    if(this.hall.level<2)return "Requer o Centro da Cidade no nível 2.";
    dock=this.fishingDock(dock);
    if(!dock||!this.buildings.includes(dock)||dock.kind!=="cais"||!dock.done||dock.dead)return "Construa um Cais e selecione-o para produzir barcos.";
    if((dock.boatQueue||0)>=FISHING_BOAT.queueLimit)return "Fila de barcos cheia.";
    if(!this.canPay(FISHING_BOAT.cost))return "Madeira insuficiente: o barco custa 75.";
    if(!dock.landing)return "Este cais não tem uma saída para a água.";
    this.pay(FISHING_BOAT.cost,false,{x:dock.x+1,y:dock.y+1});dock.boatQueue=(dock.boatQueue||0)+1;return null;
  },
  cancelFishingBoat(dock) {
    dock=this.fishingDock(dock);if(!dock?.boatQueue)return;
    dock.boatQueue--;if(!dock.boatQueue)dock.boatTraining=0;this.pay(FISHING_BOAT.cost,true);
  },
  spawnFishingBoat(dock,team="jogador") {
    const home=dock?.landing||this.findFishingLanding();if(!home)return null;
    const b={id:this.nextBoatId++,team,x:home.x,y:home.y,hp:FISHING_BOAT.hp,maxHp:FISHING_BOAT.hp,home:{...home},dockId:dock?.id,route:[],state:"parado",cargo:0,castTime:0,school:null,auto:true,heading:0,dead:false};
    this.boats.push(b);this.autoFish(b);return b;
  },
  boatPath(boat,x,y) {
    const tx=Math.floor(x),ty=Math.floor(y);if(!inside(tx,ty)||!this.water.wet[indexOfTile(tx,ty)])return null;
    return this.boatRoutes.search(this.boatTerrain,Math.floor(boat.x),Math.floor(boat.y),[[tx,ty]]);
  },
  routeBoat(boat,x,y,state) {
    const route=this.boatPath(boat,x,y);if(!route)return false;
    boat.route=route.slice(1);boat.state=state;boat.castTime=0;
    if(state==="indo")boat.auto=false;
    return true;
  },
  orderFishing(boat,school) {
    if(!school||school.amount<=0||school.component!==boat.home.component)return false;
    const angle=boat.id*2.399,dx=Math.cos(angle)*.7,dy=Math.sin(angle)*.7;
    let x=school.x+dx,y=school.y+dy;
    if(!inside(Math.floor(x),Math.floor(y))||!this.water.wet[indexOfTile(Math.floor(x),Math.floor(y))]){x=school.x;y=school.y;}
    if(!this.routeBoat(boat,x,y,"indo_pescar"))return false;
    boat.school=school;boat.auto=true;return true;
  },
  autoFish(boat) {
    boat.auto=true;
    const candidates=this.fishSchools.filter(s=>s.amount>0&&s.component===boat.home.component).sort((a,b)=>{
      const assigned=s=>this.boats.filter(other=>other!==boat&&other.school===s&&other.auto).length;
      return distanceSq(boat.x,boat.y,a.x,a.y)*(1+assigned(a)*.3)-distanceSq(boat.x,boat.y,b.x,b.y)*(1+assigned(b)*.3);
    });
    for(const s of candidates)if(this.orderFishing(boat,s))return true;
    boat.state="aguardando_cardume";boat.route=[];return false;
  },
  returnFishingBoat(boat) {
    boat.auto=false;
    return this.routeBoat(boat,boat.home.x,boat.home.y,"voltando");
  },
  stopFishingBoat(boat) { boat.auto=false;boat.route=[];boat.castTime=0;boat.state="parado"; },
  depositFish(boat) {
    const vila=boat.team==="rival"?this.rival:this;
    const amount=Math.min(boat.cargo,Math.max(0,vila.level.storage-vila.stock.comida));
    if(amount){vila.stock.comida+=amount;vila.total.comida+=amount;vila.deliveries.push({time:this.time,type:"comida",amount});boat.cargo-=amount;this.effect(boat.x,boat.y,"+"+amount+" peixe",RESOURCE.comida.color,42);this.sound("deposit",boat.x,boat.y);}
    if(boat.cargo){boat.state="armazem_cheio";return;}
    if(boat.auto)this.autoFish(boat);else boat.state="parado";
  },
  updateFishing(dt) {
    if(!this.boats)return;
    const vilas=this.rival?.humano?[this,this.rival]:[this];
    for(const vila of vilas)for(const dock of vila.buildings){
      if(dock.kind!=="cais"||!dock.done||dock.dead||!dock.boatQueue||vila.population>=vila.popCap)continue;
      dock.boatTraining=(dock.boatTraining||0)+dt;
      if(dock.boatTraining>=FISHING_BOAT.time){
        const boat=this.spawnFishingBoat(dock,vila.team);
        if(boat){dock.boatQueue--;dock.boatTraining=dock.boatQueue?dock.boatTraining-FISHING_BOAT.time:0;vila.onMessage("Barco pesqueiro pronto no cais: procurando cardumes.");}
      }
    }
    for(const b of this.boats){
      if(b.dead||b._navigationPending)continue;
      let movement=dt*FISHING_BOAT.speed;
      while(b.route.length&&movement>0){const p=b.route[0],dx=p[0]-b.x,dy=p[1]-b.y,d=Math.hypot(dx,dy);b.heading=Math.atan2(dy,dx);
        if(d<=movement){b.x=p[0];b.y=p[1];b.route.shift();movement-=d;}else{b.x+=dx/d*movement;b.y+=dy/d*movement;movement=0;}}
      if(b.route.length)continue;
      if(b.state==="indo_pescar"){b.state="pescando";b.castTime=0;}
      else if(b.state==="voltando"){this.depositFish(b);continue;}
      else if(b.state==="indo"){b.state="parado";continue;}
      else if(b.state==="armazem_cheio"){this.depositFish(b);continue;}
      if(b.state!=="pescando")continue;
      if(!b.school||b.school.amount<=0){if(b.cargo)this.routeBoat(b,b.home.x,b.home.y,"voltando");else if(b.auto)this.autoFish(b);continue;}
      b.castTime+=dt;
      if(b.castTime>=FISHING_BOAT.castTime){
        b.castTime-=FISHING_BOAT.castTime;const amount=Math.min(FISHING_BOAT.catch,b.school.amount,FISHING_BOAT.capacity-b.cargo);b.school.amount-=amount;b.cargo+=amount;
        if(b.cargo>=FISHING_BOAT.capacity||b.school.amount<=0)this.routeBoat(b,b.home.x,b.home.y,"voltando");
      }
    }
  }
});

(() => {
  const start=Village.prototype.startRival;
  const population=Object.getOwnPropertyDescriptor(Village.prototype,"population").get;
  Object.defineProperty(Village.prototype,"population",{get(){
    const barcos=(this.world||this).boats;
    const time=this.team||"jogador";
    return population.call(this)+(barcos?.filter(b=>!b.dead&&b.team===time).length||0);
  },configurable:true});
  Village.prototype.startRival=function(...args){const result=start.apply(this,args);this.setupFishing();return result;};
  Ganchos.camada(Village.prototype, "update", "pescaria:pesca", update => function (dt) {const result=update.call(this,dt);if(!this.world&&!this.result)this.updateFishing(dt);return result;});
})();

// O cais ocupa terra firme e precisa de uma saída de água na borda.
(() => {
  const placement=Village.prototype.placementProblem,place=Village.prototype.placeBuilding,remove=Village.prototype.removeBuilding;
  Village.prototype.placementProblem=function(x,y,size,kind){
    const problem=placement.call(this,x,y,size);if(problem)return problem;
    return kind==="cais"&&!this.dockLanding(x,y,size)?"Posicione o Cais em terra firme, encostado na água.":null;
  };
  Village.prototype.placeBuilding=function(kind,x,y,...args){
    if(kind==="cais"){const problem=this.placementProblem(x,y,BUILDINGS.cais.size,kind);if(problem)return problem;}
    const b=place.call(this,kind,x,y,...args);
    if(kind==="cais"&&b&&typeof b==="object"){b.landing=this.dockLanding(x,y,b.size);b.boatQueue=0;b.boatTraining=0;}
    return b;
  };
  Village.prototype.removeBuilding=function(b){
    if(b.kind==="cais"&&this.buildings.includes(b)){const queued=b.boatQueue||0;if(!b.dead)for(let i=0;i<queued;i++)this.pay(FISHING_BOAT.cost,true);b.boatQueue=0;b.boatTraining=0;}
    return remove.call(this,b);
  };
  Object.defineProperties(Village.prototype,{
    boatQueue:{get(){return this.buildings.reduce((n,b)=>n+(b.boatQueue||0),0);},configurable:true},
    boatTraining:{get(){return this.buildings.reduce((n,b)=>n+(b.boatTraining||0),0);},configurable:true}
  });
})();

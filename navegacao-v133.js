"use strict";
// V133: uma rota de ida e volta; só o mapa ativo simula e desenha.
const NavegacaoV133=(()=>{
 const CAP=20,DURATION=5,states=new Map(),passengers=[],pending=new Map();
 const S={active:null,transit:null,error:null,arrivals:0};
 const shipImage=typeof Image==="function"?new Image():null;if(shipImage)shipImage.src="sprites/navio-v133/navio-animado.png";
 const dimensions=size=>{SIZE=size;OFF=(size-40)/2;MAP_WIDTH=size*TILE_X;MAP_HEIGHT=2*size*TILE_Y;};
 function inSize(size,fn){const old=SIZE;dimensions(size);try{return fn();}finally{dimensions(old);}}
 function ship(ctx,x,y,time,scale=1){
  if(shipImage?.complete&&shipImage.naturalWidth===1024){const f=Math.floor(time*3)%4;ctx.save();ctx.imageSmoothingEnabled=false;ctx.drawImage(shipImage,(f%2)*512,Math.floor(f/2)*512,512,512,x-256*scale,y-430*scale,512*scale,512*scale);ctx.restore();}
  else {ctx.save();ctx.fillStyle="#654a32";ctx.fillRect(x-150*scale,y-60*scale,300*scale,70*scale);ctx.fillStyle="#d9d0af";for(let i=-1;i<=1;i++){ctx.fillRect(x+i*86*scale,y-230*scale,4*scale,190*scale);ctx.fillRect(x+i*86*scale-65*scale,y-205*scale,62*scale,105*scale);}ctx.restore();}
 }
 function findPort(w){
  if(!w.water)return null;
  const xs=[];for(let d=0;d<Math.floor(SIZE/2)-10;d++)for(const sign of d?[1,-1]:[1])xs.push(Math.floor(SIZE/2)+d*sign);
  const start=w.around(w.hall.x,w.hall.y,HALL_SIZE)[0];if(!start)return null;
  for(const x of xs)for(let y=5;y<17;y++){
   if(w.water.waterAt(x,y)||!w.water.waterAt(x,y-2))continue;
   let valid=true;const removed=[];
   for(let yy=y;yy<y+5&&valid;yy++)for(let xx=x-3;xx<=x+3;xx++){const n=w.nodes.get(indexOfTile(xx,yy));if(w.water.waterAt(xx,yy)||w.occ.has(indexOfTile(xx,yy))||(n&&n.type!=="madeira")){valid=false;break;}}
   if(!valid)continue;
   for(let yy=y;yy<y+5;yy++)for(let xx=x-3;xx<=x+3;xx++){const i=indexOfTile(xx,yy),n=w.nodes.get(i);if(n){removed.push(n);w.nodes.delete(i);}}
   if(w.path(...start,[[x,y+2]])){w.navigationRevision=(w.navigationRevision||0)+1;return {land:[x+.5,y+2.5],water:[x+.5,y-3],name:"Porto do Norte"};}
   for(const n of removed)w.nodes.set(indexOfTile(n.x,n.y),n);
  }
  return null;
 }
 function addPort(state){
  const w=state.world,p=state.port;w.decos||=[];
  const d={x:p.water[0]-4,y:p.water[1]-4,depth:p.water[0]+p.water[1],hit:true,transportShip:true,state,cover:true,draw(ctx){
   const [x,y]=project(...p.water);ship(ctx,x,y,w.time,1.05);
   ctx.save();ctx.font="bold 12px system-ui";ctx.textAlign="center";ctx.fillStyle="#e6e6c7";ctx.fillText("NAVIO · "+passengers.length+"/20",x,y+28);ctx.restore();
   return [[x-245,y-155],[x+225,y-235],[x+250,y-55],[x-185,y+45]];
  }};
  w.decos.push(d);state.ship=d;
  w.decos.push({x:p.land[0],y:p.land[1],depth:p.land[0]+p.land[1]+.1,draw(ctx){
   const [x,y]=project(...p.land);ctx.save();ctx.fillStyle="#674d33";for(let i=0;i<8;i++)ctx.fillRect(x-22-i*5,y-8-i*8,44,5);ctx.fillStyle="#aa8a58";ctx.fillRect(x-26,y-8,4,16);ctx.fillRect(x+20,y-8,4,16);ctx.restore();return null;
  }});
 }
 function createOrigin(){
  const port=findPort(village);if(!port){S.error="Não foi encontrado um porto acessível na costa norte.";return null;}
  const state={id:"origem",name:"Ilha original",size:SIZE,world:village,map:view,port,active:true};state.world._travelState=state;state.world.mapSize=SIZE;states.set(state.id,state);S.active=state;addPort(state);return state;
 }
 // V134: três lagoas no interior da ilha, longe do porto, das casas, das estradas e dos recursos
 const ILHA_LAGOS=[[14.5,26.5,2.6],[47.5,45.5,3],[26.5,47.5,2.6]];
 function makeIsland(){return inSize(64,()=>{
  const w=new Village(showToast,{empty:true});w.team="jogador";w.mapSize=64;w.expeditionIsland=true;Object.assign(w.hall,{x:35,y:18,size:HALL_SIZE,team:"jogador",isBuilding:true,isHall:true,maxHp:w.level.hp});
  // Uma única conta de recursos do jogador: não há cópia nem bônus de início de partida.
  const home=states.get("origem").world;w.stock=home.stock;w.potions=home.potionStock();w.ingredients=home.alchemyStock();
  Object.defineProperty(w,"popCap",{get(){return Math.min(POP_MAX,20+this.level.pop+this.houses*housePopulationForLevel(this.hall.level));}});
  w.waterSeed=133;w.water=new Hydrology(133,[w.hall]);
  for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){const dx=(x+.5-32)/25,dy=(y+.5-32)/21;let f=(1-dx*dx-dy*dy)*10;for(const [lx,ly,lr]of ILHA_LAGOS){const d=Math.hypot(x+.5-lx,y+.5-ly)/lr;if(d<1.6)f=Math.min(f,(d-1)*6);}w.water.field[indexOfTile(x,y)]=f;}
  w.water.syncWet();w.water.computeDistances();w.water.buildShore();w.setupFishing();w.time=home.time;w.nextUnitId=home.nextUnitId;w.decos=[];w.neutralResidents=[];
  const houses=[[22,25],[29,28],[39,29],[23,37],[34,39],[43,37]],townOwner={hall:{level:1},team:"neutro"};
  for(const [i,[x,y]]of houses.entries()){
   const b={id:20000+i,kind:"casa",x,y,size:2,done:true,progress:1,hp:HOUSE.hp,maxHp:HOUSE.hp,team:"neutro",owner:townOwner};w.occupy(b);
   w.decos.push({x:x+1,y:y+1,depth:buildingDepth(b),hit:true,neutralTownHouse:true,draw:ctx=>drawStructure(ctx,b)});
   const n=new NpcJornada({v:w,nevoa:{vista:()=>true}},"aldeao",x+.5,y+2.7);n.fake.team="neutro";n.hit=true;n.neutralResident=true;n.home=[n.x,n.y];n.vel=.45;n.nextWalk=i*2+3;w.neutralResidents.push(n);w.decos.push(n);
  }
  const road=(x,y)=>Math.abs(x-32)<3||Math.abs(y-32)<3||(x>=32&&x<=42&&y>=15&&y<=25)||houses.some(([hx,hy])=>Math.abs(x-hx)<4&&Math.abs(y-hy)<4);
  for(let y=13;y<54;y++)for(let x=9;x<56;x++)if(!w.water.waterAt(x,y)&&!w.inHall(x,y)&&!w.occ.has(indexOfTile(x,y))&&!road(x,y)&&hash(x+133,y)>.57){w.nodes.set(indexOfTile(x,y),{type:"madeira",x,y,amount:RESOURCE.madeira.amount});w.forest[indexOfTile(x,y)]=.7;}
  for(const [type,x0,y0,count]of [["comida",23,20,6],["comida",40,42,6],["ouro",16,33,4],["pedra",48,34,4]])for(let i=0;i<count;i++){
   const x=x0+i%2,y=y0+Math.floor(i/2);if(!w.water.waterAt(x,y)&&!w.occ.has(indexOfTile(x,y)))w.nodes.set(indexOfTile(x,y),{type,x,y,amount:RESOURCE[type].amount});
  }
  const state={id:"enseada",name:"Ilha da Enseada",size:64,world:w,map:null,port:{land:[32.5,15.5],water:[32.5,8],name:"Porto da Enseada"},active:false};w._travelState=state;addPort(state);
  architectureOf(w).bus.subscribe("entidade.removida",()=>{selectionDirtyV49=true;});
  state.map=new VillageMap(canvas,byId("minimap"),w);state.map.resize();state.map.centerOn(32.5,19);return state;
 });}
 function queueBoard(units){
  if(S.transit)return "A travessia já começou.";if(!S.active)return S.error||"Porto indisponível.";
  const w=S.active.world,land=S.active.port.land;let added=0;
  for(const u of units){
   if(passengers.length+pending.size>=CAP)break;
   if(!u||u.dead||u.hp<=0||u.team!=="jogador"||u.isWorker||u.embarked||!w.units.includes(u)||pending.has(u))continue;
   if(w.orderMove(u,...land)){pending.set(u,{world:w});added++;}
  }
  refresh();return added?null:"Selecione soldados ou aproxime uma tropa do porto. O navio comporta 20 soldados.";
 }
 function boardArrivals(){
  if(!S.active||S.transit)return;const w=S.active.world,p=S.active.port.land;
  for(const [u,entry]of pending){
   if(entry.world!==w||u.dead||u.hp<=0||!w.units.includes(u)){pending.delete(u);continue;}
   if(u._navMove&&distanceSq(...u._navMove,...p)>4){pending.delete(u);continue;}
   if(distanceSq(u.x,u.y,...p)>3.2**2)continue;
   if(passengers.length>=CAP){pending.delete(u);continue;}
   let lineage=u.squad?._travelLineage||u.squad;
   if(lineage&&!lineage._travelHome)lineage._travelHome=w;
   const squad=u.squad;if(squad){squad.members=squad.members.filter(a=>a!==u);if(!squad.members.length){const i=w.squads.indexOf(squad);if(i>=0)w.squads.splice(i,1);}}
   w.cancelNavigation?.(u);w.units.splice(w.units.indexOf(u),1);u.embarked=true;u.route=[];u.goal=null;u.target=null;u.order=null;u.formation=null;u.moveIntent=null;u.guardReturning=false;
   passengers.push({unit:u,lineage,time:w.time});pending.delete(u);
  }
 }
 function landingSpots(state,n){
  const w=state.world,[x,y]=state.port.land,out=[],used=new Set(w.units.filter(u=>!u.dead).map(u=>Math.floor(u.x)+","+Math.floor(u.y)));
  for(let r=0;r<12&&out.length<n;r++)for(let yy=Math.floor(y)-r;yy<=y+r&&out.length<n;yy++)for(let xx=Math.floor(x)-r;xx<=x+r&&out.length<n;xx++){
   const key=xx+","+yy;if(used.has(key)||!inside(xx,yy)||w.blocked(xx,yy))continue;used.add(key);out.push([xx+.5,yy+.5]);
  }
  return out;
 }
 function unload(){
  if(S.transit||!S.active)return "Aguarde a chegada.";
  const state=S.active,w=state.world,spots=landingSpots(state,passengers.length);if(spots.length<passengers.length)return "Não há espaço livre para desembarcar. Libere a margem.";
  for(const [i,p]of passengers.entries()){
   const u=p.unit,delta=w.time-p.time;for(const k of ["_fury","_haste","_healAt","_inHeal","hitAt","shotAt","threatAt"])if(Number.isFinite(u[k]))u[k]+=delta;
   if(w.units.some(a=>a.id===u.id))u.id=w.nextUnitId++;
   w.nextUnitId=Math.max(w.nextUnitId,u.id+1);u.embarked=false;u.owner=w;[u.x,u.y]=spots[i];u.route=[];u.goal=null;u.target=null;u.order=null;u.formation=null;u._navigationPending=false;u._navMove=null;u.walkIntent=null;u.moveIntent=null;u.guardPoint=[u.x,u.y];u.guardReturning=false;u.guardEngaged=false;u.motionMoving=false;
   if(p.lineage){let squad=w.squads.find(s=>s===p.lineage||s._travelLineage===p.lineage);if(!squad){squad=p.lineage._travelHome===w?p.lineage:{id:Math.max(0,...w.squads.map(s=>s.id))+1,key:p.lineage.key,name:p.lineage.name,members:[],_travelLineage:p.lineage};if(!squad.members)squad.members=[];w.squads.push(squad);}u.squad=squad;if(!squad.members.includes(u))squad.members.push(u);}else u.squad=null;
   w.units.push(u);
  }
  const n=passengers.length;passengers.length=0;refresh();return n;
 }
 function activate(state){
  if(S.active){S.active.active=false;if(S.active.map.gpuChao?.canvas)S.active.map.gpuChao.canvas.style.display="none";}
  dimensions(state.size);S.active=state;state.active=true;village=state.world;view=state.map;view.width=0;view.height=0;view.resize();
  selection={kind:"none"};selectionPanelOpen=false;economyOpen=false;mapSelectionOnly=false;placing=null;view.placement=null;troopCommand=null;Pocoes.armed=null;document.body.classList.remove("potion-aim");
  for(const key of Object.keys(lastStock))delete lastStock[key];lastUIClock=-1;lastUIResult=null;selectionPanel.dataset.layout="";uiSnapshots.clear();selectionDirtyV49=false;lastSim=village.time;lastFrame=performance.now();gameClock.reset(lastFrame);
  const obj=byId("jornada-objetivo");if(obj)obj.hidden=!village.jornada?.objetivo;
  ResourceWarmup.coast(view);updateInterface();
 }
 function depart(){
  if(S.transit)return "O navio já está navegando.";if(!S.active)return S.error||"Porto indisponível.";
  if(!passengers.length)return "Embarque ao menos um soldado antes de navegar.";if(pending.size)return "Aguarde os soldados chegarem ou cancele o embarque pendente.";
  if(paused||village.jornada?.dialogo)return "Conclua o diálogo e retome o jogo antes de navegar.";
  if(village.result)return "A partida foi encerrada.";
   abrirPainelUnico("viagem");setSelection({kind:"none"},false);ResourceWarmup.cancel();CoastParallel.stop();JornadaVoice.stop();KingsVoice.stop?.();
  const from=S.active,to=from.id==="origem"?"enseada":"origem";
  // V135: o navio sai pela água do próprio mapa, para longe do centro, até a névoa engolir tudo
  const [wx,wy]=from.port.water,c=SIZE/2,d=Math.hypot(wx-c,wy-c)||1;
  S.transit={from,to,phase:"saida",elapsed:0,last:performance.now(),loaded:false,ship:{x:wx,y:wy},vel:0,dir:[(wx-c)/d,(wy-c)/d]};
  if(from.ship)from.ship.hidden=true;view.cameraLivre=true;
  if(village.jornada?.nevoa)village.jornada.nevoa.revelar(wx,wy,9);   // a água em volta do porto aparece
  for(const id of ["jornada-objetivo","gnome-market","navio-panel"]){const e=byId(id);if(e)e.hidden=true;}
  uiWrite(panel,"hidden",true);return null;
 }
 // V135: a travessia acontece no próprio mar. SAÍDA: o navio acelera para longe do centro e a
 // câmera vai junto; quando o mapa inteiro sai da tela (já dentro da névoa), ele fica guardado
 // como está (suspenso, nada se perde) e a outra ilha é carregada. CHEGADA: o navio aparece na
 // névoa, longe da ilha, e navega até o porto; aí os soldados desembarcam.
 const VMAX=9,ACC=4.5;
 function mapaForaDaTela(){
  const v=view,s=v.scale,W=v.width,H=v.height;if(!(W>0))return true;
  const pts=[[0,0],[SIZE,0],[SIZE,SIZE],[0,SIZE]].map(([x,y])=>{const [px,py]=project(x,y);return [v.rect.x+(px-v.camera.x)*s,v.rect.y+(py-v.camera.y)*s];});
  return pts.every(p=>p[0]<-40)||pts.every(p=>p[0]>W+40)||pts.every(p=>p[1]<-40)||pts.every(p=>p[1]>H+40);
 }
 function advance(dt){
  const t=S.transit;if(!t)return;dt=Math.max(0,Math.min(.1,dt));t.elapsed+=dt;
  if(t.phase==="saida"){
   t.vel=Math.min(VMAX,t.vel+ACC*dt);t.ship.x+=t.dir[0]*t.vel*dt;t.ship.y+=t.dir[1]*t.vel*dt;view.centerOn(t.ship.x,t.ship.y);
   // ainda na água do mapa: a névoa da Jornada se abre em volta do navio e fecha atrás, lá fora
   if(village.jornada?.nevoa&&inside(Math.floor(t.ship.x),Math.floor(t.ship.y)))village.jornada.nevoa.revelar(t.ship.x,t.ship.y,6);
   if(!mapaForaDaTela()&&t.elapsed<20)return;
   try{if(!states.has(t.to))states.set(t.to,makeIsland());}catch(e){S.error="Não foi possível carregar a ilha: "+e.message;if(t.from.ship)t.from.ship.hidden=false;t.from.map.cameraLivre=false;S.transit=null;activate(t.from);showToast(S.error);return;}
   t.from.map.cameraLivre=false;t.from.map.centerOn(...t.from.port.land);   // o mapa de origem fica guardado, com a câmera no porto
   const target=states.get(t.to);activate(target);if(target.ship)target.ship.hidden=true;view.cameraLivre=true;
   const [wx,wy]=target.port.water,c=SIZE/2,d=Math.hypot(wx-c,wy-c)||1,dir=[(wx-c)/d,(wy-c)/d];
   // começa longe o bastante para a ilha estar fora da tela, dentro da névoa
   let k=6;t.ship.x=wx+dir[0]*k;t.ship.y=wy+dir[1]*k;view.centerOn(t.ship.x,t.ship.y);
   while(!mapaForaDaTela()&&k<200){k+=2;t.ship.x=wx+dir[0]*k;t.ship.y=wy+dir[1]*k;view.centerOn(t.ship.x,t.ship.y);}
   t.phase="chegada";t.vel=VMAX;t.dest=[wx,wy];t.loaded=true;return;
  }
  const [dx,dy]=[t.dest[0]-t.ship.x,t.dest[1]-t.ship.y],dist=Math.hypot(dx,dy);
  t.vel=Math.max(.8,Math.min(VMAX,dist*.9));
  if(dist<=t.vel*dt||dist<.3){
   const target=states.get(t.to);S.transit=null;if(target.ship)target.ship.hidden=false;view.cameraLivre=false;
   const n=unload();S.arrivals++;view.centerOn(...target.port.land);lastSim=village.time;lastFrame=performance.now();gameClock.reset(lastFrame);
   showToast(typeof n==="number"?"Chegamos à "+target.name+". "+n+" soldados desembarcaram.":n);return;
  }
  t.ship.x+=dx/dist*t.vel*dt;t.ship.y+=dy/dist*t.vel*dt;view.centerOn(t.ship.x,t.ship.y);
 }
 function frame(now){
  const t=S.transit;if(!t)return;if(!paused&&document.visibilityState!=="hidden")advance((now-t.last)/1000);t.last=now;
  view.draw({kind:"none"});
 }
 Ganchos.camada(Village.prototype,"update","travessia:suspensao",base=>function(dt){
  const root=this.world||this;if(root._travelState?.active===false||(S.transit&&root===S.transit.from.world))return;
  const out=base.call(this,dt);if(this===S.active?.world){boardArrivals();if(this.expeditionIsland)for(const n of this.neutralResidents){
   if(this.time>=n.nextWalk&&!n.rota.length){n.nextWalk=this.time+8;const dx=(Math.floor(this.time/8+n.fake.id)%3)-1,dy=(Math.floor(this.time/7+n.fake.id)%3)-1,tx=Math.floor(n.home[0]+dx*2),ty=Math.floor(n.home[1]+dy*2);if(!this.blocked(tx,ty)){const r=this.path(Math.floor(n.x),Math.floor(n.y),[[tx,ty]]);if(r)n.rota=r.slice(1);}}
   n.passo(dt,false);
  }}return out;
 });
 // V135: NÉVOA DA BORDA — quem não tem a névoa da Jornada (a ilha nova) fica cercado da mesma
 // bruma branca; ela começa um pouco antes da borda do mapa, então a moldura quadrada some e a
 // ilha fica "redondinha" no mar.
 const nevoas=new WeakMap();
 function nevoaBorda(w){
  let N=nevoas.get(w);if(N&&N.size===SIZE)return N;
  const margem=20,inicio=w.expeditionIsland?5:1.5,n=SIZE+margem*2,c=document.createElement("canvas");c.width=n;c.height=n;
  const g=c.getContext("2d"),img=g?.createImageData?.(n,n),d=img?.data;if(!d)return null;   /* sem canvas de verdade (testes): sem névoa */
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const wx=x+.5-margem,wy=y+.5-margem;
   const fora=Math.hypot(Math.max(0,-wx,wx-SIZE),Math.max(0,-wy,wy-SIZE)),dentro=Math.min(wx,wy,SIZE-wx,SIZE-wy);
   let dist=fora>0?fora:-dentro,largura=9+1.8*Math.sin(wx*.19+wy*.11)+1.2*Math.sin(wy*.31-wx*.13),ini=inicio;
   if(w.expeditionIsland){   // ilha redondinha: a névoa acompanha o contorno da ilha (um anel de mar e depois a bruma)
    const ex=(wx-32)/25,ey=(wy-32)/21;dist=(Math.hypot(ex,ey)-1)*23-3.5;ini=0;largura=7+1.4*Math.sin(wx*.23+wy*.17);
   }
   const t=Math.max(0,Math.min(1,(dist+ini)/largura)),k=(y*n+x)*4;
   d[k]=232;d[k+1]=236;d[k+2]=238;d[k+3]=Math.round(255*t*t*(3-2*t));
  }
  g.putImageData(img,0,0);N={size:SIZE,canvas:c,margem};nevoas.set(w,N);return N;
 }
 function desenharNevoa(ctx,w){
  const N=nevoaBorda(w);if(!N)return;const p=N.margem,n=N.canvas.width;
  ctx.save();ctx.imageSmoothingEnabled=true;ctx.transform(TILE_X,TILE_Y,-TILE_X,TILE_Y,0,0);
  const m=ctx.getTransform();ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle="rgb(232,236,238)";ctx.beginPath();ctx.rect(0,0,ctx.canvas.width,ctx.canvas.height);
  const ponto=(x,y,primeiro)=>{const px=m.a*x+m.c*y+m.e,py=m.b*x+m.d*y+m.f;if(primeiro)ctx.moveTo(px,py);else ctx.lineTo(px,py);};
  /* 1 pixel para dentro: sem emenda */ponto(1-p,1-p,true);ponto(n-p-1,1-p);ponto(n-p-1,n-p-1);ponto(1-p,n-p-1);ctx.closePath();ctx.fill("evenodd");ctx.restore();
  ctx.drawImage(N.canvas,-p,-p);ctx.restore();
 }
 Ganchos.camada(globalThis,"drawParticles","travessia:nevoa-e-navio",base=>function(ctx,v){
  base(ctx,v);
  const w=v?.village;if(!w||typeof document==="undefined")return;
  if(!w.jornada)try{desenharNevoa(ctx,w);}catch(e){/* camada visual: nunca interrompe o quadro */}
  const t=S.transit;if(!t)return;
  // o navio em viagem, por cima da névoa, com esteira e fiapos de bruma passando
  const [x,y]=project(t.ship.x,t.ship.y),time=performance.now()/1000;
  ctx.save();ctx.strokeStyle="#ffffffaa";ctx.lineWidth=2;
  const mv=t.phase==="chegada"?[t.dest[0]-t.ship.x,t.dest[1]-t.ship.y]:t.dir,ml=Math.hypot(...mv)||1,[ax,ay]=project(t.ship.x-mv[0]/ml,t.ship.y-mv[1]/ml),bx0=ax-x,by0=ay-y;
  for(let i=1;i<=4;i++){const bx=x+bx0*i*1.1,by=y+by0*i*1.1,px=-by0*.5*i,py=bx0*.5*i;   // "V" de espuma atrás do casco
   ctx.globalAlpha=.55/i;ctx.beginPath();ctx.moveTo(bx+px,by+py);ctx.lineTo(x+bx0*.6,y+by0*.6);ctx.lineTo(bx-px,by-py);ctx.stroke();}
  ctx.restore();
  ship(ctx,x,y,time,1.05);
  ctx.save();ctx.fillStyle="#eef1f2";
  for(let i=0;i<5;i++){const a=(time*.25+i*.37)%1,ox=Math.sin(i*2.1)*260+(a-.5)*-520*t.dir[0],oy=Math.cos(i*1.7)*120+(a-.5)*-260*t.dir[1];ctx.globalAlpha=.35*Math.sin(a*Math.PI);ctx.beginPath();ctx.ellipse(x+ox,y-120+oy,140,34,0,0,Math.PI*2);ctx.fill();}
  ctx.restore();
 });
 const panel=document.createElement("section");panel.id="navio-panel";panel.className="navio-panel";panel.hidden=true;
 panel.innerHTML='<button id="navio-close" type="button" aria-label="Fechar navio">×</button><h2>Navio de transporte</h2><p id="navio-place"></p><p id="navio-count"></p><button id="navio-board" type="button">Embarcar tropas</button><button id="navio-cancel" type="button">Cancelar embarque pendente</button><button id="navio-unload" type="button">Desembarcar</button><button id="navio-sail" type="button">Navegar</button><p id="navio-note"></p>';document.body.appendChild(panel);
 function refresh(){if(panel.hidden)return;const count=passengers.length;uiWrite(byId("navio-count"),"textContent",count+"/20 soldados a bordo"+(pending.size?" · "+pending.size+" chegando":""));uiWrite(byId("navio-place"),"textContent",S.active?.port.name||"Porto indisponível");uiWrite(byId("navio-note"),"textContent",S.error||"Leve os soldados até o porto. Uma rota: "+(S.active?.id==="origem"?"Ilha da Enseada":"Ilha original")+".");uiWrite(byId("navio-sail"),"disabled",!count||pending.size>0||paused||Boolean(S.transit));uiWrite(byId("navio-board"),"disabled",count+pending.size>=CAP);uiWrite(byId("navio-unload"),"disabled",!count);uiWrite(byId("navio-cancel"),"disabled",!pending.size);}
 function open(center=false){if(S.transit)return;abrirPainelUnico("navio");panel.hidden=false;if(center&&S.active){view.zoom(Math.min(1,Math.max(.12,(view.height-80)/(512*1.05))/view.scale));const [x,y]=S.active.port.water;view.centerOn(x-4,y-4);}refresh();}
 byId("navio-close").addEventListener("click",()=>{panel.hidden=true;});
 byId("navio-board").addEventListener("click",()=>{const list=selection.kind==="squad"?selection.squad.members:selection.kind==="unit"?[selection.unit]:village.units.filter(u=>u.team==="jogador"&&distanceSq(u.x,u.y,...S.active.port.land)<=8**2);const e=queueBoard(list);if(e)showToast(e);updateInterface();});
 byId("navio-cancel").addEventListener("click",()=>{for(const u of pending.keys()){village.cancelNavigation?.(u);u.route=[];u.goal=null;u.order=null;}pending.clear();refresh();});
 byId("navio-unload").addEventListener("click",()=>{const r=unload();if(typeof r==="string")showToast(r);updateInterface();});byId("navio-sail").addEventListener("click",()=>{const e=depart();if(e)showToast(e);});
 const shortcut=document.createElement("button");shortcut.id="navio-shortcut";shortcut.className="map-button";shortcut.setAttribute("aria-label","Ir ao navio de transporte");shortcut.title="Navio de transporte";shortcut.innerHTML=iconIn("boat");byId("troops-toggle").parentNode.appendChild(shortcut);shortcut.addEventListener("click",()=>open(true));
 Ganchos.camada(globalThis,"updateInterface","travessia:painel",base=>function(...args){const out=base(...args);refresh();return out;});
 Ganchos.camada(globalThis,"useMap","travessia:navio",base=>function(x,y,modifier,touch){
  if(S.transit)return;if(!placing&&!Pocoes.armed){const hit=view.selectAt(x,y,false,touch);if(hit.deco?.transportShip){const list=selection.kind==="squad"?selection.squad.members:selection.kind==="unit"?[selection.unit]:[];if(list.length){const e=queueBoard([...list]);if(e)showToast(e);}open();return;}if(hit.deco?.neutralResident||hit.deco?.neutralTownHouse){showToast("Moradores neutros da Ilha da Enseada.");return;}}
  if(!panel.hidden)panel.hidden=true;return base(x,y,modifier,touch);
 });
 const style=document.createElement("style");style.textContent=`.navio-panel{position:fixed;right:60px;top:65px;z-index:170;width:min(310px,calc(100vw - 120px));padding:12px;background:#25312ef5;border:1px solid #68765c;border-radius:7px;color:#e0e7d4;font:14px system-ui;max-height:calc(100dvh - 85px);overflow:auto}.navio-panel[hidden]{display:none}.navio-panel h2{font-size:19px;margin:4px 0 12px}.navio-panel p{font-size:12px}.navio-panel>button:not(#navio-close){display:block;width:100%;padding:10px;margin:6px 0;background:#3b4d3b;color:#e5eadb;border:1px solid #758267;border-radius:4px}.navio-panel button:disabled{opacity:.4}#navio-close{float:right;background:none;border:0;color:inherit;font-size:24px}#navio-shortcut [data-icon],#navio-shortcut .panel-png{width:34px;height:34px}`;(document.head||document.body).appendChild(style);
 createOrigin();
 return {get inTransit(){return Boolean(S.transit);},get active(){return S.active;},get cargo(){return passengers.map(p=>p.unit);},get waiting(){return pending.size;},get states(){return states;},get arrivals(){return S.arrivals;},queueBoard,unload,depart,advance,frame,open,refresh,makeIsland,findPort,capacity:CAP};
})();

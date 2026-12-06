"use strict";
// V133: uma rota de ida e volta; só o mapa ativo simula e desenha.
const NavegacaoV133=(()=>{
 const CAP=20,DURATION=5,states=new Map(),passengers=[],pending=new Map();
 const S={active:null,transit:null,error:null,arrivals:0};
 const shipImage=typeof Image==="function"?new Image():null;if(shipImage)shipImage.src="sprites/navio-v133/navio-animado.png";
 const dimensions=size=>{SIZE=size;OFF=(size-40)/2;MAP_WIDTH=size*TILE_X;MAP_HEIGHT=2*size*TILE_Y;};
 function inSize(size,fn){const old=SIZE;dimensions(size);try{return fn();}finally{dimensions(old);}}
 // V136: o casco é recortado na LINHA D'ÁGUA (a parte de baixo fica afundada, tingida de mar) e o
 // navio é desenhado espelhado, com a proa para a direita/baixo: é a direção em que ele navega,
 // então nunca mais anda "de ré". A linha d'água (por coluna do quadro) é o lugar das espumas.
 const NAVIO={frames:null,wl:null,a:0,b:0,falhou:false};
 const AX=256,AY=430,ESPELHO=true;
 function prepararNavio(){
  if(NAVIO.frames||NAVIO.falhou)return NAVIO.frames;
  if(typeof document==="undefined"||!shipImage?.complete||shipImage.naturalWidth!==1024)return null;
  try{
   const frames=[],wl=new Float32Array(512).fill(NaN);
   for(let f=0;f<4;f++){
    const c=document.createElement("canvas");c.width=512;c.height=512;const g=c.getContext("2d",{willReadFrequently:true});
    g.drawImage(shipImage,(f%2)*512,Math.floor(f/2)*512,512,512,0,0,512,512);
    const img=g.getImageData(0,0,512,512),d=img.data;
    if(f===0){
     // fundo do casco por coluna e uma curva suave (quadrática) ajustada a ele: a linha d'água fica 18 px acima
     const bot=new Int16Array(512).fill(-1);for(let x=0;x<512;x++)for(let y=511;y>=0;y--)if(d[(y*512+x)*4+3]>128){bot[x]=y;break;}
     let n=0,sx=0,sx2=0,sx3=0,sx4=0,sy=0,sxy=0,sx2y=0;
     for(let x=96;x<=432;x++)if(bot[x]>250){const u=(x-256)/256,v=bot[x];n++;sx+=u;sx2+=u*u;sx3+=u*u*u;sx4+=u*u*u*u;sy+=v;sxy+=u*v;sx2y+=u*u*v;}
     const det=(m)=>m[0]*(m[4]*m[8]-m[5]*m[7])-m[1]*(m[3]*m[8]-m[5]*m[6])+m[2]*(m[3]*m[7]-m[4]*m[6]);
     const M=[n,sx,sx2,sx,sx2,sx3,sx2,sx3,sx4],D=det(M),col=(i,b)=>{const m=M.slice();m[i]=b[0];m[i+3]=b[1];m[i+6]=b[2];return det(m)/D;};
     const B=[sy,sxy,sx2y],c0=col(0,B),c1=col(1,B),c2=col(2,B);
     let a=-1,b=-1;
     for(let x=0;x<512;x++){const u=(x-256)/256,w=c0+c1*u+c2*u*u-18;if(bot[x]>w+2){wl[x]=w;if(a<0)a=x;b=x;}}
     NAVIO.wl=wl;NAVIO.a=a;NAVIO.b=b;
    }
    for(let x=0;x<512;x++){const w=wl[x];if(!(w>=0))continue;
     for(let y=Math.max(0,Math.floor(w));y<512;y++){const k=(y*512+x)*4;if(!d[k+3])continue;
      const fundo=Math.max(0,y-w),tinta=Math.min(1,fundo/8)*.72,some=1-Math.min(1,fundo/26)*.92;
      d[k]=d[k]+(36-d[k])*tinta;d[k+1]=d[k+1]+(98-d[k+1])*tinta;d[k+2]=d[k+2]+(112-d[k+2])*tinta;d[k+3]=d[k+3]*some;}
    }
    g.putImageData(img,0,0);frames.push(c);
   }
   NAVIO.frames=frames;return frames;
  }catch(e){NAVIO.falhou=true;return null;}
 }
 // ponto do quadro (u,v) -> coordenadas do mundo desenhado (espelhado)
 const pontoNavio=(x,y,u,v,s)=>[x+(ESPELHO?-1:1)*(u-AX)*s,y+(v-AY)*s];
 const balanco=(time)=>Math.sin(time*1.7)*1.6;
 function ship(ctx,x,y,time,scale=1){
  y+=balanco(time)*scale;
  const frames=prepararNavio(),f=Math.floor(time*3)%4;
  if(frames||(shipImage?.complete&&shipImage.naturalWidth===1024)){
   ctx.save();ctx.imageSmoothingEnabled=false;ctx.translate(x,y);if(ESPELHO)ctx.scale(-1,1);
   if(frames)ctx.drawImage(frames[f],-AX*scale,-AY*scale,512*scale,512*scale);
   else ctx.drawImage(shipImage,(f%2)*512,Math.floor(f/2)*512,512,512,-AX*scale,-AY*scale,512*scale,512*scale);
   ctx.restore();
  }
  else {ctx.save();ctx.fillStyle="#654a32";ctx.fillRect(x-150*scale,y-60*scale,300*scale,70*scale);ctx.fillStyle="#d9d0af";for(let i=-1;i<=1;i++){ctx.fillRect(x+i*86*scale,y-230*scale,4*scale,190*scale);ctx.fillRect(x+i*86*scale-65*scale,y-205*scale,62*scale,105*scale);}ctx.restore();}
 }
 // V136: a borda de espuma colada no casco, exatamente na linha d'água (parado: marolinha batendo;
 // navegando: espuma batida, mais forte na proa). Sem estado: pisca por hash e relógio.
 function bordaEspuma(ctx,x,y,time,s,nivel=0){
  const wl=NAVIO.wl;if(!wl)return;y+=balanco(time)*s;const A=NAVIO.a,B=NAVIO.b,q=Math.max(2,Math.round(3*s)),tick=Math.floor(time*(6+8*nivel));
  ctx.save();
  for(let u=A;u<=B;u+=4){
   const proa=Math.max(0,1-(u-A)/((B-A)*.22)),h=hash(u,tick),h2=hash(u+91,tick);
   const forca=nivel?(.35+.65*nivel)*(.55+.45*h)+proa*nivel*.6:Math.max(0,Math.sin(time*1.6+hash(u,17)*6.3))*.8;
   if(forca<.12||h2<.18)continue;
   const [px,py]=pontoNavio(x,y,u,wl[u],s);
   ctx.globalAlpha=Math.min(1,forca);ctx.fillStyle=h<.5?"#ffffff":"#e2f4f6";
   ctx.fillRect(Math.round(px-q/2),Math.round(py-q*.3+h2*2*s),q,q);
   if(forca>.6&&h>.45){ctx.globalAlpha=forca*.55;ctx.fillRect(Math.round(px+(h-.5)*8*s),Math.round(py+(3+h2*5)*s),q,q);}
   if(proa>0&&nivel>.1){ctx.globalAlpha=Math.min(1,proa*nivel*1.2);ctx.fillRect(Math.round(px+(h2-.5)*6*s),Math.round(py-(2+h*5)*s),q+1,q);}
  }
  ctx.restore();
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
   const [x,y]=project(...p.water),time=w.time;ship(ctx,x,y,time,1.05);bordaEspuma(ctx,x,y,time,1.05,0);
   ctx.save();ctx.font="bold 12px system-ui";ctx.textAlign="center";ctx.fillStyle="#e6e6c7";ctx.fillText("NAVIO · "+passengers.length+"/20",x,y+28);ctx.restore();
   const k=ESPELHO?-1:1;return [[x-245*k,y-155],[x+225*k,y-235],[x+250*k,y-55],[x-185*k,y+45]];
  }};
  w.decos.push(d);state.ship=d;   // V136: sem a escadinha no cais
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
  // V136: a geração padrão (ilha quadrada de 64×64) já tinha criado a costa; sem apagar, os segmentos
  // antigos desenhavam uma praia em losango na borda do mapa, ao redor da ilha
  w.water.segments=[];w.water.shoreSectors=new Map();w.water.lakes=[];w.water.streams=[];
  w.water.syncWet();w.water.lakeMask.fill(0);
  for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++)if(w.water.wet[indexOfTile(x,y)]&&ILHA_LAGOS.some(([lx,ly,lr])=>Math.hypot(x+.5-lx,y+.5-ly)<lr*1.7))w.water.lakeMask[indexOfTile(x,y)]=1;
  w.water.computeDistances();w.water.buildShore();w.setupFishing();w.time=home.time;w.nextUnitId=home.nextUnitId;w.decos=[];w.neutralResidents=[];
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
 // V136: RUMO ÚNICO. O navio navega sempre de proa (para a direita/baixo da tela, ao longo da
 // costa, afastando-se um pouco da terra) e a outra ilha está À FRENTE, no mesmo rumo: ele não
 // "entra na névoa e dá ré". Na chegada ele vem de trás, no mesmo sentido, até o porto.
 function rumo(port,sinal){const ox=port.water[0]-port.land[0],oy=port.water[1]-port.land[1],ol=Math.hypot(ox,oy)||1,x=1+sinal*.12*ox/ol,y=sinal*.12*oy/ol,l=Math.hypot(x,y);return [x/l,y/l];}
 const RASTRO=5;   // segundos que a névoa leva para fechar de novo atrás do navio
 function novoEfeito(){return {nivel:0,parts:[],prev:null,last:0,rastro:[],rastroEm:-1};}
 function depart(){
  if(S.transit)return "O navio já está navegando.";if(!S.active)return S.error||"Porto indisponível.";
  if(!passengers.length)return "Embarque ao menos um soldado antes de navegar.";if(pending.size)return "Aguarde os soldados chegarem ou cancele o embarque pendente.";
  if(paused||village.jornada?.dialogo)return "Conclua o diálogo e retome o jogo antes de navegar.";
  if(village.result)return "A partida foi encerrada.";
   abrirPainelUnico("viagem");setSelection({kind:"none"},false);ResourceWarmup.cancel();CoastParallel.stop();JornadaVoice.stop();KingsVoice.stop?.();
  const from=S.active,to=from.id==="origem"?"enseada":"origem";
  const [wx,wy]=from.port.water;
  S.transit={from,to,phase:"saida",elapsed:0,last:performance.now(),loaded:false,ship:{x:wx,y:wy},vel:0,dir:rumo(from.port,1),fx:novoEfeito()};
  if(from.ship)from.ship.hidden=true;view.cameraLivre=true;
  if(village.jornada?.nevoa)village.jornada.nevoa.revelar(wx,wy,9);   // a água em volta do porto aparece
  for(const id of ["jornada-objetivo","gnome-market","navio-panel"]){const e=byId(id);if(e)e.hidden=true;}
  uiWrite(panel,"hidden",true);return null;
 }
 // A travessia acontece no próprio mar. SAÍDA: o navio acelera no seu rumo e a câmera vai junto;
 // quando o mapa inteiro sai da tela, ele fica guardado como está (suspenso, nada se perde) e a
 // outra ilha é carregada À FRENTE. CHEGADA: o navio continua no mesmo rumo até o porto.
 const VMAX=9,ACC=4.5;
 function mapaForaDaTela(){
  const v=view,s=v.scale,W=v.width,H=v.height;if(!(W>0))return true;
  const pts=[[0,0],[SIZE,0],[SIZE,SIZE],[0,SIZE]].map(([x,y])=>{const [px,py]=project(x,y);return [v.rect.x+(px-v.camera.x)*s,v.rect.y+(py-v.camera.y)*s];});
  return pts.every(p=>p[0]<-40)||pts.every(p=>p[0]>W+40)||pts.every(p=>p[1]<-40)||pts.every(p=>p[1]>H+40);
 }
 function abrirNevoa(t){
  if(village.jornada?.nevoa&&inside(Math.floor(t.ship.x),Math.floor(t.ship.y)))village.jornada.nevoa.revelar(t.ship.x,t.ship.y,6);
  const fx=t.fx;if(fx&&t.elapsed-fx.rastroEm>=.2){fx.rastroEm=t.elapsed;fx.rastro.push({x:t.ship.x,y:t.ship.y,t:t.elapsed});while(fx.rastro.length&&t.elapsed-fx.rastro[0].t>RASTRO)fx.rastro.shift();}
 }
 function advance(dt){
  const t=S.transit;if(!t)return;dt=Math.max(0,Math.min(.1,dt));t.elapsed+=dt;t.fx||=novoEfeito();
  if(t.phase==="saida"){
   t.vel=Math.min(VMAX,t.vel+ACC*dt);t.ship.x+=t.dir[0]*t.vel*dt;t.ship.y+=t.dir[1]*t.vel*dt;view.centerOn(t.ship.x,t.ship.y);
   abrirNevoa(t);
   if(!mapaForaDaTela()&&t.elapsed<20)return;
   try{if(!states.has(t.to))states.set(t.to,makeIsland());}catch(e){S.error="Não foi possível carregar a ilha: "+e.message;if(t.from.ship)t.from.ship.hidden=false;t.from.map.cameraLivre=false;S.transit=null;activate(t.from);showToast(S.error);return;}
   t.from.map.cameraLivre=false;t.from.map.centerOn(...t.from.port.land);   // o mapa de origem fica guardado, com a câmera no porto
   const target=states.get(t.to);activate(target);if(target.ship)target.ship.hidden=true;view.cameraLivre=true;{const ob=byId("jornada-objetivo");if(ob)ob.hidden=true;}
   const [wx,wy]=target.port.water,dir=rumo(target.port,-1);
   // começa ATRÁS, no mesmo rumo, longe o bastante para a ilha estar fora da tela
   let k=6;t.ship.x=wx-dir[0]*k;t.ship.y=wy-dir[1]*k;view.centerOn(t.ship.x,t.ship.y);
   while(!mapaForaDaTela()&&k<200){k+=2;t.ship.x=wx-dir[0]*k;t.ship.y=wy-dir[1]*k;view.centerOn(t.ship.x,t.ship.y);}
   t.phase="chegada";t.vel=VMAX;t.dest=[wx,wy];t.dir=dir;t.loaded=true;t.fx=novoEfeito();t.fx.rastroEm=t.elapsed-1;return;
  }
  const [dx,dy]=[t.dest[0]-t.ship.x,t.dest[1]-t.ship.y],dist=Math.hypot(dx,dy);
  t.vel=Math.max(.8,Math.min(VMAX,dist*.9));
  const target=states.get(t.to),mid=[(target.port.water[0]+target.port.land[0])/2,(target.port.water[1]+target.port.land[1])/2];
  const foco=(sx,sy)=>{const k=Math.max(0,Math.min(1,1-dist/10));view.centerOn(sx+(mid[0]-sx)*k,sy+(mid[1]-sy)*k);};
  if(dist<=t.vel*dt||dist<.3){
   S.transit=null;if(target.ship)target.ship.hidden=false;view.cameraLivre=false;
   const n=unload();S.arrivals++;view.centerOn(...mid);{const ob=byId("jornada-objetivo");if(ob)ob.hidden=!village.jornada?.objetivo;}lastSim=village.time;lastFrame=performance.now();gameClock.reset(lastFrame);
   showToast(typeof n==="number"?"Chegamos à "+target.name+". "+n+" soldados desembarcaram.":n);return;
  }
  t.ship.x+=dx/dist*t.vel*dt;t.ship.y+=dy/dist*t.vel*dt;foco(t.ship.x,t.ship.y);abrirNevoa(t);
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
    const ex=(wx-32)/25,ey=(wy-32)/21;dist=(Math.hypot(ex,ey)-1)*23-10;ini=0;largura=7+1.4*Math.sin(wx*.23+wy*.17);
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
 // ---------- V136: espuma de verdade, em partículas, nascendo na linha d'água do casco ----------
 function atualizarEspuma(fx,x,y,time,s){
  const dt=fx.last?Math.min(.1,Math.max(0,time-fx.last)):0;fx.last=time;if(paused||!dt)return;
  const ps=fx.parts,wl=NAVIO.wl,rnd=Math.random;
  let vx=0,vy=0;if(fx.prev){vx=(x-fx.prev[0])/dt;vy=(y-fx.prev[1])/dt;}fx.prev=[x,y];
  if(Math.hypot(vx,vy)>3000){vx=0;vy=0;}   // troca de mapa: a posição salta
  for(let i=ps.length-1;i>=0;i--){const p=ps[i];p.t+=dt;if(p.t>=p.vida){ps[i]=ps[ps.length-1];ps.pop();continue;}p.x+=p.vx*dt;p.y+=p.vy*dt;const atrito=1-Math.min(.9,1.4*dt);p.vx*=atrito;p.vy*=atrito;}
  if(!wl)return;
  const yb=y+balanco(time)*s,sp=Math.hypot(vx,vy),nivel=Math.min(1,sp/200);fx.nivel+=(nivel-(fx.nivel||0))*Math.min(1,dt*3);
  const proa=pontoNavio(x,yb,NAVIO.a+4,wl[NAVIO.a+4],s),popa=pontoNavio(x,yb,NAVIO.b-2,wl[NAVIO.b-2],s);
  let fxv=proa[0]-popa[0],fyv=proa[1]-popa[1];const fl=Math.hypot(fxv,fyv)||1;fxv/=fl;fyv/=fl;   // para onde a proa aponta
  let nx=-fyv,ny=fxv;if(ny<0){nx=-nx;ny=-ny;}                                                    // lado de cá (para a câmera)
  const soltar=(taxa,fazer)=>{let n=taxa*dt;while(n>0&&ps.length<1400){if(n<1&&rnd()>n)break;n--;fazer();}};
  // 1) borbulhas ao longo da linha d'água (do lado de cá do casco); ficam para trás com o movimento
  soltar(30+120*nivel,()=>{const u=NAVIO.a+rnd()*(NAVIO.b-NAVIO.a),[px,py]=pontoNavio(x,yb,u,wl[Math.floor(u)],s);
   ps.push({x:px+(rnd()-.5)*3,y:py+rnd()*2.5*s,vx:nx*(4+rnd()*10)*(.5+nivel),vy:ny*(4+rnd()*10)*(.5+nivel),t:0,vida:.5+rnd()*.9,tam:3+(rnd()<.35?1:0),frente:true,cor:0});});
  if(nivel<.05)return;
  // 2) onda da proa: abre para os dois lados e desenha o "V" atrás do navio
  soltar(130*nivel,()=>{const lado=rnd()<.62?1:-1,f=10+rnd()*20,l=(22+rnd()*38)*nivel;
   ps.push({x:proa[0]+(rnd()-.5)*6*s,y:proa[1]+(rnd()-.2)*4*s,vx:fxv*f+nx*l*lado,vy:fyv*f+ny*l*lado,t:0,vida:1.2+rnd()*1.8,tam:3+Math.floor(rnd()*2.4),frente:lado>0,cor:rnd()<.5?0:1});});
  // 3) esteira: espuma batida atrás da popa, que se espalha e demora a sumir
  soltar(110*nivel,()=>{const a=(rnd()-.5)*2;
   ps.push({x:popa[0]+(rnd()-.5)*10*s,y:popa[1]+(rnd()-.5)*6*s,vx:-fxv*(6+rnd()*16)+nx*a*14,vy:-fyv*(6+rnd()*16)+ny*a*14,t:0,vida:2+rnd()*2.4,tam:3+Math.floor(rnd()*3),frente:false,cor:rnd()<.4?0:1,cresce:.8});});
 }
 const CORES_ESPUMA=["#ffffff","#d6f0f2"];
 function desenharEspuma(ctx,fx,frente){
  ctx.save();
  for(const p of fx.parts){if(p.frente!==frente)continue;
   const k=1-p.t/p.vida,a=Math.min(1,k*1.6)*k*.9;if(a<.03)continue;
   const q=Math.max(1,Math.round(p.tam*(1+(p.cresce||0)*(1-k))));ctx.globalAlpha=a;ctx.fillStyle=CORES_ESPUMA[p.t<.2?0:p.cor];
   ctx.fillRect(Math.round(p.x-q/2),Math.round(p.y-q/2),q,q);}
  ctx.restore();
 }
 // ---------- V136: MAR ABERTO. Por onde o navio passa a névoa se desfaz (e fecha devagar atrás) ----------
 // Aproveita o processamento livre da travessia (o mapa não simula): o mar ganha brilhos e cristas
 // de onda em pixel. A terra perto do navio nunca é coberta: o mar aberto só aparece longe da costa.
 const terras=new WeakMap();
 function mascaraTerra(w){
  if(!w?.water)return null;let T=terras.get(w);if(T&&T.size===SIZE)return T;
  const M=8,n=SIZE+M*2,d=new Float32Array(n*n);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const wx=x-M,wy=y-M;d[y*n+x]=inside(wx,wy)&&!w.water.waterAt(wx,wy)?0:1e6;}
  const D=1.4142;   // distância (chanfro) até a terra, em tiles
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x;let v=d[i];if(x>0)v=Math.min(v,d[i-1]+1);if(y>0){v=Math.min(v,d[i-n]+1);if(x>0)v=Math.min(v,d[i-n-1]+D);if(x<n-1)v=Math.min(v,d[i-n+1]+D);}d[i]=v;}
  for(let y=n-1;y>=0;y--)for(let x=n-1;x>=0;x--){const i=y*n+x;let v=d[i];if(x<n-1)v=Math.min(v,d[i+1]+1);if(y<n-1){v=Math.min(v,d[i+n]+1);if(x<n-1)v=Math.min(v,d[i+n+1]+D);if(x>0)v=Math.min(v,d[i+n-1]+D);}d[i]=v;}
  const c=document.createElement("canvas");c.width=n;c.height=n;const g=c.getContext("2d"),img=g?.createImageData?.(n,n);if(!img)return null;
  for(let i=0;i<n*n;i++){const t=Math.max(0,Math.min(1,(d[i]-1.5)/3.5)),k=i*4;img.data[k]=img.data[k+1]=img.data[k+2]=255;img.data[k+3]=Math.round(255*(1-t*t*(3-2*t)));}
  g.putImageData(img,0,0);T={size:SIZE,canvas:c,M};terras.set(w,T);return T;
 }
 const MAR={c:null,m:null,pat:null,img:null};
 function marAberto(ctx,v,t,time,sx,sy){
  const cw=ctx.canvas.width,ch=ctx.canvas.height,W=Math.max(1,Math.ceil(cw/2)),H=Math.max(1,Math.ceil(ch/2));
  if(!MAR.c){MAR.c=document.createElement("canvas");MAR.m=document.createElement("canvas");}
  for(const c of [MAR.c,MAR.m])if(c.width!==W||c.height!==H){c.width=W;c.height=H;}
  const m=ctx.getTransform(),T=[m.a/2,m.b/2,m.c/2,m.d/2,m.e/2,m.f/2];
  // 1) máscara: clareiras por onde o navio passou (somadas), menos a terra e a beira da costa
  const g=MAR.m.getContext("2d");g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation="source-over";g.clearRect(0,0,W,H);g.setTransform(...T);g.globalCompositeOperation="lighter";
  const clareira=(px,py,a)=>{g.save();g.translate(px,py-30);g.scale(1,.6);const R=640,gr=g.createRadialGradient(0,0,R*.3,0,0,R);gr.addColorStop(0,"rgba(255,255,255,"+a+")");gr.addColorStop(1,"rgba(255,255,255,0)");g.fillStyle=gr;g.beginPath();g.arc(0,0,R,0,Math.PI*2);g.fill();g.restore();};
  for(const r of t.fx.rastro){const a=1-(t.elapsed-r.t)/RASTRO;if(a>0){const [px,py]=project(r.x,r.y);clareira(px,py,(a*a*.8).toFixed(3));}}
  clareira(sx,sy,1);
  const L=mascaraTerra(v.village);
  if(L){g.globalCompositeOperation="destination-out";g.save();g.imageSmoothingEnabled=true;g.transform(TILE_X,TILE_Y,-TILE_X,TILE_Y,0,0);g.drawImage(L.canvas,-L.M,-L.M);g.restore();}
  // 2) o mar: a mesma água funda do fundo do mapa, com brilhos e cristas de onda em pixel
  const o=MAR.c.getContext("2d");o.setTransform(1,0,0,1,0,0);o.globalCompositeOperation="source-over";o.clearRect(0,0,W,H);o.setTransform(...T);
  const inv=new DOMMatrix(T).inverse(),cs=[[0,0],[W,0],[0,H],[W,H]].map(([a,b])=>[inv.a*a+inv.c*b+inv.e,inv.b*a+inv.d*b+inv.f]);
  const l=Math.min(...cs.map(p=>p[0])),tp=Math.min(...cs.map(p=>p[1])),r=Math.max(...cs.map(p=>p[0])),b=Math.max(...cs.map(p=>p[1]));
  o.fillStyle="#245b6a";o.fillRect(l,tp,r-l,b-tp);
  const img=v.waterRenderer?.atlas?.layers?.get("surface");
  if(img){if(MAR.img!==img){MAR.pat=o.createPattern(img,"repeat");MAR.img=img;}const off=time*12;o.save();o.translate(off,off*.25);o.globalAlpha=.6;o.fillStyle=MAR.pat;o.fillRect(l-off,tp-off*.25,r-l,b-tp);o.restore();}
  const C=36,CH=18,x0=Math.floor(Math.max(l,sx-900)/C),x1=Math.ceil(Math.min(r,sx+900)/C),y0=Math.floor(Math.max(tp,sy-640)/CH),y1=Math.ceil(Math.min(b,sy+520)/CH);
  for(let gy=y0;gy<=y1;gy++)for(let gx=x0;gx<=x1;gx++){
   const h=hash(gx*3+7,gy*5+11);if(h>.24)continue;
   const cx=gx*C+hash(gx+1,gy)*C,cy=gy*CH+hash(gx,gy+3)*CH;
   if(h<.1){   // crista de onda: um traço claro que nasce, corre um pouco e some
    const f=(time*.35+h*9)%1,a=Math.sin(f*Math.PI);o.globalAlpha=.42*a;o.fillStyle="#bfe6ea";const dx=f*10;
    o.fillRect(Math.round(cx+dx-7),Math.round(cy),12,2);o.fillRect(Math.round(cx+dx-3),Math.round(cy-2),6,2);
   }else{      // brilho do sol na água: pisca em cruz de pixels
    const a=Math.sin(time*(1.1+h*3)+h*50);if(a<.72)continue;const k=(a-.72)/.28;o.globalAlpha=k;o.fillStyle="#f4ffff";
    o.fillRect(Math.round(cx-1),Math.round(cy-1),3,3);if(k>.5){o.globalAlpha=k*.6;o.fillRect(Math.round(cx-4),Math.round(cy),9,1);o.fillRect(Math.round(cx),Math.round(cy-3),1,7);}
   }
  }
  o.globalAlpha=1;o.setTransform(1,0,0,1,0,0);o.globalCompositeOperation="destination-in";o.drawImage(MAR.m,0,0);
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.imageSmoothingEnabled=true;ctx.drawImage(MAR.c,0,0,cw,ch);ctx.restore();
 }
 Ganchos.camada(globalThis,"drawParticles","travessia:nevoa-e-navio",base=>function(ctx,v){
  base(ctx,v);
  const w=v?.village;if(!w||typeof document==="undefined")return;
  if(!w.jornada)try{desenharNevoa(ctx,w);}catch(e){/* camada visual: nunca interrompe o quadro */}
  const t=S.transit;if(!t)return;
  const time=performance.now()/1000,s=1.05,[x,y]=project(t.ship.x,t.ship.y);t.fx||=novoEfeito();
  try{marAberto(ctx,v,t,time,x,y);}catch(e){/* sem canvas de verdade (testes) */}
  // o navio em viagem, de proa, com a espuma nascendo no casco: a de trás antes, a de cá depois
  atualizarEspuma(t.fx,x,y,time,s);desenharEspuma(ctx,t.fx,false);ship(ctx,x,y,time,s);bordaEspuma(ctx,x,y,time,s,t.fx.nivel||0);desenharEspuma(ctx,t.fx,true);
 });
 const panel=document.createElement("section");panel.id="navio-panel";panel.className="navio-panel";panel.hidden=true;
 panel.innerHTML='<button id="navio-close" type="button" aria-label="Fechar navio">×</button><h2>Navio de transporte</h2><p id="navio-place"></p><p id="navio-count"></p><button id="navio-board" type="button">Embarcar tropas</button><button id="navio-cancel" type="button">Cancelar embarque pendente</button><button id="navio-unload" type="button">Desembarcar</button><button id="navio-sail" type="button">Navegar</button><p id="navio-note"></p>';document.body.appendChild(panel);
 function refresh(){if(panel.hidden)return;const count=passengers.length;uiWrite(byId("navio-count"),"textContent",count+"/20 soldados a bordo"+(pending.size?" · "+pending.size+" chegando":""));uiWrite(byId("navio-place"),"textContent",S.active?.port.name||"Porto indisponível");uiWrite(byId("navio-note"),"textContent",S.error||"Leve os soldados até o porto. Uma rota: "+(S.active?.id==="origem"?"Ilha da Enseada":"Ilha original")+".");uiWrite(byId("navio-sail"),"disabled",!count||pending.size>0||paused||Boolean(S.transit));uiWrite(byId("navio-board"),"disabled",count+pending.size>=CAP);uiWrite(byId("navio-unload"),"disabled",!count);uiWrite(byId("navio-cancel"),"disabled",!pending.size);}
 function open(center=false){if(S.transit)return;abrirPainelUnico("navio");panel.hidden=false;if(S.active&&village.jornada?.nevoa)village.jornada.nevoa.revelar(...S.active.port.water,11);   /* V136: o navio no cais não fica escondido na névoa */if(center&&S.active){view.zoom(Math.min(1,Math.max(.12,(view.height-80)/(512*1.05))/view.scale));const [x,y]=S.active.port.water;view.centerOn(x-4,y-4);}refresh();}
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

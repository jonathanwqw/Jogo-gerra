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
 // V140: o navio do Voss é o mesmo casco com as flâmulas azuis tingidas de vermelho; "arriado" = sem cor
 const VARIANTES={};
 function framesVariante(nome){
  if(VARIANTES[nome])return VARIANTES[nome];const base=prepararNavio();if(!base)return null;
  VARIANTES[nome]=base.map(src=>{const c=document.createElement("canvas");c.width=512;c.height=512;const g=c.getContext("2d",{willReadFrequently:true});g.drawImage(src,0,0);
   const img=g.getImageData(0,0,512,512),d=img.data;
   for(let k=0;k<d.length;k+=4){const r=d[k],gg=d[k+1],b=d[k+2];if(!d[k+3]||b<r+22||b<gg+8)continue;   // azul das bandeiras
    const l=(r+gg+b)/3;if(nome==="voss"){d[k]=Math.min(255,b*1.12+18);d[k+1]=Math.round(gg*.35);d[k+2]=Math.round(r*.45);}else{d[k]=d[k+1]=d[k+2]=Math.round(l*.55+18);d[k+3]=Math.round(d[k+3]*.35);}}
   g.putImageData(img,0,0);return c;});
  return VARIANTES[nome];
 }
 function ship(ctx,x,y,time,scale=1,variante=null){
  y+=balanco(time)*scale;
  const frames=variante?framesVariante(variante):prepararNavio(),f=Math.floor(time*3)%4;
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
  ctx.save();const ga=ctx.globalAlpha;
  for(let u=A;u<=B;u+=4){
   const proa=Math.max(0,1-(u-A)/((B-A)*.22)),h=hash(u,tick),h2=hash(u+91,tick);
   const forca=nivel?(.35+.65*nivel)*(.55+.45*h)+proa*nivel*.6:Math.max(0,Math.sin(time*1.6+hash(u,17)*6.3))*.8;
   if(forca<.12||h2<.18)continue;
   const [px,py]=pontoNavio(x,y,u,wl[u],s);
   ctx.globalAlpha=ga*Math.min(1,forca);ctx.fillStyle=h<.5?"#ffffff":"#e2f4f6";
   ctx.fillRect(Math.round(px-q/2),Math.round(py-q*.3+h2*2*s),q,q);
   if(forca>.6&&h>.45){ctx.globalAlpha=ga*forca*.55;ctx.fillRect(Math.round(px+(h-.5)*8*s),Math.round(py+(3+h2*5)*s),q,q);}
   if(proa>0&&nivel>.1){ctx.globalAlpha=ga*Math.min(1,proa*nivel*1.2);ctx.fillRect(Math.round(px+(h2-.5)*6*s),Math.round(py-(2+h*5)*s),q+1,q);}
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
   w.decos.push({x:x+1,y:y+1,depth:buildingDepth(b),hit:true,cover:true,area:[x,y,x+2,y+2],neutralTownHouse:true,draw:ctx=>drawStructure(ctx,b)});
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
  if(S.transit)return "A travessia já começou.";if(!S.active)return S.error||"Porto indisponível.";{const tr=S.trava?.("embarcar");if(tr)return tr;}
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
 function depart(forcar=false){
  if(S.transit)return "O navio já está navegando.";if(!S.active)return S.error||"Porto indisponível.";
  if(!forcar){if(!passengers.length)return "Embarque ao menos um soldado antes de navegar.";const tr=S.trava?.("navegar",{a_bordo:passengers.length,de:S.active.id});if(tr)return tr;}if(pending.size)return "Aguarde os soldados chegarem ou cancele o embarque pendente.";
  if(paused||village.jornada?.dialogo)return "Conclua o diálogo e retome o jogo antes de navegar.";
  if(village.result)return "A partida foi encerrada.";
   abrirPainelUnico("viagem");setSelection({kind:"none"},false);ResourceWarmup.cancel();CoastParallel.stop();JornadaVoice.stop();KingsVoice.stop?.();
  const from=S.active,to=from.id==="origem"?"enseada":"origem";
  const [wx,wy]=from.port.water;
  S.transit={from,to,phase:"saida",elapsed:0,last:performance.now(),loaded:false,ship:{x:wx,y:wy},vel:0,dir:rumo(from.port,1),fx:novoEfeito()};
  if(from.ship)from.ship.hidden=true;view.cameraLivre=true;
  for(const id of ["jornada-objetivo","gnome-market","navio-panel"]){const e=byId(id);if(e)e.hidden=true;}
  uiWrite(panel,"hidden",true);return null;
 }
 // V140: a travessia é contada pela NÉVOA. SAÍDA: o navio deixa a praia, acelera no seu rumo e entra
 // na névoa, que se fecha atrás dele (o casco vai ficando transparente até sumir). VÉU: a câmera também
 // entra na névoa — a tela inteira se cobre de camadas — e, por trás dela, troca de mapa. SURGIR: o véu
 // se abre já no outro mar; o navio ressurge da névoa, primeiro transparente, e segue de proa até o
 // porto. Nunca se vê o navio "virar" ou dar ré: o rumo pode mudar escondido no véu.
 const VMAX=9,ACC=4.5,T_SAIDA=2.6,T_SUMIR=1.7,T_VEU=1.25,T_ABRIR=1.4,T_SURGIR=1.9,VCHEGADA=4.2;
 // V137: a névoa NÃO é revelada pelo caminho (nada de árvore ou floresta aparecendo solta): o navio
 // só abre uma clareira visual (NevoaCamadas), que se reconstitui devagar atrás dele.
 function abrirNevoa(t){
  const fx=t.fx,agora=performance.now()/1000;if(fx&&agora-fx.rastroEm>=.3){fx.rastroEm=agora;fx.rastro.push({x:t.ship.x,y:t.ship.y,t:agora,a:t.alpha??1});while(fx.rastro.length&&agora-fx.rastro[0].t>RASTRO)fx.rastro.shift();}
 }
 // o ponto de partida da chegada: atrás do porto, no mesmo rumo, com mar livre até o cais
 function inicioChegada(target,dir){
  const [wx,wy]=target.port.water,w=target.world,livre=(x,y)=>{const ix=Math.floor(x),iy=Math.floor(y);return !(ix>=0&&iy>=0&&ix<target.size&&iy<target.size)||w.water?.waterAt(ix,iy);};
  for(const k of [15,13,11,17,9,7]){let ok=true;for(let d=0;d<=k&&ok;d+=.5)ok=livre(wx-dir[0]*d,wy-dir[1]*d);if(ok)return [wx-dir[0]*k,wy-dir[1]*k];}
  return [wx-dir[0]*6,wy-dir[1]*6];
 }
 function trocarMapa(t){
  try{if(!states.has(t.to))states.set(t.to,makeIsland());}catch(e){S.error="Não foi possível carregar a ilha: "+e.message;if(t.from.ship)t.from.ship.hidden=false;t.from.map.cameraLivre=false;S.transit=null;activate(t.from);showToast(S.error);return false;}
  t.from.map.cameraLivre=false;t.from.map.centerOn(...t.from.port.land);   // o mapa de origem fica guardado, com a câmera no porto
  const target=states.get(t.to);activate(target);if(target.ship)target.ship.hidden=true;view.cameraLivre=true;{const ob=byId("jornada-objetivo");if(ob)ob.hidden=true;}
  const dir=rumo(target.port,-1),[sx,sy]=inicioChegada(target,dir);
  t.ship.x=sx;t.ship.y=sy;t.dest=[...target.port.water];t.dir=dir;t.loaded=true;t.fx=novoEfeito();t.alpha=0;t.vel=VCHEGADA;
  view.centerOn(sx,sy);avisar("troca",{para:t.to});return true;
 }
 function advance(dt){
  const t=S.transit;if(!t)return;dt=Math.max(0,Math.min(.1,dt));t.elapsed+=dt;t.fase=(t.fase||0)+dt;t.fx||=novoEfeito();
  const andar=()=>{t.ship.x+=t.dir[0]*t.vel*dt;t.ship.y+=t.dir[1]*t.vel*dt;view.centerOn(t.ship.x,t.ship.y);};
  if(t.phase==="saida"){
   t.vel=Math.min(VMAX,t.vel+ACC*dt);t.alpha=1;andar();abrirNevoa(t);
   if(t.fase>=T_SAIDA){t.phase="sumindo";t.fase=0;}return;
  }
  if(t.phase==="sumindo"){   // entra na névoa: ela fecha atrás e por cima; o casco desvanece
   t.vel=Math.min(VMAX,t.vel+ACC*dt);t.alpha=Math.max(0,1-t.fase/T_SUMIR);andar();
   if(t.fase>=T_SUMIR){t.phase="veu";t.fase=0;t.alpha=0;}return;
  }
  if(t.phase==="veu"){       // a câmera entra na névoa
   andar();t.veu=Math.min(1,t.fase/T_VEU);
   if(t.fase>=T_VEU+.25){t.veu=1;if(!trocarMapa(t))return;t.phase="surgir";t.fase=0;}return;
  }
  const target=states.get(t.to),[dx,dy]=[t.dest[0]-t.ship.x,t.dest[1]-t.ship.y],dist=Math.hypot(dx,dy);
  if(t.phase==="surgir"){    // o véu se abre no outro mar; depois o navio ressurge da névoa
   t.veu=Math.max(0,1-t.fase/T_ABRIR);const k=Math.max(0,(t.fase-T_ABRIR*.6)/T_SURGIR);t.alpha=Math.min(1,k*k*(3-2*k));
   if(t.fase>=T_ABRIR*.6+T_SURGIR){t.phase="chegada";t.veu=0;t.alpha=1;}
  }
  t.vel=Math.max(.8,Math.min(VCHEGADA,dist*.55));
  const mid=[(target.port.water[0]+target.port.land[0])/2,(target.port.water[1]+target.port.land[1])/2];
  const foco=(sx,sy)=>{const k=Math.max(0,Math.min(1,1-dist/10));view.centerOn(sx+(mid[0]-sx)*k,sy+(mid[1]-sy)*k);};
  avisar("aproximando",{para:t.to,dist,fase:t.phase});if(S.transit!==t)return;
  if(t.phase==="chegada"&&(dist<=t.vel*dt||dist<.3)){
   S.transit=null;if(target.ship)target.ship.hidden=false;view.cameraLivre=false;
   S.fechando={mundo:village,rastro:[...t.fx.rastro,{x:t.ship.x,y:t.ship.y,t:performance.now()/1000}]};const n=unload();S.arrivals++;view.centerOn(...mid);{const ob=byId("jornada-objetivo");if(ob)ob.hidden=!village.jornada?.objetivo;}lastSim=village.time;lastFrame=performance.now();gameClock.reset(lastFrame);
   showToast(typeof n==="number"?"Chegamos à "+target.name+". "+n+" soldados desembarcaram.":n);avisar("chegada",{em:t.to,desembarcados:n});return;
  }
  if(dist>.3){t.ship.x+=dx/dist*Math.min(dist,t.vel*dt);t.ship.y+=dy/dist*Math.min(dist,t.vel*dt);}foco(t.ship.x,t.ship.y);abrirNevoa(t);
 }
 // ---------- o véu: a câmera dentro da névoa (tela toda, em camadas de baixa resolução) ----------
 const VEU={c:null,tex:null};
 function texturaVeu(){
  if(VEU.tex||typeof document==="undefined")return VEU.tex;
  const N=48,camadas=[[232,236,238,.92,1],[104,118,142,.55,2],[58,50,92,.42,3]];
  VEU.tex=camadas.map(([r,g,b,al,seed])=>{const c=document.createElement("canvas");c.width=N;c.height=N;const x=c.getContext("2d");const img=x?.createImageData?.(N,N);if(!img)return null;
   const P=6,grade=[];for(let i=0;i<P*P;i++)grade.push(hash(i*13+seed*71,seed*5+3));
   for(let y=0;y<N;y++)for(let xx=0;xx<N;xx++){const fx=xx/N*P,fy=y/N*P,ix=Math.floor(fx),iy=Math.floor(fy),tx=fx-ix,ty=fy-iy,sx=tx*tx*(3-2*tx),sy=ty*ty*(3-2*ty);
    const v=(q,w)=>grade[(w%P)*P+(q%P)],n=(v(ix,iy)*(1-sx)+v(ix+1,iy)*sx)*(1-sy)+(v(ix,iy+1)*(1-sx)+v(ix+1,iy+1)*sx)*sy,k=(y*N+xx)*4;
    img.data[k]=r;img.data[k+1]=g;img.data[k+2]=b;img.data[k+3]=Math.round(255*al*Math.max(0,Math.min(1,(n-.25)/.5)));}
   x.putImageData(img,0,0);return c;});
  return VEU.tex;
 }
 function desenharVeu(ctx,a,time){
  if(!(a>0)||!ctx?.canvas||typeof document==="undefined")return;
  const W=ctx.canvas.width,H=ctx.canvas.height,tex=texturaVeu();
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.imageSmoothingEnabled=true;
  ctx.globalAlpha=Math.min(1,a*1.1)*.94;ctx.fillStyle="#dde3e6";ctx.fillRect(0,0,W,H);   // a névoa branca
  if(tex)tex.forEach((c,i)=>{if(!c)return;const esc=Math.max(W,H)*(.55+i*.22),vx=[24,-15,9][i],vy=[6,4,-5][i],ox=((time*vx)%esc+esc)%esc,oy=((time*vy)%esc+esc)%esc;
   ctx.globalAlpha=a*[.85,.7,.6][i];for(let y=-esc+oy;y<H;y+=esc)for(let x=-esc+ox;x<W;x+=esc)ctx.drawImage(c,x,y,esc,esc);});
  // relâmpago distante dentro do véu
  const r=Math.sin(time*.9)*Math.sin(time*2.3);if(r>.93){ctx.globalAlpha=a*(r-.93)/.07*.35;ctx.fillStyle="#f4f0ff";ctx.fillRect(0,0,W,H);}
  ctx.restore();
 }
 const ouvintes=[];
 function avisar(evento,dados){for(const f of ouvintes)try{f(evento,dados);}catch(e){/* um ouvinte não derruba a travessia */}}
 function frame(now){
  const t=S.transit;if(!t)return;if(!paused&&document.visibilityState!=="hidden")advance((now-t.last)/1000);t.last=now;
  view.draw({kind:"none"});const v=S.transit||t;if(v.veu>0)desenharVeu(view.ctx,v.veu,now/1000);
 }
 Ganchos.camada(Village.prototype,"update","travessia:suspensao",base=>function(dt){
  const root=this.world||this;if(root._travelState?.active===false||(S.transit&&root===S.transit.from.world))return;
  const out=base.call(this,dt);if(this===S.active?.world){boardArrivals();if(this.expeditionIsland)for(const n of this.neutralResidents){
   if(this.time>=n.nextWalk&&!n.rota.length){n.nextWalk=this.time+8;const dx=(Math.floor(this.time/8+n.fake.id)%3)-1,dy=(Math.floor(this.time/7+n.fake.id)%3)-1,tx=Math.floor(n.home[0]+dx*2),ty=Math.floor(n.home[1]+dy*2);if(!this.blocked(tx,ty)){const r=this.path(Math.floor(n.x),Math.floor(n.y),[[tx,ty]]);if(r)n.rota=r.slice(1);}}
   n.passo(dt,false);
  }}return out;
 });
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
 function desenharEspuma(ctx,fx,frente,m=1){
  ctx.save();
  for(const p of fx.parts){if(p.frente!==frente)continue;
   const k=1-p.t/p.vida,a=Math.min(1,k*1.6)*k*.9*m;if(a<.03)continue;
   const q=Math.max(1,Math.round(p.tam*(1+(p.cresce||0)*(1-k))));ctx.globalAlpha=a;ctx.fillStyle=CORES_ESPUMA[p.t<.2?0:p.cor];
   ctx.fillRect(Math.round(p.x-q/2),Math.round(p.y-q/2),q,q);}
  ctx.restore();
 }
 // ---------- V137: CLAREIRA NA NÉVOA + brilhos no mar aberto ----------
 // O navio informa por onde passou; a névoa em camadas abre em volta dele e fecha devagar atrás.
 // Os pontos ficam um pouco "acima" do casco (para o lado das velas) para o navio inteiro ficar no limpo.
 function clareiraAtual(){
  const agora=performance.now()/1000,t=S.transit,pts=[];
  const add=(r,a,porto=0)=>{if(a>0)pts.push([r.x-2.5,r.y-2.5,a,porto]);};
  if(t){const fecha=t.phase==="sumindo"||t.phase==="veu"?Math.pow(t.alpha??0,1.6):1;for(const r of t.fx?.rastro||[])add(r,Math.pow(1-(agora-r.t)/RASTRO,1.4)*(r.a??1)*fecha);add(t.ship,t.alpha??1);return {mundo:village,pontos:pts};}
  // o cais fica sempre no limpo (só visual: não revela a terra em volta nem as árvores)
  const cais=S.active?.world===village?S.active.port.water:null;if(cais)add({x:cais[0],y:cais[1]},1,1);
  const f=S.fechando;
  if(f&&f.mundo===village){for(const r of f.rastro)add(r,Math.pow(1-(agora-r.t)/RASTRO,1.4));if(f.rastro.every(r=>agora-r.t>RASTRO))S.fechando=null;}
  else if(f)S.fechando=null;
  return pts.length?{mundo:village,pontos:pts}:null;
 }
 // brilhos do sol e cristas de onda em pixel, só na água e onde a névoa está aberta
 function brilhos(ctx,v,time,sx,sy){
  const w=v.village,C=36,CH=18,x0=Math.floor((sx-900)/C),x1=Math.ceil((sx+900)/C),y0=Math.floor((sy-640)/CH),y1=Math.ceil((sy+520)/CH);
  ctx.save();
  for(let gy=y0;gy<=y1;gy++)for(let gx=x0;gx<=x1;gx++){
   const h=hash(gx*3+7,gy*5+11);if(h>.24)continue;
   const cx=gx*C+hash(gx+1,gy)*C,cy=gy*CH+hash(gx,gy+3)*CH,livre=1-Math.min(1,NevoaCamadas.densidade(cx,cy)/.35);if(livre<=0)continue;
   const [tx,ty]=unproject(cx,cy);if(!w.water||!w.water.waterAt(Math.floor(tx),Math.floor(ty)))continue;
   if(h<.08){const f=(time*.35+h*9)%1,a=Math.sin(f*Math.PI)*livre;ctx.globalAlpha=.4*a;ctx.fillStyle="#bfe6ea";const dx=f*10;ctx.fillRect(Math.round(cx+dx-7),Math.round(cy),12,2);ctx.fillRect(Math.round(cx+dx-3),Math.round(cy-2),6,2);}
   else{const a=Math.sin(time*(1.1+h*3)+h*50);if(a<.72)continue;const k=(a-.72)/.28*livre;ctx.globalAlpha=k;ctx.fillStyle="#f4ffff";ctx.fillRect(Math.round(cx-1),Math.round(cy-1),3,3);if(k>.5){ctx.globalAlpha=k*.6;ctx.fillRect(Math.round(cx-4),Math.round(cy),9,1);ctx.fillRect(Math.round(cx),Math.round(cy-3),1,7);}}
  }
  ctx.restore();
 }
 Ganchos.camada(globalThis,"drawParticles","travessia:nevoa-e-navio",base=>function(ctx,v){
  const w=v?.village;
  if(w&&typeof document!=="undefined")NevoaCamadas.definirClareira(clareiraAtual());   // antes da névoa da Jornada (dentro de base)
  base(ctx,v);
  if(!w||typeof document==="undefined")return;
  if(!w.jornada)try{NevoaCamadas.desenhar(ctx,v,w.expeditionIsland?NevoaCamadas.fonteIlha:NevoaCamadas.fonteBorda);}catch(e){/* camada visual: nunca interrompe o quadro */}
  const t=S.transit;if(!t)return;
  const time=performance.now()/1000,s=1.05,[x,y]=project(t.ship.x,t.ship.y);t.fx||=novoEfeito();
  try{brilhos(ctx,v,time,x,y);}catch(e){/* sem canvas de verdade (testes) */}
  // o navio em viagem, de proa, com a espuma nascendo no casco: a de trás antes, a de cá depois
  // V140: ao entrar na névoa (e ao ressurgir dela) o navio inteiro fica transparente, espuma junto
  const al=t.alpha??1;atualizarEspuma(t.fx,x,y,time,s);if(al<=.01)return;
  desenharEspuma(ctx,t.fx,false,al);ctx.save();ctx.globalAlpha=al;ship(ctx,x,y,time,s);bordaEspuma(ctx,x,y,time,s,(t.fx.nivel||0)*al);ctx.restore();desenharEspuma(ctx,t.fx,true,al);
 });
 // V139: o painel do navio usa a mesma moldura, cabeçalho, botões e nota dos painéis de Tropas/Trabalhadores
 const panel=document.createElement("section");panel.id="navio-panel";panel.className="workers-panel troops-panel navio-panel";panel.hidden=true;panel.setAttribute("aria-labelledby","navio-title");
 panel.innerHTML='<header class="workers-heading"><div><h2 id="navio-title">Navio de transporte</h2><p id="navio-place" aria-live="polite"></p></div><button id="navio-close" class="icon-button" type="button" aria-label="Fechar navio" data-icon="close">'+icon("close")+'</button></header><div class="troops-list navio-carga"><div class="troop-row"><span class="navio-casco" aria-hidden="true">'+icon("boat")+'</span><span id="navio-count"></span></div></div><div class="troops-orders"><button id="navio-board" type="button">Embarcar tropas</button><button id="navio-unload" type="button">Desembarcar</button></div><div class="troops-orders"><button id="navio-cancel" type="button">Cancelar embarque</button><button id="navio-sail" type="button">Navegar</button></div><p id="navio-note" class="workers-note"></p>';
 (byId("troops-panel")?.parentNode||document.body).appendChild(panel);
 function refresh(){if(panel.hidden)return;const count=passengers.length;uiWrite(byId("navio-count"),"textContent",count+"/20 soldados a bordo"+(pending.size?" · "+pending.size+" chegando":""));uiWrite(byId("navio-place"),"textContent",S.active?.port.name||"Porto indisponível");uiWrite(byId("navio-note"),"textContent",S.error||"Leve os soldados até o porto. Uma rota: "+(S.active?.id==="origem"?"Ilha da Enseada":"Ilha original")+".");uiWrite(byId("navio-sail"),"disabled",!count||pending.size>0||paused||Boolean(S.transit));uiWrite(byId("navio-board"),"disabled",count+pending.size>=CAP);uiWrite(byId("navio-unload"),"disabled",!count);uiWrite(byId("navio-cancel"),"disabled",!pending.size);}
 function open(center=false){if(S.transit||S.trava?.("ver"))return;abrirPainelUnico("navio");panel.hidden=false;if(center&&S.active){view.zoom(Math.min(1,Math.max(.12,(view.height-80)/(512*1.05))/view.scale));const [x,y]=S.active.port.water;view.centerOn(x-4,y-4);}refresh();}
 byId("navio-close").addEventListener("click",()=>{panel.hidden=true;});
 byId("navio-board").addEventListener("click",()=>{const list=selection.kind==="squad"?selection.squad.members:selection.kind==="unit"?[selection.unit]:village.units.filter(u=>u.team==="jogador"&&distanceSq(u.x,u.y,...S.active.port.land)<=8**2);const e=queueBoard(list);if(e)showToast(e);updateInterface();});
 byId("navio-cancel").addEventListener("click",()=>{for(const u of pending.keys()){village.cancelNavigation?.(u);u.route=[];u.goal=null;u.order=null;}pending.clear();refresh();});
 byId("navio-unload").addEventListener("click",()=>{const r=unload();if(typeof r==="string")showToast(r);updateInterface();});byId("navio-sail").addEventListener("click",()=>{const e=depart();if(e)showToast(e);});
 const shortcut=document.createElement("button");shortcut.id="navio-shortcut";shortcut.className="map-button";shortcut.setAttribute("aria-label","Ir ao navio de transporte");shortcut.title="Navio de transporte";shortcut.innerHTML=iconIn("boat");byId("troops-toggle").parentNode.appendChild(shortcut);shortcut.addEventListener("click",()=>open(true));
 Ganchos.camada(globalThis,"updateInterface","travessia:painel",base=>function(...args){const out=base(...args);refresh();{const preso=Boolean(S.trava?.("ver"));uiWrite(shortcut,"hidden",preso);const o=states.get("origem");if(o?.ship&&!S.transit){if(preso){o.ship.hidden=true;o.travado=true;}else if(o.travado){o.ship.hidden=false;o.travado=false;}}if(preso&&!panel.hidden)panel.hidden=true;}uiAttr(shortcut,"aria-controls","navio-panel");uiAttr(shortcut,"aria-expanded",String(!panel.hidden));uiClass(shortcut,"active",!panel.hidden);return out;});
 Ganchos.camada(globalThis,"useMap","travessia:navio",base=>function(x,y,modifier,touch){
  if(S.transit)return;if(!placing&&!Pocoes.armed){const hit=view.selectAt(x,y,false,touch);if(hit.deco?.transportShip){const list=selection.kind==="squad"?selection.squad.members:selection.kind==="unit"?[selection.unit]:[];if(list.length){const e=queueBoard([...list]);if(e)showToast(e);}open();return;}if(hit.deco?.neutralResident||hit.deco?.neutralTownHouse){showToast("Moradores neutros da Ilha da Enseada.");return;}}
  if(!panel.hidden)panel.hidden=true;return base(x,y,modifier,touch);
 });
 const style=document.createElement("style");style.textContent=`.navio-panel .navio-carga{flex:0 0 auto;margin:8px 0 2px}.navio-panel .troop-row{cursor:default}.navio-panel .navio-casco{flex:0 0 34px;width:34px;height:34px;display:block}.navio-panel .navio-casco .panel-png{width:34px;height:34px}#navio-sail:not(:disabled){border-color:var(--bronze,#bda26b);filter:brightness(1.12)}#navio-shortcut [data-icon],#navio-shortcut .panel-png{width:34px;height:34px}`;(document.head||document.body).appendChild(style);
 createOrigin();
 // V140: para a Jornada (capítulo 2): ouvir a viagem, travar o navio e desenhar outro casco
 const desenharNavio=(ctx,tx,ty,time,variante)=>{const [x,y]=project(tx,ty);ship(ctx,x,y,time,1.05,variante);bordaEspuma(ctx,x,y,time,1.05,0);return [[x-245,y-155],[x+225,y-235],[x+250,y-55],[x-185,y+45]];};
 return {travar:f=>{S.trava=f;},ouvir:f=>{ouvintes.push(f);},get transito(){const t=S.transit;return t?{fase:t.phase,para:t.to,de:t.from.id}:null;},desenharNavio,inicioChegada,get inTransit(){return Boolean(S.transit);},get active(){return S.active;},get cargo(){return passengers.map(p=>p.unit);},get waiting(){return pending.size;},get states(){return states;},get arrivals(){return S.arrivals;},queueBoard,unload,depart,advance,frame,open,refresh,makeIsland,findPort,capacity:CAP};
})();

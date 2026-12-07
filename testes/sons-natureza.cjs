"use strict";
// V19 — natureza: grilos, ondas, coruja, lobos, garças, ovelhas, picareta e pedra esgotada.
const {boot}=require('./interface.cjs');
(async()=>{
const app=boot();const requests=[];
app.context.fetch=async url=>{const id=Number(String(url).match(/(\d+)\.ogg$/)[1]);requests.push(id);return {ok:true,arrayBuffer:async()=>new Uint16Array([id]).buffer};};
await app.run(`(async()=>{
daylightState=function(time){const period=24*60,phase=time%period;const smooth=v=>{const k=clamp(v,0,1);return k*k*(3-2*k);};const darkness=smooth((phase-660)/60)*(1-smooth((phase-1380)/60));return {darkness,day:Math.floor(time/period)+1,label:darkness>.5?'Noite':'Dia'};}; // V109: o jogo não tem mais noite; aqui a noite antiga é simulada para testar o que reage a ela
const param=()=>({value:0,events:[],setTargetAtTime(v){this.value=v;},setValueAtTime(v,t){this.events.push(['set',v,t]);this.value=v;},linearRampToValueAtTime(v,t){this.events.push(['ramp',v,t]);}});
const node=()=>({connect(){},disconnect(){},gain:param(),pan:param(),frequency:param(),Q:param(),type:''}),sources=[];
const ctx={state:'running',currentTime:0,createGain:node,createStereoPanner:node,createBiquadFilter:node,
  createBufferSource(){const s={...node(),buffer:null,onended:null,playbackRate:param(),startAt:null,start(t){this.startAt=t;sources.push(this);},stop(){}};return s;},
  async decodeAudioData(bytes){const id=new Uint16Array(bytes)[0];return {id,duration:id===170?8:id===169?5.4:1};}};
sound.ctx=ctx;sound.bus={ui:node(),sfx:node(),amb:node()};sound.master=node();sound.settings.muted=false;sound.wind=node();
sound.unlock();await Promise.all([...sound.sampleLoads.values()]);
assert.equal(sound.sampleStats.decoded,45,'14 antigos + 13 novos + 10 das poções + 2 do Raiozeiro + 6 da V159');
const started=id=>sources.filter(s=>s.buffer&&s.buffer.id===id);
const setTime=minutes=>{village.time=minutes;};
const tick=(seconds,step=.1)=>{for(let t=0;t<seconds;t+=step){ctx.currentTime+=step;sound.tickNature(step);}};
// Câmera longe de toda água para isolar cada teste.
const W=village.water;const far=(()=>{for(let y=20;y<SIZE-20;y++)for(let x=20;x<SIZE-20;x++){let ok=true;for(let yy=y-17;yy<=y+17&&ok;yy++)for(let xx=x-17;xx<=x+17&&ok;xx++)if(inside(xx,yy)&&W.wet[indexOfTile(xx,yy)])ok=false;if(ok)return [x,y];}})();
assert(far,'achou um ponto longe da água');view.centerOn(...far);view.scale=1;
// GRILOS: nada de dia; à noite repetem com pausas.
setTime(300);tick(20);assert.equal(started(169).length,0,'sem grilos de dia');
setTime(1000);tick(30);const crick=started(169);assert(crick.length>=3,'grilos repetem à noite: '+crick.length);
for(let i=1;i<crick.length;i++){const gap=crick[i].startAt-crick[i-1].startAt;assert(gap>=5.4+.75,'pausa entre repetições dos grilos: '+gap.toFixed(2));}
setTime(300);const before=started(169).length;tick(20);assert.equal(started(169).length,before,'grilos param ao amanhecer');
// ONDAS: longe do mar = silêncio; perto do mar = repetições com sobreposição (transição suave).
tick(5);assert.equal(started(170).length,0,'sem ondas longe do mar');
const sea=(()=>{for(let i=0;i<W.wet.length;i++)if(W.wet[i]&&!W.lakeMask[i]){const x=i%SIZE,y=Math.floor(i/SIZE);if(x>3&&y>3&&x<SIZE-3&&y<SIZE-3&&!W.wet[indexOfTile(x-3,y)]+!W.wet[indexOfTile(x+3,y)]+!W.wet[indexOfTile(x,y-3)]+!W.wet[indexOfTile(x,y+3)])return [x,y];}})();
assert(sea,'achou costa do mar');
const shoreLand=(()=>{const [sx,sy]=sea;for(let r=1;r<8;r++)for(const [dx,dy] of [[r,0],[-r,0],[0,r],[0,-r]])if(!W.wet[indexOfTile(sx+dx,sy+dy)])return [sx+dx,sy+dy];})();
view.centerOn(...shoreLand);tick(30);const waves=started(170);assert(waves.length>=3,'ondas repetem perto do mar: '+waves.length);
for(let i=1;i<waves.length;i++){const prev=waves[i-1],dur=8/prev.playbackRate.value,overlap=prev.startAt+dur-waves[i].startAt;assert(overlap>1.2&&overlap<2,'sobreposição suave entre ondas: '+overlap.toFixed(2));}
assert(sound.waveBus.gain.value>.05,'volume das ondas sobe perto do mar');
// Lago não conta como mar.
const lake=(()=>{for(let i=0;i<W.lakeMask.length;i++)if(W.lakeMask[i])return i;return -1;})();
if(lake>=0){const lx=lake%SIZE,ly=Math.floor(lake/SIZE);let oceanNear=false;for(let yy=ly-17;yy<=ly+17;yy++)for(let xx=lx-17;xx<=lx+17;xx++)if(inside(xx,yy)&&W.wet[indexOfTile(xx,yy)]&&!W.lakeMask[indexOfTile(xx,yy)])oceanNear=true;
  if(!oceanNear){view.centerOn(lx,ly);sound.waveScan=0;tick(3);assert(sound.waveTarget<.01,'lago não toca ondas');console.log('   lago isolado testado: sem ondas');}}
view.centerOn(...far);sound.waveScan=0;tick(4);assert(sound.waveTarget<.01,'afastou do mar: ondas somem');
// CORUJA e UIVO: só à noite; o uivo vem de um lobo real.
setTime(300);const owlsDay=started(172).length;tick(120,.25);assert.equal(started(172).length,owlsDay,'sem coruja de dia');
setTime(1000);const howlsBefore=started(173).length,owlsNight=started(172).length;tick(240,.25);const owls=started(172).length-owlsNight;assert(owls>=3,'corujas ocasionais à noite: '+owls);
assert(owls<=11,'corujas não exageram: '+owls);
assert(started(173).length-howlsBefore>=2,'uivos ocasionais à noite');
// GARÇAS: de dia sim (sem repetir a anterior), à noite não.
setTime(300);const b0=sources.length;for(let i=0;i<6;i++)sound.playBird();const birds=sources.slice(b0).map(s=>s.buffer.id);
assert.equal(birds.length,6);assert(birds.every(id=>[131,132,133].includes(id)));for(let i=1;i<birds.length;i++)assert.notEqual(birds[i],birds[i-1],'variantes alternam');
setTime(1000);const b1=sources.length;sound.playBird();assert.equal(sources.length,b1,'garças quietas à noite');setTime(300);
// LOBOS perto da câmera (matilha) e longe = nada.
const wolf=village.units.find(u=>u.type==='lobo');view.centerOn(wolf.x,wolf.y);const w0=sources.length;
for(let i=0;i<300;i++){ctx.currentTime+=.1;scanActivity(village,.1);}const near=sources.slice(w0).filter(s=>s.buffer.id===173).length;
assert(near>=1&&near<=3,'lobo perto da câmera, ocasional: '+near);
view.centerOn(...far);const w1=sources.length;for(let i=0;i<300;i++){ctx.currentTime+=.1;scanActivity(village,.1);}
const farWolves=village.units.filter(u=>u.type==='lobo').some(u=>sound.spatial(u.x,u.y).gain>=.35);
if(!farWolves)assert.equal(sources.slice(w1).filter(s=>s.buffer.id===173).length,0,'lobos longe não tocam');
// OVELHAS: uma por rebanho, ocasional, alternando 177/007.
// Mede só o rebanho perto da câmera (os outros rebanhos do mapa disputam as mesmas vozes).
const herd=village.herds[0],allHerds=village.herds;village.herds=[herd];sound.voices?.clear?.();sound.sourceLast?.clear?.();view.centerOn(herd.x,herd.y);const s0=sources.length;for(let i=0;i<600;i++){ctx.currentTime+=.1;scanActivity(village,.1);}village.herds=allHerds;
const bleats=sources.slice(s0).filter(s=>[177,7].includes(s.buffer.id)).map(s=>s.buffer.id);
assert(bleats.length>=2&&bleats.length<=8,'balidos ocasionais em 60 s: '+bleats.length);assert(bleats.includes(177)&&bleats.includes(7),'as duas variantes tocam');
// PICARETA na pedra e PEDRA ESGOTADA uma vez.
const w=village.workers[0];const stone=[...village.nodes.values()].find(n=>n.type==='pedra');
w.state='coletando';w.target=stone;w.task='coletar';w.cargo=0;w.route=[];w.x=stone.x+1.5;w.y=stone.y+.5;view.centerOn(w.x,w.y);
const p0=sources.length;for(let i=0;i<30;i++){ctx.currentTime+=.1;scanActivity(village,.1);}assert(sources.slice(p0).some(s=>s.buffer.id===301),'picareta na pedra usa o 301');
stone.amount=.05;village.sfx.length=0;village.updateWorker(w,.5);const ev=village.sfx.filter(e=>e.k==='stoneDepleted');assert.equal(ev.length,1,'pedra esgotada toca uma vez');
village.updateWorker(w,.5);assert.equal(village.sfx.filter(e=>e.k==='stoneDepleted').length,1,'não repete');
// SILÊNCIO: com o som desligado, nada de ambiente novo.
sound.settings.muted=true;setTime(1000);const m0=sources.length;tick(60);assert.equal(sources.length,m0,'mudo = silêncio');sound.settings.muted=false;
console.log('NATUREZA: grilos com pausas / ondas só no mar com transição suave / coruja e uivos à noite / garças de dia / lobo perto da câmera / ovelhas por rebanho / picareta 301 / pedra esgotada 279 / mudo OK');
})()`);
})().catch(e=>{console.error(e);process.exitCode=1;});

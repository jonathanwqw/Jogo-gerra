"use strict";
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const noop=()=>{};const calls={begin:0,fill:0,stroke:0,images:0};
const ctx=new Proxy({canvas:{},measureText:t=>({width:String(t).length*7}),createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop}),beginPath:()=>calls.begin++,fill:()=>calls.fill++,stroke:()=>calls.stroke++,drawImage:()=>calls.images++,getImageData:()=>({data:new Uint8ClampedArray(4)})},{get:(o,k)=>k in o?o[k]:noop,set:(o,k,v)=>(o[k]=v,true)});
class Canvas{constructor(){this.clientWidth=180;this.clientHeight=100;this.width=1000;this.height=700;}getContext(){return ctx;}getBoundingClientRect(){return {x:0,y:0,width:1000,height:700};}}
class FakePath2D{moveTo(){}lineTo(){}quadraticCurveTo(){}closePath(){}ellipse(){}arc(){}}
let seed=123;const math=Object.create(Math);math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const context=vm.createContext({console,assert,performance,Math:math,Path2D:FakePath2D,devicePixelRatio:1,document:{createElement:()=>new Canvas()},canvas:new Canvas(),mini:new Canvas(),calls});
for(const file of ['ganchos.js','mundo.js','combate.js','economia.js','mapa.js','combate-visual.js','economia-visual.js','ia.js','desempenho.js','aldeia-nova.js','ambiente.js','hidrografia.js','coast-frame.js','agua-visual.js','pescaria.js','pescaria-visual.js','navegacao.js','movimento.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),context,{filename:file});
vm.runInContext(`
daylightState=function(time){const period=24*60,phase=time%period;const smooth=v=>{const k=clamp(v,0,1);return k*k*(3-2*k);};const darkness=smooth((phase-660)/60)*(1-smooth((phase-1380)/60));return {darkness,day:Math.floor(time/period)+1,label:darkness>.5?'Noite':'Dia'};}; // V109: o jogo não tem mais noite; aqui a noite antiga é simulada para testar a máscara de escuridão
Village.prototype.sound=()=>{};
const w=new Village();w.waterSeed=42;w.startRival();w.time=750;w.units.length=0;
for(let i=0;i<80;i++){const u=w.makeUnit(i%2?'cavaleiro':'espadachim','jogador',24+i%10*.3,24+Math.floor(i/10)*.3);u.anim=9;}
const view=new VillageMap(canvas,mini,w);view.resize();view.centerOn(24,24);view.draw({kind:'none'});
const records=view.renderStats.recordsBuilt,sorts=view.renderStats.sorts,mask=view.nightMaskBuilds,builds=humanBodyStats.builds;
view.draw({kind:'none'});
assert.equal(view.renderStats.recordsBuilt,records);assert.equal(view.renderStats.sorts,sorts);assert(view.renderStats.sortsReused>0);assert.equal(view.nightMaskBuilds,mask);assert.equal(humanBodyStats.builds,builds);assert(humanBodyStats.hits>0);
const expected=project(w.units[0].x,w.units[0].y),hit=view.hits.find(h=>h.unit===w.units[0]);assert(hit);assert.deepStrictEqual(hit.center,[expected[0],expected[1]-14]);
// Unidades fora da câmera não recebem registros de desenho nem passam à ordenação.
for(let i=0;i<400;i++)w.makeUnit('espadachim','rival',130+i%20*.1,130+Math.floor(i/20)*.1);
view.draw({kind:'none'});assert.equal(view.renderStats.recordsBuilt,records);
// Troca de profundidade e câmera invalidam somente as entradas necessárias.
const staticSorts=view.renderStats.staticSorts;w.units[0].x+=1;view.draw({kind:'none'});assert(view.renderStats.sorts>sorts);assert.equal(view.renderStats.staticSorts,staticSorts,'moving troop does not re-sort static scenery');
const nightBefore=view.nightMaskBuilds;w.workers[0].x+=.1;view.draw({kind:'none'});assert(view.nightMaskBuilds>nightBefore);
const movedMask=view.nightMaskBuilds;view.centerOn(25,24);view.draw({kind:'none'});assert(view.nightMaskBuilds>movedMask);
// Janelas reutilizam a geometria e reagem ao nível e à posição do prédio.
const first=buildingWindows(w.hall,1);assert.strictEqual(buildingWindows(w.hall,1),first);assert.notStrictEqual(buildingWindows(w.hall,4),first);
// Efeitos continuam existindo fora da tela: apenas seu desenho é evitado.
view.particles=[{x:130,y:130,z:40,r:3,color:'#f00',vx:1,vy:0,vz:0}];const particles=view.particles,cull=view.renderStats.effectsCulled;
drawParticles(view.ctx,view);assert(view.renderStats.effectsCulled>cull);assert.equal(particles.length,1);
updateParticles(view,.01);assert.strictEqual(view.particles,particles);assert(particles[0].x>130);
const smoke=view.smoke,flashes=view.flashes,splats=view.splats,decals=view.decals;
updateParticles(view,0);assert.strictEqual(view.smoke,smoke);assert.strictEqual(view.flashes,flashes);assert.strictEqual(view.splats,splats);assert.strictEqual(view.decals,decals);
// Retira efeitos vencidos sem trocar as listas ou alterar a ordem dos restantes.
view.smoke.length=0;const a={x:25,y:25,z:10,vx:0,vy:0,vz:0,born:view.simTime,life:2},b={...a,born:view.simTime-4},c={...a};view.smoke.push(a,b,c);updateParticles(view,1e-6); /* V66+: dt=0 (pausa) não processa efeitos */assert.deepStrictEqual(view.smoke,[a,c]);
// O caminho sem Path2D continua válido.
const savedPath=Path2D;Path2D=undefined;drawUnit(view.ctx,w.units[0],w.time,false);Path2D=savedPath;
// Mescla de estáticos e móveis mantém a ordenação estável anterior, inclusive empates.
const fixtures=[];
for(let i=0;i<12;i++)fixtures.push({building:{},depth:i%4});
for(let i=0;i<25;i++)fixtures.push({unit:{},depth:i%4});
for(let i=0;i<40;i++)fixtures.push({node:{renderSerial:40-i},depth:i%4});
for(let frame=0;frame<100;frame++){
 for(let i=12;i<37;i++)fixtures[i].depth=Math.floor(Math.random()*4);
 const wanted=fixtures.slice().sort((a,b)=>a.depth-b.depth||(a.node&&b.node?a.node.renderSerial-b.node.renderSerial:0));
 const actual=fixtures.slice();view.orderDrawables(actual);assert.deepStrictEqual(actual,wanted,'same painter ordering frame '+frame);
}
console.log('BODY VECTOR CACHE / CAVALRY / STATIC SORT REUSE / EARLY CULL / HIT COORDINATES / DEPTH CHANGE / NIGHT MASK REUSE AND INVALIDATION / WINDOW GEOMETRY / OFFSCREEN EFFECT PHYSICS / IN-PLACE EXPIRY / NO-PATH2D FALLBACK OK');
console.log(JSON.stringify({bodyBuilds:humanBodyStats.builds,bodyHits:humanBodyStats.hits,render:view.renderStats,nightMaskBuilds:view.nightMaskBuilds}));
`,context,{timeout:120000});

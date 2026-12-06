"use strict";
const {boot}=require('./interface.cjs');const app=boot();app.run(`{
const arrow={kind:'arrow',x0:0,y0:0,x1:8,y1:5,z0:14,arc:99,t:.5,dur:1};
for(const z0 of [14,66]){arrow.z0=z0;const a=projectileScreenAt(arrow,0),b=projectileScreenAt(arrow,1);for(const f of [.1,.3,.5,.9]){const p=projectileScreenAt(arrow,f);assert(Math.abs(p[0]-(a[0]+(b[0]-a[0])*f))<1e-8);assert(Math.abs(p[1]-(a[1]+(b[1]-a[1])*f))<1e-8);}}
const rock={...arrow,kind:'rock',z0:14,arc:80};assert(projectileScreenAt(rock,.5)[1]<projectileScreenAt(arrow,.5)[1]);
let sprites=0,strokes=0,polygons=0;const mock=new Proxy({save(){},restore(){},drawImage(){sprites++;},stroke(){strokes++;},fill(){polygons++;}},{get:(o,k)=>k in o?o[k]:()=>{},set:(o,k,v)=>(o[k]=v,true)});
drawProjectile(mock,{...arrow,z0:14});assert(strokes>=3);assert.equal(sprites,0,'arrow uses a bright straight streak');
for(const kind of ['ball','rock']){sprites=0;drawProjectile(mock,{...rock,kind});assert(sprites>=8&&sprites<=12,'bounded extended trail '+kind+' count='+sprites);}
const make=()=>({ctx:view.ctx,simTime:0,particles:[],smoke:[],flashes:[],splats:[],decals:[],effectVisible:()=>true});
const fire=make(),dust=make();spawnBloodFx(fire,{kind:'boom',x:25,y:25});spawnBloodFx(dust,{kind:'dust',x:25,y:25});
assert.equal(fire.flashes[0].kind,'fire');assert.equal(dust.flashes[0].kind,'dust');assert(fire.particles.some(p=>p.color==='#ffcc65'||p.color==='#fa8a30'));assert(!dust.particles.some(p=>p.color==='#ffcc65'||p.color==='#fa8a30'));assert(dust.particles.every(p=>p.dirt));assert(dust.smoke.every(p=>p.soft==='dust'));assert(fire.smoke.every(p=>p.soft==='dark'));assert(dust.splats[0].dust);
const z=fire.smoke[0].z;fire.simTime=.1;updateParticles(fire,.1);assert(fire.smoke[0].z>z,'impact smoke rises');
const pause=JSON.stringify([fire.particles,fire.smoke,fire.flashes]);updateParticles(fire,0);assert.equal(JSON.stringify([fire.particles,fire.smoke,fire.flashes]),pause);
for(const v of [fire,dust]){v.simTime=.3;updateParticles(v,.2);drawParticles(v.ctx,v);assert(v.flashes.length,'impact lasts longer than muzzle flash');v.simTime=10;updateParticles(v,.1);assert.equal(v.flashes.length,0);assert.equal(v.smoke.length,0);}
const stress=make();for(let i=0;i<200;i++)spawnBloodFx(stress,{kind:i%2?'dust':'boom',x:25,y:25});assert(stress.particles.length<=900);assert(stress.smoke.length<=260);assert(stress.flashes.length<=48);
for(const kind of ['fire','dust'])for(let f=0;f<18;f++){assert.strictEqual(impactSprite(kind,f),impactSprite(kind,f));assert.equal(impactSprite(kind,f).width,112);}
assert(projectileEffectsCache.size<=39,'texture cache bounded independently of impact count');
// O evento de impacto da pedra chega ao efeito de poeira, preservando o dano em área.
const w=new Village();w.waterSeed=42;w.startRival();w.units.length=0;const victim=w.makeUnit('espadachim','rival',30,30),shooter=w.makeUnit('bombarda','jogador',20,20);victim.hp=victim.maxHp=1000;
for(const kind of ['ball','rock']){const hp=victim.hp;w.projectiles.push({kind,t:0,dur:.01,x0:20,y0:20,x1:30,y1:30,spec:UNIT_TYPES[kind==='ball'?'bombarda':'catapulta'],team:'jogador',shooter});w.updateCombat(.02);assert(victim.hp<hp);assert(w.fx.some(f=>f.kind===(kind==='ball'?'boom':'dust')));}
console.log('PROJÉTEIS: arqueiro e torre em linha reta / traço brilhante / rastros limitados / pedra própria / fogo só no canhão / poeira sem fogo / fumaça ascendente / pausa / expiração / cache / limites / dano em área preservado OK');
}`);

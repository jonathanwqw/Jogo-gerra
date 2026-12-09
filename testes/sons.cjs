"use strict";
const {boot}=require('./interface.cjs');
(async()=>{
const app=boot();let requests=[];
app.context.fetch=async url=>{const id=Number(String(url).match(/(\d+)\.ogg$/)[1]);requests.push(id);return {ok:true,arrayBuffer:async()=>new Uint16Array([id]).buffer};};
await app.run(`(async()=>{
const param=()=>({value:0,setTargetAtTime(v){this.value=v;}}),node=()=>({connect(){},disconnect(){},gain:param(),pan:param()}),sources=[];
const ctx={state:'running',currentTime:0,createGain:node,createStereoPanner:node,createBufferSource(){const s={...node(),buffer:null,onended:null,start(){sources.push(this);},stop(){}};return s;},async decodeAudioData(bytes){return {id:new Uint16Array(bytes)[0],duration:.5};}};
sound.ctx=ctx;sound.bus={ui:node(),sfx:node()};sound.master=node();sound.settings.muted=false;view.centerOn(20,20);view.scale=1;
sound.unlock();await Promise.all([...sound.sampleLoads.values()]);assert.equal(sound.sampleStats.decoded,45);assert(sound.sampleStats.peakLoading<=2);sound.preloadSamples();await Promise.all([...sound.sampleLoads.values()]);assert.equal(sound.sampleStats.loads,45,'decode once');
const point=[20,20],finish=()=>{const s=sources.at(-1);ctx.currentTime+=2;if(s.onended)s.onended();};
const play=key=>{ctx.currentTime+=2;sound.play(key,...point);return sources.at(-1).buffer.id;};
assert.equal(play('purchase'),35);finish();assert.equal(play('cannon'),36);finish();assert.equal(play('towerArrowImpact'),32);finish();assert.equal(play('workerSelect'),41);finish();assert.equal(play('woodDeposit'),46);finish();assert.equal(play('troopBow'),51);finish();assert.equal(play('catapultBreak'),39);finish();assert.equal(play('warriorDie'),70);finish();
assert.equal(play('chop'),100);finish();assert.equal(play('pickStone'),301);finish();assert.equal(play('stoneDepleted'),279);finish();assert.equal(play('rockHit'),183);finish();assert.equal(play('wolfNear'),173);finish();assert.equal(play('bleat'),177);finish();assert.equal(play('bleat'),7);finish();
assert.equal(play('catapult'),38);finish();assert.equal(play('catapult'),37);finish();assert.equal(play('swordHit'),68);finish();assert.equal(play('swordHit'),79);finish();
assert.equal(play('constructionPlace'),33);const first=sources.at(-1);ctx.currentTime+=.9;first.onended();assert.equal(sources.at(-1).buffer.id,34);assert.equal(sound.sampleVoices.size,1);finish();assert.equal(sound.sampleVoices.size,0);assert.equal(sound.total,0);
const started=sources.length;sound.play('cannon',138,138);assert.equal(sources.length,started,'far sounds never start');view.scale=.2;sound.play('cannon',20,20);assert.equal(sources.length,started,'overview is silent');view.scale=1;
play('cannon');view.centerOn(138,138);ctx.currentTime+=.2;sound.tickSamples();assert.equal(sound.sampleVoices.size,0,'camera departure stops sound');view.centerOn(20,20);
play('constructionPlace');const departing=sources.at(-1);view.centerOn(138,138);const beforePart=sources.length;departing.onended();assert.equal(sources.length,beforePart,'continuation rechecks proximity');assert.equal(sound.sampleVoices.size,0);view.centerOn(20,20);
play('troopBow');sound.settings.muted=true;sound.tickSamples();assert.equal(sound.sampleVoices.size,0);sound.settings.muted=false;
for(let i=0;i<80;i++){ctx.currentTime+=.2;sound.play(i%2?'swordHit':'troopBow',20,20,'u'+i);}assert(sound.sampleVoices.size<=12);assert(sound.total<=MAX_VOICES);for(const voice of [...sound.sampleVoices])sound.finishSample(voice);assert.equal(sound.total,0);
console.log('ÁUDIO: 45 buffers (14 + 13 da natureza + 10 das poções + 2 do Raiozeiro + 6 da V159) / duas decodificações simultâneas / mapeamento / alternância / sequência 33→34 / proximidade / visão geral / câmera em movimento / mute / limite e limpeza de vozes OK');
// Eventos reais da simulação, sem tocar som nem mudar a economia.
const w=new Village();w.waterSeed=42;w.startRival();w.sfx.length=0;const original=w.stock.madeira;w.pay({madeira:1});assert.equal(w.stock.madeira,original-1);assert(w.sfx.some(e=>e.k==='purchase'));w.sfx.length=0;w.pay({madeira:1},true);assert.equal(w.stock.madeira,original);assert(!w.sfx.some(e=>e.k==='purchase'));
w.sfx.length=0;w.hall.queue=0;w.train();assert(w.sfx.some(e=>e.k==='purchase'));
const worker=w.workers[0];worker.task=null;worker.cargo=5;worker.cargoType='madeira';w.stock.madeira=0;w.sfx.length=0;w.deposit(worker);assert(w.sfx.some(e=>e.k==='woodDeposit'));assert.equal(w.stock.madeira,5);
w.nodes.clear();w.water=null;w.rival.water=null;w.stock.madeira=1000;w.sfx.length=0;const building=w.placeBuilding('casa',32,32,[],true);assert.equal(typeof building,'object');assert(w.sfx.some(e=>e.k==='constructionPlace'));w.sfx.length=0;assert.equal(typeof w.placeBuilding('casa',32,32,[],true),'string');assert(!w.sfx.some(e=>e.k==='constructionPlace'));
w.units.length=0;const victim=w.makeUnit('espadachim','rival',28,26),archer=w.makeUnit('arqueiro','jogador',26,26);victim.hp=victim.maxHp=1000;w.sfx.length=0;w.shoot(archer,victim,UNIT_TYPES.arqueiro);assert(w.sfx.some(e=>e.k==='troopBow'));w.projectiles=[];
w.sfx.length=0;w.shoot({isBuilding:true,x:26,y:26,team:'jogador'},victim,TOWER_ATTACK,66,'jogador');assert(w.projectiles[0].fromTower);assert(!w.sfx.some(e=>e.k==='towerArrowImpact'));w.projectiles[0].hit=true;w.projectiles[0].t=w.projectiles[0].dur;w.updateCombat(0);assert(w.sfx.some(e=>e.k==='towerArrowImpact'));
const sword=w.makeUnit('espadachim','jogador',27.5,26);sword.target=victim;sword.pending=true;sword.anim=.31;sword.cooldown=1;w.sfx.length=0;w.updateUnit(sword,0);assert(w.sfx.some(e=>e.k==='swordHit'));
w.sfx.length=0;w.kill(sword,0);assert(w.sfx.some(e=>e.k==='warriorDie'));const cat=w.makeUnit('catapulta','jogador',26,26);w.sfx.length=0;w.kill(cat,0);assert(w.sfx.some(e=>e.k==='catapultBreak'));assert(!w.sfx.some(e=>e.k==='warriorDie'));
console.log('EVENTOS: compra e reembolso / entrega de madeira / disparo do arqueiro / impacto da torre / espadada / morte de guerreiro / quebra da catapulta OK');
})()`);
if(requests.length!==45)throw Error('Only the 45 selected files may be fetched');
})().catch(e=>{console.error(e);process.exitCode=1;});

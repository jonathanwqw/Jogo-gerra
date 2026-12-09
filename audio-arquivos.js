"use strict";
// Apenas os números escolhidos pelo jogador. O 32 segue a última indicação: impacto da torre.
const SOUND_SAMPLES={
  purchase:{variants:[35],fallback:'queue',gain:.8},
  cannon:{variants:[36],fallback:'cannon',gain:.9},
  towerArrowImpact:{variants:[32],fallback:'arrowHit',gain:.8},
  constructionPlace:{sequence:[33,34],fallback:'place',gain:.85},
  catapult:{variants:[38,37],fallback:'catapult',gain:.9},
  catapultBreak:{variants:[39],fallback:'crack',gain:.85},
  workerSelect:{variants:[41],fallback:'select',gain:.9},
  swordHit:{variants:[68,79],fallback:'clash',gain:.7},
  woodDeposit:{variants:[46],fallback:'deposit',gain:.8},
  troopBow:{variants:[51],fallback:'bow',gain:.75},
  warriorDie:{variants:[70],fallback:'die',gain:.8},
  // V151: sons das poções (gravados pelo jogador)
  pocaoFuria:{variants:[401],fallback:'crack',gain:.9},
  pocaoCura:{sequence:[402,403],fallback:'crack',gain:.85},   // vida.ogg e depois parte2_vida.ogg
  pocaoCuraLoop:{variants:[404],fallback:'crack',gain:.55},   // parte2_louopos_som1: repete enquanto o círculo cura
  pocaoGelo:{variants:[405],fallback:'crack',gain:.9},
  pocaoVeneno:{variants:[406],fallback:'crack',gain:.85},     // pantano.ogg: ao quebrar e borbulhando de tempo em tempo
  pocaoAreia:{variants:[407],fallback:'crack',gain:.85},
  raioCai:{variants:[409],fallback:'explode',gain:.95},          // V152: raio.mp3 — o estalo do raio batendo no chão
  raioTrovoada:{variants:[410],fallback:'explode',gain:.7},      // V152: trovoada depois do raio (vai sumindo sozinha)
  raioCorrente:{variants:[408],fallback:'clash',gain:.6},         // V151 raio_ao_cair.ogg: agora é o chiado da corrente pulando
  raiozinho:{variants:[411],fallback:'troopBow',gain:.55},       // V154: Raiozeiro arremessa o raiozinho (recorte do chiado elétrico)
  choqueSalto:{variants:[412],fallback:'clash',gain:.45}          // V154: a corrente pula de um inimigo para outro
};
Object.assign(SOUND_RULES,{purchase:{gap:.12,max:2},towerArrowImpact:{gap:.09,max:3},constructionPlace:{gap:.2,max:2},workerSelect:{gap:.12,max:2},swordHit:{gap:.1,max:4,src:.3},woodDeposit:{gap:.1,max:3},troopBow:{gap:.1,max:4,src:.3},warriorDie:{gap:.14,max:3},catapultBreak:{gap:.2,max:2},
  pocaoFuria:{gap:.3,max:2},pocaoCura:{gap:.3,max:2},pocaoCuraLoop:{gap:.5,max:2},pocaoGelo:{gap:.3,max:2},pocaoVeneno:{gap:.25,max:3},pocaoAreia:{gap:.3,max:2},raioCai:{gap:.3,max:2},raioTrovoada:{gap:1,max:2},raioCorrente:{gap:.3,max:2},raiozinho:{gap:.08,max:3},choqueSalto:{gap:.06,max:4}});
function sampleFile(number){return typeof ResourceCatalog !== 'undefined' ? ResourceCatalog.path('audio:'+number) : 'sons/audio_'+String(number).padStart(3,'0')+'.ogg';}
Object.assign(SoundEngine.prototype,{
  initSamples(){
    if(this.sampleBuffers)return;
    this.sampleResources=new ResourceManager();this.sampleBuffers={get:n=>this.sampleResources.value(n),has:n=>this.sampleResources.state(n)==='available'};this.sampleLoads=new Map();this.sampleQueue=[];this.sampleLoading=0;this.sampleVoices=new Set();this.sampleVariants=new Map();this.samplePending=new Set();
    this.sampleStats={loads:0,decoded:0,started:0,culled:0,peakVoices:0,peakLoading:0};
  },
  loadSample(number,priority=false){
    this.initSamples();if(this.sampleBuffers.has(number))return Promise.resolve(this.sampleBuffers.get(number));
    if(this.sampleLoads.has(number)){
      if(priority){const i=this.sampleQueue.findIndex(j=>j.number===number);if(i>0)this.sampleQueue.unshift(this.sampleQueue.splice(i,1)[0]);}
      return this.sampleLoads.get(number);
    }
    const promise=new Promise(resolve=>{const job={number,resolve};if(priority)this.sampleQueue.unshift(job);else this.sampleQueue.push(job);});
    this.sampleLoads.set(number,promise);this.pumpSampleLoads();return promise;
  },
  pumpSampleLoads(){
    while(this.ctx&&this.sampleLoading<2&&this.sampleQueue.length){
      const job=this.sampleQueue.shift();this.sampleLoading++;this.sampleStats.loads++;this.sampleStats.peakLoading=Math.max(this.sampleStats.peakLoading,this.sampleLoading);
      const context=this.ctx;
      const lease=this.sampleResources.acquire(job.number,()=>fetch(sampleFile(job.number)).then(r=>{if(!r.ok)throw Error('audio');return r.arrayBuffer();}).then(bytes=>context.decodeAudioData(bytes)),{shared:true});
      lease.promise.then(buffer=>{
        if(typeof MediaMonitor!=="undefined"&&MediaMonitor.enabled){MediaMonitor.add("audioDecoded");MediaMonitor.add("audioPCMBytes",buffer.length*buffer.numberOfChannels*4||0);}
        this.sampleStats.decoded++;job.resolve(buffer);
      }).catch(()=>job.resolve(null)).finally(()=>{lease.release();this.sampleLoads.delete(job.number);this.sampleLoading--;this.pumpSampleLoads();});
    }
  },
  preloadSamples(){this.initSamples();const numbers=new Set(Object.values(SOUND_SAMPLES).flatMap(s=>s.sequence||s.variants));for(const n of numbers)this.loadSample(n);},
  sampleSpatial(x,y){if(x==null)return {gain:1,pan:0,muffle:0};if(view.scale<.34)return {gain:0,pan:0,muffle:1};return this.spatial(x,y);},
  playSample(key,x,y,source,opts){
    this.initSamples();if(!this.ready)return;
    const recipe=SOUND_SAMPLES[key],spatial=this.sampleSpatial(x,y);
    if(spatial.gain<.04){this.sampleStats.culled++;return;}
    if(this.sampleVoices.size>=12||this.total>=MAX_VOICES)return;
    const variant=this.sampleVariants.get(key)||0,numbers=recipe.sequence||[recipe.variants[variant%recipe.variants.length]],buffers=numbers.map(n=>this.sampleBuffers.get(n));
    if(buffers.some(b=>!b)){
      if(this.samplePending.has(key))return;this.samplePending.add(key);const began=this.ctx.currentTime;
      Promise.all(numbers.map(n=>this.loadSample(n,true))).then(decoded=>{
        this.samplePending.delete(key);if(!this.ready||this.ctx.currentTime-began>.8)return;
        if(decoded.every(Boolean))this.playSample(key,x,y,source,opts);else this.playSynth(recipe.fallback,x,y,source,opts);
      });return;
    }
    if(!this.allowed(key,source))return;
    if(!recipe.sequence)this.sampleVariants.set(key,variant+1);
    const ctx=this.ctx,input=ctx.createGain(),chain=[input],voice={key,x,y,chain,input,done:false,part:0,buffers,gain:(opts.gain??1)*(recipe.gain??1),src:null};
    input.gain.value=voice.gain*spatial.gain;let node=input;
    if(opts.dur||opts.offset||opts.tag){voice.corte=opts;voice.tag=opts.tag;voice.fade=ctx.createGain();voice.fade.connect(input);chain.push(voice.fade);} // V159: trecho com fade (ex.: jato do lança-chamas)
    if(ctx.createStereoPanner&&x!=null){voice.pan=ctx.createStereoPanner();voice.pan.pan.value=spatial.pan;node.connect(voice.pan);node=voice.pan;chain.push(node);}
    node.connect(x==null?this.bus.ui:this.bus.sfx);
    this.voices.set(key,(this.voices.get(key)||0)+1);this.total++;this.sampleVoices.add(voice);this.sampleStats.started++;this.sampleStats.peakVoices=Math.max(this.sampleStats.peakVoices,this.sampleVoices.size);
    this.startSamplePart(voice);
  },
  startSamplePart(voice){
    if(voice.done)return;const spatial=this.sampleSpatial(voice.x,voice.y);
    if(!this.ready||spatial.gain<.04||voice.part>=voice.buffers.length){this.finishSample(voice);return;}
    if(voice.corte&&voice.part===0)return this.startSampleCorte(voice);
    const src=this.ctx.createBufferSource();voice.src=src;src.buffer=voice.buffers[voice.part++];const jit=SOUND_SAMPLES[voice.key]?.jitter;if(jit&&src.playbackRate)src.playbackRate.value=1+((typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random())-.5)*jit;src.connect(voice.input);
    src.onended=()=>{src.disconnect();if(voice.done)return;if(voice.part<voice.buffers.length)this.startSamplePart(voice);else this.finishSample(voice);};src.start(this.ctx.currentTime+.005);
  },
  finishSample(voice){
    if(voice.done)return;voice.done=true;this.sampleVoices.delete(voice);this.voices.set(voice.key,Math.max(0,(this.voices.get(voice.key)||1)-1));this.total=Math.max(0,this.total-1);
    if(voice.src){voice.src.onended=null;try{voice.src.stop();}catch{}voice.src.disconnect();}
    for(const node of voice.chain)node.disconnect();
  },
  tickSamples(){
    if(!this.sampleVoices?.size)return;const now=this.ctx.currentTime;if(now-(this.sampleLastTick??-1)<.08&&!this.settings.muted)return;this.sampleLastTick=now;
    for(const voice of this.sampleVoices){const s=this.sampleSpatial(voice.x,voice.y);if(!this.ready||s.gain<.04){this.finishSample(voice);continue;}voice.input.gain.setTargetAtTime(voice.gain*s.gain,now,.04);if(voice.pan)voice.pan.pan.setTargetAtTime(s.pan,now,.04);}
  }
});
(() => {
  const play=SoundEngine.prototype.play,unlock=SoundEngine.prototype.unlock,tick=SoundEngine.prototype.tickAmbient;
  SoundEngine.prototype.playSynth=play;
  SoundEngine.prototype.play=function(key,x=null,y=null,source=null,opts={}){if(key==='paraSom')return this.pararTag?.(opts?.tag);if(SOUND_SAMPLES[key])return this.playSample(key,x,y,source,opts);return play.call(this,key,x,y,source,opts);};
  SoundEngine.prototype.unlock=function(){const result=unlock.call(this);if(this.ctx&&!this.samplePreloaded){this.samplePreloaded=true;this.preloadSamples();}return result;};
  SoundEngine.prototype.tickAmbient=function(dt){this.tickSamples();const r=tick.call(this,dt);this.tickAmbienteV159?.(dt);return r;}; // V159: ambiente gravado em rodízio (sons-v159.js)
})();

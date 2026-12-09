'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.resolve(__dirname,'..'),source=fs.readFileSync(path.join(root,'jornada-vozes.js'),'utf8');
const param=()=>({value:0,setTargetAtTime(v){this.value=v}}),node=()=>({connect(){},disconnect(){this.disconnected=true},gain:param()});
const started=[],sources=[],requests=[];let delayed=null,fail=false;
const audio={state:'running',currentTime:0,createGain:node,createBufferSource(){const s={...node(),start(){started.push(this)},stop(){this.stopped=true}};sources.push(s);return s},decodeAudioData(bytes,ok){ok({duration:2})}};
const sound={ctx:audio,settings:{muted:false,sfx:.8,amb:.5},master:node(),bus:{sfx:node(),amb:node()}};
const scope={console,Map,Promise,sound,KingsVoice:{settings:{volume:.7},stop(){}},Ganchos:{camada(){}},SoundEngine:class{},fetch:async url=>{
 requests.push(url);if(fail)return {ok:false};if(delayed)return delayed.promise;return {ok:true,arrayBuffer:async()=>new ArrayBuffer(2)};
},addEventListener(){}};
vm.createContext(scope);vm.runInContext(source+';globalThis.voice=JornadaVoice;',scope);const voice=scope.voice;
(async()=>{
 assert.equal(voice.linhas.length,49);const files=new Set();
 for(const line of voice.linhas){assert(fs.existsSync(path.join(root,line.arquivo)),line.arquivo);assert(!files.has(line.arquivo));files.add(line.arquivo)}
 const line=voice.linhas[0];assert(await voice.say(line.quem,line.texto));assert(voice.speaking);assert.equal(started.length,1);assert.equal(sound.bus.sfx.gain.value,.8*.3);
 await voice.say('governante','Sem gravação');assert(sources[0].stopped);assert(!voice.speaking);assert.equal(sound.bus.sfx.gain.value,.8);
 const count=requests.length;await voice.say(line.quem,line.texto);assert.equal(requests.length,count,'decode/cache reused');
 const previous=sources.at(-1);await voice.say(voice.linhas[1].quem,voice.linhas[1].texto);assert(previous.stopped,'advancing stops previous voice');
 sound.settings.muted=true;voice.atualizarVolume();assert(!voice.speaking);const before=started.length;assert.equal(await voice.say(line.quem,line.texto),false);assert.equal(started.length,before);sound.settings.muted=false;
 delayed={};delayed.promise=new Promise(resolve=>delayed.resolve=resolve);
 const pending=voice.say(voice.linhas[2].quem,voice.linhas[2].texto);voice.stop();delayed.resolve({ok:true,arrayBuffer:async()=>new ArrayBuffer(2)});await pending;assert.equal(started.length,before,'late download cannot play after close/next');delayed=null;
 fail=true;assert.equal(await voice.say(voice.linhas[3].quem,voice.linhas[3].texto),false);assert(voice.erro);assert(!voice.speaking);fail=false;
 assert(await voice.say(voice.linhas[3].quem,voice.linhas[3].texto),'failed audio can retry');const last=sources.at(-1);last.onended();assert(!voice.speaking);assert(last.disconnected);assert.equal(sound.bus.amb.gain.value,.5);
 const novos=voice.linhas.filter(l=>l.arquivo.includes('etapa2-'));assert.equal(novos.length,23);
 assert.equal(novos.filter(l=>l.quem==='conselheiro').length,9);
 assert.equal(novos.filter(l=>l.quem==='aldeao').length,8);
 assert.equal(novos.filter(l=>l.quem==='artesao').length,6);
 const script=fs.readFileSync(path.join(root,'jornada-etapa2.js'),'utf8'),sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
 for(const l of novos){
  assert(script.includes(l.texto),'fala corresponde à cena: '+l.texto);
  assert(sw.includes('"'+l.arquivo+'"'),'áudio disponível offline');
  assert(await voice.say(l.quem,l.texto));assert.equal(requests.at(-1),l.arquivo,'personagem/texto toca o arquivo correto');
  sources.at(-1).onended();
 }
 const {boot}=require('./interface.cjs');const app=boot();
 app.run(`
 document.head={append(){}};
 const uiVoz=jornadaUI(), chamadas=[];
 JornadaVoice.say=(quem,texto)=>{chamadas.push([quem,texto]);return Promise.resolve(true)};
 JornadaVoice.stop=()=>chamadas.push(['parar']);
 uiVoz.fala('aldeao','Cheguei',()=>{});assert.deepEqual(chamadas[0],['aldeao','Cheguei']);
 uiVoz.escolha('governante','Escolha',[],()=>{});assert.deepEqual(chamadas[1],['governante','Escolha']);
 uiVoz.chamar('Por aqui!');assert.deepEqual(chamadas[2],['aldeao','Por aqui!']);
 uiVoz.fechar();assert.deepEqual(chamadas[3],['parar']);
 `);
 console.log('VOZES JORNADA: 49 arquivos / mapeamento / cache / avanço / sem gravação / mute / carregamento atrasado / erro e repetição / restauração do ambiente OK');
})().catch(e=>{console.error(e);process.exit(1)});

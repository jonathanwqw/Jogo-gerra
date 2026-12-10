'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{webcrypto,createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..'),source=n=>fs.readFileSync(path.join(root,n),'utf8');
const turn=()=>new Promise(ok=>setImmediate(ok));
async function until(fn){const end=Date.now()+3000;while(Date.now()<end){if(fn())return;await turn();}throw Error('Estado esperado não chegou.');}
// Modelo assíncrono do IndexedDB: requisições em fila e commit/rollback por transação.
function database(seed=[]){
 let data=new Map(seed.map(([k,v])=>[k,structuredClone(v)]));const log=[];let fail=null;
 const indexedDB={open(){const req={};setImmediate(()=>{req.result={close(){},transaction(store,mode){
  let snapshot=new Map([...data].map(([k,v])=>[k,structuredClone(v)])),pending=0,done=false;
  const tx={error:null};
  const request=(operation,key,value)=>{
   const r={};pending++;log.push({operation,key,mode});
   setImmediate(()=>{
    if(done)return;
    try{
     if(fail?.operation===operation&&fail.key===key){fail=null;throw Error('QuotaExceededError simulada');}
     if(operation==='get')r.result=structuredClone(snapshot.get(key));
     else if(operation==='getAllKeys')r.result=[...snapshot.keys()].sort();
     else if(operation==='count')r.result=key===undefined?snapshot.size:Number(snapshot.has(key));
     else if(operation==='delete'){assert.equal(mode,'readwrite');snapshot.delete(key);}
     else {assert.equal(mode,'readwrite');if(operation==='add'&&snapshot.has(key))throw Error('ConstraintError');snapshot.set(key,structuredClone(value));r.result=key;}
     r.onsuccess?.({target:r});pending--;
     setImmediate(()=>{if(!done&&pending===0){done=true;if(mode==='readwrite')data=snapshot;tx.oncomplete?.();}});
    }catch(error){done=true;tx.error=error;r.error=error;r.onerror?.({target:r});tx.onerror?.({target:tx});tx.onabort?.({target:tx});}
   });return r;
  };
  tx.objectStore=()=>({get:k=>request('get',k),getAllKeys:()=>request('getAllKeys'),count:k=>request('count',k),put:(v,k)=>request('put',k,v),add:(v,k)=>request('add',k,v),delete:k=>request('delete',k)});
  return tx;
 }};req.onsuccess?.();});return req;}};
 return {indexedDB,log,get data(){return data;},failNext(operation,key){fail={operation,key};}};
}
function saved(versao='V186',quando=100){return {meta:{versao,quando,tempo:40},nos:[{t:'o',c:null,p:{hall:{$r:1},time:40,workers:{$r:2},units:{$r:3}}},{t:'o',c:null,p:{level:1,hp:100,x:1,y:1}},{t:'a',c:null,v:[]},{t:'a',c:null,v:[]}]};}
function saveContext(db,extra={}){
 const ctx=vm.createContext({console:{warn(){},error(){}},performance:{now:()=>1},indexedDB:db.indexedDB,setTimeout:fn=>setImmediate(fn),clearTimeout:clearImmediate,...extra});
 vm.runInContext('let village={hall:{level:1,hp:100,x:1,y:1},time:0,workers:[],units:[]};',ctx);
 vm.runInContext(source('salvar.js'),ctx,{filename:'salvar.js'});
 return ctx;
}
const run=(ctx,s)=>vm.runInContext(s,ctx);
test('save antigo: sem limpeza, aviso de versão e carregamento recusado sem mudar o mundo',async()=>{
 const original=saved(),other=saved('V180');const db=database([['continuar',original],['legado',other]]),ctx=saveContext(db,{document:{}});
 await run(ctx,'Salvar.limparVersoesAntigas()');const info=await run(ctx,'Salvar.info()');assert.equal(info.versao,'V186');assert.equal(info.compativel,false);assert.equal(info.versaoAtual,'V186');
 assert.equal(await run(ctx,'Salvar.carregar()'),false);assert.equal(run(ctx,'village.time'),0);
 assert.deepEqual(db.data.get('continuar'),original);assert.deepEqual(db.data.get('legado'),other);assert.equal(db.log.some(x=>['delete','put','add'].includes(x.operation)),false);
});
test('save novo: arquiva o incompatível e não sobrescreve arquivo de mesma data',async()=>{
 const original=saved(),existing=saved('V186',99),db=database([['continuar',original],['arquivo:V186:100:0',existing]]),ctx=saveContext(db);
 assert.ok(await run(ctx,'Salvar.salvar("manual")'));
 assert.deepEqual(db.data.get('arquivo:V186:100:0'),existing);assert.deepEqual(db.data.get('arquivo:V186:100:1'),original);assert.equal(db.data.get('continuar').meta.versao,'V187');
 assert.equal((await run(ctx,'Salvar.info()')).compativel,true);assert.equal(db.log.some(x=>x.operation==='delete'),false);
 const writes=db.log.filter(x=>['put','add'].includes(x.operation));assert.equal(writes.length,2);assert.equal(writes.every(x=>x.mode==='readwrite'),true);
});
test('falha de gravação: transação reverte e preserva o save anterior; nova tentativa funciona',async()=>{
 for(const operation of ['add','put']){
  const original=saved('V187'),db=database([['continuar',original]]),ctx=saveContext(db);
  run(ctx,'Salvar.novaPartida()');db.failNext(operation,operation==='put'?'continuar':'arquivo:V187:100:0');
  assert.equal(await run(ctx,'Salvar.salvar()'),false);assert.deepEqual([...db.data],[['continuar',original]]);
  assert.ok(await run(ctx,'Salvar.salvar()'));assert.deepEqual(db.data.get('arquivo:V187:100:0'),original);
 }
});
test('partida da versão atual continua; novo jogo preserva a anterior e autosaves não multiplicam arquivos',async()=>{
 const db=database([['continuar',saved('V187')]]),ctx=saveContext(db);
 assert.equal((await run(ctx,'Salvar.info()')).compativel,true);assert.ok(await run(ctx,'Salvar.carregar()'));assert.equal(run(ctx,'village.time'),40);
 run(ctx,'Salvar.novaPartida();village.time=0');assert.ok(await run(ctx,'Salvar.salvar()'));const archived=[...db.data.keys()].filter(k=>k.startsWith('arquivo:'));assert.equal(archived.length,1);assert.equal(db.data.get(archived[0]).meta.tempo,40);
 run(ctx,'village.time=120');assert.ok(await run(ctx,'Salvar.salvar("auto")'));assert.equal([...db.data.keys()].filter(k=>k.startsWith('arquivo:')).length,1);assert.equal(db.data.get('continuar').meta.tempo,120);
});
test('save de chave antiga também aparece como incompatível e permanece intacto',async()=>{
 const old=saved('V170',10),recent=saved('V180',20),db=database([['save-v170',old],['save-v180',recent]]),ctx=saveContext(db);
 const info=await run(ctx,'Salvar.info()');assert.equal(info.versao,'V180');assert.equal(info.compativel,false);assert.equal(info.chave,'save-v180');assert.ok(await run(ctx,'Salvar.salvar()'));
 assert.deepEqual(db.data.get('save-v170'),old);assert.deepEqual(db.data.get('save-v180'),recent);
});
function menuDom(){
 const elements=new Map();
 function element(){const children=new Map();return {style:{},dataset:{},hidden:false,innerHTML:'',classList:{toggle(){},add(){},remove(){}},listeners:{},appendChild(e){if(e.id)elements.set(e.id,e);},addEventListener(k,fn){this.listeners[k]=fn;},setAttribute(){},querySelector(s){if(s==='[autofocus]')return null;if(!children.has(s))children.set(s,element());return children.get(s);},getContext(){return null;}};}
 const head=element(),body=element();return {document:{head,body,createElement:element,getElementById:id=>elements.get(id)||null,querySelector:()=>null},get menu(){return elements.get('menu-inicial');},get panel(){return this.menu?.querySelector('#mi-painel');}};
}
test('menu real: mostra o aviso, escapa texto e não oferece continuar save de outra versão',async()=>{
 const db=database([['continuar',saved('V186<script>')]]),dom=menuDom(),ctx=saveContext(db,{document:dom.document,innerWidth:800,innerHeight:600,addEventListener(){}});
 vm.runInContext(source('menu.js'),ctx,{filename:'menu.js'});run(ctx,'MenuInicial.abrir()');await until(()=>dom.panel?.innerHTML.includes('O save foi preservado'));
 assert.match(dom.panel.innerHTML,/não pode ser continuada/);assert.match(dom.panel.innerHTML,/V186&lt;script&gt;/);assert.doesNotMatch(dom.panel.innerHTML,/data-mi="continuar"/);
 const click=id=>dom.menu.listeners.click({target:{closest:()=>({dataset:{mi:id},disabled:false})}});
 click('continuar');await turn();assert.equal(run(ctx,'village.time'),0);
 click('novo');await until(()=>dom.panel.innerHTML.includes('data-mi="novo-sim"'));assert.match(dom.panel.innerHTML,/será preservado/);assert.doesNotMatch(dom.panel.innerHTML,/será apagado/);
 click('novo-sim');await until(()=>!run(ctx,'MenuInicial.aberto'));assert.equal(db.log.some(x=>x.operation==='delete'),false);assert.equal(db.data.get('continuar').meta.versao,'V186<script>');
});
function workerFixture({badAudio=null,quota=false,active=false}={}){
 const scope='https://jogo.test/aldeia/',handlers=new Map(),stores=new Map(),fetched=[];let online=true,ativacoes=0;
 const key=input=>typeof input==='string'?input:input.url;
 const makeCache=()=>{const map=new Map();return {map,async match(url){return map.get(key(url))?.clone();},async put(url,res){if(quota&&key(url).endsWith('.mp3'))throw Error('QuotaExceededError');map.set(key(url),res.clone());}};};
 const caches={async open(name){if(!stores.has(name))stores.set(name,makeCache());return stores.get(name);},async match(url){for(const c of stores.values()){const r=await c.match(url);if(r)return r;}},async delete(name){return stores.delete(name);},async keys(){return [...stores.keys()];}};
 const fetch=async input=>{if(!online)throw Error('Sem rede');const url=new URL(key(input),scope);fetched.push(url.href);const name=url.pathname.slice('/aldeia/'.length)||'index.html';if(name===badAudio)return new Response('audio corrompido');const file=path.join(root,name);if(!fs.existsSync(file))return new Response('ausente',{status:404});return new Response(fs.readFileSync(file),{headers:{'Content-Type':name.endsWith('.mp3')?'audio/mpeg':name.endsWith('.ogg')?'audio/ogg':'application/octet-stream'}});};
 const ctx=vm.createContext({URL,Response,Request,crypto:webcrypto,caches,fetch,self:{registration:{scope,active},location:{origin:'https://jogo.test'},addEventListener:(k,fn)=>handlers.set(k,fn),skipWaiting(){ativacoes++;}}});
 vm.runInContext(source('sw.js'),ctx,{filename:'sw.js'});
 const install=()=>{let promise;handlers.get('install')({waitUntil:p=>promise=p});return promise;};
 const offlineFetch=async (name,mode)=>{let response;const request=new Request(new URL(name,scope));if(mode)Object.defineProperty(request,'mode',{value:mode});handlers.get('fetch')({request,respondWith:p=>response=p});if(!response)throw Error('Áudio não interceptado: '+name);return response;};
 return {ctx,caches,stores,fetched,scope,install,offlineFetch,get ativacoes(){return ativacoes;},offline(){online=false;},version:run(ctx,'VERSAO'),files:Array.from(run(ctx,'ARQUIVOS')),activate:()=>{let p;handlers.get('activate')({waitUntil:x=>p=x});return p;}};
}
const audios=JSON.parse(source('resource-manifest.json')).filter(r=>/\.(ogg|mp3)$/.test(r.path));
function digest(bytes){return createHash('sha256').update(bytes).digest('hex').slice(0,16);}
test('cache offline: todos os OGG/MP3 entram, hashes conferem e cache antigo só sai na ativação',async()=>{
 const w=workerFixture(),old=await w.caches.open('aldeia-cache-anterior'),reuse=audios.find(r=>r.path.endsWith('.ogg'));
 await old.put(w.scope+reuse.path,new Response(fs.readFileSync(path.join(root,reuse.path))));
 for(const a of audios)assert.equal(w.files.includes(a.path),true,a.path);assert.equal(new Set(w.files).size,w.files.length);
 assert.equal(audios.filter(r=>r.path.endsWith('.ogg')).length,186);assert.equal(audios.filter(r=>r.path.endsWith('.mp3')).length,186);
 await w.install();assert.equal(w.stores.has('aldeia-cache-anterior'),true);assert.equal(w.fetched.includes(w.scope+reuse.path),false);
 const count=w.fetched.length;w.offline();
 for(const a of audios){const response=await w.offlineFetch(a.path+'?teste=offline');assert.equal(response.status,200);assert.equal(digest(Buffer.from(await response.arrayBuffer())),a.version,a.path);}
 assert.equal(w.fetched.length,count);await w.activate();assert.equal(w.stores.has('aldeia-cache-anterior'),false);assert.equal(w.stores.has(w.version),true);
});
test('iPhone/Safari: troca para MP3 e recebe o áudio do cache sem rede',async()=>{
 const w=workerFixture();await w.install();w.offline();
 const ctx=vm.createContext({navigator:{userAgent:'iPhone Safari',platform:'iPhone',maxTouchPoints:1},document:{createElement:()=>({canPlayType:()=>''})},window:{fetch:name=>w.offlineFetch(name)}});
 vm.runInContext(source('audio-formato.js'),ctx);
 assert.equal(run(ctx,'AudioFormato.usaMp3'),true);const response=await run(ctx,'window.fetch("sons/audio_032.ogg?voz=1")');
 assert.equal(response.headers.get('Content-Type'),'audio/mpeg');assert.equal(digest(Buffer.from(await response.arrayBuffer())),audios.find(a=>a.path==='sons/audio_032.mp3').version);
});
test('MP3 corrompido ou quota excedida: instalação falha e cache anterior permanece',async()=>{
 for(const options of [{badAudio:audios.find(r=>r.path.endsWith('.mp3')).path},{quota:true}]){
  const w=workerFixture(options),old=await w.caches.open('aldeia-cache-anterior');await old.put(w.scope+'index.html',new Response('versão anterior'));
  await assert.rejects(w.install());assert.equal(w.stores.has(w.version),false);assert.equal(await (await old.match(w.scope+'index.html')).text(),'versão anterior');
 }
});

test('save sem metadados também é preservado e não pode ser continuado',async()=>{
 const original={dadosLegados:[1,2,3]},db=database([['continuar',original]]),ctx=saveContext(db);
 assert.equal((await run(ctx,'Salvar.info()')).compativel,false);assert.equal(await run(ctx,'Salvar.carregar()'),false);
 assert.ok(await run(ctx,'Salvar.salvar()'));assert.deepEqual(db.data.get('arquivo:desconhecida:0:0'),original);
});
test('menu da versão atual mantém Continuar e carrega o save compatível',async()=>{
 const db=database([['continuar',saved('V187')]]),dom=menuDom(),ctx=saveContext(db,{document:dom.document,innerWidth:800,innerHeight:600,addEventListener(){}});
 vm.runInContext(source('menu.js'),ctx);run(ctx,'MenuInicial.abrir()');await until(()=>dom.panel?.innerHTML.includes('data-mi="continuar"'));
 assert.doesNotMatch(dom.panel.innerHTML,/não pode ser continuada/);
 dom.menu.listeners.click({target:{closest:()=>({dataset:{mi:'continuar'},disabled:false})}});await until(()=>!run(ctx,'MenuInicial.aberto'));
 assert.equal(run(ctx,'village.time'),40);assert.equal(db.log.some(x=>['delete','put','add'].includes(x.operation)),false);
});

test('cache incompleto: recupera pela rede, valida o arquivo e preserva a URL da sala', async () => {
 const w=workerFixture();await w.install();
 const cache=w.stores.get(w.version),path='aldeia.js';
 cache.map.delete(w.scope+path);
 const script=await w.offlineFetch(path);
 assert.equal(script.status,200);assert.equal(await script.text(),source(path));
 assert.ok(await cache.match(w.scope+path));
 cache.map.delete(w.scope);
 const room='?semente=42&sala=TEST&eu=2';
 assert.equal((await w.offlineFetch(room,'navigate')).status,200);
 assert.equal(w.fetched.at(-1),w.scope+room);
 cache.map.delete(w.scope);
 w.offline();
 const page=await w.offlineFetch(room,'navigate');
 assert.match(await page.text(),/Reconectando ao Aldeia CC/);
});
test('instalação verificada substitui automaticamente só o cache anterior inutilizável',async()=>{
 const quebrado=workerFixture({active:true});await quebrado.caches.open('aldeia-anterior');
 await quebrado.install();assert.equal(quebrado.ativacoes,1);
 const saudavel=workerFixture({active:true}),old=await saudavel.caches.open('aldeia-anterior');
 await old.put(saudavel.scope,new Response(source('index.html')));
 await old.put(saudavel.scope+'aldeia.js',new Response(source('aldeia.js')));
 await saudavel.install();assert.equal(saudavel.ativacoes,0);
});

'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),http=require('node:http'),os=require('node:os'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const {criarServidorLocal}=require('../iniciar.cjs');
const protocol=require('../protocolo-rede.js');
function context(){
 const ctx=vm.createContext({console,performance:{now:()=>0},setTimeout:()=>0,clearTimeout(){},setInterval:()=>0,clearInterval(){},check:assert});
 for(const name of ['ganchos.js','mundo.js','combate.js','economia.js','ia.js','protocolo-rede.js','lockstep.js'])vm.runInContext(fs.readFileSync(path.join(root,name),'utf8'),ctx,{filename:name});
 vm.runInContext('function curralLevel(b){return b.pecLevel||1;} const PROFESSIONS={mineiro:{}}; const POCOES={tipos:{cura:{}}}; const ALQUIMIA={materiais:{casca:{}}};',ctx);
 vm.runInContext(fs.readFileSync(path.join(root,'multijogador.js'),'utf8'),ctx,{filename:'multijogador.js'});
 vm.runInContext(`
 const calls=[];
 const make=(team)=>Object.assign(Object.create(Village.prototype),{team,time:0,stock:{comida:1000,madeira:1000,ouro:1000,pedra:1000},hall:{level:1,hp:100,queue:0,training:0,x:1,y:1},workers:[],buildings:[],units:[],squads:[],patrols:[],nodes:new Map(),sheep:[],boats:[],fishSchools:[],sound(){},onMessage(){}});
 const world=make('jogador'); world.rival=make('rival');
 world.units=[{id:1,team:'jogador',hp:10},{id:2,team:'rival',hp:10},{id:3,team:'jogador',hp:10}];
 world.rival.units=world.units;
 world.workers=[{id:1,hp:10}];world.rival.workers=[{id:1,hp:10}];
 world.buildings=[{id:1,kind:'quartel',done:true,hp:100,size:3,x:5,y:5,queue:[]},{id:2,kind:'curral',done:true,hp:100,pecLevel:2},{id:3,kind:'fazenda',done:true,hp:100}];
 world.rival.buildings=[{id:1,kind:'quartel',done:true,hp:100,size:3,x:25,y:25,queue:[]},{id:2,kind:'curral',done:true,hp:100,pecLevel:2}];
 world.squads=[{id:1,members:[world.units[0]]},{id:2,members:[world.units[1]]}];
 world.patrols=[{id:1,members:new Set([world.units[0]]),points:[[1,1],[2,2]]}];
 world.rival.patrols=[{id:1,members:new Set([world.units[1]]),points:[[1,1],[2,2]]}];
 world.fishSchools=[{id:1,x:4,y:4,amount:100}];world.boats=[{id:1,team:'jogador',hp:10},{id:2,team:'rival',hp:10,owner:world.rival}];
 world.nodes.set(indexOfTile(2,3),{type:'madeira',x:2,y:3,amount:100});world.sheep=[{id:1,hp:7}];
 for(const owner of [world,world.rival]) for(const method of ['orderMove','moveSquad','attackWith','stopSquad','setStance','startPatrol','leavePatrol','addPatrolPoint','move','walk','gather','hunt','sendToBuild','sendToHall','clear','assignFarm','assignAlchemy','orderFishing','returnFishingBoat','autoFish','routeBoat','placeBuilding','placeWall']) owner[method]=function(...args){calls.push({owner:this.team,method,args});return true;};
 const cmd=(m,a,j=1)=>Lockstep.aplicar(world,{t:'chamar',j,m,a});
 `,ctx);
 return ctx;
}
test('PvP: unidade individual, grupo, aldeão e construção só obedecem ao dono',()=>{
 const c=context();vm.runInContext(`
 check.equal(cmd('orderMove',[{$u:1},12,13],2),false);check.equal(calls.length,0);
 check.equal(cmd('orderMove',[{$u:1},12,13],1),true);
 check.equal(cmd('orderMove',[{$u:2},12,13],2),true);
 check.equal(cmd('moveSquad',[{$sm:[1,2]},12,13],1),false);
 check.equal(cmd('moveSquad',[{$sm:[1,999]},12,13],1),false);
 check.equal(cmd('moveSquad',[{$s:2},12,13],1),false);
 check.equal(cmd('moveSquad',[{$sm:[1,3]},12,13],1),true);
 check.equal(cmd('moveSquad',[{$s:2},12,13],2),true);
 check.equal(cmd('move',[{$rw:1},12,13],1),false);
 check.equal(cmd('move',[{$rw:1},12,13],2),true);
 check.equal(cmd('sendToBuild',[{$w:1},{$rb:1}],1),false);
 check.equal(cmd('sendToBuild',[{$w:1},{$b:1}],1),true);
 check.equal(cmd('sendToBuild',[{$rw:1},{$rb:1}],2),true);
 check.equal(cmd('definirEncontro',[{$rb:1},{$o2:{x:10,y:10}}],1),false);
 check.equal(cmd('definirEncontro',[{$rb:1},{$o2:{x:10,y:10}}],2),true);
 check.equal(cmd('orderMove',[{$u:1},-1,13]),false);
 check.equal(cmd('orderMove',[{$u:1},Infinity,13]),false);
 check.equal(cmd('orderMove',[{$u:999},12,13]),false);
 world.units[0].dead=true;check.equal(cmd('orderMove',[{$u:1},12,13]),false);
 `,c);
});
test('PvP: custos oficiais de aldeões, tropas e evolução do curral',()=>{
 const c=context();vm.runInContext(`
 const before=JSON.stringify(world.stock);
 check.equal(cmd('train',[{$o2:{account:{$o2:{comida:99999}},cost:{$o2:{comida:0}}}}]),false);
 check.equal(cmd('trainSquad',[{$b:1},'espadachins',{$o2:{account:{$o2:{comida:99999,ouro:99999}}}}]),false);
 check.equal(JSON.stringify(world.stock),before);check.equal(world.buildings[0].queue.length,0);
 check.equal(cmd('trainSquad',[{$b:1},'espadachins']),true);
 check.equal(world.stock.comida,700);check.equal(world.stock.ouro,900);check.equal(world.buildings[0].queue[0],'espadachins');
 check.equal(cmd('trainSquad',[{$b:1},'espadachins'],2),false);
 check.equal(cmd('trainSquad',[{$rb:1},'espadachins'],2),true);check.equal(world.rival.stock.comida,700);check.equal(world.stock.comida,700);
 check.equal(cmd('train',[]),true);check.equal(world.stock.comida,650);check.equal(world.hall.queue,1);
 check.equal(cmd('train',[],2),true);check.equal(world.rival.stock.comida,650);
 check.equal(cmd('evoluirCurral',[{$b:2},{$o2:{madeira:0}},0]),true);
 check.equal(world.stock.madeira,880);check.equal(world.buildings[1].pecUpgrade,60);
 check.equal(cmd('evoluirCurral',[{$b:2},{$o2:{madeira:0}},0]),true);check.equal(world.stock.madeira,880);
 check.equal(cmd('evoluirCurral',[{$rb:2}],1),false);
 world.rival.stock.madeira=0;cmd('evoluirCurral',[{$rb:2}],2);check.equal(world.rival.buildings[1].pecUpgrade,undefined);
 // Rotas internas de financiamento continuam presentes para a IA no solo.
 const account={comida:1000,ouro:1000};world.trainSquad(world.buildings[0],'espadachins',{account});check.equal(account.comida,700);check.equal(world.stock.comida,650);
 `,c);
});
test('PvP: rotas antigas desativadas na rede e preservadas no solo',()=>{
 const c=context();vm.runInContext(`
 for(const t of ['treinarAldeao','melhorarCentro','coletar','andar','construir','ajudarObra','treinarTropa','moverTropa','atacar','pararTropa','__proto__'])check.equal(Lockstep.aplicar(world,{t,j:2}),false);
 check.equal(world.hall.queue,0);check.equal(Lockstep.aplicar(world,{t:'treinarAldeao'}),true);check.equal(world.hall.queue,1);
 `,c);
});
test('PvP: alvos inimigos válidos, pesca e rondas continuam disponíveis',()=>{
 const c=context();vm.runInContext(`
 check.equal(cmd('attackWith',[{$sm:[1]},{$u:2}],1),true);
 check.equal(cmd('attackWith',[{$sm:[1]},{$u:3}],1),false);
 check.equal(cmd('orderFishing',[{$bt:1},{$f:[4,4]}],1),true);
 check.equal(cmd('orderFishing',[{$bt:1},{$f:[4,4]}],2),false);
 check.equal(cmd('orderFishing',[{$bt:2},{$f:[4,4]}],2),true);
 check.equal(cmd('addPatrolPoint',[{$p:1,lado:'J'},{$l:[4,4]}],1),true);
 check.equal(cmd('addPatrolPoint',[{$p:1,lado:'J'},{$l:[4,4]}],2),false);
 check.equal(cmd('addPatrolPoint',[{$p:1,lado:'R'},{$l:[4,4]}],2),true);
 check.equal(cmd('gather',[{$w:1},{$n:[2,3]}]),true);
 check.equal(cmd('gather',[{$w:1},{$n:[99,99]}]),false);
 check.deepEqual(Multijogador.ref(world,world.fishSchools[0]),{$f:[4,4]});
 `,c);
});
test('contrato: método arbitrário, objetos falsos e argumentos internos rejeitados',()=>{
 for(const o of [null,{},[],{t:'chamar',m:'__proto__',a:[]},{t:'chamar',m:'pay',a:[{ouro:-999}]},{t:'chamar',m:'orderMove',a:[{$o2:{id:1,team:'jogador'}},1,2]},{t:'chamar',m:'moveSquad',a:[{$sm:[1,1]},1,2]},{t:'chamar',m:'upgrade',a:[{$o2:{cost:0}}]},{t:'chamar',m:'train',a:[],extra:true}])assert.equal(protocol.validar(o),false,JSON.stringify(o));
 const c=context();assert.equal(vm.runInContext('Multijogador.METODOS.every(m=>ProtocoloRede.metodos.includes(m))',c),true);
});
function request(port,url,headers={},method='GET'){
 return new Promise((ok,no)=>{const req=http.request({host:'127.0.0.1',port,path:url,method,headers},res=>{const data=[];res.on('data',b=>data.push(b));res.on('end',()=>ok({status:res.statusCode,headers:res.headers,body:Buffer.concat(data)}));});req.on('error',no);req.end();});
}
test('iniciador: HTTP real, mídia, cache, intervalos e porta ocupada',async()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'aldeia-http-'));
 const server=criarServidorLocal({root,port:0,mediaDir:temp,log(){}}),port=await server.ouvir();
 try{
  const html=await request(port,'/');assert.equal(html.status,200);assert.match(html.body.toString(),/aldeia\.js/);
  assert.equal((await request(port,'/protocolo-rede.js')).status,200);
  const mp3=JSON.parse(fs.readFileSync(path.join(root,'resource-manifest.json'))).find(r=>r.path.endsWith('.mp3')).path;
  const full=await request(port,'/'+mp3);assert.equal(full.status,200);assert.equal(full.headers['content-type'],'audio/mpeg');
  const partial=await request(port,'/'+mp3,{Range:'bytes=2-9','Accept-Encoding':'gzip'});assert.equal(partial.status,206);assert.deepEqual(partial.body,full.body.subarray(2,10));
  assert.equal((await request(port,'/'+mp3,{Range:'bytes=999999999-'})).status,416);
  assert.equal((await request(port,'/',{'If-None-Match':html.headers.etag})).status,304);
  assert.equal((await request(port,'/',{},'HEAD')).body.length,0);assert.equal((await request(port,'/',{},'POST')).status,405);
  assert.equal((await request(port,'/servidor/servidor.js')).status,404);
  const compressed=await request(port,'/aldeia.js',{'Accept-Encoding':'gzip'});assert.equal(compressed.headers['content-encoding'],'gzip');
  assert.equal((await request(port,'/aldeia.js',{'Accept-Encoding':'gzip;q=0'})).headers['content-encoding'],undefined);
  const other=criarServidorLocal({root,port,mediaDir:temp,log(){}});await assert.rejects(other.ouvir(),{code:'EADDRINUSE'});
 }finally{await server.fechar();fs.rmSync(temp,{recursive:true,force:true});}
});
test('manifesto e catálogo correspondem aos arquivos entregues',()=>{
 const rows=require('../servidor/catalogo.cjs').lerCatalogo(root);assert.equal(rows.some(r=>r.path==='protocolo-rede.js'),true);
 for(const row of rows)assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,row.path))).digest('hex').slice(0,16),row.version,row.path);
 const c=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(root,'resource-catalog.js'),'utf8'),c);
 assert.equal(vm.runInContext('typeof ResourceCatalog',c),'object');
});
function socketLibrary(){
 try{return require('../servidor/node_modules/ws');}catch{}
 if(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES){const b=require(path.join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES,'playwright-core/lib/utilsBundle.js'));return {WebSocketServer:b.wsServer,WebSocket:b.ws};}
 return null;
}
test('servidor: duas conexões WebSocket reais; autor carimbado e entrada adulterada bloqueada',{skip:!socketLibrary()&&'Execute npm ci dentro de servidor/ para testar o WebSocket.'},async()=>{
 const ws=socketLibrary(),mod={exports:{}},nativeRequire=require('node:module').createRequire(path.join(root,'servidor/servidor.js'));
 const ctx=vm.createContext({console,process,Buffer,URL,__dirname:path.join(root,'servidor'),module:mod,require:n=>n==='ws'?ws:nativeRequire(n),setInterval,clearInterval,setTimeout,clearTimeout});
 vm.runInContext(fs.readFileSync(path.join(root,'servidor/servidor.js'),'utf8'),ctx);
 const server=mod.exports.criarServidor({porta:0,registrar(){},versao:'V187'}),port=await server.ouvir();
 const clients=[];
 async function connect(){
  const socket=new ws.WebSocket('ws://127.0.0.1:'+port+'/ws');clients.push(socket);
  const inbox=[];socket.on('message',b=>inbox.push(JSON.parse(b)));
  await new Promise((ok,no)=>{socket.once('open',ok);socket.once('error',no);});
  return {send:m=>socket.send(JSON.stringify(m)),wait:async predicate=>{
   const end=Date.now()+3000;
   while(Date.now()<end){const i=inbox.findIndex(predicate);if(i>=0)return inbox.splice(i,1)[0];await new Promise(ok=>setTimeout(ok,5));}throw Error('Resposta WebSocket não chegou.');
  }};
 }
 try{
  const one=await connect();one.send({t:'criar',nome:'Um'});const initial=await one.wait(m=>m.t==='sala');
  const two=await connect();two.send({t:'entrar',codigo:initial.codigo,nome:'Dois'});await two.wait(m=>m.t==='sala');
  one.send({t:'pronto'});two.send({t:'pronto'});await one.wait(m=>m.t==='comecar');await two.wait(m=>m.t==='comecar');
  const room=server.salas.get(initial.codigo);
  for(const order of [{t:'treinarAldeao',j:2},{t:'chamar',m:'train',a:[{$o2:{account:{$o2:{comida:1e6}}}}]},{t:'chamar',m:'trainSquad',a:[{$b:1},'espadachins',{$o2:{account:{$o2:{comida:1e6,ouro:1e6}},cost:{$o2:{comida:0}}}}]},{t:'chamar',m:'pay',a:[]}])one.send({t:'ordem',ordem:order});
  one.send({t:'ping',hora:1});await one.wait(m=>m.t==='pong'&&m.hora===1);assert.equal(room.pendentes.length,0);
  one.send({t:'ordem',ordem:{t:'chamar',m:'train',a:[],j:2}});two.send({t:'ordem',ordem:{t:'chamar',m:'train',a:[],j:1}});
  one.send({t:'ping',hora:2});two.send({t:'ping',hora:2});await one.wait(m=>m.t==='pong'&&m.hora===2);await two.wait(m=>m.t==='pong'&&m.hora===2);
  assert.equal(room.pendentes.length,2);assert.deepEqual(Array.from(room.pendentes,o=>o.j).sort(),[1,2]);
  assert.equal(room.pendentes.every(o=>o.t==='chamar'&&o.m==='train'),true);
 }finally{for(const client of clients)client.terminate();await server.fechar();}
});
test('iniciador funciona numa instalação sem a pasta testes/',async()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'aldeia-sem-testes-'));
 const {spawn}=require('node:child_process');let child;
 try{
  fs.cpSync(root,path.join(temp,'jogo'),{recursive:true,filter:file=>!['testes','ferramentas'].includes(path.relative(root,file).split(path.sep)[0])});
  assert.equal(fs.existsSync(path.join(temp,'jogo/testes')),false);
  child=spawn(process.execPath,['iniciar.cjs'],{cwd:path.join(temp,'jogo'),env:{...process.env,PORT:'0',MEDIA_CACHE_DIR:path.join(temp,'cache')},stdio:['ignore','pipe','pipe']});
  const port=await new Promise((ok,no)=>{let output='';const timer=setTimeout(()=>no(Error('Iniciador não respondeu.')),10000);child.stdout.on('data',b=>{output+=b;const m=/http:\/\/127\.0\.0\.1:(\d+)/.exec(output);if(m){clearTimeout(timer);ok(Number(m[1]));}});child.stderr.on('data',b=>{clearTimeout(timer);no(Error(String(b)));});child.once('exit',code=>{clearTimeout(timer);no(Error('Servidor saiu: '+code));});});
  assert.equal((await request(port,'/')).status,200);
 }finally{if(child&&!child.killed){const done=new Promise(ok=>child.once('exit',ok));child.kill();await done;}fs.rmSync(temp,{recursive:true,force:true});}
});

'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),{EventEmitter}=require('node:events');
const root=path.resolve(__dirname,'..');
const source=n=>fs.readFileSync(path.join(root,n),'utf8');
function simulation(extra={}){
 const ctx=vm.createContext({console,performance:{now:()=>0},setTimeout:()=>0,clearTimeout(){},setInterval:()=>0,clearInterval(){},URLSearchParams,URL,check:assert,...extra});
 vm.runInContext(source('lockstep.js'),ctx,{filename:'lockstep.js'});
 vm.runInContext(`
 const POCOES={tipos:{cura:{},furia:{}},inicialTeste:0}; const ALQUIMIA={materiais:{casca:{},ervas:{}}};
 const base=()=>({time:0,stock:{ouro:100,madeira:100},hall:{level:1,hp:100,queue:0,training:0,progress:0},workers:[],buildings:[],units:[],nodes:new Map(),sheep:[],squads:[],update(dt){this.time+=dt;}});
 const world=base();world.rival=base();world.rival.world=world;
 world.nodes.set(1,{x:1,y:0,type:'madeira',amount:100});world.nodes.set(2,{x:2,y:0,type:'madeira',amount:200});
 world.units=[{id:1,type:'espadachim',team:'jogador',x:1,y:1,hp:10,cooldown:1,anim:0,route:[[2,2]],target:null,order:{kind:'move'}},{id:2,type:'espadachim',team:'rival',x:6,y:6,hp:10,cooldown:1,route:[]}];
 world.units[0].target=world.units[1];world.rival.units=world.units;
 world.workers=[{id:1,x:3,y:3,hp:10,state:'andando',route:[[4,4]],target:world.nodes.get(1),cargo:0}];
 world.buildings=[{id:1,kind:'quartel',done:true,hp:100,queue:['espadachins'],training:1}];
 world.squads=[{id:1,members:[world.units[0]],_cuboPronto:2}];world.units[0].squad=world.squads[0];
 Lockstep.ativar(1234);
 `,ctx);
 return ctx;
}
test('resumo: sorteio, alvo, rota, recarga e recurso individual não se confundem',()=>{
 for(const mutation of [
  'Lockstep.executar(()=>Math.random())',
  'world.units[0].target=null',
  'world.units[0].route[0][0]=30',
  'world.units[0].cooldown=.9',
  'world.units[0].anim=.25',
  'world.units[0].order.kind="attack"',
  'world.workers[0].route[0][1]=50',
  'world.workers[0].target=world.nodes.get(2)',
  'world.nodes.get(1).amount-=10;world.nodes.get(2).amount+=10',
  'world.buildings[0].queue[0]="lanceiros"',
  'world.squads[0]._cuboPronto=9',
  'world.units[0]._poison=10',
  'world.nodes.get(1).alchemyRemaining={casca:20}',
  'world.rival.stock.ouro=99'
 ]){const c=simulation();vm.runInContext('const before=Lockstep.hash(world);'+mutation+';check.notEqual(Lockstep.hash(world),before);',c,{filename:mutation});}
});
test('resumo: câmera, efeitos visuais e fila de comemorações não geram falsa divergência',()=>{
 const c=simulation();vm.runInContext(`
 world.missoes={ativas:[],nivel:{},seq:0,fila:[]};const before=Lockstep.hash(world),randomBefore=Lockstep.sorteEstado();
 world.camera={x:500,y:500};world.effects=[{texto:'+10',t:90}];world.fx=[{kind:'dust'}];world.sfx=['qualquer som'];
 world.units[0].face=-1;world.units[0].step=99;world.units[0]._hpShown=9;world.units[0].renderSprite={canvas:{}};
 world.missoes.fila.push({comemoracao:'local'});world.nodes.get(1).renderSerial=999;
 world.potions={cura:0,furia:0};world.rival.potions={cura:0,furia:0};world.ingredients={casca:0,ervas:0};
 world.stock={madeira:100,ouro:100};
 Object.defineProperty(world.rival,'rival',{get(){throw Error('Não consultar a perspectiva da tela');}});
 check.equal(Lockstep.hash(world),before);check.equal(Lockstep.sorteEstado(),randomBefore);
 check.equal(Lockstep.HASH_SCHEMA,2);check.match(before,/^ls2:[a-f0-9]{16}$/);
 `,c);
});
test('resumo: projéteis, poções, navegação, barcos e vínculos por identidade',()=>{
 const c=simulation();vm.runInContext(`
 const changed=fn=>{const before=Lockstep.hash(world);fn();check.notEqual(Lockstep.hash(world),before);};
 changed(()=>world.projectiles=[{kind:'arrow',target:world.units[1],shooter:world.units[0],damage:3,t:0,dur:.5}]);
 changed(()=>world.projectiles[0].damage=4);
 changed(()=>world.potionZones=[{kind:'cura',nextPulse:2,start:1,end:10}]);changed(()=>world.potionZones[0].nextPulse=3);
 changed(()=>world.whirls=[{id:1,x:1,y:1,energia:3,alvo:world.buildings[0]}]);
 changed(()=>world.boats=[{id:1,team:'jogador',x:5,y:5,state:'voltando',cargo:20,route:[[6,6]]}]);
 changed(()=>world.fishSchools=[{id:1,x:8,y:8,amount:100}]);changed(()=>world.fishSchools[0].amount=99);
 changed(()=>world.navigation={clock:1,serial:1,urgentRun:0,current:null,jobs:new Map(),lanes:[[],[]],heads:[0,0]});
 const job={owner:world,entity:world.units[0],targets:[[9,9]],kind:'move',serial:1};
 changed(()=>{world.navigation.jobs.set(world.units[0],job);world.navigation.lanes[0].push(job);});
 changed(()=>job.targets[0][0]=10);
 changed(()=>world.units[0].target={id:2,team:'rival',hp:0,dead:true});
 const last=Lockstep.hash(world);world.units[0].target._hpShown=7;check.equal(Lockstep.hash(world),last);
 `,c);
});
test('duas simulações com semente igual mantêm hash igual e hash não altera o mundo',()=>{
 const a=simulation(),b=simulation();
 for(let i=0;i<100;i++){
  const run=c=>vm.runInContext(`Lockstep.passo(world);Lockstep.hash(world)`,c);
  assert.equal(run(a),run(b));
 }
 vm.runInContext('world.units[0].cooldown+=.01',b);
 assert.notEqual(vm.runInContext('Lockstep.hash(world)',a),vm.runInContext('Lockstep.hash(world)',b));
});
function serverFixture(){
 let wss;const timers=new Map();let next=0;
 class WSS extends EventEmitter{constructor(){super();this.clients=new Set();wss=this;}close(){}}
 const mod={exports:{}},nativeRequire=require('node:module').createRequire(path.join(root,'servidor/servidor.js'));
 const ctx=vm.createContext({console,process,Buffer,__dirname:path.join(root,'servidor'),module:mod,require:n=>n==='ws'?{WebSocketServer:WSS}:nativeRequire(n),setInterval:(fn,ms)=>{const id=++next;timers.set(id,{fn,ms});return id;},clearInterval:id=>timers.delete(id),setTimeout:()=>0,clearTimeout(){}});
 vm.runInContext(source('servidor/servidor.js'),ctx);
 const server=mod.exports.criarServidor({porta:0,registrar(){},versao:'V187'});
 function socket(){const ws=new EventEmitter();ws.readyState=1;ws.messages=[];ws.send=s=>ws.messages.push(JSON.parse(s));ws.close=()=>{ws.readyState=3;ws.emit('close');};ws.terminate=ws.close;ws.ping=()=>{};wss.clients.add(ws);wss.emit('connection',ws);return ws;}
 const send=(ws,m)=>ws.emit('message',Buffer.from(JSON.stringify(m.t==='alinhado' ? {alinhamento:ws.sala?.alinhamento?.id,...m} : m)));
 let one=socket();send(one,{t:'criar',nome:'Um'});const room=one.sala;
 let two=socket();send(two,{t:'entrar',codigo:room.codigo,nome:'Dois'});send(one,{t:'pronto'});send(two,{t:'pronto'});
 const key1=room.jogadores[0].chave,key2=room.jogadores[1].chave;
 function reconnect(number=2,version='V187'){const ws=socket();send(ws,{t:'voltar',codigo:room.codigo,chave:number===1?key1:key2,versao:version});if(number===2)two=ws;else one=ws;return ws;}
 return {server,get one(){return one;},get two(){return two;},room,send,reconnect,adiantar:ms=>vm.runInContext('globalThis.horaTeste ??= Date.now(); horaTeste += '+ms+'; Date.now = () => horaTeste;',ctx),tick:(ms=100)=>{for(const t of [...timers.values()])if(t.ms===ms)t.fn();},close:()=>server.fechar()};
}
test('alinhamento: hashes iguais liberam, incorretos não avançam e recuperação zera tentativas',async()=>{
 const f=serverFixture();try{
  f.reconnect(1);
  f.reconnect();f.send(f.one,{t:'alinhado',passo:99,h:'igual'});f.send(f.two,{t:'alinhado',passo:0,h:'igual'});f.tick();assert.equal(f.room.turno,0);
  f.send(f.one,{t:'alinhado',passo:0,h:'diferente'});assert.equal(f.room.refeitos,1);f.tick();assert.equal(f.room.turno,0);
  f.reconnect();f.send(f.one,{t:'alinhado',passo:0,h:'igual'});f.send(f.two,{t:'alinhado',passo:0,h:'igual'});
  assert.equal(f.room.refeitos,0);assert.equal(f.two.messages.at(-1).t,'seguir');assert.equal(f.two.messages.at(-1).conferido,true);
  f.tick();assert.equal(f.room.turno,1);
 }finally{await f.close();}
});
test('alinhamento ignora uma confirmação velha, reenvia após falta de avanço e retoma com ambos',async()=>{
 const f=serverFixture();try{
  f.reconnect(1);f.reconnect(2);
  const pedido=f.room.alinhamento.id;
  f.send(f.one,{t:'alinhado',alinhamento:pedido,passo:0,h:'igual'});
  f.send(f.two,{t:'alinhado',alinhamento:pedido-1,passo:0,h:'igual'});
  f.tick();assert.equal(f.room.turno,0);
  f.adiantar(16_000);f.tick(15_000);
  assert.equal(f.two.messages.at(-1).t,'alinhar');assert.equal(f.two.messages.at(-1).alinhamento,pedido);
  f.adiantar(80_000);f.tick(15_000);
  assert.equal(f.two.messages.at(-1).t,'refazer');
  assert.equal(f.one.messages.some(m=>m.t==='refazer'),false);
  f.reconnect(2);f.send(f.two,{t:'alinhado',alinhamento:pedido,passo:0,h:'igual'});
  assert.equal(f.two.messages.at(-1).t,'seguir');
  f.send(f.two,{t:'alinhado',alinhamento:pedido,passo:0,h:'igual'});
  assert.equal(f.two.messages.at(-1).alinhamento,pedido);
  f.tick();assert.equal(f.room.turno,1);
 }finally{await f.close();}
});
test('falha dos dois motores pausa a sala, tenta o histórico uma vez e encerra se repetir',async()=>{
 const f=serverFixture();try{
  f.reconnect(1);f.reconnect(2);
  for(const player of [f.one,f.two])f.send(player,{t:'alinhado',passo:0,h:'igual'});
  f.tick();assert.equal(f.room.turno,1);
  const erro={t:'erro-sim',passo:0,msg:'falhou durante a atualização'};
  f.send(f.one,{...erro,passo:2});assert.equal(f.room.alinhamento,null);
  f.send(f.one,erro);f.send(f.two,erro);
  assert.equal(f.one.messages.at(-1).t,'refazer');assert.equal(f.two.messages.at(-1).t,'refazer');
  f.tick();assert.equal(f.room.turno,1);
  f.reconnect(1);f.reconnect(2);f.send(f.one,erro);f.send(f.two,erro);
  assert.equal(f.one.messages.at(-1).t,'fim');assert.equal(f.two.messages.at(-1).t,'fim');
  f.tick();assert.equal(f.room.turno,1);
 }finally{await f.close();}
});
test('alinhamento: após duas reconstruções diferentes e a cópia do estado recusada (V193), termina sem seguir falso nem turnos posteriores',async()=>{
 const f=serverFixture();try{
  f.reconnect(1);
  for(let i=0;i<3;i++){
   f.reconnect();if(i===2)f.reconnect(1);f.send(f.one,{t:'alinhado',passo:0,h:'A'});f.send(f.two,{t:'alinhado',passo:0,h:'B'});f.tick();assert.equal(f.room.turno,0);
   if(i<2)assert.equal(f.two.messages.at(-1).t,'refazer');
  }
  // V193: 3º nível — pede a cópia do estado ao jogador 1; sem cópia, encerra
  assert(f.one.messages.some(m=>m.t==='foto'),'pediu a cópia ao jogador 1');assert.equal(f.two.messages.some(m=>m.t==='foto'),false,'só o jogador 1 manda a cópia');assert.equal(f.room.estado,'jogando');assert.equal(f.room.turno,0);
  f.send(f.one,{t:'foto-falhou',motivo:'teste'});
  assert.equal(f.room.estado,'fim');assert.equal(f.two.messages.at(-1).motivo,'dessincronia');
  assert.equal(f.one.messages.some(m=>m.t==='seguir'),false);
  const count=f.one.messages.filter(m=>m.t==='turno').length;
  f.send(f.one,{t:'alinhado',passo:0,h:'A'});f.send(f.two,{t:'alinhado',passo:0,h:'A'});f.tick();assert.equal(f.one.messages.filter(m=>m.t==='turno').length,count);
  const again=f.reconnect();assert.equal(again.messages.at(-1).t,'fim');assert.equal(again.messages.some(m=>m.t==='retomar'),false);
 }finally{await f.close();}
});
test('V188: recarrega também o jogador 1 quando o estado divergente é o dele', async () => {
 const f=serverFixture();
 const hash=(ws,h)=>f.send(ws,{t:'alinhado',passo:0,h});
 try {
  f.reconnect(1);f.reconnect();hash(f.one,'estado antigo');hash(f.two,'replay');
  assert.equal(f.two.messages.at(-1).t,'refazer');
  hash(f.two,'estado antigo');f.tick();assert.equal(f.room.turno,0);
  f.reconnect();hash(f.one,'estado antigo');hash(f.two,'replay');
  assert.equal(f.one.messages.at(-1).t,'refazer');
  assert.equal(f.one.messages.at(-1).voce,1);
  f.reconnect();hash(f.two,'replay');hash(f.one,'estado antigo');
  f.tick();assert.equal(f.room.turno,0);
  f.reconnect(1);hash(f.one,'replay');hash(f.two,'replay');
  assert.equal(f.two.messages.at(-1).t,'seguir');
  assert.equal(f.two.messages.at(-1).conferido,true);
  f.tick();assert.equal(f.room.turno,1);
 } finally {await f.close();}
});
test('hash periódico diferente pausa os dois lados e cria uma barreira no último turno',async()=>{
 const f=serverFixture();try{
  f.reconnect(1);
  f.reconnect();for(const player of [f.one,f.two])f.send(player,{t:'alinhado',passo:0,h:'igual'});
  for(let i=0;i<20;i++)f.tick();assert.equal(f.room.turno,20);
  f.send(f.one,{t:'hash',passo:40,h:'A'});f.send(f.two,{t:'hash',passo:40,h:'B'});
  assert.equal(f.room.alinhamento.ate,19);f.tick();assert.equal(f.room.turno,20);
  assert.equal(f.one.messages.at(-1).t,'alinhar');assert.equal(f.two.messages.at(-1).t,'alinhar');
  for(const player of [f.one,f.two])f.send(player,{t:'alinhado',passo:40,h:'corrigido'});
  f.tick();assert.equal(f.room.turno,21);
 }finally{await f.close();}
});
test('arranque inicial: os dois jogadores confirmam o mesmo passo antes do turno 0',async()=>{
 const f=serverFixture();try{
  f.reconnect(1);f.reconnect(2);
  assert.equal(f.one.messages.at(-1).t,'alinhar');assert.equal(f.two.messages.at(-1).t,'alinhar');
  f.send(f.one,{t:'alinhado',passo:0,h:'ls2:inicio'});f.send(f.two,{t:'alinhado',passo:0,h:'ls2:inicio'});
  assert.equal(f.one.messages.at(-1).t,'seguir');assert.equal(f.two.messages.at(-1).conferido,true);
  f.tick();assert.equal(f.room.turno,1);assert.equal(f.one.messages.at(-1).t,'turno');assert.equal(f.one.messages.at(-1).n,0);
 }finally{await f.close();}
});
test('presença: resumo não conta um socket fechado como jogador conectado',async()=>{
 const f=serverFixture();try{
  f.room.jogadores[1].ws.readyState=3;
  const voltou=f.reconnect(1).messages.find(m=>m.t==='retomar');
  assert.ok(voltou);assert.equal(voltou.jogadores[1].conectado,false);
 }finally{await f.close();}
});
test('presença: servidor não fecha turno com um socket já fechado',async()=>{
 const f=serverFixture();try{
  f.reconnect(1);f.reconnect(2);
  f.send(f.one,{t:'alinhado',passo:0,h:'igual'});f.send(f.two,{t:'alinhado',passo:0,h:'igual'});
  f.room.jogadores[1].ws.readyState=3;f.tick();assert.equal(f.room.turno,0);
 }finally{await f.close();}
});
test('servidor limita a diferença de turnos quando um aparelho fica lento e retoma quando ele avança',async()=>{
 const f=serverFixture();try{
  f.reconnect(1);f.reconnect(2);
  for(const player of [f.one,f.two]) f.send(player,{t:'alinhado',passo:0,h:'igual'});
  f.send(f.two,{t:'ping',turnosAplicados:0});
  for(let i=0;i<45;i++)f.tick();
  assert.equal(f.room.turno,30);
  f.adiantar(8000);f.tick(5000);
  assert(f.one.messages.some(m=>m.t==='fluxo-turnos'&&m.estado==='ritmo'));
  assert(!f.one.messages.some(m=>m.t==='fluxo-turnos'&&m.estado==='sem-turnos'));
  f.send(f.two,{t:'ping',turnosAplicados:31});f.tick();
  assert.equal(f.room.turno,30);
  f.send(f.two,{t:'ping',turnosAplicados:4});
  for(let i=0;i<8;i++)f.tick();
  assert.equal(f.room.turno,34);
  f.send(f.two,{t:'ping',turnosAplicados:3});
  assert.equal(f.room.jogadores[1].turnosAplicados,4);
 }finally{await f.close();}
});
test('versão incompatível ao retomar: servidor avisa os dois lados e limpa a presença antiga',async()=>{
 const f=serverFixture();try{
  const anterior=f.two, recusado=f.reconnect(2,'V186');
  assert.equal(recusado.messages.at(-1).t,'versao');assert.equal(recusado.messages.at(-1).atual,'V187');
  assert.equal(anterior.readyState,3);assert.equal(f.room.jogadores[1].ws,null);
  const aviso=f.one.messages.at(-1);assert.equal(aviso.t,'caiu');assert.equal(aviso.motivo,'versao');assert.equal(aviso.versaoEsperada,'V187');
  assert.equal(aviso.jogadores[1].conectado,false);assert.equal(aviso.jogadores[1].versaoIncompativel,true);
  const recuperado=f.reconnect(2,'V187');assert.equal(f.room.jogadores[1].ws,recuperado);assert.equal(f.room.jogadores[1].versaoIncompativel,false);
 }finally{await f.close();}
});
function clientFixture(){
 const sockets=[],timers=[],intervalos=[];
 class WS{constructor(){this.readyState=1;this.sent=[];sockets.push(this);}send(s){this.sent.push(JSON.parse(s));}close(){this.readyState=3;this.onclose?.();}}
 const storage=()=>{const m=new Map();return {getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};};
 const ctx=simulation({WebSocket:WS,localStorage:storage(),sessionStorage:storage(),location:{search:'',pathname:'/',reload(){this.reloadCount=(this.reloadCount||0)+1;}},setTimeout:(fn,ms)=>{timers.push({fn,ms});return timers.length;},setInterval:fn=>intervalos.push(fn)});
 vm.runInContext('class Village{}; const events=[];',ctx);
 vm.runInContext(source('protocolo-rede.js'),ctx);vm.runInContext(source('rede.js'),ctx);vm.runInContext(source('multijogador.js'),ctx);
 vm.runInContext('const connection=Rede.conectar("ws://localhost/ws",{fim:m=>events.push(m)});const game=connection.jogar(world);globalThis.salaAtual=connection;',ctx);
 const ws=sockets[0];ws.onopen();return {ctx,ws,sockets,timers,intervalos,send:m=>ws.onmessage({data:JSON.stringify(m)})};
}
test('cliente desconsidera confirmações antigas e não libera avanço para confirmação inválida',()=>{
 const f=clientFixture();
 f.send({t:'alinhar',alinhamento:2,ate:0});f.send({t:'turno',n:0,ordens:[]});vm.runInContext('game.avancar(2)',f.ctx);
 f.send({t:'seguir',alinhamento:1,passo:2,conferido:true});
 f.send({t:'seguir',alinhamento:2,passo:2,conferido:false});
 f.send({t:'seguir',alinhamento:2,passo:4,conferido:true});
 f.send({t:'turno',n:1,ordens:[]});
 vm.runInContext('check.equal(connection.info.esperandoSeguir,true);check.equal(game.avancar(10),0);check.equal(game.interrompida,false);check.equal(events.length,0);',f.ctx);
 f.send({t:'seguir',alinhamento:2,passo:2,conferido:true});
 f.send({t:'seguir',alinhamento:2,passo:2,conferido:true});
 vm.runInContext('check.equal(connection.info.esperandoSeguir,false);check.equal(game.avancar(2),2);check.equal(events.length,0);',f.ctx);
});
test('cliente aceita alinhamento confirmado e encerra claramente ao receber fim',()=>{
 const f=clientFixture();f.send({t:'alinhar',alinhamento:1,ate:0});f.send({t:'turno',n:0,ordens:[]});vm.runInContext('game.avancar(2)',f.ctx);
 assert.equal(f.ws.sent.some(m=>m.t==='alinhado'&&m.passo===2&&/^ls2:/.test(m.h)),true);
 f.send({t:'seguir',alinhamento:1,passo:2,conferido:true});vm.runInContext('check.equal(connection.info.esperandoSeguir,false);check.equal(game.interrompida,false)',f.ctx);
 f.send({t:'turno',n:1,ordens:[]});f.send({t:'fim',motivo:'dessincronia',mensagem:'Estados diferentes; volte ao menu.'});
 vm.runInContext('check.equal(connection.info.motivoFim,"Estados diferentes; volte ao menu.");check.equal(game.avancar(2),0);check.equal(connection.info.encerrada,true)',f.ctx);
});
test('cliente informa incompatibilidade de versão após uma atualização já tentada',async()=>{
 const f=clientFixture();vm.runInContext('sessionStorage.setItem("aldeia-atualizou-V190","1")',f.ctx);
 f.send({t:'versao',atual:'V190'});await new Promise(resolve=>setImmediate(resolve));
 vm.runInContext('check.equal(connection.info.encerrada,true);check.equal(connection.info.motivoFim.includes("V190"),true)',f.ctx);
 assert.match(vm.runInContext('connection.info.motivoFim',f.ctx),/limpe o cache/);
});
test('cliente tenta atualizar a versão uma vez antes de mostrar erro',async()=>{
 const f=clientFixture();f.send({t:'versao',atual:'V190'});await new Promise(resolve=>setImmediate(resolve));
 vm.runInContext('check.equal(location.reloadCount,1);check.equal(Boolean(connection.info.encerrada),false)',f.ctx);
});
test('cliente regista a versão incompatível do adversário para explicar a espera',()=>{
 const f=clientFixture();f.send({t:'caiu',motivo:'versao',versaoEsperada:'V191',jogadores:[{numero:1,conectado:true},{numero:2,conectado:false,versaoIncompativel:true}]});
 vm.runInContext('check.equal(connection.info.motivoDesconexao,"versao");check.equal(connection.info.versaoEsperada,"V191");check.equal(connection.info.jogadores[1].versaoIncompativel,true)',f.ctx);
});
test('cliente encerra com mensagem clara se o servidor não consegue retomar a sala',()=>{
 const f=clientFixture();vm.runInContext('connection.voltar("ABCD","chave-teste")',f.ctx);
 f.send({t:'erro',motivo:'Sala não encontrada.'});
 vm.runInContext('check.equal(connection.info.encerrada,true);check.equal(connection.info.motivoFim,"Sala não encontrada.");check.equal(game.avancar(5),0)',f.ctx);
});
test('cliente recupera rápido e mantém a sessão pendente durante instabilidade curta',()=>{
 const f=clientFixture();
 vm.runInContext('connection.voltar("ABCD","chave-teste"); const hora=Date.now(); Date.now=()=>hora;',f.ctx);
 f.ws.onclose();
 vm.runInContext('check.equal(Boolean(connection.info.encerrada),false);check.equal(connection.info.retomada,false);check.equal(connection.info.jogadores.length,0)',f.ctx);
 assert(f.timers[0].ms>=200&&f.timers[0].ms<300);f.timers.shift().fn();
 const novo=f.sockets.at(-1);novo.onopen();
 assert.equal(novo.sent[0].t,'voltar');assert.equal(novo.sent[0].desde,0);
 f.ws.onclose();assert.equal(f.timers.length,0);
 novo.onmessage({data:JSON.stringify({t:'retomar',codigo:'ABCD',voce:2,turnos:[],jogadores:[{numero:2,naPartida:true}]})});
 vm.runInContext('check.equal(connection.info.retomada,true);check.equal(connection.info.voce,2)',f.ctx);
});
test('cliente sonda a conexão após suspensão antes de reconectar',()=>{
 const f=clientFixture();
 vm.runInContext('let hora=Date.now(); Date.now=()=>hora; connection.voltar("ABCD","chave-teste");',f.ctx);
 f.send({t:'retomar',codigo:'ABCD',voce:1,turnos:[],jogadores:[]});
 vm.runInContext('hora+=30_000;',f.ctx);
 f.intervalos[0]();
 assert.equal(f.ws.sent.at(-1).t,'ping');
 assert.equal(f.ws.readyState,1);
 f.send({t:'pong'});
 vm.runInContext('hora+=5_000;',f.ctx);
 f.intervalos[0]();
 assert.equal(f.ws.readyState,1);
 vm.runInContext('hora+=20_000;',f.ctx);
 f.intervalos[0]();
 assert.equal(f.ws.readyState,1);
 vm.runInContext('hora+=10_000;',f.ctx);
 f.intervalos[0]();
 assert.equal(f.ws.readyState,3);
});
test('cliente repete lote pendente e troca apenas o socket após três pedidos sem avanço',()=>{
 const f=clientFixture();
 vm.runInContext('let hora=Date.now(); Date.now=()=>hora; connection.voltar("ABCD","chave-teste");',f.ctx);
 f.send({t:'retomar',codigo:'ABCD',voce:1,turnos:[{n:0,ordens:[]}],jogadores:[]});
 f.send({t:'pong',ate:3});
 assert.deepEqual(f.ws.sent.at(-1),{t:'turnos',desde:1});
 for (let i=0;i<3;i++) {
  vm.runInContext('hora+=4_000;',f.ctx);
  f.send({t:'pong',ate:3});
 }
 assert.equal(f.ws.sent.filter(m=>m.t==='turnos').length,3);
 assert.equal(f.ws.readyState,3);
 f.timers.shift().fn();
 const novo=f.sockets.at(-1);
 novo.onopen();
 assert.equal(novo.sent[0].desde,1);
 novo.onmessage({data:JSON.stringify({t:'retomar',codigo:'ABCD',voce:1,ate:3,turnos:[1,2,3].map(n=>({n,ordens:[]})),jogadores:[]})});
 vm.runInContext('check.equal(game.turnoRecebido,3); check.equal(Boolean(connection.info.encerrada),false); check.equal(location.reloadCount,undefined);',f.ctx);
});
test('cliente reaproveita o socket quando um lote demora mais de quatro segundos',()=>{
 const f=clientFixture();
 vm.runInContext('const inicio=Date.now(); let hora=inicio; Date.now=()=>hora; connection.voltar("ABCD","chave-teste");',f.ctx);
 f.send({t:'retomar',codigo:'ABCD',voce:1,turnos:[{n:0,ordens:[]}],jogadores:[]});
 f.send({t:'turno',n:2,ordens:[]});
 for(const ms of [1000,2000,3000,4000]){
  vm.runInContext(`hora=inicio+${ms}`,f.ctx);
  f.send({t:'pong',ate:2});
 }
 assert.equal(f.ws.sent.filter(m=>m.t==='turnos').length,3);
 assert.equal(f.ws.readyState,1);
 f.send({t:'faltantes',ate:2,turnos:[{n:1,ordens:[]}]});
 vm.runInContext('check.equal(game.turnoRecebido,2); check.equal(game.pedindoFalta,false); check.equal(game.avancar(),6);',f.ctx);
 assert.equal(f.timers.length,0);
});
test('prazo por quadro deixa a simulação avançar mais tarde com o mesmo estado',()=>{
 const normal=simulation(), lento=simulation({performance:{now:()=>10}});
 const preparar='const jogo=Lockstep.partida(world); jogo.receber(0,[]); jogo.receber(1,[]);';
 for(const ctx of [normal,lento])vm.runInContext(preparar,ctx);
 vm.runInContext('check.equal(jogo.avancar(),4);',normal);
 vm.runInContext('check.equal(jogo.avancar(32,9),1); check.equal(jogo.passosDisponiveis,3); check.equal(jogo.avancar(),3);',lento);
 assert.equal(vm.runInContext('Lockstep.hash(world)',lento),vm.runInContext('Lockstep.hash(world)',normal));
});
test('cliente repete a ordem com o mesmo identificador e descarta confirmações atrasadas',()=>{
 const f=clientFixture(), ordem={t:'chamar',m:'train',a:[]};
 const volta={t:'retomar',codigo:'ABCD',voce:1,turnos:[],jogadores:[]};
 vm.runInContext('let hora=Date.now(); Date.now=()=>hora; connection.voltar("ABCD","chave-teste");',f.ctx);
 f.send(volta);
 vm.runInContext(`check.equal(connection.ordem(${JSON.stringify(ordem)}),true);`,f.ctx);
 const enviada=f.ws.sent.find(m=>m.t==='ordem');
 assert.match(enviada.id,/^[a-f0-9]{32}$/);assert.deepEqual(enviada.ordem,ordem);
 f.ws.onclose();f.timers.shift().fn();
 const novo=f.sockets.at(-1);novo.onopen();
 f.send({t:'ordem-resultado',id:enviada.id,estado:'confirmada',turno:0});
 const receber=m=>novo.onmessage({data:JSON.stringify(m)});
 receber(volta);assert.deepEqual(novo.sent.filter(m=>m.t==='ordem'),[enviada]);
 receber({t:'ordem-resultado',id:enviada.id,estado:'confirmada',turno:0});
 vm.runInContext('hora+=2_000; check.equal(sessionStorage.getItem("aldeia-ordens-online:ABCD:chave-teste"),null);',f.ctx);
 f.intervalos[0]();assert.deepEqual(novo.sent.filter(m=>m.t==='ordem'),[enviada]);
});
test('cliente distingue pausa do servidor de uma queda da conexão',()=>{
 const f=clientFixture();
 f.send({t:'fluxo-turnos',estado:'gravacao'});
 vm.runInContext('check.equal(connection.info.fluxoTurnos,"gravacao");',f.ctx);
 f.send({t:'fluxo-turnos',estado:null});
 vm.runInContext('check.equal(connection.info.fluxoTurnos,null);',f.ctx);
});
test('cliente troca o transporte se a retomada demora mesmo recebendo pongs',()=>{
 const f=clientFixture();
 vm.runInContext('let hora=Date.now(); Date.now=()=>hora; connection.voltar("ABCD","chave-teste");',f.ctx);
 for(let i=0;i<3;i++){
  vm.runInContext('hora+=5_000;',f.ctx);
  f.send({t:'pong'});
  f.intervalos[0]();
 }
 assert.equal(f.ws.readyState,3);
 assert.equal(f.timers.length,1);
});
test('cliente só encerra reconexão ao atingir o prazo da sala',()=>{
 const f=clientFixture();
 vm.runInContext('connection.voltar("ABCD","chave-teste"); const hora=Date.now(); Date.now=()=>hora;',f.ctx);
 f.ws.onclose();f.timers.shift().fn();
 vm.runInContext('Date.now=()=>hora+90_001;',f.ctx);
 f.sockets.at(-1).onclose();
 vm.runInContext('check.equal(Boolean(connection.info.encerrada),false);',f.ctx);
 f.timers.shift().fn();
 vm.runInContext('Date.now=()=>hora+300_001;',f.ctx);
 f.sockets.at(-1).onclose();
 vm.runInContext('check.equal(connection.info.encerrada,true);check.equal(game.avancar(5),0)',f.ctx);
});
test('presença: os dois recebem os mesmos lugares e volta normal dispensa nova barreira',async()=>{
 const f=serverFixture();try{
  f.reconnect(1);
  const primeiro=f.one.messages.find(m=>m.t==='retomar');
  assert.deepEqual(primeiro.jogadores.map(j=>j.naPartida),[true,false]);
  assert.equal(f.room.alinhamento,undefined);
  f.reconnect(2);
  for(const ws of [f.one,f.two]){
   assert.deepEqual(ws.messages.at(-1).jogadores.map(j=>j.naPartida),[true,true]);
   f.send(ws,{t:'alinhado',passo:0,h:'igual'});
  }
  f.tick();assert.equal(f.room.turno,1);
  const antigo=f.two, voltou=f.reconnect(2);
  assert.equal(voltou.messages.some(m=>m.t==='alinhar'),false);
  assert.equal(voltou.messages.find(m=>m.t==='retomar').turnos[0].n,0);
  antigo.emit('close');
  f.send(f.one,{t:'ping'});
  assert.equal(f.one.messages.at(-1).t,'pong');
  assert.deepEqual(f.one.messages.at(-1).jogadores.map(j=>j.naPartida),[true,true]);
  f.tick();assert.equal(f.room.turno,2);
 }finally{await f.close();}
});
test('abandono por desconexão atribui derrota a quem caiu primeiro',async()=>{
 const f=serverFixture();try{
  f.reconnect(1);f.reconnect(2);
  for(const player of [f.one,f.two])f.send(player,{t:'alinhado',passo:0,h:'igual'});
  f.tick();assert.equal(f.room.turno,1);
  f.adiantar(1);
  f.two.close();
  f.one.close();
  f.tick(15_000);assert.equal(f.room.estado,'jogando');
  f.adiantar(300_000);f.tick(15_000);
  assert.equal(f.room.estado,'fim');
  assert(f.room.diario.some(l=>l.includes('abandono de batalha jogador 2 conexão não restabelecida')));
  f.tick(15_000);
  assert.equal(f.room.diario.filter(l=>l.includes('abandono de batalha')).length,1);
 }finally{await f.close();}
});
test('heartbeat remove um socket que parece aberto mas deixou de responder',async()=>{
 const f=serverFixture();try{
  f.reconnect(1);f.reconnect(2);
  const parado=f.two;
  parado.ultimaAtividade-=15_001;
  assert.equal(parado.readyState,1);
  f.tick(5000);
  assert.equal(parado.readyState,1,'uma sondagem extra antes de fechar');
  parado.emit('pong');
  f.tick(5000);
  assert.equal(parado.readyState,1,'uma resposta tardia preserva a conexão');
  parado.ultimaAtividade-=15_001;
  f.tick(5000);f.tick(5000);
  assert.equal(parado.readyState,3);
  const aviso=f.one.messages.at(-1);
  assert.equal(aviso.t,'caiu');
  assert.deepEqual(aviso.jogadores.map(j=>j.naPartida),[true,false]);
 }finally{await f.close();}
});
test('histórico parcial pede o lote seguinte sem depender de um turno ao vivo',()=>{
 const f=clientFixture();
 vm.runInContext('connection.voltar("ABCD","chave-teste")',f.ctx);
 f.send({t:'retomar',codigo:'ABCD',voce:1,ate:2,turnos:[{n:0,ordens:[]}],jogadores:[]});
 assert.deepEqual(f.ws.sent.at(-1),{t:'turnos',desde:1});
 f.send({t:'faltantes',ate:2,turnos:[{n:1,ordens:[]}]});
 assert.deepEqual(f.ws.sent.at(-1),{t:'turnos',desde:2});
 f.send({t:'faltantes',ate:2,turnos:[{n:2,ordens:[]}]});
 vm.runInContext('check.equal(game.turnoRecebido,2);check.equal(game.pedindoFalta,false);',f.ctx);
});
test('motor real: mesmas posições e hashes com implementações nativas de Math diferentes',()=>{
 function engine(eu, diferencaNativa){
  const ctx=vm.createContext({console,performance:{now:()=>0},setTimeout:()=>0,clearTimeout(){},setInterval:()=>0,clearInterval(){},EQUIPE_LOCAL:eu});
  for(const f of ['ganchos.js','mundo.js','combate.js','economia.js','desempenho.js','ia.js','navegacao.js','movimento.js','lockstep.js'])vm.runInContext(source(f),ctx,{filename:f});
  if(diferencaNativa)vm.runInContext(`
   for(const nome of ['sin','cos','atan2','exp','pow','hypot']){
    const nativa=Math[nome];
    Math[nome]=(...args)=>nativa(...args)*(1+Number.EPSILON);
   }
  `,ctx);
  vm.runInContext(`Lockstep.ativar(582943);const world=Lockstep.mundo(()=>{const w=new Village();w.startRival();w.ai.update=()=>{};return w;});Lockstep.executar(()=>{world.move(world.workers[0],26,23);world.rival.move(world.rival.workers[0],102,100);});`,ctx);
  return ctx;
 }
 const one=engine('jogador',false),two=engine('rival',true);
 const evalIn=(code,ctx)=>vm.runInContext(code,ctx);
 assert.notEqual(evalIn('Math.sin(1)',one),evalIn('Math.sin(1)',two));
 assert.equal(evalIn('Lockstep.hash(world)',one),evalIn('Lockstep.hash(world)',two));
 const antes=evalIn('Math.sin(1)',two);
 assert.throws(()=>evalIn('Lockstep.executar(()=>{throw Error("teste");})',two),/teste/);
 assert.equal(evalIn('Math.sin(1)',two),antes);
 for(let i=0;i<120;i++){
  vm.runInContext('world.units[0]._hpShown=7;world.units[0].face=-1;world.camera={x:999,y:999};',two);
  const run=c=>vm.runInContext('Lockstep.passo(world);Lockstep.hash(world)',c);
  assert.equal(run(one),run(two),'passo '+i);
 }
 const size=vm.runInContext('Lockstep.resumo(world).length',one);assert.ok(size>1000);
});
function socketLibrary(){
 try{return require('../servidor/node_modules/ws');}catch{}
 if(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES){const b=require(path.join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES,'playwright-core/lib/utilsBundle.js'));return {WebSocketServer:b.wsServer,WebSocket:b.ws};}
 return null;
}
test('WebSocket real: reconexões esgotam duas tentativas, a cópia falha (V193) e os dois recebem fim',{skip:!socketLibrary()&&'Execute npm ci em servidor/.'},async()=>{
 const lib=socketLibrary(),mod={exports:{}},nativeRequire=require('node:module').createRequire(path.join(root,'servidor/servidor.js'));
 const ctx=vm.createContext({console,process,Buffer,__dirname:path.join(root,'servidor'),module:mod,require:n=>n==='ws'?lib:nativeRequire(n),setInterval,clearInterval,setTimeout,clearTimeout});
 vm.runInContext(source('servidor/servidor.js'),ctx);
 const server=mod.exports.criarServidor({porta:0,registrar(){},versao:'V187'}),port=await server.ouvir(),sockets=[];
 async function connect(){const ws=new lib.WebSocket('ws://127.0.0.1:'+port+'/ws');sockets.push(ws);const inbox=[],all=[];ws.on('message',b=>{const m=JSON.parse(b);inbox.push(m);all.push(m);});await new Promise((ok,no)=>{ws.once('open',ok);ws.once('error',no);});return {all,send:m=>ws.send(JSON.stringify(m)),wait:async t=>{const until=Date.now()+3000;while(Date.now()<until){const i=inbox.findIndex(m=>m.t===t);if(i>=0)return inbox.splice(i,1)[0];await new Promise(ok=>setTimeout(ok,5));}throw Error('Sem resposta: '+t);}};}
 try{
  let one=await connect();one.send({t:'criar',nome:'Um'});const a=await one.wait('sala');
  let two=await connect();two.send({t:'entrar',codigo:a.codigo,nome:'Dois'});const b=await two.wait('sala');
  one.send({t:'pronto'});two.send({t:'pronto'});await one.wait('comecar');await two.wait('comecar');
  one=await connect();one.send({t:'voltar',codigo:a.codigo,chave:a.chave,versao:'V187'});
  for(let attempt=0;attempt<3;attempt++){
   two=await connect();two.send({t:'voltar',codigo:a.codigo,chave:b.chave,versao:'V187'});const pedido=await two.wait('alinhar');
   if(attempt===0)await one.wait('alinhar');
   if(attempt===2){one=await connect();one.send({t:'voltar',codigo:a.codigo,chave:a.chave,versao:'V187'});await one.wait('alinhar');}
   one.send({t:'alinhado',alinhamento:pedido.alinhamento,passo:0,h:'estado-A'});two.send({t:'alinhado',alinhamento:pedido.alinhamento,passo:0,h:'estado-B'});
   if(attempt===2){await one.wait('foto');one.send({t:'foto-falhou',motivo:'teste'});}
   await two.wait(attempt<2?'refazer':'fim');
   if(attempt===1)assert.equal((await one.wait('refazer')).voce,1);
  }
  const end=await one.wait('fim');assert.equal(end.motivo,'dessincronia');assert.equal(one.all.some(m=>m.t==='seguir'||m.t==='turno'),false);
  assert.equal(server.salas.get(a.codigo).estado,'fim');
 }finally{for(const ws of sockets)ws.terminate();await server.fechar();}
});

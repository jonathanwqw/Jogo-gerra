'use strict';
// Multiplayer etapa 2: servidor de salas + dois jogos em lockstep pela rede.
// Sala (criar/entrar/erros/pronto), turnos, ordens, conferência de hash, queda e volta no meio da partida.
const assert=require('assert'),http=require('http');const {boot}=require('./interface.cjs');
const {criarServidor}=require('../servidor/servidor.js');
const espera=ms=>new Promise(r=>setTimeout(r,ms));
const get=(porta,caminho)=>new Promise(ok=>http.get({port:porta,path:caminho},r=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>ok({status:r.statusCode,corpo:d}));}));
function cliente(url){ // cliente "de menu" simples
 const ws=new WebSocket(url),msgs=[];ws.onmessage=e=>msgs.push(JSON.parse(e.data));
 const aberta=new Promise(ok=>ws.onopen=ok);
 return {ws,msgs,aberta,mandar:m=>ws.send(JSON.stringify(m)),
  esperar:async(t,ms=4000)=>{const fim=Date.now()+ms;for(;;){const m=msgs.find(x=>x.t===t);if(m){msgs.splice(msgs.indexOf(m),1);return m;}if(Date.now()>fim)throw new Error('sem '+t+' | '+JSON.stringify(msgs));await espera(10);}}};
}
function jogo(url,semente,codigo,chave,rotulo){
 const app=boot(undefined,undefined,{seed:rotulo==='A'?3:rotulo==='B'?91:17,globals:{LOCKSTEP_SEMENTE:semente,WebSocket,setInterval,clearInterval,setTimeout,clearTimeout,URL,fetch}});
 app.run(`globalThis.__ev={conferido:0,dessincronia:[],retomar:0};globalThis.__r=Rede.conectar(${JSON.stringify(url)},{conferido:()=>__ev.conferido++,dessincronia:m=>__ev.dessincronia.push(m),retomar:()=>__ev.retomar++});__r.jogar(village);__r.voltar(${JSON.stringify(codigo)},${JSON.stringify(chave)});`);
 let parado=false;
 const laco=(async()=>{while(!parado){app.run('Lockstep.partidaAtual.avancar(40)');await espera(15);}})();
 return {app,ler:c=>app.run(c),parar:async()=>{parado=true;await laco;app.run('__r.fechar()');}};
}
(async()=>{
 const srv=criarServidor({porta:0,registrar:()=>{}});const porta=await srv.ouvir();const url='ws://127.0.0.1:'+porta+'/ws';
 try{
 // HTTP: entrega o jogo, esconde o que não é do jogo
 assert.equal((await get(porta,'/saude')).status,200);
 const idx=await get(porta,'/');assert.equal(idx.status,200);assert(idx.corpo.includes('aldeia.js'),'index do jogo');
 assert.equal((await get(porta,'/aldeia.js')).status,200);
 for(const c of ['/servidor/servidor.js','/testes/lockstep.cjs','/.git/config','/../etc/passwd','/entregas/x.zip'])assert.equal((await get(porta,c)).status,404,'bloqueado: '+c);
 // saguão: quem está online, desafiar, recusar, aceitar (começa direto, quem convidou é o 1)
 {const x=cliente(url),y=cliente(url),z=cliente(url);await Promise.all([x.aberta,y.aberta,z.aberta]);
  x.mandar({t:'ola',nome:'Jonathan'});y.mandar({t:'ola',nome:'Visitante'});z.mandar({t:'ola',nome:'Terceiro'});
  const bx=await x.esperar('bem-vindo'),by=await y.esperar('bem-vindo');await espera(300);
  const lx=x.msgs.filter(m=>m.t==='online').pop();assert(lx&&lx.jogadores.some(j=>j.nome==='Visitante')&&!lx.jogadores.some(j=>j.id===bx.id),'lista de online sem eu mesmo');
  x.mandar({t:'convidar',para:by.id});const cv=await y.esperar('convite');assert.equal(cv.de.nome,'Jonathan');
  y.mandar({t:'responder',cid:cv.cid,aceito:false});assert.equal((await x.esperar('recusado')).por,'Visitante');
  x.mandar({t:'convidar',para:by.id});const cv2=await y.esperar('convite');y.mandar({t:'responder',cid:cv2.cid,aceito:true});
  const s1=await x.esperar('sala'),s2=await y.esperar('sala');assert.equal(s1.voce,1);assert.equal(s2.voce,2);assert.equal(s1.codigo,s2.codigo);
  await x.esperar('comecar');await y.esperar('comecar');await espera(300);
  const lz=z.msgs.filter(m=>m.t==='online').pop();assert(lz&&lz.jogadores.length===2&&lz.jogadores.every(j=>j.jogando),'os dois permanecem na lista como jogando');
  x.ws.close();y.ws.close();z.ws.close();await espera(100);}
 // V183: peneiras do servidor
 {// versão diferente é mandada atualizar (saguão e volta)
  const x=cliente(url);await x.aberta;x.mandar({t:'ola',nome:'Velho',versao:'V000'});assert.equal((await x.esperar('versao')).atual,srv.versao,'saguão pede atualizar');x.ws.close();
  // alinhamento: ninguém anda até os dois avisarem; resumos diferentes → o jogador 2 refaz; iguais → seguir
  const a=cliente(url),b=cliente(url);await Promise.all([a.aberta,b.aberta]);
  a.mandar({t:'criar',nome:'A'});const sa=await a.esperar('sala');b.mandar({t:'entrar',codigo:sa.codigo,nome:'B'});const sb=await b.esperar('sala');
  a.mandar({t:'pronto'});b.mandar({t:'pronto'});await a.esperar('comecar');await b.esperar('comecar');a.ws.close();b.ws.close();await espera(100);
  const a2=cliente(url),b2=cliente(url);await Promise.all([a2.aberta,b2.aberta]);
  b2.mandar({t:'voltar',codigo:sa.codigo,chave:sb.chave,versao:'V000'});assert.equal((await b2.esperar('versao')).atual,srv.versao,'volta com versão velha pede atualizar');
  a2.mandar({t:'voltar',codigo:sa.codigo,chave:sa.chave,versao:srv.versao});b2.mandar({t:'voltar',codigo:sa.codigo,chave:sb.chave,versao:srv.versao});
  const al=await a2.esperar('alinhar');await b2.esperar('alinhar');assert.equal(al.ate,-1);
  const salaS=srv.salas.get(sa.codigo);await espera(400);assert.equal(salaS.turno,0,'sem alinhar, nenhum turno');
  a2.mandar({t:'alinhado',alinhamento:al.alinhamento,passo:0,h:'aaaa'});b2.mandar({t:'alinhado',alinhamento:al.alinhamento,passo:0,h:'bbbb'});await b2.esperar('refazer');assert.equal(a2.msgs.some(m=>m.t==='seguir'),false,'diferente não segue');
  b2.ws.close();const b3=cliente(url);await b3.aberta;b3.mandar({t:'voltar',codigo:sa.codigo,chave:sb.chave,versao:srv.versao,desde:0});await b3.esperar('alinhar'); // V190+: quem refaz volta do zero
  b3.mandar({t:'alinhado',alinhamento:al.alinhamento,passo:0,h:'aaaa'});const sg=await a2.esperar('seguir');assert.equal(sg.conferido,true);await espera(450);assert(salaS.turno>=2,'depois de alinhar, os turnos andam');
  // turnos que faltam são reenviados
  b3.mandar({t:'turnos',desde:0});const ft=await b3.esperar('faltantes');assert(ft.turnos.length>=2&&ft.turnos[0].n===0,'reenviou os turnos');
  a2.ws.close();b3.ws.close();await espera(100);}
 // salas
 const a=cliente(url),b=cliente(url),c=cliente(url);await Promise.all([a.aberta,b.aberta,c.aberta]);
 c.mandar({t:'entrar',codigo:'ZZZZ'});assert.match((await c.esperar('erro')).motivo,/não encontrada/);
 a.mandar({t:'criar',nome:'Rei A'});const sa=await a.esperar('sala');assert.match(sa.codigo,/^[A-Z2-9]{4}$/);assert.equal(sa.voce,1);
 b.mandar({t:'entrar',codigo:sa.codigo.toLowerCase(),nome:'Rei B'});const sb=await b.esperar('sala');assert.equal(sb.voce,2);assert.equal(sb.semente,sa.semente);
 c.mandar({t:'entrar',codigo:sa.codigo});assert.match((await c.esperar('erro')).motivo,/cheia/);
 a.mandar({t:'pronto'});await espera(50);assert.equal(a.msgs.some(m=>m.t==='comecar'),false,'só começa com os dois prontos');
 b.mandar({t:'pronto'});const ca=await a.esperar('comecar');await b.esperar('comecar');assert.equal(ca.semente,sa.semente);
 // o menu fecha (como a página recarregando) e os jogos entram pela "volta"
 a.ws.close();b.ws.close();c.ws.close();await espera(150);
 const sala=srv.salas.get(sa.codigo);const turnoParado=sala.turno;await espera(300);assert.equal(sala.turno,turnoParado,'sem os dois conectados, a partida espera');
 const A=jogo(url,sa.semente,sa.codigo,sa.chave,'A'),B=jogo(url,sa.semente,sa.codigo,sb.chave,'B');
 await espera(1500);
 // jogador 1 dá ordens pela rede
 const plano=A.ler(`(()=>{const v=village,h=v.hall;const n=[...v.nodes.values()].filter(n=>n.type==='madeira'&&n.amount>0).sort((a,b)=>Math.hypot(a.x-h.x,a.y-h.y)-Math.hypot(b.x-h.x,b.y-h.y))[0];return {ws:v.workers.map(w=>w.id),x:n.x,y:n.y};})()`);
 // V187+: na rede só vale a ordem 'chamar' (o servidor recusa as antigas)
 A.ler(`(()=>{const n=village.nodes.get(indexOfTile(${plano.x},${plano.y}));for(const id of ${JSON.stringify(plano.ws)})__r.ordem({t:'chamar',m:'gather',a:[{$w:id},{$n:[n.x,n.y]}]});__r.ordem({t:'chamar',m:'train',a:[]});})()`);
 await espera(4000);
 // o jogador 2 cai no meio da partida e volta com um jogo novo (refaz tudo pelos turnos)
 await B.parar();await espera(400);
 const passoA1=A.ler('Lockstep.numeroPasso');await espera(400);assert.equal(A.ler('Lockstep.numeroPasso'),passoA1,'com o outro fora, ninguém anda');
 const B2=jogo(url,sa.semente,sa.codigo,sb.chave,'B2');
 await espera(4000);
 assert.equal(B2.ler('__ev.retomar'),1,'retomou');
 await A.parar();await B2.parar();
 const pa=A.ler('Lockstep.numeroPasso'),pb=B2.ler('Lockstep.numeroPasso');
 // deixa o mais adiantado parado e alcança o outro no mesmo passo para comparar
 const ha=A.ler('Lockstep.hash(village)'),hb=B2.ler(`(()=>{while(Lockstep.numeroPasso<${pa}&&Lockstep.partidaAtual.avancar(1)){}return Lockstep.hash(village);})()`);
 const pa2=A.ler(`(()=>{while(Lockstep.numeroPasso<${pb}&&Lockstep.partidaAtual.avancar(1)){}return Lockstep.numeroPasso;})()`);
 const fimA=A.ler('Lockstep.numeroPasso'),fimB=B2.ler('Lockstep.numeroPasso');
 const hashA=A.ler('Lockstep.hash(village)'),hashB=B2.ler('Lockstep.hash(village)');
 assert.equal(fimA,fimB,'mesmo passo ('+fimA+' x '+fimB+')');assert.equal(hashA,hashB,'mesmo estado depois de cair e voltar');
 const conf=A.ler('__ev.conferido'),des=A.ler('__ev.dessincronia.length')+B2.ler('__ev.dessincronia.length');
 assert(conf>=3,'o servidor conferiu os hashes: '+conf);assert.equal(des,0,'sem dessincronia');
 assert(A.ler('village.workers.length+village.hall.queue')>=4,'a ordem de treinar chegou');assert(A.ler('village.workers.some(w=>w.task==="coletar"||w.state==="coletando")'),'a ordem de coletar chegou');
 console.log('SERVIDOR-SALAS: HTTP ok, peneiras (versão, alinhamento, refazer, turnos faltantes) ok, saguão (online/desafiar/recusar/aceitar) ok, salas ok (código '+sa.codigo+'), '+fimA+' passos em rede, '+conf+' conferências sem dessincronia, queda e volta ok, hash '+hashA);
 }finally{await srv.fechar();}
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});

'use strict';
// Multiplayer etapa 1: dois jogos com a MESMA semente de partida, mas com o sorteio
// "de fora" (visual, menus, carregamento) DIFERENTE, recebendo as mesmas ordens nos
// mesmos passos, têm de terminar idênticos. Com semente diferente, têm de divergir.
const assert=require('assert');const {boot}=require('./interface.cjs');
function partida(sementePartida, sementeFora, ruido, passoRelogio=0){
 const globals={LOCKSTEP_SEMENTE:sementePartida};
 if(passoRelogio){
  // Em um navegador onde o motor não consegue substituir performance.now, o tempo real continua passando.
  let ms=0;
  globals.performance=Object.defineProperty({},'now',{value:()=>ms+=passoRelogio});
 }
 const app=boot(undefined,undefined,{seed:sementeFora,globals});
 app.run(`globalThis.__mp={hashes:[]};`);
 return {app,
  rodar:(passos,ordensPorPasso)=>app.run(`(()=>{const v=village;const O=${JSON.stringify(ordensPorPasso)};
    for(let i=0;i<${passos};i++){
      // ruído de "renderização": sorteios e relógio fora do passo não podem afetar a partida
      for(let k=0;k<${ruido};k++)Math.random();
      Lockstep.passo(v,O[Lockstep.numeroPasso]||[]);
      if(Lockstep.numeroPasso%200===0)__mp.hashes.push(Lockstep.hash(v));
    }
    return {hash:Lockstep.hash(v),passo:Lockstep.numeroPasso,hashes:__mp.hashes.slice()};})()`),
  ler:code=>app.run(code)};
}
// ordens montadas a partir do mundo do jogo A (ids e coordenadas valem nos dois)
const A=partida(777,1,0),B=partida(777,99991,7,250),C=partida(778,1,0);
assert.equal(A.ler('Lockstep.ativo'),true,'lockstep ligado pela semente');
assert.equal(A.ler('Lockstep.hash(village)'),B.ler('Lockstep.hash(village)'),'mesmo mapa na largada');
assert.notEqual(A.ler('Lockstep.hash(village)'),C.ler('Lockstep.hash(village)'),'semente diferente, mapa diferente');
A.ler(`(()=>{
 const v=village, anterior=Lockstep.hashEPartes(v);
 const celula=v.water.wet.findIndex((molhada,i)=>!molhada&&!v.occ.has(i));
 assert(celula>=0,'célula de terra livre');
 v.water.wet[celula]=1;
 assert(v.water.waterAt(celula%SIZE,Math.floor(celula/SIZE)),'a mudança afeta o terreno de jogo');
 const comAgua=Lockstep.hashEPartes(v);
 assert.notEqual(comAgua.partes.terreno,anterior.partes.terreno);
 assert.notEqual(comAgua.h,anterior.h);
 v.water.wet[celula]=0;
 const rotulo=v.aquatic.labels[celula];
 v.aquatic.labels[celula]=rotulo+1;
 assert.notEqual(Lockstep.hashEPartes(v).partes.terreno,anterior.partes.terreno);
 v.aquatic.labels[celula]=rotulo;
 v.occ.set(celula,v.hall);
 assert.notEqual(Lockstep.hashEPartes(v).partes.terreno,anterior.partes.terreno);
 v.occ.delete(celula);
 assert.equal(Lockstep.hashEPartes(v).h,anterior.h,'o mapa original volta ao mesmo resumo');
})()`);
const plano=A.ler(`(()=>{const v=village,ws=v.workers.map(w=>w.id),h=v.hall;
 const arvore=[...v.nodes.values()].filter(n=>n.type==='madeira'&&n.amount>0).sort((a,b)=>Math.hypot(a.x-h.x,a.y-h.y)-Math.hypot(b.x-h.x,b.y-h.y))[0];
 const ouro=[...v.nodes.values()].filter(n=>n.type==='ouro'&&n.amount>0).sort((a,b)=>Math.hypot(a.x-h.x,a.y-h.y)-Math.hypot(b.x-h.x,b.y-h.y))[0];
 let casa=null;for(let r=5;r<20&&!casa;r++)for(let a=0;a<24&&!casa;a++){const x=Math.round(h.x+2+Math.cos(a)*r),y=Math.round(h.y+2+Math.sin(a)*r);if(!v.placementProblem(x,y,2))casa=[x,y];}
 let qt=null;for(let r=8;r<24&&!qt;r++)for(let a=0;a<24&&!qt;a++){const x=Math.round(h.x+2+Math.cos(a+1)*r),y=Math.round(h.y+2+Math.sin(a+1)*r);if(!v.placementProblem(x,y,3)&&Math.hypot(x-casa[0],y-casa[1])>4)qt=[x,y];}
 return {qid:v.nextBuildingId,ws,arvore:[arvore.x,arvore.y],ouro:[ouro.x,ouro.y],casa,qt};})()`);
const O={};const em=(p,o)=>(O[p]=O[p]||[]).push(o);
em(1,{t:'coletar',aldeoes:plano.ws.slice(0,2),x:plano.arvore[0],y:plano.arvore[1]});
em(1,{t:'coletar',aldeoes:plano.ws.slice(2),x:plano.ouro[0],y:plano.ouro[1]});
em(5,{t:'treinarAldeao'});em(6,{t:'treinarAldeao'});
em(40,{t:'construir',tipo:'casa',x:plano.casa[0],y:plano.casa[1],aldeoes:[plano.ws[0]]});
em(60,{t:'ajudarObra',predio:plano.qid,aldeoes:[plano.ws[1],plano.ws[2]]});
em(1,{t:'construir',tipo:'quartel',x:plano.qt[0],y:plano.qt[1],aldeoes:[]});
for(const p of [1600,1700,1800,1900])em(p,{t:'treinarTropa',predio:plano.qid,tropa:'espadachins'});
em(3000,{t:'atacar',esquadrao:'todos',alvo:{tipo:'centro',lado:'rival'}});
const PASSOS=4800; // 4 minutos de jogo
const t0=Date.now();
const ra=A.rodar(PASSOS,O),rb=B.rodar(PASSOS,O),rc=C.rodar(PASSOS,O);
const ms=Date.now()-t0;
for(let i=0;i<ra.hashes.length;i++)assert.equal(rb.hashes[i],ra.hashes[i],'dessincronizou no ponto '+i+' (passo '+(i+1)*200+')');
assert.equal(rb.hash,ra.hash,'mesmo estado final');assert.notEqual(rc.hash,ra.hash,'outra semente diverge');
// a partida andou de verdade (ordens surtiram efeito) e a IA rival jogou
const fim=A.ler(`({t:village.time,obras:village.buildings.map(b=>b.kind+':'+(b.done?1:0)).join(','),ald:village.workers.length,rival:village.rival?village.rival.workers.length+village.rival.buildings.length:0,tropas:village.units.filter(u=>u.team==='jogador').length,inimigos:village.units.filter(u=>u.team!=='jogador').length,mortos:village.units.filter(u=>u.dead).length,sorte:Lockstep.sorteEstado()})`);
assert(Math.abs(fim.t-PASSOS*0.05)<1e-6,'tempo exato: '+fim.t);
assert(fim.obras.includes('casa:1')&&fim.obras.includes('quartel:1'),'construiu: '+fim.obras);assert(fim.ald>=5,'treinou aldeões');assert(fim.tropas>0,'treinou tropas');
// V183: turno fora de ordem não vira turno vazio
{const g=A.ler(`(()=>{const p=Lockstep.partida(village);p.receber(0,[]);p.receber(2,[]);const a=p.turnoRecebido;p.receber(1,[]);const b=p.turnoRecebido;p.receber(1,[]);return [a,b,p.turnoRecebido];})()`);assert.equal(JSON.stringify(g),'[0,2,2]','buraco segura a partida até o turno chegar');}
C.ler(`(()=>{
 const v=village, antes=Lockstep.hashEPartes(v).partes.terreno;
 const copia=JSON.parse(JSON.stringify(Lockstep.foto(v)));
 v.water.wet[0]^=1;
 assert.notEqual(Lockstep.hashEPartes(v).partes.terreno,antes);
 assert(Lockstep.adotar(v,copia));
 assert(v.water.wet instanceof Uint8Array && v.aquatic.labels instanceof Uint16Array,'a cópia JSON preserva as grades como arrays tipados');
 assert.equal(Lockstep.hashEPartes(v).partes.terreno,antes,'a cópia restaura o terreno do jogo');

 const p=Lockstep.partida(v), inicio=Lockstep.numeroPasso, turno=inicio/Lockstep.PASSOS_POR_TURNO;
 p.base(turno-1);
 p.receber(turno,[]);
 p.receber(turno+1,[]);
 p.limiteAlinhamento=inicio+2;
 assert.equal(p.passosDisponiveis,2);
 assert.equal(p.avancar(6),2,'aguarda no passo combinado com o servidor');
 assert.equal(p.avancar(6),0);
 assert.equal(p.turnoRecebido,turno+1,'os turnos depois do limite continuam guardados');
 p.limiteAlinhamento=null;
 assert.equal(p.avancar(6),2,'ao liberar, consome os turnos guardados');
})()`);
C.ler(`(()=>{
 const v=village, inicio=Lockstep.numeroPasso, turno=inicio/Lockstep.PASSOS_POR_TURNO;
 const foto=JSON.parse(JSON.stringify(Lockstep.foto(v)));
 const p=Lockstep.partida(v,{enviarHash:()=>assert.fail('o passo incompleto não rende hash')});
 assert(p.base(turno-1));
 const antes=v.stock.madeira;
 p.receber(turno,[{t:'kitCampeonato',j:1,id:'teste',recursos:{madeira:10}},{t:'treinarAldeao'}]);
 p.receber(turno+1,[]);
 const treinar=Lockstep.ORDENS.treinarAldeao, avisos=[], premios=[];
 Lockstep.aoErro=(passo,msg)=>{assert.equal(p.falhaSimulacao?.passo,passo);avisos.push(msg);};
 Lockstep.aoPremioCasa=(id,entregue)=>premios.push([id,entregue]);
 let chamadas=0;
 Lockstep.ORDENS.treinarAldeao=(w)=>{chamadas++;w.stock.madeira+=3;throw Error('ordem incompleta no teste');};
 assert.equal(p.avancar(6),0);
 assert.equal(p.avancar(6),0);
 assert.equal(Lockstep.numeroPasso,inicio);
 assert.equal(chamadas,1);
 assert.equal(avisos.length,1);
 assert.match(avisos[0],/ordem treinarAldeao/);
 assert.equal(p.passosDisponiveis,0);
 assert.equal(p.turnoRecebido,turno+1);
 assert.throws(()=>Lockstep.foto(v),/incompleto/);
 assert.equal(p.base(turno-1),false,'sem uma cópia íntegra, a partida permanece congelada');
 assert.deepEqual(premios,[],'a ordem anterior ao erro ainda não confirmou o kit');
 Lockstep.ORDENS.treinarAldeao=treinar;
 assert(Lockstep.adotar(v,foto));
 assert(p.base(turno-1));
 assert.equal(p.falhaSimulacao,null);
 assert.equal(v.stock.madeira,antes);
 assert.equal(p.avancar(2),2);
 assert.equal(v.stock.madeira,antes+10);
 assert.deepEqual(premios,[['teste',true]]);

 const atualizar=v.update;
 v.update=function(){this.stock.madeira+=5;throw Error('atualização incompleta no teste');};
 assert.equal(p.avancar(1),0);
 assert.equal(Lockstep.numeroPasso,inicio+2);
 assert.match(p.falhaSimulacao.msg,/update/);
 assert.equal(avisos.length,2);
 v.update=atualizar;
 Lockstep.aoErro=null; Lockstep.aoPremioCasa=null;
})()`);
console.log('LOCKSTEP: '+PASSOS+' passos ('+(PASSOS*0.05)+' s de jogo), '+ra.hashes.length+' pontos conferidos, hash '+ra.hash+' igual nos dois; outra semente '+rc.hash+' | obras '+fim.obras+' | aldeões '+fim.ald+' | rival '+fim.rival+' | tropas '+fim.tropas+' x '+fim.inimigos+' | '+ms+' ms');

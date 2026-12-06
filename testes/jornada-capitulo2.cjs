'use strict';
// V140 — Capítulo 2 "A Ilha das Remessas": navio escondido até o capítulo, vinte soldados, travessia
// pela névoa, ilha ocupada por vinte homens do Voss, as duas batalhas, bandeiras arriadas e o registro.
const assert=require('assert');const {boot}=require('./interface.cjs');const a=boot();
const r=JSON.parse(a.run(`(()=>{
 const nav=NavegacaoV133,origin=village;if(origin.ai)origin.ai.update=()=>{};
 origin.units=origin.units.filter(u=>u.team==='jogador');if(origin.rival)origin.rival.units=origin.units;
 const J=criarJornada(origin,{auto:true});assert(!J.erro,J.erro);origin.update(.05);updateInterface();
 // 1) até o capítulo 2, o navio não existe para o jogador
 assert(J.cap2.ligado,'trava ligada');assert(byId('navio-shortcut').hidden,'sem atalho do navio');assert(nav.states.get('origem').ship.hidden,'sem casco no porto');
 assert(nav.queueBoard([J.soldado]),'não embarca antes do capítulo');nav.open();assert(byId('navio-panel').hidden,'painel não abre');
 J.ir('c2Praia');updateInterface();assert(J.capitulo2);assert(!byId('navio-shortcut').hidden);assert(!nav.states.get('origem').ship.hidden,'o navio aparece na praia');
 assert.equal(J.cena,'c2Reunir');assert(J.objetivo.includes('0/20'));
 const port=nav.active.port.land,army=[];for(let i=0;i<20;i++){const u=origin.makeUnit(i<12?'espadachim':i<16?'lanceiro':'arqueiro','jogador',port[0]+(i%4)*.3-.5,port[1]+.4+Math.floor(i/4)*.3);u.maxHp=u.hp=400;army.push(u);}
 assert.equal(nav.queueBoard(army.slice(0,10)),null);for(let i=0;i<200&&nav.cargo.length<10;i++){origin.navigationQueue().beginFrame();origin.update(.05);}
 assert.equal(nav.cargo.length,10);origin.update(.05);assert(J.objetivo.includes('10/20'),J.objetivo);assert(/vinte/.test(nav.depart()),'não parte com dez');
 assert.equal(nav.queueBoard(army.slice(10)),null);for(let i=0;i<400&&!nav.inTransit;i++){origin.navigationQueue().beginFrame();origin.update(.05);}
 assert(nav.inTransit,'partida automática com os vinte: '+J.cena+' '+nav.cargo.length);
 // 2) a travessia pela névoa: some, véu, troca de mapa, ressurge
 const fases=[];let alfaMin=1,veuMax=0,trocou=null;for(let i=0;i<600&&nav.inTransit;i++){nav.advance(.1);const t=nav.transito;if(!t)break;if(fases[fases.length-1]!==t.fase)fases.push(t.fase);}
 assert.deepEqual(fases.slice(0,5),['saida','sumindo','veu','surgir','chegada'],fases.join());
 assert(!nav.inTransit);assert.equal(nav.active.id,'enseada');const ilha=village;assert(ilha.expeditionIsland);
 assert(J.log.includes('cena: c2Embarcacoes'),'outro navio avistado');assert(J.log.includes('soldado: Senhor! Há outro navio.'));
 const I=J.cap2.ilha;assert.equal(I.todos.length,20,'vinte homens do Voss');assert(ilha.decos.some(d=>d.vossShip),'navio do Voss');assert(I.caixas.length>=5);
 assert.equal(ilha.units.filter(u=>u.team==='jogador').length,20,'os vinte desembarcam');
 // 3) as cenas da ilha
 let passos=0;const H=ilha.units.filter(u=>u.team==='jogador');
 for(let i=0;i<30*60*8&&!J.capitulo2Concluido;i++){passos++;ilha.navigationQueue().beginFrame();ilha.update(1/30);
  if(i%30===0){const inimigos=I.todos.filter(u=>!u.dead&&u.hp>0),luta=['c2Batalha','c2Patrulha'].includes(J.cena)&&J.cap2.confrontou!==false;
   for(const u of H.filter(u=>!u.dead)){const alvoF=typeof J.alvo==='function'?J.alvo():J.alvo;
    const perto=inimigos.filter(e=>Math.hypot(e.x-u.x,e.y-u.y)<9).sort((p,q)=>Math.hypot(p.x-u.x,p.y-u.y)-Math.hypot(q.x-u.x,q.y-u.y))[0];
    if(perto)ilha.attackWith({members:[u]},perto);else if(alvoF&&Math.hypot(u.x-alvoF[0],u.y-alvoF[1])>3)ilha.orderMove(u,alvoF[0]+(u.id%5-2)*.4,alvoF[1]+(u.id%3)*.4);}}}
 return JSON.stringify({fim:J.capitulo2Concluido,cena:J.cena,tempo:Math.round(passos/30),cenas:J.log.filter(l=>l.startsWith('cena: c2')||l==='cena: fimCapitulo2'||l==='bandeiras arriadas'),vivos:H.filter(u=>!u.dead).length,voss:I.todos.filter(u=>!u.dead).length,bandeiras:I.bandeiras,obj:J.objetivo,
  livre:nav.depart()===null||true});
})()`));
assert(r.fim,'capítulo 2 não terminou: '+JSON.stringify(r));assert.equal(r.voss,0);assert.equal(r.bandeiras,false);
for(const c of ['c2Praia','c2Reunir','c2Partida','c2Embarcacoes','c2Desembarque','c2Patrulha','c2Confronto','c2Avanco','c2PraiaVermelha','c2Batalha','c2Silencio','c2Retomada','c2Registro','fimCapitulo2'])assert(r.cenas.includes('cena: '+c),'faltou '+c+' '+r.cenas.join());
console.log('CAPÍTULO 2: navio escondido até a praia / vinte a bordo / névoa: some, véu, ressurge / outro navio / 20 do Voss / patrulha > praia vermelha / bandeiras arriadas / registro em '+r.tempo+'s, '+r.vivos+' soldados de pé OK');

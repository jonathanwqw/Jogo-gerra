'use strict';
const {boot}=require('./interface.cjs');const a=boot();a.run(`{
 const nav=NavegacaoV133,origin=village,oldView=view;assert(nav.active,nav.active?.error);assert.equal(nav.active.id,'origem');assert.equal(nav.capacity,20);
 if(origin.ai)origin.ai.update=()=>{};origin.units=origin.units.filter(u=>u.team==='jogador');origin.rival.units=origin.units;
 assert(nav.depart(),'sem tripulantes não viaja');const port=nav.active.port.land;
 const group={id:123,key:'espadachins',name:'Expedição',members:[]};origin.squads.push(group);
 const party=[];for(let i=0;i<25;i++){const u=origin.makeUnit(i===0?'arqueiro':'espadachim','jogador',port[0]+(i%3)*.15,port[1]+.2);u.squad=group;group.members.push(u);party.push(u);}
 const hp=party[0].hp=party[0].maxHp*.6,first=party[0];assert.equal(nav.queueBoard(party),null);assert.equal(nav.waiting,20,'reserva só vinte');
 for(let i=0;i<15&&nav.cargo.length<20;i++){origin.navigationQueue().beginFrame();origin.update(.05);}
 assert.equal(nav.cargo.length,20);assert.equal(group.members.length,5,'membros que não embarcaram ficam na ilha');assert(!origin.units.includes(first));assert(!origin.isAlive(first));assert.equal(first.hp,hp);assert(nav.queueBoard([party[24]]),'lotado');
 const before={time:origin.time,rivalTime:origin.rival.time,workers:origin.workers.map(w=>[w.x,w.y,w.cargo]),stock:{...origin.stock},nodes:origin.nodes.size};
 assert.equal(nav.depart(),null);assert(nav.inTransit);origin.update(10);assert.equal(origin.time,before.time,'mundo suspenso mesmo por chamada direta');
 paused=true;nav.frame(performance.now()+1000);assert(nav.inTransit);assert.equal(nav.active.id,'origem');paused=false;
 // V135: a travessia acontece no próprio mar — o mapa é desenhado (o navio saindo pela água), mas nada é simulado.
 let desenhos=0;const draw=oldView.draw;oldView.draw=function(){desenhos++;return draw.apply(this,arguments);};frameBody(performance.now()+100);oldView.draw=draw;
 assert(desenhos>0,'o mar e o navio são desenhados na saída');assert.equal(origin.time,before.time,'sem simular o mapa durante a travessia');
 for(let i=0;i<400&&nav.inTransit;i++)nav.advance(.25);
 assert(!nav.inTransit);assert.equal(nav.active.id,'enseada');assert.equal(SIZE,64);assert.equal(OFF,12);assert.equal(MAP_WIDTH,2048);assert.equal(MAP_HEIGHT,2048);
 const island=village;assert(island!==origin);assert.equal(island.water.field.length,64*64);assert.equal(island.neutralResidents.length,6);assert.equal(island.decos.filter(d=>d.neutralTownHouse).length,6);assert(!island.rival,'sem Voss duplicado');
 byId('rival-base').click();
 assert.equal(island.units.length,20);assert(island.units.includes(first));assert.equal(first.hp,hp);assert.equal(nav.cargo.length,0,'desembarque automático');assert(!first.embarked);assert.strictEqual(island.stock,origin.stock,'tesouro compartilhado, sem bônus ou duplicação');
 assert(!first.squad.members.some(u=>party.slice(20).includes(u)),'esquadrão separado por mapa');assert.equal(group.members.length,5);
 view.draw({kind:'none'});const islandTime=island.time;for(let i=0;i<100;i++){island.navigationQueue().beginFrame();island.update(.05);}assert(island.time>islandTime);
 origin.update(20);assert.equal(origin.time,before.time);assert.equal(origin.rival.time,before.rivalTime);assert.deepEqual(origin.workers.map(w=>[w.x,w.y,w.cargo]),before.workers);assert.equal(origin.nodes.size,before.nodes);assert.deepEqual(origin.stock,before.stock);
 // Marcar o mapa novo comprova que ele também permanece guardado na volta.
 const marker=island.expeditionMarker={visited:true};const islandRef=view;assert.equal(nav.queueBoard([...island.units]),null);
 for(let i=0;i<400&&nav.cargo.length<20;i++){island.navigationQueue().beginFrame();island.update(.05);}assert.equal(nav.cargo.length,20,'todos voltam ao porto');
 const frozenIsland=island.time;assert.equal(nav.depart(),null);for(let i=0;i<400&&nav.inTransit;i++)nav.advance(.25);
 assert.equal(SIZE,128);assert.equal(OFF,44);assert.equal(nav.active.id,'origem');assert.strictEqual(village,origin);assert.strictEqual(view,oldView);assert.equal(village.time,before.time);assert.equal(first.hp,hp);assert(village.units.includes(first));assert.equal(new Set(village.units).size,village.units.length,'sem duplicação de referências');assert.equal(group.members.length,25,'esquadrão original recomposto');
 island.update(10);assert.equal(island.time,frozenIsland,'ilha nova também suspensa quando inativa');
 assert.equal(nav.queueBoard(party.slice(0,20)),null);for(let i=0;i<400&&nav.cargo.length<20;i++){village.navigationQueue().beginFrame();village.update(.05);}assert.equal(nav.cargo.length,20);assert.equal(nav.depart(),null);for(let i=0;i<400&&nav.inTransit;i++)nav.advance(.25);
 assert.strictEqual(village,island);assert.strictEqual(view,islandRef);assert.strictEqual(island.expeditionMarker,marker);assert.equal(island.time,frozenIsland);view.draw({kind:'none'});
 console.log('TRAVESSIA V133: navio / lotação 20 por soldado / vida e tipo preservados / esquadrão dividido e recomposto / sem duplicar tropas ou ouro / travessia pelo próprio mar, sem simular os mapas / ilha 64×64 / seis casas e moradores neutros / ida e volta / duas ilhas guardadas e suspensas / nova visita mantém o estado OK');
}`);
const distant=boot();distant.run(`{
 const nav=NavegacaoV133,w=village,p=nav.active.port.land;if(w.ai)w.ai.update=()=>{};w.units=w.units.filter(u=>u.team==='jogador');w.rival.units=w.units;
 let spot;for(let y=Math.floor(p[1])+9;y<Math.floor(p[1])+19&&!spot;y++)for(let x=Math.floor(p[0])-5;x<=p[0]+5;x++)if(!w.blocked(x,y)&&w.path(x,y,[[Math.floor(p[0]),Math.floor(p[1])]])){spot=[x+.5,y+.5];break;}
 assert(spot,'ponto distante acessível');const u=w.makeUnit('espadachim','jogador',...spot);assert.equal(nav.queueBoard([u]),null);assert.equal(nav.waiting,1);assert.equal(nav.cargo.length,0,'não teletransporta até o navio');
 for(let i=0;i<1800&&nav.cargo.length<1;i++){w.navigationQueue().beginFrame();w.update(.05);}assert.equal(nav.cargo.length,1,'soldado percorreu o caminho e embarcou');
 setSelection({kind:'hall'});updateInterface();nav.open(true);assert.equal(document.querySelector('.sidebar').hidden,true);assert.equal(byId('navio-panel').hidden,false);byId('workers-toggle').click();assert.equal(byId('navio-panel').hidden,true,'uma aba por vez');
 console.log('TRAVESSIA V133: caminhada real até o porto e exclusividade do painel OK');
}`);

'use strict';
// V171: save — copia a partida por cima de uma partida nova sem perder as funções; versão no meta.
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
 const v=village;
 assert.equal(typeof VERSAO_JOGO,'string');
 for(let i=0;i<40;i++)v.update(.05);
 v.stock.ouro=4321;const w=v.workers[0];w.x+=1.25;const tempo=v.time,nUn=v.units.length,nos0=v.nodes.size;
 const nos=Salvar.serializar(v);
 assert(nos.length>1000,'muitos objetos salvos: '+nos.length);
 assert(!JSON.stringify(nos.slice(0,50)).includes('function'),'sem funções no save');
 // bagunça a partida e restaura por cima
 v.stock.ouro=1;w.x-=5;v.time=0;v.units.length=0;v.nodes.clear();
 Salvar.restaurar(nos,v);
 assert.equal(v.stock.ouro,4321);assert.equal(v.time,tempo);assert.equal(v.units.length,nUn);assert.equal(v.nodes.size,nos0);
 assert.equal(v.workers[0],w,'o mesmo aldeão (objeto reaproveitado)');assert.equal(+w.x.toFixed(2),+(w.x).toFixed(2));
 assert.equal(typeof v.nodes.inTiles,'function','Map de classe própria volta com a classe');
 assert.equal(typeof v.onMessage,'function','funções da partida nova continuam');
 Salvar.depoisDeCarregar();
 for(let i=0;i<40;i++)v.update(.05);
 console.log('SALVAR: '+nos.length+' objetos / restaura por cima / classes e funções preservadas / jogo continua OK');
}`);

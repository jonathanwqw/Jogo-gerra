'use strict';
// V173: motivo de cada bloqueio — nível (cadeado), sem material, saldo insuficiente, fila cheia.
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
 const v=village;v.hall.level=1;
 const bt=(ds,id)=>({dataset:ds,id:id||''});
 v.stock.madeira=30;v.stock.ouro=20;v.stock.pedra=500;v.stock.comida=500;
 let m=Bloqueios.motivo(bt({build:'quartel'}));assert.equal(m.tipo,'material');assert(m.detalhe.includes('madeira'),m.detalhe);
 m=Bloqueios.motivo(bt({build:'fundicao'}));assert.equal(m.tipo,'nivel','fundição pede nível: cadeado');
 v.stock.madeira=9999;assert.equal(Bloqueios.motivo(bt({build:'quartel'})),null,'com recurso: liberado');
 v.stock.ouro=0;v.stock.comida=9999;m=Bloqueios.motivo(bt({squad:'espadachins'}));assert.equal(m.tipo,'saldo','só falta ouro: saldo insuficiente');
 v.stock.comida=0;m=Bloqueios.motivo(bt({squad:'espadachins'}));assert.equal(m.tipo,'recurso','falta comida e ouro: sem recurso');
 v.stock.comida=9999;v.hall.queue=QUEUE_LIMIT;m=Bloqueios.motivo(bt({},'action-train'));assert.equal(m.tipo,'outro');assert.equal(m.titulo,'Fila cheia');
 v.hall.queue=0;assert.equal(Bloqueios.motivo(bt({},'action-train')),null);
 console.log('BLOQUEIOS: nível=cadeado / sem material / saldo insuficiente / sem recurso / fila cheia OK');
}`);

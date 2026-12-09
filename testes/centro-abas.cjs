'use strict';
// V176: painel do Centro enxuto (cartões treinar/melhorar), abas Informações e Bandeira, fila de produção.
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
 const v=village;if(v.ai)v.ai.update=()=>{};
 v.stock.comida=500;v.stock.madeira=900;v.stock.pedra=900;
 setSelection({kind:'hall'});updateInterface();
 const html=byId('selection-panel').innerHTML;
 assert(html.includes('centro-big'),'cartões grandes');assert(byId('action-train')&&byId('action-upgrade'),'treinar e melhorar');
 assert(!html.includes('Bônus do Centro')&&!html.includes('abrigo-note')&&!html.includes('Criar a bandeira'),'seleção enxuta');
 assert(byId('rally-note'),'ponto de encontro continua');
 panelActions.train();panelActions.train();updateInterface();
 assert.equal(byId('train-slots').innerHTML.split('class="on').length-1,2,'duas vagas ocupadas');
 // fila de produção
 let f=FilaProducao.itens(v);assert(f.some(i=>i.id==='ald'&&i.n===2),'aldeões na fila');
 // aba Informações
 setEconomy(true);updateInterface();assert.equal(byId('economy-panel').hidden,false);
 assert(byId('info-bonus-tropas').textContent.startsWith('+'));assert(byId('info-mora-centro').textContent.length);assert(byId('eco-income-madeira'),'economia continua lá');
 // aba Bandeira
 setSideTab('flag');updateInterface();assert.equal(byId('flag-panel').hidden,false);assert.equal(byId('economy-panel').hidden,true);
 assert(byId('flag-panel').innerHTML.includes('<svg'),'mostra a bandeira');
 const antes=JSON.stringify(v.bandeira);panelActions['bandeira-sortear']();assert.notEqual(JSON.stringify(v.bandeira),antes,'sorteou outra');
 setSideTab('selection');assert.equal(byId('selection-panel').hidden,false);assert.equal(byId('flag-panel').hidden,true);
 console.log('CENTRO-ABAS: cartões, abas Informações/Bandeira e fila de produção OK');
}`);

'use strict';
const assert=require('assert');const {boot}=require('./interface.cjs');const a=boot();
a.run(`
 for(const id of ['instructions','audit-panel']){const d=byId(id);d.open=false;d.show=d.showModal=()=>d.open=true;d.close=()=>d.open=false;}
 const painel=()=>['workers-panel','troops-panel','potion-fan','mark-panel','sound-panel'].filter(id=>!byId(id).hidden).length+(!document.querySelector('.sidebar').hidden?1:0)+Number(byId('instructions').open)+Number(byId('audit-panel').open);
 const abrir={workers:()=>byId('workers-toggle').click(),troops:()=>byId('troops-toggle').click(),potion:()=>byId('potion-shop').click(),mark:()=>byId('mark-toggle').click(),settings:()=>byId('sound').click(),selection:()=>{setSelection({kind:'hall'});updateInterface();},economy:()=>setEconomy(true),help:()=>byId("help").click(),audit:()=>byId("audit-toggle").click()};
 for(const [p,abrirPrimeiro]of Object.entries(abrir))for(const [q,abrirSegundo]of Object.entries(abrir)){
   if(p===q)continue;abrirPainelUnico('nenhum');abrirPrimeiro();assert.equal(painel(),1,'abre '+p);
   abrirSegundo();assert.equal(painel(),1,p+' > '+q+' fica só um painel');
 }
 abrirPainelUnico('nenhum');byId('workers-toggle').click();assert(!byId('workers-panel').hidden);byId('workers-toggle').click();assert(byId('workers-panel').hidden,'mesmo botão recolhe');
 assert(byId('rival-base').hidden&&byId('rival-base').disabled);
 const left=byId('clean-shortcuts-left'),right=document.querySelector('.shortcuts');
 for(const id of ['hall','idle','all','mark-toggle'])assert.strictEqual(byId(id).parentNode,left,id+' à esquerda');
 for(const id of ['potion-shop','workers-toggle','troops-toggle'])assert(right.contains(byId(id)),id+' à direita');
 abrir.troops();byId('troops-panel').hidden=false;view.troopCardsOpen=true;abrir.workers();assert(!view.troopCardsOpen,'fecha estado de cartões de tropas');
`);
console.log('PAINÉIS: 72 combinações de troca / seleção e economia / mesmo botão recolhe / estados de tropas / coroa retirada / 4 atalhos à esquerda e 3 à direita OK');

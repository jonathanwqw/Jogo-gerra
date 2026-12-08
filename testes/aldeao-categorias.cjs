'use strict';
// V177: ficha do aldeão em ícones e construções por categoria (abre uma de cada vez).
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
 const v=village;if(v.ai)v.ai.update=()=>{};
 setSelection({kind:'workers',workers:[v.workers[0]]});updateInterface();
 assert(byId('ald-vida').textContent.includes('/'),'vida');assert(byId('ald-estado').textContent.length,'estado');
 for(const item of BUILD_MENU)assert(byId('build-'+item.id),'botão de '+item.id+' existe');
 const grade=c=>selectionPanel.querySelector('[data-grid="'+c+'"]');
 assert.equal(grade('casa').hidden,false,'Moradia aberta de início');assert.equal(grade('mil').hidden,true);
 panelActions['build-cat']({dataset:{cat:'mil'}});
 assert.equal(grade('mil').hidden,false,'Militar abriu');assert.equal(grade('casa').hidden,true,'Moradia fechou');
 assert(grade('mil').querySelector('[data-build="quartel"]'),'quartel em Militar');assert(grade('def').querySelector('[data-build="torre"]'),'atalaia em Defesa');
 assert(BUILD_MENU.every(i=>BUILD_CATS.some(c=>c.itens.includes(i.id))),'toda construção tem categoria');
 setSelection({kind:'workers',workers:[...v.workers]});updateInterface();assert(byId('ald-ociosos'),'vários aldeões');
 assert.equal(selectionPanel.querySelector('[data-grid="mil"]').hidden,false,'lembra a última categoria');
 console.log('ALDEAO-CATEGORIAS: ficha em ícones e categorias de construção OK');
}`);

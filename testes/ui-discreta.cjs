'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path');const {boot}=require('./interface.cjs');const a=boot();
a.run(`
 assert(!byId('clean-resources'),'baú removido do carrossel');
 const w=village.workers[0];setSelection({kind:'workers',workers:[w]});updateInterface();
 const wallet=byId('worker-wallet');assert(wallet&&!document.querySelector('.sidebar').hidden,'recursos sempre presentes ao abrir aldeão');
 for(const t of TYPES){assert(byId('worker-money-'+t));assert.equal(byId('worker-money-'+t).textContent,format(Math.floor(village.stock[t])));}
 assert(!byId('worker-cargo')&&!byId('worker-speed')&&!byId('worker-status')&&!byId('worker-trip'),'sem estatísticas de atividade, velocidade ou viagem');
 const text=selectionPanel.textContent;assert(!text.includes('por segundo')&&!text.includes('q/s')&&!text.includes('Último deslocamento'));
 for(const item of BUILD_MENU){const b=byId('build-'+item.id);assert(b.querySelector('.panel-png'));assert(b.querySelector('.cmd-name'));assert(b.querySelector('.cmd-costs'));}
 for(const t of TYPES){village.stock[t]+=19;updateInterface();assert.equal(byId('worker-money-'+t).textContent,format(Math.floor(village.stock[t])));}
 village.stock.madeira-=10;updateInterface();assert.equal(byId('worker-money-madeira').textContent,format(Math.floor(village.stock.madeira)),'gasto atualiza recursos do painel');
 village.hall.level=3;commandInfo('fazenda');assert(!byId('cmd-info').textContent.includes('0,33'));assert(!byId('cmd-info').textContent.includes('por segundo'));
 byId('workers-toggle').click();assert(!byId('workers-panel').hidden);assert(document.querySelector('.sidebar').hidden);setSelection({kind:'workers',workers:[w]});updateInterface();assert(byId('worker-wallet'));assert(byId('workers-panel').hidden,'exclusividade mantida');
 setSelection({kind:'workers',workers:village.workers.slice(0,2)});updateInterface();assert(byId('worker-wallet'),'seleção múltipla também mostra recursos');
`);
const root=path.resolve(__dirname,'..'),css=fs.readFileSync(path.join(root,'ui-discreta.css'),'utf8');
assert(css.includes('left center')&&css.includes('center center')&&css.includes('right center'),'três materiais usados em superfícies diferentes');assert(css.includes('width:48px;height:48px'));
assert(fs.existsSync(path.join(root,'sprites/ui/texturas-discretas-v124.png')));
console.log('UI DISCRETA: três materiais / ícones de 48px / nome e preço / sem produção por segundo / recursos permanentes no aldeão e atualizados nos gastos / baú removido / seleção múltipla e painel único OK');

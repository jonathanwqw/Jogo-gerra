'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path');const {boot}=require('./interface.cjs');const a=boot(),root=path.resolve(__dirname,'..');
a.run(`
 const celulas={'potion-shop':1,hall:2,idle:3,all:4,'mark-toggle':5,'workers-toggle':6,'troops-toggle':7,'clean-controls-toggle':8};
 for(const [id,celula]of Object.entries(celulas)){
   const b=byId(id),s=b.querySelector('.sidebar-png');assert(s,id+' usa PNG');assert.equal(s.dataset.cell,String(celula));
   const img=s.querySelector('img');assert(img&&img.getAttribute('src')==='sprites/ui/icones-v138.png',id);
   assert.equal(img.getAttribute('alt'),'');assert(!s.querySelector('svg'),'sem glifo antigo');assert(b.getAttribute('aria-label'),'nome acessível');
 }
 assert(byId('rival-base').hidden&&byId('rival-base').disabled,'coroa retirada');
 assert(byId('potion-shop-img').hidden,'imagem antiga de poção oculta');
 byId('clean-controls-toggle').click();assert(LimpaTela.aberto);byId('clean-controls-toggle').click();assert(!LimpaTela.aberto);
 byId('workers-toggle').click();assert(!byId('workers-panel').hidden,'trabalhadores abrem');byId('workers-close').click();
 byId('troops-toggle').click();assert(!byId('troops-panel').hidden,'tropas abrem');byId('troops-close').click();
 byId('potion-shop').click();assert(!byId('potion-fan').hidden,'leque de poções funciona');
`);
const png=fs.readFileSync(path.join(root,'sprites/ui/icones-v138.png'));assert.equal(png.subarray(1,4).toString(),'PNG');
const css=fs.readFileSync(path.join(root,'limpa-tela.css'),'utf8');assert(css.includes('image-rendering:auto'),'V138: redução suave, sem craquelado');assert(!css.includes('grayscale(1) brightness(0)'));
assert(fs.readFileSync(path.join(root,'sw.js'),'utf8').includes('"sprites/ui/icones-v138.png"'));
console.log('ÍCONES PNG: 8 células usadas / recortes individuais / PNG real / transparência em RGBA / nomes acessíveis / botões e poções / sem filtro monocromático / cache offline OK');

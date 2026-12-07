'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path');const {boot}=require('./interface.cjs');const a=boot(),root=path.resolve(__dirname,'..');
a.run(`
 assert.equal(Object.keys(ICONES_PNG).length,42);
 for(const [nome,p]of Object.entries(ICONES_PNG)){
  const html=icon(nome);assert(html.includes('data-png-icon="'+nome+'"'),nome);assert(html.includes(p.arquivo));assert(!html.includes('<svg'),nome+' usa PNG');
 }
 const card=commandCard();for(const item of BUILD_MENU){assert(ICONES_PNG[item.symbol],item.id);assert(card.includes('data-png-icon="'+item.symbol+'"'));}
 for(const s of Object.values(SQUADS))assert(ICONES_PNG[s.symbol],'treino '+s.symbol);
 assert(icon('close').includes('<svg'),'controle de fechar preservado');
 for(const t of TYPES)assert(costChips({[t]:10}).includes('data-png-icon="'+t+'"'),'custo '+t);
 setSelection({kind:'workers',workers:[village.workers[0]]});updateInterface();
 for(const item of BUILD_MENU){const b=byId('build-'+item.id),img=b.querySelector('.panel-png')?.querySelector('img');assert(img&&img.getAttribute('src')==='sprites/ui/predios-v138.png',item.id);assert.equal(b.dataset.build,item.id);}
 for(const kind of ['madeireira','pedreira','mina','casa']){
  byId('build-'+kind).click();assert(placing&&placing.kind===kind,'construção '+kind+' mantém a ação');stopPlacement();
 }
 // Um painel de prédio usa a mesma arte de seu botão, inclusive no cabeçalho.
 const b={id:999,kind:'madeireira',x:30,y:30,size:2,done:true,hp:900,maxHp:900,stored:0,team:'jogador'};
 village.buildings.push(b);setSelection({kind:'building',building:b});updateInterface();
 assert(byId('selection-panel').querySelector('.subject-icon')?.querySelector('.panel-png'),'cabeçalho PNG');
 assert(byId('selection-panel').querySelector('.subject-icon')?.querySelector('.panel-png').getAttribute('data-png-icon')==='lumbercamp');
`);
for(const file of ['predios-v138.png','comandos-v138.png','cubo-v162.png','magicas-v164.png','ingredientes-v164.png']){const bytes=fs.readFileSync(path.join(root,'sprites/ui',file));assert.equal(bytes.subarray(1,4).toString(),'PNG');assert(fs.readFileSync(path.join(root,'sw.js'),'utf8').includes(file));}
console.log('PAINÉIS PNG: 42 símbolos (+ cubo, tropas mágicas e ingredientes) / 15 construções / 8 treinamentos / custos / cabeçalho / ações de construir / controles simples e PNGs offline OK');

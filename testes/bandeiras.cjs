'use strict';
// V175: bandeiras — receita, sorteio com semente, SVG com recorte, bandeira da vila, do Caldrogo e do Comandante.
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
 const B=Bandeiras;
 assert.equal(B.LISTAS.recortes.length,8);assert(B.LISTAS.padroes.length>=14);assert(B.LISTAS.simbolos.length>=21);assert.equal(B.PALETAS.length,16);
 const a=B.sortear(1234),b=B.sortear(1234),c=B.sortear(999);
 assert.deepEqual(a,b,'mesma semente, mesma bandeira');assert.notDeepEqual(a,c);
 const s=B.svg(a);assert(s.startsWith('<svg')&&s.includes('clipPath')&&s.includes(B.RECORTES[a.recorte].d),'recorte como máscara');
 for(const k of B.LISTAS.simbolos){const t=B.svg({simbolo:k});assert(t.includes('<path'),k);}
 const n=B.normalizar({recorte:'x',padrao:'y',simbolo:'z',paleta:99,escala:5,pequenos:[{tipo:'estrela'},{tipo:'lua'},{tipo:'sol'},{tipo:'nada'}]});
 assert.equal(n.recorte,'retangular');assert.equal(n.padrao,'solido');assert.equal(n.simbolo,'estrela');assert(n.paleta<16);assert(n.escala<=.85);assert.equal(n.pequenos.length,2);
 const v=village;delete v.bandeira;const minha=B.daVila(v);assert(minha&&v.bandeira===minha,'a vila ganha uma bandeira');
 if(v.rival)assert.equal(B.daVila(v.rival).simbolo,'javali','Caldrogo: javali');
 assert.equal(B.daVila({isGnomeFaction:true}).simbolo,'torre','Comandante: torre');
 const nos=Salvar.serializar(v);assert(JSON.stringify(nos).includes(minha.simbolo),'a bandeira vai no save');
 console.log('BANDEIRAS: 8 recortes / '+B.LISTAS.padroes.length+' padrões / '+B.LISTAS.simbolos.length+' símbolos / 16 paletas / semente / recorte-máscara / vilas / save OK');
}`);

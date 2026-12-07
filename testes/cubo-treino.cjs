"use strict";
// V162: o Quinteto do Cubo entra no jogo — treinado na Fundição; os 5 saem no mesmo esquadrão e lançam o cubo juntos
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
const v=village;if(v.ai)v.ai.update=()=>{};
assert(BUILDINGS.fundicao.trains.includes('compressores'),'a Fundição treina o Quinteto do Cubo');
assert(BUILDINGS.fundicao.trains.length<=TRAIN_KEYS.length,'cabe nas teclas');
const f={kind:'fundicao',done:true,queue:[],x:v.hall.x+8,y:v.hall.y+2,size:3,hp:2100,maxHp:2100,training:0,team:'jogador'};
v.hall.level=Math.max(3,v.hall.level);for(const k in v.stock)v.stock[k]=9999;v.popCap=999;
v.buildings.push(f);
assert.equal(v.trainSquad(f,'compressores'),null,'treina');
const antes=v.units.filter(u=>u.type==='compressor').length;
for(let i=0;i<Math.ceil(SQUADS.compressores.time/.1)+40;i++){v.hall.hp=v.hall.maxHp;v.navigationQueue?.().beginFrame();v.update(.1);}
const novos=v.units.filter(u=>u.type==='compressor').slice(antes);
assert.equal(novos.length,5,'saem 5 compressores: '+novos.length);
assert(novos.every(u=>u.squad&&u.squad===novos[0].squad),'no mesmo esquadrão');
assert.equal(Compressao.membros(v,novos[0]).length,5,'o grupo lança junto');
assert(squadButtons(f).includes('sq-compressores'),'botão no painel da Fundição');
}`);
console.log('CUBO NO JOGO: Fundição treina o Quinteto do Cubo / saem 5 no mesmo esquadrão / lançam juntos OK');

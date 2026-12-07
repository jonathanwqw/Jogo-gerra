"use strict";
// V162/V163: tropas mágicas no Santuário Arcano — valor normal + ingredientes do Comandante; os 5 saem no mesmo esquadrão e lançam o cubo juntos
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
const v=village;if(v.ai)v.ai.update=()=>{};
const MAG=['raiozeiros','geleiros','druidas','aguadeiros','lancachamas','compressores'];
assert.deepEqual([...BUILDINGS.santuario.trains],MAG,'o Santuário treina as 6 tropas mágicas');
assert(!BUILDINGS.fundicao.trains.includes('compressores')&&!BUILDINGS.quartel?.trains?.some(k=>MAG.includes(k)),'só no Santuário');
assert(BUILDINGS.santuario.trains.length<=TRAIN_KEYS.length,'cabe nas teclas (Q W E R T Y)');
for(const k of MAG){const r=ALQUIMIA.tropas[k],tot=Object.values(r).reduce((a,b)=>a+b,0);assert(tot>=75,'receita grande '+k+': '+tot);assert(Object.keys(SQUADS[k].cost).length,'tem o valor normal '+k);}
const f={kind:'santuario',done:true,queue:[],x:v.hall.x+8,y:v.hall.y+2,size:2,hp:1200,maxHp:1200,training:0,team:'jogador'};
v.hall.level=Math.max(3,v.hall.level);for(const k in v.stock)v.stock[k]=9999;v.popCap=999;
v.buildings.push(f);
const ing=v.alchemyStock();for(const k in ing)ing[k]=0;
const sem=v.trainSquad(f,'compressores');assert(/ingredientes/.test(sem||''),'sem ingredientes não treina: '+sem);assert.equal(f.queue.length,0);
for(const k in ing)ing[k]=500;const ouro0=v.stock.ouro;
assert.equal(v.trainSquad(f,'compressores'),null,'treina');
assert.equal(ing.fungo,500-ALQUIMIA.tropas.compressores.fungo,'gasta fungo');assert.equal(ing.poOuro,500-45,'gasta pó de ouro');assert(v.stock.ouro<ouro0,'gasta o valor normal também');
// cancelar devolve tudo
assert.equal(v.trainSquad(f,'druidas'),null);v.cancelSquad(f);assert.equal(ing.ervas,500-20,'cancelar devolve os ingredientes');
const antes=v.units.filter(u=>u.type==='compressor').length;
for(let i=0;i<Math.ceil(SQUADS.compressores.time/.1)+40;i++){v.hall.hp=v.hall.maxHp;v.navigationQueue?.().beginFrame();v.update(.1);}
const novos=v.units.filter(u=>u.type==='compressor').slice(antes);
assert.equal(novos.length,5,'saem 5 compressores: '+novos.length);
assert(novos.every(u=>u.squad&&u.squad===novos[0].squad),'no mesmo esquadrão');
assert.equal(Compressao.membros(v,novos[0]).length,5,'o grupo lança junto');
const html=buildingMarkup(f);for(const k of MAG)assert(html.includes('sq-'+k),'botão '+k);assert(html.includes('cmd-ingredientes'),'receita no botão');assert(html.includes('pot-buy-'),'as poções continuam no painel');
}`);
console.log('TROPAS MÁGICAS: Santuário treina as 6 / receitas grandes / sem ingredientes não treina / gasta e devolve / painel com poções + tropas / saem 5 no mesmo esquadrão / lançam juntos OK');

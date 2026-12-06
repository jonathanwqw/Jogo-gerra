'use strict';
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
 const v=village;v.hall.level=2;v.stock.madeira=v.stock.pedra=v.stock.ouro=5000;
 let spot=null;for(let r=5;r<20&&!spot;r++)for(let y=v.hall.y-r;y<v.hall.y+r&&!spot;y++)for(let x=v.hall.x-r;x<v.hall.x+r&&!spot;x++)if(!v.placementProblem(x,y,2,'santuario'))spot=[x,y];
 const b=v.placeBuilding('santuario',...spot,[],true);v.completeHouse(b);
 const stock=v.alchemyStock();for(const k of Object.keys(stock))stock[k]=100;
 const gold=v.stock.ouro;for(const [k,recipe]of Object.entries(ALQUIMIA.receitas)){const old={...stock},had=v.potionStock()[k];assert.equal(v.buyPotion(k),null);assert.equal(v.potionStock()[k],had+1);for(const m of Object.keys(stock))assert.equal(stock[m],old[m]-(recipe[m]||0));}assert.equal(v.stock.ouro,gold,'craft usa ingredientes');
 v.potions={cura:0,furia:0,celeridade:0};updateInterface();assert.equal(byId('potion-shop-notice').textContent,'?');for(const k of Object.keys(stock))stock[k]=0;updateInterface();assert(byId('potion-shop-notice').hidden);assert(v.buyPotion('cura'));
 setSelection({kind:'building',building:b});updateInterface();assert(selectionPanel.textContent.includes('Preparar 1'));assert(byId('ingredient-fungo'));
 assert(!BUILD_MENU.some(x=>ALQUIMIA.postos[x.id]));assert(v.buildRequirement('coletoraCasca'));assert(v.assignAlchemy(v.workers[0],b));
 console.log('ALQUIMIA: três receitas preservadas / consumo exato / sem gasto de ouro no preparo / avisos / Santuário / coleta pertence à vila gnoma OK');
}`);

'use strict';
// V173: prédio demolido não continua sendo atacado (os inimigos largam o alvo).
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
 const v=village;if(v.ai)v.ai.update=()=>{};v.hall.level=2;for(const k in v.stock)v.stock[k]=9999;
 let spot=null;for(let r=6;r<25&&!spot;r++)for(let y=v.hall.y-r;y<v.hall.y+r&&!spot;y++)for(let x=v.hall.x-r;x<v.hall.x+r&&!spot;x++)if(!v.placementProblem(x,y,3,'quartel'))spot=[x,y];
 const q=v.placeBuilding('quartel',...spot,[],true);q.done=true;q.progress=1;q.hp=q.maxHp||q.hp;
 const e=v.makeUnit('espadachim','rival',q.x+4,q.y+1);v.attackWith({members:[e]},q);
 for(let i=0;i<60;i++)v.update(.05);
 assert.equal(e.target,q,'atacando o quartel');
 v.removeBuilding(q);
 assert(q.dead&&!v.isAlive(q),'demolido = morto');assert.notEqual(e.target,q,'largou o alvo');
 const hp=q.hp;for(let i=0;i<40;i++)v.update(.05);assert.notEqual(e.target,q);
 console.log('DEMOLIR: prédio demolido sai do jogo para os inimigos também OK');
}`);

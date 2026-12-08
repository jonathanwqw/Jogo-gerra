'use strict';
// V170: dragãozinho — bola de fogo com dano em área (cheio no centro, metade em volta), voa (spec.voa).
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
 const v=village;if(v.ai)v.ai.update=()=>{};
 assert.equal(UNIT_TYPES.dragao.projectile,'bolaFogo');assert(UNIT_TYPES.dragao.voa);assert(UNIT_TYPES.dragao.splash>1);
 assert.equal(SQUADS.dragoes.unit,'dragao');
 const sq=TropasMagicas.tropa(v,'dragoes',1,0);const d=sq.members[0];
 const a=v.makeUnit('espadachim','inimigo',d.x+3,d.y),b=v.makeUnit('espadachim','inimigo',d.x+3.9,d.y+.3),c=v.makeUnit('espadachim','inimigo',d.x+6,d.y);
 for(const e of [a,b,c])e.cooldown=999;d.cooldown=999;
 const hp=[a.hp,b.hp,c.hp];
 v.shoot(d,a,militarySpec(v,d),38);const p=v.projectiles[v.projectiles.length-1];
 assert(Math.hypot(p.x0-d.x,p.y0-d.y)>.4,'a bola sai da boca, à frente do dragão');assert.equal(p.x1,a.x,'mira no alvo');
 for(let i=0;i<30;i++)v.update(.05);
 const dano=hp[0]-a.hp,lado=hp[1]-b.hp;
 assert(dano>=10,'o alvo leva o dano cheio: '+dano);assert(lado>0&&lado<dano,'quem está do lado leva metade: '+lado+' (alvo '+dano+')');
 assert.equal(c.hp,hp[2],'quem está longe não leva nada');
 assert((v.explosoesDragao||[]).length>=1,'explosão registrada para o desenho');
 // desenho não quebra (corpo, bola e explosão)
 const ctx=document.createElement('canvas').getContext('2d');
 DragaoVisual.corpo(ctx,d,1,{attacking:true});DragaoVisual.corpo(ctx,d,1,{attacking:false});DragaoVisual.explosoes(ctx,v);
 console.log('DRAGÃO: bola de fogo sai da boca / dano cheio no alvo / metade em volta / longe não leva / desenho OK');
}`);

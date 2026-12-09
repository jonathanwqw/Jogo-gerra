"use strict";
// V144: Poção do Redemoinho — regra de visão (80% da visão de uma tropa que não seja de cerco),
// estoque inicial, desmonte em ré e destruição de construções inimigas, Centro só perde vida.
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
Village.prototype.sound=()=>{};
const v=village;if(v.ai)v.ai.update=()=>{};
const step=s=>{for(let i=0;i<s*20;i++){v.hall.hp=v.hall.maxHp;v.navigationQueue?.().beginFrame();v.update(.05);}};
assert.equal(v.potionStock().redemoinho,POCOES.inicialTeste,'nasce com 2 para testes');v.potionStock().redemoinho=1;
assert(POCOES.tipos.redemoinho.especial);assert(pocoesPreparaveis().some(([k])=>k==='redemoinho'),'prepara no Santuário');assert.deepEqual(ALQUIMIA.receitas.redemoinho,{casca:12,ervas:10,fungo:8,poOuro:8});
// uma casa do rival num lugar livre perto do Centro do jogador
v.rival.stock={comida:9999,madeira:9999,pedra:9999,ouro:9999};
let casa=null;
for(let r=8;r<30&&!casa;r++)for(let a=0;a<16&&!casa;a++){const x=Math.round(v.hall.x+2+Math.cos(a/16*6.283)*r),y=Math.round(v.hall.y+2+Math.sin(a/16*6.283)*r);const b=v.rival.placeBuilding('casa',x,y,[],true);if(b&&typeof b==='object'){casa=b;}}
assert(casa,'casa rival posicionada');casa.done=true;casa.progress=1;casa.hp=casa.maxHp;
const C=[casa.x+1,casa.y+1];
// sem tropa: não pode
assert(Redemoinho.podeJogar(v,...C),'sem tropa não joga');
// só uma bombarda perto: não pode (cerco não conta)
const bomb=v.makeUnit('bombarda','jogador',C[0]+1.5,C[1]+3);
assert(Redemoinho.podeJogar(v,...C),'bombarda não dá visão para o Redemoinho');
bomb.dead=true;v.units=v.units.filter(u=>u!==bomb);
// lanceiro a 3 casas: visão 4 × 0,8 = 3,2 → pode; a 3,5 casas → não pode
const lan=v.makeUnit('lanceiro','jogador',C[0],C[1]+3.5);
assert(Redemoinho.podeJogar(v,...C),'fora de 80% da visão');
lan.x=C[0];lan.y=C[1]+3;
assert.equal(Redemoinho.podeJogar(v,...C),null,'dentro de 80% da visão');
// arremesso pela regra comum das poções
assert(v.throwPotion('redemoinho',C[0]+.6,C[1]+.6));assert.equal(v.potionStock().redemoinho,0);
assert(!v.throwPotion('redemoinho',C[0],C[1]),'sem estoque');
const w=v.whirls[0];assert.equal(w.fase,'queda');
step(REDEMOINHO.queda+.1);assert.equal(w.fase,'forma');
step(REDEMOINHO.forma+.3);assert.equal(w.fase,'devorando','agarrou a casa');assert.equal(casa._redemoinho,w);
const meio=w.duracao/2;step(meio);assert(!casa.dead&&casa.hp>0,'ainda de pé no meio do desmonte');assert(w.prog>.2&&w.prog<.8);
step(meio+.2);assert(casa.dead,'casa destruída');assert(!v.rival.buildings.includes(casa));
step(REDEMOINHO.vagar+REDEMOINHO.dissipa+1);assert.equal(v.whirls.length,0,'o redemoinho acaba');
// o Centro do rival não desmonta: perde 25%
const rh=v.rival.hall;v.potionStock().redemoinho=1;lan.x=rh.x+2;lan.y=rh.y+HALL_SIZE+2;rh.hp=rh.maxHp;
assert(v.throwPotion('redemoinho',rh.x+2,rh.y+HALL_SIZE+.3));
step(REDEMOINHO.queda+REDEMOINHO.forma+REDEMOINHO.desmonte+.55*HALL_SIZE+2);
assert(!rh.dead,'Centro continua de pé');assert(Math.abs(rh.hp-rh.maxHp*.75)<rh.maxHp*.02,'Centro perde 25%: '+rh.hp+'/'+rh.maxHp);
// as próprias construções nunca são alvo
assert(!Redemoinho.alvos(v).some(b=>b.team==='jogador'||b===v.hall));
}`);
console.log('REDEMOINHO: estoque inicial / visão 80% / cerco não conta / queda, forma, devora, desmonta / casa destruída / Centro −25% / nunca o que é seu OK');

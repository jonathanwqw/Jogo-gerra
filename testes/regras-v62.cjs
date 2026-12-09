'use strict';
const {boot}=require('./interface.cjs');
boot().run(`{
const w=new Village();w.startRival();
assert.equal(UNIT_TYPES.arqueiro.range,8);assert(UNIT_TYPES.arqueiro.los>=8);
for(const v of [w,w.rival]){
 v.stock.madeira=v.stock.ouro=v.stock.comida=10000;
 const b={kind:'quartel',done:true,queue:[],x:10,y:10,size:3};
 const heavy={kind:'fundicao',done:true,queue:[],x:10,y:10,size:3};
 for(let level=1;level<=4;level++){
  v.hall.level=level;
  assert.equal(Boolean(v.buildRequirement('cais')),level<2);
  assert.equal(Boolean(v.buildRequirement('fundicao')),level<3);
  const money=JSON.stringify(v.stock);
  const result=v.trainSquad(b,'arqueiros');assert.equal(Boolean(result),level<2);
  if(level<2)assert.equal(JSON.stringify(v.stock),money);
  b.queue.length=0;
  assert.equal(Boolean(v.trainSquad(heavy,'bombarda')),level<3);heavy.queue.length=0;
  assert.equal(Boolean(v.trainSquad(heavy,'catapulta')),level<3);heavy.queue.length=0;
  if(level<2)assert(v.trainFishingBoat().includes('nível 2'));
 }
}
const spear={type:'lanceiro'}, horse={type:'cavaleiro'}, foot={type:'espadachim'}, base=w.calcDamage(UNIT_TYPES.lanceiro,horse);
const oldRandom=Math.random;
try{for(let i=0;i<100;i++){Math.random=()=>i/100;assert.equal(w.meleeHitDamage(spear,horse),i<25?Math.round(base*1.5):base);assert.equal(w.meleeHitDamage(spear,foot),w.calcDamage(UNIT_TYPES.lanceiro,foot));assert.equal(w.meleeHitDamage({type:'espadachim'},horse),w.calcDamage(UNIT_TYPES.espadachim,horse));}}finally{Math.random=oldRandom;}
const victim=w.makeUnit('espadachim','rival',25,25), hp=victim.hp;let indicators=0;w.effect=()=>indicators++;w.damage(victim,5,null,0);assert.equal(victim.hp,hp-5);assert.equal(indicators,0);
console.log('V62: ambos os lados / níveis de cais, arqueiros e cerco / 25% crítico de 150% contra montados / dano interno sem texto OK');
}`);

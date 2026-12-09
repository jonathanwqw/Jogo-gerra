'use strict';
const {boot}=require('./interface.cjs');
boot().run(`{
const w=new Village();w.startRival();
const p=w.makeUnit('espadachim','jogador',25,25), r=w.makeUnit('espadachim','rival',30,30);
const near=(a,b)=>assert(Math.abs(a-b)<1e-8, a+' != '+b);
const base=UNIT_TYPES.espadachim;
for(let l=1;l<=5;l++){
 w.hall.level=l; w.rival.hall.level=1;
 const f=1+(l-1)*.1,s=militarySpec(w,p);
 for(const k of ['hp','attack','range','speed','los'])near(s[k],base[k]*f);
 near(s.armor[1],base.armor[1]*f);near(s.reload,base.reload/f);
 near(w.carryCapacity('comida'),10+(l-1)*.5);near(w.rival.carryCapacity('comida'),10);
 assert.strictEqual(militarySpec(w,r),base); assert.strictEqual(militarySpec(w,{type:'lobo',team:'fera'}),UNIT_TYPES.lobo);
 const newborn=w.makeUnit('espadachim','jogador',25,25);near(newborn.hp,base.hp*f);
 const archer=militarySpec(w,{type:'arqueiro',team:'jogador'});near(archer.accuracy,Math.min(1,.8*f));
}
p.hp=20;syncMilitaryHealth(p,militarySpec(w,p));near(p.hp,28);near(p.maxHp,56);syncMilitaryHealth(p,militarySpec(w,p));near(p.hp,28);
w.hall.level=1;w.rival.hall.level=3;near(militarySpec(w,r).attack,4.8);near(w.rival.carryCapacity('comida'),11);
assert.equal(w.calcDamage(militarySpec(w,p),r),4);near(w.calcDamage(militarySpec(w,r),p),4.8);
assert.equal(HallV67.width,320);assert.equal(HALL_SIZE,4);console.log('V67: bonus 1–5, facções independentes, vida proporcional, carga e atributos OK');
}`);

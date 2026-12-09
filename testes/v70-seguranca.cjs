'use strict';
const {boot}=require('./interface.cjs');
boot().run(`{
const v=new Village();v.startRival();v.units.length=0;v.sound=()=>{};v.water=null;v.rival.water=null;v.nodes.clear();
const x=v.hall.x+10,y=v.hall.y+5;let a=v.makeUnit('espadachim','jogador',x+.5,y+.5),e=v.makeUnit('bandido','inimigo',x+3.5,y+.5);e.hp=e.maxHp=4000;
function step(n){for(let i=0;i<n;i++){v.time+=.05;v.updateUnit(a,.05);v.navigationQueue().pump(.05);}}
v.setStance([a],'defesa');const h=a.guardPoint.slice();step(90);assert(a.x>h[0]+1,'defesa persegue');assert(a.target===e);e.x=x+9;step(150);assert(Math.hypot(a.x-h[0],a.y-h[1])<.25,'retorna ao ponto');
e.x=x+1.5;v.damage(a,1,e,0);assert.equal(a.target,e,'revida atacante');
v.setStance([a],'ataque');assert.equal(militaryLeash(a,militarySpec(v,a)),5);const c=v.makeUnit('bombarda','jogador',x+.5,y+.5);assert.equal(militaryLeash(c,militarySpec(v,c)),7);assert.equal(militaryLeash({type:'catapulta'},UNIT_TYPES.catapulta),4.5);
// Verifica deslocamento real de cerco, não só a fórmula.
v.units.length=0;v.nodes.clear();const g=v.makeUnit('bombarda','jogador',x+.5,y+.5), foe=v.makeUnit('bandido','inimigo',x+13.5,y+.5);foe.hp=foe.maxHp=4000;v.setStance([g],'defesa');const gh=g.guardPoint.slice();
for(let i=0;i<200;i++){v.time+=.05;v.updateUnit(g,.05);v.navigationQueue().pump(.05);assert(Math.hypot(g.x-gh[0],g.y-gh[1])<=7.001);}
assert(g.x>gh[0]+.2,'canhão aproxima quando necessário');foe.x=x+25;
for(let i=0;i<250;i++){v.time+=.05;v.updateUnit(g,.05);v.navigationQueue().pump(.05);}
assert(Math.hypot(g.x-gh[0],g.y-gh[1])<.25,'canhão retorna');
v.units.length=0;const w=v.workers[0],w2=v.workers[1];v.clear(w);v.clear(w2);w.x=x+.5;w.y=y+.5;w2.x=x+1.5;w2.y=y+.5;const n={x:x+3,y:y,type:'madeira',amount:500},n2={x:x+4,y:y,type:'madeira',amount:500};v.nodes.set(indexOfTile(n.x,n.y),n);v.nodes.set(indexOfTile(n2.x,n2.y),n2);/* V89: madeira exige madeireira */v.stock.madeira=500;{const mp=(()=>{for(let r=3;r<9;r++)for(let yy=y-r;yy<=y+r;yy++)for(let xx=x-r;xx<=x+r;xx++)if(!v.placementProblem(xx,yy,2,'madeireira'))return [xx,yy];})();v.completeHouse(v.placeBuilding('madeireira',...mp,[],true));}assert(v.gather(w,n));assert(v.gather(w2,n));/* V73: podem dividir a mesma árvore, cada um num lado */assert.notDeepStrictEqual(w.workSlot,w2.workSlot);assert.strictEqual(w.jz,w2.jz);
const attacker=v.makeUnit('bandido','inimigo',w.x+1,w.y);v.rebuildCombatIndex();v.updateWorker(w,.05);assert(w.refuge);assert(w.refugeSlot);assert(w.task==='refugio');v.updateWorker(w2,.05);assert(w2.refuge);assert.notDeepStrictEqual(w.refugeSlot,w2.refugeSlot);v.units.length=0;v.rebuildCombatIndex();for(let i=0;i<1000;i++){v.time+=.05;v.navigationQueue().pump(.05);v.updateWorker(w,.05);v.updateWorker(w2,.05);}assert.equal(w.state,'refugiado');assert.equal(w2.state,'refugiado');assert(Math.hypot(w.x-w2.x,w.y-w2.y)>.4);assert(Math.abs(w.y-(v.hall.y+HALL_SIZE+.5))<=5);
console.log('V70: defesa persegue e retorna, retaliação, limites de ataque/cerco, coleta e refúgio distintos OK');
}`);

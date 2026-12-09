"use strict";
// V153: Poção da Rebelião — 10 espadachins fantasmas, metade da vida, mesmo dano, 2 minutos.
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
Village.prototype.sound=()=>{};
const v=village;if(v.ai)v.ai.update=()=>{};
assert.deepEqual(ALQUIMIA.receitas.rebeliao,{poOuro:14,fungo:10,ervas:8,casca:8});
assert(pocoesPreparaveis().some(([k])=>k==='rebeliao'));assert.equal(v.potionStock().rebeliao,2);
for(const m of Object.keys(ALQUIMIA.receitas.rebeliao))assert(GNOME_GOODS[m],'o Comandante vende '+m);
let P=null;for(let r=8;r<45&&!P;r++)for(let a=0;a<16&&!P;a++){const x=Math.round(v.hall.x+2+Math.cos(a/16*6.283)*r),y=Math.round(v.hall.y+2+Math.sin(a/16*6.283)*r);let ok=true;for(let dx=-5;dx<=5;dx++)for(let dy=-3;dy<=3;dy++)if(!inside(x+dx,y+dy)||v.blocked(x+dx,y+dy))ok=false;if(ok)P=[x+.5,y+.5];}
const passo=(s,f)=>{for(let i=0;i<s*20;i++){f?.();v.hall.hp=v.hall.maxHp;v.navigationQueue?.().beginFrame();v.update(.05);}};
assert(Rebeliao.podeJogar(v,...P),'sem tropa não joga');
const vigia=v.makeUnit('arqueiro','jogador',P[0]-3,P[1]);
const pop0=v.population,esq0=v.squads.length;
assert(v.throwPotion('rebeliao',...P));assert.equal(v.potionStock().rebeliao,1);
const f=v.units.filter(u=>u.fantasma);assert.equal(f.length,10,'10 fantasmas');
assert(f.every(u=>u.type==='espadachim'&&u.team==='jogador'),'espadachins seus');
assert.equal(v.population,pop0,'não ocupam população');assert.equal(v.squads.length,esq0+1,'viram uma tropa selecionável');
const sq=v.squads.at(-1);assert.equal(sq.members.length,10);assert.equal(sq.name,'Einherjar');
passo(1);
const real=v.makeUnit('espadachim','jogador',P[0]-20,P[1]-20);passo(.1);
assert(Math.abs(f[0].maxHp-real.maxHp/2)<1e-6,'metade da vida: '+f[0].maxHp+' x '+real.maxHp);
const alvo=v.makeUnit('espadachim','rival',P[0]+30,P[1]+30);
assert.equal(v.meleeHitDamage(f[0],alvo),v.meleeHitDamage(real,alvo),'mesmo dano');
real.x=P[0]-40;
// obedecem a ordens como tropa
v.moveSquad(sq,P[0]+3,P[1]);passo(4);assert(f.filter(u=>!u.dead).some(u=>u.x>P[0]+1.5),'andaram com a ordem');
// morre em luta: some sem corpo
const nC=v.corpses.length;f[0].hp=1;v.damage(f[0],5,alvo,0);passo(.1);
assert(f[0].dead,'morreu');assert.equal(v.corpses.filter(c=>Math.hypot(c.x-f[0].x,c.y-f[0].y)<.01).length,0,'sem corpo');
// 2 minutos e se desfazem, sem corpo, sem "tropa derrotada"
const msgs=[];const om=v.onMessage;v.onMessage=m=>msgs.push(m);
const cura=()=>{for(const u of f)if(!u.dead)u.hp=u.maxHp;};v.units=v.units.filter(u=>u===vigia||u.fantasma||u.team==='jogador');passo(f[1].fantasmaAte-v.time-3,cura);assert.equal(v.units.filter(u=>u.fantasma).length,9,'ainda estão aqui antes de 2 min: '+v.units.filter(u=>u.fantasma).length+' '+f.map(u=>u.dead?'m'+Math.round(u.hp):'v').join(''));
passo(5,cura);assert.equal(v.units.filter(u=>u.fantasma).length,0,'sumiram aos 2 min');
assert.equal(v.corpses.length,nC,'nenhum corpo');assert(!msgs.some(m=>/derrotada/.test(m)),'sem "tropa derrotada"');assert(msgs.some(m=>/voltaram a Valhalla/.test(m)));
assert(!v.squads.includes(sq),'a tropa saiu da lista');
passo(2);assert.equal((v.rebelioes||[]).length,0);v.onMessage=om;
console.log('REBELIÃO: receita / 10 fantasmas seus em tropa / metade da vida, mesmo dano / fora da população / obedecem / morrem sem corpo / 2 min e somem OK');
}`);

"use strict";
// V90: Santuário Arcano e poções (Cura, Fúria, Celeridade) — compra só com ouro (3 por vez), arremesso, círculo de efeito.
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
Village.prototype.sound=()=>{};
const v=village;if(v.ai)v.ai.update=()=>{};
const step=s=>{for(let i=0;i<s*20;i++){v.hall.hp=v.hall.maxHp;v.navigationQueue?.().beginFrame();v.update(.05);}};
// 1. definições
assert.equal(BUILDINGS.santuario.name,'Santuário Arcano');assert.deepEqual(Object.keys(POCOES.tipos),['cura','furia','celeridade','redemoinho','raio','raizes','areia','nevoa','gelo','veneno','rebeliao']);assert.deepEqual(pocoesPreparaveis().map(([k])=>k),['cura','furia','celeridade','redemoinho','raio','raizes','areia','nevoa','gelo','veneno','rebeliao']);
for(const [,t] of pocoesPreparaveis())assert(t.preco>0);
// 2. sem santuário não compra
for(const k of Object.keys(POCOES.tipos)){assert.equal(v.potionStock()[k],2);v.potionStock()[k]=0;}
v.stock.ouro=1000;assert(/Construa o Santuário/.test(v.buyPotion('cura')));assert.equal(v.potionStock().cura,0);
// 3. com santuário: ingredientes e gnomos; uma unidade por preparo
v.stock.madeira=v.stock.pedra=v.stock.ouro=5000;v.hall.level=2;
const H=[v.hall.x,v.hall.y];let spot=null;
for(let r=4;r<20&&!spot;r++)for(let y=H[1]-r;y<=H[1]+r&&!spot;y++)for(let x=H[0]-r;x<=H[0]+r&&!spot;x++)if(!v.placementProblem(x,y,2,'santuario'))spot=[x,y];
const s=v.placeBuilding('santuario',...spot,[],true);assert.equal(typeof s,'object',String(s));v.completeHouse(s);
assert(v.hasSanctuary());
v.jornada={gnomosDesbloqueados:true,atualizar(){}};for(const k of Object.keys(v.alchemyStock()))v.ingredients[k]=100;
const m0=v.stock.madeira,o0=v.stock.ouro;assert.equal(v.buyPotion('furia'),null);
assert.equal(v.potionStock().furia,1);assert.equal(v.stock.ouro,o0);assert.equal(v.stock.madeira,m0,'só ouro');
v.ingredients.ervas=0;assert(/ingredientes/.test(v.buyPotion('cura')));assert.equal(v.potionStock().cura,0);v.ingredients.ervas=100;
v.stock.ouro=5000;for(let i=0;i<3;i++){v.buyPotion('cura');v.buyPotion('celeridade');}
// 4. arremesso consome 1; sem unidade, não joga
const P=[H[0]-6,H[1]+8];
const a=v.makeUnit('espadachim','jogador',P[0],P[1]),far=v.makeUnit('espadachim','jogador',P[0]+12,P[1]),foe=v.makeUnit('espadachim','rival',P[0]+.5,P[1]);
for(const u of [a,far,foe]){u.hp=u.maxHp*.2;u.order=null;}
const hp0=[a.hp,far.hp,foe.hp];
assert(v.throwPotion('cura',P[0],P[1]));assert.equal(v.potionStock().cura,2);
v.potions.furia=0;assert.equal(v.throwPotion('furia',P[0],P[1]),false,'sem fúria');v.potions.furia=3;
// 5. cura: só depois da queda, só os meus no círculo
step(.3);assert.equal(a.hp,hp0[0],'ainda caindo');
let ok=true;for(let i=0;i<60;i++){a.x=P[0];a.y=P[1];far.x=P[0]+12;far.y=P[1];foe.x=P[0];foe.y=P[1]+3;foe.hp=hp0[2];v.navigationQueue?.().beginFrame();v.update(.05);}
assert(a.hp>hp0[0]+a.maxHp*.15,'curou: '+a.hp+' max '+a.maxHp+' pulsos '+v.potionZones.map(z=>z.pulses)+' foe '+foe.hp);assert(far.hp<=hp0[1]+1e-6,'fora do círculo não cura');const fz=v.potionZones[0];foe.x=P[0];foe.y=P[1]+3;foe.hp=1;fz.nextPulse=v.time;v.update(.05);assert.equal(foe.hp,1,'inimigo não cura');
// 6. fúria: +50% de dano dentro
const d0=v.meleeHitDamage(a,foe);v.throwPotion('furia',P[0],P[1]);step(POCOES.fall+.2);a.x=P[0];a.y=P[1];step(.1);
assert(a._fury>v.time);assert.equal(v.meleeHitDamage(a,foe),Math.round(d0*1.5));assert(!(foe._fury>v.time),'inimigo não ganha fúria');
// 7. celeridade: +60% de velocidade
v.throwPotion('celeridade',P[0],P[1]);step(POCOES.fall+.2);a.x=P[0];a.y=P[1];step(.1);assert(a._haste>v.time);
a.x=P[0];a.y=P[1];a.goal=[P[0]+3,P[1]];a.route=[];const x0=a.x;v.moveUnit(a,.1,1,0);const fast=a.x-x0;
a._haste=0;a.x=P[0];a.y=P[1];a.goal=[P[0]+3,P[1]];a.route=[];v.moveUnit(a,.1,1,0);const slow=a.x-P[0];
assert(fast>slow*1.4,'mais rápido: '+fast+' vs '+slow);
// 8. expira
step(POCOES.duration+POCOES.fade+2);assert.equal(v.potionZones.length,0,'círculos somem');a.x=P[0];a.y=P[1];step(.5);assert(!(a._fury>v.time)&&!(a._haste>v.time));
// 9. interface: botão da loja abaixo do Rival, leque com 3 e contadores
const btn=document.getElementById('potion-shop');assert(btn);btn.click();const fan=document.getElementById('potion-fan');
assert.equal(fan.hidden,false);assert.equal(fan.querySelectorAll('button[data-pocao]').length,11);
// 10. V93: 20 s de efeito + 5 s sumindo aos poucos (sem efeito no fim); barra de vida da Cura
assert.equal(POCOES.duration,20);assert.equal(POCOES.fade,5);assert.equal(POCOES.grow,1.03);
v.potions.furia=1;v.throwPotion('furia',P[0],P[1]);const zf=v.potionZones.at(-1);
step(POCOES.fall+POCOES.duration+1);a.x=P[0];a.y=P[1];step(.5);assert(!(a._fury>v.time),'acabou o efeito');assert(v.potionZones.includes(zf),'círculo ainda sumindo');
step(POCOES.fade+1);assert(!v.potionZones.includes(zf),'sumiu depois do fade');
v.potions.cura=1;v.throwPotion('cura',P[0],P[1]);step(POCOES.fall+.3);a.x=P[0];a.y=P[1];step(.1);assert(v.time-a._inHeal<.2,'marcado para mostrar a vida');
console.log('pocoes ok');
}`);

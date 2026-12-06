"use strict";
// V149: Poção de Areia Movediça — afunda quem está no círculo (inimigo e, se jogar em cima, o seu);
// suas tropas contornam a areia, o inimigo entra; engole quem afunda inteiro; receita no Santuário.
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
Village.prototype.sound=()=>{};
const v=village;if(v.ai)v.ai.update=()=>{};
assert.equal(v.potionStock().areia,2,'começa com 2 (teste)');
assert.deepEqual(ALQUIMIA.receitas.areia,{fungo:10,poOuro:6,ervas:6,casca:4},'receita');
assert(POCOES.tipos.areia.especial&&pocoesPreparaveis().some(([k])=>k==='areia'),'preparável no Santuário');
let P=null;for(let r=8;r<45&&!P;r++)for(let a=0;a<16&&!P;a++){const x=Math.round(v.hall.x+2+Math.cos(a/16*6.283)*r),y=Math.round(v.hall.y+2+Math.sin(a/16*6.283)*r);let ok=true;for(let dx=-5;dx<=5;dx++)for(let dy=-3;dy<=3;dy++)if(!inside(x+dx,y+dy)||v.blocked(x+dx,y+dy))ok=false;if(ok)P=[x+.5,y+.5];}
assert(P,'lugar livre');
const passo=(s,f)=>{for(let i=0;i<s*20;i++){f?.();v.hall.hp=v.hall.maxHp;v.navigationQueue?.().beginFrame();v.update(.05);}};
const inimigo=v.makeUnit('espadachim','rival',P[0]+.5,P[1]);
assert(AreiaMovedica.podeJogar(v,...P),'sem tropa sua não joga');
const vigia=v.makeUnit('arqueiro','jogador',P[0]-5,P[1]-1);vigia.hp=vigia.maxHp=99999;
const meu=v.makeUnit('espadachim','jogador',P[0]-.6,P[1]+.4);meu.hp=meu.maxHp=99999; // jogaram EM CIMA dele
assert.equal(AreiaMovedica.podeJogar(v,...P),null);
assert(AreiaMovedica.tropaDentro(v,...P),'mira avisa: tropa sua no círculo');
const prende=()=>{for(const u of [inimigo,meu]){if(!u.dead){u.target=null;u.route=[];u.goal=null;}}vigia.target=null;vigia.route=[];vigia.x=P[0]-5;vigia.y=P[1]-1;};
assert(v.throwPotion('areia',...P));assert.equal(v.potionStock().areia,1);
const z=v.areias[0];passo(AREIA.formar+.2,prende);
assert(AreiaMovedica.raio(z,v.time)>=AREIA.area-.01,'areia aberta');
assert(inimigo._sink>0,'inimigo afunda');assert(meu._sink>0,'jogou em cima: o seu afunda também');
const hp0=meu.hp;passo(1.2,prende);assert(meu.hp<hp0,'perde vida afundando');
// afundado não ataca; anda devagar
assert(inimigo._sink>=AREIA.semAtaque&&inimigo.cooldown>0,'afundado não ataca');
assert(inimigo._sinkSpeed<AREIA.lento,'cada vez mais devagar');
passo(AREIA.afundar,prende);
assert(inimigo.dead,'a areia engole quem afunda inteiro');assert(z.engolidos.length>=1);
assert(!v.fx.some(f=>f.kind==='death'&&Math.hypot(f.x-inimigo.x,f.y-inimigo.y)<.01),'engolido sem jorro de sangue');assert(!v.corpses.some(c=>Math.hypot(c.x-inimigo.x,c.y-inimigo.y)<.01),'sem corpo em cima da areia');
// o chefe forte sobrevive: leva o dano e é cuspido pela metade
v.areias=[];v.potionStock().areia=1;meu.x=P[0]-8;meu.y=P[1]+6;
// as SUAS tropas contornam; o inimigo entra
assert(v.throwPotion('areia',...P));const z2=v.areias[0];
const vem=v.makeUnit('espadachim','jogador',P[0]-4,P[1]+.2);vem.hp=vem.maxHp=99999;
const entra=v.makeUnit('espadachim','rival',P[0]+4,P[1]-.2);entra.hp=entra.maxHp=99999;
let menor=99,menorInimigo=99;
const anda=()=>{prende();vem.target=null;vem.route=[];vem.goal=[P[0]+5,P[1]+.2];entra.target=null;entra.route=[];entra.goal=[P[0]-5,P[1]-.2];};
for(let i=0;i<20*8;i++){anda();v.hall.hp=v.hall.maxHp;v.navigationQueue?.().beginFrame();v.update(.05);menor=Math.min(menor,Math.hypot(vem.x-P[0],vem.y-P[1]));menorInimigo=Math.min(menorInimigo,Math.hypot(entra.x-P[0],entra.y-P[1]));}
assert(menor>=AREIA.area-.05,'sua tropa contorna a areia: '+menor.toFixed(2));
assert(vem.x>P[0]+.5,'e segue para o outro lado: '+vem.x.toFixed(2)+' '+P[0]);
assert(!(vem._sink>0),'sua tropa não afundou');
assert(menorInimigo<AREIA.area-.3,'o inimigo não desvia: '+menorInimigo.toFixed(2));assert(entra._sink>0,'e afunda');
// destino dentro da areia: sua tropa para na borda
z2.t0=v.time-1;const fica=v.makeUnit('lanceiro','jogador',P[0],P[1]-4);fica.hp=fica.maxHp=99999;
globalThis.dbg=[];for(let i=0;i<60;i++){dbg.push(Math.hypot(fica.x-P[0],fica.y-P[1]).toFixed(2));fica.target=null;fica.route=[];if(fica.goal!==null||i===0)fica.goal=[P[0],P[1]];v.hall.hp=v.hall.maxHp;v.navigationQueue?.().beginFrame();v.update(.05);}
assert(Math.hypot(fica.x-P[0],fica.y-P[1])>=AREIA.area-.05,'para na borda');
// some depois do tempo
passo(AREIA.duracao+AREIA.secar+AREIA.subir+1,()=>{entra.target=null;entra.route=[];entra.goal=null;});
assert.equal(v.areias.length,0,'a areia seca e some');
console.log('AREIA MOVEDIÇA: receita no Santuário / afunda inimigo e o seu se jogar em cima / devagar, sem ataque, perde vida / engole sem sangue / sua tropa contorna e para na borda / inimigo não desvia / seca e some OK');
}`);

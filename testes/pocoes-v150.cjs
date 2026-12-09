"use strict";
// V150: Névoa (esconde os seus), Gelo (lento, ataca devagar, +30% de dano), Pântano Venenoso
// (fere e envenena depois de sair). Receitas no Santuário; todo ingrediente de toda poção
// é coletado e vendido pelos aldeões do Comandante.
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
Village.prototype.sound=()=>{};
const v=village;if(v.ai)v.ai.update=()=>{};
// receitas e coleta
assert.deepEqual(ALQUIMIA.receitas.nevoa,{ervas:8,fungo:6,casca:4});assert.deepEqual(ALQUIMIA.receitas.gelo,{poOuro:8,fungo:8,ervas:4});assert.deepEqual(ALQUIMIA.receitas.veneno,{fungo:12,ervas:8,casca:2});
for(const k of Object.keys(POCOES.tipos)){
 assert(ALQUIMIA.receitas[k],'toda poção tem receita: '+k);
 for(const m of Object.keys(ALQUIMIA.receitas[k])){assert(ALQUIMIA.materiais[m],'material conhecido '+m);assert(GNOME_GOODS[m],'o Comandante vende '+m+' ('+k+')');
  assert(Object.values(ALQUIMIA.postos).some(p=>p.material===m),'tem posto de coleta de '+m);}
 assert(pocoesPreparaveis().some(([q])=>q===k),'preparável no Santuário: '+k);
 assert.equal(v.potionStock()[k],2,'2 de cada para teste: '+k);
}
let P=null;for(let r=8;r<45&&!P;r++)for(let a=0;a<16&&!P;a++){const x=Math.round(v.hall.x+2+Math.cos(a/16*6.283)*r),y=Math.round(v.hall.y+2+Math.sin(a/16*6.283)*r);let ok=true;for(let dx=-5;dx<=5;dx++)for(let dy=-3;dy<=3;dy++)if(!inside(x+dx,y+dy)||v.blocked(x+dx,y+dy))ok=false;if(ok)P=[x+.5,y+.5];}
assert(P,'lugar livre');
const passo=(s,f)=>{for(let i=0;i<s*20;i++){f?.();v.hall.hp=v.hall.maxHp;v.navigationQueue?.().beginFrame();v.update(.05);}};
assert(PocoesV150.podeJogar(v,'gelo',...P),'sem tropa sua não joga');
// ---- NÉVOA
const meu=v.makeUnit('espadachim','jogador',P[0]+.3,P[1]);meu.hp=meu.maxHp=99999;
const ini=v.makeUnit('arqueiro','rival',P[0]+4,P[1]);ini.hp=ini.maxHp=99999;
passo(1.5,()=>{meu.route=[];meu.goal=null;meu.target=null;ini.route=[];ini.goal=null;});
assert(ini.target===meu||v.nearestHostile(ini,9)===meu,'sem névoa o inimigo acha o seu');
assert(v.throwPotion('nevoa',...P));assert.equal(v.potionStock().nevoa,1);
passo(1.2,()=>{meu.route=[];meu.goal=null;meu.target=null;ini.route=[];ini.goal=null;});
assert(meu._hiddenUntil>v.time,'escondido na névoa');
let alvo=false;passo(3,()=>{meu.route=[];meu.goal=null;meu.target=null;ini.route=[];ini.goal=null;if(ini.target===meu)alvo=true;});
assert(!alvo,'o inimigo não escolhe quem está na névoa');
assert.equal(v.acquireHostile(ini,9,ini,true),null,'busca de alvo ignora o escondido');
meu.x=P[0]+7;meu.y=P[1]+3;passo(.3);assert(!(meu._hiddenUntil>v.time),'fora da névoa aparece de novo');
v.nevoas=[];meu.x=P[0]-20;meu.y=P[1]-20;ini.x=P[0]+30;ini.y=P[1]+30;
// ---- GELO
const vigia=v.makeUnit('arqueiro','jogador',P[0]-5,P[1]-1);vigia.hp=vigia.maxHp=99999;
const prende=()=>{vigia.target=null;vigia.route=[];vigia.x=P[0]-5;vigia.y=P[1]-1;};
const g1=v.makeUnit('espadachim','rival',P[0]+.4,P[1]);g1.hp=g1.maxHp=99999;
assert(v.throwPotion('gelo',...P));passo(GELO.formar+.2,()=>{prende();g1.route=[];g1.goal=null;g1.target=null;});
assert(g1._frozen>v.time,'congelou');
// anda a 30%
const x0=g1.x;g1.goal=[P[0]+.4,P[1]+3];g1.route=[];v.moveUnit(g1,1,1,0);assert(Math.abs(Math.hypot(g1.x-x0,g1.y-P[1])-GELO.lento)<.02,'anda a 30%');
// +30% de dano (espada) e de poção
const atk=v.makeUnit('espadachim','jogador',P[0],P[1]+1);const normal=(()=>{const f=g1._frozen;g1._frozen=0;const d=v.meleeHitDamage(atk,g1);g1._frozen=f;return d;})();
assert.equal(v.meleeHitDamage(atk,g1),Math.round(normal*GELO.dano),'espada +30%');
const h0=g1.hp;Redemoinho.ferir(v,g1,10,P[0],P[1]);assert(Math.abs(h0-g1.hp-13)<1e-6,'poções +30% no congelado');
// ritmo de ataque pela metade
g1.cooldown=1;passo(.5,()=>{prende();g1.route=[];g1.goal=null;g1.target=null;});assert(g1.cooldown>.7,'ataca na metade do ritmo: '+g1.cooldown);
atk.x=P[0]-20;
// sai do gelo: frio por mais 1,5 s
g1.x=P[0]+6;g1.y=P[1]+4;passo(1,()=>{prende();g1.route=[];g1.goal=null;g1.target=null;});assert(g1._frozen>v.time,'ainda com frio');passo(1,()=>{prende();g1.route=[];g1.goal=null;g1.target=null;});assert(!(g1._frozen>v.time),'esquentou');
// o seu não congela
const meu2=v.makeUnit('lanceiro','jogador',P[0],P[1]);passo(.3,prende);assert(!(meu2._frozen>v.time),'gelo não pega os seus');meu2.x=P[0]-20;
passo(GELO.duracao+GELO.derreter+1,prende);assert.equal(v.gelos.length,0,'derreteu');
g1.x=P[0]+30;
// ---- PÂNTANO VENENOSO
const p1=v.makeUnit('espadachim','rival',P[0]+.3,P[1]);p1.hp=p1.maxHp=1000;
assert(v.throwPotion('veneno',...P));passo(VENENO.formar+.1,()=>{prende();p1.route=[];p1.goal=null;p1.target=null;});
const a=p1.hp;passo(1,()=>{prende();p1.route=[];p1.goal=null;p1.target=null;});assert(a-p1.hp>=VENENO.dps*.85,'fere dentro: '+(a-p1.hp));
assert(p1._poison>v.time,'envenenado');
p1.x=P[0]+7;p1.y=P[1]+3;const b=p1.hp;passo(2,()=>{prende();p1.route=[];p1.goal=null;p1.target=null;});assert(b-p1.hp>=VENENO.dpsFica*2*.85,'continua perdendo vida fora: '+(b-p1.hp));
passo(3,()=>{prende();p1.route=[];p1.goal=null;p1.target=null;});const c=p1.hp;passo(1,()=>{prende();p1.route=[];p1.goal=null;p1.target=null;});assert(c-p1.hp<.01,'o veneno passa');
const meu3=v.makeUnit('lanceiro','jogador',P[0],P[1]);passo(.1,prende);const m3=meu3.hp;passo(.5,prende);assert.equal(meu3.hp,m3,'veneno não pega os seus');assert(!(meu3._poison>v.time));
passo(VENENO.duracao+VENENO.secar+1,prende);assert.equal(v.venenos.length,0,'secou');
console.log('POÇÕES V150: receitas / todos os ingredientes vêm do Comandante / névoa esconde os seus / gelo lento, ritmo ½, +30% / veneno dentro e depois OK');
}`);

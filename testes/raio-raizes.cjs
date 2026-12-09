"use strict";
// V146: Redemoinho fere no círculo; Poção do Raio (golpe em área + corrente de até 6, 3 s cada);
// Poção de Raízes (prende: não anda nem ataca). Regra de visão igual à do Redemoinho.
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
Village.prototype.sound=()=>{};
const v=village;if(v.ai)v.ai.update=()=>{};
const step=s=>{for(let i=0;i<s*20;i++){v.hall.hp=v.hall.maxHp;v.navigationQueue?.().beginFrame();v.update(.05);}};
for(const k of Object.keys(POCOES.tipos))assert.equal(v.potionStock()[k],2,'2 de cada para testes: '+k);v.potionStock().raio=1;v.potionStock().raizes=1;
assert.deepEqual(ALQUIMIA.receitas.raio,{poOuro:10,fungo:8,casca:4});assert.deepEqual(ALQUIMIA.receitas.raizes,{ervas:12,casca:8,fungo:4});
assert.equal(RAIO.golpeDano,Math.round(REDEMOINHO.areaDps*8/2),'golpe = metade do redemoinho');
// um lugar livre longe do Centro
let P=null;for(let r=9;r<30&&!P;r++)for(let a=0;a<16&&!P;a++){const x=Math.round(v.hall.x+2+Math.cos(a/16*6.283)*r),y=Math.round(v.hall.y+2+Math.sin(a/16*6.283)*r);let ok=true;for(let dx=-4;dx<=4;dx++)for(let dy=-4;dy<=4;dy++)if(!inside(x+dx,y+dy)||v.blocked(x+dx,y+dy))ok=false;if(ok)P=[x+.5,y+.5];}
assert(P,'lugar livre');
const inimigos=[];const novo=(dx,dy)=>{const u=v.makeUnit('espadachim','rival',P[0]+dx,P[1]+dy);inimigos.push(u);return u;};
// sem tropa sua: não pode
novo(0,0);assert(PocoesV146.podeJogar(v,'raio',...P),'sem tropa não joga');
const lan=v.makeUnit('lanceiro','jogador',P[0],P[1]+3);lan.hp=lan.maxHp=99999;lan.update=null;
assert.equal(PocoesV146.podeJogar(v,'raio',...P),null,'tropa enxerga');
for(const [dx,dy] of [[.6,0],[1.5,1],[-1.5,.5],[2.5,-1],[-2.5,-1.5],[3,1.5],[0,-3.2],[4,4]])novo(dx,dy);
for(const u of inimigos){u._hold=[u.x,u.y];}
const segura=()=>{for(const u of inimigos)if(!u.dead){u.x=u._hold[0];u.y=u._hold[1];u.target=null;u.route=[];}};
const passo=s=>{for(let i=0;i<s*20;i++){segura();if(typeof longe==='function')longe();v.hall.hp=v.hall.maxHp;v.navigationQueue?.().beginFrame();v.update(.05);}};
const hp0=inimigos.map(u=>u.hp);
assert(v.throwPotion('raio',...P));assert.equal(v.potionStock().raio,0);
const longe=()=>{lan.x=P[0]+14;lan.y=P[1]+14;lan.route=[];lan.target=null;};longe();
const r=v.raios[0];passo(RAIO.carga-.1);assert(!r.golpe,'ainda carregando');for(const u of inimigos)u.hp=u.maxHp;inimigos.forEach((u,i)=>hp0[i]=u.hp);
passo(.15);assert(r.golpe,'golpe');assert(inimigos[0].dead||inimigos[0].hp<=hp0[0]-RAIO.golpeDano*.5,'golpe fere no centro');
assert.equal(inimigos[8].hp,hp0[8],'longe do golpe não sofre o golpe');
passo(3.5);
assert.equal(r.presos.length,RAIO.saltos,'pula até 6');
assert(!r.presos.some(p=>p.u===inimigos[8]),'fora do campo não é eletrizado');
const p0=r.presos[0];assert(Math.abs(p0.ate-p0.desde-RAIO.eletriza)<1e-6,'3 s cada');
assert(r.presos[1].desde-r.presos[0].desde>=RAIO.intervalo-.06,'salta um de cada vez');
passo(4);assert.equal(v.raios.length,0,'o raio acaba (~5 s de corrente)');
for(const p of r.presos)assert(p.u.dead||p.u.hp<hp0[inimigos.indexOf(p.u)]-RAIO.dps*RAIO.eletriza*.8,'dano contínuo no eletrizado');
// Raízes: prende quem está no círculo — não anda nem ataca
const alvo=v.makeUnit('cavaleiro','rival',P[0]+.3,P[1]+.3);const ox=alvo.x,oy=alvo.y;
lan.x=P[0];lan.y=P[1]+3;v.potionStock().raizes=1;assert(v.throwPotion('raizes',...P));longe();
const z=v.raizes[0];passo(RAIZES.tremor+RAIZES.brotar+.2);
assert(z.presos.some(p=>p.u===alvo),'preso');assert(alvo._rooted>v.time,'travado');
const passo2=s=>{for(let i=0;i<s*20;i++){longe();v.hall.hp=v.hall.maxHp;v.navigationQueue?.().beginFrame();v.update(.05);}};alvo.target=lan;alvo.route=[[Math.floor(ox)+3,Math.floor(oy)]];const cd=alvo.cooldown;
passo2(2);assert(Math.hypot(alvo.x-ox,alvo.y-oy)<.25,'não anda: '+Math.hypot(alvo.x-ox,alvo.y-oy));assert(alvo.cooldown>0,'não ataca');
passo2(RAIZES.duracao+RAIZES.recolher+1);assert.equal(v.raizes.length,0,'as raízes somem');assert(!(alvo._rooted>v.time),'solto');
// Redemoinho fere tropa no círculo
const vit=v.makeUnit('cavaleiro','rival',P[0]+.8,P[1]);vit._hold=[vit.x,vit.y];inimigos.push(vit);const vh=vit.hp;
lan.x=P[0];lan.y=P[1]+3;v.potionStock().redemoinho=1;assert(v.throwPotion('redemoinho',...P));longe();
passo(REDEMOINHO.queda+REDEMOINHO.forma+3);assert(vit.dead||vit.hp<vh-REDEMOINHO.areaDps*2,'redemoinho fere tropas no círculo: '+vit.hp);
}`);
console.log('RAIO/RAÍZES: estoque / receitas / golpe = ½ redemoinho / corrente 6×3 s no campo / raízes travam / redemoinho fere no círculo OK');

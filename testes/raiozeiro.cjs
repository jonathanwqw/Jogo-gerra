"use strict";
// V154: Raiozeiro — corpo de lanceiro, arremessa um raiozinho; onde acerta dá choque e a
// corrente pula até 3 inimigos, cada pulo dentro de um raio fixo do último atingido.
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
const sons=[];Village.prototype.sound=function(k){sons.push(k);};
const v=village;if(v.ai)v.ai.update=()=>{};
assert.equal(UNIT_TYPES.raiozeiro.projectile,'raiozinho');assert.equal(SQUADS.raiozeiros.unit,'raiozeiro');assert.equal(SQUADS.raiozeiros.count,5);
assert.equal(SOUND_SAMPLES.raiozinho.variants[0],411);assert.equal(SOUND_SAMPLES.choqueSalto.variants[0],412);
let P=null;for(let r=10;r<45&&!P;r++)for(let a=0;a<16&&!P;a++){const x=Math.round(v.hall.x+2+Math.cos(a/16*6.283)*r),y=Math.round(v.hall.y+2+Math.sin(a/16*6.283)*r);let ok=true;for(let dx=-7;dx<=9;dx++)for(let dy=-3;dy<=3;dy++)if(!inside(x+dx,y+dy)||v.blocked(x+dx,y+dy))ok=false;if(ok)P=[x+.5,y+.5];}
assert(P,'lugar aberto');
const passo=(s)=>{for(let i=0;i<s*20;i++){v.hall.hp=v.hall.maxHp;v.navigationQueue?.().beginFrame();v.update(.05);}};
// a tropa de teste nasce como um esquadrão de 5
const n0=v.units.length,sq=Raiozeiro.tropa(v);assert.equal(sq.members.length,5);assert.equal(v.units.length,n0+5);
assert(sq.members.every(u=>u.type==='raiozeiro'&&u.team==='jogador'));
for(const u of sq.members){u.x=P[0]-30;u.y=P[1]-30;}
// um raiozeiro e uma fila de inimigos: alvo, 3 vizinhos a 2 casas um do outro, e um 5º longe demais
const rz=v.makeUnit('raiozeiro','jogador',P[0]-4,P[1]);
const ini=[0,2,4,6].map(d=>v.makeUnit('espadachim','rival',P[0]+d,P[1]));
const longe=v.makeUnit('espadachim','rival',P[0]+6+RAIOZEIRO.alcanceSalto+1.5,P[1]);
const meu=v.makeUnit('espadachim','jogador',P[0]+1,P[1]+.4);
const todos=[...ini,longe,meu];for(const u of todos){u.cooldown=99;u.order={explicit:true};u.update=null;}
const hp0=todos.map(u=>u.hp);
v.attack?.(rz,ini[0]);rz.target=ini[0];rz.cooldown=0;
let viuProj=false;
for(let i=0;i<60;i++){for(const u of todos){u.cooldown=99;u.x=u.home[0];u.y=u.home[1];}v.navigationQueue?.().beginFrame();v.update(.05);if(v.projectiles.some(p=>p.kind==='raiozinho'))viuProj=true;if(i>8&&!v.correntes?.length&&ini[3].hp<hp0[3])break;}
assert(viuProj,'o raiozinho voou como projétil');
assert(sons.includes('raiozinho'),'som do arremesso');
assert(ini[0].hp<hp0[0],'acertou o alvo');
assert(ini[1].hp<hp0[1]&&ini[2].hp<hp0[2]&&ini[3].hp<hp0[3],'a corrente pulou 3 vezes');
assert.equal(longe.hp,hp0[4],'fora do raio fixo: não pula');
assert.equal(meu.hp,hp0[5],'não dá choque nos seus');
assert(sons.filter(k=>k==='choqueSalto').length>=3,'som em cada pulo');
assert(ini.every(u=>u._choqueRaio>0),'efeito de choque em todos os atingidos');
// pulo vale menos que o golpe direto
assert(hp0[1]-ini[1].hp<=hp0[0]-ini[0].hp,'pulo com dano menor');
// choque: fica lento por um instante
assert.equal(RAIOZEIRO.saltos,3);
// desenho: corpo de lanceiro com o raiozinho na mão e o projétil não quebram
const c=document.createElement('canvas').getContext('2d');
for(const a of [0,.1,.25,.4,.6,1.2])drawHuman(c,rz,1,{attacking:true,anim:a});
drawProjectile(c,{kind:'raiozinho',x0:1,y0:1,z0:14,x1:4,y1:4,t:.1,dur:.3,arc:5,team:'jogador'});
v.arcosRaiozinho=[{a:[1,1],b:[2,2],t0:v.time,forte:false,seed:3}];v.faiscasRaiozinho=[{x:2,y:2,t0:v.time}];ini[1]._choqueRaio=v.time;
if(typeof RaiozeiroVisual!=='undefined'){RaiozeiroVisual.preparar({village:v});for(const d of v.decos.filter(d=>d.raiozeiro))d.draw(c);assert(v.decos.some(d=>d.raiozeiro==='arco'));}
}`);
console.log('RAIOZEIRO: esquadrão de 5 / raiozinho voa e acerta / choque / corrente pula 3 no raio fixo / não pula longe / não pega os seus / sons / desenho OK');

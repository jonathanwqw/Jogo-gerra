"use strict";
// V157: Quarteto da maré (ataque do GRUPO: uma onda só, que empurra para trás) e
// Dupla de lança-chamas (jorra 4,5 s riscando uma linha de fogo no chão, descansa 10 s).
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
const sons=[];Village.prototype.sound=function(k){sons.push(k);};
const v=village;if(v.ai)v.ai.update=()=>{};
assert.equal(SQUADS.aguadeiros.count,4);assert.equal(SQUADS.lancachamas.count,2);
assert.equal(typeof SOUNDS.onda,'function');assert.equal(typeof SOUNDS.chamas,'function');
let P=null;for(let r=10;r<45&&!P;r++)for(let a=0;a<16&&!P;a++){const x=Math.round(v.hall.x+2+Math.cos(a/16*6.283)*r),y=Math.round(v.hall.y+2+Math.sin(a/16*6.283)*r);let ok=true;for(let dx=-8;dx<=10;dx++)for(let dy=-4;dy<=4;dy++)if(!inside(x+dx,y+dy)||v.blocked(x+dx,y+dy))ok=false;if(ok)P=[x+.5,y+.5];}
assert(P,'lugar aberto');
const passo=(s,f)=>{for(let i=0;i<Math.round(s*20);i++){f?.();v.hall.hp=v.hall.maxHp;v.navigationQueue?.().beginFrame();v.update(.05);}};
const parar=us=>{for(const u of us){u.guardPoint=null;u.route=[];u.goal=null;u.home=[u.x,u.y];}};

// ---------------- ÁGUA: o grupo lança UMA onda
const sq=TropasMagicas.tropa(v,'aguadeiros',4,-1);
sq.members.forEach((u,i)=>{u.x=P[0]-5;u.y=P[1]-1.5+i;u.cooldown=0;});parar(sq.members);
const ini=[v.makeUnit('espadachim','rival',P[0],P[1]),v.makeUnit('espadachim','rival',P[0]+.3,P[1]+.9)];
for(const e of ini){e.hp=e.maxHp=200;e.cooldown=99;}
const x0=ini.map(e=>e.x);
passo(.3,()=>{for(const e of ini)e.cooldown=99;});
assert.equal(v.ondas?.length,1,'uma onda só para o grupo inteiro');const h0=ini.map(e=>e.hp);
assert(sq.members.every(m=>m.anim<.5&&m._lancouOnda!=null),'os quatro lançam juntos');
assert(sons.includes('onda'),'som da onda');
const w=v.ondas[0];assert.equal(w.dano,20,'força do grupo: 4 x 5');
// um sozinho chamando de novo não lança outra
sq.members[2].cooldown=0;passo(.2,()=>{for(const e of ini)e.cooldown=99;});assert.equal(v.ondas.length,1,'só a onda do grupo');
let empurrou=false,arrastou=false;passo(3,()=>{for(const e of ini){e.cooldown=99;if(e._empurrado)empurrou=true;if(e._arrastado>v.time)arrastou=true;}});
assert(ini.every((e,i)=>e.hp<h0[i]),'a onda acertou: '+ini.map(e=>e.hp));
assert(ini.every((e,i)=>h0[i]-e.hp>20&&h0[i]-e.hp<=20+AGUA.arrastoDps*2.5+AGUA.pancada*2),'a onda (força do grupo) + o ARRASTO: '+ini.map((e,i)=>h0[i]+'-'+e.hp+'/'+e.maxHp));
assert(arrastou,'a onda levou os inimigos junto (arrasto)');
assert(empurrou,'empurrou');
assert(ini.every((e,i)=>e.x-x0[i]>.6),'jogou para trás (na direção da onda): '+ini.map((e,i)=>(e.x-x0[i]).toFixed(2)));
assert(sons.includes('ondaQuebra'),'quebra no fim');
for(const e of ini){e.x=P[0]+30;e.y=P[1]+30;e.home=[e.x,e.y];}passo(4);assert(!(v.ondas||[]).length,'a poça some');
// se morrem dois, a onda fica mais fraca; se morrem os 4, acabou o grupo
v.damage(sq.members[0],999,null,0);v.damage(sq.members[1],999,null,0);passo(.1);
for(const m of sq.members)m.cooldown=0;sq._ondaPronta=0;for(const e of ini){e.x=P[0];e.y=P[1];e.home=[e.x,e.y];}
passo(.4,()=>{for(const e of ini)e.cooldown=99;});
assert.equal(v.ondas?.at(-1)?.dano,10,'2 vivos: onda de 10');
for(const m of sq.members)if(!m.dead)v.damage(m,999,null,0);passo(.1);
assert(!v.squads.includes(sq),'morreram os 4: o grupo acabou '+sq.members.map(m=>m.hp+':'+m.dead)+' '+v.squads.length);
for(const e of ini)v.damage(e,999,null,0);v.ondas=[];passo(.2);

// ---------------- FOGO: jato que risca uma linha no chão
const sqF=TropasMagicas.tropa(v,'lancachamas',2,1);const [f1,f2]=sqF.members;
f1.x=P[0]-4;f1.y=P[1];f2.x=P[0]-40;f2.y=P[1]-40;parar([f1,f2]);f1.cooldown=0;f2.cooldown=99;
const alvo=v.makeUnit('espadachim','rival',P[0]+.5,P[1]);alvo.cooldown=99;
let t0=null;passo(.4,()=>{alvo.x=alvo.home[0];alvo.y=alvo.home[1];alvo.cooldown=99;if(f1._jorro&&t0===null)t0=v.time;});
assert(f1._jorro,'começou a jorrar');assert(sons.includes('lancaChamas')&&sons.includes('lancaChamasCamada'),'rugido do jato');
passo(5,()=>{alvo.x=alvo.home[0];alvo.y=alvo.home[1];alvo.cooldown=99;});
assert(!f1._jorro,'parou depois de ~4,5 s');
const fogos=v.fogos||[];assert(fogos.length>=8,'linha de fogo no chão: '+fogos.length);
// é uma LINHA: as manchas se espalham de lado (perpendicular ao alvo)
const ys=fogos.map(f=>f.y),xs=fogos.map(f=>f.x);assert(Math.max(...ys)-Math.min(...ys)>2.5,'a linha atravessa a passagem: '+(Math.max(...ys)-Math.min(...ys)).toFixed(2));
assert(Math.max(...xs)-Math.min(...xs)<2.4,'linha reta, de lado (traço grosso: 3 faixas)');
assert(Math.max(...ys)-Math.min(...ys)>4,'V160: varre mais longe');assert.equal(UNIT_TYPES.lancachamas.range,6,'+20% de alcance');
assert(alvo.hp<alvo.maxHp,'queimou o inimigo');
// descansa 10 s antes de jorrar de novo
assert(f1.cooldown>9,'descanso de 10 s: '+f1.cooldown.toFixed(1));
// o fogo continua queimando no chão: quem pisa pega fogo
const passante=v.makeUnit('espadachim','rival',fogos[0].x,fogos[0].y);passante.cooldown=99;
passo(1,()=>{passante.x=fogos[0].x;passante.y=fogos[0].y;passante.cooldown=99;});
assert(passante._queima>v.time,'pegou fogo');assert(passante.hp<passante.maxHp,'queima no chão');
passante.x=P[0]+6;passante.y=P[1]+3;passante.home=[passante.x,passante.y];const hpS=passante.hp;passo(1,()=>{passante.x=passante.home[0];passante.y=passante.home[1];});
assert(passante.hp<hpS,'continua queimando um pouco depois de sair');
// não queima os seus
const meu=v.makeUnit('espadachim','jogador',fogos[1].x,fogos[1].y);const hpM=meu.hp;passo(.5,()=>{meu.x=fogos[1].x;meu.y=fogos[1].y;});assert.equal(meu.hp,hpM,'fogo não pega nos seus');
// o fogo apaga depois de 9 s
passo(9.5);assert(!(v.fogos||[]).some(f=>f.t0<=t0+1),'o fogo do chão apaga');

// ---------------- desenho
const c=document.createElement('canvas').getContext('2d');
for(const tp of ['aguadeiro','lancachamas'])for(const a of [0,.1,.25,.4,.6,1.2])drawHuman(c,{type:tp,team:'jogador',id:1,step:0},1,{attacking:true,anim:a});
const sq2=TropasMagicas.tropa(v,'aguadeiros',4,-1);sq2.members.forEach((u,i)=>{u.x=P[0]-5;u.y=P[1]-1.5+i;u.cooldown=0;});parar(sq2.members);
const e2=v.makeUnit('espadachim','rival',P[0],P[1]);e2.hp=e2.maxHp=900;f1.cooldown=0;f1.x=P[0]-4.5;f1.y=P[1]+1;parar([f1]);
passo(.8,()=>{e2.cooldown=99;});
const view={village:v};AguaFogoVisual.preparar(view);passo(.1);AguaFogoVisual.preparar(view);
const ds=v.decos.filter(d=>d.elemental);assert(ds.filter(d=>/^onda-\\d+-\\d+$/.test(d.elemental)).length>=10,'onda em fatias: '+ds.map(d=>d.elemental));
for(const d of ds)d.draw(c);AguaFogoVisual.topo(c,view);
assert(AguaFogoVisual.parts.length>20,'partículas');
}`);
console.log('ÁGUA E FOGO: grupo lança uma onda só (força do grupo) / empurra para trás / quebra e some / grupo de 4 / lança-chamas jorra ~4,5 s, risca uma linha, descansa 10 s / fogo no chão queima e pega / não queima os seus / desenho OK');

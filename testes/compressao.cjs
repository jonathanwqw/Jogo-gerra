"use strict";
// V161/V162: Quinteto do Cubo — os 5 lançam UM cubo (igual à onda); alcance das raízes (6);
// brilho voa até o inimigo, forma o quadrado dourado que gira, infla/desinfla e comprime:
// o do choque morre na hora, os da lateral que o quadrado pega levam 50% da vida máxima.
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
const sons=[];Village.prototype.sound=function(k){sons.push(k);};
const v=village;if(v.ai)v.ai.update=()=>{};
assert.equal(SQUADS.compressores.count,5);assert.equal(UNIT_TYPES.compressor.projectile,'cubo');
assert.equal(UNIT_TYPES.compressor.range,UNIT_TYPES.druida.range,'mesmo alcance das raízes');
for(const k of ['cuboLanca','cuboChoque','cuboZumbido','cuboImplode'])assert.equal(typeof SOUNDS[k],'function');
let P=null;for(let r=10;r<45&&!P;r++)for(let a=0;a<16&&!P;a++){const x=Math.round(v.hall.x+2+Math.cos(a/16*6.283)*r),y=Math.round(v.hall.y+2+Math.sin(a/16*6.283)*r);let ok=true;for(let dx=-8;dx<=8;dx++)for(let dy=-4;dy<=4;dy++)if(!inside(x+dx,y+dy)||v.blocked(x+dx,y+dy))ok=false;if(ok)P=[x+.5,y+.5];}
assert(P,'lugar aberto');
const passo=(s,f)=>{for(let i=0;i<Math.round(s*20);i++){f?.();v.hall.hp=v.hall.maxHp;v.navigationQueue?.().beginFrame();v.update(.05);}};
const parar=us=>{for(const u of us){u.guardPoint=null;u.route=[];u.goal=null;u.home=[u.x,u.y];}};
for(const u of v.units)if(u.team==='jogador'){u.x=P[0]-40;u.y=P[1]-40;u.home=[u.x,u.y];u.guardPoint=null;}

const sq=TropasMagicas.tropa(v,'compressores',5,0);assert.equal(sq.members.length,5);
sq.members.forEach((u,i)=>{u.x=P[0]-5;u.y=P[1]-2+i;u.cooldown=0;});parar(sq.members);
const mk=(dx,dy)=>{const e=v.makeUnit('espadachim','rival',P[0]+dx,P[1]+dy);e.home=[e.x,e.y];e.cooldown=99;return e;};
const alvo=mk(0,0),lat1=mk(.8,.6),lat2=mk(.7,-.8),fora=mk(4,0);const ini=[alvo,lat1,lat2,fora];
const fixaFora=()=>{for(const e of ini)e.cooldown=99;fora.x=P[0]+4;fora.y=P[1];};
passo(.3,fixaFora);
assert.equal(v.cubos?.length,1,'um cubo só para o grupo inteiro');assert(sons.includes('cuboLanca'));
assert(sq.members.every(m=>m._lancouCubo!=null&&m.cooldown>13),'os cinco lançam juntos e recarregam');
const c=v.cubos[0];assert.equal(c.alvo,alvo,'mira o inimigo mais perto/alvo');assert.equal(c.origens.length,5,'cinco brilhinhos');
// outro chamando de novo não lança outro
sq.members[3].cooldown=0;passo(.2,fixaFora);assert.equal(v.cubos.length,1);
// choque e o quadrado prende quem está dentro
passo(c.chega-v.time+CUBO.flash+CUBO.forma+.3,fixaFora);
assert(sons.includes('cuboChoque'),'choque');assert.equal(Compressao.estado(c,v.time).fase,'cristal');
assert(c.presos.has(alvo)&&c.presos.has(lat1)&&c.presos.has(lat2)&&!c.presos.has(fora),'o quadrado pega o alvo e os da lateral');
const x1=lat1.x;lat1.goal=[lat1.x+3,lat1.y];v.moveUnit(lat1,.5,1,0);assert(Math.abs(lat1.x-x1)<.05,'preso não anda');
// infla e desinfla antes de comprimir
const esc=[];for(let i=0;i<30;i++){passo(.05,fixaFora);esc.push(Compressao.estado(c,v.time).escala);}
assert(Math.max(...esc)>1.08&&Math.min(...esc)<.92,'infla e desinfla: '+Math.min(...esc).toFixed(2)+'..'+Math.max(...esc).toFixed(2));
const hp0=ini.map(e=>e.hp),mx=ini.map(e=>e.maxHp);
assert.equal(Compressao.estado(c,v.time).fase,'buraco','nasce o buraco negro');
const nCorpos=(v.corpses||[]).length;
passo(Compressao.marcos(c).bn+CUBO.suga-v.time+.1,fixaFora);
assert(sons.includes('cuboSuga'),'ronco da sucção');
assert(!v.isAlive(alvo)&&alvo._sumiu,'o do choque é sugado e SOME');
assert.equal((v.corpses||[]).length,nCorpos,'sem corpo no chão');
assert(v.eventosCubo.some(e=>e.tipo==='sugou'),'evento de sucção');
assert(v.isAlive(lat1)&&v.isAlive(lat2),'os da lateral ainda vivos');
passo(Compressao.marcos(c).co-v.time+.1,fixaFora);
assert(sons.includes('cuboImplode'),'comprime');
for(const e of [lat1,lat2])assert.equal(hp0[ini.indexOf(e)]-e.hp,Math.ceil(mx[ini.indexOf(e)]*.5),'lateral leva 50% da vida máxima');
assert.equal(fora.hp,hp0[3],'quem está fora do quadrado não leva nada');
passo(CUBO.explode+CUBO.some+.2,fixaFora);assert(!(v.cubos||[]).length,'o cubo some');
assert.equal(v.buracosCubo?.length,1,'fica o buraco no chão');
// V169: no máximo 2 buracos; o 3º faz o mais antigo desvanecer e o chão voltar
{const b1=v.buracosCubo[0];Compressao.novoBuraco(v,{id:901,x:P[0]+6,y:P[1],t0:v.time,seed:1,lado:2},v.time);assert.equal(b1.saindo,undefined,'com 2 buracos nenhum some');
 Compressao.novoBuraco(v,{id:902,x:P[0]-6,y:P[1],t0:v.time,seed:2,lado:2},v.time);assert.equal(b1.saindo,v.time,'o 3º faz o 1º desvanecer');
 assert.equal(v.buracosCubo.filter(b=>b.saindo==null).length,2,'só 2 firmes');passo(CUBO.buracoSome+.2);
 assert(!v.buracosCubo.includes(b1),'o 1º sumiu: chão de volta');assert.equal(v.buracosCubo.length,2);v.buracosCubo=[v.buracosCubo[0]];}
const id0=v.buracosCubo[0].id;passo(CUBO.buracoDura+1);assert(!(v.buracosCubo||[]).some(b=>b.id===id0),'o buraco some depois de 2,5 min');
// visual: o núcleo cresce, fica no máximo e contrai; as pedras chegam ao núcleo
assert(CompressaoVisual.raioNucleo(.2)<CompressaoVisual.raioNucleo(1.5)&&CompressaoVisual.raioNucleo(3.55)<CompressaoVisual.raioNucleo(1.5));
// prédio não é afetado
assert(Compressao.dentro({x:0,y:0},{x:1,y:1})&&!Compressao.dentro({x:0,y:0},{x:2,y:0}));

// ---------------- desenho em todas as fases
const ctx=document.createElement('canvas').getContext('2d');
for(const a of [0,.1,.25,.4,.6,1.2])drawHuman(ctx,{type:'compressor',team:'jogador',id:1,step:0},1,{attacking:true,anim:a});
for(const m of sq.members)m.cooldown=0;sq._cuboPronto=0;const a2=mk(0,0);a2.hp=a2.maxHp;
passo(.2);assert.equal(v.cubos.length,1);const c2=v.cubos[0],view={village:v};
const fases=new Set();let maxP=0;
for(let i=0;i<200&&v.cubos?.length;i++){passo(.05,()=>{a2.cooldown=99;});CompressaoVisual.preparar(view);fases.add(Compressao.estado(c2,v.time).fase);for(const d of v.decos.filter(d=>d.cubo))d.draw(ctx);CompressaoVisual.topo(ctx,view);maxP=Math.max(maxP,CompressaoVisual.parts.length);}
for(const f of ['voa','forma','cristal','buraco','comprime','explode'])assert(fases.has(f),'desenhou a fase '+f+': '+[...fases]);
assert(maxP>40,"partículas: "+maxP);
}`);
console.log('QUINTETO DO CUBO: 5 lançam um cubo só / alcance das raízes / brilho voa e choca / quadrado prende / infla e desinfla / cristal / buraco negro suga o do choque (some sem corpo) / comprime: lateral leva 50% / buraco no chão dura e some / fora não leva / desenho em todas as fases OK');

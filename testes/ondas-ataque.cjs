"use strict";
// V158: ondas de ataque preparadas — acampamento com as 5 ondas desde o começo; a partir do
// minuto 2 saem 5, 10, 20, 25 e 30 soldados (variados), uma depois da outra.
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
const msgs=[];const sons=[];Village.prototype.sound=function(k){sons.push(k);};
const v=village;if(v.ai)v.ai.update=()=>{};const om=v.onMessage;v.onMessage=m=>{msgs.push(m);};
assert.deepEqual(ONDAS_ATAQUE.ondas.map(o=>o.n),[5,10,20,25,30]);
for(const o of ONDAS_ATAQUE.ondas)assert.equal(OndasAtaque.composicao(o).length,o.n);
assert.deepEqual([...new Set(OndasAtaque.composicao(ONDAS_ATAQUE.ondas[0]))],['espadachim']);
for(const o of ONDAS_ATAQUE.ondas.slice(1))assert(new Set(OndasAtaque.composicao(o)).size>=4,'variada');
const st=OndasAtaque.preparar(v);assert(st,'acampamento montado');
assert.deepEqual(OndasAtaque.restam(v),[5,10,20,25,30],'as 5 ondas já estão prontas no mapa');
const d=Math.hypot(st.camp[0]-v.hall.x-2,st.camp[1]-v.hall.y-2);assert(d>=30,'longe da aldeia: '+d.toFixed(1));
const todos=st.ondas.flatMap(o=>o.membros);assert(todos.every(u=>u.team==='inimigo'&&u.voss));
assert(todos.every(u=>!v.blocked(Math.floor(u.x),Math.floor(u.y))),'ninguém em cima de obstáculo');
const passo=s=>{for(let i=0;i<Math.round(s*10);i++){v.hall.hp=v.hall.maxHp;v.navigationQueue?.().beginFrame();v.update(.1);}};
// antes do minuto 2 ninguém sai
v.time=96;passo(6);assert(!todos.some(u=>u.ondaMarcha),'esperando');
assert(msgs.some(m=>/sai em 20 segundos/.test(m)),'aviso antes');
v.time=119.5;passo(1);
assert(st.ondas[0].membros.every(u=>u.ondaMarcha),'onda 1 saiu no minuto 2');assert(!st.ondas[1].membros.some(u=>u.ondaMarcha),'a 2 ainda espera');
assert(msgs.some(m=>/Onda 1 de 5: 5 soldados/.test(m)));assert(sons.includes('alarm'));
const h0=st.ondas[0].membros.map(u=>Math.hypot(u.x-v.hall.x-2,u.y-v.hall.y-2));
passo(6);
const h1=st.ondas[0].membros.map(u=>Math.hypot(u.x-v.hall.x-2,u.y-v.hall.y-2));
assert(h1.reduce((a,b)=>a+b)<h0.reduce((a,b)=>a+b)-3,'marcham para a aldeia');
assert(st.ondas[0].membros.every(u=>u.target&&u.order?.kind==='attack'),'com ordem de ataque');
// derrotar a onda 1: a 2 sai 20 s depois
const nm=msgs.length;for(const u of st.ondas[0].membros)v.damage(u,999,null,0);passo(.5);
assert(msgs.some(m=>/Onda 1 derrotada/.test(m)));assert(!msgs.slice(nm).some(m=>/Soldado do Caldrogo derrotado/.test(m)),'sem uma mensagem por soldado');
passo(15);assert(!st.ondas[1].membros.some(u=>u.ondaMarcha),'ainda não');
passo(6);assert(st.ondas[1].membros.every(u=>u.ondaMarcha),'onda 2 saiu 20 s depois da derrota da 1');
// se a 2 não cair, a 3 sai no máximo 90 s depois
const s2=st.ondas[1].saiu;v.time=s2+89.5;passo(1);assert(st.ondas[2].membros.every(u=>u.ondaMarcha),'onda 3 no máximo 90 s depois');
assert(!st.ondas[3].membros.some(u=>u.ondaMarcha));
v.onMessage=om;
}`);
console.log('ONDAS DE ATAQUE: 5/10/20/25/30 prontas no acampamento / saem no minuto 2 / variadas / marcham e atacam / a próxima 20 s após derrota ou 90 s no máximo OK');

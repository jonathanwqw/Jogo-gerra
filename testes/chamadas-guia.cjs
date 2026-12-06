'use strict';
// V148: o guia da Jornada chama "Por aqui!" em rodadas: 3 vezes, espera, depois 5 vezes.
const assert=require('assert');const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
const ditos=[];let perto=false;const J={v:{time:0},dialogo:null,ui:{chamar:t=>ditos.push([J.v.time,t])},grupoPerto:()=>perto};
const n=new NpcJornada(J,'aldeao',10,10);n.rota=[[20,10]];
for(let t=0;t<=400;t++){J.v.time=t;n.passo(1,true);}
const tempos=ditos.map(x=>x[0]);
assert.deepEqual(tempos.slice(0,3),[0,16,32],'1ª rodada: 3 chamadas a cada 16 s '+tempos);
assert(tempos[3]-tempos[2]>=60,'espera pelo menos 1 min antes de chamar de novo: '+tempos);
const r2=tempos.slice(3,8);assert.equal(r2.length,5,'2ª rodada chama mais vezes: '+tempos);assert(r2.every((x,i)=>!i||x-r2[i-1]===16));
assert(tempos[8]-tempos[7]>=60,'espera de novo');
// o grupo alcançou: zera; na próxima espera começa com 3 de novo
perto=true;J.v.time=401;n.passo(.01,true);perto=false;ditos.length=0;n.proximaChamada=0;
for(let t=402;t<=500;t++){J.v.time=t;n.passo(1,true);}
assert.equal(ditos.filter(x=>x[0]<402+16*3+30).length,3,'recomeça com 3: '+ditos.map(x=>x[0]));
console.log('CHAMADAS DO GUIA: 3 chamadas, pausa, 5 chamadas, zera quando o grupo alcança OK');
}`);

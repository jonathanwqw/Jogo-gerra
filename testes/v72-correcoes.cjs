'use strict';
// V72: regressões corrigidas a partir da auditoria da V71.
const fs=require('fs'),path=require('path'),assert=require('assert');
const root=path.join(__dirname,'..');
// 1. Laço principal sempre agenda o próximo quadro, mesmo após exceção.
const jogo=fs.readFileSync(path.join(root,'jogo.js'),'utf8');
const frameSrc=jogo.slice(jogo.indexOf('function frame(now)'),jogo.indexOf('function frameBody(now)'));
assert(/try\s*\{\s*frameBody\(now\);?\s*\}\s*catch/.test(frameSrc)&&/requestAnimationFrame\(frame\)/.test(frameSrc),'frame() protegido e reagendado');
// 2. Agendador: consultar não bloqueia a costa; pedir um sprite dá preferência de 80 ms.
{const vm=require('vm');let t=0;const ctx=vm.createContext({navigator:{hardwareConcurrency:2},performance:{now:()=>t},document:{hidden:false}});
 vm.runInContext(fs.readFileSync(path.join(root,'parallel-scheduler.js'),'utf8')+';globalThis.api=ParallelScheduler',ctx);const s=ctx.api;
 for(let i=0;i<50;i++){s.canStart('sprite');t+=16;}
 const c=s.acquire('coast');assert(c,'consultas de sprite não bloqueiam a costa');s.release(c);
 const sp=s.acquire('sprite');s.release(sp);t+=10;assert.equal(s.acquire('coast'),null,'preferência de sprites após pedido real');t+=100;assert(s.acquire('coast'));}
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
const v=village,r=v.rival;
// 3. Chão: em 8x não é refeito a cada quadro; pausado não é refeito.
while(v.time<30)v.update(.05);
for(let i=0;i<30;i++)view.draw({kind:'none'});
const L=view.groundLayer;assert(L,'camada do chão');
let b0=L.stats.builds;for(let f=0;f<60;f++){let d=8/60;while(d>1e-9){const s=Math.min(.05,d);v.update(s);d-=s;}view.draw({kind:'none'});}
const fast=L.stats.builds-b0;
b0=L.stats.builds;const t0=performance.now();while(performance.now()-t0<400){view.draw({kind:'none'});}
const paused=L.stats.builds-b0;
assert(fast<60,'8x: chão não é refeito em todo quadro ('+fast+'/60)');assert(paused<=1,'pausado: no máximo 1 atualização final do chão ('+paused+', warming='+L.warming+', removed='+v.removed.length+')');
// 4. Sem separação geral: aldeões ociosos podem ficar sobrepostos.
const idle=v.workers.filter(w=>!w.dead).slice(0,3);
for(const w of idle){v.clear?.(w);w.route=[];w.state='ocioso';w.task=null;w.x=v.hall.x+2.5;w.y=v.hall.y+6.5;}
for(let i=0;i<20;i++)v.update(.05);
assert(idle.every(w=>w.x===v.hall.x+2.5&&w.y===v.hall.y+6.5),'ociosos não são empurrados');
console.log('V72: quadro protegido / agendador sem efeito colateral / chão 8x '+fast+'/60 e pausado '+paused+' / sobreposição livre OK (coleta por jazidas: testes/jazidas.cjs)');
}`);

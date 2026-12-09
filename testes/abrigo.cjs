'use strict';
// V171: aldeão que vê inimigo corre, ENTRA no Centro (some) e só sai com "Retirar aldeões",
// voltando ao que fazia antes. Seleção: aldeão sempre antes de prédio.
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
 const v=village;if(v.ai)v.ai.update=()=>{};
 const w=v.workers[0];
 const node=[...v.nodes.values()].filter(n=>n.type==='madeira'&&n.amount>0).sort((a,b)=>Math.hypot(a.x-v.hall.x,a.y-v.hall.y)-Math.hypot(b.x-v.hall.x,b.y-v.hall.y))[0];
 assert(v.gather(w,node),'vai coletar');
 const passo=(s,f)=>{for(let i=0;i<Math.round(s*20);i++){f?.();v.navigationQueue?.().beginFrame();v.update(.05);}};
 passo(2);
 const e=v.makeUnit('espadachim','inimigo',w.x+2,w.y);e.cooldown=999;
 const fixa=()=>{e.x=w.noCentro?e.x:w.x+2;e.y=w.noCentro?e.y:w.y;e.cooldown=999;e.route=[];e.goal=null;e.target=null;};
 passo(1,fixa);assert(w.refuge,'viu o inimigo e fugiu');assert.equal(w.refugeAntes?.node,node,'lembra da árvore');
 // tira o inimigo e espera ele chegar no Centro
 e.dead=true;e.hp=0;
 for(let i=0;i<60&&!w.noCentro;i++)passo(1);
 assert(w.noCentro,'entrou no Centro');assert(!v.isAlive(w),'dentro do Centro ninguém acha');
 const x0=w.x;passo(3);assert.equal(w.x,x0,'fica lá dentro esperando');
 assert.equal(v.abrigados().length>=1,true);
 // V176: o abrigo fica na aba Informações, com contagem e o botão
 setSelection({kind:'hall'});setEconomy(true);updateInterface();assert(+byId('info-abrigo-dentro').textContent>=1);assert(!byId('action-retirar-aldeoes').disabled);setEconomy(false);
 const n=v.retirarAldeoes();assert(n>=1);assert(!w.refuge&&!w.noCentro&&v.isAlive(w),'saiu');
 assert.equal(w.task,'coletar','voltou a coletar');assert.equal(w.target,node,'a mesma árvore');
 console.log('ABRIGO: foge / entra e some no Centro / inimigo não acha / Retirar aldeões volta à mesma atividade OK');
}`);

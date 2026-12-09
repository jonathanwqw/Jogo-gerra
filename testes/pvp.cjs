'use strict';
// V179 PvP: o jogador 2 assume a vila de lá (IA desligada). Ordens "chamar" carimbadas com j=2
// agem só na vila de lá; ordens dele sobre coisas do jogador 1 são ignoradas; o jogo segue determinístico.
const assert=require('assert');const {boot}=require('./interface.cjs');
function jogo(seed){const app=boot(undefined,undefined,{seed,globals:{LOCKSTEP_SEMENTE:5151}});app.run('Multijogador.preparar(village,1);');return app;}
const A=jogo(1),B=jogo(777);
const roteiro=`(()=>{const W=Multijogador.mundo,R=W.rival,M=Multijogador,O={};const em=(p,o)=>(O[p]=O[p]||[]).push(o);
 const ch=(j,m,...a)=>({t:'chamar',j,m,a:a.map(x=>M.ref(W,x))});
 const perto=(v,t)=>[...W.nodes.values()].filter(n=>n.type===t&&n.amount>0).sort((a,b)=>Math.hypot(a.x-v.hall.x,a.y-v.hall.y)-Math.hypot(b.x-v.hall.x,b.y-v.hall.y))[0];
 const lugar=(v,s,k)=>{for(let r=7;r<24;r++)for(let a=0;a<24;a++){const x=Math.round(v.hall.x+2+Math.cos(a+k)*r),y=Math.round(v.hall.y+2+Math.sin(a+k)*r);if(!W.placementProblem(x,y,s))return [x,y];}};
 // sem bichos perto das duas bases (o teste é das ordens, não da caça)
 for(let i=W.units.length-1;i>=0;i--){const u=W.units[i];if(u.team!=='jogador'&&u.team!=='rival'&&[W.hall,R.hall].some(h=>Math.hypot(u.x-h.x,u.y-h.y)<40))W.units.splice(i,1);}
 const [qx,qy]=lugar(R,3,1),[cx,cy]=lugar(R,2,3);
 em(1,ch(2,'gather',R.workers[0],perto(R,'madeira')));em(1,ch(2,'gather',R.workers[1],perto(R,'ouro')));
 em(2,ch(2,'placeBuilding','quartel',qx,qy,[R.workers[2]]));em(3,ch(2,'train'));
 em(4,ch(2,'walk',W.workers[0],[[5,5]])); // trapaça: aldeão do jogador 1
 em(5,ch(1,'gather',W.workers[0],perto(W,'madeira')));
 em(1300,ch(2,'placeBuilding','casa',cx,cy,[R.workers[2]]));
 return {O,qid:R.nextBuildingId};})()`;
const pa=A.run(roteiro),pb=B.run(roteiro);assert.equal(JSON.stringify(pa.O),JSON.stringify(pb.O),'ordens iguais nos dois');
const rodar=(app,O,de,ate)=>app.run(`(()=>{const W=Multijogador.mundo,O=${JSON.stringify(O)};for(let p=${de};p<${ate};p++){Lockstep.passo(W,O[p]||[]);}return Lockstep.hash(W);})()`);
let ha=rodar(A,pa.O,0,1600),hb=rodar(B,pb.O,0,1600);assert.equal(ha,hb,'sincronizado aos 80 s');
const meio=A.run(`(()=>{const W=Multijogador.mundo,R=W.rival;const q=R.buildings.find(b=>b.kind==='quartel');return {q:q&&q.done,qp:q&&q.progress,rAld:R.workers.length,rq:R.hall.queue,w0:W.workers[0].task,rMad:Math.round(R.stock.madeira),rTask:R.workers.map(w=>w.task).join(','),rObras:R.buildings.map(b=>b.kind).join(','),wObras:W.buildings.map(b=>b.kind).join(','),ai:W.ai.update.toString().length<20};})()`);
assert(meio.q,'quartel do jogador 2 pronto: '+JSON.stringify(meio));assert(meio.rAld>=4,'jogador 2 treinou aldeão');assert.equal(meio.w0,'coletar','aldeão do jogador 1 não obedeceu ao jogador 2');
assert(!meio.rObras.includes('madeireira'),'sem obra automática na vila de lá: '+meio.rObras);assert.equal(meio.wObras,'','nada do jogador 2 caiu na vila de cá');
// jogador 2 treina espadachins e ataca o Centro do jogador 1
const fase2=`(()=>{const W=Multijogador.mundo,R=W.rival,M=Multijogador,O={};const ch=(j,m,...a)=>({t:'chamar',j,m,a:a.map(x=>M.ref(W,x))});
 R.stock.comida+=2000;R.stock.ouro+=2000;R.stock.madeira+=2000;const q=R.buildings.find(b=>b.kind==='quartel');
 const casa=R.buildings.find(b=>b.kind==='casa');O[1600]=[ch(2,'sendToBuild',R.workers[0],casa),ch(2,'sendToBuild',R.workers[1],casa)];O[2000]=[ch(2,'trainSquad',q,'espadachins'),ch(2,'trainSquad',q,'espadachins')];return O;})()`;
const o2a=A.run(fase2),o2b=B.run(fase2);
ha=rodar(A,o2a,1600,3200);hb=rodar(B,o2b,1600,3200);assert.equal(ha,hb,'sincronizado aos 160 s');
const ataque=`(()=>{const W=Multijogador.mundo,M=Multijogador;const sq=W.squads.filter(s=>s.members.length&&s.members[0].team==='rival');
 return {n:sq.length,O:{3200:sq.map(s=>({t:'chamar',j:2,m:'attackWith',a:[M.ref(W,s),M.ref(W,W.hall)]}))}};})()`;
if(process.env.DBG)console.log('debug',A.run(`(()=>{const W=Multijogador.mundo,R=W.rival,q=R.buildings.find(b=>b.kind==='quartel');return JSON.stringify({fila:q.queue,pop:R.population,cap:R.popCap,blk:R.barracksBlocked?.(q),casas:R.buildings.map(b=>b.kind+':'+b.progress.toFixed(2)+':'+b.done).join(','),tasks:R.workers.map(w=>w.task+'/'+w.state).join(',')});})()`));
const xa=A.run(ataque),xb=B.run(ataque);assert(xa.n>=1,'jogador 2 tem esquadrão: '+xa.n);
ha=rodar(A,xa.O,3200,7600);hb=rodar(B,xb.O,3200,7600);assert.equal(ha,hb,'sincronizado aos 380 s');
const fim=A.run(`(()=>{const W=Multijogador.mundo;return {hp:W.hall.hp,max:W.level.hp,res:W.result||'',tropasR:W.units.filter(u=>u.team==='rival'&&!u.dead).length};})()`);
assert(fim.hp<fim.max||fim.res,'as tropas do jogador 2 atacaram o Centro do jogador 1: '+JSON.stringify(fim));
console.log('PVP: vila de lá jogável (quartel, aldeão, espadachins), sem IA, trapaça barrada, ataque ao Centro de cá ('+Math.round(fim.hp)+'/'+fim.max+(fim.res?' — '+fim.res:'')+'), hash '+ha+' igual nos dois');

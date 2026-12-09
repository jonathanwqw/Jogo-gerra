'use strict';
// V181 PvP: cada jogador tem a sua vila do Comandante (simples: 6 aldeões coletando, casinhas, sem IA),
// compra ingredientes nela, joga poções do próprio time e tem missões — tudo igual nos dois computadores.
const assert=require('assert');const {boot}=require('./interface.cjs');
function jogo(seed){const app=boot(undefined,undefined,{seed,globals:{LOCKSTEP_SEMENTE:6262}});app.run('Multijogador.preparar(village,1);');return app;}
const A=jogo(3),B=jogo(919);
const ini=A.run(`(()=>{const W=Multijogador.mundo,R=W.rival,g1=W.gnomes,g2=W.gnomes2;return {g1:!!g1,g2:!!g2,mesmo:R.gnomes===g2,t1:g1.team,t2:g2.team,w1:g1.workers.length,w2:g2.workers.length,c1:g1.buildings.filter(b=>b.kind==='casa').length,c2:g2.buildings.filter(b=>b.kind==='casa').length,
 d1:Math.hypot(g1.hall.x-W.hall.x,g1.hall.y-W.hall.y),d1o:Math.hypot(g1.hall.x-R.hall.x,g1.hall.y-R.hall.y),d2:Math.hypot(g2.hall.x-R.hall.x,g2.hall.y-R.hall.y),d2o:Math.hypot(g2.hall.x-W.hall.x,g2.hall.y-W.hall.y),
 m1:W.missoes?.ativas.length,m2:R.missoes?.ativas.length,alq:alquimiaLiberada(W)&&alquimiaLiberada(R),
 hostil:[W.hostileTo({team:'rival'},g1.hall),W.hostileTo({team:'jogador'},g1.hall),W.hostileTo({team:'jogador'},g2.hall),W.hostileTo({team:'rival'},g2.hall)].join(',')};})()`);
assert(ini.g1&&ini.g2&&ini.mesmo,'duas vilas do Comandante: '+JSON.stringify(ini));
assert.equal(ini.w1,6);assert.equal(ini.w2,6);assert(ini.c1>=3&&ini.c2>=3,'casinhas: '+ini.c1+'/'+ini.c2);
assert(ini.d1<ini.d1o&&ini.d2<ini.d2o,'cada Comandante fica do lado do seu jogador');
assert.equal(ini.hostil,'true,false,true,false','o Comandante de cada um é aliado do dono e inimigo do outro');
assert(ini.m1>=1&&ini.m2>=1,'missões para os dois');assert(ini.alq,'alquimia liberada no PvP');
assert.equal(A.run('Lockstep.hash(Multijogador.mundo)'),B.run('Lockstep.hash(Multijogador.mundo)'),'mesmo começo');
const rodar=(app,O,de,ate)=>app.run(`(()=>{const W=Multijogador.mundo,O=${JSON.stringify(O)};for(let p=${de};p<${ate};p++)Lockstep.passo(W,O[p]||[]);return Lockstep.hash(W);})()`);
// 3 minutos: os Comandantes coletam (sem crescer)
let ha=rodar(A,{},0,3600),hb=rodar(B,{},0,3600);assert.equal(ha,hb,'sincronizado aos 180 s');
const meio=A.run(`(()=>{const W=Multijogador.mundo,g1=W.gnomes,g2=W.gnomes2;return {v1:Object.values(g1.saleStock).reduce((a,b)=>a+b,0),v2:Object.values(g2.saleStock).reduce((a,b)=>a+b,0),w1:g1.workers.length,w2:g2.workers.length,b1:g1.buildings.length,b2:g2.buildings.length,col:g2.workers.filter(w=>w.task==='coletar').length,ing:Object.keys(GNOME_GOODS).map(k=>g2.available(k)).join(',')};})()`);
assert(meio.v1>0&&meio.v2>0,'os dois Comandantes juntaram ingredientes: '+JSON.stringify(meio));
assert.equal(meio.w1,6);assert.equal(meio.w2,6);assert(meio.col>=4,'aldeões do Comandante coletando: '+meio.col);
assert.equal(meio.b1,ini.c1,'não constrói nada');assert.equal(meio.b2,ini.c2,'não constrói nada');
// jogador 2: compra ingrediente no Comandante dele e joga uma poção de cura e uma de gelo
const fase=`Lockstep.executar(()=>{const W=Multijogador.mundo,R=W.rival,M=Multijogador;R.stock.ouro+=500;R.potionStock().cura=1;R.potionStock().gelo=1;
 const ing=Object.keys(GNOME_GOODS).find(k=>W.gnomes2.available(k)>0);
 const u=W.makeUnit('espadachim','rival',R.hall.x+6,R.hall.y+6);u.hp=10;const e=W.makeUnit('espadachim','jogador',R.hall.x+7,R.hall.y+6);
 return {ing,ouro:R.stock.ouro,O:{3601:[{t:'chamar',j:2,m:'comprarIngrediente',a:[ing]},{t:'chamar',j:2,m:'throwPotion',a:['cura',u.x,u.y]},{t:'chamar',j:2,m:'throwPotion',a:['gelo',e.x,e.y]}]},u:u.id,e:e.id};})`;
const fa=A.run(fase),fb=B.run(fase);
ha=rodar(A,fa.O,3600,3800);hb=rodar(B,fb.O,3600,3800);assert.equal(ha,hb,'sincronizado depois da compra e das poções');
const fim=A.run(`(()=>{const W=Multijogador.mundo,R=W.rival;const u=W.units.find(x=>x.id===${fa.u}),e=W.units.find(x=>x.id===${fa.e});
 return {ing:R.alchemyStock()['${fa.ing}'],ouro:R.stock.ouro,cura:R.potionStock().cura,gelo:R.potionStock().gelo,hpU:u&&u.hp,frio:e&&e._frozen>W.time-3,zonasMundo:(W.potionZones||[]).length+(W.gelos||[]).length,zonasLa:(R.potionZones||[]).length+(R.gelos||[]).length,times:[...(W.potionZones||[]),...(W.gelos||[])].map(z=>z.team).join(','),mJ:W.missoes.ativas.length,mR:R.missoes.ativas.length};})()`);
assert(fim.ing>=1&&fim.ouro<fa.ouro,'comprou no Comandante dele: '+JSON.stringify(fim));
assert.equal(fim.cura,0);assert.equal(fim.gelo,0);assert(fim.zonasMundo>=1&&fim.zonasLa===0,'o efeito roda no mundo');assert(/rival/.test(fim.times),'efeito marcado com o time de quem jogou: '+fim.times);
assert(fim.hpU>10,'a cura do jogador 2 curou a tropa dele: '+fim.hpU);assert(fim.frio,'o gelo do jogador 2 congelou o inimigo dele');
// V187: aldeão do Comandante que morre renasce, 1 a cada 3 minutos, até voltar aos 6
const matar=`Lockstep.executar(()=>{const g=Multijogador.mundo.gnomes2;for(const w of g.workers.filter(w=>!w.dead).slice(0,2))Multijogador.mundo.kill(w);return g.workers.filter(w=>!w.dead).length;})`;
const vivosA0=A.run(matar);B.run(matar);assert.equal(vivosA0,4,'dois aldeões do Comandante morreram');
const vivos=app=>app.run('Multijogador.mundo.gnomes2.workers.filter(w=>!w.dead).length');
ha=rodar(A,{},3800,3800+3500);hb=rodar(B,{},3800,3800+3500);assert.equal(ha,hb);assert.equal(vivos(A),4,'antes de 3 min ainda 4');
ha=rodar(A,{},7300,3800+3700);hb=rodar(B,{},7300,3800+3700);assert.equal(ha,hb);assert.equal(vivos(A),5,'com 3 min renasceu 1');
ha=rodar(A,{},7500,3800+7300);hb=rodar(B,{},7500,3800+7300);assert.equal(ha,hb,'sincronizado com os renascimentos');assert.equal(vivos(A),6,'com 6 min voltou aos 6');
console.log('PVP-COMANDANTE: um Comandante para cada (6 aldeões, '+ini.c1+'/'+ini.c2+' casinhas, sem IA, aliado do dono), ingredientes '+meio.ing+', compra do jogador 2, cura e gelo do time certo, missões '+fim.mJ+'/'+fim.mR+', aldeões renascem 1 a cada 3 min, hash '+ha+' igual nos dois');

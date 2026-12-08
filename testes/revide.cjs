'use strict';
// V174: soldado atacado de longe (fora da visão dele) vai atrás de quem atacou; os colegas parados perto ajudam.
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
 const v=village;if(v.ai)v.ai.update=()=>{};
 let P=null;for(let r=8;r<70&&!P;r++)for(let a=0;a<48&&!P;a++){const x=Math.round(v.hall.x+2+Math.cos(a/48*6.283)*r),y=Math.round(v.hall.y+2+Math.sin(a/48*6.283)*r);let ok=true;for(let dx=-6;dx<=9;dx++)for(let dy=-3;dy<=3;dy++)if(!inside(x+dx,y+dy)||v.blocked(x+dx,y+dy))ok=false;if(ok)P=[x+.5,y+.5];}
 assert(P,'campo aberto');
 for(const u of v.units)if(u.team==='jogador'){u.x=P[0]-40;u.y=P[1]-40;u.home=[u.x,u.y];u.guardPoint=null;}
 const passo=(s,f)=>{for(let i=0;i<Math.round(s*20);i++){f?.();v.navigationQueue?.().beginFrame();v.update(.05);}};
 // 1) um espadachim sozinho; arqueiro inimigo a 6 casas (fora da visão dele, que é 4)
 const meu=v.makeUnit('espadachim','jogador',P[0],P[1]);meu.hp=meu.maxHp=400;
 const colegas=[[-.8,.9],[-.9,-.9],[.2,1.6]].map(([dx,dy])=>v.makeUnit('espadachim','jogador',P[0]+dx,P[1]+dy));
 const arq=v.makeUnit('arqueiro','rival',P[0]+6,P[1]);arq.hp=arq.maxHp=200;
 const fixa=()=>{arq.x=P[0]+6;arq.y=P[1];arq.route=[];arq.goal=null;arq.target=meu;};
 passo(.3,fixa);
 // o arqueiro atira só no primeiro
 v.shoot(arq,meu,militarySpec(v,arq));passo(1.5,fixa);
 assert(meu.lastDamageAt!=null,'levou a flechada');
 assert.equal(meu.target,arq,'sabe de onde veio o ataque');
 passo(4,fixa);
 assert(Math.hypot(meu.x-arq.x,meu.y-arq.y)<1.6,'foi até o arqueiro: está a '+Math.hypot(meu.x-arq.x,meu.y-arq.y).toFixed(1));
 const ajudaram=colegas.filter(c=>c.target===arq).length;
 assert(ajudaram>=2,'colegas parados perto ajudam: '+ajudaram);
 passo(8,fixa);
 assert(!v.isAlive(arq)||arq.hp<200,'arqueiro apanhou');
 console.log('REVIDE: atacado de longe vai atrás / sabe de onde veio / colegas ajudam OK');
}`);

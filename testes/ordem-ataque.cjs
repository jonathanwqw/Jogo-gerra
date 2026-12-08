'use strict';
// V173: tropa com ordem de ataque não volta ao ponto de partida quando leva flechada no caminho.
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
 const v=village;if(v.ai)v.ai.update=()=>{};
 let P=null;for(let r=8;r<70&&!P;r++)for(let a=0;a<48&&!P;a++){const x=Math.round(v.hall.x+2+Math.cos(a/48*6.283)*r),y=Math.round(v.hall.y+2+Math.sin(a/48*6.283)*r);let ok=true;for(let dx=-13;dx<=8;dx++)for(let dy=-1;dy<=3;dy++)if(!inside(x+dx,y+dy)||v.blocked(x+dx,y+dy))ok=false;if(ok)P=[x+.5,y+.5];}
 assert(P,'campo aberto');
 for(const u of v.units)if(u.team==='jogador'){u.x=P[0]-40;u.y=P[1]-40;u.home=[u.x,u.y];u.guardPoint=null;}
 const meu=v.makeUnit('espadachim','jogador',P[0]-12,P[1]);meu.hp=meu.maxHp=999;
 const alvo=v.makeUnit('arqueiro','rival',P[0]+6,P[1]);alvo.hp=alvo.maxHp=999;      // o arqueiro mandado atacar
 const outro=v.makeUnit('arqueiro','rival',P[0]-4,P[1]+2.2);                          // outro arqueiro atirando no caminho
 for(const e of [alvo,outro]){e.home=[e.x,e.y];}
 const passo=s=>{for(let i=0;i<Math.round(s*20);i++){v.navigationQueue?.().beginFrame();v.update(.05);alvo.x=P[0]+6;alvo.y=P[1];outro.x=P[0]-4;outro.y=P[1]+2.2;}};
 passo(.5);
 v.attackWith({members:[meu]},alvo);
 assert.equal(meu.order?.explicit,true,'ordem de ataque');
 const inicio=meu.x;let maisLonge=meu.x,voltou=false;
 for(let i=0;i<40;i++){passo(.5);if(meu.x>maisLonge)maisLonge=meu.x;if(maisLonge-meu.x>2)voltou=true;}
 assert(meu.lastDamageAt!=null,'levou dano no caminho');
 assert(!voltou,'não voltou para trás (foi até '+maisLonge.toFixed(1)+', está em '+meu.x.toFixed(1)+')');
 assert(meu.x-inicio>14,'chegou perto do alvo: andou '+(meu.x-inicio).toFixed(1));
 console.log('ORDEM DE ATAQUE: leva flechada no caminho e continua até o alvo OK');
}`);

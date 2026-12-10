"use strict";
BUILDINGS.curral={name:"Curral",cost:{madeira:60},time:30,hp:500,pop:0,size:3};
const CAP_CURRAL=[0,5,7,8,10];
function curralLevel(b){return b.pecLevel||1;}
function curralCount(b){return b.animals||0;}
function curralFree(b){return CAP_CURRAL[curralLevel(b)]-curralCount(b)-(b.reserved||0);}
function pens(v){return v.buildings.filter(b=>b.kind==="curral"&&b.done&&!b.dead);}
function livestockOrder(v,s,count){
 const workers=v.workers.filter(w=>w.state==="ocioso"&&!w.pecJob&&!w.cargo);
 const herd=[s,...v.sheep.filter(a=>a!==s&&a.herd===s.herd)].filter(a=>v.sheep.includes(a)&&!a.pecJob&&!a.hunter);
 let sent=0;
 for(const a of herd){if(sent>=count||!workers.length||!v.canPay({madeira:5,comida:25}))break;
 const b=pens(v).filter(p=>curralFree(p)>0).sort((p,q)=>distanceSq(a.x,a.y,p.x,p.y)-distanceSq(a.x,a.y,q.x,q.y))[0];if(!b)break;
 const w=workers.shift(),x=Math.floor(a.x),y=Math.floor(a.y);
 if(!v.walk(w,v.around(x,y).concat(v.blocked(x,y)?[]:[[x,y]]),"pecuaria"))continue;
 v.pay({madeira:5,comida:25});b.reserved=(b.reserved||0)+1;
 const job={w,a,b,phase:"ida",left:120};w.pecJob=a.pecJob=job;w.task="pecuaria";w.target=a;(v.pecJobs??=[]).push(job);sent++;
 }v.onMessage(sent?sent+" aldeão(ões) enviados para ordenhar.":"Sem aldeões, recursos, ovelhas livres ou vagas no curral.");
}
Village.prototype.capturarParaCurral = function (ovelha, quantidade) {
  if (!this.sheep.includes(ovelha) || !Number.isSafeInteger(quantidade) || quantidade < 1 || quantidade > POP_MAX) return false;
  livestockOrder(this, ovelha, quantidade);
  return true;
};
Village.prototype.abaterNoCurral = function (curral, quantidade) {
  if (!pens(this).includes(curral) || !Number.isSafeInteger(quantidade) || quantidade < 1) return false;
  const pendentes = curral.pecSlaughter || 0;
  const n = Math.min(curralCount(curral) - pendentes, quantidade);
  if (n <= 0) return false;
  if (!pendentes) curral.pecTimer = 15;
  curral.pecSlaughter = pendentes + n;
  return true;
};
function finishPec(v,j,success){const {w,a,b}=j;b.reserved=Math.max(0,(b.reserved||0)-1);delete w.pecJob;delete a.pecJob;if(success){b.animals=curralCount(b)+1;const i=v.sheep.indexOf(a);if(i>=0)v.sheep.splice(i,1);v.onMessage("Ovelha acomodada no curral.");}else{v.pay({madeira:5,comida:25},true);if(!v.sheep.includes(a))v.sheep.push(a);}if(w.task==="pecuaria")v.clear(w);j.finished=true;}
const pecWorker=Village.prototype.updateWorker;
Village.prototype.updateWorker=function(w,dt){const j=w.pecJob;if(!j||w.task!=="pecuaria")return pecWorker.call(this,w,dt);if(w._navigationPending)return;if(w.route.length){let d=dt*WORKER.speed;while(w.route.length&&d>0){const [x,y]=w.route[0],r=Math.hypot(x-w.x,y-w.y);if(r<=d){w.x=x;w.y=y;d-=r;w.route.shift();}else{w.x+=(x-w.x)*d/r;w.y+=(y-w.y)*d/r;d=0;}}}if(j.phase==="transporte"){j.a.x=w.x+.3;j.a.y=w.y+.3;}if(w.route.length)return;if(j.phase==="ida"){j.phase="ordenha";w.state="ordenhando";}else if(j.phase==="ordenha"){j.left-=dt;if(j.left<=0){if(!this.walk(w,this.around(j.b.x,j.b.y,j.b.size),"pecuaria")){finishPec(this,j,false);return;}j.phase="transporte";w.state="andando";}}else finishPec(this,j,true);};
const pecSheep=Village.prototype.updateSheep;
Village.prototype.updateSheep=function(a,dt){if(a.pecJob){a.state="capturada";a.vx=a.vy=0;return;}return pecSheep.call(this,a,dt);};
const pecHunt=Village.prototype.hunt;Village.prototype.hunt=function(w,a){return !a.pecJob&&pecHunt.call(this,w,a);};
function cancelarPecuariaInvalida(vila) {
  for (const j of vila.pecJobs || []) {
    if (!j.finished && (!vila.workers.includes(j.w) || j.w.task !== "pecuaria" ||
        !pens(vila).includes(j.b) || !vila.sheep.includes(j.a))) finishPec(vila, j, false);
  }
}
function atualizarCurrais(vila, dt) {
  vila.pecJobs = (vila.pecJobs || []).filter(j => !j.finished);
  for (const curral of pens(vila)) {
    if (curral.pecUpgrade) {
      curral.pecUpgrade -= dt;
      if (curral.pecUpgrade <= 0) { curral.pecUpgrade = 0; curral.pecLevel = curralLevel(curral) + 1; }
    }
    if (!(curral.pecSlaughter > 0)) continue;
    curral.pecTimer = (curral.pecTimer ?? 15) - dt;
    if (curral.pecTimer > 0) continue;
    if (vila.stock.comida + 125 > vila.level.storage) { curral.pecTimer = 0; continue; }
    curral.animals--;
    curral.pecSlaughter--;
    curral.pecTimer = 15;
    vila.stock.comida += 125;
    vila.effect(curral.x + 1.5, curral.y + 1.5, "+125", RESOURCE.comida.color);
    vila.sound("butcher", curral.x, curral.y);
  }
}
Ganchos.camada(Village.prototype, "update", "pecuaria:trabalhos", pecUpdate => function (dt) {
  // O motor atualiza os aldeões rivais pelo método base; os currais também avançam para o jogador 2.
  const rival = typeof Lockstep !== "undefined" && Lockstep.dentro && this.rival?.humano ? this.rival : null;
  cancelarPecuariaInvalida(this);
  if (rival) cancelarPecuariaInvalida(rival);
  const r = pecUpdate.call(this, dt);
  atualizarCurrais(this, dt);
  if (rival) atualizarCurrais(rival, dt);
  return r;
});
Ganchos.tipo(globalThis,"drawStructure","pecuaria:curral","curral",function(ctx,b,ghost=null){const {x,y}=b;ctx.save();if(ghost)ctx.globalAlpha=.65;polygon(ctx,diamond(x,y,3),ghost==="bad"?"#a65b50":"#82794a","#4b3925",1);if(b.done||ghost){for(const [ax,ay,bx,by] of [[x,y,x+3,y],[x,y,x,y+3],[x+3,y,x+3,y+3],[x,y+3,x+3,y+3]]){for(let i=0;i<=6;i++){const px=ax+(bx-ax)*i/6,py=ay+(by-ay)*i/6;line(ctx,[project(px,py),project(px,py,13)],"#634326",4);line(ctx,[project(px,py,13),project(px,py,15)],"#b58b50",3);}for(const z of [5,11])line(ctx,[project(ax,ay,z),project(bx,by,z)],"#a77a45",3);}for(let i=0;i<curralCount(b);i++){const px=x+.45+(i%4)*.65,py=y+.55+Math.floor(i/4)*.75;drawSheep(ctx,{x:px,y:py,id:i,vx:0,vy:0,step:0,face:1,state:"pastando",bleat:0},0,false);}}ctx.restore();return diamond(x,y,3);}); // V103: gancho

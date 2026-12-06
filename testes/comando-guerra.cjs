"use strict";
// V46 — Comando de Guerra: turnos de ataque com nível crescente, fúria e defesa ativa.
const { boot } = require('./interface.cjs');
const app = boot();
app.run(`(()=>{
const v=village,ai=v.ai,C=ai.warCommand,r=v.rival;
assert(C&&C instanceof WarCommand,'comando de guerra criado com o rival');
assert(Marshal.prototype.raid.toString().length<30,'Marechal não faz mais incursão própria');
assert.equal(GOVERN.truceAt,Infinity,'sem trégua falsa');
const step=s=>{for(let i=0;i<s*20;i++){v.hall.hp=v.hall.maxHp;v.navigationQueue?.().beginFrame();ai.beginFrame?.();v.update(.05);}};
// ---------- Turnos: o primeiro sai no tempo, os seguintes sobem de nível ----------
step(COMANDO.firstTurn+COMANDO.prep+40);
// V89: economia por postos é mais lenta; o primeiro turno pode atrasar até 6 min
for(let k=0;k<36&&C.turn<1;k++)step(10);globalThis.__turnoEm=Math.round(v.time);
assert(C.turn>=1,'primeiro turno saiu: '+JSON.stringify(C.summary()));
assert(C.history.some(h=>/turno 1 · nível 1/.test(h.text)),'turno 1 é de nível 1');
const lv=[];for(let k=1;k<=4;k++){C.turn=k;lv.push(COMANDO.wave(C.nextLevel()));}
assert(lv.every((n,i)=>!i||n>=lv[i-1])&&lv[3]>lv[0],'cada turno pede mais soldados: '+lv);
C.turn=1;
// ---------- Alvo cresce com o nível ----------
const [hx,hy]=[r.hall.x+2,r.hall.y+2];
const t1=C.target(1,hx,hy),t5=C.target(5,hx,hy);
assert(t1&&(t1.isWorker||t1.isBuilding||t1===v.hall),'nível 1 tem alvo');
assert.strictEqual(t5,v.hall,'nível 5 mira o Centro do rei');
// ---------- Fúria: aldeão morto, ataque e batalha perdida ----------
C.fury=0;C.phase='preparar';C.nextAt=v.time+300;
const worker=r.workers.find(a=>!a.dead&&!a.province);
const enemy=v.makeUnit('espadachim','jogador',worker.x+1,worker.y+1);
const stock=JSON.stringify(r.stock);
v.damage(worker,1,enemy,0);
assert(C.fury>0,'ataque do rei aumenta a fúria');
assert(C.alarms.length>=1,'aldeão atacado vira alarme');
assert(Marshal.prototype.assets.call(ai.marshal).some(a=>a.name==='os aldeões'),'Marechal defende os aldeões atacados');
assert((worker.fleeUntil||0)>v.time,'aldeão atacado foge para o Centro');
const f0=C.fury;v.kill(worker,0);
assert(C.fury>=f0+9,'aldeão morto aumenta a fúria');
C.anger(60,'teste');
assert(C.nextAt<=v.time+20,'fúria alta antecipa o turno');
assert(C.nextLevel()>=C.turn+1+2,'fúria alta sobe o nível');
assert.equal(JSON.stringify(r.stock),stock,'fúria não cria recurso');
// ---------- Fúria baixa com o tempo ----------
const f1=C.fury;C.update(10);assert(C.fury<f1,'fúria esfria com o tempo');
// ---------- Sem limite de ataque ----------
assert(COMANDO.wave(30)>45&&COMANDO.wave(31)>COMANDO.wave(30),'ondas sem teto');
{const t0=C.turn;C.turn=20;assert(C.nextLevel()>=21,'nível sem teto');C.turn=t0;}
assert.equal(C.fitLevel(4),1,'com 4 soldados o alvo é de nível 1 (aldeões), não o Centro');
assert(Array.isArray(C.fronts),'várias frentes ao mesmo tempo');
console.log('COMANDO DE GUERRA: turnos '+C.turn+' / ondas '+lv.join('→')+' / alvo do nível 5 = Centro / fúria por ataque, aldeão morto e batalha / alarme + fuga + defesa / sem criar recurso OK');
})()`);

"use strict";
// V21 — posturas (ataque, defesa, ronda) e seleção por toque duplo.
const {boot}=require('./interface.cjs');
const app=boot();
app.run(`(()=>{
const v=village;
// Área aberta e longe de tudo para os cenários.
const open=(w,h)=>{for(let y=12;y<SIZE-12;y+=2)for(let x=12;x<SIZE-12;x+=2){let ok=true;for(let yy=y-2;yy<y+h+2&&ok;yy++)for(let xx=x-2;xx<x+w+2&&ok;xx++)if(v.blocked(xx,yy)||v.buildingAt(xx,yy))ok=false;
  if(ok&&!v.units.some(u=>distanceSq(u.x,u.y,x+w/2,y+h/2)<16**2)&&distanceSq(v.hall.x,v.hall.y,x,y)>14**2)return [x,y];}return null;};
const area=open(14,10);assert(area,'achou área aberta');const [ax,ay]=area;
const run=(seconds,pin)=>{for(let i=0;i<seconds*20;i++){v.update(.05);if(pin)pin();}};
const dummy=(x,y)=>{const e=v.makeUnit('bandido','inimigo',x,y);e.home=[x,y];e.hp=e.maxHp=4000;return e;};
const pinTo=(e,x,y)=>()=>{e.x=x;e.y=y;e.target=null;e.route=[];e.goal=null;e.vx=e.vy=0;e.cooldown=99;};

// V70: defesa persegue no próprio perímetro e retorna após perda do alvo.
let s=v.makeUnit('espadachim','jogador',ax+2.5,ay+2.5);v.setStance([s],'defesa');
let e=dummy(ax+5.5,ay+2.5);let pin=pinTo(e,ax+5.5,ay+2.5);
run(4,pin);assert(s.x>ax+3.5,'defesa persegue dentro da visão');
const hp0=e.hp;run(5,pin);assert(e.hp<hp0,'defesa ataca');
pin=pinTo(e,ax+10.5,ay+2.5);run(10,pin);assert(Math.hypot(s.x-(ax+2.5),s.y-(ay+2.5))<.4,'retorna ao ponto');
s.hp=0;v.kill(s,0);e.hp=0;v.kill(e,0);
const a=v.makeUnit('espadachim','jogador',ax+2.5,ay+6.5);v.setStance([a],'ataque');
assert.equal(militaryLeash(a,militarySpec(v,a)),5);
const e2=dummy(ax+5.5,ay+6.5);let pin2=pinTo(e2,ax+5.5,ay+6.5);run(5,pin2);
assert(Math.hypot(a.x-(ax+5.5),a.y-(ay+6.5))<1.3,'ataque vai até o inimigo');
pin2=pinTo(e2,ax+7.2,ay+6.5);run(5,pin2);assert(a.x>ax+5.5,'persegue até 125%');
pin2=pinTo(e2,ax+11.5,ay+6.5);run(12,pin2);assert(Math.hypot(a.x-(ax+2.5),a.y-(ay+6.5))<.4,'ataque retorna');
a.hp=0;v.kill(a,0);e2.hp=0;v.kill(e2,0);

// RONDA: A↔B, depois com C (A→B→C→B→A); luta no caminho e retoma; ordem manual encerra.
const r=v.makeUnit('espadachim','jogador',ax+1.5,ay+1.5);
const A=[ax+1.5,ay+1.5],B=[ax+11.5,ay+1.5],C=[ax+11.5,ay+8.5];
const p=v.startPatrol([r],[A,B]);assert(p&&r.stance==='ronda'&&r.patrol===p);
const visits=[];const near=(pt)=>Math.hypot(r.x-pt[0],r.y-pt[1])<1.4;
const track=()=>{const at=near(A)?'A':near(B)?'B':near(C)?'C':null;if(at&&visits[visits.length-1]!==at)visits.push(at);};
for(let i=0;i<20*70;i++){v.update(.05);track();}
assert(visits.join('').startsWith('ABAB'),'ronda vai e volta A↔B: '+visits.join(''));
v.addPatrolPoint(p,C);visits.length=0;for(let i=0;i<20*110;i++){v.update(.05);track();}
const seq=visits.join('');assert(/ABCBA|BCBAB|CBABC/.test(seq),'ronda com C segue A→B→C→B→A: '+seq);
// inimigo aparece no caminho: ataca e depois retoma
const e3=dummy(ax+6.5,ay+2.2);e3.hp=e3.maxHp=30;let fought=false;
for(let i=0;i<20*40&&e3.hp>0;i++){v.update(.05);e3.target=null;e3.route=[];e3.goal=null;e3.cooldown=99;if(r.target===e3)fought=true;}
assert(fought&&e3.hp<=0,'na ronda ataca quem aparece');
visits.length=0;for(let i=0;i<20*60;i++){v.update(.05);track();}assert(visits.length>=2,'retoma a ronda depois da luta: '+visits.join(''));
// ordem manual encerra a ronda
v.moveSquad(selectedTroopGroup([r]),ax+6.5,ay+5.5);assert(!r.patrol&&r.stance==='ataque','ordem manual encerra a ronda');
assert(!v.patrols.includes(p),'ronda removida');

// RONDA EM GRUPO GRANDE: reenvios automáticos de rota não tiram ninguém da ronda.
const big=[];for(let i=0;i<12;i++)big.push(v.makeUnit(i%3?'lanceiro':'cavaleiro','jogador',ax+2+(i%4)*.6,ay+3+Math.floor(i/4)*.6));
const gp=v.startPatrol(big,[[ax+2.5,ay+3.5],[ax+11.5,ay+7.5]]);for(let i=0;i<20*40;i++)v.update(.05);
assert.equal(v.patrolMembers(gp).length,12,'as 12 tropas continuam na ronda');assert(big.every(u=>u.patrol===gp&&u.stance==='ronda'));
for(const u of big){u.hp=0;v.kill(u,0);}
// SELEÇÃO POR CAIXA: pega qualquer tropa (inclusive canhão e cavalaria), nada de inimigo.
for(const u of [...v.units])if(u.team==='jogador'){u.hp=0;v.kill(u,0);}
const troops=[v.makeUnit('espadachim','jogador',ax+3.5,ay+3.5),v.makeUnit('cavaleiro','jogador',ax+4.5,ay+3.5),v.makeUnit('bombarda','jogador',ax+3.5,ay+4.5),v.makeUnit('arqueiro','jogador',ax+4.5,ay+4.5)];
const outside=v.makeUnit('espadachim','jogador',ax+12.5,ay+8.5),enemy=v.makeUnit('bandido','inimigo',ax+4,ay+4);enemy.home=[ax+4,ay+4];
view.centerOn(ax+4,ay+4);view.scale=1.4;view.draw(selection);
const screen=u=>{const [x,y]=project(u.x,u.y,14);return [view.rect.x+(x-view.camera.x)*view.scale,view.rect.y+(y-view.camera.y)*view.scale];};
const pts=troops.map(screen);const box={x0:Math.min(...pts.map(p=>p[0]))-20,y0:Math.min(...pts.map(p=>p[1]))-20,x1:Math.max(...pts.map(p=>p[0]))+20,y1:Math.max(...pts.map(p=>p[1]))+20};
finishRectangleSelection(box,'troops');assert.equal(selection.kind,'squad');
const sel=new Set(selection.squad.members);assert(troops.every(u=>sel.has(u)),'todas as tropas da caixa, inclusive canhão');assert(!sel.has(outside)&&!sel.has(enemy),'nada fora da caixa nem inimigo');

// TOQUE DUPLO + ARRASTAR (eventos reais no canvas).
setSelection({kind:'none'});view.draw(selection);
const fire=(type,x,y)=>{for(const fn of canvas.listeners[type]||[])fn({type,button:0,pointerId:1,pointerType:'touch',clientX:x,clientY:y,shiftKey:false,preventDefault(){}});};
const [tx,ty]=screen(troops[0]);
fire('pointerdown',tx,ty-6);fire('pointerup',tx,ty-6);            // 1º toque: seleciona a tropa
fire('pointerdown',tx,ty-6);                                         // 2º toque sobre a tropa: abre a caixa
assert(view.markBox,'segundo toque abriu a caixa de seleção');
fire('pointermove',box.x1,box.y1);fire('pointerup',box.x1,box.y1);  // arrasta até o canto oposto
assert(!view.markBox,'caixa fecha ao soltar');
// a caixa vai do toque até o canto: pega as tropas dentro dela
assert.equal(selection.kind,'squad');assert(selection.squad.members.length>=2,'arraste selecionou várias: '+selection.squad.members.length);
// arrastar sem toque duplo continua movendo a câmera
const cam=view.camera.x;fire('pointerdown',100,100);fire('pointermove',160,100);fire('pointerup',160,100);assert(view.camera.x!==cam,'arraste simples move a câmera');
// TOQUE DUPLO SEM ARRASTAR: todas do mesmo tipo visíveis
const twin=v.makeUnit('espadachim','jogador',ax+2.5,ay+5.5);view.draw(selection);const [t2x,t2y]=screen(twin);
fire('pointerdown',t2x,t2y-6);fire('pointerup',t2x,t2y-6);fire('pointerdown',t2x,t2y-6);fire('pointerup',t2x,t2y-6);
assert(selection.kind==='squad'&&selection.squad.members.every(u=>u.type==='espadachim')&&selection.squad.members.includes(troops[0])&&selection.squad.members.includes(twin),'toque duplo: mesmo tipo na tela');

// PAINEL e ATALHOS.
setSelection({kind:'squad',squad:selectedTroopGroup(troops)});updateInterface();
assert(byId('stance-ataque')&&byId('stance-defesa')&&byId('stance-ronda'),'botões de postura no painel');
panelActions['stance-defesa']();updateInterface();assert(troops.every(u=>u.stance==='defesa'));assert(byId('stance-defesa').classList.contains('active'));
stanceHotkey('a');assert(troops.every(u=>u.stance==='ataque'),'atalho A');stanceHotkey('g');assert(troops.every(u=>u.stance==='defesa'),'atalho G');
console.log('POSTURAS: defesa persegue dentro do raio / retorna ao ponto / ataque até 125% e retorna / ronda '+'ABAB'+' e com C ('+seq+') / luta e retoma / ordem manual encerra / caixa pega canhão e cavalaria, ignora inimigo / toque duplo + arraste / arraste simples move câmera / toque duplo = mesmo tipo / painel e atalhos OK');
})()`);

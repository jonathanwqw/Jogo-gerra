'use strict';
const {boot}=require('./interface.cjs');
const app=boot();
app.run(`(()=>{
const sidebar=document.querySelector('.sidebar');
const v=village;
const originalSelect=view.selectAt,originalWorld=view.worldAt;
let hit={}, worldPoint=[0,0];
view.selectAt=()=>hit;view.worldAt=()=>worldPoint;
const fire=(type,x=500,y=350,pointerType='touch')=>{for(const fn of canvas.listeners[type]||[])fn({type,button:0,pointerId:1,pointerType,clientX:x,clientY:y,shiftKey:false,preventDefault(){}});};
const tap=(pointerType='touch',x=500,y=350)=>{fire('pointerdown',x,y,pointerType);fire('pointerup',x,y,pointerType);};
const start=()=>{setSelection({kind:'none'});lastTap=null;updateInterface();};
const worker=v.workers[0];start();hit={worker};tap();assert.equal(selection.kind,'workers');assert(sidebar.hidden,'primeiro toque não abre');tap();assert(!sidebar.hidden,'segundo toque abre');assert.equal(selection.workers[0],worker);
start();hit={hall:true};tap('mouse');assert.equal(selection.kind,'hall');assert(sidebar.hidden);tap('mouse');assert(!sidebar.hidden);
const n=[...v.nodes.values()].find(n=>n.type==='madeira');start();hit={node:n};tap();assert.equal(selection.kind,'node');assert(sidebar.hidden);tap();assert(!sidebar.hidden);
const u=v.makeUnit('espadachim','jogador',v.hall.x+5,v.hall.y+5);start();hit={unit:u};tap();assert.equal(selection.kind,'squad');assert(sidebar.hidden);tap();assert(!sidebar.hidden);assert(!byId('action-build-bridge'));assert.equal(panelActions['build-bridge'],undefined);
start();hit={worker};tap();hit={worker:v.workers[1]};tap();assert(sidebar.hidden,'objetos vizinhos não contam como toque duplo');assert.equal(selection.workers[0],v.workers[1]);
start();hit={worker};tap();hit={tile:[v.hall.x+5,v.hall.y+5]};tap();assert(sidebar.hidden,'ordem não abre painel');assert.equal(selection.kind,'none');
view.selectAt=originalSelect;view.worldAt=originalWorld;
// Remoção do sistema: água continua bloqueando tropas; sem comandos nem módulos.
assert.equal(BUILDINGS.ponte,undefined);assert.equal(GLYPHS.bridge,undefined);
for(const name of ['onBridge','bridgePlan','placeBridge','assignBridge','updateBridges'])assert.equal(typeof v[name],'undefined');
const wet=v.water.wet.findIndex(Boolean);assert(wet>=0);assert(v.blocked(wet%SIZE,Math.floor(wet/SIZE)));
console.log('V68: toques simples/duplos, mouse, identidade, ordem, ausência de pontes e água bloqueada OK');
})()`);

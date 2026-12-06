"use strict";
// V39 — Legibilidade: "Ver no mapa" nas cartas, marcas das operações de Caldrogo,
// alerta de captura (volta a 1×), sinal cedo dos agrimensores e relatório de campanha.
const {boot}=require('./interface.cjs');
const app=boot();
app.run(`(()=>{
if(village.ai?.warCommand)village.ai.warCommand.off=true; // turnos de ataque desligados: o teste trata de outro bloco

const v=village,D=v.ai.politics.dossier,API=LEGIBILIDADE_API;
const step=s=>{for(let i=0;i<s*20;i++){v.hall.hp=v.hall.maxHp;v.navigationQueue?.().beginFrame();v.ai?.beginFrame?.();v.update(.05);if(i%20===0)view.draw(selection);}};
// ---------- Sinal cedo: agrimensores de Caldrogo entre 5 e 8 min ----------
step(500);
assert(API.early.done,'sinal cedo avaliado até 8 min');
if(API.early.mark)assert(Number.isFinite(API.early.mark.x),'região marcada no mapa');
// ---------- Alerta de captura: aviso + volta para 1× ----------
changeSpeed(4);assert.equal(speed,4);
const victim=v.workers.find(a=>!a.dead);D.activeCaptures=new Set([victim]);
view.draw(selection);
const banner=document.getElementById('voss-alert');
assert(banner&&!banner.hidden,'aviso de captura aparece');assert.equal(speed,1,'jogo volta para 1× no alerta crítico');
banner.querySelector('.ver').click();assert(Math.abs(view.marker.x-victim.x)<.01,'botão Ver leva ao aldeão');
D.activeCaptures=new Set();
// ---------- Marcas no mapa e relatório de campanha ----------
v.rival.hall.level=Math.max(v.rival.hall.level,3);
const c=D.open('garra_ouro');
assert(c,'abre uma campanha para o teste');
c.revealed=v.time;{const tr=v.rival.workers.find(a=>!a.dead&&!a.province);tr.cargo=120;tr.cargoType='ouro';tr.campaignCargo={campaign:c,amount:120};v.rival.creditDelivery(tr,'ouro');}assert.equal(Math.round(c.fund.ouro),120,'entrega real no caixa');
view.legibilityError=false;view.draw(selection);assert(!view.legibilityError,'desenha a região dominada sem erro');
D.close(c,'sem tropas');
console.log('LEGIBILIDADE V39 OK',JSON.stringify({sinal:API.early.mark&&[Math.round(API.early.mark.x),Math.round(API.early.mark.y)]}));
})()`);

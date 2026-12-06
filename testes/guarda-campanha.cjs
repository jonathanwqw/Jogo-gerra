"use strict";
// V41 — Guarda das campanhas: não abre sem tropa, encomenda a guarda, espera
// em vez de fechar em 2 min, e a guarda encomendada fica reservada desde a fila.
const {boot}=require('./interface.cjs');
const app=boot();
app.run(`(()=>{
if(village.ai?.warCommand)village.ai.warCommand.off=true; // turnos de ataque desligados: o teste trata de outro bloco

const v=village,r=v.rival,D=v.ai.politics.dossier,A=v.ai.armies;
const step=s=>{for(let i=0;i<s*20;i++){v.hall.hp=v.hall.maxHp;v.navigationQueue?.().beginFrame();v.ai?.beginFrame?.();v.update(.05);}};
step(700);
const q=r.buildings.find(s=>s.kind==='quartel'&&s.done&&!s.province);assert(q,'tem quartel');
// Sem tropa livre: tendWar não abre e encomenda a guarda.
for(const s of A.freeSquads())s.containment=true;
for(const k of TYPES)r.stock[k]=Math.max(r.stock[k],600);
q.queue.length=0;D.guardOrderAt=-999;D.warAt=-999;
const before=D.campaigns.length;
assert(D.guardAvailable()<DOSSIE.guardUnits,'cenário sem tropa livre');
assert(D.commissionGuard(),'encomenda a guarda');
assert(D.guardIncoming()>=DOSSIE.guardUnits,'guarda na fila');
assert(!D.commissionGuard(),'não encomenda de novo o que já está na fila');
// A guarda nasce reservada: fora dos livres de outros sistemas.
q.training=999;step(1);
const res=D.reserveSquads();assert(res.length,'esquadrão reservado nasceu');
assert(!A.freeSquads().includes(res[0]),'reserva não aparece como livre para guarda da Fortaleza/expansão/Marechal');
assert(D.guardAvailable()>=DOSSIE.guardUnits,'reserva conta para a guarda');
// Campanha sem guarda espera além de 120 s (não fecha "sem guarnição").
const c=D.open('garra_ouro')||D.open('correntes')||D.open('moedor');assert(c,'abre campanha');
for(const s of res)s.campaignGuard=null,s.containment=true;
D.guardOrderAt=v.time;q.queue.length=0;
c.since=v.time-200;D.tendCampaign(c);
assert(D.campaigns.includes(c)&&c.state==='dominar','sem guarda aos 200 s: continua esperando');
c.since=v.time-DOSSIE.guardWait-5;D.tendCampaign(c);
assert(!D.campaigns.includes(c),'fecha só depois de guardWait');
console.log('GUARDA V41 OK',JSON.stringify({encomendas:D.stats.guardOrders}));
})()`);

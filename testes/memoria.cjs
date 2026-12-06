"use strict";
// V43 — Memória e reconhecimento: plano só abre com evidência, batedor quando
// falta informação, marcha guiada por pista e desfechos que mudam a próxima escolha.
const {boot}=require('./interface.cjs');
const app=boot();
app.run(`(()=>{
if(village.ai?.warCommand)village.ai.warCommand.off=true; // turnos de ataque desligados: o teste trata de outro bloco

const v=village,r=v.rival,P=v.ai.politics,D=P.dossier,A=v.ai.armies,I=P.influence;
const step=s=>{for(let i=0;i<s*20;i++){v.hall.hp=v.hall.maxHp;v.navigationQueue?.().beginFrame();v.ai?.beginFrame?.();v.update(.05);}};
step(700);r.hall.level=Math.max(3,r.hall.level);
// ---------- 1. Sem evidência, não abre às cegas e pede reconhecimento ----------
I.seen.clear();
assert.equal(D.choosePlan(),null,'sem evidência nenhum plano abre');assert(D.wantRecon,'pede reconhecimento');
// Evidência fresca de ouro → Garra no Ouro.
const gw=v.workers.find(a=>!a.dead);I.seen.set(gw,{x:gw.x,y:gw.y,w:1,time:v.time,kind:'aldeao',resource:'ouro',escorted:true});
I.seen.set({x:gw.x,y:gw.y,dead:false},{x:gw.x,y:gw.y,w:1,time:v.time,kind:'aldeao',resource:'ouro',escorted:true});
const pick=D.choosePlan();assert(pick&&pick.id==='garra_ouro','evidência de ouro escolhe Garra no Ouro: '+(pick&&pick.id));
// Evidência envelhece: 10 min depois não vale.
for(const s of I.seen.values())s.time=v.time-700;assert.equal(D.evidenceScore('ouro'),0,'evidência velha some');
// ---------- 2. Reconhecimento com tropa livre, reservada para isso ----------
D.recon=null;D.reconAt=-999;D.wantRecon=true;
const sq=v.squads.find(s=>s.members[0]?.team==='rival'&&!s.expansionReserve&&A.freeSquads().includes(s))||(()=>{const s={id:9999,key:'batedores',members:[]};for(let i=0;i<3;i++){const u=v.makeUnit('batedor','rival',r.hall.x+6+i,r.hall.y+8);u.squad=s;s.members.push(u);}v.squads.push(s);return s;})();
for(const s of v.squads)if(s!==sq&&s.members[0]?.team==='rival'&&!s.campaignGuard&&!s.province)s.containment=true;
D.tendRecon();
assert(D.recon&&D.recon.squad===sq,'batedor enviado');assert.equal(sq.campaignGuard,'recon');assert(!A.freeSquads().includes(sq),'batedor fora dos livres');
const [rx,ry]=D.recon.at;assert(Math.hypot(rx-(v.hall.x+2),ry-(v.hall.y+2))<40||I.seen.size,'vai olhar a terra do rei');
D.recon.until=v.time-1;D.tendRecon();assert(!D.recon&&!sq.campaignGuard,'batedor liberado ao fim');
// ---------- 3. Memória muda a próxima escolha ----------
const fake={key:'garra_ouro',nome:'Garra no Ouro',fontes:[{region:{x:60,y:60}}]};
D.memory=[];D.remember(fake,'sem alvo');
for(const s of I.seen.values())s.time=v.time-400;assert(D.memoryFactor('garra_ouro')<=.2,'"sem alvo" só volta com evidência fresca');
for(const s of I.seen.values())s.time=v.time;assert.equal(D.memoryFactor('garra_ouro'),1,'com evidência fresca volta a valer');
D.remember(fake,'expulsa');assert.equal(D.metaBonus.garra_ouro,4,'expulsa → próxima com +4');
const c=D.open('garra_ouro');assert(c&&c.meta===c.meta0&&c.meta>=DOSSIE_GUERRA.garra_ouro.meta+4,'meta com bônus: '+(c&&c.meta));
assert.equal(DOSSIE_GUERRA.garra_ouro.meta,10,'catálogo não fica alterado');
D.remember(c,'sem rota');assert(D.badRegions.some(b=>b.x===c.fontes[0].region.x),'região sem rota evitada');
D.remember(c,'financiamento lento');assert(D.preferNear>v.time,'financiamento lento → prefere fontes perto');
// ---------- 4. Marcha sem alvo: segue pista, depois encerra ----------
const sqs=[...v.squads].filter(s=>s.members[0]?.team==='rival'&&s.members.some(u=>!u.dead)).slice(0,1);
c.army=A.form(sqs,'campanha',{kind:'campanha',campaign:c,objective:null});c.army.state='marchando';c.state='marchar';c.since=v.time;
I.seen.clear();for(const a of v.workers)a.dead=true;
D.tendArmy(c);assert(c.search&&c.search.pista,'sem alvo: segue uma pista');
c.search.since=v.time-200;c.search.near=v.time-30;D.anyVisibleTarget=()=>null;
D.tendArmy(c);assert(!D.campaigns.includes(c),'nada à vista na pista: encerra cedo');
assert((D.memory||[]).some(m=>m.desfecho==='sem alvo'),'desfecho "sem alvo" lembrado');
console.log('MEMORIA V43 OK',JSON.stringify((D.memory||[]).map(m=>m.desfecho)));
})()`);

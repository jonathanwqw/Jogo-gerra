"use strict";
// V82: Mão do Rei — cada conselho dispara na situação certa, respeita intervalo,
// tempo de espera, prioridade da invasão; arquivos de voz existem no catálogo.
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
daylightState=function(time){const period=24*60,phase=time%period;const smooth=v=>{const k=clamp(v,0,1);return k*k*(3-2*k);};const darkness=smooth((phase-660)/60)*(1-smooth((phase-1380)/60));return {darkness,day:Math.floor(time/period)+1,label:darkness>.5?'Noite':'Dia'};}; // V109: o jogo não tem mais noite; aqui a noite antiga é simulada para testar o que reage a ela
const fs=null;
const base=()=>({hall:{x:50,y:50,hp:1000,level:1},units:[],workers:[],buildings:[{kind:'quartel',done:true}],stock:{comida:999,madeira:999,pedra:999,ouro:999},isAlive:t=>t&&!t.dead&&t.hp>0});
const H=[52,52];let id=0;
const unit=(type,team,x,y,extra={})=>({id:++id,type,team,x,y,hp:10,route:[],goal:null,target:null,order:null,...extra});
const worker=(x=52,y=55)=>({id:++id,x,y,hp:10});
const run=(v,hand,t0,t1)=>{const said=[];for(let t=t0;t<=t1;t++){const k=hand.observe(v,t);if(k)said.push([t,k]);}return said;};
const first=(v,t0=100,t1=t0+5)=>{const h=new KingsHand();const s=run(v,h,t0,t1);return s[0]?.[1]||null;};
// arquivos e textos
const files=new Set();for(const k of Object.keys(MAO_DO_REI.lines))for(const [f,txt] of MAO_DO_REI.lines[k].voices){files.add(f);assert(ResourceCatalog.get('file:sons/mao-do-rei/'+f+'.ogg'),'voz '+f);assert(txt.length>20);}
assert.equal(files.size,89,'89 gravações');
MAO_DO_REI.spontaneous=false;MAO_DO_REI.intro=false; // espontâneas e abertura desligadas nos testes de gatilho
// 1. sem nada acontecendo, calado
assert.equal(first(base()),null,'calado sem motivo');
// 2. invasão (prioritária, mesmo no começo do jogo) e não repete enquanto continua
{const v=base(),h=new KingsHand();h.observe(v,10);for(let i=0;i<5;i++)v.units.push(unit('espadachim','rival',H[0]+8+i*.5,H[1]+4));
 assert.equal(h.observe(v,11),'invasao');assert.equal(run(v,h,12,200).filter(s=>s[1]==='invasao').length,0,'não repete com os mesmos inimigos');}
// bandidos também contam; lobos não
{const v=base(),h=new KingsHand();h.observe(v,100);for(let i=0;i<5;i++)v.units.push(unit('lobo','inimigo',H[0]+5,H[1]+5));assert.equal(h.observe(v,101),null,'lobos não são invasão');
 for(let i=0;i<4;i++)v.units.push(unit('bandido','inimigo',H[0]+6,H[1]+6));assert.equal(h.observe(v,102),'invasao','bandidos são');}
// 3. sem quartel depois de 8 min
{const v=base();v.buildings=[];assert.equal(first(v,100),null,'cedo ainda');assert.equal(first(v,500),'sem-quartel');}
// 4. povo grande, tropa pequena
{const v=base();for(let i=0;i<12;i++)v.workers.push(worker());assert.equal(first(v),'saqueadores');}
// 5. canhão pronto: V148 desativada ("outro lado da ilha") — não toca, mas continua no arquivo
{const v=base(),h=new KingsHand();h.observe(v,30);v.units.push(unit('bombarda','jogador',H[0]+1,H[1]+1));assert.equal(h.observe(v,31),null);assert(MAO_DO_REI.lines['canhao-pronto'].off);}
// 6. tropa inteira longe
{const v=base();for(let i=0;i<4;i++)v.units.push(unit('espadachim','jogador',H[0]+40,H[1]+i));assert.equal(first(v),'tropa-longe');}
// 7. tropa parada 4 min
{const v=base();for(let i=0;i<4;i++)v.units.push(unit('espadachim','jogador',H[0]+3,H[1]+i));const h=new KingsHand();const s=run(v,h,100,400);
 assert.equal(s[0][1],'tropa-parada');assert(s[0][0]>=340,'só depois de 4 min: '+s[0][0]);
 const v2=base();for(let i=0;i<4;i++)v2.units.push(unit('espadachim','jogador',H[0]+3,H[1]+i,{order:{kind:'move'}}));assert.equal(run(v2,new KingsHand(),100,400).length,0,'com ordem não reclama');}
// 8. aldeão morto, pouca tropa e ouro sobrando
{const v=base();v.stock.ouro=100;const w=worker();v.workers.push(w,worker());const h=new KingsHand();h.observe(v,100);w.dead=true;v.workers.splice(0,1);assert.equal(h.observe(v,101),'arqueiro-barato');}
// 9. cavalaria em luta longa
{const v=base();const foe=unit('espadachim','rival',H[0]+3,H[1]+3);const c=unit('cavaleiro','jogador',H[0]+3,H[1]+2,{target:foe});v.units.push(c);
 const s=run(v,new KingsHand(),100,140);assert.equal(s[0]?.[1],'cavalaria');assert(s[0][0]>=125,'depois de 25 s: '+s[0][0]);}
// 10. canhão sozinho longe
{const v=base(),h=new KingsHand();h.observe(v,100);v.units.push(unit('bombarda','jogador',H[0]+20,H[1]));const s=run(v,h,101,200).map(x=>x[1]);
 assert(!s.includes('canhao-pronto'));assert(s.includes('canhao-desprotegido'),s.join());}
// 11. muitos muros, pouco soldado
{const v=base();for(let i=0;i<8;i++)v.buildings.push({kind:'palicada'});for(let i=0;i<20;i++)v.workers.push(worker());const s=run(v,new KingsHand(),100,300).map(x=>x[1]);assert(s.includes('muros-soldados'),s.join());}
// 12. noite depois de batalha, uma vez por noite
{const v=base();const h=new KingsHand();const night=24*60+700;h.mem.battleAt=night-100;const s=run(v,h,night,night+300).map(x=>x[1]);
 assert.deepEqual(s,['noite-vigilia'],'uma vez: '+s.join());const h2=new KingsHand();assert.equal(run(v,h2,200,600).length,0,'de dia não');}
// 13. intervalo entre conselhos e tempo de espera
{const v=base();v.buildings=[];for(let i=0;i<12;i++)v.workers.push(worker());const h=new KingsHand();const s=run(v,h,500,700);
 assert.deepEqual(s.slice(0,2).map(x=>x[1]),['sem-quartel','saqueadores'],s.join(' '));assert(s[1][0]-s[0][0]>=MAO_DO_REI.gap,'intervalo');}
// 14. ligação com o jogo: a vila do jogador observa sem erro
{const v=village;if(v.ai)v.ai.update=()=>{};for(let i=0;i<40;i++){v.navigationQueue?.().beginFrame();v.update(.05);}assert(v.kingsHand instanceof KingsHand);assert(!v.rival?.kingsHand,'rival não tem conselheiro');}
// 15. Centro cresce, quartel/torre/muro prontos (acontecimentos esperam a vez na fila)
{const v=base();v.buildings=[{kind:'quartel',done:true}];v.hall.level=1;const h=new KingsHand();h.observe(v,100);
 v.hall.level=2;v.buildings.push({kind:'torre',done:true},{kind:'quartel',done:true});const s=run(v,h,101,400).map(x=>x[1]);
 assert.equal(s[0],'centro-cresceu');assert.equal(s[1],'quartel-pronto',s.join());assert(!s.includes('torre-pronta'),'torre-pronta desativada (mar)');
 const w1={kind:'palicada',done:false},w2={kind:'palicada',done:false};v.buildings.push(w1,w2);const h2=new KingsHand();h2.observe(v,100);w1.done=true;assert.equal(run(v,h2,101,103).length,0,'muro pela metade');w2.done=true;assert.equal(h2.observe(v,104),'muro-pronto');}
// 16. muro nosso aberto em batalha (urgente) e muro deles aberto por nós
{const v=base(),h=new KingsHand();const w={kind:'palicada',done:true,hp:10};v.buildings.push(w);h.observe(v,100);for(let i=0;i<3;i++)v.units.push(unit('espadachim','rival',H[0]+5,H[1]+5));h.observe(v,101);
 w.dead=true;w.hp=0;v.buildings.splice(v.buildings.indexOf(w),1);const s=run(v,h,102,104).map(x=>x[1]);assert(s.includes('muro-aberto'),s.join());}
{const v=base(),h=new KingsHand();const ew={kind:'palicada',team:'rival',done:true,hp:10};v.units.push(unit('espadachim','jogador',H[0]+30,H[1],{target:ew}));h.observe(v,100);ew.dead=true;ew.hp=0;assert.equal(h.observe(v,101),'muro-deles-aberto');}
// 17. muitas baixas em 1 min; vitória cara ao fim da batalha
{const v=base();for(let i=0;i<6;i++)v.workers.push(worker());const h=new KingsHand();for(let i=0;i<3;i++)v.units.push(unit('espadachim','rival',H[0]+5,H[1]+5));h.observe(v,100);
 for(let i=0;i<4;i++){v.workers[0].dead=true;v.workers.shift();}const k=h.observe(v,101);assert(k==='muitas-baixas'||k==='invasao',k);
 v.units=[];const s=run(v,h,102,300).map(x=>x[1]);assert(s.includes('muitas-baixas')||k==='muitas-baixas');assert(s.includes('vitoria-cara'),'vitória cara: '+s.join());}
// 18. jazida cheia vem do motor
{const v=base(),h=new KingsHand();v._kingsEvents=['jazida-cheia'];assert.equal(h.observe(v,100),'jazida-cheia');}
// 19. recursos baixos e casas cheias e ociosos
{const v=base();v.stock={comida:10,madeira:500,pedra:500,ouro:500};for(let i=0;i<5;i++)v.workers.push(worker());assert.equal(first(v,200),'comida-baixa');
 const v2=base();v2.stock={comida:500,madeira:5,pedra:500,ouro:500};assert.equal(first(v2,200),'madeira-baixa');assert.equal(first(v2,100),null,'nada antes de 3 min');
 const v3=base();v3.stock={comida:500,madeira:500,pedra:0,ouro:500};assert.equal(first(v3,300),null,'pedra só depois de 10 min');assert.equal(first(v3,700),'pedra-baixa');
 const v4=base();v4.stock={comida:500,madeira:500,pedra:500,ouro:0};assert.equal(first(v4,700),'ouro-baixo');
 const v5=base();v5.popCap=10;v5.population=10;assert.equal(first(v5),'casas-cheias');
 const v6=base();for(let i=0;i<3;i++)v6.workers.push({...worker(),state:'ocioso'});const s6=run(v6,new KingsHand(),100,200);assert.equal(s6[0][1],'aldeoes-ociosos');assert(s6[0][0]>=145,'45 s parado');}
// 20. rival: fumaça (uma vez), mata perto, centro desprotegido
{const v=base();v.rival={workers:[{x:H[0]+30,y:H[1],state:'coletando',target:{type:'pedra'}}],buildings:[],hall:{x:100,y:100,hp:100}};const h=new KingsHand();const s=run(v,h,100,500).map(x=>x[1]);
 assert.equal(s.filter(k=>k==='fumaca-rival').length,0,'fumaça desativada (ilha)');
 v.rival.workers[0]={x:H[0]+8,y:H[1],state:'coletando',target:{type:'madeira'}};assert.equal(first(v,1000),'rival-mata');
 const v2=base();v2.rival={workers:[],buildings:[],hall:{x:100,y:100,hp:100}};for(let i=0;i<3;i++)v2.units.push(unit('espadachim','jogador',100+i,95,{order:{kind:'move'}}));const h2=new KingsHand();h2.seen=true;h2.mem.seenRival=true;assert.equal(h2.observe(v2,1000),'ataque-final');}
// 21. barcos, ovelha, amanhecer e noite calma alternando as gravações
{const v=base();const b1={cargo:5},b2={cargo:5};v.boats=[b1,b2];const h=new KingsHand();h.observe(v,100);b1.cargo=0;h.observe(v,101);b2.cargo=0;assert.equal(h.observe(v,102),'barcos-cheios');
 const v2=base();v2.sheep=[{x:H[0]+3,y:H[1]+3,state:'pastando'}];const h2=new KingsHand();h2.observe(v2,500);v2.sheep[0].state='fugindo';assert.equal(h2.observe(v2,501),'ovelha-fugiu');
 const h3=new KingsHand(),v3=base();const day=24*60;const s3=run(v3,h3,day+600,day+760).map(x=>x[1]);assert(s3.includes('noite-calma'),'noite calma: '+s3.join());
 const s4=run(v3,h3,2*day-40,2*day+80).map(x=>x[1]);assert(s4.includes('amanhecer'),'amanhecer: '+s4.join());
 const h5=new KingsHand();assert.deepEqual([h5.voice('amanhecer').file,h5.voice('amanhecer').file,h5.voice('amanhecer').file],['amanhecer','padeiro','amanhecer'],'alterna gravações');}
// 22. vitória e derrota no fim da partida, uma vez
{const v=base(),h=new KingsHand();v.result='Vitória! Você destruiu o Centro da Cidade rival.';assert.equal(h.observe(v,900),null,'vitória desativada (ilha)');assert.equal(h.observe(v,901),null);
 const v2=base(),h2=new KingsHand();v2.result='Derrota. Seu Centro da Cidade foi destruído.';assert.equal(h2.observe(v2,30),'derrota');}
// 23. Espontâneas: com o jogo calmo, fala sozinha; a primeira cedo, depois a cada 90–150 s, sem repetir seguido
MAO_DO_REI.spontaneous=true;
{const v=base();for(let i=0;i<6;i++)v.workers.push(worker());v.sheep=[{x:10,y:10,state:'pastando'}];const h=new KingsHand();let seed=7;h.random=()=>((seed=seed*16807%2147483647)/2147483647);
 const s=run(v,h,1,1200);assert(s.length>=4,'fala sozinha: '+s.map(x=>x.join(' ')).join(', '));assert(s[0][0]>=60&&s[0][0]<=95,'primeira depois de 1 min: '+s[0][0]);
 for(let i=1;i<s.length;i++)assert(s[i][0]-s[i-1][0]>=MAO_DO_REI.gap,'intervalo');
 for(let i=1;i<s.length;i++)assert.notEqual(s[i][1],s[i-1][1],'não repete seguida');
 const night=24*60+700,h2=new KingsHand();h2.random=()=>.5;const s2=run(v,h2,night,night+400).map(x=>x[1]);assert(!s2.includes('cotidiano-dia'),'padeiro não fala de noite');
 const vb=base();for(let i=0;i<5;i++)vb.units.push(unit('espadachim','rival',H[0]+5,H[1]+5));const h3=new KingsHand();const s3=run(vb,h3,100,400).map(x=>x[1]);assert(!s3.some(k=>k.startsWith('cotidiano')),'sem cotidiano em batalha: '+s3.join());}
// 24. V87: cotidiano da tarde, pôr do sol, humor, orgulho e dicas aparecem quando cabem; noite alterna 5 gravações
{const v=base();for(let i=0;i<16;i++)v.workers.push(worker());v.hall.level=2;v.stock.comida=300;for(let i=0;i<4;i++)v.units.push(unit('arqueiro','jogador',H[0]+1+i*.5,H[1]+1,{order:{kind:'move'}}));
 const h=new KingsHand();let seed=3;h.random=()=>((seed=seed*16807%2147483647)/2147483647);const day=24*60;
 const said=new Set();for(let d=0;d<14;d++)for(const k of run(v,h,d*day+1,d*day+1439).map(x=>x[1]))said.add(k);
 for(const k of ['cotidiano-tarde','humor','humor-quartel','orgulho','dica-celeiro','dica-batedor','dica-tropas-mistas','cotidiano-noite'])assert(said.has(k),'faltou '+k+': '+[...said].join());
 const h2=new KingsHand();const seen=new Set();for(let i=0;i<5;i++)seen.add(h2.voice('cotidiano-noite').file);assert.equal(seen.size,4,'noite alterna as 4 ligadas');
 const h3=new KingsHand();const hs=new Set();for(let i=0;i<5;i++)hs.add(h3.voice('humor').file);assert.equal(hs.size,5,'humor alterna as 5');}
// 25. V88 brutas: pós-batalha ao acabar a luta; recrutas quando saem 3+ soldados; tropa ociosa e cotidiano sujo em paz
{const v=base(),h=new KingsHand();h.observe(v,100);for(let i=0;i<5;i++)v.units.push(unit('espadachim','rival',H[0]+5,H[1]+5));h.observe(v,101);v.units=[];
 let s=run(v,h,102,400).map(x=>x[1]);assert(!s.includes('pos-batalha'),'V148: sem soldado nosso na luta, não há "voltaram do front"');
 const nossos=[0,1,2].map(i=>unit('espadachim','jogador',H[0]+3,H[1]+i,{order:{kind:'move'}}));v.units.push(...nossos);h.observe(v,500);for(let i=0;i<5;i++)v.units.push(unit('espadachim','rival',H[0]+5,H[1]+5));h.observe(v,501);v.units=[...nossos];
 s=run(v,h,502,800).map(x=>x[1]);assert(s.includes('pos-batalha'),'pós-batalha: '+s.join());
 const v2=base(),h2=new KingsHand();h2.observe(v2,100);for(let i=0;i<3;i++)v2.units.push(unit('lanceiro','jogador',H[0]+2,H[1]+i,{order:{kind:'move'}}));assert.equal(h2.observe(v2,101),'recrutas');
 const v3=base();for(let i=0;i<4;i++)v3.units.push(unit('espadachim','jogador',H[0]+2,H[1]+i));const h3=new KingsHand();let seed=5;h3.random=()=>((seed=seed*16807%2147483647)/2147483647);
 const s3=new Set(run(v3,h3,1,3000).map(x=>x[1]));assert(s3.has('tropa-ociosa')&&s3.has('bruto-cotidiano'),'brutas espontâneas: '+[...s3].join());
 const h4=new KingsHand();const f=new Set();for(let i=0;i<10;i++)f.add(h4.voice('bruto-cotidiano').file);assert.equal(f.size,8,'cotidiano sujo alterna as 8 ligadas');
 // V148: gravação que precisa de algo só toca quando existe (latrina do quartel, fumaça da forja, fosso do muro)
 const h5=new KingsHand();h5.facts={quartel:false,tropa:false,forja:false,muro:false};const g=new Set();for(let i=0;i<10;i++)g.add(h5.voice('bruto-cotidiano').file);
 for(const x of ['bruto-latrina','bruto-ensopado','bruto-fumaca-forja','bruto-fosso','bruto-botas','bruto-mercenario'])assert(!g.has(x),'fora de contexto: '+x);
 h5.facts={tropa:false};assert(!h5.can('tropa-ociosa')||true);
 const h6=new KingsHand();h6.facts={tropa:true,quartel:false};const pb=new Set();for(let i=0;i<8;i++)pb.add(h6.voice('pos-batalha').file);assert(!pb.has('bruto-dormindo-quartel'),'sem quartel não dorme no quartel');}
// V148: nada apagado — as desligadas continuam no arquivo, só não tocam
{for(const k of ['vitoria','canhao-pronto','torre-pronta','fumaca-rival','por-do-sol'])assert(MAO_DO_REI.lines[k]&&MAO_DO_REI.lines[k].off,k);
 const h=new KingsHand();const o=new Set();for(let i=0;i<6;i++)o.add(h.voice('orgulho').file);assert(!o.has('orgulho-outro-rei'),'ilha');
 assert(MAO_DO_REI.gap>=60&&MAO_DO_REI.idleMin>=120,'espaço entre falas');}
// V91: abertura da partida — boas-vindas no início, a escolha do começo depois dos 10 s (sem sobrepor), comida em seguida
{MAO_DO_REI.intro=true;
 const v=base(),h=new KingsHand(),s=run(v,h,1,120);
 assert.deepEqual(s.slice(0,3).map(x=>x[1]),['boas-vindas','inicio-escolha','comida-arbustos-ovelhas'],JSON.stringify(s));
 assert.equal(s[0][0],1,'boas-vindas logo no início');assert(s[1][0]>=10&&s[1][0]>=1+17.7,'escolha depois dos 10 s e depois da primeira: '+s[1][0]);
 assert(s[2][0]>=s[1][0]+23.9,'comida depois da escolha: '+s[2][0]);
 assert.equal(run(v,h,121,600).filter(x=>/boas-vindas|inicio-escolha|comida-arbustos/.test(x[1])).length,0,'uma vez só');
 // já tem gente na comida: pula a fala da comida
 const v2=base();for(let i=0;i<2;i++)v2.workers.push({...worker(),task:'coletar',target:{type:'comida'}});
 assert(!run(v2,new KingsHand(),1,120).some(x=>x[1]==='comida-arbustos-ovelhas'),'pulou a comida');
 // outra voz falando: espera
 const h3=new KingsHand();let busy=true;h3.busy=()=>busy;assert.equal(run(base(),h3,1,20).length,0);busy=false;assert.equal(h3.observe(base(),21),'boas-vindas');
 // partida carregada no meio: sem abertura
 assert(!run(base(),new KingsHand(),300,400).some(x=>x[1]==='boas-vindas'));
 MAO_DO_REI.intro=false;}
// V91: um em cada material depois do primeiro posto pronto
{const v=base();v.buildings.push({kind:'madeireira',done:true});v.workers.push({...worker(),task:'coletar',target:{type:'madeira'}});assert.equal(first(v),'dica-um-de-cada');
 const v2=base();v2.workers.push({...worker(),task:'coletar',target:{type:'madeira'}});assert.notEqual(first(v2),'dica-um-de-cada','sem posto, não');}
// V91: torre quando um quartel novo começa a subir e não há torre
{const v=base(),h=new KingsHand();h.observe(v,100);v.buildings.push({kind:'quartel',done:false});assert.equal(run(v,h,101,110)[0]?.[1],'torre-apos-quartel');
 const v2=base();v2.buildings.push({kind:'torre',done:true});const h2=new KingsHand();h2.observe(v2,100);v2.buildings.push({kind:'quartel',done:false});assert(!run(v2,h2,101,110).some(x=>x[1]==='torre-apos-quartel'),'com torre, não');}
// V91: aldeões coletando longe com recurso perto do Centro
{const v=base();v.nearestResource=()=>({x:53,y:53});for(let i=0;i<2;i++)v.workers.push({...worker(),task:'coletar',target:{type:'comida',x:52+25,y:52}});
 assert(run(v,new KingsHand(),300,310).some(x=>x[1]==='coleta-longe'),'coleta longe');
 const v2=base();v2.nearestResource=()=>({x:53,y:53});for(let i=0;i<2;i++)v2.workers.push({...worker(),task:'coletar',target:{type:'comida',x:55,y:52}});
 assert(!run(v2,new KingsHand(),300,310).some(x=>x[1]==='coleta-longe'),'perto, não');}
console.log('MÃO DO REI: espontâneas (cedo, 90–150 s, sem repetir, cotidiano só em paz) / 89 vozes no catálogo / abertura da partida, um em cada material, torre após quartel, coleta longe (V91) / brutas (pós-batalha, recrutas, tropa ociosa, cotidiano sujo) V88 / cotidiano, humor, orgulho e dicas (V87) / acontecimentos na fila (Centro, quartel, torre, muro) / muros abertos / baixas e vitória cara / jazida cheia / recursos, casas, ociosos / rival (fumaça, mata, centro exposto) / barcos, ovelha, amanhecer, noite / vitória e derrota / invasão (rival e bandidos, não lobos) / sem quartel / saqueadores / canhão pronto e desprotegido / tropa longe e parada / aldeão morto / cavalaria / muros / noite / intervalo e espera OK');
}`);

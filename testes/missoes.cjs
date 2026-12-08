'use strict';
// V168: missões contra o Caldrogo — sempre 4, prazo de 10 min, metas que sobem, prêmio entregue.
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
 const v=village;
 if(!v.missoes)Missoes.iniciar(v);
 Missoes.passo(v);
 const E=v.missoes;
 assert.equal(E.ativas.length,MISSOES.vagas,'sempre 4 missões');
 assert(E.ativas.every(m=>m.fim-m.t0===600),'10 minutos cada');
 assert(E.ativas.every(m=>Object.keys(m.premio.ingredientes).length>0),'todo prêmio tem ingrediente');
 // força uma missão de abater e cumpre
 if(!v.rival&&typeof v.startRival==='function')v.startRival();
 const c=Missoes.candidatas(v).find(c=>c.tipo==='matar');assert(c,'com o Caldrogo no jogo há missão de abater');
 E.ativas=E.ativas.filter(m=>m.tipo!=='matar').slice(0,3);E.ativas.unshift({id:999,tipo:'matar',alvo:null,chave:'matar',meta:5,prog:0,icone:'sword',titulo:'Abata 5',nivel:1,t0:v.time,fim:v.time+600,premio:{recursos:{ouro:50},ingredientes:{fungo:7},pocao:'gelo'},feita:false});
 const ouro=v.stock.ouro,fungo=v.alchemyStock().fungo,gelo=v.potionStock().gelo||0;
 const us=[];for(let i=0;i<5;i++)us.push(v.makeUnit('espadachim','rival',v.rival.hall.x+3,v.rival.hall.y+3));Missoes.olhar(v);for(const u of us)v.kill(u);Missoes.olhar(v);
 assert.equal(E.ativas[0].prog,5);assert(E.ativas[0].feita,'cumprida');
 assert.equal(v.stock.ouro,ouro+50);assert.equal(v.alchemyStock().fungo,fungo+7);assert.equal(v.potionStock().gelo,gelo+1);
 assert.equal(E.nivel.matar,1,'sobe de nível');
 const prox=Missoes.candidatas(v).find(c=>c.tipo==='matar');assert.equal(prox.meta,MISSOES.metas.matar[1],'a próxima pede mais');
 // aldeão do Caldrogo não conta como soldado
 E.ativas[1]={...E.ativas[0],id:998,chave:'matar',prog:0,feita:false,meta:3};
 const w=v.rival.workers[0];if(w){v.kill(w);Missoes.olhar(v);assert.equal(E.ativas[1].prog,0,'aldeão não conta');}
 // prazo: vence e troca
 E.ultimoPasso=null;for(const m of E.ativas)if(!m.feita)m.fim=v.time-1;
 const ids=E.ativas.map(m=>m.id);Missoes.passo(v);
 assert.equal(E.ativas.length,4);assert(E.ativas.filter(m=>!m.feita).every(m=>!ids.includes(m.id)&&m.fim>v.time),'vencidas trocadas');assert(E.trocadas>0);
 // coleta conta pelo barramento
 E.ativas[2]={id:997,tipo:'coletar',alvo:'ouro',chave:'coletar:ouro',meta:100,prog:0,icone:'ouro',titulo:'Colete',nivel:1,t0:v.time,fim:v.time+600,premio:{recursos:{},ingredientes:{casca:4},pocao:null},feita:false};
 architectureOf(v).bus.emit('recurso.entregue',{id:1,type:'ouro',amount:40,team:'jogador'});
 architectureOf(v).bus.emit('recurso.entregue',{id:2,type:'ouro',amount:40,team:'rival'});architectureOf(v).bus.flush();
 assert.equal(E.ativas[2].prog,40,'só a coleta do jogador conta');
 // poção usada (estoque caiu) e esquadrão novo contam
 E.ativas[3]={id:996,tipo:'pocoes',alvo:null,chave:'pocoes',meta:2,prog:0,icone:'pocao:cura',titulo:'Use 2',nivel:1,t0:v.time,fim:v.time+600,premio:{recursos:{},ingredientes:{ervas:4},pocao:null},feita:false};
 v.potionStock().cura=3;Missoes.olhar(v);v.potionStock().cura=1;Missoes.olhar(v);assert.equal(E.ativas[3].prog,2,'poções usadas');
 console.log('MISSÕES: 4 ativas / 10 min / abates do Caldrogo / prêmio com ingredientes / metas sobem / prazo troca / coleta OK');
}`);

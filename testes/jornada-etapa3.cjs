'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path');const {boot}=require('./interface.cjs');const app=boot();
function run(prova=false,integrado=false){return JSON.parse(app.run(`(()=>{
 const v=new Village(()=>{}),J=criarJornada(v,{auto:true,escolhaAuto:ops=>{for(const pref of [${JSON.stringify(prova?'Guardar como prova':'Destruir o pó')},'Usar','Comprar']){const k=ops.findIndex(t=>t.startsWith(pref));if(k>=0)return k;}return 0;}});
 assert(!J.erro);const army=[J.soldado];for(let i=0;i<11;i++)army.push(v.makeUnit('espadachim','jogador',J.soldado.x+(i%3)*.3,J.soldado.y+Math.floor(i/3)*.3));
 if(!${integrado}){J.curou=true;J.aceitouPedido=true;J.ir('povoado');}
 function build(kind){for(let r=5;r<25;r++)for(let k=0;k<32;k++){const x=Math.round(v.hall.x+2+Math.cos(k/32*6.28)*r),y=Math.round(v.hall.y+2+Math.sin(k/32*6.28)*r),size=kind==='quartel'?3:2;if(!v.placementProblem(x,y,size,kind)){const b=v.placeBuilding(kind,x,y,[],true);if(typeof b==='object'){v.completeHouse(b);return true;}}}return false;}
 for(let i=0;i<30*60*12&&!J.fim;i++){
   v.update(1/30);
   if(i%30===0){
     const enemies=v.units.filter(u=>u.jornadaGrupo&&!u.dead),battle=['entradaVila','protegerArtesao','escoltaVila','batalhaSino'].includes(J.cena)&&enemies.length;
     for(const u of army.filter(u=>!u.dead)){
       if(battle){const t=enemies.slice().sort((a,b)=>Math.hypot(u.x-a.x,u.y-a.y)-Math.hypot(u.x-b.x,u.y-b.y))[0];v.attackWith({members:[u]},t);}
       else if(J.alvo){const p=typeof J.alvo==='function'?J.alvo():J.alvo;if(Math.hypot(u.x-p[0],u.y-p[1])>2.5)v.orderMove(u,...p);}
     }
   }
   if(J.cena==='quartel'&&!v.buildings.some(b=>b.kind==='quartel')){v.stock.madeira=3000;v.stock.pedra=3000;build('quartel');}
   if(J.cena==='abrigoVila'){v.stock.madeira=3000;v.stock.pedra=3000;while(v.houses<2||v.popCap-v.population<4)if(!build('casa'))break;}
 }
 const S=J.sinoCasa;return JSON.stringify({fim:J.fim,cena:J.cena,erro:J.erroEtapa3,cap:J.capituloConcluido,livre:J.fadaLibertada,po:J.destinoPo,mapa:J.mapaObtido,relation:v.gnomes?.relation,unlock:J.gnomosDesbloqueados,workers:v.workers.filter(w=>w.gnomo).length,pop:v.population,ref:J.refugiadosAbrigados,
 tempo:Math.round(v.time),progresso:S?.progresso,front:S?.frente,neta:J.povoado?.refugiados.filter(n=>n.tipo==='neta').map(n=>({x:n.x,y:n.y,rota:n.rota.length})),costa:S?.costa,guards:S?.guardas.map(u=>({dead:u.dead,hp:u.hp})),cenas:J.log.filter(l=>l.startsWith('cena:')),log:J.log,alive:army.filter(u=>!u.dead).length,army:army.map(u=>({x:u.x,y:u.y,route:u.route.length,goal:u.goal,target:u.target?.type}))});
})()`));}
for(const prova of [false,true]){
 const a=run(prova);assert(a.fim&&a.cap,'capítulo não concluiu: '+JSON.stringify(a));assert(a.livre&&a.mapa&&!a.unlock);assert(["aliados","perdidos"].includes(a.relation));assert.equal(a.po,prova?'prova':'destruido');assert.equal(a.workers,0);assert.equal(a.ref,0);assert(a.guards.length===4&&a.guards.every(u=>u.dead));
 for(const c of ['relatoSino','caminhoSino','batalhaSino','libertarFada','voltaSenhora','mapaRemessas','costaRemessas','retornoCapitulo','fimCapitulo1'])assert(a.cenas.includes('cena: '+c));
 assert(a.log.includes('senhora: A dívida é minha. Não vou pedir que vocês paguem por ela.'));
 console.log('ETAPA 3: '+a.po+' / '+a.tempo+'s / 4 inimigos / fada livre / costa / vila independente / sem recrutamento.');
}
const completo=run(false,true);assert(completo.cap,JSON.stringify(completo));assert(completo.cenas.includes('cena: inicio'));assert(completo.cenas.includes('cena: voss'));
console.log('CAPÍTULO 1 COMPLETO: início > Etapas 1, 2 e 3 > aliança / '+completo.tempo+'s / Caldrogo ativo.');

// A relação é persistente; não concede moradores ao jogador.
const saved=new Map();app.context.localStorage={getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,String(v)),removeItem:k=>saved.delete(k)};
app.run(`(()=>{
 const v=new Village(()=>{}),J=criarJornada(v,{auto:true,etapaMax:1});J.aceitouPedido=true;J.curou=true;
 const before=v.population;GnomosJornada.liberar(J);assert(!J.gnomosDesbloqueados);assert.equal(v.population,before);assert(!GnomosJornada.treinar(v));assert(v.gnomes);assert.equal(v.gnomes.relation,'aliados');
})()`);
assert.equal(saved.get('aldeia-gnomos-relacao'),'aliados');assert(!saved.has('aldeia-gnomos-desbloqueados'));
const reload=boot();reload.context.localStorage={getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,String(v))};
reload.run(`(()=>{
 assert(!hallPanel().includes('data-action="train-gnomo"'));
 const wet=new Uint8Array(SIZE*SIZE);wet[indexOfTile(60,60)]=1;
 const fake={hall:{x:18,y:18},around:()=>[[22,22]],water:{wet},blocked:()=>false};assert.equal(costaDasRemessas({v:fake}),null);
})()`);
console.log('COMANDANTE: relação persistente / nenhum recrutamento ou morador grátis / vila independente / costa sem confundir lago OK.');

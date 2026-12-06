'use strict';
const assert=require('assert');const {boot}=require('./interface.cjs');const app=boot();
function run(curou,integrado=false){return JSON.parse(app.run(`(()=>{
 const v=new Village(()=>{});const J=criarJornada(v,{auto:true,etapaMax:2,escolhaAuto:ops=>{const k=ops.findIndex(s=>s.startsWith(${curou}?'Usar':'Guardar'));return k>=0?k:0;}});assert(!J.erro);J.curou=${curou};
 // O teste começa no sino, com a tropa que o jogador preparou na etapa anterior.
 const army=[J.soldado];for(let i=0;i<7;i++)army.push(v.makeUnit('espadachim','jogador',J.soldado.x+(i%2)*.4,J.soldado.y+Math.floor(i/2)*.3));
 if(!${integrado}){J.ir('povoado');assert(J.povoado,'povoado conectado: '+J.erroEtapa2);}
 const stock0={...v.stock};let homeDone=false,last=null;
 for(let i=0;i<30*60*18&&!J.fim;i++){
   v.update(1/30);
   if(i%30===0){
     const enemies=v.units.filter(u=>u.jornadaGrupo&&!u.dead);
     const combat=['entradaGnomo','protegerArtesao','escoltaGnomo'].includes(J.cena)&&enemies.length;
     if(combat){for(const u of army.filter(u=>!u.dead)){const target=enemies.slice().sort((a,b)=>Math.hypot(u.x-a.x,u.y-a.y)-Math.hypot(u.x-b.x,u.y-b.y))[0];v.attackWith({members:[u]},target);}}
     else if(J.alvo){const target=typeof J.alvo==='function'?J.alvo():J.alvo;for(const u of army.filter(u=>!u.dead))if(Math.hypot(u.x-target[0],u.y-target[1])>2.5)v.orderMove(u,target[0],target[1]);}
   }
   if(J.cena==='quartel'&&!v.buildings.some(b=>b.kind==='quartel')){
     v.stock.madeira=2000;v.stock.pedra=2000;
     for(let r=5;r<20&&!v.buildings.some(b=>b.kind==='quartel');r++)for(let k=0;k<24;k++){
       const x=Math.round(v.hall.x+2+Math.cos(k/24*6.28)*r),y=Math.round(v.hall.y+2+Math.sin(k/24*6.28)*r);
       if(!v.placementProblem(x,y,3,'quartel')){const b=v.placeBuilding('quartel',x,y,[],true);if(typeof b==='object'){v.completeHouse(b);break;}}
     }
   }
   if(J.cena==='abrigoGnomo'&&!homeDone){
     v.stock.madeira=2000;v.stock.pedra=2000;
     for(let r=5;r<20&&v.houses<2;r++)for(let k=0;k<32&&v.houses<2;k++){
       const x=Math.round(v.hall.x+2+Math.cos(k/32*Math.PI*2)*r),y=Math.round(v.hall.y+2+Math.sin(k/32*Math.PI*2)*r);
       if(!v.placementProblem(x,y,2,'casa')){const b=v.placeBuilding('casa',x,y,[],true);if(typeof b==='object')v.completeHouse(b);}
     }homeDone=true;
   }
 }
 const E=J.povoado;assert(E,"não alcançou o povoado: "+J.cena);
 return JSON.stringify({fim:J.fim,cena:J.cena,etapa2:J.etapa2Concluida,abrigados:J.refugiadosAbrigados,casas:v.houses,
 guardas:[...E.guardas,...E.reforcos,...(E.emboscada||[])].map(u=>({dead:u.dead,hp:u.hp})),
 refugiados:E.refugiados.map(n=>({x:n.x,y:n.y,d:Math.hypot(n.x-v.hall.x-2,n.y-v.hall.y-2)})),tempo:v.time,
 cenas:J.log.filter(s=>s.startsWith('cena: ')),log:J.log,alive:army.filter(u=>!u.dead).length,erro:J.erroEtapa2,
 progresso:E.progresso,porta:E.porta,art:[E.artesao.x,E.artesao.y],destinos:E.destinos});
})()`));}
for(const curou of [true,false]){
 const a=run(curou);assert(a.fim,'não concluiu: '+JSON.stringify(a));assert(a.etapa2);assert.equal(a.abrigados,4);assert(a.casas>=2);assert(a.guardas.length===7&&a.guardas.every(u=>u.dead),'batalhas reais completas');
 assert(a.refugiados.length===4&&a.refugiados.every(n=>n.d<9),'todos os moradores chegaram caminhando');
 assert(a.log.includes(curou?'aldeao: Está vivo. Tratamos os ferimentos dele.':'gnomo: Lina! Pegue os panos e vá pela trilha do fundo. Depressa!'));
 for(const cena of ['povoado','entradaGnomo','depositoGnomo','protegerArtesao','resgateGnomo','escoltaGnomo','abrigoGnomo','fimEtapa2'])assert(a.cenas.includes('cena: '+cena),cena);
 console.log('ETAPA 2: '+(curou?'curou':'guardou')+' / '+Math.round(a.tempo)+'s / '+a.alive+' soldados vivos / 7 guardas derrotados / 4 moradores escoltados e abrigados.');
}

const completo=run(true,true);assert(completo.fim&&completo.etapa2,JSON.stringify(completo));
assert(completo.cenas.includes('cena: ferido'));assert(completo.cenas.includes('cena: fimEtapa2'));
console.log('CAPÍTULO INTEGRADO: início > velha > chegada do Voss > sino > povoado > resgate > abrigo / '+Math.round(completo.tempo)+'s.');
app.run(`(()=>{
 const v=new Village(()=>{}),J=criarJornada(v,{auto:true,etapaMax:2});J.ir('povoado');const E=J.povoado;assert(E);
 E.artesao.hidden=false;J.ir('protegerArtesao');J.atualizar(20);assert.equal(E.progresso,0,'não abre sem tropas protegendo');
 for(const u of E.reforcos.slice())v.kill(u,0);
 J.atualizar(20);assert.equal(E.progresso,0,'vencer sozinho não substitui acompanhar o artesão');
 J.soldado.x=E.porta[0];J.soldado.y=E.porta[1];J.atualizar(9);assert(!E.aberto,'não libera antes do tempo de trabalho');
 J.atualizar(10);assert(E.aberto&&E.refugiados.length===4,'liberta ao concluir o trabalho');
 // A escolta exige presença do jogador e aguarda os perseguidores.
 const snap=E.refugiados.map(n=>[n.x,n.y]);J.soldado.x=v.hall.x;J.soldado.y=v.hall.y;
 J.atualizar(.5);assert.deepEqual(E.refugiados.map(n=>[n.x,n.y]),snap,'não caminha sem escolta');
 J.soldado.x=E.porta[0];J.soldado.y=E.porta[1];const inimigo=v.makeUnit('bandido','inimigo',E.porta[0]+1,E.porta[1]);E.emboscada=[inimigo];
 J.atualizar(.5);assert.deepEqual(E.refugiados.map(n=>[n.x,n.y]),snap,'aguarda eliminar perseguidores');
 J.ir('abrigoGnomo');J.atualizar(1);assert(!J.refugiadosAbrigados&&!J.fim,'abrigo não é concedido sem casas e vagas');
 const classico=new Village(()=>{});assert.equal(classico.population,classico.workers.length+classico.soldiers,'população clássica preservada');
})()`);
console.log('CONTRATOS: proteção e tempo de abertura / todos os moradores / presença e ameaça na escolta / abrigo e vagas / população clássica OK.');

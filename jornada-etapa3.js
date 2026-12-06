"use strict";
// V119 — capítulo 1, Etapa 3. Falas identificadas para dublagem posterior.
const ETAPA3_FALAS = [
  {
    "id": "relato-1",
    "quem": "neta",
    "tags": "[serious] [low voice]",
    "texto": "Na casa do sino, eles guardavam caixas que ninguém podia abrir."
  },
  {
    "id": "relato-2",
    "quem": "conselheiro",
    "tags": "[concerned]",
    "texto": "E o que havia nessas caixas?"
  },
  {
    "id": "relato-3",
    "quem": "neta",
    "tags": "[hesitant]",
    "texto": "Pó. Do mesmo brilho que fica no fundo das garrafas da minha avó."
  },
  {
    "id": "relato-4",
    "quem": "aldeao",
    "tags": "[uneasy]",
    "texto": "As poções que nós compramos…"
  },
  {
    "id": "relato-5",
    "quem": "neta",
    "tags": "[firm]",
    "texto": "Eu preciso voltar lá. Tem alguém que não saiu com a gente."
  },
  {
    "id": "relato-6",
    "quem": "artesao",
    "tags": "[serious]",
    "texto": "A porta dos fundos tem uma trava de ferro. Procurem a argola por baixo da dobradiça."
  },
  {
    "id": "relato-7",
    "quem": "conselheiro",
    "tags": "[determined]",
    "texto": "Senhor, reúna as tropas. Desta vez, vamos até a casa do sino."
  },
  {
    "id": "sino-1",
    "quem": "aldeao",
    "tags": "[whispers] [nervous]",
    "texto": "Tem luz naquela gaiola. Está se mexendo."
  },
  {
    "id": "sino-2",
    "quem": "neta",
    "tags": "[urgent]",
    "texto": "Afaste-se dela!"
  },
  {
    "id": "sino-3",
    "quem": "bruxa",
    "tags": "[amused] [cold]",
    "texto": "A menina voltou. E trouxe gente para carregar as caixas."
  },
  {
    "id": "sino-4",
    "quem": "conselheiro",
    "tags": "[firm]",
    "texto": "Solte quem está aí dentro."
  },
  {
    "id": "sino-5",
    "quem": "bruxa",
    "tags": "[mocking]",
    "texto": "Vocês bebem o que eu vendo e depois vêm me ensinar o que é certo?"
  },
  {
    "id": "sino-6",
    "quem": "neta",
    "tags": "[angry]",
    "texto": "Eles não sabiam. Eu sei. E vou tirar ela daí."
  },
  {
    "id": "sino-7",
    "quem": "bruxa",
    "tags": "[threatening]",
    "texto": "Então venham buscar a chave."
  },
  {
    "id": "grade-1",
    "quem": "fada",
    "tags": "[weak] [urgent]",
    "texto": "Não quebrem as barras… A argola. Embaixo."
  },
  {
    "id": "grade-2",
    "quem": "neta",
    "tags": "[gentle]",
    "texto": "Eu estou aqui. Não vou sair sem você."
  },
  {
    "id": "grade-3",
    "quem": "conselheiro",
    "tags": "[firm]",
    "texto": "Protejam a porta. Precisamos de tempo para abrir essa trava."
  },
  {
    "id": "livre-1",
    "quem": "fada",
    "tags": "[breathless] [relieved]",
    "texto": "O ar… Eu tinha esquecido o cheiro da chuva."
  },
  {
    "id": "livre-2",
    "quem": "aldeao",
    "tags": "[softly]",
    "texto": "Esse brilho nas caixas vinha de você?"
  },
  {
    "id": "livre-3",
    "quem": "fada",
    "tags": "[sad]",
    "texto": "De mim. E de outras que já não estão aqui."
  },
  {
    "id": "livre-4",
    "quem": "neta",
    "tags": "[shaken]",
    "texto": "Ela dizia que era um ingrediente raro."
  },
  {
    "id": "livre-5",
    "quem": "fada",
    "tags": "[bitter]",
    "texto": "Era mais fácil vender assim."
  },
  {
    "id": "livre-6",
    "quem": "conselheiro",
    "tags": "[grave]",
    "texto": "Encontramos pó suficiente para muitas remessas. Isso ia para onde?"
  },
  {
    "id": "livre-7",
    "quem": "fada",
    "tags": "[tired]",
    "texto": "Para a névoa. Homens vinham buscar as caixas e sumiam nela."
  },
  {
    "id": "livre-8",
    "quem": "neta",
    "tags": "[resolved]",
    "texto": "Minha avó vai precisar olhar para mim quando responder."
  },
  {
    "id": "po-destruir",
    "quem": "fada",
    "tags": "[softly] [relieved]",
    "texto": "Deixem o vento levar. Ninguém mais vai vender o que tiraram de nós."
  },
  {
    "id": "po-prova",
    "quem": "conselheiro",
    "tags": "[serious]",
    "texto": "Ficará guardado como prova. Não vai para as poções nem para o comércio."
  },
  {
    "id": "aviso-fada",
    "quem": "fada",
    "tags": "[serious] [softly]",
    "texto": "Se seguirem essas remessas, procurem a Floresta das Fadas. Mas não entrem nela como quem vai buscar mercadoria."
  },
  {
    "id": "volta-1",
    "quem": "senhora",
    "tags": "[shaken] [hesitant]",
    "texto": "Você… voltou."
  },
  {
    "id": "volta-2",
    "quem": "neta",
    "tags": "[hurt]",
    "texto": "Olhe para mim, vó. O que tinha naquelas garrafas?"
  },
  {
    "id": "volta-3",
    "quem": "senhora",
    "tags": "[quietly]",
    "texto": "Eu sabia de onde vinha o pó."
  },
  {
    "id": "volta-4",
    "quem": "neta",
    "tags": "[angry] [strained]",
    "texto": "E continuou comprando?"
  },
  {
    "id": "volta-5",
    "quem": "senhora",
    "tags": "[ashamed]",
    "texto": "Continuei. As pessoas pagavam. Eu dizia a mim mesma que elas precisavam das poções."
  },
  {
    "id": "volta-6",
    "quem": "conselheiro",
    "tags": "[stern]",
    "texto": "E quando não conseguiu pagar?"
  },
  {
    "id": "volta-7",
    "quem": "senhora",
    "tags": "[hesitant] [sad]",
    "texto": "Eu entreguei minha neta. Disse que seria por pouco tempo."
  },
  {
    "id": "volta-8",
    "quem": "neta",
    "tags": "[hurt] [low voice]",
    "texto": "Você disse que eu ia ajudar uma amiga sua."
  },
  {
    "id": "volta-9",
    "quem": "senhora",
    "tags": "[shaky]",
    "texto": "Eu menti."
  },
  {
    "id": "volta-10",
    "quem": "senhora",
    "tags": "[serious] [softly]",
    "texto": "A dívida é minha. Não vou pedir que vocês paguem por ela."
  },
  {
    "id": "volta-11",
    "quem": "neta",
    "tags": "[resolved]",
    "texto": "Hoje eu volto para a vila. Não para esta casa."
  },
  {
    "id": "volta-12",
    "quem": "senhora",
    "tags": "[sad]",
    "texto": "Eu sei. As garrafas que restam ficam aqui. Não vendo mais nenhuma."
  },
  {
    "id": "volta-13",
    "quem": "conselheiro",
    "tags": "[firm]",
    "texto": "A decisão de voltar será dela. Agora vamos levá-la para casa."
  },
  {
    "id": "mapa-1",
    "quem": "artesao",
    "tags": "[focused]",
    "texto": "Este papel veio no fundo de uma das caixas. Tem o desenho de uma enseada."
  },
  {
    "id": "mapa-2",
    "quem": "aldeao",
    "tags": "[surprised]",
    "texto": "Eu conheço essas pedras. Ficam depois da mata, perto do mar."
  },
  {
    "id": "mapa-3",
    "quem": "neta",
    "tags": "[serious]",
    "texto": "Foi por ali que levaram as outras caixas. Eu ouvi os homens falando da névoa."
  },
  {
    "id": "mapa-4",
    "quem": "conselheiro",
    "tags": "[measured]",
    "texto": "Vamos conferir a costa. A vila precisa saber para onde essas caixas vão."
  },
  {
    "id": "mar-1",
    "quem": "aldeao",
    "tags": "[whispers]",
    "texto": "Senhor… caixas abertas na areia. E marcas de arrasto."
  },
  {
    "id": "mar-2",
    "quem": "conselheiro",
    "tags": "[grave]",
    "texto": "As marcas entram na névoa. Quem levou essas caixas conhece um caminho que nós não enxergamos."
  },
  {
    "id": "mar-3",
    "quem": "aldeao",
    "tags": "[uneasy]",
    "texto": "Eles vão voltar para buscar outra remessa?"
  },
  {
    "id": "mar-4",
    "quem": "conselheiro",
    "tags": "[firm]",
    "texto": "Se voltarem, não vão encontrar nada."
  },
  {
    "id": "mar-5",
    "quem": "conselheiro",
    "tags": "[thoughtful]",
    "texto": "Já temos um destino. Agora precisamos preparar a vila para chegar à Floresta das Fadas."
  },
  {
    "id": "fim-1",
    "quem": "comandante",
    "tags": "[grateful] [determined]",
    "texto": "Minha vila vai se reerguer ao lado da sua. Meus coletores voltam ao trabalho, e o que trouxerem eu vendo primeiro para vocês."
  },
  {
    "id": "fim-2",
    "quem": "neta",
    "tags": "[softly]",
    "texto": "Obrigada por nos trazer de volta. Mesmo sem saber quem éramos."
  },
  {
    "id": "fim-3",
    "quem": "conselheiro",
    "tags": "[warm] [serious]",
    "texto": "Agora temos um vizinho, senhor. Se protegermos a vila do Comandante, não vai faltar ingrediente para as poções."
  }
];
const GnomosJornada = {
  liberados(){try{return localStorage.getItem("aldeia-gnomos-desbloqueados")==="1";}catch(_){return false;}},
  treinar(){return false;},
  liberar(J){
    J.gnomosDesbloqueados=false;
    const relation=J.aceitouPedido===true&&J.curou===true?"aliados":"hostil";
    J.relacaoGnoma=relation;
    try{localStorage.setItem("aldeia-gnomos-relacao",relation);localStorage.setItem("aldeia-jornada-cap1","concluido");localStorage.removeItem?.("aldeia-gnomos-desbloqueados");}catch(_){}
    if(typeof VilaGnoma!=="undefined")VilaGnoma.ensure(J.v,J,relation);
    if(J.v.gnomes&&!J.v.gnomes.lost)J.v.gnomes.relation=relation;
    // O povo do Comandante volta para a vila dele; a neta fica com o jogador.
    for(const n of (J.povoado?.refugiados||[]))if(["vizinha","vizinho","crianca"].includes(n.tipo)){n.hidden=true;n.convertido=false;}
    J.refugiadosAbrigados=0;
  }
};
// Busca conectada no solo. Na mata só remove madeira; água, jazidas e prédios são preservados.
function planejarCasaSino(J){
  const v=J.v,origem=J.povoado.centro;
  const seco=(x,y)=>inside(x,y)&&x>3&&y>3&&x<SIZE-4&&y<SIZE-4&&!v.water?.wet?.[indexOfTile(x,y)]&&!v.occ.has(indexOfTile(x,y))&&(!v.nodes.get(indexOfTile(x,y))||v.nodes.get(indexOfTile(x,y)).type==="madeira");
  const parents=new Int32Array(SIZE*SIZE).fill(-2),q=[],start=indexOfTile(Math.floor(origem[0]),Math.floor(origem[1]));parents[start]=-1;q.push(start);
  for(let h=0;h<q.length;h++){const at=q[h],x=at%SIZE,y=Math.floor(at/SIZE);for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const xx=x+dx,yy=y+dy;if(!seco(xx,yy))continue;const k=indexOfTile(xx,yy);if(parents[k]===-2){parents[k]=at;q.push(k);}}}
  const cand=[];
  for(let r=9;r<=25;r+=3)for(let k=0;k<24;k++){
    const a=k*Math.PI/12,x=Math.round(origem[0]+Math.cos(a)*r),y=Math.round(origem[1]+Math.sin(a)*r),front=[x+1.5,y+3.5];
    let ok=true;for(let yy=y-1;yy<=y+4&&ok;yy++)for(let xx=x-1;xx<=x+3;xx++)if(!seco(xx,yy)){ok=false;break;}
    if(!ok||parents[indexOfTile(Math.floor(front[0]),Math.floor(front[1]))]===-2)continue;
    if(v.rival&&Math.hypot(x-v.rival.hall.x,y-v.rival.hall.y)<18)continue;
    cand.push({x,y,front,score:r+Math.hypot(x-v.hall.x,y-v.hall.y)*.04});
  }
  cand.sort((a,b)=>a.score-b.score);
  for(const c of cand){
    const removed=new Map(),clear=(x,y)=>{const i=indexOfTile(x,y),n=v.nodes.get(i);if(n?.type==="madeira"){removed.set(i,n);v.nodes.delete(i);}};
    let at=indexOfTile(Math.floor(c.front[0]),Math.floor(c.front[1]));while(at>=0){clear(at%SIZE,Math.floor(at/SIZE));at=parents[at];}
    for(let y=c.y-1;y<=c.y+4;y++)for(let x=c.x-1;x<=c.x+3;x++)clear(x,y);
    const b={x:c.x,y:c.y,size:3,kind:"casa",team:"neutro",npc:true,done:true};v.occupy(b);
    const route=v.path(Math.floor(origem[0]),Math.floor(origem[1]),[[Math.floor(c.front[0]),Math.floor(c.front[1])]]);
    if(route)return {casa:b,frente:c.front,guardas:[],aberta:false,progresso:0};
    v.occupy(b,false);for(const [i,n] of removed)v.nodes.set(i,n);
  }
  return null;
}
function costaDasRemessas(J){
  const v=J.v,H=[v.hall.x+2,v.hall.y+2],starts=v.around(v.hall.x,v.hall.y,HALL_SIZE),seen=new Uint8Array(SIZE*SIZE),q=[];const cand=[];
  // Só considera água ligada ao exterior do mundo: não confunde um lago com o mar.
  const mar=new Uint8Array(SIZE*SIZE),agua=[];
  const semear=(x,y)=>{const i=indexOfTile(x,y);if(v.water?.wet?.[i]&&!mar[i]){mar[i]=1;agua.push(i);}};
  for(let k=0;k<SIZE;k++){semear(k,0);semear(k,SIZE-1);semear(0,k);semear(SIZE-1,k);}
  for(let h=0;h<agua.length;h++){const i=agua[h],x=i%SIZE,y=Math.floor(i/SIZE);for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]])if(inside(x+dx,y+dy))semear(x+dx,y+dy);}
  for(const [x,y] of starts){const i=indexOfTile(x,y);seen[i]=1;q.push(i);}
  for(let h=0;h<q.length;h++){
    const i=q[h],x=i%SIZE,y=Math.floor(i/SIZE);
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const xx=x+dx,yy=y+dy;if(!inside(xx,yy))continue;
      if(v.water?.wet?.[indexOfTile(xx,yy)]){if(mar[indexOfTile(xx,yy)]&&Math.hypot(x-H[0],y-H[1])>15&&(!v.rival||Math.hypot(x-v.rival.hall.x,y-v.rival.hall.y)>18))cand.push({terra:[x+.5,y+.5],mar:[xx+.5,yy+.5],score:Math.hypot(x-H[0],y-H[1])});continue;}
      const k=indexOfTile(xx,yy);if(!seen[k]&&!v.blocked(xx,yy)){seen[k]=1;q.push(k);}
    }
  }
  cand.sort((a,b)=>a.score-b.score);return cand[0]||null;
}
function desenharCasaSino(ctx,S){
  const b=S.casa,[x,y]=project(b.x+1.5,b.y+1.5);ctx.save();ctx.translate(x,y);
  oval(ctx,0,8,78,25,"#15211b66");
  polygon(ctx,[[-65,-4],[0,29],[0,-24],[-65,-57]],"#7b7470","#302d31",2);
  polygon(ctx,[[0,29],[65,-4],[65,-57],[0,-24]],"#554f57","#302d31",2);
  polygon(ctx,[[-74,-57],[0,-100],[74,-57],[0,-19]],"#49374f","#262329",2);
  line(ctx,[[-65,-56],[0,-92],[65,-56]],"#746078",3);
  polygon(ctx,[[14,20],[36,9],[36,-23],[25,-30],[14,-17]],S.aberta?"#201b21":"#665234","#29202b",2);
  oval(ctx,-32,-31,10,12,"#c2ac6c","#322934",2);
  polygon(ctx,[[-15,-80],[-15,-133],[0,-141],[15,-133],[15,-80],[0,-72]],"#736968","#2e2930",2);
  polygon(ctx,[[-21,-136],[0,-155],[21,-136],[0,-125]],"#44324a","#2c2530",2);
  ctx.fillStyle="#27202a";ctx.fillRect(-7,-128,14,27);oval(ctx,0,-107,7,5,"#c2a04f","#634f30",1);
  if(S.progresso>0&&!S.aberta){ctx.fillStyle="#201b21";ctx.fillRect(-27,-167,54,5);ctx.fillStyle="#dcc67d";ctx.fillRect(-26,-166,52*Math.min(1,S.progresso/10),3);}
  ctx.restore();return [[x-65,y-4],[x,y+29],[x+65,y-4],[x,y-37]];
}
function desenharFadaSino(ctx,S,time){
  const [x,y]=project(S.frente[0]+1,S.frente[1]),bob=Math.sin(time*3)*2;ctx.save();ctx.translate(x,y);
  if(!S.aberta){oval(ctx,0,-15,14,12,"#b6e9ca33");for(const k of [-12,-4,4,12])line(ctx,[[k,0],[k,-35]],"#393f41",2);oval(ctx,0,-35,12,4,"#727c7c","#343c3e",2);line(ctx,[[-12,0],[12,0]],"#565f61",3);}
  const fy=S.aberta?-22+bob:-17;
  if (!(typeof PersonagensV125 !== "undefined" && PersonagensV125.draw(ctx,"fada",0,fy+9,Math.floor(time*5)%4,1,.36))) {
  oval(ctx,-5,fy,5,8,"#bee4e5aa");oval(ctx,5,fy,5,8,"#b7d2f2aa");
  ctx.fillStyle="#96c7a1";ctx.fillRect(-2,fy-2,4,9);ctx.fillStyle="#ebcba4";ctx.fillRect(-2,fy-7,4,5);
  }
  if(S.aberta){ctx.fillStyle="#d6ebbd";ctx.fillRect(-11,fy-13,2,2);ctx.fillRect(10,fy+7,2,2);}
  ctx.restore();return null;
}
function criarCenasEtapa3(J){
  const v=J.v,frases=new Map(ETAPA3_FALAS.map(f=>[f.id,f]));let S;
  const F=(...ids)=>ids.map(id=>{const f=frases.get(id);return [f.quem,f.texto];});
  const contar=(prefix,n)=>F(...Array.from({length:n},(_,i)=>prefix+'-'+(i+1)));
  const perto=(p,r=5)=>J.grupoPerto(p[0],p[1],r);
  const falar=(a,depois)=>J.falar(a,depois),neta=()=>J.povoado?.refugiados.find(n=>n.tipo==="neta");
  function preparar(){
    if(S)return true;
    S=planejarCasaSino(J);if(!S)return false;J.sinoCasa=S;J.etapa=3;J.fim=false;
    v.decos.push({x:S.casa.x+1.5,y:S.casa.y+1.5,depth:S.casa.x+S.casa.y+3,cover:true,area:[S.casa.x,S.casa.y,S.casa.x+3,S.casa.y+3],draw:ctx=>J.nevoa.vista(S.casa.x+1.5,S.casa.y+1.5)?desenharCasaSino(ctx,S):null});
    v.decos.push({x:S.frente[0]+1,y:S.frente[1],depth:S.frente[0]+S.frente[1]+1,draw:ctx=>J.nevoa.vista(...S.frente)?desenharFadaSino(ctx,S,v.time):null});
    return true;
  }
  function guardas(){
    const slots=v.around(S.casa.x,S.casa.y,3).filter(p=>v.path(Math.floor(S.frente[0]),Math.floor(S.frente[1]),[p]));
    for(let i=0;i<4;i++){const p=slots[(i*2)%slots.length];if(!p)continue;const u=v.makeUnit(i===3?"dardeiro":"bandido","inimigo",p[0]+.5,p[1]+.5);u.jornadaGrupo="sino";u.jornadaBruxa=i===3;S.guardas.push(u);}
  }
  return {
    relatoSino:{entrar(){
      if(!preparar()){J.erroEtapa3="sem terreno conectado para a casa do sino";J.objetivar("Abra caminhos ao redor do povoado para alcançar a casa do sino");return;}
      J.objetivar("Ouça o relato da neta da senhora");falar(contar("relato",7),()=>J.ir("caminhoSino"));
    }},
    caminhoSino:{entrar(){neta().irPara(...S.frente);J.objetivar("Acompanhe a neta até a casa do sino; leve tropas",()=>S.frente);},tick(){
      const n=neta();if(!n.rota.length&&Math.hypot(n.x-S.frente[0],n.y-S.frente[1])>2&&v.time>=(S.reverEm||0)){n.irPara(...S.frente);S.reverEm=v.time+2;}
      if(!perto(S.frente,6)||Math.hypot(n.x-S.frente[0],n.y-S.frente[1])>3)return;
      J.nevoa.revelar(...S.frente,8);falar(contar("sino",7),()=>J.ir("batalhaSino"));
    }},
    batalhaSino:{entrar(){guardas();J.objetivar("Derrote a bruxa e os 3 capangas da casa do sino",()=>S.frente);},tick(){if(S.guardas.length&&S.guardas.every(u=>u.dead||u.hp<=0))falar(contar("grade",3),()=>J.ir("libertarFada"));}},
    libertarFada:{entrar(){J.objetivar("Proteja a gaiola e abra a trava: permaneça perto por 10 segundos",()=>S.frente);},tick(dt){
      if(!perto(S.frente,5)||S.guardas.some(u=>!u.dead&&u.hp>0))return;S.progresso+=dt;if(S.progresso<10)return;
      S.aberta=true;J.fadaLibertada=true;
      const escolha={quem:"governante",texto:"O que fazer com o pó encontrado?",escolha:[
        {texto:"Destruir o pó",faz:D=>{J.destinoPo="destruido";J.inserir(D,F("po-destruir"));}},
        {texto:"Guardar como prova",faz:D=>{J.destinoPo="prova";J.inserir(D,F("po-prova"));}}
      ]};
      falar([...contar("livre",8),escolha,...F("aviso-fada")],()=>J.ir("voltaSenhora"));
    }},
    voltaSenhora:{entrar(){const p=J.lugares.frente;neta().irPara(p[0]+.5,p[1]+.5);J.objetivar("Leve a neta de volta à casa da senhora",()=>p);},tick(){const p=J.lugares.frente,n=neta();
      if(!n.rota.length&&Math.hypot(n.x-p[0],n.y-p[1])>3&&v.time>=(S.reverEm||0)){n.irPara(p[0]+.5,p[1]+.5);S.reverEm=v.time+2;}
      if(perto(p,5)&&Math.hypot(n.x-p[0],n.y-p[1])<4)falar(contar("volta",13),()=>J.ir("mapaRemessas"));
    }},
    mapaRemessas:{entrar(){const p=v.around(v.hall.x,v.hall.y,HALL_SIZE)[0];S.chegadaVila=p?[p[0]+.5,p[1]+.5]:[v.hall.x+2,v.hall.y+4.5];if(p)neta().irPara(...S.chegadaVila);J.objetivar("Acompanhe a neta de volta à vila e encontre o artesão",()=>S.chegadaVila);},tick(){
      const H=[v.hall.x+2,v.hall.y+2],n=neta();if(!perto(H,9)||Math.hypot(n.x-H[0],n.y-H[1])>=9)return;
      if(v.time<(S.reverCostaEm||0))return;S.costa=costaDasRemessas(J);if(!S.costa){S.reverCostaEm=v.time+5;if(J.objetivo!=="Abra uma trilha até a costa para investigar as remessas")J.objetivar("Abra uma trilha até a costa para investigar as remessas",()=>S.chegadaVila);return;}
      J.mapaObtido=true;falar(contar("mapa",4),()=>J.ir("costaRemessas"));
    }},
    costaRemessas:{entrar(){const p=S.costa.terra;
      J.objetivar("Investigue a enseada indicada no mapa",()=>p);
      // V142: sem barco. Só caixas abertas na areia e o rastro que entra na névoa.
      if(!S.caixas){S.caixas=true;const t=p;v.decos.push({x:t[0],y:t[1],depth:t[0]+t[1],draw(ctx){if(!J.nevoa.vista(...t))return null;const [x,y]=project(...t);ctx.save();ctx.translate(x,y);for(const [dx,dy] of [[-14,2],[6,-4],[16,6]]){polygon(ctx,[[dx-7,dy],[dx,dy-4],[dx+7,dy],[dx,dy+4]],"#8a6a42","#3b2a1c",1);polygon(ctx,[[dx-7,dy],[dx,dy+4],[dx,dy+9],[dx-7,dy+5]],"#6b4f30","#3b2a1c",1);polygon(ctx,[[dx,dy+4],[dx+7,dy],[dx+7,dy+5],[dx,dy+9]],"#57401f","#3b2a1c",1);}ctx.fillStyle="#cfe7c066";ctx.fillRect(-3,-2,2,2);ctx.restore();return null;}});}
    },tick(){if(!perto(S.costa.terra,5))return;J.nevoa.revelar(...S.costa.terra,8);falar(contar("mar",5),()=>J.ir("retornoCapitulo"));}},
    retornoCapitulo:{entrar(){J.objetivar("Volte à vila para selar a aliança com o Comandante",()=>S.chegadaVila);},tick(){if(perto([v.hall.x+2,v.hall.y+2],9))falar(contar("fim",3),()=>J.ir("fimCapitulo1"));}},
    fimCapitulo1:{entrar(){
      J.capituloConcluido=true;J.etapa3Concluida=true;J.fim=true;GnomosJornada.liberar(J);
      J.objetivar(J.v.gnomes?.lost?"Capítulo 1 concluído. A vila do Comandante foi perdida.":J.relacaoGnoma==="aliados"?"Capítulo 1 concluído. Compre ingredientes no Centro do Comandante e proteja a vila dele.":"Capítulo 1 concluído. Suas escolhas deixaram o Comandante hostil; ele não negocia com você.");J.ui?.fimEtapa(3);
    }}
  };
}

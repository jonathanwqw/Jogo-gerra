"use strict";
// V117 — povoado além da passagem, combate em dois trechos, resgate, escolta e abrigo.
// V142 — o povoado é a vila do Comandante (humanos); não há mais gnomos.
// Textos estáveis por personagem: as gravações futuras entram pelo mesmo par quem/texto.
// V142: os moradores além da passagem são humanos da vila do Comandante.
// Casaco azul e chapéu branco; o artesão de avental marrom; a criança menor.
const ROUPA_VIZINHO={comandante:["#2f5684","#e6e2d6"],vizinho:["#3d6a9e","#e6e2d6"],vizinha:["#4a78ab","#d9d4c4"],crianca:["#5f8fc0","#e6e2d6"],artesao:["#7a4e2a","#b0392f"]};
function desenharMoradorVizinho(ctx, npc, time, selected = false) {
  const [x, y] = project(npc.x, npc.y), andando = Boolean(npc.rota?.length), frame = andando ? Math.floor(time * 6) % 4 : 0;
  const [coat,hat]=ROUPA_VIZINHO[npc.tipo]||ROUPA_VIZINHO.vizinho;
  ctx.save(); ctx.translate(x, y); const k=npc.tipo === "crianca" ? .66 : 1; ctx.scale(k, k);
  if (selected) oval(ctx, 0, 0, 13, 6, "#d6d39644", "#e9c44a", 1);
  const s = workerSprite(coat, hat, andando ? "walk" : "idle", frame, "", "", npc.face || 1);
  ctx.drawImage(s.canvas, -s.ox, -s.oy, s.w, s.h);
  if(npc.tipo==="comandante"){ctx.fillStyle="#e6c35a";ctx.fillRect(-7,-24,3,2);ctx.fillRect(4,-24,3,2);}
  ctx.restore(); const h=npc.tipo==="crianca"?24:36;return [[x-10,y+4],[x-10,y-h],[x+10,y-h],[x+10,y+4]];
}
// As casas do povoado são as mesmas do jogador, na paleta do Comandante.
function desenharCasaVizinha(ctx, b, estado, v) {
  const art=b._arteCasa||(b._arteCasa={...b,kind:"casa",team:"jogador",done:true,progress:1,owner:v});
  const chave="casa-jornada,"+(estado?.aberto?1:0)+","+(v?.hall?.level||1)+","+(typeof daylightState==="function"?Math.round(daylightState(v.time).darkness*6):0);
  const shape=typeof PaletaComandante!=="undefined"?PaletaComandante.desenhar(ctx,b,[b.x,b.y,2],chave,c=>drawHouse(c,art)):drawHouse(ctx,art);
  if(estado?.progresso>0 && !estado.aberto){const [x,y]=project(b.x+1,b.y+1);ctx.fillStyle="#241d16";ctx.fillRect(x-25,y-112,50,5);ctx.fillStyle="#d6bd75";ctx.fillRect(x-24,y-111,48*Math.min(1,estado.progresso/18),3);}
  return shape;
}
function planejarPovoadoVizinho(J) {
  const v=J.v,F=J.lugares.ferido,H=[v.hall.x+2,v.hall.y+2];
  const seco=(x,y)=>inside(x,y)&&x>3&&y>3&&x<SIZE-4&&y<SIZE-4&&!v.water?.wet?.[indexOfTile(x,y)]&&!v.occ.has(indexOfTile(x,y))&&(!v.nodes.get(indexOfTile(x,y))||v.nodes.get(indexOfTile(x,y)).type==="madeira");
  // Uma busca no solo seco permite abrir trilhas na mata sem atravessar água ou jazidas.
  const parent=new Int32Array(SIZE*SIZE).fill(-2),queue=[],inicio=indexOfTile(Math.floor(F[0]),Math.floor(F[1]));
  parent[inicio]=-1;queue.push(inicio);
  for(let h=0;h<queue.length;h++){const i=queue[h],x=i%SIZE,y=Math.floor(i/SIZE);for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const xx=x+dx,yy=y+dy;if(!seco(xx,yy))continue;const k=indexOfTile(xx,yy);if(parent[k]!==-2)continue;parent[k]=i;queue.push(k);}}
  const ang=Math.atan2(F[1]-H[1],F[0]-H[0]),candidatos=[];
  for(let r=8;r<=26;r+=3)for(let k=0;k<24;k++){const a=ang+k*Math.PI/12,x=Math.round(F[0]+Math.cos(a)*r),y=Math.round(F[1]+Math.sin(a)*r);if(!seco(x,y))continue;
    const casas=[[-5,-3],[3,-3],[-5,4],[3,4]].map(([dx,dy],i)=>({x:x+dx,y:y+dy,size:2,kind:"casa",team:"neutro",npc:true,done:true,modelo:i,deposito:i===3}));
    if(casas.some(b=>{for(let yy=b.y;yy<b.y+2;yy++)for(let xx=b.x;xx<b.x+2;xx++)if(!seco(xx,yy))return true;return false;}))continue;
    const pontos=[[x+.5,y+.5],...casas.map(b=>[b.x+.5,b.y+2.5])];
    if(pontos.some(([px,py])=>parent[indexOfTile(Math.floor(px),Math.floor(py))]===-2))continue;
    if(Math.hypot(x-H[0],y-H[1])<20 || (v.rival && Math.hypot(x-v.rival.hall.x,y-v.rival.hall.y)<18))continue;
    candidatos.push({x,y,casas,pontos,score:r+Math.abs(k>12?k-24:k)*1.2});
  }
  candidatos.sort((a,b)=>a.score-b.score);const c=candidatos[0];if(!c)return null;
  const limpar=(x,y)=>{const i=indexOfTile(x,y),n=v.nodes.get(i);if(n?.type==="madeira")v.nodes.delete(i);};
  // Abre e preserva o corredor de acesso antes de ocupar os lotes.
  const trilhas=[];
  for(const [px,py] of c.pontos){const path=[];let at=indexOfTile(Math.floor(px),Math.floor(py));while(at>=0){const x=at%SIZE,y=Math.floor(at/SIZE);limpar(x,y);path.push([x,y]);at=parent[at];}trilhas.push(path.reverse());}
  for(const b of c.casas)for(let y=b.y-1;y<=b.y+2;y++)for(let x=b.x-1;x<=b.x+2;x++)if(seco(x,y))limpar(x,y);
  // As construções só ocupam lotes se os caminhos reais continuarem transitáveis.
  for(const b of c.casas)v.occupy(b);
  const pontos=c.pontos;
  if(pontos.some(([x,y])=>!v.path(Math.floor(F[0]),Math.floor(F[1]),[[Math.floor(x),Math.floor(y)]]))){for(const b of c.casas)v.occupy(b,false);return null;}
  return {centro:pontos[0],casas:c.casas,entrada:trilhas[0][Math.max(0,trilhas[0].length-5)].map(n=>n+.5),porta:pontos[4],trilhas,progresso:0,aberto:false};
}
function criarCenasEtapa2(J) {
  const v=J.v;let E=null;
  const falas=(a,next)=>J.falar(a,next),perto=(p,r=5)=>J.grupoPerto(p[0],p[1],r);
  function morador(id,tipo,p) {
    const n=new NpcJornada(J,tipo,p[0],p[1]);n.revela=4;
    if(ROUPA_VIZINHO[tipo])n.draw=function(ctx){if(!J.nevoa.vista(this.x,this.y))return null;return desenharMoradorVizinho(ctx,this,v.time);};
    if(tipo==="neta")n.draw=function(ctx){if(!J.nevoa.vista(this.x,this.y))return null;const [x,y]=project(this.x,this.y),s=workerSprite("#637ba1","#6d4933",this.rota.length?"walk":"idle",this.rota.length?Math.floor(v.time*6)%4:0,"","",this.face);ctx.drawImage(s.canvas,x-s.ox,y-s.oy,s.w,s.h);return [[x-10,y+4],[x-10,y-34],[x+10,y-34],[x+10,y+4]];};
    // Nunca usa a marcha em linha reta quando uma construção bloqueia a rota.
    n.irPara=function(tx,ty){this.destino=[tx,ty];const x=Math.floor(tx),y=Math.floor(ty),targets=v.blocked(x,y)?v.around(x,y):[[x,y]],r=v.path(Math.floor(this.x),Math.floor(this.y),targets);this.rota=r?r.slice(1):[];return Boolean(r);};
    J.npcs[id]=n;v.decos.push(n);return n;
  }
  function grupoGuardas(centro,n,grupo){const out=[];for(let i=0;i<n;i++){let p=[Math.floor(centro[0])+i%2,Math.floor(centro[1])+Math.floor(i/2)];if(v.blocked(...p))p=v.around(...p)[0];if(!p)continue;const u=v.makeUnit("bandido","inimigo",p[0]+.5,p[1]+.5);u.jornadaGrupo=grupo;out.push(u);}return out;}
  const vivos=a=>a.filter(u=>!u.dead&&u.hp>0);
  function apoio(){} // Os moradores dependem da proteção do jogador.
  function iniciar(){
    if(E)return true;
    E=planejarPovoadoVizinho(J);if(!E)return false;J.povoado=E;J.etapa=2;
    for(const b of E.casas)v.decos.push({x:b.x+1,y:b.y+1,depth:b.x+b.y+2,cover:true,area:[b.x,b.y,b.x+2,b.y+2],draw:ctx=>J.nevoa.vista(b.x+1,b.y+1)?desenharCasaVizinha(ctx,b,b.deposito?E:null,v):null});
    const torre=[E.centro[0]+1,E.centro[1]-5];
    v.decos.push({x:torre[0],y:torre[1],depth:torre[0]+torre[1],cover:true,draw(ctx){
      if(!J.nevoa.vista(...torre))return null;const [x,y]=project(...torre);ctx.save();ctx.translate(x,y);
      for(const dx of [-13,13]){line(ctx,[[dx,2],[dx,-63]],"#3a2b1e",5);line(ctx,[[dx+1,1],[dx+1,-62]],"#997b50",2);}
      line(ctx,[[-13,-3],[13,-54]],"#62492c",3);line(ctx,[[13,-3],[-13,-54]],"#62492c",3);
      polygon(ctx,[[-22,-58],[0,-47],[22,-58],[0,-70]],"#ac8c59","#3c2b1e",2);
      polygon(ctx,[[-23,-83],[0,-99],[23,-83],[0,-72]],"#3d6a9e","#1f3555",2);
      line(ctx,[[-20,-60],[-20,-81]],"#725337",3);line(ctx,[[20,-60],[20,-81]],"#725337",3);
      ctx.fillStyle="#e6e2d6";ctx.fillRect(21,-87,13,8);ctx.restore();return null;
    }});
    const n=morador("comandante","comandante",E.centro);n.revela=0;
    E.artesao=morador("artesao","artesao",[E.porta[0]-1,E.porta[1]]);E.artesao.hidden=true;
    E.guardas=[];E.reforcos=[];E.refugiados=[];
    return true;
  }
  function dirigirEscolta(){
    const perigo=vivos(E.emboscada||[]).some(u=>E.refugiados.some(n=>Math.hypot(n.x-u.x,n.y-u.y)<7));
    const viajando=E.refugiados.filter(n=>Math.hypot(n.x-n.destino[0],n.y-n.destino[1])>1);
    const esperar=perigo||viajando.some(n=>!J.grupoPerto(n.x,n.y,8));
    for(const n of E.refugiados){
      if(esperar){n.esperando=true;continue;}
      if(E.refugiados.indexOf(n)>0){const anterior=E.refugiados[E.refugiados.indexOf(n)-1];if(anterior.rota.length&&Math.hypot(n.x-anterior.x,n.y-anterior.y)<.9){n.esperando=true;continue;}}
      n.esperando=false;
      if(!n.rota.length&&Math.hypot(n.x-n.destino[0],n.y-n.destino[1])>1&&v.time>=(n.reverEm||0)){n.irPara(...n.destino);n.reverEm=v.time+2;}
      n.passo(E.dt||0,false);
    }
  }
  const cenas={
    povoado:{entrar(){
      if(!iniciar()){J.objetivar("Não foi possível abrir o povoado neste mapa. A vila continua em jogo.");J.erroEtapa2="sem terreno conectado para o povoado";return;}
      J.objetivar("Investigue a luz além da passagem",()=>E.entrada);
    },tick(){if(!E||!perto(E.entrada,6))return;
      J.nevoa.revelar(...E.centro,8);J.npcs.comandante.revela=5;
      const ramo=J.curou?[["aldeao","Está vivo. Tratamos os ferimentos dele."],["comandante","Então vocês já fizeram mais pela minha gente do que muita vila que prometeu ajudar."]]:[["aldeao","Está vivo, mas precisa de ajuda."],["comandante","Lina! Pegue os panos e vá pela trilha do fundo. Depressa!"]];
      if(!J.curou){const lina=morador("lina","vizinha",E.centro);lina.irPara(...J.lugares.ferido);}
      falas([["aldeao","Senhor… tem alguém naquela janela. Está fazendo sinal para a gente abaixar."],["comandante","Saiam da estrada! Eles enxergam a passagem da torre."],["conselheiro","Foi você que tocou o sino?"],["comandante","Não toco aquele sino desde que tomaram minha vila. Agora ele só avisa quando chega alguém que eles podem prender."],["aldeao","Encontramos um homem ferido no caminho."],["comandante","O Tomé? Fui eu que mandei ele buscar ajuda. Ele conseguiu sair?"],...ramo,["conselheiro","O senhor comanda este lugar?"],["comandante","Comandava. Meus coletores buscavam ervas, cascas, fungos e pó de ouro para vender. Agora trabalham presos para a mulher do sino."],["conselheiro","Quantos homens estão aqui?"],["comandante","Dois na entrada. Outros guardam o depósito. A mulher que manda neles foi para a casa do sino."],["conselheiro","Podemos começar pelos da entrada. Mas precisamos tirar os moradores do caminho."],["comandante","Minha gente conhece os quintais. Vocês chamam a atenção deles… nós abrimos uma passagem."]],()=>J.ir("entradaVila"));
    }},
    entradaVila:{entrar(){E.guardas=grupoGuardas(E.centro,2,"entrada");J.objetivar("Derrote os 2 guardas da entrada; proteja os moradores",()=>E.centro);},tick(){apoio();if(!vivos(E.guardas).length)J.ir("depositoVila");}},
    depositoVila:{entrar(){E.artesao.hidden=false;J.objetivar("Acompanhe o artesão até a porta do depósito",()=>E.porta);},tick(){if(!perto(E.porta))return;falas([["artesao","Não atirem. Eu só quero chegar àquela porta."],["aldeao","Tem gente presa lá dentro?"],["artesao","Minha mulher. Meu menino. Quem deixou de trabalhar foi trancado junto com eles."],["artesao","Consigo abrir. Preciso que me deem um pouco de tempo."],["conselheiro","Senhor, posicione os soldados. Se vierem pelo depósito, vão encontrar esse homem de costas."]],()=>J.ir("protegerArtesao"));}},
    protegerArtesao:{entrar(){E.artesao.irPara(...E.porta);E.reforcos=grupoGuardas(E.centro,3,"deposito");E.progresso=0;E.aviso=false;J.objetivar("Proteja o artesão: elimine os guardas e mantenha uma tropa junto à porta",()=>E.porta);},tick(dt){apoio();
      if(E.artesao.chegou&&perto(E.porta,7)&&!vivos(E.reforcos).some(u=>Math.hypot(u.x-E.porta[0],u.y-E.porta[1])<4))E.progresso+=dt;
      if(E.progresso>=9&&!E.aviso){E.aviso=true;falas([["artesao","A trava está presa… Só mais um pouco!"]],()=>{});}
      if(E.progresso>=18&&!vivos(E.reforcos).length)J.ir("resgateVila");
    }},
    resgateVila:{entrar(){E.aberto=true;
      for(const [i,tipo] of ["vizinha","vizinho","crianca","neta"].entries()){const n=morador("refugiado"+i,tipo,[E.porta[0]+(i%2)*.7,E.porta[1]+Math.floor(i/2)*.7]);n.vel=tipo==="neta"?1:.85;E.refugiados.push(n);}
      J.objetivar("O povo do Comandante foi libertado",()=>E.porta);
      falas([["neta","Ainda tem uma menina no fundo! Ela se escondeu quando ouviu a luta."],["aldeao","Pronto. Pode abrir os olhos. Já estamos lá fora."],["neta","Essas garrafas… Onde vocês conseguiram?"],["conselheiro","Com uma senhora que mora na floresta."],["neta","Ela… ainda está naquela casa?"],["aldeao","Você conhece a senhora?"],["neta","Sou neta dela."],["conselheiro","Ela nos pediu notícias deste lugar."],["neta","Pediu notícias…?"],["neta","Depois conversamos. Primeiro precisamos levar essas pessoas para longe daqui."]],()=>J.ir("escoltaVila"));
    }},
    escoltaVila:{entrar(){
      const H=[v.hall.x+2,v.hall.y+2],slots=v.around(v.hall.x,v.hall.y,HALL_SIZE).filter(p=>v.path(Math.floor(E.porta[0]),Math.floor(E.porta[1]),[p]));E.destinos=slots.slice(0,4).map(p=>[p[0]+.5,p[1]+.5]);
      if(E.destinos.length<4){E.repetirSaidaEm=v.time+2;J.objetivar("Abra espaço junto ao Centro para receber os moradores",()=>H);E.semSaida=true;return;}
      E.semSaida=false;
      const rota=v.path(Math.floor(E.porta[0]),Math.floor(E.porta[1]),[[Math.floor(E.destinos[0][0]),Math.floor(E.destinos[0][1])]]);
      E.refugiados.forEach(n=>{n.destino=E.destinos[0].slice();n.rota=rota?rota.map(p=>p.slice()):[];n.revela=4;});
      E.artesao.irPara(...E.destinos[0]);
      J.objetivar("Escolte os 4 moradores até a vila; fique perto e proteja a retaguarda",()=>{const H=[v.hall.x+2,v.hall.y+2],n=E.refugiados.slice().sort((a,b)=>Math.hypot(b.x-H[0],b.y-H[1])-Math.hypot(a.x-H[0],a.y-H[1]))[0];return [n.x,n.y];});
      falas([["aldeao","Por aqui! Fiquem juntos. A passagem já está perto."],["artesao","Nós não temos como pagar por abrigo."],["conselheiro","Primeiro cheguem vivos. O resto se conversa na vila."]],()=>{});
      E.emboscada=[];E.emboscou=false;
    },tick(dt){if(E.semSaida){if(v.time>=E.repetirSaidaEm)cenas.escoltaVila.entrar();return;}E.dt=dt;dirigirEscolta();
      const lider=E.refugiados[0];
      if(!E.emboscou&&Math.hypot(lider.x-E.porta[0],lider.y-E.porta[1])>6){E.emboscou=true;const p=[lider.x+2,lider.y+2];E.emboscada=grupoGuardas(p,2,"retaguarda");}
      const textoEscolta=vivos(E.emboscada||[]).length?"Elimine os perseguidores para a escolta continuar":E.emboscou?"Acompanhe todos os moradores até a vila":J.objetivo;
      if(J.objetivo!==textoEscolta){J.objetivo=textoEscolta;J.ui?.objetivo(J.objetivo);}
      if(E.refugiados.every(n=>Math.hypot(n.x-(v.hall.x+2),n.y-(v.hall.y+2))<9)&&!vivos(E.emboscada||[]).length)J.ir("abrigoVila");
    }},
    abrigoVila:{entrar(){J.objetivar("Prepare abrigo: 2 casas concluídas e 4 vagas livres na vila",()=>[v.hall.x+2,v.hall.y+2]);falas([["conselheiro","Senhor, eles precisam de um teto. Vamos preparar moradias antes que escureça."]],()=>{});},tick(){
      const casas=v.buildings.filter(b=>b.kind==="casa"&&b.done&&!b.dead);
      if(casas.length<2||v.popCap-v.population<4)return;
      J.refugiadosAbrigados=4;E.abrigados=true;
      E.refugiados.forEach((n,i)=>{const b=casas[i%casas.length],p=v.around(b.x,b.y,b.size).find(p=>v.path(Math.floor(n.x),Math.floor(n.y),[p]));if(p)n.irPara(p[0]+.5,p[1]+.5);});
      falas([["artesao","Deixe as ferramentas comigo. Posso ajudar a levantar o que faltar."],["neta","Há uma coisa que vocês precisam saber antes de voltar à floresta."],["conselheiro","Sobre sua avó?"],["neta","Sobre o que ficou na casa do sino."]],()=>{J.sino();falas([["neta","Ela percebeu que nós saímos."]],()=>J.ir("fimEtapa2"));});
    }},
    fimEtapa2:{entrar(){J.etapa2Concluida=true;if(J.etapaMax!==2){J.ir("relatoSino");return;}J.fim=true;J.objetivar("O povo do Comandante está a salvo. A casa do sino aguarda a próxima etapa. Cuide da vila!");try{localStorage.setItem("aldeia-jornada-cap1","etapa2");}catch(_){}J.ui?.fimEtapa(2);}}
  };
  // Os refugiados são atualizados pela escolta; o laço geral não os movimenta duas vezes.
  J.npcGerenciado=n=>J.cena==="escoltaVila"&&Boolean(E?.refugiados.includes(n));
  return cenas;
}

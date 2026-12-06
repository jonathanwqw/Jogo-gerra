"use strict";
// V117 — povoado gnomo, combate em dois trechos, resgate, escolta e abrigo.
// Textos estáveis por personagem: as gravações futuras entram pelo mesmo par quem/texto.
function desenharMoradorGnomo(ctx, npc, time, selected = false) {
  const [x, y] = project(npc.x, npc.y), andando = Boolean(npc.rota?.length), frame = andando ? Math.floor(time * 6) % 4 : 0;
  if (typeof GnomosV129 !== "undefined") {
    if(selected)oval(ctx,x,y,13,6,"#d6d39644","#e9c44a",1);
    if(GnomosV129.drawNPC(ctx,npc,time))return [[x-20,y+4],[x-20,y-44],[x+20,y-44],[x+20,y+4]];
  }
  if (typeof PersonagensV125 !== "undefined") {
    if (selected) oval(ctx,x,y,13,6,"#d6d39644","#e9c44a",1);
    if (PersonagensV125.draw(ctx,npc.tipo,x,y,frame,npc.face||1))
      return [[x-10,y+4],[x-10,y-32],[x+10,y-32],[x+10,y+4]];
  }
  ctx.save(); ctx.translate(x, y); const k=npc.tipo === "crianca" ? .57 : .78; ctx.scale(k, k);
  if (selected) oval(ctx, 0, 0, 13, 6, "#d6d39644", "#e9c44a", 1);
  const s = workerSprite(npc.tipo === "artesao" ? "#926b3f" : "#50775a", "#607146", andando ? "walk" : "idle", frame, "", "", npc.face || 1);
  ctx.drawImage(s.canvas, -s.ox, -s.oy, s.w, s.h);
  polygon(ctx, [[-7,-27],[0,-40],[7,-27]], npc.tipo === "artesao" ? "#a76c38" : npc.tipo === "gnoma" ? "#9b738d" : "#6d8d58", "#302d24", 1);
  if(npc.tipo!=="crianca"&&npc.tipo!=="gnoma")polygon(ctx, [[-4,-21],[5,-21],[3,-13],[0,-11]], "#e2ded0", "#8d897c", 1);
  ctx.restore(); return [[x-10,y+4],[x-10,y-32],[x+10,y-32],[x+10,y+4]];
}
function desenharCasaGnomo(ctx, b, estado, clock=0) {
  const [x,y] = project(b.x+1,b.y+1);
  ctx.save(); ctx.translate(x,y);
  oval(ctx,0,8,57,20,"#14251d55");
  polygon(ctx,[[-48,-3],[0,20],[0,-17],[-48,-40]],"#aa8860","#3d3024",2);
  polygon(ctx,[[0,20],[48,-3],[48,-40],[0,-17]],"#806347","#3d3024",2);
  polygon(ctx,[[-55,-40],[0,-69],[55,-40],[0,-12]],"#566b42","#2a3c29",2);
  polygon(ctx,[[-55,-40],[0,-69],[0,-61],[-44,-36]],"#83915c",null,0);
  for(let i=0;i<4;i++) line(ctx,[[-39+i*11,-44-i*5],[-2+i*11,-26-i*5]],"#384f35",2);
  const door=estado?.aberto ? "#241d16" : "#64462e";
  polygon(ctx,[[10,12],[27,4],[27,-21],[18,-25],[10,-18]],door,"#36281c",2);
  if(!estado?.aberto) { line(ctx,[[8,-5],[29,-15]],"#b59c71",3); }
  oval(ctx,-25,-22,8,9,"#eacb78","#4d402b",2);
  line(ctx,[[-32,-22],[-18,-22]],"#6a5131",1);
  for(const p of [[-46,5],[-39,9],[39,3]]) { ctx.fillStyle="#9eb57a";ctx.fillRect(p[0],p[1],3,4); }
  if(estado?.progresso>0 && !estado.aberto){ctx.fillStyle="#241d16";ctx.fillRect(-25,-82,50,5);ctx.fillStyle="#d6bd75";ctx.fillRect(-24,-81,48*Math.min(1,estado.progresso/18),3);}
  ctx.restore(); return [[x-48,y-3],[x,y+20],[x+48,y-3],[x,y-26]];
}
function planejarPovoadoGnomo(J) {
  const v=J.v,F=J.lugares.ferido,H=[v.hall.x+2,v.hall.y+2];
  const seco=(x,y)=>inside(x,y)&&x>3&&y>3&&x<SIZE-4&&y<SIZE-4&&!v.water?.wet?.[indexOfTile(x,y)]&&!v.occ.has(indexOfTile(x,y))&&(!v.nodes.get(indexOfTile(x,y))||v.nodes.get(indexOfTile(x,y)).type==="madeira");
  // Uma busca no solo seco permite abrir trilhas na mata sem atravessar água ou jazidas.
  const parent=new Int32Array(SIZE*SIZE).fill(-2),queue=[],inicio=indexOfTile(Math.floor(F[0]),Math.floor(F[1]));
  parent[inicio]=-1;queue.push(inicio);
  for(let h=0;h<queue.length;h++){const i=queue[h],x=i%SIZE,y=Math.floor(i/SIZE);for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const xx=x+dx,yy=y+dy;if(!seco(xx,yy))continue;const k=indexOfTile(xx,yy);if(parent[k]!==-2)continue;parent[k]=i;queue.push(k);}}
  const ang=Math.atan2(F[1]-H[1],F[0]-H[0]),candidatos=[];
  for(let r=8;r<=26;r+=3)for(let k=0;k<24;k++){const a=ang+k*Math.PI/12,x=Math.round(F[0]+Math.cos(a)*r),y=Math.round(F[1]+Math.sin(a)*r);if(!seco(x,y))continue;
    const casas=[[-5,-3],[3,-3],[-5,4],[3,4]].map(([dx,dy],i)=>({x:x+dx,y:y+dy,size:2,kind:"casa",team:"neutro",npc:true,done:true,gnomoModelo:i,deposito:i===3}));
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
    if(["gnomo","artesao","gnoma","crianca"].includes(tipo))n.draw=function(ctx){if(!J.nevoa.vista(this.x,this.y))return null;return desenharMoradorGnomo(ctx,this,v.time);};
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
    E=planejarPovoadoGnomo(J);if(!E)return false;J.povoado=E;J.etapa=2;
    for(const b of E.casas)v.decos.push({x:b.x+1,y:b.y+1,depth:b.x+b.y+2,cover:true,area:[b.x,b.y,b.x+2,b.y+2],draw:ctx=>J.nevoa.vista(b.x+1,b.y+1)?desenharCasaGnomo(ctx,b,b.deposito?E:null,v.time):null});
    const torre=[E.centro[0]+1,E.centro[1]-5];
    v.decos.push({x:torre[0],y:torre[1],depth:torre[0]+torre[1],cover:true,draw(ctx){
      if(!J.nevoa.vista(...torre))return null;const [x,y]=project(...torre);ctx.save();ctx.translate(x,y);
      for(const dx of [-13,13]){line(ctx,[[dx,2],[dx,-63]],"#3a2b1e",5);line(ctx,[[dx+1,1],[dx+1,-62]],"#997b50",2);}
      line(ctx,[[-13,-3],[13,-54]],"#62492c",3);line(ctx,[[13,-3],[-13,-54]],"#62492c",3);
      polygon(ctx,[[-22,-58],[0,-47],[22,-58],[0,-70]],"#ac8c59","#3c2b1e",2);
      polygon(ctx,[[-23,-83],[0,-99],[23,-83],[0,-72]],"#546742","#293b29",2);
      line(ctx,[[-20,-60],[-20,-81]],"#725337",3);line(ctx,[[20,-60],[20,-81]],"#725337",3);
      ctx.fillStyle="#773b3b";ctx.fillRect(21,-87,13,8);ctx.restore();return null;
    }});
    const n=morador("gnomo","gnomo",E.centro);n.revela=0;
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
      J.nevoa.revelar(...E.centro,8);J.npcs.gnomo.revela=5;
      const ramo=J.curou?[["aldeao","Está vivo. Tratamos os ferimentos dele."],["gnomo","Então vocês já fizeram mais por nós do que muita gente que prometeu ajudar."]]:[["aldeao","Está vivo, mas precisa de ajuda."],["gnomo","Lina! Pegue os panos e vá pela trilha do fundo. Depressa!"]];
      if(!J.curou){const lina=morador("lina","gnomo",E.centro);lina.irPara(...J.lugares.ferido);}
      falas([["aldeao","Senhor… tem alguém naquela janela. Está fazendo sinal para a gente abaixar."],["gnomo","Saiam da estrada! Eles enxergam a passagem da torre."],["conselheiro","Foi você que tocou o sino?"],["gnomo","A gente não toca mais aquele sino. Agora ele avisa quando chega alguém que eles podem prender."],["aldeao","Encontramos um homem ferido no caminho."],["gnomo","O Tomé? Ele conseguiu sair?"],...ramo,["conselheiro","Quantos homens estão aqui?"],["gnomo","Alguns na entrada. Outros guardam o depósito. A mulher que manda neles foi para a casa do sino."],["conselheiro","Podemos começar pelos da entrada. Mas precisamos tirar os moradores do caminho."],["gnomo","Nós conhecemos os quintais. Vocês chamam a atenção deles… nós abrimos uma passagem."]],()=>J.ir("entradaGnomo"));
    }},
    entradaGnomo:{entrar(){E.guardas=grupoGuardas(E.centro,2,"entrada");J.objetivar("Derrote os 2 guardas da entrada; proteja os moradores",()=>E.centro);},tick(){apoio();if(!vivos(E.guardas).length)J.ir("depositoGnomo");}},
    depositoGnomo:{entrar(){E.artesao.hidden=false;J.objetivar("Acompanhe o artesão até a porta do depósito",()=>E.porta);},tick(){if(!perto(E.porta))return;falas([["artesao","Não atirem. Eu só quero chegar àquela porta."],["aldeao","Tem gente presa lá dentro?"],["artesao","Minha mulher. Meu menino. Quem deixou de trabalhar foi trancado junto com eles."],["artesao","Consigo abrir. Preciso que me deem um pouco de tempo."],["conselheiro","Senhor, posicione os soldados. Se vierem pelo depósito, vão encontrar esse homem de costas."]],()=>J.ir("protegerArtesao"));}},
    protegerArtesao:{entrar(){E.artesao.irPara(...E.porta);E.reforcos=grupoGuardas(E.centro,3,"deposito");E.progresso=0;E.aviso=false;J.objetivar("Proteja o artesão: elimine os guardas e mantenha uma tropa junto à porta",()=>E.porta);},tick(dt){apoio();
      if(E.artesao.chegou&&perto(E.porta,7)&&!vivos(E.reforcos).some(u=>Math.hypot(u.x-E.porta[0],u.y-E.porta[1])<4))E.progresso+=dt;
      if(E.progresso>=9&&!E.aviso){E.aviso=true;falas([["artesao","A trava está presa… Só mais um pouco!"]],()=>{});}
      if(E.progresso>=18&&!vivos(E.reforcos).length)J.ir("resgateGnomo");
    }},
    resgateGnomo:{entrar(){E.aberto=true;
      for(const [i,tipo] of ["gnoma","gnomo","crianca","neta"].entries()){const n=morador("refugiado"+i,tipo,[E.porta[0]+(i%2)*.7,E.porta[1]+Math.floor(i/2)*.7]);n.vel=tipo==="neta"?1:.85;E.refugiados.push(n);}
      J.objetivar("Os moradores foram libertados",()=>E.porta);
      falas([["neta","Ainda tem uma menina no fundo! Ela se escondeu quando ouviu a luta."],["aldeao","Pronto. Pode abrir os olhos. Já estamos lá fora."],["neta","Essas garrafas… Onde vocês conseguiram?"],["conselheiro","Com uma senhora que mora na floresta."],["neta","Ela… ainda está naquela casa?"],["aldeao","Você conhece a senhora?"],["neta","Sou neta dela."],["conselheiro","Ela nos pediu notícias deste lugar."],["neta","Pediu notícias…?"],["neta","Depois conversamos. Primeiro precisamos levar essas pessoas para longe daqui."]],()=>J.ir("escoltaGnomo"));
    }},
    escoltaGnomo:{entrar(){
      const H=[v.hall.x+2,v.hall.y+2],slots=v.around(v.hall.x,v.hall.y,HALL_SIZE).filter(p=>v.path(Math.floor(E.porta[0]),Math.floor(E.porta[1]),[p]));E.destinos=slots.slice(0,4).map(p=>[p[0]+.5,p[1]+.5]);
      if(E.destinos.length<4){E.repetirSaidaEm=v.time+2;J.objetivar("Abra espaço junto ao Centro para receber os moradores",()=>H);E.semSaida=true;return;}
      E.semSaida=false;
      const rota=v.path(Math.floor(E.porta[0]),Math.floor(E.porta[1]),[[Math.floor(E.destinos[0][0]),Math.floor(E.destinos[0][1])]]);
      E.refugiados.forEach(n=>{n.destino=E.destinos[0].slice();n.rota=rota?rota.map(p=>p.slice()):[];n.revela=4;});
      E.artesao.irPara(...E.destinos[0]);
      J.objetivar("Escolte os 4 moradores até a vila; fique perto e proteja a retaguarda",()=>{const H=[v.hall.x+2,v.hall.y+2],n=E.refugiados.slice().sort((a,b)=>Math.hypot(b.x-H[0],b.y-H[1])-Math.hypot(a.x-H[0],a.y-H[1]))[0];return [n.x,n.y];});
      falas([["aldeao","Por aqui! Fiquem juntos. A passagem já está perto."],["artesao","Nós não temos como pagar por abrigo."],["conselheiro","Primeiro cheguem vivos. O resto se conversa na vila."]],()=>{});
      E.emboscada=[];E.emboscou=false;
    },tick(dt){if(E.semSaida){if(v.time>=E.repetirSaidaEm)cenas.escoltaGnomo.entrar();return;}E.dt=dt;dirigirEscolta();
      const lider=E.refugiados[0];
      if(!E.emboscou&&Math.hypot(lider.x-E.porta[0],lider.y-E.porta[1])>6){E.emboscou=true;const p=[lider.x+2,lider.y+2];E.emboscada=grupoGuardas(p,2,"retaguarda");}
      const textoEscolta=vivos(E.emboscada||[]).length?"Elimine os perseguidores para a escolta continuar":E.emboscou?"Acompanhe todos os moradores até a vila":J.objetivo;
      if(J.objetivo!==textoEscolta){J.objetivo=textoEscolta;J.ui?.objetivo(J.objetivo);}
      if(E.refugiados.every(n=>Math.hypot(n.x-(v.hall.x+2),n.y-(v.hall.y+2))<9)&&!vivos(E.emboscada||[]).length)J.ir("abrigoGnomo");
    }},
    abrigoGnomo:{entrar(){J.objetivar("Prepare abrigo: 2 casas concluídas e 4 vagas livres na vila",()=>[v.hall.x+2,v.hall.y+2]);falas([["conselheiro","Senhor, eles precisam de um teto. Vamos preparar moradias antes que escureça."]],()=>{});},tick(){
      const casas=v.buildings.filter(b=>b.kind==="casa"&&b.done&&!b.dead);
      if(casas.length<2||v.popCap-v.population<4)return;
      J.refugiadosAbrigados=4;E.abrigados=true;
      E.refugiados.forEach((n,i)=>{const b=casas[i%casas.length],p=v.around(b.x,b.y,b.size).find(p=>v.path(Math.floor(n.x),Math.floor(n.y),[p]));if(p)n.irPara(p[0]+.5,p[1]+.5);});
      falas([["artesao","Deixe as ferramentas comigo. Posso ajudar a levantar o que faltar."],["neta","Há uma coisa que vocês precisam saber antes de voltar à floresta."],["conselheiro","Sobre sua avó?"],["neta","Sobre o que ficou na casa do sino."]],()=>{J.sino();falas([["neta","Ela percebeu que nós saímos."]],()=>J.ir("fimEtapa2"));});
    }},
    fimEtapa2:{entrar(){J.etapa2Concluida=true;if(J.etapaMax!==2){J.ir("relatoSino");return;}J.fim=true;J.objetivar("Moradores a salvo. A casa do sino aguarda a próxima etapa. Cuide da vila!");try{localStorage.setItem("aldeia-jornada-cap1","etapa2");}catch(_){}J.ui?.fimEtapa(2);}}
  };
  // Os refugiados são atualizados pela escolta; o laço geral não os movimenta duas vezes.
  J.npcGerenciado=n=>J.cena==="escoltaGnomo"&&Boolean(E?.refugiados.includes(n));
  return cenas;
}

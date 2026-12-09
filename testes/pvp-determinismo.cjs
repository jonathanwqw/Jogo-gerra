'use strict';
// V193 — caçador automático de dessincronia do PvP.
// Duas partidas com a mesma semente, como dois aparelhos de verdade:
//   A = jogador 1, sem tela (como um celular em segundo plano alcançando a partida);
//   B = jogador 2, desenhando a tela e atualizando os painéis a cada passo, com sorteios
//       "de fora" diferentes (som, avisos, partículas) e seleção mudando.
// As duas recebem as MESMAS ordens aleatórias dos dois jogadores (coletar, construir, treinar,
// atacar, poções, rondas, posturas...). O estado é comparado a cada 40 passos (2 s de jogo).
// Se divergir, o teste mostra QUAL parte do estado mudou primeiro (Lockstep.partes).
// Uso: node testes/pvp-determinismo.cjs [passos] [semente das ordens]
const assert = require('assert'); const { boot } = require('./interface.cjs');
const PASSOS = Number(process.argv[2]) || 6000, SEMENTE_ORDENS = Number(process.argv[3]) || 4242, SEMENTE_PARTIDA = 7313;

// O aparelho B já jogou o solo: o navegador dele guarda progresso, relação com o Comandante, ajustes.
// Nada disso pode mudar a partida online.
const APARELHO_USADO = { 'aldeia-gnomos-relacao': 'hostil', 'aldeia-gnomos-desbloqueados': '1', 'aldeia-ajustes': '{"legendas":false,"dublagem":false}',
  'aldeia-desempenho': '{"cap30":true,"meter":true,"grid":false}', 'aldeia-gpu': '1', 'aldeia-bandeira': '{"semente":99}', 'aldeia-nome': 'Rei B' };
function jogo(seedFora, eu, tela) {
  const app = boot(undefined, undefined, { seed: seedFora, globals: { LOCKSTEP_SEMENTE: SEMENTE_PARTIDA }, armazenamento: tela ? APARELHO_USADO : {} });
  app.run(`Multijogador.preparar(village, ${eu}); globalThis.__tela = { desenhou: 0, falhas: 0, ultimaFalha: null };`);
  return { app, eu, tela };
}
const A = jogo(1, 1, false), B = jogo(98765, 2, true);
assert.equal(A.app.run('Lockstep.hash(Multijogador.mundo)'), B.app.run('Lockstep.hash(Multijogador.mundo)'), 'mesmo mapa na largada (jogador 1 e jogador 2)');

// Gera as ordens de um bloco olhando o mundo de A (refs valem nos dois). Sorteio próprio, fora da partida.
const gerar = (de, ate, seed) => A.app.run(`(()=>{const W=Multijogador.mundo,M=Multijogador;let s=${seed}>>>0;
  const r=()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};
  const pega=xs=>xs.length?xs[Math.floor(r()*xs.length)]:null;
  const ch=(j,m,...a)=>{try{return{t:'chamar',j,m,a:a.map(x=>M.ref(W,x))};}catch(e){return null;}};
  const O={};const em=(p,o)=>{if(o)(O[p]=O[p]||[]).push(o);};
  for(let p=${de};p<${ate};p++){
    if(r()>0.1)continue; // ~2 ordens por segundo, dos dois jogadores
    const j=r()<0.5?1:2, V=j===2?W.rival:W, team=j===2?'rival':'jogador', inimigo=j===2?W:W.rival;
    const h=V.hall; if(!h)continue;
    const perto=(t,raio)=>[...W.nodes.values()].filter(n=>(!t||n.type===t)&&n.amount>0&&Math.hypot(n.x-h.x,n.y-h.y)<raio);
    const vivos=V.workers.filter(w=>!w.dead), tropas=W.units.filter(u=>u.team===team&&!u.dead);
    const lugar=(sz)=>{for(let k=0;k<30;k++){const a=r()*6.283,d=6+r()*16,x=Math.round(h.x+2+Math.cos(a)*d),y=Math.round(h.y+2+Math.sin(a)*d);if(!W.placementProblem(x,y,sz))return[x,y];}return null;};
    const qual=r();
    if(qual<0.15){const w=pega(vivos),n=pega(perto(pega(['madeira','ouro','pedra','comida',null]),26));if(w&&n)em(p,ch(j,'gather',w,n));}
    else if(qual<0.25)em(p,ch(j,'train'));
    else if(qual<0.37){const k=V.buildings.some(b=>b.kind==='quartel')?pega(['casa','casa','casa','madeireira','fazenda','atalaia','quartel','cavalarica']):'quartel';const sz=(BUILDINGS[k]||{}).size||2;const l=lugar(sz);V.stock.madeira+=0;if(l)em(p,ch(j,'placeBuilding',k,l[0],l[1],vivos.filter(()=>r()<0.5).slice(0,3)));}
    else if(qual<0.49){const q=pega(V.buildings.filter(b=>b.done&&!b.dead&&(BUILDINGS[b.kind]?.trains||[]).length));if(q)em(p,ch(j,'trainSquad',q,pega(BUILDINGS[q.kind].trains)));}
    else if(qual<0.58){const g=pega((W.squads||[]).filter(s=>s.members&&s.members.some(u=>u.team===team&&!u.dead)&&s.members.every(u=>u.team===team&&!u.dead)));const alvo=r()<0.5?inimigo.hall:pega(W.units.filter(u=>u.team!==team&&!u.dead&&u.team!=='gnomos'&&u.team!=='gnomos2'));if(g&&alvo&&!alvo.dead)em(p,ch(j,'attackWith',g,alvo));}
    else if(qual<0.64){const g=pega((W.squads||[]).filter(s=>s.members&&s.members.length&&s.members.every(u=>u.team===team&&!u.dead)));if(g)em(p,ch(j,'moveSquad',g,Math.round(10+r()*100),Math.round(10+r()*100)));}
    else if(qual<0.68){const us=tropas.slice(0,1+Math.floor(r()*4));if(us.length)em(p,ch(j,'setStance',us,pega(['ataque','defesa','ronda'])));}
    else if(qual<0.71){const us=tropas.slice(0,3);if(us.length)em(p,ch(j,'startPatrol',us,[[Math.round(h.x+r()*10),Math.round(h.y+r()*10)],[Math.round(h.x-r()*10),Math.round(h.y-r()*10)]]));}
    else if(qual<0.76){const t=pega(Object.keys(POCOES.tipos));em(p,ch(j,'buyPotion',t));const alvo=pega(W.units.filter(u=>!u.dead))||inimigo.hall;em(p+1,ch(j,'throwPotion',t,Math.round(alvo.x),Math.round(alvo.y)));}
    else if(qual<0.79)em(p,ch(j,'comprarIngrediente',pega(Object.keys(ALQUIMIA.materiais)),1));
    else if(qual<0.81)em(p,ch(j,'upgrade'));
    else if(qual<0.95){const w=pega(vivos.filter(w=>w.task!=='construir')),b=pega(V.buildings.filter(b=>!b.done&&!b.dead));if(w&&b)em(p,ch(j,'sendToBuild',w,b));}
    else if(qual<0.97){const w=pega(vivos);if(w)em(p,ch(j,'sendToHall',w,pega(['entregar','abrigar'])));}
    else {const w=pega(vivos);if(w)em(p,ch(j,'move',w,Math.round(h.x+r()*12-6),Math.round(h.y+r()*12-6)));}
  }
  // dinheiro extra a cada bloco para os dois lados irem longe (o mesmo nos dois aparelhos, via ordem? não: direto
  // no começo do bloco, nos dois, antes de rodar — ver "bonus" abaixo)
  return O;})()`);

// tela: o que um aparelho com a página aberta faz entre os passos (nada disso pode mudar a partida)
const TELA = `(()=>{const T=globalThis.__tela;try{
  for(let k=0;k<5;k++)Math.random();
  if(typeof updateInterface==='function')updateInterface();
  if(typeof view!=='undefined'&&view.draw){view.draw(typeof selection!=='undefined'?selection:null);T.desenhou++;}
  const W=Multijogador.mundo,mine=Multijogador.eu===2?W.rival:W;
  if(typeof setSelection==='function'&&Lockstep.numeroPasso%37===0){const w=mine.workers[Lockstep.numeroPasso%Math.max(1,mine.workers.length)];if(w)setSelection({kind:'workers',workers:[w]});}
  if(typeof setSelection==='function'&&Lockstep.numeroPasso%53===0)setSelection({kind:'building',building:mine.hall});
}catch(e){T.falhas++;T.ultimaFalha=String(e&&e.stack||e).split('\\n').slice(0,3).join(' | ');}})()`;

const rodar = (J, O, de, ate) => J.app.run(`(()=>{const W=Multijogador.mundo,O=${JSON.stringify(O)},hs={};
  for(let p=${de};p<${ate};p++){
    if(p%200===0)Lockstep.executar(()=>{for(const V of [W,W.rival]){for(const k of Object.keys(V.stock))V.stock[k]+=p===0?3000:500;const b=V.buildings.find(b=>!b.done&&!b.dead);if(b&&V.completeHouse)V.completeHouse(b);}}); // igual nos dois: verba e uma obra pronta, para a partida crescer até o combate // verba igual nos dois, para a partida crescer
    Lockstep.passo(W,O[p]||[]);
    ${J.tela ? 'TELA_AQUI' : ''}
    if(Lockstep.numeroPasso%40===0)hs[Lockstep.numeroPasso]=Lockstep.hash(W);
  }return hs;})()`.replace('TELA_AQUI', TELA));

const BLOCO = 200; let total = 0, conferidos = 0;
for (let de = 0; de < PASSOS; de += BLOCO) {
  const ate = Math.min(PASSOS, de + BLOCO);
  const O = gerar(de, ate, SEMENTE_ORDENS + de);
  total += Object.values(O).reduce((s, xs) => s + xs.length, 0);
  const ha = rodar(A, O, de, ate), hb = rodar(B, O, de, ate);
  for (const p of Object.keys(ha)) {
    conferidos++;
    if (ha[p] !== hb[p]) {
      const pa = A.app.run('Lockstep.partes(Multijogador.mundo)'), pb = B.app.run('Lockstep.partes(Multijogador.mundo)');
      const dif = Object.keys(pa).filter(k => pa[k] !== pb[k]);
      const tela = B.app.run('globalThis.__tela');
      console.error('DESSINCRONIA no passo', p, '— partes diferentes (no fim do bloco):', dif.join(', '), '\ntela:', JSON.stringify(tela));
      const detalhe = (k) => { const a = A.app.run(`Lockstep.parteTexto(Multijogador.mundo,${JSON.stringify(k)})`), b = B.app.run(`Lockstep.parteTexto(Multijogador.mundo,${JSON.stringify(k)})`); let i = 0; while (i < a.length && a[i] === b[i]) i++; return k + ': ...' + a.slice(Math.max(0, i - 160), i + 80) + '\n   vs ...' + b.slice(Math.max(0, i - 160), i + 80); };
      for (const k of dif.slice(0, 3)) console.error(detalhe(k));
      process.exit(1);
    }
  }
}
const tela = B.app.run('globalThis.__tela'), fim = A.app.run(`(()=>{const W=Multijogador.mundo;return{tropas:W.units.filter(u=>(u.team==='jogador'||u.team==='rival')&&!u.dead).length,predios:W.buildings.length+W.rival.buildings.length,aldeoes:W.workers.length+W.rival.workers.length,hash:Lockstep.hash(W),unidadesCriadas:W.nextUnitId,quarteis:W.buildings.concat(W.rival.buildings).filter(b=>(BUILDINGS[b.kind]?.trains||[]).length).map(b=>b.kind+(b.done?'+':'-')+JSON.stringify(b.queue)).join(' '),casas:W.buildings.concat(W.rival.buildings).filter(b=>b.kind==='casa'&&b.done).length};})()`);
assert(tela.desenhou > PASSOS / 2, 'a partida B desenhou a tela: ' + JSON.stringify(tela));
const erros = A.app.run('[...Lockstep.errosSim.vistos].map(([m,n])=>n+"x "+m)');
assert.deepEqual(erros, [], 'erros de programação dentro da simulação (a partida não trava mais, mas são bugs): ' + erros.join(' | '));
console.log(`PVP-DETERMINISMO: ${PASSOS} passos (${PASSOS / 20} s de jogo), ${total} ordens dos dois jogadores, ${conferidos} conferências iguais; tela B desenhada ${tela.desenhou}x (falhas de tela ${tela.falhas}${tela.ultimaFalha ? ': ' + tela.ultimaFalha : ''}); fim: ${JSON.stringify(fim)} OK`);

'use strict';
// V112/V113: Jornada · Capítulo 1 jogada do começo ao fim, sem interface.
// V113: é o jogo principal — começa na névoa, a velha primeiro, o Caldrogo chega depois, e só então a passagem.
const assert = require('assert');
const { boot } = require('./interface.cjs'); const app = boot();
const run = (escolhas, extra = '') => JSON.parse(app.run(`(() => {
  POCOES.inicialTeste = 0; // a história conta as poções do zero (o estoque de teste fica de fora)
  const v = new Village(() => {});
  v.stock.ouro = 300;
  const pick = ${JSON.stringify(escolhas)};
  const J = criarJornada(v, { auto: true, etapaMax: 1, escolhaAuto: ops => { for (const p of pick) { const k = ops.findIndex(o => o.startsWith(p)); if (k >= 0) return k; } return 0; } });
  assert(!J.erro, J.erro);
  assert.strictEqual(v.rival, undefined, 'o Caldrogo ainda não chegou');
  assert.strictEqual(v.units.filter(u => u.team === 'jogador').length, 1, 'um soldado só');
  const L = J.lugares, casa = [L.casa[0] + 1, L.casa[1] + 1];
  assert(!J.nevoa.vista(...casa), 'a casa começa escondida na névoa');
  assert(J.nevoa.vista(v.hall.x + 2, v.hall.y + 2), 'a vila começa à vista');
  assert(v.blocked(L.casa[0], L.casa[1]), 'a casa bloqueia o caminho');
  ${extra}
  // o "jogador": leva o soldado atrás do guia (ou até o objetivo)
  const s = J.soldado; let ordem = 0, cenas = [], vossVisto = false; const hall0 = [v.hall.x, v.hall.y], trab0 = v.workers.slice();
  for (let i = 0; i < 30 * 60 * 10 && !J.fim; i++) {
    v.update(1 / 30);
    if (cenas[cenas.length - 1] !== J.cena) cenas.push(J.cena);
    if (J.cena === 'voss' || J.cena === 'quartel') vossVisto = vossVisto || Boolean(v.rival && v.ai);
    // o "jogador" constrói o Quartel quando a história pede
    if (J.cena === 'quartel' && !v.buildings.some(b => b.kind === 'quartel')) {
      for (let r = 5; r < 14 && !v.buildings.some(b => b.kind === 'quartel'); r++) for (let k = 0; k < 16; k++) {
        const x = Math.round(v.hall.x + 2 + Math.cos(k / 16 * 6.28) * r), y = Math.round(v.hall.y + 2 + Math.sin(k / 16 * 6.28) * r);
        if (!v.placementProblem(x, y, 3, 'quartel')) { const b = v.placeBuilding('quartel', x, y, [], true); if (typeof b === 'object') { v.completeHouse(b); break; } }
      }
    }
    if (i % 30 === 0 && J.alvo) {
      const a = typeof J.alvo === 'function' ? J.alvo() : J.alvo;
      if (Math.hypot(s.x - a[0], s.y - a[1]) > 3 && v.time - ordem > 2) { v.orderMove(s, a[0], a[1] + 1); ordem = v.time; }
    }
  }
  cenas = J.log.filter(l => l.startsWith('cena: ')).map(l => l.slice(6));
  return JSON.stringify({ fim: J.fim, cenas, log: J.log, pocoes: v.potionStock(), ouro: v.stock.ouro, tempo: Math.round(v.time),
    casaVista: J.nevoa.vista(...casa), feridoVisto: J.nevoa.vista(...L.ferido), curou: J.curou, compradas: J.compradas,
    hallFixo: v.hall.x === hall0[0] && v.hall.y === hall0[1], trabFixos: trab0.every(w => v.workers.includes(w)), vossVisto, vossEm: J.vossEm === undefined ? null : Math.round(J.vossEm), fortalezaVista: v.rival ? J.nevoa.vista(v.rival.hall.x + 2, v.rival.hall.y + 2) : false });
})()`));

// 1) comprar, perguntar antes, usar a cura no ferido
const a = run(['De que', 'Comprar', 'Usar']);
assert(a.fim, 'chega ao fim da Etapa 1: ' + a.cenas.join(' > '));
assert.deepStrictEqual(a.cenas, ['inicio', 'volta', 'acompanhar', 'casa', 'voltaVila', 'voss', 'quartel', 'pedido', 'marco', 'passagem', 'ferido', 'fimEtapa']);
assert(a.vossVisto && a.vossEm > 40, 'o Caldrogo chega depois da velha e passa a jogar: ' + a.vossEm);
assert(a.fortalezaVista, 'a fortaleza do Caldrogo aparece na névoa');
assert(a.hallFixo && a.trabFixos, 'a chegada do Caldrogo não mexe na sua vila (Centro e aldeões no lugar)');
assert(a.log.includes('escolha: De que são feitas?') && a.log.some(l => l.startsWith('senhora: Ervas')), 'pergunta sobre as poções');
assert(a.compradas && a.ouro === 240, 'pagou 60 de ouro: ' + a.ouro);
assert.strictEqual(a.pocoes.cura, 0, 'usou a cura no ferido'); assert.strictEqual(a.pocoes.furia, 1, 'guardou a fúria');
assert(a.curou && a.log.includes('sino'), 'sino toca no fim');
assert(a.casaVista && a.feridoVisto, 'a névoa abriu no caminho');

// 2) guardar a poção
const b = run(['Comprar', 'Guardar']);
assert(b.fim && b.curou === false && b.pocoes.cura === 1, 'guardou a poção de cura');

// 3) sem ouro: "Ainda não" leva a voltar depois; com ouro, a senhora conversa de novo
const c = run(['Comprar', 'Usar'], 'v.stock.ouro = 10; setTimeout = null; J._semOuro = true;');
assert(!c.compradas || c.cenas.includes('voltarCasa'), 'sem ouro, volta depois');
assert(c.cenas.includes('voltarCasa'), 'pede para voltar com ouro: ' + c.cenas.join(' > '));

console.log('JORNADA V113: capítulo 1 (etapa 1) em ' + a.tempo + ' s de jogo; o Caldrogo chega aos ' + a.vossEm + ' s; cenas ' + a.cenas.join(' > ') + '; escolhas e névoa OK');

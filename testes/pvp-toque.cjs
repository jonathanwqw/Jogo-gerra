'use strict';
// V182: teste de TOQUE de verdade (navegador de celular) no PvP, para os dois jogadores:
// saguão → desafio → partida; tocar e tocar duas vezes no Centro e no aldeão (painel abre), treinar aldeão,
// construir casa pelo toque; o jogador 2 sai e volta (tela "Carregando" e depois tudo funciona); sem dessincronia.
const assert = require('assert');
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('PVP-TOQUE: sem Playwright neste computador — pulado'); process.exit(0); }
const { criarServidor } = require('../servidor/servidor.js');
const espera = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const srv = criarServidor({ porta: 0, registrar: () => {} }); const porta = await srv.ouvir(); const base = process.env.BASE || ('http://127.0.0.1:' + porta + '/');
  const b1 = await chromium.launch(), b2 = await chromium.launch();
  const p1 = await b1.newPage({ viewport: { width: 412, height: 860 }, isMobile: true, hasTouch: true }), p2 = await b2.newPage({ viewport: { width: 412, height: 860 }, isMobile: true, hasTouch: true });
  for (const p of [p1, p2]) await p.addInitScript(() => { window.LOCKSTEP_DEPURAR = true; });
  const resultados = [];
  const errs = []; for (const [n, p] of [['A', p1], ['B', p2]]) { p.on('pageerror', e => errs.push(n + ': ' + e.message + ' @ ' + (e.stack||'').split('\n').slice(1,5).join(' | '))); p.on('console', m => { if (/Dessincronia|ação sem rede/.test(m.text())) errs.push(n + ': ' + m.text()); }); }
  await p1.goto(base); await p2.goto(base); await espera(4000);
  for (const [p, nome] of [[p1, 'Jonathan'], [p2, 'Visitante']]) { await p.click('[data-mi="mp"]'); await espera(300); await p.fill('#mp-nome', nome); await p.click('[data-mi="mp-entrar-saguao"]'); }
  await espera(1500); await p1.click('[data-mi^="mp-convidar:"]'); await espera(800); await p2.click('[data-mi^="mp-aceitar:"]');
  await p1.waitForURL(/sala=/, { timeout: 15000 }); await p2.waitForURL(/sala=/, { timeout: 15000 }); await espera(5000);
  // posição na tela de um ponto do mapa
  const tela = (p, x, y) => p.evaluate(([x, y]) => { const [px, py] = project(x, y); const r = canvas.getBoundingClientRect(); return [(px - view.camera.x) * view.scale + view.rect.x + r.left, (py - view.camera.y) * view.scale + view.rect.y + r.top]; }, [x, y]);
  const toque = async (p, x, y, duas = false) => { const [sx, sy] = await tela(p, x, y); await p.touchscreen.tap(sx, sy); if (duas) { await espera(120); await p.touchscreen.tap(sx, sy); } await espera(350); };
  const estado = p => p.evaluate(() => ({ sel: selection.kind, painel: !document.querySelector('.sidebar').hidden, titulo: document.querySelector('#selection-panel .subject h2')?.textContent || '' }));
  const testar = async (lista) => { for (const [n, p] of lista) {
    const out = [];
    await p.evaluate(() => { setSelection({ kind: 'none' }); const h = village.hall; view.centerOn(h.x + 2, h.y + 2); }); await espera(600);
    // Centro: toque simples seleciona, duplo abre o painel
    const h = await p.evaluate(() => [village.hall.x + 2, village.hall.y + 2]);
    await toque(p, h[0], h[1]); out.push('centro 1x ' + JSON.stringify(await estado(p)));
    await p.evaluate(() => setSelection({ kind: 'none' })); await espera(200);
    await toque(p, h[0], h[1], true); out.push('centro 2x ' + JSON.stringify(await estado(p)));
    // treinar aldeão pelo botão do painel
    const antes = await p.evaluate(() => village.hall.queue);
    const btn = await p.$('#action-train'); if (btn) { await btn.tap(); for (let i = 0; i < 20 && await p.evaluate(a => village.hall.queue <= a, antes); i++) await espera(200); } // a ordem vai ao servidor e volta: espera até 4 s
    out.push('treinar: fila ' + antes + ' -> ' + await p.evaluate(() => village.hall.queue));
    await p.evaluate(() => { document.getElementById('sidebar-fundo')?.click(); setSelection({ kind: 'none' }); }); await espera(300);
    // aldeão: toque simples seleciona, duplo abre o painel
    const w = await p.evaluate(() => { const w = village.workers.find(w => !w.noCentro); view.centerOn(w.x, w.y); return [w.x, w.y]; }); await espera(500);
    const w2 = await p.evaluate(() => { const w = village.workers.find(w => !w.noCentro); return [w.x, w.y]; });
    await toque(p, w2[0], w2[1]); out.push('aldeão 1x ' + JSON.stringify(await estado(p)));
    await p.evaluate(() => setSelection({ kind: 'none' })); await espera(200);
    const w3 = await p.evaluate(() => { const w = village.workers.find(w => !w.noCentro); return [w.x, w.y]; });
    await toque(p, w3[0], w3[1], true); out.push('aldeão 2x ' + JSON.stringify(await estado(p)));
    resultados.push([n, out]); console.log(n, '\n  ' + out.join('\n  '));
  } };
  await testar([['A', p1], ['B', p2]]);
  // o jogador 2 sai e volta (recarrega) no meio da partida
  await espera(20000);
  const url2 = p2.url(); await p2.goto('about:blank'); await espera(6000); await p2.goto(url2);
  let viu = false, desenhos = 0; for (let i = 0; i < 80; i++) { const st = await p2.evaluate(() => ({ c: !!document.getElementById('mp-carga') && !document.getElementById('mp-carga').hidden, n: document.querySelector('.mp-carga-nota')?.textContent || '' })).catch(() => ({})); if (st.c) { if (!viu) console.log('carregando visto:', st.n); viu = true; } else if (viu) break; await espera(150); }
  console.log('tela de carregar apareceu:', viu); await espera(800);
  console.log('B depois de voltar: passo', await p2.evaluate(() => Lockstep.numeroPasso), 'A passo', await p1.evaluate(() => Lockstep.numeroPasso));
  await testar([['B', p2]]);
  // construir uma casa pelo toque (jogador 2): aldeão → 2 toques → Moradia → Casa → toca no lugar e confirma
  {
    const p = p2; await p.evaluate(() => { setSelection({ kind: 'none' }); const w = village.workers.find(w => !w.noCentro); view.centerOn(w.x, w.y); }); await espera(500);
    const w = await p.evaluate(() => { const w = village.workers.find(w => !w.noCentro); return [w.x, w.y]; });
    await toque(p, w[0], w[1]); const w2 = await p.evaluate(() => { const w = village.workers.find(w => !w.noCentro); return [w.x, w.y]; }); await toque(p, w2[0], w2[1], true);
    const cat = await p.$('[data-cat="casa"]'); if (cat) { await cat.tap(); await espera(300); }
    const b = await p.$('#build-casa'); if (b) { await b.tap(); await espera(500); }
    const lugar = await p.evaluate(() => { const h = village.hall; for (let r = 6; r < 16; r++) for (let a = 0; a < 16; a++) { const x = Math.round(h.x + 2 + Math.cos(a) * r), y = Math.round(h.y + 2 + Math.sin(a) * r); if (!village.placementProblem(x, y, 2)) { view.centerOn(x + 1, y + 1); return [x, y]; } } });
    await espera(400); const antes = await p.evaluate(() => village.buildings.length);
    await toque(p, lugar[0] + 1, lugar[1] + 1); await espera(250); await toque(p, lugar[0] + 1, lugar[1] + 1); await espera(1500);
    const casaDepois = await p.evaluate(() => village.buildings.length), p1ve = await p1.evaluate(() => Multijogador.mundo.rival.buildings.map(b => b.kind).join(','));
    assert(casaDepois > antes && /casa/.test(p1ve), 'o jogador 2 construiu pelo toque e o jogador 1 viu');
    console.log('casa do jogador 2 pelo toque: modo obra=', await p.evaluate(() => !!placing), 'prédios', antes, '->', await p.evaluate(() => village.buildings.length), '| o jogador 1 vê:', await p1.evaluate(() => Multijogador.mundo.rival.buildings.map(b => b.kind).join(',')));
  }
  await espera(1500);
  console.log('filas: A vê', JSON.stringify(await p1.evaluate(() => [Multijogador.mundo.hall.queue, Multijogador.mundo.rival.hall.queue])), 'B vê', JSON.stringify(await p2.evaluate(() => [Multijogador.mundo.hall.queue, Multijogador.mundo.rival.hall.queue])));
  var r1 = await p1.evaluate(() => globalThis.__resumos || {}), r2 = await p2.evaluate(() => globalThis.__resumos || {});
  var k = Object.keys(r1).filter(k => k in r2).map(Number).sort((a, b) => a - b).find(k => r1[k] !== r2[k]);
  console.log('primeiro diferente', k); if (k) { const a = r1[k].split('|'), b = r2[k].split('|'); let n = 0; for (let i = 0; i < a.length && n < 8; i++) if (a[i] !== b[i]) { n++; console.log(' ', i, a.slice(Math.max(0, i - 7), i + 1).join('|'), ' <> ', b[i]); } }
  const erros = errs.filter(e => !/ServiceWorker/.test(e));
  for (const [n, out] of resultados) for (const l of out) {
    if (/ 1x /.test(l)) assert(!/"sel":"none"/.test(l), n + ' toque simples seleciona: ' + l);
    if (/ 2x /.test(l)) assert(/"painel":true/.test(l), n + ' toque duplo abre o painel: ' + l);
    if (/treinar/.test(l)) assert(/(\d+) -> (\d+)/.test(l) && +l.match(/(\d+) -> (\d+)/)[2] > +l.match(/(\d+) -> (\d+)/)[1], n + ' treinar aldeão pelo botão: ' + l);
  }
  assert(viu, 'a tela de carregar apareceu ao voltar'); assert.equal(k, undefined, 'mesmos resumos nos dois'); assert.deepStrictEqual(erros, [], 'sem erros nem dessincronia');
  console.log('PVP-TOQUE: toque/duplo no Centro e aldeão, treinar, construir pelo toque (jogadores 1 e 2), saída e volta com "Carregando", sem dessincronia OK');
  await b1.close(); await b2.close(); await srv.fechar(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

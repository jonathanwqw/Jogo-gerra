'use strict';
// V186: no PvP cada jogador vê só os SEUS avisos do topo (fundação colocada, melhoria iniciada...).
const assert = require('assert');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const opcoesBrowser = process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {};
const { criarServidor } = require('../servidor/servidor.js');
const espera = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const srv = criarServidor({ porta: 0, registrar: () => {} }); const porta = await srv.ouvir(); const base = 'http://127.0.0.1:' + porta + '/';
  const b1 = await chromium.launch(opcoesBrowser), b2 = await chromium.launch(opcoesBrowser);
  const p1 = await b1.newPage({ viewport: { width: 412, height: 860 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p2 = await b2.newPage({ viewport: { width: 412, height: 860 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const errs = []; for (const [n, p] of [['A', p1], ['B', p2]]) { p.on('pageerror', e => errs.push(n + ': ' + e.message)); p.on('console', m => { if (/Dessincronia/.test(m.text())) errs.push(n + ': ' + m.text()); }); }
  for (const p of [p1, p2]) await p.addInitScript(() => { window.__avisos = []; let ultimo = ''; new MutationObserver(() => { const t = document.getElementById('toast'); const txt = t && !t.hidden ? t.textContent : ''; if (txt !== ultimo) { ultimo = txt; if (txt) window.__avisos.push(txt); } }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true }); });
  await p1.goto(base); await p2.goto(base); await espera(4500);
  for (const [p, nome] of [[p1, 'Jonathan'], [p2, 'Visitante']]) { await p.click('[data-mi="mp"]'); await espera(300); await p.fill('#mp-nome', nome); await p.click('[data-mi="mp-entrar-saguao"]'); }
  await espera(1500); await p1.click('[data-mi^="mp-convidar:"]'); await espera(800); await p2.click('[data-mi^="mp-aceitar:"]');
  await p1.waitForURL(/sala=/, { timeout: 15000 }); await p2.waitForURL(/sala=/, { timeout: 15000 }); await espera(6000);
  for (const p of [p1, p2]) await p.evaluate(() => { window.__avisos = []; });
  const ler = async () => [await p1.evaluate(() => window.__avisos.splice(0)), await p2.evaluate(() => window.__avisos.splice(0))];
  const so = (p) => p.evaluate(() => { const v = village, h = v.hall; let lugar = null; for (let r = 6; r < 16 && !lugar; r++) for (let a = 0; a < 16 && !lugar; a++) { const x = Math.round(h.x + 2 + Math.cos(a) * r), y = Math.round(h.y + 2 + Math.sin(a) * r); if (!v.placementProblem(x, y, 2)) lugar = [x, y]; } v.placeBuilding('casa', lugar[0], lugar[1], [v.workers[0]]); });
  await so(p1); await espera(3000); let [a, b] = await ler(); console.log('SÓ O JOGADOR 1 CONSTRUIU → tela 1:', JSON.stringify(a), '| tela 2:', JSON.stringify(b)); assert(a.length >= 1 && b.length === 0, 'SÓ O JOGADOR 1 CONSTRUIU: aviso só na tela do dono');
  await so(p2); await espera(3000); [a, b] = await ler(); console.log('SÓ O JOGADOR 2 CONSTRUIU → tela 1:', JSON.stringify(a), '| tela 2:', JSON.stringify(b)); assert(b.length >= 1 && a.length === 0, 'SÓ O JOGADOR 2 CONSTRUIU: aviso só na tela do dono');
  for (const p of [p1, p2]) await p.evaluate(() => { WORKER.time = 1; });
  for (const p of [p1, p2]) {
    await p.evaluate(() => village.train());
    await p.waitForFunction(() => window.__avisos.includes("Um novo aldeão chegou."), null, { timeout: 60000 });
    [a, b] = await ler();
    const [dono, outro] = p === p1 ? [a, b] : [b, a];
    assert(dono.includes("Um novo aldeão chegou."));
    assert(!outro.includes("Um novo aldeão chegou."), "o adversário não recebe o aviso de chegada");
  }
  await p1.evaluate(() => village.upgrade()); await espera(3000); [a, b] = await ler(); console.log('SÓ O JOGADOR 1 MELHOROU → tela 1:', JSON.stringify(a), '| tela 2:', JSON.stringify(b)); assert(a.length >= 1 && b.length === 0, 'SÓ O JOGADOR 1 MELHOROU: aviso só na tela do dono');
  await p2.evaluate(() => village.upgrade()); await espera(3000); [a, b] = await ler(); console.log('SÓ O JOGADOR 2 MELHOROU → tela 1:', JSON.stringify(a), '| tela 2:', JSON.stringify(b)); assert(b.length >= 1 && a.length === 0, 'SÓ O JOGADOR 2 MELHOROU: aviso só na tela do dono');
  assert.deepStrictEqual(errs.filter(e => !/ServiceWorker/.test(e)), [], 'sem erros');
  console.log('PVP-AVISOS: cada jogador vê só os seus avisos (construir, melhorar e chegada de aldeão nos dois lados) OK');
  await b1.close(); await b2.close(); await srv.fechar(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

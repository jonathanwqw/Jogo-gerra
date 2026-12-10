'use strict';
// V193: recuperação automática da sincronia no navegador, com o pior caso possível:
// o aparelho B tem um "defeito" que muda a partida dele no passo 120 TODA vez (mesmo recarregando),
// então refazer a partida não adianta. O servidor tem de: detectar pela conferência (com a PARTE que
// divergiu), tentar realinhar, refazer (jogador 2, depois os dois), e no 3º nível copiar o estado do
// jogador 1 para os dois. A partida tem de continuar sozinha, idêntica nos dois, sem "fim".
const assert = require('assert');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const opcoesBrowser = process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {};
const { criarServidor } = require('../servidor/servidor.js');
const espera = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const log = []; const srv = criarServidor({ porta: 0, registrar: (...a) => log.push(a.join(' ')) }); const porta = await srv.ouvir(); const base = 'http://127.0.0.1:' + porta + '/';
  const b1 = await chromium.launch(opcoesBrowser), b2 = await chromium.launch(opcoesBrowser);
  const p1 = await b1.newPage({ viewport: { width: 1000, height: 700 }, serviceWorkers: 'block' });
  const c2 = await b2.newContext({ viewport: { width: 412, height: 860 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p2 = await c2.newPage();
  let falhasEnvio = 0, falhasDownload = 0;
  await p1.route("**/foto?*", route => {
    if (route.request().method() === "POST" && falhasEnvio++ === 0) return route.fulfill({ status: 503 });
    return route.continue();
  });
  await p2.route("**/foto?*", route => {
    if (route.request().method() === "GET" && falhasDownload++ === 0) return route.fulfill({ status: 503 });
    return route.continue();
  });
  // o "defeito" do aparelho B: no passo 120 a vila de lá ganha 7 de madeira só nele (persiste a recarregamentos)
  await p2.addInitScript(() => {
    const instalar = () => {
      const W = typeof Multijogador !== 'undefined' && Multijogador.mundo;
      if (!W || !W.rival || typeof Lockstep === 'undefined' || !Lockstep.ativo) return setTimeout(instalar, 10);
      if (W.__defeito) return; W.__defeito = true;
      const orig = W.update;
      W.update = function (dt) { const r = orig.call(this, dt); if (Lockstep.dentro && Lockstep.numeroPasso === 119) this.rival.stock.madeira += 7; return r; };
    };
    instalar();
  });
  const errs = [], fins = []; for (const [n, p] of [['A', p1], ['B', p2]]) { p.on('pageerror', e => errs.push(n + ': ' + e.message)); }
  try {
    await p1.goto(base); await p2.goto(base); await espera(4000);
    for (const [p, nome] of [[p1, 'Um'], [p2, 'Dois']]) { await p.click('[data-mi="mp"]'); await espera(300); await p.fill('#mp-nome', nome); await p.click('[data-mi="mp-entrar-saguao"]'); }
    await espera(1500); await p1.click('[data-mi^="mp-convidar:"]'); await espera(800); await p2.click('[data-mi^="mp-aceitar:"]');
    await p1.waitForURL(/sala=/, { timeout: 15000 }); await p2.waitForURL(/sala=/, { timeout: 15000 });
    const codigo = new URL(p1.url()).searchParams.get('sala');
    const st = p => p.evaluate(() => { const el = document.getElementById('mp-carga'); const i = globalThis.salaAtual?.info || {}; return { passo: Lockstep.numeroPasso, tela: !!el && !el.hidden, titulo: el && !el.hidden ? el.querySelector('.mp-carga-titulo').textContent : '', encerrada: !!i.encerrada, motivoFim: i.motivoFim || null, baseAdotada: i.baseAdotada ?? null }; }).catch(e => ({ erro: e.message }));
    // espera a partida passar do defeito, detectar, refazer duas vezes e copiar
    let a, b, titulos = new Set();
    for (let t = 0; t < 120; t++) {
      await espera(1000);
      a = await st(p1); b = await st(p2); if (a.titulo) titulos.add(a.titulo); if (b.titulo) titulos.add(b.titulo);
      if (a.encerrada || b.encerrada) break;
      if (a.baseAdotada !== null && b.baseAdotada !== null && !a.tela && !b.tela && a.passo > b.baseAdotada + 80 && b.passo > a.baseAdotada + 80) break;
    }
    const diag = await (await fetch(base + 'diagnostico?codigo=' + codigo)).json();
    console.log('A', JSON.stringify(a), '\nB', JSON.stringify(b), '\ntelas:', [...titulos].join(' | '), '\ndiário:', diag.diario.join('\n  '));
    assert(!a.encerrada && !b.encerrada, 'a partida NÃO foi encerrada: ' + (a.motivoFim || b.motivoFim));
    assert(a.baseAdotada !== null && a.baseAdotada === b.baseAdotada, 'os dois adotaram a mesma cópia');
    assert(diag.diario.some(l => /partes .*vilas/.test(l)), 'o servidor apontou a parte que divergiu (vilas)');
    assert(diag.diario.some(l => /cópia recebida/.test(l)), 'cópia do estado recebida pelo servidor');
    assert(falhasEnvio >= 2 && falhasDownload >= 2, "envio e download repetiram após a falha temporária");
    assert(diag.base && diag.base.bytes > 1000, 'a sala guarda a cópia para quem recarregar');
    // seguem juntos e iguais: confere o hash num mesmo passo
    await p1.evaluate(() => { window.__h = {}; const p = Lockstep.partidaAtual, av = p.avancar.bind(p); p.avancar = n => { const f = av(n); if (Lockstep.numeroPasso % 40 === 0) window.__h[Lockstep.numeroPasso] = Lockstep.hash(Multijogador.mundo); return f; }; });
    await p2.evaluate(() => { window.__h = {}; const p = Lockstep.partidaAtual, av = p.avancar.bind(p); p.avancar = n => { const f = av(n); if (Lockstep.numeroPasso % 40 === 0) window.__h[Lockstep.numeroPasso] = Lockstep.hash(Multijogador.mundo); return f; }; });
    await espera(5000);
    const ha = await p1.evaluate(() => window.__h), hb = await p2.evaluate(() => window.__h);
    const comuns = Object.keys(ha).filter(k => k in hb);
    assert(comuns.length >= 2, 'passos em comum para comparar: ' + comuns.length);
    for (const k of comuns) assert.equal(ha[k], hb[k], 'mesmo estado no passo ' + k);
    // quem recarrega depois da cópia adota a cópia de novo e alcança (não refaz a partida divergente do zero)
    await p2.reload(); await espera(8000);
    const b2 = await st(p2), a2 = await st(p1);
    assert(!b2.encerrada && !b2.tela && b2.baseAdotada === a.baseAdotada && Math.abs(a2.passo - b2.passo) < 60, 'recarregou, adotou a cópia e voltou junto: ' + JSON.stringify([a2, b2]));
    assert.deepEqual(errs, [], 'sem erros de página: ' + errs.join(' | '));
    console.log(`PVP-COPIA: defeito persistente no aparelho B detectado (parte "vilas"), 2 refações, cópia do estado do jogador 1 (${diag.base.bytes} bytes), os dois seguem iguais em ${comuns.length} conferências e quem recarrega adota a cópia OK`);
  } finally { await b1.close(); await b2.close(); await srv.fechar(); }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

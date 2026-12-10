'use strict';
// Uma divergência após o início é corrigida pela cópia sem recarregar nenhuma aba.
const assert = require('assert');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const opcoesBrowser = process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {};
const { criarServidor } = require('../servidor/servidor.js');
const espera = ms => new Promise(r => setTimeout(r, ms));
const erroNoPasso = process.argv.includes('--erro-passo');
(async () => {
  const log = []; const srv = criarServidor({ porta: 0, registrar: (...a) => log.push(a.join(' ')) }); const porta = await srv.ouvir(); const base = 'http://127.0.0.1:' + porta + '/';
  const b1 = await chromium.launch(opcoesBrowser), b2 = await chromium.launch(opcoesBrowser);
  const p1 = await b1.newPage({ viewport: { width: 1000, height: 700 }, serviceWorkers: 'block' });
  const c2 = await b2.newContext({ viewport: { width: 412, height: 860 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p2 = await c2.newPage();
  let falhasEnvio = 0, falhasDownload = 0;
  const origem = erroNoPasso ? p2 : p1, destino = erroNoPasso ? p1 : p2;
  await origem.route("**/foto?*", route => {
    if (route.request().method() === "POST" && falhasEnvio++ === 0) return route.fulfill({ status: 503 });
    return route.continue();
  });
  await destino.route("**/foto?*", route => {
    if (route.request().method() === "GET" && falhasDownload++ === 0) return route.fulfill({ status: 503 });
    return route.continue();
  });
  // Falha após escrita no estado, ou divergência silenciosa, conforme o cenário.
  await destino.addInitScript(({ erroNoPasso }) => {
    const instalar = () => {
      const W = typeof Multijogador !== 'undefined' && Multijogador.mundo;
      if (!W || !W.rival || typeof Lockstep === 'undefined' || !Lockstep.ativo) return setTimeout(instalar, 10);
      if (W.__defeito) return; W.__defeito = true;
      const orig = W.update;
      W.update = function (dt) {
        const r = orig.call(this, dt);
        if (Lockstep.dentro && Lockstep.numeroPasso === 119) {
          this.rival.stock.madeira += 7;
          if (erroNoPasso) {
            this.result = 'Vitória! Resultado parcial do teste.';
            throw new Error('falha de teste após alteração da vila');
          }
        }
        return r;
      };
    };
    instalar();
  }, { erroNoPasso });
  const errs = [], fins = []; for (const [n, p] of [['A', p1], ['B', p2]]) { p.on('pageerror', e => errs.push(n + ': ' + e.message)); }
  try {
    await p1.goto(base); await p2.goto(base); await espera(4000);
    for (const [p, nome] of [[p1, 'Um'], [p2, 'Dois']]) { await p.click('[data-mi="mp"]'); await espera(300); await p.fill('#mp-nome', nome); await p.click('[data-mi="mp-entrar-saguao"]'); }
    await espera(1500); await p1.click('[data-mi^="mp-convidar:"]'); await espera(800); await p2.click('[data-mi^="mp-aceitar:"]');
    await p1.waitForURL(/sala=/, { timeout: 15000 }); await p2.waitForURL(/sala=/, { timeout: 15000 });
    const codigo = new URL(p1.url()).searchParams.get('sala');
    const st = p => p.evaluate(() => { const el = document.getElementById('mp-carga'); const i = globalThis.salaAtual?.info || {}; return { passo: Lockstep.numeroPasso, tela: !!el && !el.hidden, titulo: el && !el.hidden ? el.querySelector('.mp-carga-titulo').textContent : '', encerrada: !!i.encerrada, motivoFim: i.motivoFim || null, baseAdotada: i.baseAdotada ?? null }; }).catch(e => ({ erro: e.message }));
    await Promise.all([p1, p2].map(p => p.evaluate(() => { window.__mesmaPagina = true; })));
    // A cópia corrige a divergência dentro da partida.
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
    assert(await p1.evaluate(() => window.__mesmaPagina) && await p2.evaluate(() => window.__mesmaPagina), 'a recuperação manteve as duas páginas');
    assert(a.baseAdotada !== null && a.baseAdotada === b.baseAdotada, 'os dois adotaram a mesma cópia');
    if (erroNoPasso) {
      assert(diag.diario.some(l => /erro na simulação jogador 1 passo 119/.test(l)), 'o servidor registrou o turno interrompido');
      assert(diag.diario.some(l => /pedindo cópia do estado ao jogador 2/.test(l)), 'o jogador saudável forneceu a cópia');
      assert.equal(await destino.locator('#battle-result').count(), 0, 'resultado de um passo incompleto nunca aparece');
    } else assert(diag.diario.some(l => /partes .*vilas/.test(l)), 'o servidor apontou a parte que divergiu (vilas)');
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
    await destino.reload(); await espera(8000);
    const b2 = await st(p2), a2 = await st(p1);
    assert([a2, b2].every(s => !s.encerrada && !s.tela && s.baseAdotada === a.baseAdotada) && Math.abs(a2.passo - b2.passo) < 60, 'recarregou, adotou a cópia e voltou junto: ' + JSON.stringify([a2, b2]));
    assert.deepEqual(errs, [], 'sem erros de página: ' + errs.join(' | '));
    console.log(`PVP-COPIA: ${erroNoPasso ? 'falha parcial no turno do jogador 1' : 'diferença no estado das vilas'} recuperada sem recarregar, cópia de ${diag.base.bytes} bytes, ${comuns.length} conferências iguais; recarga posterior retoma pela cópia OK`);
  } finally { await b1.close(); await b2.close(); await srv.fechar(); }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

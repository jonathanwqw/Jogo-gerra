'use strict';
// V183: peneiras do PvP no navegador (celular simulado) — o adversário sai: tela de espera (99%) e ninguém anda;
// ele volta: espera ele carregar e os dois seguem juntos no mesmo passo (sua seleção e câmera ficam);
// a internet pisca: reconecta sozinho, sem recarregar; tudo sem dessincronia.
const assert = require('assert');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const opcoesBrowser = process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {};
const { criarServidor } = require('../servidor/servidor.js');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const espera = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const diretorioSalas = fs.mkdtempSync(path.join(os.tmpdir(), 'aldeia-pvp-retomar-'));
  let srv = criarServidor({ porta: 0, diretorioSalas, registrar: () => {} }); const porta = await srv.ouvir(); const base = process.env.BASE || ('http://127.0.0.1:' + porta + '/');
  const b1 = await chromium.launch(opcoesBrowser), b2 = await chromium.launch(opcoesBrowser);
  const c2 = await b2.newContext({ viewport: { width: 412, height: 860 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const p1 = await b1.newPage({ viewport: { width: 412, height: 860 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p2 = await c2.newPage();
  await p2.addInitScript(() => {
    const Original = window.WebSocket;
    window.WebSocket = class extends Original {
      constructor(...args) { super(...args); window.__socketMaisRecente = this; }
    };
  });
  const errs = []; for (const [n, p] of [['A', p1], ['B', p2]]) { p.on('pageerror', e => errs.push(n + ': ' + e.message)); p.on('console', m => { if (/Dessincronia/.test(m.text())) errs.push(n + ': ' + m.text()); }); }
  try {
  await p1.goto(base); await p2.goto(base); await espera(4000);
  for (const [p, nome] of [[p1, 'Jonathan'], [p2, 'Visitante']]) { await p.click('[data-mi="mp"]'); await espera(300); await p.fill('#mp-nome', nome); await p.click('[data-mi="mp-entrar-saguao"]'); }
  await p2.waitForSelector('[data-mi^="mp-convidar:"]');
  await p2.evaluate(() => window.__socketMaisRecente.close());
  await p2.getByRole('heading', { name: 'Restabelecendo saguão' }).waitFor();
  await p2.waitForSelector('[data-mi^="mp-convidar:"]');
  await p1.click('[data-mi^="mp-convidar:"]'); await espera(800); await p2.click('[data-mi^="mp-aceitar:"]');
  await p1.waitForURL(/sala=/, { timeout: 15000 }); await p2.waitForURL(/sala=/, { timeout: 15000 });
  const st = p => p.evaluate(() => { const el = document.getElementById('mp-carga'); return { passo: Lockstep.numeroPasso, tela: !!el && !el.hidden, titulo: el && !el.hidden ? el.querySelector('.mp-carga-titulo').textContent : '', barra: el?.querySelector('.mp-carga-barra i')?.style.width, status: el && !el.hidden ? el.querySelector('.mp-carga-status').textContent : '', marca: window.__marca || null }; });
  const esperarParidade = async minimo => {
    const limite = Date.now() + 12_000;
    let estados;
    do {
      estados = await Promise.all([st(p1), st(p2)]);
      const [a, b] = estados;
      if (!a.tela && !b.tela && a.passo > minimo && b.passo > minimo && Math.abs(a.passo - b.passo) <= 4) return estados;
      await espera(200);
    } while (Date.now() < limite);
    assert.fail("Os dois jogos não voltaram ao mesmo ponto: " + JSON.stringify(estados));
  };
  await espera(6000);
  let a = await st(p1), b = await st(p2); console.log('jogando', JSON.stringify(a), JSON.stringify(b));
  assert(!a.tela && !b.tela && a.passo > 40, 'os dois jogando, sem tela na frente');
  // jogador 1 seleciona um aldeão e move a câmera
  await p1.evaluate(() => { setSelection({ kind: 'workers', workers: [village.workers[0]] }); view.centerOn(40, 34); window.__cam = [view.camera.x, view.camera.y]; });
  // 1) o adversário sai
  const url2 = p2.url(); await p2.goto('about:blank');
  await p1.waitForFunction(() => document.querySelector('#mp-sincronia')?.dataset.estado === 'ajustando');
  assert.equal((await st(p1)).tela, false, 'o indicador muda antes de bloquear a tela');
  await p1.getByText('Esperando o adversário ficar online…').waitFor({ timeout: 7000 });
  a = await st(p1); console.log('B saiu   A', JSON.stringify(a));
  assert(a.tela && /ficar online/.test(a.titulo) && a.barra === '99%' && /Adversário.*(fora|sem conexão)/.test(a.status), 'tela de espera nos 99% com o adversário fora');
  const parado = a.passo; await espera(1500); assert.equal((await st(p1)).passo, parado, 'ninguém anda enquanto ele está fora');
  // 2) ele volta: os dois seguem juntos
  await p2.goto(url2);
  let viuEspera = false;
  for (let i = 0; i < 60; i++) { const x = await st(p1); if (/terminar de carregar|Conferindo/.test(x.titulo)) viuEspera = true; if (!x.tela) break; await espera(200); }
  [a, b] = await esperarParidade(parado); console.log('B voltou A', JSON.stringify(a), '\n         B', JSON.stringify(b));
  assert(!a.tela && !b.tela, 'os dois voltaram a jogar'); assert(a.passo > parado, 'a partida seguiu'); assert(Math.abs(a.passo - b.passo) <= 4, 'mesmo ponto');
  const mantido = await p1.evaluate(() => ({ sel: selection.kind, cam: Math.hypot(view.camera.x - window.__cam[0], view.camera.y - window.__cam[1]) }));
  assert.equal(mantido.sel, 'workers', 'a seleção do jogador 1 ficou'); assert(mantido.cam < 1, 'a câmera do jogador 1 ficou');
  console.log('espera do adversário vista pelo jogador 1:', viuEspera);
  // 3) a internet do jogador 2 pisca: reconecta sozinho, sem recarregar a página
  await p2.evaluate(() => { window.__marca = 'mesma-pagina'; });
  await c2.setOffline(true); await p2.evaluate(() => { try { globalThis.salaAtual && globalThis.salaAtual.info; } catch (e) {} }); await espera(2500);
  await c2.setOffline(false);
  [a, b] = await esperarParidade(b.passo); console.log('piscou   A', JSON.stringify(a), '\n         B', JSON.stringify(b));
  assert.equal(b.marca, 'mesma-pagina', 'não recarregou a página'); assert(!a.tela && !b.tela, 'voltaram a jogar'); assert(Math.abs(a.passo - b.passo) <= 4, 'mesmo ponto depois de piscar');
  // 4) queda de verdade: o servidor perde a conexão do jogador 2 — ele reconecta sozinho e pega só o que faltou
  const sala = [...srv.salas.values()][0], j2 = sala.jogadores.find(j => j.numero === 2);
  j2.ws.terminate(); await espera(500);
  const durante = await st(p1); console.log('caiu     A', JSON.stringify(durante));
  assert.equal(durante.tela, false, 'a queda curta não abre uma tela de carregamento');
  for (let i = 0; i < 40; i++) { const x = await st(p2); if (!x.tela && j2.ws) break; await espera(250); }
  [a, b] = await esperarParidade(durante.passo); console.log('reconect A', JSON.stringify(a), '\n         B', JSON.stringify(b));
  assert(j2.ws, 'o jogador 2 voltou a se conectar sozinho'); assert.equal(b.marca, 'mesma-pagina', 'sem recarregar a página');
  assert(!a.tela && !b.tela && Math.abs(a.passo - b.passo) <= 4 && a.passo > durante.passo, 'seguem juntos depois da queda');
  // Os navegadores ficam na partida enquanto o servidor reinicia.
  const ultimoPasso = Math.max(a.passo, b.passo);
  await srv.fechar();
  srv = criarServidor({ porta, diretorioSalas, registrar: () => {} });
  await srv.ouvir();
  const restaurada = srv.salas.get(sala.codigo);
  assert(restaurada && restaurada.semente === sala.semente, 'o mesmo código e a mesma semente sobrevivem');
  [a, b] = await esperarParidade(ultimoPasso);
  assert.equal(b.marca, 'mesma-pagina', 'retomada do servidor sem recarregar a página');
  assert(restaurada.diario.some(l => /alinhados no passo/.test(l)), 'os dois conferiram o estado salvo');
  console.log('PVP-REINÍCIO: os dois retomaram a mesma sala e avançaram em sincronia.');
  const passoMissao = Math.max(a.passo, b.passo) + 60;
  await Promise.all([p1, p2].map((pagina, variante) => pagina.evaluate(({ passoMissao, variante }) => {
    // Cada aparelho usa uma ordenação diferente para comparadores de missão.
    const sort = Array.prototype.sort;
    Array.prototype.sort = function (comparar) {
      if (variante && typeof comparar === "function" && /Math\.random/.test(String(comparar))) {
        this.reverse();
        return this;
      }
      return sort.call(this, comparar);
    };
    const regra = Lockstep.aoPasso;
    Lockstep.aoPasso = mundo => {
      if (Lockstep.numeroPasso === passoMissao) {
        const missao = mundo.missoes.ativas.find(m => !m.feita);
        window.__missaoTeste = { id: missao.id, feitasAntes: mundo.missoes.feitas };
        Missoes.avancar(mundo, missao.tipo, missao.alvo, missao.meta);
      }
      regra(mundo);
    };
  }, { passoMissao, variante })));
  for (const pagina of [p1, p2]) {
    await pagina.waitForFunction(() => {
      const teste = window.__missaoTeste, missoes = Lockstep.partidaAtual?.mundo.missoes;
      return teste && missoes?.feitas > teste.feitasAntes && !missoes.ativas.some(m => m.id === teste.id);
    }, undefined, { timeout: 25000 });
  }
  assert.equal(await p1.locator('#missoes-premio').isVisible(), false, 'missão PvP não bloqueia o mapa');
  assert(!restaurada.diario.some(l => /dessincronia no passo/.test(l)), 'a conclusão e a troca da missão não causaram dessincronia');
  console.log('PVP-MISSÕES: prêmio e troca conferidos nos dois navegadores, com aviso sem bloquear a partida.');

  const erros = errs.filter(e => !/ServiceWorker/.test(e)); assert.deepStrictEqual(erros, [], 'sem erros nem dessincronia');
  console.log('PVP-ESPERA: tela de espera 99% com o adversário fora (ninguém anda), volta juntos no mesmo ponto (seleção e câmera ficam), internet piscando e queda de conexão reconectam sozinhas sem recarregar, sem dessincronia OK');
  } finally { await b1.close(); await b2.close(); await srv.fechar(); fs.rmSync(diretorioSalas, { recursive: true, force: true }); }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

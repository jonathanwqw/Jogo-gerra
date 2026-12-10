"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { criarPresenca } = require("../servidor/presenca.cjs");
const WebSocket = require("../servidor/node_modules/ws");
const { criarServidor } = require("../servidor/servidor.js");

test("presença soma acessos contínuos, fecha às 22h30 de Brasília e recarrega o arquivo", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aldeia-presenca-"));
  const arquivo = path.join(dir, "presenca.json");
  const fechamento = Date.parse("2026-12-11T01:30:00Z");
  let agora = fechamento - 5000;
  const criar = () => criarPresenca(arquivo, () => {}, () => agora);
  const presenca = criar();
  const perfil = "a".repeat(32), a = {}, b = {};
  try {
    presenca.registrarAcesso(a, perfil, "Rei", { paleta: 1 });
    agora += 2000;
    presenca.registrarAcesso(b, perfil, "Rei", { paleta: 2 });
    presenca.fecharAcesso(a);
    assert.equal(presenca.relatorio().atual.jogadores[0].online, true);
    agora = fechamento + 7000;
    presenca.fecharAcesso(b);
    const { atual, anterior } = presenca.relatorio();
    assert.equal(anterior.fim, fechamento);
    assert.equal(anterior.jogadores[0].tempo, 5);
    assert.equal(atual.jogadores[0].tempo, 7);
    assert.equal(atual.jogadores[0].online, false);
    assert.equal(atual.jogadores[0].ultimaSaida, fechamento + 7000);
    assert.equal(atual.jogadores[0].bandeira.paleta, 2);
    presenca.salvar();
    assert.deepEqual(criar().relatorio(), { atual, anterior });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("cópia pessoal repõe só as últimas 20 horas e não duplica acessos", () => {
  const hora = 60 * 60 * 1000;
  let agora = Date.parse("2026-12-11T10:00:00Z") - 21 * hora;
  const id = "a".repeat(32), cliente = {};
  const criar = () => criarPresenca(null, () => {}, () => agora, "segredo local de teste");
  const anterior = criar();
  anterior.registrarAcesso(cliente, id, "Rei");
  agora += 20000;
  anterior.fecharAcesso(cliente);
  agora += 20 * hora;
  anterior.registrarAcesso(cliente, id, "Rei");
  agora += 20000;
  anterior.fecharAcesso(cliente);
  const recibo = anterior.copia(cliente);
  const novo = criar(), retorno = {}, outro = {};
  novo.registrarAcesso(outro, "b".repeat(32), "Outro");
  novo.recuperar(outro, recibo);
  novo.registrarAcesso(retorno, id, "Rei");
  novo.recuperar(retorno, { ...recibo, assinatura: "f".repeat(64) });
  novo.recuperar(retorno, recibo);
  novo.recuperar(retorno, recibo);
  const { jogadores } = novo.relatorio().atual;
  assert.equal(jogadores.find(j => j.nome === "Rei").tempo, 20);
  assert.equal(jogadores.find(j => j.nome === "Outro").tempo, 0);
});

test("saguão mantém quem desconectou na lista com o último horário e os dois tempos", async () => {
  const servidor = criarServidor({ porta: 0, registrar: () => {} });
  const porta = await servidor.ouvir();
  const urls = `ws://127.0.0.1:${porta}/ws`;
  const espectador = new WebSocket(urls), jogador = new WebSocket(urls);
  const receber = (ws, condicao) => new Promise((resolve, reject) => {
    const prazo = setTimeout(() => { ws.off("message", aoReceber); reject(new Error("Atualização do saguão não recebida")); }, 5000);
    function aoReceber(corpo) {
      const mensagem = JSON.parse(corpo);
      if (!condicao(mensagem)) return;
      clearTimeout(prazo); ws.off("message", aoReceber); resolve(mensagem);
    }
    ws.on("message", aoReceber);
  });
  try {
    const aberto = ws => new Promise(resolve => ws.once("open", resolve));
    await Promise.all([aberto(espectador), aberto(jogador)]);
    const perfil = "b".repeat(32), tempos = { solo: 72, online: 124 };
    const estado = (m, online) => m.t === "online" && m.jogadores.some(j => j.nome === "Visitante" && j.online === online);
    const emJogo = receber(espectador, m => estado(m, true));
    espectador.send(JSON.stringify({ t: "ola", nome: "Rei", perfil: "a".repeat(32) }));
    jogador.send(JSON.stringify({ t: "atividade", solo: true, nome: "Visitante", perfil, tempos }));
    const [ativo] = (await emJogo).jogadores;
    assert.equal(ativo.solo, true);
    assert.equal(ativo.convidavel, false);
    const desconectou = receber(espectador, m => estado(m, false));
    jogador.close();
    const { jogadores } = await desconectou;
    assert.equal(jogadores.length, 1);
    const [offline] = jogadores;
    assert(offline.ultimoOnline >= ativo.ultimoOnline);
    assert.deepEqual(offline.tempos, tempos);
    assert(!("acessos" in offline));
    assert(!("id" in offline));
  } finally {
    espectador.terminate(); jogador.terminate();
    await servidor.fechar();
  }
});

test("último horário e tempos ficam no arquivo após a poda dos acessos antigos", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aldeia-presenca-"));
  const arquivo = path.join(dir, "presenca.json");
  let agora = Date.parse("2026-12-11T00:00:00Z");
  const criar = () => criarPresenca(arquivo, () => {}, () => agora);
  try {
    const presenca = criar(), cliente = {}, perfil = "c".repeat(32);
    presenca.registrarAcesso(cliente, perfil, "Rei", null, { solo: 1, online: 2 });
    agora += 1_000;
    presenca.fecharAcesso(cliente);
    const ultimoOnline = agora;
    agora += 4 * 24 * 60 * 60 * 1000;
    presenca.salvar();
    const [offline] = criar().lista();
    assert.equal(offline.online, false);
    assert.equal(offline.ultimoOnline, ultimoOnline);
    assert.deepEqual(offline.tempos, { solo: 1, online: 2 });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

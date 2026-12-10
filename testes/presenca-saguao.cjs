"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { criarPresenca } = require("../servidor/presenca.cjs");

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

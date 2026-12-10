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
    assert.equal(atual.jogadores[0].bandeira.paleta, 2);
    presenca.salvar();
    assert.deepEqual(criar().relatorio(), { atual, anterior });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

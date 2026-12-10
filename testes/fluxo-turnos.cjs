"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { once } = require("node:events");
const { setTimeout: esperar } = require("node:timers/promises");
const { criarServidor } = require("../servidor/servidor.js");
const { armazenamentoDeSalas } = require("../servidor/salas-armazenadas.cjs");

async function conectar(url) {
  const ws = new WebSocket(url);
  const mensagens = [];
  ws.addEventListener("message", evento => mensagens.push(JSON.parse(evento.data)));
  await once(ws, "open");
  return {
    mensagens,
    fechar: () => ws.close(),
    mandar: mensagem => ws.send(JSON.stringify(mensagem)),
    async receber(tipo, filtro = () => true, prazo = 5_000) {
      const limite = Date.now() + prazo;
      while (Date.now() < limite) {
        const mensagem = mensagens.find(m => m.t === tipo && filtro(m));
        if (mensagem) return mensagem;
        await esperar(15);
      }
      assert.fail("Não recebeu " + tipo + " no prazo");
    },
  };
}

async function abrirPartida(base) {
  const urlSocket = base.replace("http:", "ws:") + "/ws";
  const [menuA, menuB] = await Promise.all([conectar(urlSocket), conectar(urlSocket)]);
  menuA.mandar({ t: "criar", nome: "A" });
  const salaA = await menuA.receber("sala");
  menuB.mandar({ t: "entrar", codigo: salaA.codigo, nome: "B" });
  const salaB = await menuB.receber("sala");
  menuA.mandar({ t: "pronto" });
  menuB.mandar({ t: "pronto" });
  await Promise.all([menuA.receber("comecar"), menuB.receber("comecar")]);
  menuA.fechar();
  menuB.fechar();

  const [a, b] = await Promise.all([conectar(urlSocket), conectar(urlSocket)]);
  await Promise.all([[a, salaA], [b, salaB]].map(async ([jogador, sala]) => {
    jogador.mandar({ t: "voltar", codigo: sala.codigo, chave: sala.chave, versao: "teste", desde: 0 });
    const alinhar = await jogador.receber("alinhar");
    jogador.mandar({ t: "alinhado", alinhamento: alinhar.alinhamento, passo: 0, h: "mesmo-estado" });
    await jogador.receber("seguir");
    await jogador.receber("turno");
  }));
  return { a, b, salaA };
}

test("falha no disco pausa os turnos e sinaliza degradação até gravar de novo", { timeout: 20_000 }, async () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "aldeia-fluxo-turnos-"));
  const servidor = criarServidor({ porta: 0, versao: "teste", diretorioSalas: pasta, registrar() {} });
  try {
    const base = "http://127.0.0.1:" + (await servidor.ouvir());
    const { a, b, salaA } = await abrirPartida(base);
    assert.equal((await fetch(base + "/prontidao")).status, 200);

    const arquivo = path.join(pasta, salaA.codigo, "turnos.ndjson");
    const backup = arquivo + ".teste";
    fs.renameSync(arquivo, backup);
    fs.mkdirSync(arquivo);
    const proximo = servidor.salas.get(salaA.codigo).turno;
    a.mandar({ t: "ordem", ordem: { t: "chamar", m: "train", a: [] } });

    await Promise.all([a, b].map(jogador => jogador.receber("fluxo-turnos", m => m.estado === "gravacao")));
    const saude = await fetch(base + "/saude");
    assert.equal(saude.status, 200, "a falha no disco não derruba o serviço");
    const { fluxoTurnos } = await saude.json();
    assert.ok(fluxoTurnos.degradado);
    assert.equal(fluxoTurnos.gravacao, 1);
    assert.equal((await fetch(base + "/prontidao")).status, 503);
    for (const jogador of [a, b]) assert(!jogador.mensagens.some(m => m.t === "turno" && m.n >= proximo), "não avançou sem gravar");

    fs.rmdirSync(arquivo);
    fs.renameSync(backup, arquivo);
    for (const jogador of [a, b]) {
      await jogador.receber("fluxo-turnos", m => m.estado === null);
      const retomado = await jogador.receber("turno", m => m.n >= proximo);
      assert.equal(retomado.n, proximo, "retomou a sequência exata");
      assert.deepEqual(retomado.ordens, [{ t: "chamar", m: "train", a: [], j: 1 }]);
      const seguinte = await jogador.receber("turno", m => m.n > proximo);
      assert.equal(seguinte.n, proximo + 1, "turnos continuam em sequência");
      assert.deepEqual(seguinte.ordens, [], "a ordem pendente foi executada uma vez");
    }
    assert.equal((await fetch(base + "/prontidao")).status, 200);
    assert.equal((await (await fetch(base + "/saude")).json()).fluxoTurnos.gravacao, 0);
  } finally {
    await servidor.fechar();
    fs.rmSync(pasta, { recursive: true, force: true });
  }
});


test("uma sala sem turnos rearma o relógio e continua do número esperado", { timeout: 20_000 }, async () => {
  const servidor = criarServidor({ porta: 0, versao: "teste", registrar() {} });
  try {
    const base = "http://127.0.0.1:" + (await servidor.ouvir());
    const { a, b, salaA } = await abrirPartida(base);
    const sala = servidor.salas.get(salaA.codigo);
    clearInterval(sala.relogio);
    const proximo = sala.turno;
    await Promise.all([a, b].map(jogador => jogador.receber("fluxo-turnos", m => m.estado === "sem-turnos", 12_000)));
    for (const jogador of [a, b]) {
      const turno = await jogador.receber("turno", m => m.n >= proximo);
      assert.equal(turno.n, proximo);
      await jogador.receber("fluxo-turnos", m => m.estado === null);
    }
    assert(sala.diario.some(linha => linha.includes("relógio da sala rearmado")));
    assert.equal((await fetch(base + "/prontidao")).status, 200);
  } finally {
    await servidor.fechar();
  }
});


test("uma gravação incompleta é desfeita antes de repetir a linha do turno", () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "aldeia-turno-incompleto-"));
  const armazenamento = armazenamentoDeSalas(pasta, "teste", () => {});
  const sala = { codigo: "ABCD", estado: "jogando", criada: Date.now(), semente: 1, jogadores: [] };
  const turno = { turno: { n: 0, ordens: [] } };
  const { fsyncSync, ftruncateSync } = fs;
  try {
    assert.equal(armazenamento.salvar(sala, null, true), true);
    fs.fsyncSync = () => { throw Error("sincronização indisponível"); };
    fs.ftruncateSync = () => { throw Error("reversão indisponível"); };
    assert.equal(armazenamento.anexar(sala.codigo, turno), false);
    fs.fsyncSync = fsyncSync;
    fs.ftruncateSync = ftruncateSync;
    assert.equal(armazenamento.anexar(sala.codigo, turno), true);
    const linhas = fs.readFileSync(path.join(pasta, sala.codigo, "turnos.ndjson"), "utf8").trim().split("\n");
    assert.deepEqual(linhas.map(linha => JSON.parse(linha)), [turno]);
  } finally {
    fs.fsyncSync = fsyncSync;
    fs.ftruncateSync = ftruncateSync;
    fs.rmSync(pasta, { recursive: true, force: true });
  }
});

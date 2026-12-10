"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { WebSocket } = require(require.resolve("ws", { paths: [path.join(__dirname, "../servidor")] }));
const { criarRanking } = require("../servidor/ranking.cjs");
const { criarServidor } = require("../servidor/servidor.js");

test("ranking acumula vitórias, persiste e restaura apenas recibos da mesma conta", () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "aldeia-ranking-"));
  const arquivo = path.join(pasta, "ranking.json");
  const criar = f => criarRanking(f, "segredo de teste", () => {});
  try {
    const ranking = criar(arquivo);
    const a = ranking.sessao("100"), b = ranking.sessao("200");
    assert.equal(ranking.autenticar(a.ticket), a.id);
    assert.equal(ranking.autenticar(a.ticket + "x"), null);
    assert.equal(ranking.vitoria(a.id, "Rei A").trofeus, 1);
    const segundo = ranking.vitoria(a.id, "Rei A");
    assert.equal(segundo.trofeus, 2);
    assert.equal(criar(arquivo).recibo(a.id).trofeus, 2);

    const restaurado = criar(null);
    assert.equal(restaurado.recuperar(b.id, segundo, "Rei B"), false);
    assert.equal(restaurado.recuperar(a.id, { ...segundo, trofeus: 999 }, "Rei A"), false);
    assert.equal(restaurado.recuperar(a.id, segundo, "Rei A"), true);
    assert.equal(restaurado.recuperar(a.id, segundo, "Rei A"), false);
    assert.equal(restaurado.vitoria(a.id, "Rei A").trofeus, 3);
  } finally { fs.rmSync(pasta, { recursive: true, force: true }); }
});

test("sala real confirma uma vitória uma vez e atualiza o ranking do saguão", async () => {
  const clienteGoogle = "teste.apps.googleusercontent.com";
  const srv = criarServidor({ porta: 0, registrar() {}, clienteGoogle, segredoRanking: "teste",
    verificarConta: async (token, cliente) => cliente === clienteGoogle && /^\d+$/.test(token) ? token : null });
  const porta = await srv.ouvir();
  const abertas = [];
  async function conectar() {
    const socket = new WebSocket("ws://127.0.0.1:" + porta + "/ws");
    abertas.push(socket);
    const mensagens = [];
    socket.on("message", m => mensagens.push(JSON.parse(m)));
    await new Promise((ok, falha) => { socket.once("open", ok); socket.once("error", falha); });
    const esperar = async (tipo, filtro = () => true) => {
      for (let i = 0; i < 200; i++) {
        const resultado = mensagens.find(m => m.t === tipo && filtro(m));
        if (resultado) return resultado;
        await new Promise(ok => setTimeout(ok, 10));
      }
      assert.fail("Mensagem ausente: " + tipo);
    };
    return { mensagens, esperar, mandar: m => socket.send(JSON.stringify(m)) };
  }
  async function ticket(token) {
    const res = await fetch("http://127.0.0.1:" + porta + "/ranking-sessao", {
      method: "POST", headers: { authorization: "Bearer " + token }
    });
    assert.equal(res.status, 200);
    return (await res.json()).ticket;
  }
  try {
    const [a, b, observador, contaA, contaB] = await Promise.all([
      conectar(), conectar(), conectar(), ticket("100"), ticket("200")
    ]);
    observador.mandar({ t: "ola", nome: "Observador" });
    assert.deepEqual((await observador.esperar("ranking")).jogadores, []);
    a.mandar({ t: "criar", nome: "Rei A" });
    const salaA = await a.esperar("sala");
    b.mandar({ t: "entrar", codigo: salaA.codigo, nome: "Rei B" });
    const salaB = await b.esperar("sala");
    a.mandar({ t: "pronto" }); b.mandar({ t: "pronto" });
    await a.esperar("comecar");
    const jogoA = await conectar(), jogoB = await conectar();
    jogoA.mandar({ t: "voltar", codigo: salaA.codigo, chave: salaA.chave, ticketRanking: contaA });
    jogoB.mandar({ t: "voltar", codigo: salaB.codigo, chave: salaB.chave, ticketRanking: contaB });
    for (const j of [jogoA, jogoB]) {
      await j.esperar("alinhar");
      j.mandar({ t: "alinhado", passo: 0, h: "inicio" });
    }
    await jogoA.esperar("turno");
    const resultado = { t: "resultado", vencedor: 2, passo: 1, h: "ls2:01234567890abcde" };
    jogoA.mandar(resultado);
    jogoB.mandar({ ...resultado, h: "ls2:abcdef0123456789" });
    await jogoA.esperar("turno", m => m.n > 0);
    assert.equal(jogoB.mensagens.some(m => m.t === "trofeu"), false);
    jogoB.mandar(resultado);
    const { recibo } = await jogoB.esperar("trofeu");
    assert.equal(recibo.trofeus, 1);
    jogoB.mandar(resultado);
    jogoA.mandar(resultado);
    const tabela = await observador.esperar("ranking", m => m.jogadores.length > 0);
    assert.deepEqual(tabela.jogadores, [{ nome: "Rei B", trofeus: 1 }]);
    assert.equal(jogoB.mensagens.filter(m => m.t === "trofeu").length, 1);

    const retorno = await conectar();
    retorno.mandar({ t: "ola", nome: "Rei B", ticketRanking: contaB });
    assert.deepEqual((await retorno.esperar("copia-trofeus")).recibo, recibo);
    assert.deepEqual((await retorno.esperar("ranking")).entrada, { posicao: 1, trofeus: 1 });
  } finally {
    for (const ws of abertas) ws.terminate();
    await srv.fechar();
  }
});

"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { WebSocket } = require(require.resolve("ws", { paths: [path.join(__dirname, "../servidor")] }));
const { criarRanking } = require("../servidor/ranking.cjs");
const { criarServidor } = require("../servidor/servidor.js");

test("campeonato de sete dias repete as janelas de Brasília com as mesmas metas", () => {
  const { agendaCampeonato } = require("../servidor/campeonato.cjs");
  const agenda = instante => agendaCampeonato("2026-12-10", Date.parse(instante));
  const a = agenda("2026-12-10T12:20:00-03:00");
  const b = agenda("2026-12-16T12:20:00-03:00");
  assert.equal(a.rodadas[0].id, b.rodadas[0].id);
  assert.equal(b.rodadas[0].inicio - a.rodadas[0].inicio, 6 * 24 * 3600_000);
  assert.equal(a.edicao.dias, 7);
  assert.equal(a.edicao.fim, Date.parse("2026-12-16T19:00:00-03:00"));
  assert.equal(agenda("2026-12-11T13:00:00-03:00").rodadas[0].inicio, Date.parse("2026-12-12T12:00:00-03:00"));
  const fora = Date.parse("2026-12-17T12:20:00-03:00");
  assert(agenda("2026-12-17T12:20:00-03:00").rodadas.every(r => r.fim < fora));
});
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

test("baú por rodada não acumula em vitórias repetidas e mantém gastos após recuperar", () => {
  const criar = () => criarRanking(null, "segredo de teste", () => {});
  const ranking = criar();
  const conta = ranking.sessao("100").id, rodada = "2026-12-10:12";
  for (let i = 0; i < 4; i++) ranking.vitoria(conta, "Rei A", rodada);
  assert.equal(ranking.casas(conta), 0);
  assert.equal(ranking.recibo(conta).premio.vitorias[rodada], 4);
  ranking.vitoria(conta, "Rei A", rodada);
  ranking.vitoria(conta, "Rei A", rodada);
  assert.equal(ranking.casas(conta), 2);
  assert.equal(ranking.gastarCasa(conta), true);
  const velho = ranking.recibo(conta);
  ranking.estornarCasa(conta);
  assert.equal(ranking.casas(conta), 2);
  ranking.gastarCasa(conta);
  const reaberto = criar();
  assert.equal(reaberto.recuperar(conta, ranking.recibo(conta), "Rei A"), true);
  assert.equal(reaberto.recuperar(conta, velho, "Rei A"), false);
  assert.equal(reaberto.casas(conta), 1);
  reaberto.gastarCasa(conta);
  assert.equal(reaberto.gastarCasa(conta), false);
});
test("metas 5/7/15, baús bônus e progresso assinado de cada fase", () => {
  const criar = () => criarRanking(null, "segredo de teste", () => {});
  const ranking = criar(), conta = ranking.sessao("100").id;
  for (const [hora, metas] of [[12, [[5, 2], [7, 3], [10, 4]]], [16, [[7, 2], [9, 3], [12, 4]]], [18, [[15, 2]]]]) {
    const id = "2026-12-10:" + hora;
    const ultimo = metas.at(-1)[0];
    for (let n = 1; n <= ultimo + 1; n++) {
      const antes = ranking.casas(conta);
      ranking.vitoria(conta, "Rei A", id);
      assert.equal(ranking.casas(conta) - antes, metas.find(([meta]) => n === meta)?.[1] || 0);
    }
    assert.equal(ranking.recibo(conta).premio.vitorias[id], ultimo);
  }
  const salvo = ranking.recibo(conta), reaberto = criar();
  assert.equal(reaberto.recuperar(conta, salvo, "Rei A"), true);
  assert.equal(reaberto.casas(conta), 20);
  const adulterado = { ...salvo, premio: { ...salvo.premio, vitorias: { "2026-12-10:16": 12 } } };
  const outro = criar();
  outro.recuperar(conta, adulterado, "Rei A");
  assert.equal(outro.casas(conta), 0);
});
test("kits de recursos e tropas acumulam por meta e o gasto volta do Drive", () => {
  const criar = () => criarRanking(null, "segredo de teste", () => {});
  const ranking = criar(), conta = ranking.sessao("100").id;
  for (let i = 0; i < 10; i++) ranking.vitoria(conta, "Rei A", "2026-12-10:12");
  assert.deepEqual(ranking.kits(conta), { suprimentos: 1, lanceiros: 1 });
  assert.equal(ranking.gastarKit(conta, "lanceiros"), true);
  assert.equal(ranking.gastarKit(conta, "lanceiros"), false);
  ranking.devolverKit(conta, "lanceiros");
  assert.equal(ranking.kits(conta).lanceiros, 1);
  assert.equal(ranking.gastarKit(conta, "suprimentos"), true);
  const voltou = criar();
  voltou.recuperar(conta, ranking.recibo(conta), "Rei A");
  assert.deepEqual(voltou.kits(conta), { suprimentos: 0, lanceiros: 1 });
  assert.equal(voltou.casas(conta), 9);
});
test("baú concedido antes da atualização continua válido", () => {
  const segredo = "segredo de teste";
  const ranking = criarRanking(null, segredo, () => {});
  const conta = ranking.sessao("100").id, rodada = "2026-12-10:12";
  const assinar = texto => require("node:crypto").createHmac("sha256", segredo).update(texto).digest("hex");
  const premio = { rodadas: [rodada], usadas: 1, estornos: 0 };
  assert.equal(ranking.recuperar(conta, { trofeus: 1, assinatura: assinar("trofeus:" + conta + ":1"),
    premio: { ...premio, assinatura: assinar("premio:" + conta + ":" + JSON.stringify(premio)) } }, "Rei A"), true);
  for (let n = 0; n < 5; n++) ranking.vitoria(conta, "Rei A", rodada);
  assert.equal(ranking.casas(conta), 1);
});
test("sala real confirma uma vitória uma vez e atualiza o ranking do saguão", async () => {
  const clienteGoogle = "teste.apps.googleusercontent.com";
  const anterior = criarRanking(null, "teste", () => {});
  const jogadorB = anterior.sessao("200").id;
  for (let i = 0; i < 4; i++) anterior.vitoria(jogadorB, "Rei B", "2026-12-10:12");
  const srv = criarServidor({ porta: 0, registrar() {}, clienteGoogle, segredoRanking: "teste",
    dataCampeonato: "2026-12-10", agoraCampeonato: () => Date.parse("2026-12-16T15:30:00Z"),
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
    jogoB.mandar({ t: "voltar", codigo: salaB.codigo, chave: salaB.chave, ticketRanking: contaB, reciboRanking: anterior.recibo(jogadorB) });
    for (const j of [jogoA, jogoB]) {
      const pedido = await j.esperar("alinhar");
      j.mandar({ t: "alinhado", alinhamento: pedido.alinhamento, passo: 0, h: "inicio" });
    }
    await jogoA.esperar("turno");
    jogoA.mandar({ t: "chat", texto: "  Boa partida!  " });
    assert.equal((await jogoB.esperar("chat")).mensagem.texto, "Boa partida!");
    assert.equal((await jogoA.esperar("chat")).mensagem.numero, 1);
    assert.equal(observador.mensagens.some(m => m.t === "chat" || m.t === "chat-historico"), false);
    observador.mandar({ t: "chat", texto: "fora da partida" });
    jogoA.mandar({ t: "casa-campeonato", x: 10, y: 10 });
    await jogoA.esperar("casa-campeonato-aviso");
    assert.equal(jogoB.mensagens.some(m => m.t === "chat" && m.mensagem.texto === "fora da partida"), false);
    const resultado = { t: "resultado", vencedor: 2, passo: 1, h: "ls2:01234567890abcde" };
    jogoA.mandar(resultado);
    jogoB.mandar({ ...resultado, h: "ls2:abcdef0123456789" });
    await jogoA.esperar("turno", m => m.n > 0);
    assert.equal(jogoB.mensagens.some(m => m.t === "trofeu"), false);
    jogoB.mandar(resultado);
    const { recibo, premio } = await jogoB.esperar("trofeu");
    assert.equal(premio, 2);
    assert.deepEqual(recibo.premio.rodadas, ["2026-12-10:12"]);
    assert.equal(recibo.trofeus, 5);
    jogoB.mandar(resultado);
    jogoA.mandar(resultado);
    const tabela = await observador.esperar("ranking", m => m.jogadores[0]?.trofeus === 5);
    assert.deepEqual(tabela.jogadores, [{ nome: "Rei B", trofeus: 5 }]);
    assert.equal(jogoB.mensagens.filter(m => m.t === "trofeu").length, 1);

    const retorno = await conectar();
    retorno.mandar({ t: "ola", nome: "Rei B", ticketRanking: contaB });
    assert.deepEqual((await retorno.esperar("copia-trofeus")).recibo, recibo);
    assert.deepEqual((await retorno.esperar("ranking")).entrada, { posicao: 1, trofeus: 5 });

    retorno.mandar({ t: "criar", nome: "Rei B" });
    const nova = await retorno.esperar("sala");
    const visitante = await conectar();
    visitante.mandar({ t: "entrar", codigo: nova.codigo, nome: "Rei C" });
    const ladoVisitante = await visitante.esperar("sala");
    retorno.mandar({ t: "pronto" }); visitante.mandar({ t: "pronto" });
    await retorno.esperar("comecar");
    const rei = await conectar(), rival = await conectar();
    rei.mandar({ t: "voltar", codigo: nova.codigo, chave: nova.chave, ticketRanking: contaB });
    rival.mandar({ t: "voltar", codigo: nova.codigo, chave: ladoVisitante.chave });
    assert.deepEqual((await rei.esperar("chat-historico")).mensagens, []);
    for (const j of [rei, rival]) {
      const pedido = await j.esperar("alinhar");
      j.mandar({ t: "alinhado", alinhamento: pedido.alinhamento, passo: 0, h: "inicio" });
    }
    await rei.esperar("turno");
    rei.mandar({ t: "casa-campeonato", x: 12, y: 13 });
    const turno = await rival.esperar("turno", m => m.ordens.some(o => o.t === "casaCampeonato"));
    const casa = turno.ordens.find(o => o.t === "casaCampeonato");
    assert.deepEqual({ ...casa, id: undefined }, { id: undefined, t: "casaCampeonato", j: 1, x: 12, y: 13 });
    await rei.esperar("bau-campeonato", m => m.casas === 1);
    for (const j of [rei, rival]) j.mandar({ t: "casa-colocada", id: casa.id, colocada: false });
    await rei.esperar("casa-campeonato-aviso", m => /voltou ao baú/.test(m.mensagem));

    async function abrirAbandono(dadosA, dadosB, jogar = false) {
      const [menuA, menuB] = await Promise.all([conectar(), conectar()]);
      menuA.mandar({ t: "criar", nome: "Rei A", ...dadosA });
      const lugarA = await menuA.esperar("sala");
      menuB.mandar({ t: "entrar", codigo: lugarA.codigo, nome: dadosB.ticketRanking ? "Rei B" : "Visitante", ...dadosB });
      const lugarB = await menuB.esperar("sala");
      menuA.mandar({ t: "pronto" }); menuB.mandar({ t: "pronto" });
      await menuA.esperar("comecar");
      if (!jogar) return { sainte: menuA, vencedor: menuB, lugarB };
      const [sainte, vencedor] = await Promise.all([conectar(), conectar()]);
      sainte.mandar({ t: "voltar", codigo: lugarA.codigo, chave: lugarA.chave, ...dadosA });
      vencedor.mandar({ t: "voltar", codigo: lugarB.codigo, chave: lugarB.chave, ...dadosB });
      for (const j of [sainte, vencedor]) {
        const pedido = await j.esperar("alinhar");
        j.mandar({ t: "alinhado", alinhamento: pedido.alinhamento, passo: 0, h: "inicio" });
      }
      await vencedor.esperar("turno");
      return { sainte, vencedor, lugarB };
    }
    const { sainte, vencedor } = await abrirAbandono({ perfil: "1".repeat(32) }, { ticketRanking: contaB });
    sainte.mandar({ t: "abandonar" });
    sainte.mandar({ t: "abandonar" });
    const fim = await vencedor.esperar("fim");
    assert.equal(fim.motivo, "abandono");
    assert.equal(fim.vencedor, 2);
    assert.equal(fim.perdedor, 1);
    assert.equal(fim.mensagem, "Você ganhou 1 troféu.");
    const trofeuAbandono = await vencedor.esperar("trofeu");
    assert.equal(trofeuAbandono.recibo.trofeus, 6);
    assert.equal(trofeuAbandono.quantidade, 1);
    assert.deepEqual(trofeuAbandono.recibo.premio.vitorias, recibo.premio.vitorias);
    await observador.esperar("ranking", m => m.jogadores[0]?.trofeus === 6);
    assert.equal(vencedor.mensagens.filter(m => m.t === "trofeu").length, 1);
    assert.equal((await sainte.esperar("fim")).trofeus, undefined);

    const partida = await abrirAbandono({ ticketRanking: contaA }, { ticketRanking: contaB }, true);
    srv.salas.get(partida.lugarB.codigo).turno = 1200;
    partida.sainte.mandar({ t: "sair" });
    assert.equal((await partida.vencedor.esperar("fim")).mensagem, "Você ganhou 2 troféus.");
    assert.equal((await partida.vencedor.esperar("trofeu")).recibo.trofeus, 8);

    const dadosVisitante = { perfil: "2".repeat(32) };
    const casual = await abrirAbandono({ perfil: "3".repeat(32) }, dadosVisitante);
    casual.sainte.mandar({ t: "abandonar" });
    assert.equal((await casual.vencedor.esperar("fim")).mensagem, "Você ganhou 1 troféu.");
    const copiaVisitante = (await casual.vencedor.esperar("copia-trofeus-visitante")).recibo;
    assert.equal(copiaVisitante.trofeus, 1);
    const voltaVisitante = await conectar();
    voltaVisitante.mandar({ t: "voltar", codigo: casual.lugarB.codigo, chave: casual.lugarB.chave, ...dadosVisitante });
    assert.equal((await voltaVisitante.esperar("fim")).trofeus, 1);
    assert.deepEqual((await voltaVisitante.esperar("copia-trofeus-visitante")).recibo, copiaVisitante);
    const novaInstancia = criarRanking(null, "teste", () => {});
    assert.equal(novaInstancia.recuperar(novaInstancia.visitante(dadosVisitante.perfil), copiaVisitante, "Visitante"), true);
    assert.equal(novaInstancia.recuperar(novaInstancia.visitante("4".repeat(32)), copiaVisitante, "Outra pessoa"), false);
    assert.deepEqual(novaInstancia.tabela(), []);

    const mesmaConta = await abrirAbandono({ ticketRanking: contaA, perfil: "5".repeat(32) }, { ticketRanking: contaA, perfil: "6".repeat(32) });
    mesmaConta.sainte.mandar({ t: "abandonar" });
    assert.equal((await mesmaConta.vencedor.esperar("fim")).trofeus, 1);
    assert.equal((await mesmaConta.vencedor.esperar("copia-trofeus-visitante")).recibo.trofeus, 1);
    assert.equal(mesmaConta.vencedor.mensagens.some(m => m.t === "trofeu"), false);
  } finally {
    for (const ws of abertas) ws.terminate();
    await srv.fechar();
  }
});

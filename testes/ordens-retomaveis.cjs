"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { once } = require("node:events");
const { setTimeout: esperar } = require("node:timers/promises");
const { criarServidor } = require("../servidor/servidor.js");

test("cliente mantém o ID de uma ordem pendente ao recarregar a partida", () => {
  const dadosDaAba = new Map();
  const sessionStorage = {
    getItem: chave => dadosDaAba.get(chave) ?? null,
    setItem: (chave, dados) => dadosDaAba.set(chave, dados),
    removeItem: chave => dadosDaAba.delete(chave),
  };
  const fontes = ["protocolo-rede.js", "rede.js"].map(nome => fs.readFileSync(path.join(__dirname, "..", nome), "utf8"));
  function abrirPagina() {
    let socket;
    class Socket {
      constructor() { socket = this; this.readyState = 0; this.enviadas = []; }
      send(mensagem) { this.enviadas.push(JSON.parse(mensagem)); }
      receber(mensagem) { this.onmessage({ data: JSON.stringify(mensagem) }); }
    }
    const contexto = vm.createContext({ WebSocket: Socket, URL, sessionStorage, setInterval() {} });
    for (const fonte of fontes) vm.runInContext(fonte, contexto);
    const cliente = vm.runInContext('Rede.conectar("ws://localhost/ws")', contexto);
    cliente.voltar("ABCD", "a".repeat(24));
    socket.readyState = 1;
    socket.onopen();
    socket.receber({ t: "retomar", codigo: "ABCD", jogadores: [], turnos: [] });
    return { cliente, socket };
  }

  const primeira = abrirPagina();
  assert(primeira.cliente.ordem({ t: "chamar", m: "train", a: [] }));
  const enviada = primeira.socket.enviadas.find(m => m.t === "ordem");
  assert.match(enviada.id, /^[a-f0-9]{32}$/);

  const segunda = abrirPagina();
  assert.deepEqual(segunda.socket.enviadas.filter(m => m.t === "ordem"), [enviada]);
  segunda.socket.receber({ t: "ordem-resultado", id: enviada.id, estado: "confirmada", turno: 5 });

  const terceira = abrirPagina();
  assert(!terceira.socket.enviadas.some(m => m.t === "ordem"));
});

async function conectar(url) {
  const ws = new WebSocket(url);
  const mensagens = [];
  ws.addEventListener("message", evento => mensagens.push(JSON.parse(evento.data)));
  await once(ws, "open");
  return {
    mensagens,
    fechar: () => ws.close(),
    mandar: mensagem => ws.send(JSON.stringify(mensagem)),
    async receber(tipo, filtro = () => true) {
      const prazo = Date.now() + 5_000;
      while (Date.now() < prazo) {
        const mensagem = mensagens.find(m => m.t === tipo && filtro(m));
        if (mensagem) return mensagem;
        await esperar(10);
      }
      assert.fail("Não recebeu " + tipo + " no prazo");
    },
  };
}

test("confirma ordens gravadas uma vez após reenvios, reconexão e reinício", { timeout: 20_000 }, async () => {
  const diretorioSalas = fs.mkdtempSync(path.join(os.tmpdir(), "aldeia-ordens-"));
  const versao = "teste";
  let servidor, url;
  async function iniciar() {
    servidor = criarServidor({ porta: 0, versao, diretorioSalas, registrar() {} });
    url = "ws://127.0.0.1:" + (await servidor.ouvir()) + "/ws";
  }
  async function voltar(sala, desde = 0) {
    const jogador = await conectar(url);
    jogador.mandar({ t: "voltar", versao, codigo: sala.codigo, chave: sala.chave, desde });
    await jogador.receber("retomar");
    return jogador;
  }
  async function alinhar(jogadores) {
    for (const jogador of jogadores) {
      const pedido = await jogador.receber("alinhar");
      jogador.mandar({ t: "alinhado", alinhamento: pedido.alinhamento, passo: (pedido.ate + 1) * 2, h: "mesmo-estado" });
    }
    await Promise.all(jogadores.map(jogador => jogador.receber("seguir")));
  }
  try {
    await iniciar();
    const [menuA, menuB] = await Promise.all([conectar(url), conectar(url)]);
    menuA.mandar({ t: "criar", nome: "A" });
    const salaA = await menuA.receber("sala");
    menuB.mandar({ t: "entrar", codigo: salaA.codigo, nome: "B" });
    const salaB = await menuB.receber("sala");
    menuA.mandar({ t: "pronto" });
    menuB.mandar({ t: "pronto" });
    await menuA.receber("comecar");
    menuA.fechar();
    menuB.fechar();

    const a = await voltar(salaA), b = await voltar(salaB);
    await alinhar([a, b]);
    const inicial = await b.receber("turno");
    b.fechar();
    await a.receber("caiu", m => m.numero === 2);

    const treino = { t: "ordem", id: "a".repeat(32), ordem: { t: "chamar", m: "train", a: [] } };
    a.mandar(treino);
    a.mandar(treino);
    a.mandar({ t: "ping", hora: 1 });
    await a.receber("pong", m => m.hora === 1);
    assert.equal(a.mensagens.some(m => m.t === "ordem-resultado" && m.id === treino.id), false,
      "a confirmação deve esperar a gravação do turno");

    const br = await voltar(salaB, inicial.n + 1);
    const confirmacao = await a.receber("ordem-resultado", m => m.id === treino.id && m.estado === "confirmada");
    const turnoTreino = await br.receber("turno", m => m.n === confirmacao.turno);
    assert.deepEqual(turnoTreino.ordens, [{ ...treino.ordem, j: 1 }]);

    const depoisDaConfirmacao = a.mensagens.length;
    a.mandar(treino);
    const repetida = await a.receber("ordem-resultado", m => m.id === treino.id && a.mensagens.indexOf(m) >= depoisDaConfirmacao);
    assert.deepEqual(repetida, confirmacao);

    const unidades = Array.from({ length: 256 }, (_, i) => ({ $u: 1_000_000_000 + i }));
    const grupo = { t: "ordem", id: "b".repeat(32), ordem: { t: "chamar", m: "setStance", a: [{ $l: unidades }, "defesa"] } };
    assert(Buffer.byteLength(JSON.stringify(grupo)) > 4_096);
    a.mandar(grupo);
    const confirmadoGrupo = await a.receber("ordem-resultado", m => m.id === grupo.id && m.estado === "confirmada");
    const turnoGrupo = await br.receber("turno", m => m.n === confirmadoGrupo.turno);
    assert.deepEqual(turnoGrupo.ordens, [{ ...grupo.ordem, j: 1 }]);

    await servidor.fechar();
    servidor = null;
    await iniciar();
    const ra = await voltar(salaA), rb = await voltar(salaB);
    const retomar = await rb.receber("retomar");
    assert.deepEqual(retomar.turnos.find(t => t.n === turnoTreino.n)?.ordens, turnoTreino.ordens);
    await alinhar([ra, rb]);
    ra.mandar(treino);
    assert.deepEqual(await ra.receber("ordem-resultado", m => m.id === treino.id), confirmacao);

    const outroTreino = { ...treino, id: "c".repeat(32) };
    ra.mandar(outroTreino);
    const novaConfirmacao = await ra.receber("ordem-resultado", m => m.id === outroTreino.id && m.estado === "confirmada");
    await rb.receber("turno", m => m.n === novaConfirmacao.turno);
    const arquivo = path.join(diretorioSalas, salaA.codigo, "turnos.ndjson");
    const turnos = fs.readFileSync(arquivo, "utf8").trim().split("\n").map(linha => JSON.parse(linha).turno);
    assert.deepEqual(turnos.filter(t => t?.ordens.some(o => o.m === "train")).map(t => t.n), [turnoTreino.n, novaConfirmacao.turno]);
  } finally {
    await servidor?.fechar();
    fs.rmSync(diretorioSalas, { recursive: true, force: true });
  }
});

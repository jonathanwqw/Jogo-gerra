"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { setTimeout: esperar } = require("node:timers/promises");
const { armazenamentoDeSalas } = require("../servidor/salas-armazenadas.cjs");

test("a cópia de sincronização sobrevive e um registro parcial não invalida os turnos", () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "aldeia-copia-"));
  const disco = armazenamentoDeSalas(pasta, "teste", () => {});
  const sala = { codigo: "ABCD", criada: Date.now(), semente: 7, estado: "jogando",
    jogadores: [{ numero: 2, chave: "b".repeat(24) }, { numero: 1, chave: "a".repeat(24) }] };
  try {
    assert(disco.salvar(sala, null, true));
    assert(disco.anexar(sala.codigo, { turno: { n: 0, ordens: [] } }));
    assert(disco.salvar(sala, { turno: 0, passo: 2, numero: 1, dados: Buffer.from("cópia de teste") }));
    fs.appendFileSync(path.join(pasta, "ABCD", "turnos.ndjson"), '{"turno":');
    const [recuperada] = disco.carregar(Date.now());
    assert.deepEqual(recuperada.historico, [{ n: 0, ordens: [] }]);
    assert.equal(recuperada.base.dados.toString(), "cópia de teste");
    assert.equal(recuperada.jogadores[0].numero, 1);
    assert(disco.anexar(sala.codigo, { turno: { n: 1, ordens: [] } }));
    assert.equal(disco.carregar(Date.now())[0].historico.length, 2);
    assert.equal(armazenamentoDeSalas(pasta, "outro", () => {}).carregar(Date.now()).length, 0);
    assert(disco.salvar({ ...sala, estado: "fim" }, null));
    assert.equal(disco.carregar(Date.now()).length, 0);
  } finally { fs.rmSync(pasta, { recursive: true, force: true }); }
});

test("derrubar o processo restaura a sala e os turnos já enviados", { timeout: 20_000 }, async () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "aldeia-reiniciar-"));
  const abertos = [];
  let processo;
  let url;
  async function iniciar() {
    processo = spawn(process.execPath, ["-e", `
      const s = require("./servidor/servidor.js").criarServidor({
        porta: 0, versao: "teste", diretorioSalas: process.argv[1], registrar() {}
      });
      s.ouvir().then(porta => console.log(porta));
    `, pasta], { cwd: path.resolve(__dirname, ".."), stdio: ["ignore", "pipe", "inherit"] });
    const [chunk] = await once(processo.stdout, "data");
    url = "http://127.0.0.1:" + Number(String(chunk).trim());
  }
  async function desligar() {
    if (!processo || processo.exitCode !== null || processo.signalCode !== null) return;
    const sair = once(processo, "exit");
    processo.kill("SIGKILL");
    await sair;
  }
  async function conectar() {
    const ws = new WebSocket(url.replace("http:", "ws:") + "/ws");
    abertos.push(ws);
    const mensagens = [];
    ws.addEventListener("message", e => mensagens.push(JSON.parse(e.data)));
    await once(ws, "open");
    return {
      mandar: dado => ws.send(JSON.stringify(dado)),
      esperar: async (tipo, filtro = () => true) => {
        const limite = Date.now() + 3000;
        while (Date.now() < limite) {
          const m = mensagens.find(m => m.t === tipo && filtro(m));
          if (m) return m;
          await esperar(15);
        }
        assert.fail("Sem mensagem " + tipo + " recebida");
      }, mensagens
    };
  }
  try {
    await iniciar();
    const a = await conectar(), b = await conectar();
    a.mandar({ t: "criar", nome: "A" });
    const salaA = await a.esperar("sala");
    b.mandar({ t: "entrar", codigo: salaA.codigo, nome: "B" });
    const salaB = await b.esperar("sala");
    a.mandar({ t: "pronto" }); b.mandar({ t: "pronto" });
    await a.esperar("comecar");

    const voltar = async (sala, desde = 0) => {
      const jogador = await conectar();
      jogador.mandar({ t: "voltar", codigo: sala.codigo, chave: sala.chave, versao: "teste", desde });
      return jogador;
    };
    const um = await voltar(salaA), dois = await voltar(salaB);
    for (const jogador of [um, dois]) {
      const pedido = await jogador.esperar("alinhar");
      jogador.mandar({ t: "alinhado", alinhamento: pedido.alinhamento, passo: 0, h: "mesmo-estado" });
    }
    await um.esperar("turno");
    um.mandar({ t: "ordem", ordem: { t: "chamar", m: "train", a: [] } });
    const visto = await dois.esperar("turno", m => m.ordens.some(o => o.m === "train"));
    await desligar();
    await iniciar();

    const ativa = await fetch(url + "/sala-ativa?codigo=" + salaA.codigo + "&chave=" + salaA.chave);
    assert.equal((await ativa.json()).ativa, true);
    const ra = await voltar(salaA, visto.n + 1);
    const retomarA = await ra.esperar("retomar");
    const alinhar = await ra.esperar("alinhar");
    assert.equal(retomarA.semente, salaA.semente);
    assert(retomarA.ate >= visto.n);
    await esperar(150);
    assert.equal(ra.mensagens.some(m => m.t === "turno"), false);

    const rb = await voltar(salaB);
    const retomarB = await rb.esperar("retomar");
    assert.deepEqual(retomarB.turnos[visto.n].ordens, visto.ordens);
    await rb.esperar("alinhar");
    for (const jogador of [ra, rb]) jogador.mandar({ t: "alinhado", alinhamento: alinhar.alinhamento, passo: (alinhar.ate + 1) * 2, h: "mesmo-estado" });
    assert.equal((await ra.esperar("seguir")).conferido, true);
    assert.equal((await ra.esperar("turno")).n, retomarA.ate + 1);
  } finally {
    for (const ws of abertos) ws.close();
    await desligar();
    fs.rmSync(pasta, { recursive: true, force: true });
  }
});

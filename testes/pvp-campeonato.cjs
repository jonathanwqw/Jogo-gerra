"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const { criarRanking } = require("../servidor/ranking.cjs");
const { criarServidor } = require("../servidor/servidor.js");

async function vincularContaDeTeste(pagina, url, sub) {
  const resposta = await fetch(url + "/ranking-sessao", {
    method: "POST", headers: { authorization: "Bearer " + sub }
  });
  assert.equal(resposta.status, 200);
  const conta = await resposta.json();
  await pagina.addInitScript(({ conta, sub }) => {
    sessionStorage.setItem("aldeia-drive-sessao", JSON.stringify({ token: sub, expira: Date.now() + 3600_000 }));
    sessionStorage.setItem("aldeia-ranking-sessao", JSON.stringify(conta));
  }, { conta, sub });
  await pagina.route("https://openidconnect.googleapis.com/**", rota => rota.fulfill({ json: { sub } }));
  await pagina.route("https://www.googleapis.com/drive/**", rota => rota.fulfill({ json: { files: [] } }));
  await pagina.route("https://www.googleapis.com/upload/drive/**", rota => rota.fulfill({ json: { id: "copia-teste" } }));
}

(async () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "aldeia-campeonato-"));
  const arquivoRanking = path.join(pasta, "ranking.json"), segredoRanking = "campeonato-teste";
  const ranking = criarRanking(arquivoRanking, segredoRanking, () => {});
  const contaPremiada = ranking.sessao("100").id;
  for (let i = 0; i < 7; i++) ranking.vitoria(contaPremiada, "Rei A", "2026-12-10:12");
  const contaArqueiros = ranking.sessao("101").id;
  for (let i = 0; i < 9; i++) ranking.vitoria(contaArqueiros, "Rei B", "2026-12-10:16");
  const servidor = criarServidor({
    porta: 0, registrar() {}, arquivoRanking, segredoRanking,
    clienteGoogle: "teste.apps.googleusercontent.com", verificarConta: async token => token,
    dataCampeonato: "2026-12-10", agoraCampeonato: () => Date.parse("2026-12-10T19:30:00Z")
  });
  let navegador;
  try {
    const url = "http://127.0.0.1:" + await servidor.ouvir();
    navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
    const erros = [];
    const jogadores = await Promise.all([320, 1280].map((width, i) => (async () => {
      const pagina = await navegador.newPage({ viewport: { width, height: 760 }, serviceWorkers: "block" });
      pagina.on("pageerror", e => erros.push(e.message));
      await vincularContaDeTeste(pagina, url, String(i + 100));
      await pagina.goto(url);
      const card = pagina.getByRole("complementary", { name: "Coroa de Aço" });
      await card.getByText("Em andamento").waitFor();
      assert(await card.getByText("7 dias", { exact: false }).isVisible());
      assert(await card.getByRole("heading", { name: "Cardápio de prêmios" }).isVisible());
      assert(await card.getByText("Faltam 7 vitórias para o próximo baú").isVisible());
      assert.deepEqual(await card.evaluate(el => [...el.querySelectorAll("time")].map(t => t.textContent)), ["12h", "16h", "18h"]);
      for (const texto of ["Meta 0/5", "Bônus 0/7", "Meta 0/7", "Bônus 0/9", "Meta 0/15"]) {
        assert(await card.getByText(texto, { exact: false }).isVisible());
      }
      assert(await card.getByText("120 madeira + 80 comida", { exact: false }).first().isVisible());
      assert(await card.getByText("5 lanceiros", { exact: false }).isVisible());
      assert(await card.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      await pagina.locator('[data-mi="mp"]').click();
      assert.equal(await card.isVisible(), false);
      await pagina.locator("#mp-nome").fill(i ? "Rei B" : "Rei A");
      await pagina.locator('[data-mi="mp-entrar-saguao"]').click();
      await pagina.getByRole("heading", { name: "Saguão", exact: true }).waitFor();
      return pagina;
    })()));
    const [a, b] = jogadores;
    await a.locator('[data-mi="mp-criar"]').click();
    const codigo = await a.locator(".mp-codigo").textContent();
    await b.locator("#mp-codigo").fill(codigo);
    await b.locator('[data-mi="mp-entrar"]').click();
    await Promise.all(jogadores.map(p => p.locator('[data-mi="mp-pronto"]').click()));
    await Promise.all(jogadores.map(p => p.waitForFunction(() => typeof Lockstep !== "undefined" && Lockstep.numeroPasso >= 10)));

    await a.getByRole("button", { name: /Baú/ }).click();
    await a.evaluate(() => {
      if (!placing?.campeonato) throw Error("Planta do prêmio não abriu");
      const { x: cx, y: cy } = village.hall, metade = BUILDINGS.casa.size / 2;
      for (let y = cy - 6; y < cy + 6; y++) {
        for (let x = cx - 6; x < cx + 6; x++) {
          if (!localCasaCampeonato(x, y)) continue;
          const [wx, wy] = project(x + metade, y + metade);
          placeAt((wx - view.camera.x) * view.scale + view.rect.x, (wy - view.camera.y) * view.scale + view.rect.y, false, false);
          return;
        }
      }
      throw Error("Sem espaço para casa");
    });
    const antesMadeira = await a.evaluate(() => Lockstep.partidaAtual.mundo.stock.madeira);
    await a.getByRole("button", { name: "Kits do baú" }).click();
    await a.getByRole("button", { name: /Suprimentos/ }).click();
    await b.getByRole("button", { name: "Kits do baú" }).click();
    await b.getByRole("button", { name: /Arqueiros/ }).click();
    for (const p of jogadores) {
      await p.waitForFunction(n => {
        const mundo = Lockstep.partidaAtual.mundo;
        return mundo.stock.madeira === n + 120 && mundo.units.filter(u => u.type === "arqueiro" && u.team === "rival").length === 2;
      }, antesMadeira);
      await p.waitForFunction(() => Lockstep.partidaAtual.mundo.buildings.some(b =>
        b.kind === "casa" && b.done && Object.keys(b.paidCost).length === 0));
      await p.getByRole("button", { name: /Chat/ }).click();
    }
    await a.getByRole("textbox", { name: "Mensagem para o adversário" }).fill("<b>Boa partida</b>");
    await a.getByRole("button", { name: "Enviar", exact: true }).click();
    await b.getByText("<b>Boa partida</b>").waitFor();
    assert.equal(await b.locator("#mp-chat li b").count(), 0);
    assert.deepEqual(erros, []);
    console.log("PVP-CAMPEONATO: dossiê responsivo, chat, casa, suprimentos e arqueiros confirmados nos dois lados.");
  } finally {
    if (navegador) await navegador.close();
    await servidor.fechar();
    fs.rmSync(pasta, { recursive: true, force: true });
  }
})().catch(erro => { console.error(erro); process.exitCode = 1; });

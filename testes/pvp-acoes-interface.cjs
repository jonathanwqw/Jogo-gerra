"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { boot } = require("./interface.cjs");

function preparar(jogador) {
  const app = boot(undefined, undefined, { globals: { LOCKSTEP_SEMENTE: 777, JOGADOR_TESTE: jogador } });
  app.run(`
    const mundo = village;
    Multijogador.preparar(mundo, JOGADOR_TESTE);
    Lockstep.partidaAtual = Lockstep.partida(mundo);
    const ordens = [];
    const prepararVila = vila => {
      vila.stock.madeira = 500;
      vila.stock.comida = 240;
      vila.workers.forEach(w => vila.clear(w));
      const arvore = vila.nearestResource("madeira", vila.hall.x + 2, vila.hall.y + 2);
      function construir(tipo) {
        for (let r = 2; r < 10; r++) for (let y = arvore.y - r; y <= arvore.y + r; y++) {
          for (let x = arvore.x - r; x <= arvore.x + r; x++) {
            if (vila.placementProblem(x, y, BUILDINGS[tipo].size, tipo)) continue;
            const b = vila.placeBuilding(tipo, x, y, [], true);
            assert.equal(typeof b, "object");
            vila.completeHouse(b);
            return b;
          }
        }
        throw Error("Sem terreno de teste");
      }
      const posto = construir("madeireira");
      const curral = construir("curral");
      curral.animals = 2;
      vila.stock.madeira = 240;
      return { posto, curral };
    };
    const vilas = Lockstep.executar(() => [prepararVila(mundo), prepararVila(mundo.rival)]);
    const { posto, curral } = vilas[JOGADOR_TESTE - 1];
    const { x: rx, y: ry } = mundo.rival.hall;
    const ovelha = mundo.sheep.filter(o => !o.pecJob && !o.hunter)
      .sort((a, b) => distanceSq(a.x, a.y, rx, ry) - distanceSq(b.x, b.y, rx, ry))[0];
    assert(ovelha);
    Lockstep.executar(() => {
      const ultimo = mundo.rival.workers.at(-1);
      for (const w of mundo.rival.workers) w.cargo = 0;
      const [[x, y]] = mundo.rival.around(Math.floor(ultimo.x), Math.floor(ultimo.y));
      ovelha.x = x + .5;
      ovelha.y = y + .5;
    });
    function clicarNoPosto() {
      setSelection({ kind: "workers", workers: [village.workers[1]] }, false);
      const selecionar = view.selectAt;
      view.selectAt = () => ({ building: posto });
      try { useMap(0, 0, false); }
      finally { view.selectAt = selecionar; }
    }
    function preencher(id, valor) {
      let entrada = byId(id);
      if (!entrada) {
        entrada = document.createElement("input");
        entrada.id = id;
        document.body.appendChild(entrada);
      }
      entrada.value = valor;
    }
    const anterior = Lockstep.hash(mundo);
    assert.equal(village.coletarNoPosto(village.workers[0], posto), false);
    assert.equal(Lockstep.hash(mundo), anterior, "a ação antes de abrir a sala não modifica o mundo");
    globalThis.salaAtual = { ordem: o => (ordens.push({ ...o, j: JOGADOR_TESTE }), true) };
    setSelection({ kind: "building", building: posto });
    preencher("cp-count", 1);
    panelActions["post-assign"]();
    clicarNoPosto();
    setSelection({ kind: "sheep", sheep: ovelha }, false);
    preencher("pec-workers", 1);
    panelActions["pec-order"]();
    setSelection({ kind: "building", building: curral }, false);
    preencher("pec-count", 1);
    panelActions["pec-abate"]();
    assert.equal(Lockstep.hash(mundo), anterior, "painel e mapa só produzem ordens");
    assert(!village.workers.some(w => w.post === posto), "nenhum posto atribuído localmente");
    assert.equal(curral.pecSlaughter, undefined);
    assert.equal(ovelha.pecJob, undefined);
  `);
  return app;
}

test("ordens de postos e pecuária saem da interface e só alteram o turno compartilhado", () => {
  const a = preparar(1), b = preparar(2);
  for (const app of [a, b]) {
    const ordens = JSON.parse(app.run("JSON.stringify(ordens)"));
    assert.deepEqual(ordens.map(o => o.m), ["coletarNoPosto", "coletarNoPosto", "capturarParaCurral", "abaterNoCurral"]);
    assert(ordens.every(o => app.run("ProtocoloRede.validar(" + JSON.stringify(o) + ")")));
  }
  // Só o jogador 2 emite ordens; os dois aparelhos recebem e executam o mesmo turno.
  const ordens = b.run("JSON.stringify(ordens)");
  for (const app of [a, b]) {
    app.run(`
      Lockstep.partidaAtual.receber(0, ${ordens});
      assert.equal(Lockstep.partidaAtual.avancar(), 2);
      assert(postWorkers(mundo.rival, vilas[1].posto).length > 0);
      assert.equal(vilas[1].curral.pecSlaughter, 1);
      assert(vilas[1].curral.pecTimer < 15);
      assert.equal(vilas[0].curral.pecSlaughter, undefined);
      assert(mundo.rival.pecJobs?.some(j => j.a === ovelha));
    `);
  }
  assert.equal(a.run("Lockstep.hash(mundo)"), b.run("Lockstep.hash(mundo)"));
});

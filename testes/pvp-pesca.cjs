"use strict";
const { boot } = require("./interface.cjs");

const app = boot(undefined, "index-dev.html", { globals: { LOCKSTEP_SEMENTE: 7313 } });
app.run(`(() => {
  const mundo = village;
  Multijogador.preparar(mundo, 2);
  const rival = mundo.rival;
  const partida = Lockstep.partidaAtual = Lockstep.partida(mundo);
  const ordens = [];
  globalThis.salaAtual = { ordem(ordem) { ordens.push(ordem); return true; } };
  let turno = 0;
  function aplicarOrdens() {
    partida.receber(turno++, ordens.splice(0).map(ordem => ({ ...ordem, j: 2 })));
    assert.equal(partida.avancar(), 2);
  }

  rival.hall.level = 2;
  rival.stock.madeira = 500;
  const local = Lockstep.executar(() => {
    for (let y = 1; y < SIZE - 2; y++) for (let x = 1; x < SIZE - 2; x++) {
      if (!rival.placementProblem(x, y, BUILDINGS.cais.size, "cais")) return [x, y];
    }
    return null;
  });
  assert(local, "jogador 2 consegue achar um cais na água compartilhada");
  rival.placeBuilding("cais", ...local, []);
  assert(!rival.buildings.some(predio => predio.kind === "cais"), "a interface aguarda o turno");
  aplicarOrdens();

  const cais = rival.buildings.find(predio => predio.kind === "cais");
  assert(cais?.landing, "o cais do jogador 2 usa as mesmas saídas para a água");
  cais.done = true;
  cais.progress = 1;
  selection = { kind: "building", building: cais };
  panelActions["train-boat"]();
  assert.equal(cais.boatQueue, 0, "o painel ainda não iniciou o treino");
  aplicarOrdens();
  assert.equal(cais.boatQueue, 1);
  const pop1 = mundo.population, pop2 = rival.population;
  cais.boatTraining = FISHING_BOAT.time;
  aplicarOrdens();
  const barco = mundo.boats[0];
  assert.equal(barco.team, "rival");
  assert.equal(cais.boatQueue, 0);
  assert.equal(mundo.population, pop1);
  assert.equal(rival.population, pop2 + 1);

  selection = { kind: "boat", boat: barco };
  panelActions["boat-return"]();
  assert.equal(barco.auto, true, "voltar ao cais não altera o barco fora do turno");
  aplicarOrdens();
  assert.equal(barco.auto, false);
  panelActions["boat-auto"]();
  assert.equal(barco.auto, false, "ligar pesca automática também espera o turno");
  aplicarOrdens();
  assert.equal(barco.auto, true);

  barco.cargo = 6;
  const comida1 = mundo.stock.comida, comida2 = rival.stock.comida;
  Lockstep.executar(() => mundo.depositFish(barco));
  assert.equal(mundo.stock.comida, comida1);
  assert.equal(rival.stock.comida, comida2 + 6);
})()`);
console.log("PVP-PESCA: o jogador 2 constrói e treina no turno, controla o próprio barco e recebe sua carga.");

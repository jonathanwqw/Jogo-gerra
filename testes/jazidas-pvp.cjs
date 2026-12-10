"use strict";

const { boot } = require("./interface.cjs");

const app = boot(undefined, "index-dev.html", { globals: { LOCKSTEP_SEMENTE: 582943 } });
app.run(`{
  const mundo = village;
  mundo.ai.update = () => {};
  Lockstep.passo(mundo);
  const registro = mundo.jazidas;
  const pedreira = registro.list.find(dep => dep.type === "pedra");
  const node = pedreira.nodes[0];
  const veia = registro.list.find(dep => dep.type === "ouro");
  const outro = veia.nodes[0];
  const revisao = registro.rev;
  Lockstep.executar(() => mundo.nodes.delete(indexOfTile(outro.x, outro.y)));
  assert.notEqual(mundo.nodes.revision, revisao);

  const membros = [{ dead: true, jz: pedreira, task: "coletar" }];
  pedreira.teams[mundo.team || "jogador"] = { members: membros };
  const info = mundo.jazidaInfo(node);
  assert.equal(info.name, "Pedreira");
  assert.equal(info.members.length, 0);
  assert.strictEqual(pedreira.teams[mundo.team || "jogador"].members, membros,
    "abrir o painel não altera a lotação da jazida");

  const desenho = { village: mundo, jzSelection: { kind: "node", node } };
  jzHighlight(document.createElement("canvas").getContext("2d"), desenho);
  assert.equal(registro.rev, revisao, "painel e mapa não atualizam o registro de coleta");
  assert.strictEqual(registro.byNode.get(outro), veia);
  assert.equal(jazidaVisivel(mundo, outro), null, "a tela ignora uma fonte removida");

  Lockstep.passo(mundo);
  assert.equal(registro.rev, mundo.nodes.revision, "o turno atualiza o registro");
  assert.equal(registro.byNode.has(outro), false);
}`);

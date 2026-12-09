"use strict";
// =========================================================
// Aldeia CC — V163: TROPAS MÁGICAS NO SANTUÁRIO ARCANO
//   As 6 tropas mágicas (Raiozeiros, Geleiros, Druidas, Maré, Lança-chamas e o Quinteto do Cubo)
//   são treinadas no Santuário Arcano. Cada uma custa o valor normal (comida/ouro) MAIS os
//   coletáveis da vila do Comandante (casca, ervas, pó de ouro e fungo) — receitas em
//   ALQUIMIA.tropas (alquimia-definicoes.js), em quantias grandes para serem difíceis de ter.
//   Cancelar o treino devolve os recursos e os ingredientes.
// =========================================================
const TropasArcanas = (() => {
  const receita = k => ALQUIMIA.tropas?.[k] || null;
  const P = Village.prototype;
  P.troopIngredientProblem = function (key) {
    const r = receita(key); if (!r) return null;
    const s = this.alchemyStock(), falta = Object.entries(r).filter(([m, n]) => s[m] + 1e-6 < n);
    return falta.length ? "Faltam ingredientes do Comandante: " + falta.map(([m, n]) => (n - Math.floor(s[m])) + " " + ALQUIMIA.materiais[m].nome).join(" · ") + "." : null;
  };
  Ganchos.camada(P, "trainSquad", "tropas-arcanas:ingredientes", base => function (building, key, funding = null) {
    const r = receita(key);
    if (!r || !building?.done || !(BUILDINGS[building.kind].trains || []).includes(key)) return base.call(this, building, key, funding);
    const falta = this.troopIngredientProblem(key); if (falta) return falta;
    const out = base.call(this, building, key, funding);
    if (!out) { const s = this.alchemyStock(); for (const [m, n] of Object.entries(r)) s[m] -= n; }
    return out;
  });
  Ganchos.camada(P, "refundSquadOrder", "tropas-arcanas:devolve", base => function (order) {
    const out = base.call(this, order), r = receita(squadOrderKey(order));
    if (r) { const s = this.alchemyStock(); for (const [m, n] of Object.entries(r)) s[m] += n; }
    return out;
  });
  const chips = r => Object.entries(r).map(([m, n]) => '<span class="cmd-cost ingrediente" title="' + n + ' ' + ALQUIMIA.materiais[m].nome + '" style="--res:' + ALQUIMIA.materiais[m].cor + '">' + iconIn(ALQUIMIA.materiais[m].icone) + n + '</span>').join("");
  return { receita, chips };
})();

if (typeof buildingMarkup === "function") {
  // painel do Santuário: poções (como antes) + a seção de tropas mágicas com a receita de cada uma
  Ganchos.camada(globalThis, "buildingMarkup", "tropas-arcanas:painel", markup => function (b) {
    const html = markup(b);
    if (b.kind !== "santuario" || !b.done || !BUILDINGS.santuario.trains) return html;
    const botoes = '<div class="command-grid" role="group" aria-label="Tropas mágicas">' + BUILDINGS.santuario.trains.map((key, i) => {
      const sq = SQUADS[key];
      return '<button type="button" class="cmd" data-action="train-squad" data-squad="' + key + '" id="sq-' + key + '" title="' + sq.name + '" aria-label="Treinar ' + sq.name + '">' +
        '<kbd>' + TRAIN_KEYS[i] + '</kbd>' + iconIn(sq.symbol) + cardPadlock + '<span class="cmd-badge">×' + sq.count + '</span><span class="cmd-name">' + sq.short + '</span>' +
        '<span class="cmd-costs">' + costChips(sq.cost) + '</span><span class="cmd-costs cmd-ingredientes">' + TropasArcanas.chips(TropasArcanas.receita(key)) + '</span></button>';
    }).join("") + '</div><div id="cmd-info" class="cmd-info" aria-live="polite"></div>';
    const k = html.indexOf('id="action-demolish"'), corte = k > 0 ? html.lastIndexOf("<button", k) : -1, antes = corte > 0 ? html.slice(0, corte) : html, depois = corte > 0 ? html.slice(corte) : "";
    return antes + '<section class="panel-group"><h3>Tropas mágicas <small>valor + ingredientes do Comandante</small></h3>' + botoes +
      '<div id="bk-training"><ul class="queue" id="bk-list"></ul><progress id="bk-progress" aria-label="Progresso do treino" max="1"></progress>' +
      '<p id="bk-note" class="note"></p>' + action("cancel-squad", "Cancelar último da fila", "close", "action-sub") + '</div>' +
      '<p id="bk-rally" class="note"></p></section>' + depois;
  });
  Ganchos.camada(globalThis, "updateBuildingPanel", "tropas-arcanas:atualizar", update => function (b) {
    const out = update(b);
    if (b.kind !== "santuario" || !b.done || !BUILDINGS.santuario.trains || !byId("bk-list")) return out;
    updateBarracksPanel(b);
    for (const key of BUILDINGS.santuario.trains) {
      const falta = village.troopIngredientProblem(key); if (!falta) continue;
      const button = byId("sq-" + key);
      uiClass(button, "short", true); uiAttr(button, "aria-disabled", "true"); uiWrite(button, "title", falta);
    }
    return out;
  });
  const css = document.createElement("style");
  css.textContent = ".sidebar .cmd .cmd-ingredientes .cmd-cost.ingrediente{color:var(--res);font-size:11px;font-weight:700}.cmd-ingredientes{border-top:1px solid #ffffff1a;padding-top:2px}";
  (document.head || document.body)?.appendChild?.(css);
}

"use strict";

(() => {
  const toggle = byId("workers-toggle"), panel = byId("workers-panel");
  const rows = byId("profession-rows");
  uiWrite(rows,"innerHTML",Object.entries(PROFESSIONS).map(([key, spec]) =>
    '<div class="profession-row"><div class="profession-label"><span aria-hidden="true">' + icon(spec.symbol) + '</span><div><strong>' + spec.name + '</strong><small id="profession-status-' + key + '">' + spec.description + '</small></div></div>' +
    '<button type="button" data-profession="' + key + '" data-delta="-1" aria-label="Retirar um ' + spec.name.toLowerCase() + '">−</button><output class="profession-count" id="profession-' + key + '" aria-label="Total de ' + spec.name.toLowerCase() + 's">0</output>' +
    '<button type="button" data-profession="' + key + '" data-delta="1" aria-label="Adicionar um ' + spec.name.toLowerCase() + '">+</button></div>').join(""));
  const controls=new Map(Object.keys(PROFESSIONS).map(role=>[role,{minus:rows.querySelector('[data-profession="'+role+'"][data-delta="-1"]'),plus:rows.querySelector('[data-profession="'+role+'"][data-delta="1"]')} ]));
  function refresh() {
    const cycle = daylightState(village.time), badge = byId("day-phase");
    uiWrite(badge, "textContent", cycle.label + " " + cycle.day);
    uiClass(badge,"night",cycle.darkness>.5);
    if (panel.hidden) return;
    const inputs=[village.result];
    for(const w of village.workers)inputs.push(w,w.state,w.task,w.profession,w.target?.type,w.target?.kind);
    for(const b of village.buildings)if(b.kind==="fazenda")inputs.push(b,b.done,b.dead,b.exhausted,b.farmer,b.jobReservation,b.farmer?.dead,b.farmer?.task,b.jobReservation?.dead,b.jobReservation?.profession);
    if(!uiChanged("professions",inputs))return;
    const stats = village.professionStats();
    uiWrite(byId("workers-summary"), "textContent", stats.idle + " ociosos · " + stats.total + " no total" + (stats.other ? " · " + stats.other + " em outras tarefas" : ""));
    for (const role of Object.keys(PROFESSIONS)) {
      uiWrite(byId("profession-" + role), "textContent", stats.counts[role]);
      uiWrite(byId("profession-status-" + role), "textContent", PROFESSIONS[role].description + (stats.waiting[role] ? " · " + stats.waiting[role] + " aguardando" : ""));
      const {minus,plus}=controls.get(role);
      uiWrite(minus, "disabled", Boolean(village.result) || stats.counts[role] === 0);
      uiWrite(plus, "disabled", Boolean(village.result) || stats.idle === 0 || (role === "fazendeiro" && !village.buildings.some(f => village.farmAvailable(f))));
    }
  }
  function setOpen(open, focus = false) {
    if(open)abrirPainelUnico("workers");
    uiWrite(panel,"hidden",!open);uiAttr(toggle,"aria-expanded",String(open));
    uiClass(toggle,"active",open);if(open)uiInvalidate("professions");refresh();
    if (focus) (open ? byId("workers-close") : toggle).focus();
  }
  toggle.addEventListener("click", () => setOpen(panel.hidden));
  byId("workers-close").addEventListener("click", () => setOpen(false, true));
  rows.addEventListener("click", event => {
    const button = event.target.closest("button[data-profession]");
    if (!button || button.disabled || village.result) return;
    const role = button.dataset.profession;
    const problem = button.dataset.delta === "1" ? village.addProfession(role) : village.removeProfession(role);
    if (problem) showToast(problem); else sound.ui("ack");
    refresh(); updateInterface();
  });
  panel.addEventListener("pointerdown", event => event.stopPropagation());
  toggle.addEventListener("pointerdown", event => event.stopPropagation());
  document.addEventListener("pointerdown", event => { if (!panel.hidden && !panel.contains(event.target) && !toggle.contains(event.target)) setOpen(false); });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !panel.hidden) { event.preventDefault(); event.stopPropagation(); setOpen(false, true); }
  }, true);
  const previousInterface = updateInterface;
  updateInterface = function (...args) { const result = previousInterface(...args); refresh(); return result; };
  const manual = fn => function (...args) {
    if (typeof Lockstep !== "undefined" && Lockstep.ativo) return fn(...args);
    const previous = village.manualWorkOrder; village.manualWorkOrder = true;
    try { return fn(...args); } finally { village.manualWorkOrder = previous; }
  };
  Ganchos.camada(globalThis, "useMap", "trabalhadores-ui:ordem-manual", manual); // V103: gancho
  for (const key of Object.keys(panelActions)) panelActions[key] = manual(panelActions[key]);
  setOpen(false);
})();

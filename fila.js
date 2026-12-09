"use strict";
// V176 — Fila de produção ao lado da setinha dos controles.
// Cada quadradinho é algo sendo feito agora: aldeões no Centro, tropas nos quartéis,
// barcos no cais, a melhoria do Centro e as obras. Um toque leva a câmera até lá.
const FilaProducao = (() => {
  const MAX = 7;
  let raiz = null, ultimo = "", relogio = 0;

  function itens(v) {
    const lista = [], hall = v.hall;
    if (hall.upgrading) lista.push({ id: "up", icone: "hall", n: "N" + (hall.level + 1), p: hall.progress || 0, nome: "Centro subindo ao nível " + (hall.level + 1), alvo: "hall" });
    if (hall.queue > 0) lista.push({ id: "ald", icone: "person", n: hall.queue, p: Math.min(1, (hall.training || 0) / WORKER.time), nome: "Aldeões na fila: " + hall.queue, alvo: "hall", parado: v.populationBlocked });
    for (const b of v.buildings) {
      if (b.dead) continue;
      if (b.queue?.length && typeof SQUADS !== "undefined") {
        const sq = SQUADS[squadOrderKey(b.queue[0])]; if (!sq) continue;
        lista.push({ id: "sq" + b.id, icone: sq.symbol, n: b.queue.length, p: Math.min(1, (b.training || 0) / sq.time), nome: sq.name + " · " + b.queue.length + " na fila", alvo: b });
      }
      if (b.boatQueue > 0 && typeof FISHING_BOAT !== "undefined")
        lista.push({ id: "bt" + b.id, icone: "boat", n: b.boatQueue, p: Math.min(1, (b.boatTraining || 0) / FISHING_BOAT.time), nome: "Barcos na fila: " + b.boatQueue, alvo: b });
    }
    for (const b of v.buildings) {
      if (b.dead || b.done || lista.length >= MAX) continue;
      const ic = (typeof BUILDING_ICONS !== "undefined" && BUILDING_ICONS[b.kind]) || "hammer";
      lista.push({ id: "ob" + b.id, icone: ic, n: "", p: b.progress || 0, nome: (BUILDINGS[b.kind]?.name || "Obra") + " em obra", alvo: b, obra: true, parado: !b.started });
    }
    return lista.slice(0, MAX);
  }

  function ir(item) {
    if (item.alvo === "hall") { if (typeof centerHall === "function") centerHall(); return; }
    const b = item.alvo, sz = b.size || 2;
    if (typeof setSelection === "function") setSelection({ kind: "building", building: b });
    if (typeof view !== "undefined") view.centerOn(b.x + sz / 2, b.y + sz / 2);
  }

  function atualizar() {
    if (!raiz || typeof village === "undefined" || !village?.hall) return;
    const lista = itens(village);
    const chave = lista.map(i => i.id + ":" + i.n + ":" + i.icone + ":" + (i.parado ? 1 : 0)).join("|");
    if (chave !== ultimo) {
      ultimo = chave;
      raiz.innerHTML = lista.map((i, k) =>
        '<button type="button" role="listitem" class="fila-item' + (i.obra ? " obra" : "") + (i.parado ? " parado" : "") + '" data-k="' + k + '" title="' + i.nome + '" aria-label="' + i.nome + '">' +
        iconIn(i.icone) + (i.n !== "" ? '<b>' + i.n + '</b>' : "") + '<i style="--p:0"></i></button>').join("");
      raiz.hidden = !lista.length;
      raiz._lista = lista;
    } else raiz._lista = lista;
    const barras = raiz.querySelectorAll("i");
    lista.forEach((it, k) => { if (barras[k]) barras[k].style.setProperty("--p", Math.max(0, Math.min(1, it.p)).toFixed(3)); });
  }

  function iniciar() {
    raiz = document.getElementById("fila-producao"); if (!raiz) return;
    raiz.addEventListener("click", e => {
      const b = e.target.closest(".fila-item"); if (!b || !raiz._lista) return;
      const it = raiz._lista[+b.dataset.k]; if (it) ir(it);
    });
    const passo = () => { const t = performance.now(); if (t - relogio > 200) { relogio = t; try { atualizar(); } catch (err) { /* a fila nunca derruba o jogo */ } } requestAnimationFrame(passo); };
    requestAnimationFrame(passo);
  }

  if (typeof document !== "undefined" && typeof requestAnimationFrame === "function" && typeof innerWidth === "number") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
  }
  return { itens, atualizar };
})();

"use strict";
// V187: nome que não cabe na sua caixa vira letreiro (passa devagar e volta), em vez de passar por cima de outra coisa.
const Letreiro = (() => {
  const ALVOS = ".profession-label strong, .cmd-name, .sidebar .subject h2, .action>span:not(.right):not([data-icon]), .info-tile small, .mp-lista li, .troop-row strong, .gnome-buy>span:not(.right):not([data-icon])";
  function aplicar(el) {
    const ja = el.firstElementChild && el.firstElementChild.classList.contains("letreiro-txt") ? el.firstElementChild : null;
    if (ja) { // já é letreiro: confere se ainda precisa
      const sobra = ja.scrollWidth - el.clientWidth;
      if (sobra <= 2) { el.classList.remove("letreiro-on"); el.textContent = ja.textContent; }
      else ja.style.setProperty("--letreiro-dist", -sobra + "px");
      return;
    }
    if (el.children.length) return; // só textos simples
    const cs = getComputedStyle(el); if (cs.whiteSpace !== "nowrap" && !el.classList.contains("letreiro-on")) {
      // texto que quebraria linha: só vira letreiro se estiver vazando de lado
      if (el.scrollWidth <= el.clientWidth + 2) return;
    }
    if (el.scrollWidth <= el.clientWidth + 2) return;
    const texto = el.textContent; el.classList.add("letreiro-on");
    const s = document.createElement("span"); s.className = "letreiro-txt"; s.textContent = texto; el.textContent = ""; el.appendChild(s);
    const sobra = s.scrollWidth - el.clientWidth;
    s.style.setProperty("--letreiro-dist", -Math.max(0, sobra) + "px"); s.style.setProperty("--letreiro-tempo", Math.max(4, Math.min(12, sobra / 12 + 3)) + "s");
  }
  function varrer() { if (typeof document === "undefined") return; for (const el of document.querySelectorAll(ALVOS)) { if (el.offsetParent !== null) try { aplicar(el); } catch (e) { /* enfeite */ } } }
  if (typeof document !== "undefined" && typeof innerWidth === "number") setInterval(varrer, 700);
  return { varrer, aplicar };
})();

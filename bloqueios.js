"use strict";
// =========================================================
// Aldeia CC — V173: AVISOS DE BLOQUEIO (por que não dá para comprar)
// Antes: qualquer botão indisponível virava CADEADO, sem dizer o motivo. Jogadores achavam que
// era bug ("eu tinha recurso e não consegui comprar") — às vezes faltava nível, às vezes fila cheia...
// Agora:
// - CADEADO só quando falta NÍVEL DO CENTRO (ou o item ainda não existe nesta versão).
//   Com o nível certo, o botão mostra o ícone do que vai comprar, mesmo sem recurso.
// - Cada bloqueio ganha uma FAIXA COLORIDA embaixo do botão (sem mudar as cores do painel):
//     dourado  = Saldo insuficiente (falta ouro)        marrom = Sem material (madeira/pedra)
//     vermelho = Sem recurso (comida ou vários)        verde  = Sem ingredientes
//     roxo     = Suba o nível do Centro                cinza  = outro motivo (fila cheia, requisito)
// - Ao CLICAR num botão bloqueado: alarme + o botão treme + um CARIMBO bem legível em cima dele
//   com o motivo, e um aviso embaixo da tela com o detalhe ("Faltam 40 de madeira e 20 de ouro").
// =========================================================
const BLOQUEIOS = {
  cores: { saldo: ["#ffe27a", "#c98a12"], material: ["#d9a066", "#7a4a22"], recurso: ["#ff8a6a", "#b0281c"], ingrediente: ["#b7f07a", "#3f7a22"], nivel: ["#c9a0ff", "#5a2fb0"], outro: ["#c9d2d8", "#4f5d68"] },
  titulos: { saldo: "Saldo insuficiente", material: "Sem material", recurso: "Sem recurso", ingrediente: "Sem ingredientes", nivel: "Suba o nível do Centro", outro: "Indisponível" }
};

const Bloqueios = (() => {
  const nomeRes = k => (RESOURCE[k]?.name || k).toLowerCase();
  // o que falta de um custo (recursos do estoque)
  function falta(v, custo) {
    const out = [];
    for (const [k, n] of Object.entries(custo || {})) { const tem = Math.floor((v.stock[k] || 0) + .0001); if (tem < n) out.push([k, n - tem]); }
    return out;
  }
  const lista = itens => itens.map(([k, n]) => n + " de " + nomeRes(k)).join(itens.length > 2 ? ", " : " e ").replace(/, ([^,]*)$/, " e $1");
  function deRecursos(itens) {
    const tipos = new Set(itens.map(([k]) => k));
    const tipo = tipos.size === 1 && tipos.has("ouro") ? "saldo" : [...tipos].every(k => k === "madeira" || k === "pedra") ? "material" : "recurso";
    return { tipo, detalhe: "Falta" + (itens.length > 1 || itens[0][1] > 1 ? "m " : " ") + lista(itens) + "." };
  }
  const nivelDe = req => /n[ií]vel/i.test(req || "");
  // motivo do bloqueio de um botão (ou null se o botão está liberado / não é dos nossos)
  function motivo(btn) {
    if (typeof village === "undefined" || !village?.hall) return null;
    const v = village;
    // construir
    if (btn.dataset.build) {
      const item = typeof BUILD_MENU !== "undefined" ? BUILD_MENU.find(i => i.id === btn.dataset.build) : null;
      if (item?.locked) return { tipo: "nivel", titulo: "Em breve", detalhe: item.name + " ainda não está liberado nesta versão." };
      const req = v.buildRequirement(btn.dataset.build);
      if (req) return nivelDe(req) ? { tipo: "nivel", detalhe: req } : { tipo: "outro", titulo: "Falta um requisito", detalhe: req };
      const f = falta(v, v.buildingCost(btn.dataset.build)); return f.length ? deRecursos(f) : null;
    }
    // treinar tropa (quartel, cavalariça, santuário...)
    if (btn.dataset.squad) {
      const key = btn.dataset.squad, sq = SQUADS[key]; if (!sq) return null;
      const req = v.squadRequirement(key); if (req) return nivelDe(req) ? { tipo: "nivel", detalhe: req } : { tipo: "outro", titulo: "Falta um requisito", detalhe: req };
      const b = typeof selection !== "undefined" ? selection.building : null;
      if (b?.queue && typeof SQUAD_QUEUE !== "undefined" && b.queue.length >= SQUAD_QUEUE) return { tipo: "outro", titulo: "Fila cheia", detalhe: "A fila de treino está cheia (" + SQUAD_QUEUE + "). Espere uma tropa sair ou cancele uma." };
      const f = falta(v, sq.cost); if (f.length) return deRecursos(f);
      const ing = v.troopIngredientProblem?.(key); if (ing) return { tipo: "ingrediente", detalhe: ing };
      return null;
    }
    // Centro: treinar aldeão e melhorar
    if (btn.id === "action-train") {
      if (v.hall.queue >= QUEUE_LIMIT) return { tipo: "outro", titulo: "Fila cheia", detalhe: "A fila de aldeões está cheia (" + QUEUE_LIMIT + ")." };
      const f = falta(v, v.trainingCost()); return f.length ? deRecursos(f) : null;
    }
    if (btn.id === "action-upgrade") {
      const up = v.nextLevel; if (!up) return null;
      if (v.hall.queue) return { tipo: "outro", titulo: "Fila de treino", detalhe: "Esvazie a fila de treino de aldeões para melhorar o Centro." };
      const f = falta(v, up.cost); return f.length ? deRecursos(f) : null;
    }
    // poções do Santuário
    const pm = btn.id?.match(/^action-pot-buy-(.+)$/);
    if (pm && v.potionCraftProblem) {
      const p = v.potionCraftProblem(pm[1]); if (!p) return null;
      return /ingrediente/i.test(p) ? { tipo: "ingrediente", detalhe: p } : { tipo: "outro", titulo: "Falta um requisito", detalhe: p };
    }
    return null;
  }
  const NOSSOS = "button[data-build],button[data-squad],#action-train,#action-upgrade,button[id^='action-pot-buy-']";
  // marca cada botão com o motivo (faixa colorida) e cuida do cadeado
  function atualizar() {
    if (typeof document === "undefined" || !document.querySelectorAll) return;
    for (const btn of document.querySelectorAll(NOSSOS)) {
      const m = motivo(btn), tipo = m?.tipo || "";
      if ((btn.dataset.bloqueio || "") !== tipo) { if (tipo) btn.dataset.bloqueio = tipo; else delete btn.dataset.bloqueio; }
      // botões com "disabled" não recebem clique: viram aria-disabled para poder mostrar o motivo
      if (m && btn.disabled) { btn.disabled = false; btn.dataset.desabilitado = "1"; }
      if (m) { if (btn.getAttribute("aria-disabled") !== "true") btn.setAttribute("aria-disabled", "true"); }
      else if (btn.dataset.desabilitado) { delete btn.dataset.desabilitado; btn.setAttribute("aria-disabled", "false"); }
      if (m) { const t = (m.titulo || BLOQUEIOS.titulos[m.tipo]) + ": " + m.detalhe; if (btn.title !== t) btn.title = t; }
    }
  }
  // clique num bloqueado: alarme, tremida, carimbo e aviso
  function carimbar(btn, m) {
    const titulo = m.titulo || BLOQUEIOS.titulos[m.tipo];
    try { if (typeof sound !== "undefined") sound.ui("error"); } catch (e) { /* sem som */ }
    btn.querySelector(".bloq-carimbo")?.remove();
    const c = document.createElement("span"); c.className = "bloq-carimbo"; c.dataset.tipo = m.tipo; c.textContent = titulo;
    btn.appendChild(c);
    btn.classList.remove("bloq-treme"); void btn.offsetWidth; btn.classList.add("bloq-treme");
    clearTimeout(btn._bloqT); btn._bloqT = setTimeout(() => { c.remove(); btn.classList.remove("bloq-treme"); }, 2400);
    if (typeof showToast === "function") showToast(titulo + " — " + m.detalhe);
  }
  function clique(e) {
    const btn = e.target.closest?.(NOSSOS); if (!btn) return;
    const m = motivo(btn); if (!m) return;
    e.preventDefault(); e.stopImmediatePropagation();
    carimbar(btn, m);
  }
  function ligar() {
    if (typeof document === "undefined" || !document.addEventListener || typeof innerWidth !== "number") return;
    const css = document.createElement("style"); css.id = "bloqueios-css"; css.textContent = CSS_BLOQ; (document.head || document.body).appendChild(css);
    document.addEventListener("click", clique, true);
  }
  return { motivo, atualizar, ligar, falta };
})();

const CSS_BLOQ = (() => {
  const C = BLOQUEIOS.cores, faixa = Object.entries(C).map(([k, [a, b]]) =>
    `[data-bloqueio="${k}"]::after{background:linear-gradient(90deg,${a},${b})}.bloq-carimbo[data-tipo="${k}"]{background:linear-gradient(180deg,${a},${b})}`).join("\n");
  return `
/* V173: cadeado só para nível do Centro; nos demais bloqueios o ícone do item continua aparecendo */
.cmd[aria-disabled="true"]:not([data-bloqueio="nivel"]):not(.locked)>[data-icon],.action[aria-disabled="true"]:not([data-bloqueio="nivel"])>[data-icon]{display:revert!important}
.cmd[aria-disabled="true"]:not([data-bloqueio="nivel"]):not(.locked)>.card-padlock,.action[aria-disabled="true"]:not([data-bloqueio="nivel"])>.card-padlock{display:none!important}
.cmd[data-bloqueio]:not([data-bloqueio="nivel"])>[data-icon]{opacity:.8}
[data-bloqueio]{position:relative;overflow:visible}
[data-bloqueio]::after{content:"";position:absolute;left:3px;right:3px;bottom:2px;height:4px;border-radius:2px;pointer-events:none;box-shadow:0 0 0 1px rgba(0,0,0,.45)}
${faixa}
.bloq-carimbo{position:absolute;left:50%;top:50%;z-index:5;transform:translate(-50%,-50%) rotate(-7deg);max-width:150%;padding:5px 8px;border:2px solid #1a0e06;border-radius:4px;
 font:700 12px/1.15 "Alegreya Sans",system-ui,sans-serif;letter-spacing:.3px;text-transform:uppercase;text-align:center;color:#1a0e06;text-shadow:0 1px 0 rgba(255,255,255,.45);
 box-shadow:0 3px 0 rgba(0,0,0,.45),0 0 12px rgba(0,0,0,.35);white-space:normal;pointer-events:none;animation:bloqCarimbo .28s cubic-bezier(.2,1.8,.4,1) both}
.bloq-carimbo[data-tipo="nivel"],.bloq-carimbo[data-tipo="outro"]{color:#fff;text-shadow:0 1px 0 rgba(0,0,0,.6)}
.bloq-treme{animation:bloqTreme .35s ease}
@keyframes bloqCarimbo{from{transform:translate(-50%,-50%) rotate(-7deg) scale(2.2);opacity:0}to{transform:translate(-50%,-50%) rotate(-7deg) scale(1);opacity:1}}
@keyframes bloqTreme{20%{transform:translateX(-3px)}40%{transform:translateX(3px)}60%{transform:translateX(-2px)}80%{transform:translateX(2px)}}
@media (prefers-reduced-motion:reduce){.bloq-carimbo,.bloq-treme{animation:none}}`;
})();

if (typeof globalThis.updateInterface === "function") {
  Ganchos.camada(globalThis, "updateInterface", "bloqueios:motivos", ui => function (...args) { const out = ui(...args); Bloqueios.atualizar(); return out; });
}
Bloqueios.ligar();

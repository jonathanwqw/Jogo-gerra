"use strict";
// =========================================================
// Aldeia CC — V171: MENU INICIAL (pixel art em camadas)
// Camadas (sprites/menu/*-v171.png, testes/gerar-menu-v171*): céu, nuvens (andando), montanhas,
// fortaleza do Caldrogo, aldeia, mato da frente e logo — cada uma no seu lugar, para servir em
// qualquer tela (larga, quadrada ou de celular em pé). Por cima: fagulhas da fogueira e vaga-lumes.
// Botões: Continuar (se houver save desta versão) · Novo jogo · Configurações (Gráficos, Sons,
// Legendas, Dublagem) · Sair. Rodapé: versão e Estúdios Mercury.
// No jogo: botão "Menu" na barra de cima (Continuar jogando · Salvar · Configurações · Salvar e sair).
// O menu só aparece no jogo principal (história); os modos de teste abrem direto.
// =========================================================
const MenuInicial = (() => {
  const ARTE = n => "sprites/menu/" + n + "-v171.png";
  let raiz = null, aberto = false, noJogo = false, pausadoAntes = false, tela = "principal", fx = null, info = null;
  const $ = s => raiz?.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clique = () => { try { sound?.ui?.("click"); } catch (e) { /* sem som */ } };

  // ------------------------------------------------------------ montagem
  function montar() {
    if (raiz || typeof document === "undefined" || !document.body || typeof innerWidth !== "number") return;
    const css = document.createElement("style"); css.id = "menu-css"; css.textContent = CSS_MENU; (document.head || document.body).appendChild(css);
    raiz = document.createElement("div"); raiz.id = "menu-inicial"; raiz.hidden = true;   // só aparece quando abrir() raiz.setAttribute("role", "dialog"); raiz.setAttribute("aria-label", "Menu inicial");
    raiz.innerHTML = `
      <div class="mi-cena" aria-hidden="true">
        <div class="mi-l mi-ceu"></div><div class="mi-l mi-nuvens"></div><div class="mi-l mi-montanhas"></div>
        <div class="mi-l mi-fortaleza"></div><div class="mi-l mi-aldeia"></div><canvas class="mi-fx"></canvas><div class="mi-l mi-frente"></div>
      </div>
      <div class="mi-conteudo">
        <img class="mi-logo" src="${ARTE("logo")}" alt="Aldeia CC">
        <div class="mi-painel" id="mi-painel"></div>
        <aside class="mi-campeonato" aria-labelledby="mi-campeonato-titulo" hidden>
          <header><span class="mi-copa-escudo" aria-hidden="true">♜</span><div><p>Campeonato multiplayer</p><h2 id="mi-campeonato-titulo">Coroa de Aço</h2></div></header>
          <section class="mi-copa-dossie" aria-labelledby="mi-copa-dossie-titulo"><h3 id="mi-copa-dossie-titulo">Cardápio de prêmios</h3><div data-campeonato-agenda>Horário de Brasília</div></section>
          <div class="mi-campeonato-premio"><b>Como liberar os baús</b><p>As vitórias confirmadas somam na meta do mesmo horário durante os sete dias. Resgate casas e até um kit nos primeiros 2 minutos de uma partida futura.</p></div>
          <p class="mi-campeonato-conta" data-campeonato-conta></p>
          <button type="button" data-mi="campeonato-jogar">Jogar multiplayer</button>
        </aside>
      </div>
      <footer class="mi-rodape"><span>${esc(typeof VERSAO_JOGO !== "undefined" ? VERSAO_JOGO : "")}</span><span>·</span><span>Estúdios Mercury</span></footer>`;
    document.body.appendChild(raiz);
    raiz.addEventListener("click", e => { const b = e.target.closest("[data-mi]"); if (b && !b.disabled) { clique(); acao(b.dataset.mi, b); } });
    raiz.addEventListener("input", e => mudou(e.target)); raiz.addEventListener("change", e => mudou(e.target));
    addEventListener("resize", ajustar);
    globalThis.setInterval?.(atualizarCampeonato, 30_000);
    ajustar();
    // botão "Menu" na barra de cima do jogo
    // fica no topo da coluna de atalhos da esquerda (sempre visível)
    const coluna = document.getElementById("clean-shortcuts-left") || document.querySelector(".shortcuts");
    if (coluna && !document.getElementById("menu-jogo")) {
      const b = document.createElement("button"); b.id = "menu-jogo"; b.className = "map-button"; b.type = "button"; b.title = "Menu (salvar, configurações, sair)"; b.setAttribute("aria-label", "Menu");
      b.innerHTML = '<span class="mi-menu-ico" aria-hidden="true"><svg viewBox="0 0 16 16" shape-rendering="crispEdges"><path fill="#2a1608" d="M2 3h12v3H2zM2 7h12v3H2zM2 11h12v3H2z"/><path fill="#f2c14e" d="M3 4h10v1H3zM3 8h10v1H3zM3 12h10v1H3z"/></svg></span><span>Menu</span>';
      b.addEventListener("click", e => { e.stopPropagation(); abrir(true); });
      coluna.insertBefore(b, coluna.firstChild);
    }
  }
  // posiciona as camadas para o tamanho da tela (pixel art: escala pela altura)
  function ajustar() {
    if (!raiz) return;
    const W = innerWidth, H = innerHeight, s = H / 270;
    const coloca = (sel, w, h, opts = {}) => {
      const el = $(sel); if (!el) return; const k = opts.k || s;
      el.style.height = Math.round(h * k) + "px";
      el.style.backgroundSize = Math.round(w * k) + "px " + Math.round(h * k) + "px";
      if (opts.y != null) el.style.top = Math.round(opts.y * s) + "px";
    };
    coloca(".mi-nuvens", 480, 90, { y: 34 });
    coloca(".mi-montanhas", 480, 150);
    coloca(".mi-frente", 480, 70);
    // aldeia (esquerda) e fortaleza (direita): em tela estreita encolhem para caber as duas
    const kk = Math.min(s, W / 300);
    for (const [sel, h] of [[".mi-aldeia", 130], [".mi-fortaleza", 170]]) { const el = $(sel); el.style.height = Math.round(h * kk) + "px"; el.style.width = Math.round(480 * kk) + "px"; el.style.backgroundSize = "100% 100%"; }
    const ld = $(".mi-logo"); if (ld) ld.style.width = Math.round(Math.min(W * .86, 200 * Math.min(s, W / 230) * .95)) + "px";
    const c = $(".mi-fx"); if (c) { c.width = Math.ceil(W / Math.max(1, Math.floor(s))); c.height = Math.ceil(H / Math.max(1, Math.floor(s))); c.dataset.k = Math.max(1, Math.floor(s)); }
  }

  // ------------------------------------------------------------ telas
  function botao(id, texto, extra = "") { return `<button type="button" class="mi-b" data-mi="${id}" ${extra}>${texto}</button>`; }
  function driveMarkup() {
    if (typeof DriveJogador === "undefined" || !DriveJogador.status || DriveJogador.etapaEntrada !== "pronto") return "";
    return `<p class="mi-nota" role="status">${esc(DriveJogador.status)}</p>`;
  }
  globalThis.addEventListener?.("aldeia-drive-status", () => {
    if (aberto && tela === "login") {
      if (["pronto", "indisponivel"].includes(DriveJogador.etapaEntrada)) tela = "principal";
      render(); return;
    }
    const caixa = $("#mi-drive");
    if (caixa) caixa.innerHTML = driveMarkup();
  });
  globalThis.addEventListener?.("aldeia-drive-restaurado", () => {
    if ($("#mi-drive") && !noJogo && tela === "principal") render();
  });
  let agenda = null, atualizandoAgenda = false;
  const diaDaRodada = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "long" });
  function atualizarCampeonato() {
    const card = $(".mi-campeonato");
    if (!card || card.hidden) return;
    const pacote = agenda?.rodadas || [];
    const catalogo = agenda?.kits || {};
    const agora = agenda ? agenda.agora + Date.now() - agenda.recebida : Date.now();
    const recibo = typeof DriveJogador !== "undefined" ? DriveJogador.reciboRanking : null;
    const premio = recibo?.premio;
    const edicao = agenda?.edicao;
    const titulo = edicao ? diaDaRodada.format(edicao.inicio) + " a " + diaDaRodada.format(edicao.ultimoDia) + " · Brasília · " + edicao.dias + " dias"
      : "Horário de Brasília · Rodadas diárias";
    $("[data-campeonato-agenda]").innerHTML = `<p>${esc(titulo)}</p>` + (pacote.length
      ? `<ul>${pacote.map(r => {
        const ativa = agora >= r.inicio && agora < r.fim;
        const estado = ativa ? "Em andamento" : agora >= r.fim ? "Encerrada" : diaDaRodada.format(r.inicio);
        const vitorias = Number(premio?.vitorias?.[r.id]) || 0;
        const atingida = (m, i) => vitorias >= m.vitorias || i === 0 && premio?.rodadas?.includes(r.id);
        const proxima = r.metas.findIndex((m, i) => !atingida(m, i));
        const metas = r.metas.map((m, i) => {
          const concluida = atingida(m, i);
          const progresso = concluida ? m.vitorias : Math.min(vitorias, m.vitorias);
          const kit = catalogo[m.kit];
          return `<li class="${concluida ? "concluida" : i === proxima ? "proxima" : ""}">
            <div class="mi-premio-meta"><b>${i ? "Bônus" : "Meta"} ${progresso}/${Number(m.vitorias)}${concluida ? " ✓" : ""}</b><small>vitórias</small></div>
            <div class="mi-premio-conteudo"><strong>${esc(kit?.nome || "Construção")}</strong>
              <span class="mi-premio-itens"><span>▦ ${Number(m.casas)} casas</span>${kit ? `<span>${esc(kit.texto)}</span>` : ""}</span>
            </div></li>`;
        }).join("");
        const alvo = r.metas[proxima]?.vitorias;
        const falta = alvo ? Math.max(1, alvo - vitorias) : 0;
        const resumo = !alvo ? "Todas as metas concluídas" : agora >= r.fim ? "Rodada encerrada" :
          falta === 1 ? "Falta 1 vitória para o próximo baú" : "Faltam " + falta + " vitórias para o próximo baú";
        return `<li class="mi-copa-rodada${ativa ? " ativa" : ""}"><div class="mi-rodada-horario"><b><time>${Number(r.hora)}h</time><span>–${Number(r.hora) + 1}h</span></b><small>${estado}</small></div><div class="mi-copa-progresso"><p>${resumo}</p><ul class="mi-copa-metas">${metas}</ul></div></li>`;
      }).join("")}</ul>`
      : "<p>Carregando horários e metas…</p>");
    const saldo = Math.max(0, premio?.casas ?? ((premio?.rodadas?.length || 0) * 2 - (premio?.usadas || 0) + (premio?.estornos || 0)));
    const quantosKits = Object.values(premio?.kits || {}).reduce((total, n) => total + (Number.isSafeInteger(n) ? n : 0), 0);
    $("[data-campeonato-conta]").textContent = typeof DriveJogador !== "undefined" && DriveJogador.ticketRanking
      ? "Seu baú · " + saldo + (saldo === 1 ? " casa" : " casas") + " · " + quantosKits + (quantosKits === 1 ? " kit" : " kits") + ". Resgate nos primeiros 2 minutos."
      : "Entre com Google para disputar troféus e guardar seus baús.";
    if (!atualizandoAgenda && typeof fetch === "function" && (!agenda || Date.now() - agenda.recebida >= 60_000)) {
      atualizandoAgenda = true;
      fetch("/campeonato", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(dados => {
        agenda = { ...dados, recebida: Date.now() };
        atualizarCampeonato();
      }).catch(() => {}).finally(() => { atualizandoAgenda = false; });
    }
  }
  function mostrarCampeonato(visivel) {
    const bloco = $(".mi-campeonato");
    if (!bloco) return;
    bloco.hidden = !visivel;
    raiz.classList.toggle("mi-com-campeonato", visivel);
    if (visivel) atualizarCampeonato();
  }
  globalThis.addEventListener?.("aldeia-ranking-vinculado", atualizarCampeonato);
  async function render() {
    const p = $("#mi-painel"); if (!p) return;
    mostrarCampeonato(tela === "principal" && !noJogo);
    p.classList?.remove("mp-painel"); raiz.classList?.remove("mi-multijogador");
    if (tela === "login") {
      const etapa = DriveJogador.etapaEntrada;
      const erro = etapa === "erro";
      const aguarde = etapa === "carregando" || etapa === "entrando";
      p.innerHTML = `<section class="mi-login" aria-labelledby="mi-login-titulo">
        <h1 id="mi-login-titulo">Entre na sua aldeia</h1>
        <p>Use sua conta Google para recuperar seu progresso e guardar seus troféus.</p>
        <p class="mi-login-status" role="status"${etapa === "pedir" ? " hidden" : ""}>${esc(DriveJogador.status || "Verificando sua sessão…")}</p>
        ${botao("login-google", erro ? "Tentar com Google novamente" : "Continuar com Google", aguarde ? "disabled" : "autofocus")}
        ${erro ? '<button type="button" class="mi-login-sem-conta" data-mi="login-sem-conta">Continuar sem Google</button>' : ""}
      </section>`;
    } else if (tela === "principal") {
      if (!noJogo) info = typeof Salvar !== "undefined" ? await Salvar.info() : null;
      const compativel = info && info.compativel !== false;
      const avisoVersao = info && !compativel ? `<p class="mi-aviso" role="status">Há uma partida salva da versão <b>${esc(info.versao || "desconhecida")}</b>. Ela não pode ser continuada nesta versão (<b>${esc(info.versaoAtual || VERSAO_JOGO)}</b>). O save foi preservado.</p>` : "";
      const resumo = compativel ? `<small class="mi-info">${esc(new Date(info.quando).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }))} · ${Math.floor(info.tempo / 60)} min de jogo${info.objetivo ? "<br>" + esc(info.objetivo) : ""}</small>` : "";
      const online = Boolean(globalThis.salaAtual);
      const tempos = typeof Multijogador !== "undefined" ? Multijogador.caixasTempo?.() || "" : "";
      p.innerHTML = (!noJogo ? `<div id="mi-drive">${driveMarkup()}</div>` : "") + tempos + (noJogo
        ? botao("voltar-jogo", "Continuar jogando", "autofocus") + (online ? "" : botao("salvar", "Salvar agora")) + botao("config", "Configurações") + botao("salvar-sair", "Salvar e voltar ao menu")
        : avisoVersao + (compativel ? botao("continuar", "Continuar" + resumo, "autofocus") : "") + botao("novo", "Novo jogo", compativel ? "" : "autofocus") + (typeof Multijogador !== "undefined" ? botao("mp", "⚔️ Multijogador") : "") + botao("config", "Configurações") + botao("sair", "Sair") +
          ((typeof Salvar === "undefined" || !(await Salvar.disponivel())) ? '<p class="mi-aviso">Este navegador não deixa salvar a partida (aba anônima ou página incorporada). Dá para jogar, mas o progresso não fica guardado.</p>' : ""));
    } else if (tela === "novo") {
      p.innerHTML = `<p class="mi-texto">Começar uma partida nova? <b>O save anterior será preservado em arquivo quando a nova partida for salva.</b></p>` + botao("novo-sim", "Sim, começar do zero") + botao("principal", "Voltar");
    } else if (tela === "sair") {
      p.innerHTML = `<p class="mi-texto">Obrigado por jogar!<br>Pode fechar esta aba quando quiser.</p>` + botao("principal", "Voltar ao menu");
    } else if (tela.startsWith("config")) {
      const aba = tela.split(":")[1] || "graficos";
      const abas = [["graficos", "Gráficos"], ["sons", "Sons"], ["legendas", "Legendas"], ["dublagem", "Dublagem"]];
      const ck = (id, txt, on) => `<label class="mi-ck"><input type="checkbox" data-alvo="${id}" ${on ? "checked" : ""}><span>${txt}</span></label>`;
      const sl = (id, txt) => { const el = document.getElementById(id); return `<label class="mi-sl"><span>${txt}</span><input type="range" min="0" max="100" data-alvo="${id}" value="${el ? el.value : 80}"><b>${el ? el.value : 80}</b></label>`; };
      const marcado = id => Boolean(document.getElementById(id)?.checked);
      let corpo = "";
      if (aba === "graficos") corpo = ck("perf-grid", "Grade de pixels no mapa", marcado("perf-grid")) + ck("clean-minimap", "Mostrar minimapa", marcado("clean-minimap")) + ck("perf-30", "Limitar a 30 FPS (esquenta menos)", marcado("perf-30")) + ck("perf-meter-on", "Mostrar medidor de FPS", marcado("perf-meter-on")) + ck("perf-gpu", "Chão pela placa de vídeo (experimental; recarrega)", marcado("perf-gpu"));
      if (aba === "sons") corpo = sl("snd-master", "Volume geral") + sl("snd-sfx", "Efeitos") + sl("snd-amb", "Ambiente") + sl("snd-rei-vol", "Vozes") + ck("snd-muted", "Sem som", marcado("snd-muted"));
      if (aba === "legendas") corpo = ck("@legendas", "Mostrar legendas das falas", AJUSTES.legendas) + `<p class="mi-nota">As legendas aparecem embaixo quando a Mão do Rei e os personagens falam.</p>`;
      if (aba === "dublagem") corpo = ck("@dublagem", "Vozes gravadas (dublagem)", AJUSTES.dublagem) + ck("snd-rei", "Conselhos da Mão do Rei", marcado("snd-rei")) + `<p class="mi-nota">Sem dublagem, as falas aparecem só escritas.</p>`;
      p.innerHTML = `<div class="mi-abas" role="tablist">${abas.map(([k, t]) => `<button type="button" role="tab" aria-selected="${k === aba}" class="mi-aba" data-mi="config:${k}">${t}</button>`).join("")}</div><div class="mi-cfg">${corpo}</div>` + botao("principal", "Voltar");
    }
    p.querySelector("[autofocus]")?.focus?.();
  }
  // espelha os controles do menu nos do jogo (painel de som/tela/desempenho)
  function mudou(el) {
    const alvo = el?.dataset?.alvo; if (!alvo) return;
    if (alvo === "@legendas" || alvo === "@dublagem") { AJUSTES[alvo.slice(1)] = el.checked; AJUSTES.salvar(); return; }
    const orig = document.getElementById(alvo); if (!orig) return;
    if (el.type === "range") { orig.value = el.value; const b = el.parentNode.querySelector("b"); if (b) b.textContent = el.value; orig.dispatchEvent(new Event("input", { bubbles: true })); orig.dispatchEvent(new Event("change", { bubbles: true })); }
    else if (orig.checked !== el.checked) { orig.checked = el.checked; orig.dispatchEvent(new Event("change", { bubbles: true })); orig.dispatchEvent(new Event("input", { bubbles: true })); }
  }
  async function acao(id) {
    if (tela === "login") {
      if (id === "login-google") return DriveJogador.entrar();
      if (id === "login-sem-conta" && DriveJogador.etapaEntrada === "erro") { tela = "principal"; return render(); }
      return;
    }
    if (id === "mp" || id === "campeonato-jogar" || id.startsWith("mp-")) {
      mostrarCampeonato(false);
      return Multijogador.acao(id === "campeonato-jogar" ? "mp" : id, $("#mi-painel"));
    } // V179: saguão PvP
    if (id.startsWith("config")) { tela = id === "config" ? "config:graficos" : id; return render(); }
    if (id === "principal") { tela = "principal"; return render(); }
    if (id === "novo") { if (info) { tela = "novo"; return render(); } if (typeof Salvar !== "undefined") Salvar.novaPartida(); fechar(); if (typeof mostrarTutorialColeta === "function") mostrarTutorialColeta(); return; }
    if (id === "novo-sim") { if (typeof Salvar !== "undefined") Salvar.novaPartida(); info = null; fechar(); if (typeof mostrarTutorialColeta === "function") mostrarTutorialColeta(); return; }
    if (id === "continuar") {
      if (info?.compativel === false) { tela = "principal"; return render(); }
      const p = $("#mi-painel"); if (p) p.innerHTML = '<p class="mi-texto">Carregando…</p>';
      try { const m = await Salvar.carregar(); if (!m) { tela = "principal"; info = null; return render(); } } catch (e) { console.error(e); if (p) p.innerHTML = '<p class="mi-texto">Não deu para carregar este save.</p>' + botao("principal", "Voltar"); return; }
      return fechar();
    }
    if (id === "sair") { try { window.close(); } catch (e) { /* abas abertas pelo usuário não fecham */ } tela = "sair"; return render(); }
    if (id === "voltar-jogo") return fechar();
    if (id === "salvar") { const m = await Salvar.salvar("manual"); avisar(m ? "Jogo salvo" : "Não foi possível salvar"); return fechar(); }
    if (id === "salvar-sair") {
      const partida = globalThis.salaAtual;
      if (partida) {
        if (!confirm("Deseja sair e abandonar a partida online? Você não poderá voltar a esta partida.")) return;
        const painel = $("#mi-painel");
        if (painel) painel.innerHTML = '<p class="mi-texto" role="status">Saindo da partida…</p>';
        if (await partida.abandonar()) {
          partida.fechar();
          return location.assign(location.pathname);
        }
        if (painel) painel.innerHTML = '<p class="mi-texto">O servidor ainda não confirmou a saída.</p>' +
          botao("salvar-sair", "Tentar sair novamente") + botao("voltar-jogo", "Voltar ao jogo");
        return;
      }
      const p = $("#mi-painel"); if (p) p.innerHTML = '<p class="mi-texto">Salvando…</p>';
      const m = await Salvar.salvar("menu");
      if (m) {
        if (typeof DriveJogador !== "undefined" && DriveJogador.ativo) await DriveJogador.sincronizar();
        return location.reload();
      }
      if (p) p.innerHTML = '<p class="mi-texto">Não foi possível salvar neste navegador.<br>Se voltar ao menu agora, a partida se perde.</p>' + botao("voltar-jogo", "Voltar ao jogo") + botao("sair-sem-salvar", "Voltar ao menu sem salvar");
      return;
    }
    if (id === "sair-sem-salvar") return location.reload();
  }

  // ------------------------------------------------------------ abrir / fechar
  function abrir(dentroDoJogo = false) {
    montar(); if (!raiz) return;
    noJogo = dentroDoJogo; aberto = true;
    const partidaOnline = typeof Rede !== "undefined" && Rede.salaDaURL?.();
    const pedirLogin = !noJogo && !partidaOnline && typeof DriveJogador !== "undefined" &&
      !["pronto", "indisponivel"].includes(DriveJogador.etapaEntrada);
    tela = pedirLogin ? "login" : "principal";
    raiz.classList.toggle("mi-no-jogo", noJogo); raiz.hidden = false;
    if (typeof paused !== "undefined") { pausadoAntes = paused; paused = true; }
    if (typeof gameClock !== "undefined") gameClock.reset(performance.now());
    render(); iniciarFx();
  }
  function fechar() {
    if (!raiz) return;
    aberto = false; raiz.classList.add("mi-sai");
    setTimeout(() => { raiz.hidden = true; raiz.classList.remove("mi-sai"); pararFx(); }, 350);
    if (typeof paused !== "undefined") paused = noJogo ? pausadoAntes : false;
    if (typeof gameClock !== "undefined") gameClock.reset(performance.now());
    try { if (typeof sound !== "undefined") sound.unlock?.(); } catch (e) { /* ok */ }
  }
  function avisar(txt) {
    if (typeof document === "undefined") return;
    let a = document.getElementById("mi-salvo");
    if (!a) { a = document.createElement("div"); a.id = "mi-salvo"; a.setAttribute("role", "status"); document.body.appendChild(a); }
    a.textContent = "💾 " + txt; a.classList.add("on"); clearTimeout(a._t); a._t = setTimeout(() => a.classList.remove("on"), 2200);
  }

  // ------------------------------------------------------------ efeitos (fagulhas e vaga-lumes)
  function iniciarFx() {
    if (fx) return;
    const c = $(".mi-fx"), g = c?.getContext("2d"); if (!g) return;
    const parts = [];
    let ult = performance.now();
    const reduzir = matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const passo = agora => {
      if (!fx) return;
      const dt = Math.min(.05, (agora - ult) / 1000); ult = agora;
      const W = c.width, H = c.height, k = H / 270;
      g.clearRect(0, 0, W, H);
      if (!reduzir) {
        // fagulhas da fogueira da aldeia e do fogo da fortaleza
        // posição na tela das camadas (mesma conta do ajustar): canvas = tela / K
        const K = +c.dataset.k || 1, SW = W * K, SH = H * K, kk = Math.min(SH / 270, SW / 300);
        if (parts.length < 120 && Math.random() < dt * 30) {
          const daAldeia = Math.random() < .6;
          const x = daAldeia ? 152 * kk / K : (SW - (480 - 395) * kk) / K, y = daAldeia ? (SH - (130 - 70) * kk) / K : (SH - (170 - 72) * kk) / K;
          parts.push({ x: x + (Math.random() - .5) * 6, y, vx: (Math.random() - .5) * 8, vy: -12 - Math.random() * 18, vida: 0, dur: 1.5 + Math.random() * 2, cor: Math.random() < .5 ? "#ffcf5a" : "#ff7a2a", tipo: "f" });
        }
        if (parts.filter(p => p.tipo === "v").length < 14 && Math.random() < dt * 2) parts.push({ x: Math.random() * W, y: H * (.6 + Math.random() * .3), vx: 0, vy: 0, vida: 0, dur: 4 + Math.random() * 4, cor: "#d8ff7a", tipo: "v", fase: Math.random() * 6 });
        for (const p of parts) {
          p.vida += dt;
          if (p.tipo === "f") { p.x += (p.vx + Math.sin(p.vida * 4) * 4) * dt; p.y += p.vy * dt; }
          else { p.x += Math.sin(p.vida * 1.3 + p.fase) * 6 * dt; p.y += Math.cos(p.vida * 1.1 + p.fase) * 4 * dt; }
          const a = p.tipo === "f" ? 1 - p.vida / p.dur : Math.max(0, Math.sin(p.vida / p.dur * Math.PI)) * (.5 + .5 * Math.sin(p.vida * 6 + p.fase));
          g.globalAlpha = Math.max(0, a); g.fillStyle = p.cor; g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
          if (p.tipo === "v") { g.globalAlpha = Math.max(0, a) * .3; g.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 3, 3); }
        }
        for (let i = parts.length - 1; i >= 0; i--) if (parts[i].vida > parts[i].dur) parts.splice(i, 1);
        g.globalAlpha = 1;
      }
      fx = requestAnimationFrame(passo);
    };
    fx = requestAnimationFrame(passo);
  }
  function pararFx() { if (fx) cancelAnimationFrame(fx); fx = null; }

  return { montar, abrir, fechar, avisar, get aberto() { return aberto; } };
})();

const CSS_MENU = `
#menu-inicial{position:fixed;inset:0;z-index:5000;overflow:hidden;background:#120a24;color:#f6e7c4;font-family:"Alegreya Sans",system-ui,sans-serif;opacity:1;transition:opacity .35s}
#menu-inicial[hidden]{display:none}
#menu-inicial.mi-sai{opacity:0}
#menu-inicial.mi-no-jogo{background:rgba(10,6,18,.72)}
#menu-inicial.mi-no-jogo .mi-cena{display:none}
.mi-cena{position:absolute;inset:0}
.mi-l{position:absolute;left:0;right:0;image-rendering:pixelated;background-repeat:repeat-x}
.mi-ceu{inset:0;background:url(sprites/menu/ceu-v171.png) center bottom/cover no-repeat}
.mi-nuvens{background-image:url(sprites/menu/nuvens-v171.png);animation:miNuvens 90s linear infinite}
.mi-montanhas{bottom:0;background-image:url(sprites/menu/montanhas-v171.png);background-position:center bottom}
.mi-fortaleza{bottom:0;left:auto;right:0;background-image:url(sprites/menu/fortaleza-v171.png);background-repeat:no-repeat}
.mi-aldeia{bottom:0;background-image:url(sprites/menu/aldeia-v171.png);background-repeat:no-repeat}
.mi-frente{bottom:0;background-image:url(sprites/menu/frente-v171.png);background-position:center bottom}
.mi-fx{position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated;pointer-events:none}
@keyframes miNuvens{from{background-position:0 0}to{background-position:-2400px 0}}
.mi-conteudo{position:relative;z-index:2;height:100%;display:flex;flex-direction:column;align-items:center;padding:max(18px,5vh) 16px 64px;gap:clamp(10px,3vh,28px);overflow:auto}
.mi-logo{image-rendering:pixelated;max-width:92vw;filter:drop-shadow(0 6px 0 rgba(0,0,0,.35));animation:miLogo 3.5s ease-in-out infinite}
@keyframes miLogo{50%{transform:translateY(-4px)}}
.mi-painel{display:grid;gap:10px;width:min(360px,90vw)}
.mi-b{font:20px/1.1 "Tiny5",monospace;letter-spacing:1px;color:#2a1608;min-height:48px;padding:10px 16px;border:3px solid #2a1608;border-radius:4px;cursor:pointer;
 background:linear-gradient(180deg,#ffe08a,#e2a033 60%,#b8741e);box-shadow:inset 0 2px 0 #fff3b0,inset 0 -3px 0 #8a4a12,0 4px 0 #1a0c04;text-align:center}
.mi-b:hover,.mi-b:focus-visible{background:linear-gradient(180deg,#fff0b0,#f2b84a 60%,#c9842a);outline:none;transform:translateY(-1px)}
.mi-b:focus-visible{box-shadow:inset 0 2px 0 #fff3b0,inset 0 -3px 0 #8a4a12,0 4px 0 #1a0c04,0 0 0 3px #fff}
.mi-b:active{transform:translateY(2px);box-shadow:inset 0 2px 0 #fff3b0,inset 0 -3px 0 #8a4a12,0 1px 0 #1a0c04}
.mi-info{display:block;margin-top:5px;font:13px/1.25 "Alegreya Sans",system-ui;letter-spacing:0;color:#5a3414}
.mi-texto,.mi-aviso{margin:0;padding:12px 14px;background:rgba(20,12,28,.82);border:2px solid #6b5332;border-radius:4px;text-align:center;font-size:17px;line-height:1.4}
.mi-aviso{font-size:13px;color:#e8c890}
.mi-abas{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px}
.mi-aba{font:13px "Tiny5",monospace;min-height:40px;padding:6px 2px;color:#f6e7c4;background:#2b2036;border:2px solid #6b5332;border-bottom:0;border-radius:4px 4px 0 0;cursor:pointer}
.mi-aba[aria-selected=true]{background:#3e2c22;color:#ffd977}
.mi-cfg{display:grid;gap:10px;padding:14px;background:rgba(30,20,16,.92);border:2px solid #6b5332;border-radius:0 0 4px 4px}
.mi-ck,.mi-sl{display:flex;align-items:center;gap:10px;min-height:36px;font-size:16px}
.mi-ck input{width:22px;height:22px;accent-color:#e2a033}
.mi-sl span{flex:0 0 110px}.mi-sl input{flex:1;accent-color:#e2a033}.mi-sl b{width:34px;text-align:right;font:13px "Tiny5",monospace}
.mi-nota{margin:0;font-size:13px;color:#c9b98f}
.mi-login{display:grid;gap:12px;padding:clamp(16px,4vw,28px);border:1px solid #737982;border-radius:12px;background:linear-gradient(155deg,#292e36,#14171b);box-shadow:0 12px 32px #0009;text-align:center;color:#f3f4f6}
.mi-login h1{margin:0;font:700 clamp(19px,5vw,24px)/1.2 Cinzel,serif}
.mi-login p{margin:0;line-height:1.35;color:#d7dbe0}
.mi-login .mi-b{font:700 16px/1.3 "Alegreya Sans",system-ui,sans-serif;letter-spacing:0}
.mi-login .mi-b:disabled{cursor:wait;opacity:.65;transform:none}
.mi-login-sem-conta{justify-self:center;min-height:44px;padding:4px 12px;border:0;background:transparent;color:#e0e4ec;text-decoration:underline;cursor:pointer}
.mi-rodape{position:absolute;left:0;right:0;bottom:10px;z-index:3;display:flex;justify-content:center;gap:8px;font:12px "Tiny5",monospace;letter-spacing:1px;color:#f6e7c4;text-shadow:1px 1px 0 #000;opacity:.85}
#mi-salvo{position:fixed;right:14px;bottom:14px;z-index:4000;padding:8px 12px;background:#2b2036;color:#ffe9a8;border:2px solid #e7b04a;border-radius:4px;font:13px "Tiny5",monospace;opacity:0;transform:translateY(8px);transition:.3s;pointer-events:none}
#mi-salvo.on{opacity:1;transform:none}
#menu-jogo .mi-menu-ico{display:block;width:26px;height:26px;margin:auto}#menu-jogo .mi-menu-ico svg{width:100%;height:100%;display:block}
@media (prefers-reduced-motion:reduce){.mi-nuvens,.mi-logo{animation:none}}
`;

// abre na partida principal (história); os modos de teste vão direto para o jogo
if (typeof window !== "undefined" && typeof innerWidth === "number" && typeof document !== "undefined" && typeof village !== "undefined" && village?.hall) {
  MenuInicial.montar();
  if (typeof Salvar !== "undefined") Salvar.avisar = t => MenuInicial.avisar(t);
  const teste = (typeof MODO_JORNADA !== "undefined" && !MODO_JORNADA) || (typeof location !== "undefined" && /[?&]teste\b|[?&]sem-menu\b/.test(location.search));
  if (!teste) MenuInicial.abrir(false);
}

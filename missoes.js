"use strict";
// =========================================================
// Aldeia CC — V168: MISSÕES CONTRA O CALDROGO
// Sempre 4 missões ativas no painel "Missões" (botão do pergaminho, na barra da esquerda).
// - Cada missão tem 10 minutos de jogo. Se o prazo acaba, ela é trocada por outra.
// - Tipos: abater soldados do Caldrogo, derrubar construções dele, coletar recursos,
//   treinar tropas, treinar tropas mágicas, usar poções (qualquer uma ou uma específica).
// - As metas sobem a cada missão cumprida do mesmo tipo (5 → 10 → 15 → 25 → 40 → 60 …).
// - Prêmio: recursos e, principalmente, ingredientes do Comandante (às vezes uma poção).
// - Missão cumprida: animação de prêmio no meio da tela (baú, raios de luz, itens subindo).
// - Só aparecem missões possíveis agora: lutar só quando o Caldrogo está no jogo;
//   tropas mágicas e poções só quando o Santuário/ingredientes estão liberados.
// =========================================================
const MISSOES = {
  vagas: 4,
  prazo: 600,                 // 10 minutos de jogo
  primeiraDepois: 0,          // segundos de partida antes das primeiras missões
  metas: {
    matar: [5, 10, 15, 25, 40, 60, 90, 130, 180],
    destruir: [1, 2, 3, 5, 8, 12],
    coletar: { ouro: [100, 200, 350, 600, 900, 1400, 2000], madeira: [200, 400, 700, 1100, 1700, 2500], comida: [200, 400, 700, 1100, 1700, 2500], pedra: [100, 200, 350, 600, 900, 1400] },
    treinar: [5, 10, 15, 25, 40, 60],
    magica: [1, 2, 3, 5, 8],
    pocoes: [1, 3, 6, 10, 15, 22],
    pocao: [1, 2, 4, 6, 9]
  },
  // valor-base do prêmio de cada tipo (sobe com o nível)
  valor: { matar: 70, destruir: 90, coletar: 45, treinar: 55, magica: 110, pocoes: 75, pocao: 65 }
};

const Missoes = (() => {
  const ING = ["casca", "ervas", "poOuro", "fungo"];
  const ING_ICONE = { casca: "ingCasca", ervas: "ingErvas", poOuro: "ingOuro", fungo: "ingFungo" };
  const MAGICAS = ["raiozeiros", "geleiros", "druidas", "aguadeiros", "lancachamas", "compressores"];
  const nomeRes = k => (RESOURCE[k]?.name || k);
  const nomeIng = k => (ALQUIMIA?.materiais?.[k]?.nome || k);
  const rnd = a => a[Math.floor(Math.random() * a.length)];
  function sortearSemRepetir(opcoes, n) {
    const restantes = [...opcoes], sorteadas = [];
    for (let i = 0; i < n && restantes.length; i++) {
      const indice = Math.floor(Math.random() * restantes.length);
      sorteadas.push(restantes.splice(indice, 1)[0]);
    }
    return sorteadas;
  }

  // ------------------------------------------------------------ estado (fica na própria vila)
  function estado(v) {
    if (!v.missoes) v.missoes = { ativas: [], nivel: {}, seq: 0, feitas: 0, trocadas: 0, fila: [], vistas: new Set() };
    return v.missoes;
  }
  // V181: o inimigo de cada vila (no PvP a vila de lá também tem missões, contra a de cá)
  const MP = () => typeof Lockstep !== "undefined" && Lockstep.ativo;
  const avisosPvP = new WeakMap();
  function avisoPvP(v, mensagem) {
    if (typeof village !== "undefined" && v === village) avisosPvP.set(v, mensagem);
  }
  const inimigo = v => v.opponent || v.rival;
  const timeInimigo = v => inimigo(v)?.team || "rival";
  const nomeInimigo = () => MP() ? "do adversário" : "do Caldrogo";
  const rivalAtivo = v => Boolean(inimigo(v)?.hall && !inimigo(v).hall.dead);
  const temSantuario = v => typeof v.hasSanctuary === "function" && v.hasSanctuary();
  const liberada = v => typeof alquimiaLiberada === "function" && alquimiaLiberada(v);
  const temPredio = (v, kind) => v.buildings.some(b => b.kind === kind && b.done && !b.dead);
  // um nome no plural/singular simples para tropas
  function nomeTropa(key, n) {
    const s = SQUADS[key], u = UNIT_TYPES[s.unit];
    if (MAGICAS.includes(key)) return n === 1 ? "esquadrão de " + s.name : "esquadrões de " + s.name;
    const base = (u?.name || s.short).toLowerCase();
    return n === 1 ? base : (s.short || base).toLowerCase();
  }

  // ------------------------------------------------------------ catálogo de missões possíveis
  function candidatas(v) {
    const out = [];
    const nivel = k => estado(v).nivel[k] || 0;
    const meta = (lista, k) => lista[Math.min(nivel(k), lista.length - 1)];
    if (rivalAtivo(v)) {
      out.push({ tipo: "matar", chave: "matar", meta: meta(MISSOES.metas.matar, "matar"), icone: "sword", texto: n => "Abata " + n + " soldados " + nomeInimigo(), peso: 3 });
      if (inimigo(v).buildings?.some(b => !b.dead && !b.isHall)) out.push({ tipo: "destruir", chave: "destruir", meta: meta(MISSOES.metas.destruir, "destruir"), icone: "hammer", texto: n => n === 1 ? "Derrube 1 construção " + nomeInimigo() : "Derrube " + n + " construções " + nomeInimigo(), peso: 1.5 });
    }
    for (const r of Object.keys(MISSOES.metas.coletar)) {
      const k = "coletar:" + r;
      out.push({ tipo: "coletar", alvo: r, chave: k, meta: meta(MISSOES.metas.coletar[r], k), icone: r, texto: n => "Colete " + n + " de " + nomeRes(r), peso: 1 });
    }
    // tropas comuns: só as que algum prédio pronto seu treina
    for (const [kind, spec] of Object.entries(BUILDINGS)) {
      if (!spec.trains || kind === "santuario" || !temPredio(v, kind)) continue;
      for (const key of spec.trains) {
        if (MAGICAS.includes(key) || !SQUADS[key] || SQUADS[key].minLevel > (v.hall?.level || 1)) continue;
        if (UNIT_TYPES[SQUADS[key].unit]?.cls === "cerco") continue;
        const k = "treinar:" + key;
        out.push({ tipo: "treinar", alvo: key, chave: k, meta: meta(MISSOES.metas.treinar, k), icone: SQUADS[key].symbol, texto: n => "Treine " + n + " " + nomeTropa(key, n), peso: .8 });
      }
    }
    if (temSantuario(v) && liberada(v)) {
      for (const key of MAGICAS) {
        const k = "magica:" + key;
        out.push({ tipo: "magica", alvo: key, chave: k, meta: meta(MISSOES.metas.magica, k), icone: SQUADS[key].symbol, texto: n => "Treine " + n + " " + nomeTropa(key, n), peso: .5 });
      }
    }
    const estoque = v.potionStock ? v.potionStock() : {};
    const temPocao = Object.values(estoque).some(n => n > 0);
    const podePreparar = temSantuario(v) && liberada(v);
    if (temPocao || podePreparar) {
      out.push({ tipo: "pocoes", chave: "pocoes", meta: meta(MISSOES.metas.pocoes, "pocoes"), icone: "pocao:" + (Object.keys(estoque).find(k => estoque[k] > 0) || "cura"), texto: n => n === 1 ? "Use 1 poção na batalha" : "Use " + n + " poções na batalha", peso: 1.2 });
      for (const kind of Object.keys(POCOES.tipos)) {
        if (kind === "cura" || kind === "furia" || kind === "celeridade") { if (!(estoque[kind] > 0) && !podePreparar) continue; }
        else if (!(estoque[kind] > 0) && !(podePreparar && ALQUIMIA.receitas[kind])) continue;
        const k = "pocao:" + kind;
        out.push({ tipo: "pocao", alvo: kind, chave: k, meta: meta(MISSOES.metas.pocao, k), icone: "pocao:" + kind, texto: n => "Use " + (n === 1 ? "a poção " : n + "× a poção ") + POCOES.tipos[kind].nome, peso: .35 });
      }
    }
    return out;
  }

  // ------------------------------------------------------------ prêmio
  function premio(v, c) {
    const nv = estado(v).nivel[c.chave] || 0, base = MISSOES.valor[c.tipo] * (1 + nv * .55);
    const p = { recursos: {}, ingredientes: {}, pocao: null };
    // um ou dois recursos
    const rs = sortearSemRepetir(TYPES, nv >= 2 ? 2 : 1);
    for (const r of rs) p.recursos[r] = Math.round(base * (r === "ouro" ? .9 : 1.3) / 5) * 5;
    // ingredientes do Comandante: sempre (o prêmio principal)
    const is = sortearSemRepetir(ING, nv >= 1 ? 2 : 1);
    for (const k of is) p.ingredientes[k] = Math.max(4, Math.round(base / 7));
    // às vezes uma poção (a partir do 2º nível)
    if (nv >= 2 && Math.random() < .35) p.pocao = rnd(["cura", "furia", "celeridade", "gelo", "raio", "raizes", "nevoa"].filter(k => POCOES.tipos[k]));
    return p;
  }
  function darPremio(v, p) {
    for (const [r, n] of Object.entries(p.recursos)) v.stock[r] = (v.stock[r] || 0) + n;
    const s = v.alchemyStock ? v.alchemyStock() : null;
    if (s) for (const [k, n] of Object.entries(p.ingredientes)) s[k] = (s[k] || 0) + n;
    if (p.pocao && v.potionStock) v.potionStock()[p.pocao] = (v.potionStock()[p.pocao] || 0) + 1;
  }

  // ------------------------------------------------------------ sorteio
  function nova(v, evitar = []) {
    const E = estado(v), usadas = new Set(E.ativas.map(m => m.chave).concat(evitar)), tiposUsados = E.ativas.map(m => m.tipo);
    let cs = candidatas(v).filter(c => !usadas.has(c.chave));
    if (!cs.length) return null;
    // variedade: tipos já na tela pesam menos
    const peso = c => c.peso / (1 + 2 * tiposUsados.filter(t => t === c.tipo).length);
    const tot = cs.reduce((s, c) => s + peso(c), 0); let x = Math.random() * tot, c = cs[0];
    for (const k of cs) { x -= peso(k); if (x <= 0) { c = k; break; } }
    return { id: ++E.seq, tipo: c.tipo, alvo: c.alvo || null, chave: c.chave, meta: c.meta, prog: 0, icone: c.icone, titulo: c.texto(c.meta),
             nivel: (E.nivel[c.chave] || 0) + 1, t0: v.time, fim: v.time + MISSOES.prazo, premio: premio(v, c), feita: false };
  }
  function completar(v) {
    const E = estado(v);
    while (E.ativas.length < MISSOES.vagas) { const m = nova(v); if (!m) break; E.ativas.push(m); }
  }

  // ------------------------------------------------------------ progresso
  function avancar(v, tipo, alvo, n = 1) {
    const E = v.missoes; if (!E) return;
    for (const m of E.ativas) {
      if (m.feita || m.tipo !== tipo || (m.alvo && m.alvo !== alvo)) continue;
      m.prog = Math.min(m.meta, m.prog + n);
      if (m.prog >= m.meta) concluir(v, m);
    }
  }
  function concluir(v, m) {
    const E = estado(v); m.feita = true; m.feitaEm = v.time;
    E.nivel[m.chave] = (E.nivel[m.chave] || 0) + 1; E.feitas++;
    darPremio(v, m.premio);
    if (MP()) {
      avisoPvP(v, "Missão cumprida · " + m.titulo + " · prêmio creditado");
      return;
    }
    v.sound?.("complete");
    if (typeof document !== "undefined" && typeof village !== "undefined" && v === village) { E.fila.push(m); Tela.celebrar(v); }
  }
  // troca missões vencidas ou cumpridas
  function passo(v) {
    if ((v.world && !v.humano) || v.isGnomeFaction) return;
    const E = estado(v);
    if (v.time < MISSOES.primeiraDepois) return;
    if (E.ultimoOlho == null || v.time - E.ultimoOlho >= .5 || v.time < E.ultimoOlho) { E.ultimoOlho = v.time; olhar(v); }
    if (E.ultimoPasso != null && v.time - E.ultimoPasso < .5 && E.ativas.length >= MISSOES.vagas && !E.ativas.some(m => m.feita)) return;
    E.ultimoPasso = v.time;
    let trocou = false;
    for (let i = 0; i < E.ativas.length; i++) {
      const m = E.ativas[i];
      // no PvP a troca não pode depender da tela de ninguém: a cumprida sai 6 s depois
      if (m.feita && (MP() ? v.time - (m.feitaEm ?? v.time) >= 6 : (!E.fila.includes(m) && !Tela.mostrando(m)))) { const n = nova(v, [m.chave]); if (n) E.ativas[i] = n; else E.ativas.splice(i--, 1); trocou = true; continue; }
      if (!m.feita && v.time >= m.fim) {
        const n = nova(v, [m.chave]); E.trocadas++;
        if (n) E.ativas[i] = n; else E.ativas.splice(i--, 1);
        const aviso = "⌛ Missão expirada: " + m.titulo + ". Uma nova missão chegou.";
        if (MP()) avisoPvP(v, aviso);
        else if (typeof village === "undefined" || v === village) (typeof showToast === "function" ? showToast : (t => v.onMessage?.(t)))(aviso);
        trocou = true;
      }
    }
    // missões que ficaram impossíveis (ex.: o Caldrogo caiu) saem
    const ok = new Set(candidatas(v).map(c => c.chave));
    for (let i = 0; i < E.ativas.length; i++) if (!E.ativas[i].feita && !ok.has(E.ativas[i].chave) && E.ativas[i].prog === 0) { E.ativas.splice(i--, 1); trocou = true; }
    completar(v);
    if (trocou && !MP() && typeof document !== "undefined") Tela.render();
  }

  // ------------------------------------------------------------ ligações com o jogo
  // Sem remendar métodos do jogo: a cada passo (meio segundo) olha o que mudou.
  //   abates  → soldados/construções do Caldrogo que estavam vivos e agora estão mortos
  //   treino  → esquadrões novos na lista de esquadrões do jogador
  //   poções  → estoque de cada poção que diminuiu
  function olhar(v) {
    const E = estado(v), O = E.olho || (E.olho = { vivos: new Set(), predios: new Set(), squads: new Set((v.squads || []).map(s => s.id)), pocoes: { ...(v.potionStock ? v.potionStock() : {}) } });
    // abates
    for (const u of O.vivos) if (u.dead) { O.vivos.delete(u); avancar(v, "matar", null, 1); }
    for (const b of O.predios) if (b.dead) { O.predios.delete(b); avancar(v, "destruir", null, 1); }
    for (const u of v.units) if (u.team === timeInimigo(v) && !u.dead && !u.isWorker) O.vivos.add(u);
    for (const b of inimigo(v)?.buildings || []) if (!b.dead && !b.isHall) O.predios.add(b);
    // treino
    for (const s of v.squads || []) {
      if ((MP() && s.members?.[0]?.team !== v.team) || O.squads.has(s.id)) continue; O.squads.add(s.id);
      const key = s.key; if (!SQUADS[key]) continue;
      if (MAGICAS.includes(key)) avancar(v, "magica", key, 1); else avancar(v, "treinar", key, SQUADS[key].count);
    }
    // poções
    const est = v.potionStock ? v.potionStock() : {};
    for (const [k, n] of Object.entries(est)) { const antes = O.pocoes[k] ?? n; if (n < antes) { avancar(v, "pocoes", null, antes - n); avancar(v, "pocao", k, antes - n); } O.pocoes[k] = n; }
  }
  function ligarColeta(v) {
    if (v._missoesColeta || typeof architectureOf !== "function") return;
    v._missoesColeta = true;
    architectureOf(v).bus.subscribe("recurso.entregue", e => { const meu = v.team || "jogador"; if ((meu === "jogador" ? e.team === "rival" : e.team !== meu) || !(e.amount > 0) || !v.missoes) return; avancar(v, "coletar", e.type, e.amount); }, "missoes");
  }
  function iniciar(v) { if (!v || (v.world && !v.humano)) return; estado(v); ligarColeta(v); olhar(v); completar(v); }

  // ------------------------------------------------------------ tela (painel + celebração)
  const Tela = (() => {
    let painel = null, botao = null, celeb = null, atual = null, aberto = false, ultimoRender = 0;
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const img = nome => nome.startsWith("pocao:") ? '<img class="ms-pocao" src="' + (typeof pocaoURL === "function" ? pocaoURL(nome.slice(6)) : "") + '" alt="">' : iconIn(nome);
    const tempo = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
    function itens(p) {
      const out = [];
      for (const [r, n] of Object.entries(p.recursos)) out.push({ icone: r, n, nome: nomeRes(r) });
      for (const [k, n] of Object.entries(p.ingredientes)) out.push({ icone: ING_ICONE[k], n, nome: nomeIng(k) });
      if (p.pocao) out.push({ icone: "pocao:" + p.pocao, n: 1, nome: POCOES.tipos[p.pocao].nome });
      return out;
    }
    function montar() {
      if (painel || typeof document === "undefined" || !document.body) return;
      const css = document.createElement("style"); css.id = "missoes-css"; css.textContent = CSS; (document.head || document.body).appendChild(css);
      // botão na barra da esquerda
      botao = document.createElement("button"); botao.id = "missoes-toggle"; botao.className = "map-button"; botao.type = "button";
      botao.title = "Missões"; botao.setAttribute("aria-label", "Missões"); botao.setAttribute("aria-controls", "missoes-painel"); botao.setAttribute("aria-expanded", "false");
      botao.innerHTML = '<span class="ms-botao-ico" aria-hidden="true">' + PERGAMINHO + '</span><span>Missões</span><span class="shortcut-notice ms-aviso" hidden></span>';
      const esquerda = document.getElementById("clean-shortcuts-left") || document.querySelector(".shortcuts");
      const ref = document.getElementById("all");
      if (esquerda) { if (ref && ref.parentNode === esquerda && typeof esquerda.insertBefore === "function") esquerda.insertBefore(botao, ref); else esquerda.appendChild(botao); }
      botao.addEventListener("click", e => { e.stopPropagation(); abrir(!aberto); });
      // painel
      painel = document.createElement("section"); painel.id = "missoes-painel"; painel.className = "ms-painel"; painel.hidden = true;
      painel.setAttribute("role", "dialog"); painel.setAttribute("aria-label", "Missões");
      (document.getElementById("field") || document.body).appendChild(painel);
      painel.addEventListener("click", e => { e.stopPropagation(); if (e.target.closest("[data-ms-fechar]")) abrir(false); });
      document.addEventListener("click", e => { if (aberto && !painel.contains(e.target) && !botao.contains(e.target)) abrir(false); });
      addEventListener("keydown", e => { if (e.key === "Escape" && aberto) abrir(false); });
      // celebração
      celeb = document.createElement("div"); celeb.id = "missoes-premio"; celeb.className = "ms-celeb"; celeb.hidden = true;
      celeb.setAttribute("role", "dialog"); celeb.setAttribute("aria-live", "assertive");
      document.body.appendChild(celeb);
      celeb.addEventListener("click", e => { if (e.target.closest("[data-ms-pegar]") || e.target === celeb) fecharCeleb(); });
    }
    function abrir(sim) { montar(); if (!painel) return; aberto = sim; painel.hidden = !sim; botao?.setAttribute("aria-expanded", String(sim)); if (sim) { render(); typeof sound !== "undefined" && sound.ui?.("click"); } }
    function render() {
      if (!painel || typeof village === "undefined") return;
      const v = village, E = v.missoes; if (!E) return;
      const j = v.jornada, principal = j?.objetivo && !j.fim && !j.capituloConcluido ? j.objetivo : null;
      painel.innerHTML =
        '<header class="ms-cab"><span class="ms-cab-ico" aria-hidden="true">' + PERGAMINHO + '</span><div><h2>Missões</h2><p>' +
        (rivalAtivo(v) ? "Contratos de guerra contra o Caldrogo" : "Prepare a vila: o Caldrogo está chegando") + '</p></div>' +
        '<button type="button" class="icon-button ms-x" data-ms-fechar aria-label="Fechar missões">' + iconIn("close") + '</button></header>' +
        (principal ? '<div class="ms-principal"><b>Missão principal</b><span>' + esc(principal) + '</span></div>' : "") +
        '<ol class="ms-lista">' + E.ativas.map(m => {
          const k = m.prog / m.meta, resta = m.fim - v.time;
          return '<li class="ms-card' + (m.feita ? " ms-feita" : "") + (resta < 60 && !m.feita ? " ms-urgente" : "") + '" data-ms="' + m.id + '">' +
            '<span class="ms-ico">' + img(m.icone) + '</span>' +
            '<div class="ms-corpo"><div class="ms-titulo">' + esc(m.titulo) + '<small>Nível ' + m.nivel + '</small></div>' +
            '<div class="ms-barra" role="progressbar" aria-valuemin="0" aria-valuemax="' + m.meta + '" aria-valuenow="' + m.prog + '"><i style="width:' + (k * 100).toFixed(1) + '%"></i><span>' + m.prog + ' / ' + m.meta + '</span></div>' +
            '<div class="ms-pe"><span class="ms-premio">' + itens(m.premio).map(it => '<span class="ms-chip" title="' + esc(it.n + " " + it.nome) + '">' + img(it.icone) + '+' + it.n + '</span>').join("") + '</span>' +
            '<span class="ms-tempo" title="Tempo para cumprir">' + iconIn("hourglass") + '<b>' + (m.feita ? "feita!" : tempo(resta)) + '</b></span></div></div></li>';
        }).join("") + '</ol>' +
        (E.ativas.length < MISSOES.vagas ? '<p class="ms-vazio">Mais missões aparecem conforme a vila cresce.</p>' : "") +
        '<footer class="ms-rodape">Cumpridas: <b>' + E.feitas + '</b> · Cada missão vale por 10 minutos; se o tempo acabar, ela é trocada.</footer>';
      ultimoRender = v.time;
    }
    // atualização leve (barras e relógios) sem refazer o painel inteiro a cada quadro
    function atualizar() {
      if (typeof village === "undefined" || !village.missoes) return;
      montar();
      const conclusao = avisosPvP.get(village);
      if (conclusao) {
        avisosPvP.delete(village);
        if (typeof showToast === "function") showToast(conclusao);
      }
      const E = village.missoes, aviso = botao?.querySelector(".ms-aviso");
      if (aviso) { const perto = E.ativas.filter(m => !m.feita && m.prog / m.meta >= .75).length; aviso.hidden = !perto; aviso.textContent = perto ? "!" : ""; }
      if (!aberto) return;
      if (Math.abs(village.time - ultimoRender) >= 1 || painel.querySelectorAll(".ms-card").length !== E.ativas.length) render();
    }
    // ---- celebração da missão cumprida
    function mostrando(m) { return atual === m; }
    function celebrar(v) { montar(); if (!celeb || atual) return; proxima(v); }
    function proxima(v) {
      const E = v.missoes, m = E.fila.shift(); if (!m) { atual = null; return; }
      atual = m;
      const its = itens(m.premio);
      const raios = Array.from({ length: 12 }, (_, i) => '<i style="--r:' + (i * 30) + 'deg"></i>').join("");
      const faiscas = Array.from({ length: 22 }, (_, i) => '<i style="--a:' + (i * 16.4 + (typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * 8).toFixed(1) + 'deg;--d:' + (90 + (typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * 130).toFixed(0) + 'px;--t:' + ((typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * .25).toFixed(2) + 's"></i>').join("");
      celeb.innerHTML = '<div class="ms-c-caixa"><div class="ms-c-raios" aria-hidden="true">' + raios + '</div>' +
        '<div class="ms-c-faiscas" aria-hidden="true">' + faiscas + '</div>' +
        '<div class="ms-c-bau" aria-hidden="true">' + BAU + '</div>' +
        '<h2 class="ms-c-titulo">MISSÃO CUMPRIDA!</h2><p class="ms-c-nome">' + esc(m.titulo) + '</p>' +
        '<ul class="ms-c-itens">' + its.map((it, i) => '<li style="--i:' + i + '">' + img(it.icone) + '<b data-n="' + it.n + '">+0</b><small>' + esc(it.nome) + '</small></li>').join("") + '</ul>' +
        '<button type="button" class="ms-c-pegar" data-ms-pegar>Pegar prêmio</button></div>';
      celeb.hidden = false; celeb.classList.remove("ms-sai"); void celeb.offsetWidth; celeb.classList.add("ms-entra");
      // números contando
      const nums = [...celeb.querySelectorAll("b[data-n]")], t0 = performance.now();
      const conta = agora => { if (atual !== m) return; let fim = true; nums.forEach((b, i) => { const k = Math.min(1, Math.max(0, (agora - t0 - 900 - i * 220) / 650)); if (k < 1) fim = false; b.textContent = "+" + Math.round(+b.dataset.n * (1 - (1 - k) ** 3)); }); if (!fim) requestAnimationFrame(conta); };
      requestAnimationFrame(conta);
      its.forEach((_, i) => setTimeout(() => { if (atual === m && typeof sound !== "undefined") sound.ui?.("coin"); }, 900 + i * 220));
      clearTimeout(celeb._auto); celeb._auto = setTimeout(() => { if (atual === m) fecharCeleb(); }, 6500);
      render();
    }
    function fecharCeleb() {
      if (!celeb || celeb.hidden) return;
      clearTimeout(celeb._auto);
      celeb.classList.add("ms-sai");
      setTimeout(() => { celeb.hidden = true; celeb.classList.remove("ms-entra", "ms-sai"); atual = null; if (typeof village !== "undefined" && village.missoes?.fila.length) proxima(village); else render(); }, 260);
    }
    return { montar, render, atualizar, abrir, celebrar, mostrando, get aberto() { return aberto; } };
  })();

  return { iniciar, passo, avancar, candidatas, estado, olhar, Tela };
})();

// ícones desenhados (pixel art em SVG, crisp) para o pergaminho e o baú
const PERGAMINHO = '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><path fill="#3a2414" d="M3 2h10v1h1v2h-1v8h1v2H2v-1H1v-2h1V3h1z"/><path fill="#e9d3a0" d="M4 3h8v10H4z"/><path fill="#c9ab6e" d="M4 3h1v10H4zM11 3h1v10h-1z"/><path fill="#f6e7bf" d="M5 4h5v1H5z"/><path fill="#7a4b26" d="M5 6h6v1H5zM5 8h6v1H5zM5 10h4v1H5z"/><path fill="#b5342a" d="M10 10h2v2h-2z"/><path fill="#e2574a" d="M10 10h1v1h-1z"/><path fill="#a77d45" d="M2 13h11v1H2zM3 2h10v1H3z"/></svg>';
const BAU = '<svg viewBox="0 0 32 28" shape-rendering="crispEdges"><defs><linearGradient id="msBauT" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c47a3c"/><stop offset="1" stop-color="#7a4321"/></linearGradient><linearGradient id="msBauC" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a5602e"/><stop offset="1" stop-color="#5a2f17"/></linearGradient></defs>' +
  '<g class="ms-tampa"><path fill="#2a160a" d="M3 6h26v1h1v7H2V7h1z"/><path fill="url(#msBauT)" d="M3 7h26v6H3z"/><path fill="#e7b04a" d="M3 7h3v6H3zM26 7h3v6h-3z"/><path fill="#ffd977" d="M3 7h1v6H3zM26 7h1v6h-1z"/><path fill="#d8924f" d="M6 8h20v1H6z"/></g>' +
  '<path fill="#fff3b0" class="ms-brilho" d="M5 13h22v2H5z"/>' +
  '<path fill="#2a160a" d="M2 14h28v12H2z"/><path fill="url(#msBauC)" d="M3 15h26v10H3z"/><path fill="#e7b04a" d="M3 15h3v10H3zM26 15h3v10h-3zM3 19h26v1H3z"/><path fill="#ffd977" d="M3 15h1v10H3zM26 15h1v10h-1z"/>' +
  '<path fill="#2a160a" d="M14 17h4v5h-4z"/><path fill="#ffd977" d="M15 18h2v3h-2z"/><path fill="#b5832c" d="M16 20h1v1h-1z"/></svg>';

const CSS = `
#missoes-toggle .ms-botao-ico svg{width:100%;height:100%;display:block;image-rendering:pixelated}
#missoes-toggle .ms-botao-ico{display:block;width:30px;height:30px;margin:auto}
#missoes-toggle .ms-aviso{background:#b5342a;border-color:#ffd977}
.ms-painel{position:absolute;left:clamp(64px,7vw,92px);top:clamp(56px,9vh,88px);z-index:40;width:min(440px,calc(100vw - 90px));max-height:calc(100% - 110px);overflow:auto;
 background:linear-gradient(180deg,#2b241c,#1d1913);border:2px solid #6b5332;box-shadow:0 0 0 2px #120e09,0 14px 34px rgba(0,0,0,.55),inset 0 1px 0 #8a6d43;border-radius:6px;color:#efe4c8;font:15px/1.35 "Alegreya Sans",system-ui,sans-serif;padding:12px 12px 10px}
.ms-painel[hidden]{display:none}
.ms-cab{display:flex;align-items:center;gap:10px;margin:0 0 10px}
.ms-cab-ico svg{width:34px;height:34px;display:block}
.ms-cab h2{margin:0;font:22px/1 "Tiny5",monospace;letter-spacing:1px;color:#ffd977;text-shadow:2px 2px 0 #3a2414}
.ms-cab p{margin:2px 0 0;font-size:13px;color:#c9b98f}
.ms-cab>div{flex:1}
.ms-x{flex:none}
.ms-principal{display:grid;gap:2px;background:#3a2a14;border:1px solid #8a6d43;border-left:4px solid #f08a24;border-radius:4px;padding:6px 9px;margin:0 0 10px;font-size:14px}
.ms-principal b{font:12px "Tiny5",monospace;color:#f08a24;letter-spacing:.5px}
.ms-lista{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.ms-card{display:flex;gap:10px;align-items:flex-start;background:linear-gradient(180deg,#332b21,#28221a);border:1px solid #5a4630;border-radius:5px;padding:8px;position:relative;transition:transform .2s}
.ms-card.ms-feita{border-color:#e7b04a;box-shadow:0 0 0 1px #e7b04a inset,0 0 14px rgba(231,176,74,.35)}
.ms-card.ms-urgente .ms-tempo{color:#ff8a73;animation:msPisca 1s steps(2) infinite}
.ms-ico{flex:none;width:44px;height:44px;display:grid;place-items:center;background:#1a1510;border:1px solid #5a4630;border-radius:4px}
.ms-ico>[data-icon],.ms-ico .panel-png,.ms-ico svg{width:34px;height:34px}
.ms-pocao{width:34px;height:34px;image-rendering:pixelated}
.ms-corpo{flex:1;min-width:0;display:grid;gap:5px}
.ms-titulo{font-weight:700;font-size:15px;display:flex;gap:8px;align-items:baseline;justify-content:space-between}
.ms-titulo small{font:11px "Tiny5",monospace;color:#c9b98f;white-space:nowrap}
.ms-barra{position:relative;height:16px;background:#14110c;border:1px solid #5a4630;border-radius:3px;overflow:hidden}
.ms-barra i{position:absolute;inset:0 auto 0 0;background:linear-gradient(180deg,#ffd977,#d18a2a);box-shadow:inset 0 -3px 0 rgba(0,0,0,.2);transition:width .4s}
.ms-barra span{position:relative;display:block;text-align:center;font:11px/16px "Tiny5",monospace;color:#fff6dc;text-shadow:1px 1px 0 #2a160a}
.ms-pe{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
.ms-premio{display:flex;gap:4px;flex-wrap:wrap}
.ms-chip{display:inline-flex;align-items:center;gap:2px;background:#1a1510;border:1px solid #4a3a26;border-radius:10px;padding:1px 7px 1px 3px;font:12px "Tiny5",monospace;color:#ffe9a8}
.ms-chip>[data-icon],.ms-chip .panel-png,.ms-chip svg,.ms-chip img{width:18px;height:18px}
.ms-tempo{display:inline-flex;align-items:center;gap:3px;font:12px "Tiny5",monospace;color:#e8dcbc}
.ms-tempo>[data-icon],.ms-tempo svg{width:15px;height:15px}
.ms-vazio{margin:8px 2px 0;font-size:13px;color:#c9b98f}
.ms-rodape{margin-top:10px;font-size:12px;color:#a99a76;border-top:1px solid #4a3a26;padding-top:7px}
@keyframes msPisca{50%{opacity:.35}}
/* ---- celebração ---- */
.ms-celeb{position:fixed;inset:0;z-index:200;display:grid;place-items:center;background:radial-gradient(ellipse at center,rgba(40,24,6,.55),rgba(0,0,0,.78));}
.ms-celeb[hidden]{display:none}
.ms-celeb.ms-entra{animation:msFundo .3s ease-out}
.ms-celeb.ms-sai{animation:msFundo .26s ease-in reverse forwards}
.ms-c-caixa{position:relative;width:min(420px,92vw);text-align:center;padding:24px 18px 18px;color:#fff3d0;font-family:"Alegreya Sans",system-ui,sans-serif;
 background:linear-gradient(180deg,#3a2a17,#1f170f);border:3px solid #e7b04a;border-radius:8px;box-shadow:0 0 0 3px #2a160a,0 0 60px rgba(255,200,90,.35),inset 0 2px 0 #ffd977;animation:msCaixa .55s cubic-bezier(.2,1.6,.4,1)}
.ms-c-raios{position:absolute;left:50%;top:70px;width:0;height:0;pointer-events:none}
.ms-c-raios i{position:absolute;left:-14px;top:-200px;width:28px;height:200px;transform-origin:50% 100%;transform:rotate(var(--r));background:linear-gradient(0deg,rgba(255,217,119,.55),rgba(255,217,119,0));clip-path:polygon(40% 100%,60% 100%,100% 0,0 0);animation:msRaios 6s linear infinite}
.ms-c-faiscas{position:absolute;left:50%;top:72px;width:0;height:0;pointer-events:none}
.ms-c-faiscas i{position:absolute;width:6px;height:6px;margin:-3px;background:#ffd977;box-shadow:0 0 6px #ffb340;transform:rotate(var(--a)) translateY(0);opacity:0;animation:msFaisca 1s ease-out var(--t) 2 both}
.ms-c-faiscas i:nth-child(3n){background:#fff;width:4px;height:4px}
.ms-c-faiscas i:nth-child(4n){background:#7fd0f0}
.ms-c-bau{position:relative;width:112px;height:98px;margin:-6px auto 4px;animation:msBau .7s cubic-bezier(.3,1.8,.5,1) .1s both}
.ms-c-bau svg{width:100%;height:100%;image-rendering:pixelated;overflow:visible}
.ms-c-bau .ms-tampa{transform-origin:16px 14px;animation:msTampa .5s cubic-bezier(.3,1.6,.5,1) .55s both}
.ms-c-bau .ms-brilho{animation:msBrilho 1.2s ease-in-out .6s infinite alternate}
.ms-c-titulo{position:relative;margin:4px 0 2px;font:30px/1 "Tiny5",monospace;letter-spacing:2px;color:#ffd977;text-shadow:3px 3px 0 #6b2f12,0 0 18px rgba(255,200,80,.6);animation:msTitulo .5s cubic-bezier(.2,1.8,.4,1) .3s both}
.ms-c-nome{position:relative;margin:4px 0 14px;font-size:16px;color:#e9dcb8}
.ms-c-itens{position:relative;list-style:none;margin:0 0 16px;padding:0;display:flex;flex-wrap:wrap;justify-content:center;gap:10px}
.ms-c-itens li{display:grid;justify-items:center;gap:2px;min-width:74px;padding:8px 6px 6px;background:#1a1510;border:2px solid #6b5332;border-radius:6px;animation:msItem .45s cubic-bezier(.2,1.7,.4,1) calc(.85s + var(--i) * .22s) both}
.ms-c-itens li>[data-icon],.ms-c-itens li .panel-png,.ms-c-itens li svg,.ms-c-itens li img{width:40px;height:40px}
.ms-c-itens b{font:18px "Tiny5",monospace;color:#9ff08a;text-shadow:2px 2px 0 #14310c}
.ms-c-itens small{font-size:11px;color:#c9b98f;max-width:90px}
.ms-c-pegar{position:relative;font:16px "Tiny5",monospace;letter-spacing:1px;color:#2a160a;background:linear-gradient(180deg,#ffe08a,#e2a033);border:2px solid #2a160a;border-radius:5px;padding:10px 22px;min-height:44px;cursor:pointer;box-shadow:0 4px 0 #6b3a12;animation:msItem .4s ease-out 1.6s both}
.ms-c-pegar:active{transform:translateY(3px);box-shadow:0 1px 0 #6b3a12}
.ms-c-pegar:focus-visible{outline:3px solid #fff;outline-offset:2px}
@keyframes msFundo{from{opacity:0}to{opacity:1}}
@keyframes msCaixa{from{transform:scale(.4) rotate(-4deg);opacity:0}to{transform:none;opacity:1}}
@keyframes msRaios{to{transform:rotate(calc(var(--r) + 360deg))}}
@keyframes msFaisca{0%{opacity:1;transform:rotate(var(--a)) translateY(0) scale(1)}100%{opacity:0;transform:rotate(var(--a)) translateY(calc(var(--d) * -1)) scale(.3)}}
@keyframes msBau{from{transform:translateY(-60px) scale(.3);opacity:0}to{transform:none;opacity:1}}
@keyframes msTampa{from{transform:none}to{transform:translateY(-7px) rotate(-14deg)}}
@keyframes msBrilho{from{opacity:.4}to{opacity:1}}
@keyframes msTitulo{from{transform:scale(2.2);opacity:0}to{transform:none;opacity:1}}
@keyframes msItem{from{transform:translateY(24px) scale(.6);opacity:0}to{transform:none;opacity:1}}
@media (prefers-reduced-motion:reduce){.ms-celeb *,.ms-celeb{animation:none!important}}
@media (max-width:600px){.ms-painel{left:56px;right:8px;width:auto;top:60px}.ms-c-titulo{font-size:24px}}
`;

// liga ao jogo: começa as missões e atualiza a cada quadro da interface
if (typeof globalThis.updateInterface === "function") {
  Ganchos.camada(globalThis, "updateInterface", "missoes:painel", ui => function (...args) {
    const out = ui(...args);
    if (typeof Lockstep !== "undefined" && Lockstep.ativo) { if (typeof village !== "undefined" && village?.missoes) Missoes.Tela.atualizar(); } // PvP: as missões andam dentro da simulação; aqui só a tela
    else if (typeof village !== "undefined" && village && !village.world) {
      if (!village.missoes) Missoes.iniciar(village);
      Missoes.passo(village);
      Missoes.Tela.atualizar();
    }
    return out;
  });
}
if (typeof village !== "undefined" && village && !village.world) { if (!(typeof Lockstep !== "undefined" && Lockstep.ativo)) Missoes.iniciar(village); if (typeof document !== "undefined") Missoes.Tela.montar(); } // PvP: começam dentro da simulação

"use strict";
// =========================================================
// Aldeia CC — V140: JORNADA · Capítulo 2 "A Ilha das Remessas"
// Continua depois do fim do Capítulo 1 (a descoberta das remessas de pó de fada).
// - Até aqui o navio NÃO aparece: não há atalho, nem casco no porto, nem embarque.
// - Cena 1: o navio surge na praia; a Mão do Rei pede vinte soldados.
// - Cena 2: com os vinte a bordo, as amarras são soltas e a travessia começa sozinha
//   (o navio entra na névoa, a câmera também, e ele ressurge no outro mar).
// - Cena 3: ao se aproximar, um soldado avista o navio do Voss, de bandeiras vermelhas.
// - Cena 4: o desembarque; um morador conta da ocupação (vinte homens do Voss).
// - Cena 5: a patrulha perto das primeiras casas; depois, o resto se junta no navio.
// - Cena 6: a praia vermelha, a última defesa diante das caixas.
// - Cena 7: a ilha retomada; as bandeiras vermelhas caem.
// - Cena 8: o registro das viagens; a volta fica livre.
// A ilha é um mapa separado (a travessia troca o mundo ativo): a Jornada continua guardada no
// mapa de origem e estas cenas recebem o tempo da ilha por um gancho próprio.
// =========================================================
const CAPITULO2_FALAS = {
  praia: [
    ["maoDoRei", "As remessas passavam por aquela ilha antes de chegar aqui."],
    ["governante", "E quem controla a passagem?"],
    ["maoDoRei", "Os homens que vimos partir levavam as cores do Voss. Desde então, nenhum barco voltou."],
    ["governante", "Então vamos descobrir o que ele deixou por lá."],
    ["maoDoRei", "Precisamos de vinte soldados, senhor. Se ele tomou aquela praia, não será uma visita."]
  ],
  partida: [
    ["maoDoRei", "Deixamos muita coisa para defender aqui."],
    ["governante", "E alguém do outro lado também deve estar esperando ajuda."],
    ["maoDoRei", "Espero que ainda estejamos a tempo."]
  ],
  embarcacoes: [
    ["soldado", "Senhor! Há outro navio."],
    ["maoDoRei", "Chegaram antes de nós."],
    ["governante", "Procurem uma praia livre. Vamos desembarcar."],
    ["maoDoRei", "E mantenham o grupo unido. Ainda não sabemos quantos são."]
  ],
  ocupada: [
    ["ilheu", "Vocês vieram com eles?"],
    ["governante", "Viemos atrás deles."],
    ["ilheu", "Então falem baixo. Há uma patrulha logo adiante."],
    ["maoDoRei", "Quantos homens?"],
    ["ilheu", "Vinte. Vi os vinte descerem daquele navio. Espadas, lanças… arqueiros também."],
    ["governante", "O que querem aqui?"],
    ["ilheu", "Tomaram a passagem e começaram a levar as remessas. Disseram que a ilha agora respondia ao Voss."],
    ["ilheu", "Esta ilha pertence às fadas. Nós moramos aqui com a permissão delas. Aqueles homens não pediram nada a ninguém."],
    ["governante", "Leve os moradores para um lugar seguro."],
    ["maoDoRei", "Nós vamos abrir o caminho."]
  ],
  confronto: [
    ["soldadoVoss", "Voltem para o barco. Esta passagem está fechada."],
    ["governante", "Para os moradores também?"],
    ["soldadoVoss", "Ordem do Voss."],
    ["governante", "Então leve uma resposta: vamos atravessar."]
  ],
  depoisPatrulha: [
    ["maoDoRei", "Os outros ouviram. Estão se reunindo perto do navio."],
    ["governante", "Confiram os feridos. Avançamos juntos."]
  ],
  praiaVermelha: [
    ["maoDoRei", "Estavam preparando outra partida."],
    ["governante", "Nenhuma remessa sai daqui."],
    ["soldadoVoss", "Mesmo que vençam, ele vai mandar outros."],
    ["governante", "Hoje, ele perde estes."]
  ],
  retomada: [
    ["ilheu", "Esta saiu daqui há três dias. Trouxeram de volta para juntar com as outras."],
    ["maoDoRei", "Vamos deixar tudo onde os donos possam encontrar."],
    ["ilheu", "Então vocês não vão levar?"],
    ["governante", "Viemos devolver a ilha."],
    ["ilheu", "Pode começar por aquelas."]
  ],
  registro: [
    ["governante", "O que encontrou?"],
    ["maoDoRei", "O registro das remessas. Aqui estão a nossa costa e esta ilha."],
    ["governante", "E nas outras páginas?"],
    ["maoDoRei", "Outros portos."]
  ],
  derrota: [
    ["maoDoRei", "Perdemos a expedição, senhor. O navio volta vazio."],
    ["governante", "Então voltamos com outros vinte."]
  ]
};
const CAPITULO2 = { soldados: 20 };

function criarCenasCapitulo2(J, cenas) {
  const v = J.v;
  if (typeof JORNADA !== "undefined") {
    JORNADA.alias = Object.assign(JORNADA.alias || {}, { maoDoRei: "conselheiro", soldadoVoss: "voss", ilheu: "morador" });
    Object.assign(JORNADA.nomes, { maoDoRei: "Mão do Rei", soldadoVoss: "Soldado do Voss", ilheu: "Morador da ilha" });
  }
  const C = J.cap2 = { ilha: null, ligado: false, avistou: false, desembarcou: false };
  const nav = () => typeof NavegacaoV133 !== "undefined" ? NavegacaoV133 : null;
  const doJogo = () => nav()?.states?.get("origem")?.world === v;        // esta Jornada é a do mapa com o navio
  const ilhaAtiva = () => C.ilha && typeof village !== "undefined" && village === C.ilha.w;
  const vivos = w => w.units.filter(u => u.team === "jogador" && !u.dead && u.hp > 0 && !u.embarked);
  const grupoPerto = (w, p, r) => vivos(w).some(u => Math.hypot(u.x - p[0], u.y - p[1]) <= r);
  const objetivoIlha = (texto, alvo) => { J.objetivar(texto, alvo); J.alvoIlha = true; };

  // ---------- trava do navio (até o capítulo começar) e as regras da expedição ----------
  function ligar() {
    if (C.ligado || !doJogo()) return; C.ligado = true;
    const N = nav();
    N.travar((acao, info = {}) => {
      if (!J.capitulo2) return "O navio ainda não está pronto.";
      if (J.capitulo2Concluido || acao !== "navegar") return null;
      if (info.de === "origem" && info.a_bordo < CAPITULO2.soldados) return "A Mão do Rei pede vinte soldados a bordo antes de partir.";
      if (info.de === "enseada" && !C.derrota) return "A ilha ainda está ocupada. Não vamos partir agora.";
      return null;
    });
    N.ouvir((evento, d) => {
      if (!J.capitulo2 || J.capitulo2Concluido) return;
      if (evento === "troca" && d.para === "enseada") prepararIlha();
      if (evento === "aproximando" && d.para === "enseada" && d.fase === "chegada" && !C.avistou && d.dist < 10 && !J.dialogo) {
        C.avistou = true; J.log.push("cena: c2Embarcacoes");
        J.falar(CAPITULO2_FALAS.embarcacoes);
      }
      if (evento === "chegada" && d.em === "enseada") chegouNaIlha();
      if (evento === "chegada" && d.em === "origem" && C.derrota) { C.derrota = false; J.ir("c2Reunir"); }
    });
    if (typeof updateInterface === "function" && typeof document !== "undefined") updateInterface();
  }
  C.ligar = ligar;
  C.cena = (J, dt) => cenas[J.cena]?.ilha?.(dt);

  // ---------- a ilha ocupada ----------
  function prepararIlha() {
    const st = nav()?.states?.get("enseada"); if (!st || C.ilha) return C.ilha;
    const w = st.world, ix = 32;
    let yAgua = 60; for (let y = 40; y < 64; y++) if (w.water.waterAt(ix, y)) { yAgua = y; break; }
    const praia = [ix + .5, yAgua - 3.5], navio = [ix + .5, yAgua + 5.5];
    const I = C.ilha = { w, praia, navio, bandeiras: true, patrulha: [], caminho: [], praiaVossa: [], caixas: [], fumaca: [[23.6, 36.4], [35.2, 38.6]] };
    // o navio do Voss, do mesmo porte, com bandeiras vermelhas
    w.decos.push({ x: navio[0] - 4, y: navio[1] - 4, depth: navio[0] + navio[1], cover: true, vossShip: true,
      draw: ctx => nav().desenharNavio(ctx, navio[0], navio[1], w.time, I.bandeiras ? "voss" : "arriado") });
    // caixas das remessas perto da prancha
    for (const [dx, dy, h] of [[-2.2, .6, 0], [-1.3, 1.2, 0], [-1.7, .9, 1], [1.6, .8, 0], [2.4, .3, 0], [2, .5, 1], [.2, 1.6, 0]]) {
      const c = [praia[0] + dx, praia[1] + dy, h]; I.caixas.push(c);
      w.decos.push({ x: c[0], y: c[1], depth: c[0] + c[1], draw: ctx => desenharCaixa(ctx, c, I) });
    }
    // uma canoa abandonada na areia, a oeste do porto
    let canoa = null;
    for (let x = 6; x < 26 && !canoa; x++) for (let y = 16; y < 34; y++) if (!w.water.waterAt(x, y) && w.water.waterAt(x - 1, y) && !w.occ.has(indexOfTile(x, y))) { canoa = [x + .3, y + .5]; break; }
    if (canoa) w.decos.push({ x: canoa[0], y: canoa[1], depth: canoa[0] + canoa[1], draw: ctx => desenharCanoa(ctx, canoa) });
    // fumaça perto das casas
    for (const f of I.fumaca) w.decos.push({ x: f[0], y: f[1], depth: f[0] + f[1] + 2, draw: ctx => desenharFumaca(ctx, f, w.time) });
    // os vinte homens do Voss: uma patrulha perto das primeiras casas, alguns no caminho, o resto na praia
    const tropa = (lista, tipo, x, y, grupo) => {
      const p = w.blocked(Math.floor(x), Math.floor(y)) ? w.around(Math.floor(x), Math.floor(y))[0] : [Math.floor(x), Math.floor(y)];
      if (!p) return;
      const u = w.makeUnit(tipo, "inimigo", p[0] + (x % 1 || .5), p[1] + (y % 1 || .5)); u.home = [u.x, u.y]; u.jornadaGrupo = grupo; u.voss = true; lista.push(u);
    };
    [["espadachim", 31.2, 26.4], ["espadachim", 33.6, 26.6], ["espadachim", 32.4, 27.6], ["lanceiro", 30.6, 28], ["lanceiro", 34.2, 28.2], ["arqueiro", 32.5, 29.6]]
      .forEach(([t, x, y]) => tropa(I.patrulha, t, x, y, "c2patrulha"));
    [["lanceiro", 31.4, 39.5], ["lanceiro", 33.6, 39.8], ["arqueiro", 30.4, 42.4], ["arqueiro", 34.6, 42.6]]
      .forEach(([t, x, y]) => tropa(I.caminho, t, x, y, "c2caminho"));
    const P = praia;
    [["espadachim", -2.6, -2.2], ["espadachim", -.8, -2.6], ["espadachim", 1, -2.6], ["espadachim", 2.8, -2.2], ["lanceiro", -1.8, -1.2], ["lanceiro", 0, -1.4], ["lanceiro", 1.8, -1.2],
      ["arqueiro", -1.2, -.1], ["arqueiro", .6, -.1], ["arqueiro", 2.4, .2]].forEach(([t, dx, dy]) => tropa(I.praiaVossa, t, P[0] + dx, P[1] + dy, "c2praia"));
    I.todos = [...I.patrulha, ...I.caminho, ...I.praiaVossa];
    // a patrulha não sai correndo atrás de quem acabou de desembarcar: espera perto das casas
    for (const u of I.todos) u.guardPoint = [u.x, u.y];
    J.log.push("ilha ocupada: " + I.todos.length + " homens do Voss");
    return I;
  }
  const morador = () => C.ilha?.w.neutralResidents?.[1] || C.ilha?.w.neutralResidents?.[0];
  function chegouNaIlha() {
    if (!C.ilha) prepararIlha();
    J.ui?.objetivo(J.objetivo);
    if (!C.desembarcou) { C.desembarcou = true; J.ir("c2Desembarque"); }
    else if (C.voltar) { const c = C.voltar; C.voltar = null; J.ir(c); }
  }
  const mortos = lista => lista.every(u => u.dead || u.hp <= 0);
  // sem nenhum soldado vivo na ilha: o navio volta vazio e a expedição recomeça do porto
  function conferirDerrota() {
    const I = C.ilha; if (!I || C.derrota || vivos(I.w).length || nav()?.inTransit) return false;
    C.derrota = true; C.voltar = J.cena; J.log.push("expedição derrotada");
    J.falar(CAPITULO2_FALAS.derrota, () => { const e = nav()?.depart?.(true); if (e) showToast(e); });
    return true;
  }

  // ---------- as cenas ----------
  const fim1 = cenas.fimCapitulo1, prontoEm = { t: null };
  cenas.fimCapitulo1 = Object.assign({}, fim1, {
    tick() {
      ligar();
      if (!doJogo()) return;                                        // só na partida com o porto (não nos testes de etapa)
      if (prontoEm.t === null) prontoEm.t = v.time + 6;
      const tela = typeof document !== "undefined" && document.getElementById?.("jornada-fim");
      if (v.time >= prontoEm.t && !tela) J.ir("c2Praia");
    }
  });
  const contagem = () => { const N = nav(); return (N?.cargo?.length || 0); };
  const textoReunir = () => "Reúna vinte soldados no navio (" + Math.min(CAPITULO2.soldados, contagem()) + "/" + CAPITULO2.soldados + " a bordo)";
  return {
    c2Praia: { entrar() {
      J.capitulo2 = true; J.fim = false; J.etapa = 4; ligar();
      const st = nav()?.active, port = st?.port; if (!port) { J.objetivar("O porto do norte não foi encontrado."); return; }
      J.nevoa.revelar(port.land[0], port.land[1], 9); J.nevoa.revelar(port.water[0], port.water[1], 6);
      if (typeof updateInterface === "function") updateInterface();
      J.ui?.olhar(port.land[0], port.land[1]);
      J.falar(CAPITULO2_FALAS.praia, () => J.ir("c2Reunir"));
    } },
    c2Reunir: { entrar() { J.alvoIlha = false; const port = nav()?.states?.get("origem")?.port; J.objetivar(textoReunir(), port ? () => port.land : null); C.contou = -1; },
      tick() {
        const n = contagem(); if (n !== C.contou) { C.contou = n; J.objetivo = textoReunir(); J.ui?.objetivo(J.objetivo); }
        if (n >= CAPITULO2.soldados && !nav()?.inTransit) J.ir("c2Partida");
      } },
    c2Partida: { entrar() {
      J.objetivar("A travessia até a ilha das remessas");
      J.falar(CAPITULO2_FALAS.partida, () => { const e = nav()?.depart(); if (e) { showToast(e); J.ir("c2Reunir"); } else J.log.push("partida"); });
    } },
    c2Desembarque: { entrar() {
      const I = C.ilha, m = morador(); if (!I) return;
      objetivoIlha("Desembarque e fale com o morador da ilha", m ? () => [m.x, m.y] : null);
      if (m) { m.nextWalk = 1e12; const p = nav().states.get("enseada").port.land; m.irPara(p[0] + 1.5, p[1] + 2.5); }
    }, ilha(dt) {
      const m = morador(), p = nav().states.get("enseada").port.land;
      if (m && !m.rota.length && Math.hypot(m.x - p[0], m.y - p[1]) > 4 && C.ilha.w.time >= (C.reverEm || 0)) { m.irPara(p[0] + 1.5, p[1] + 2.5); C.reverEm = C.ilha.w.time + 2; }
      if (!m || Math.hypot(m.x - p[0], m.y - p[1]) < 5 || (C.esperaMorador = (C.esperaMorador || 0) + dt) > 20)
        J.falar(CAPITULO2_FALAS.ocupada, () => { if (m) { const [hx, hy] = m.home; m.irPara(hx, hy); m.nextWalk = C.ilha.w.time + 30; } J.ir("c2Patrulha"); });
    } },
    c2Patrulha: { entrar() {
      const I = C.ilha; objetivoIlha("Abra o caminho: enfrente a patrulha do Voss perto das primeiras casas", () => centro(I.patrulha) || [32.5, 27]);
    }, ilha() {
      const I = C.ilha; if (conferirDerrota()) return;
      if (!C.confrontou && grupoPerto(I.w, centro(I.patrulha) || [32.5, 27], 7.5)) { C.confrontou = true; J.log.push("cena: c2Confronto"); J.falar(CAPITULO2_FALAS.confronto); return; }
      if (mortos(I.patrulha)) J.falar(CAPITULO2_FALAS.depoisPatrulha, () => J.ir("c2Avanco"));
    } },
    c2Avanco: { entrar() {
      const I = C.ilha;
      // os do caminho correm para perto do navio: a última defesa diante das caixas
      for (const [k, u] of I.caminho.entries()) if (!u.dead) { const p = [I.praia[0] - 1.5 + k, I.praia[1] - 3.6]; I.w.orderMove(u, ...p); u.home = p; u.guardPoint = p; }
      objetivoIlha("Avancem juntos até a praia vermelha, onde o navio do Voss está atracado", () => I.praia);
    }, ilha() {
      const I = C.ilha; if (conferirDerrota()) return;
      if (grupoPerto(I.w, I.praia, 10)) { J.log.push("cena: c2PraiaVermelha"); J.falar(CAPITULO2_FALAS.praiaVermelha, () => J.ir("c2Batalha")); }
    } },
    c2Batalha: { entrar() {
      const I = C.ilha;
      objetivoIlha("Derrote os homens do Voss na praia (" + I.todos.filter(u => !u.dead).length + " restantes)", () => centro(I.todos) || I.praia);
    }, ilha() {
      const I = C.ilha; if (conferirDerrota()) return;
      const resto = I.todos.filter(u => !u.dead && u.hp > 0);
      const txt = "Derrote os homens do Voss na praia (" + resto.length + " restantes)"; if (J.objetivo !== txt) { J.objetivo = txt; J.ui?.objetivo(txt); }
      // os que sobram não ficam parados: vão ao encontro dos invasores mais próximos
      if (I.w.time >= (C.empurrarEm || 0)) { C.empurrarEm = I.w.time + 2; const alvos = vivos(I.w); for (const u of resto) if (!u.target && alvos.length) { const t = alvos.reduce((a, b) => Math.hypot(u.x - a.x, u.y - a.y) < Math.hypot(u.x - b.x, u.y - b.y) ? a : b); if (Math.hypot(u.x - t.x, u.y - t.y) < 16) I.w.attackWith({ members: [u] }, t); } }
      if (!resto.length) { C.silencio = I.w.time + 2.5; J.objetivo = "A praia fica em silêncio."; J.ui?.objetivo(J.objetivo); J.alvo = null; J.ir("c2Silencio"); }
    } },
    c2Silencio: { ilha() {
      const I = C.ilha, m = morador();
      if (I.w.time < C.silencio) return;
      if (m && !C.chamou) { C.chamou = true; m.nextWalk = 1e12; m.irPara(I.praia[0] + 1, I.praia[1] - .5); for (const n of I.w.neutralResidents) if (n !== m) n.nextWalk = I.w.time + 1; }
      objetivoIlha("Os moradores deixam os esconderijos", m ? () => [m.x, m.y] : null);
      if (!m || (!m.rota.length && Math.hypot(m.x - I.praia[0], m.y - I.praia[1]) < 3.5) || I.w.time > C.silencio + 25) J.ir("c2Retomada");
    } },
    c2Retomada: { entrar() {
      J.falar(CAPITULO2_FALAS.retomada, () => { C.ilha.bandeiras = false; J.log.push("bandeiras arriadas"); J.ir("c2Registro"); });
    } },
    c2Registro: { entrar() {
      J.falar(CAPITULO2_FALAS.registro, () => J.ir("fimCapitulo2"));
    } },
    fimCapitulo2: { entrar() {
      J.capitulo2Concluido = true; J.fim = true; J.registroRemessas = true; J.alvo = null; J.alvoIlha = false;
      for (const n of C.ilha?.w.neutralResidents || []) n.nextWalk = (C.ilha.w.time || 0) + 4;
      J.objetivar("Capítulo 2 concluído. A ilha está livre; o registro aponta outros portos.");
      J.ui?.fimEtapa({ titulo: "Fim do Capítulo 2", texto: "A Ilha das Remessas foi retomada. O navio está pronto para voltar; o do Voss ficou em silêncio, sem suas bandeiras." });
    } }
  };
}
function centro(lista) {
  const vivos = (lista || []).filter(u => !u.dead && u.hp > 0); if (!vivos.length) return null;
  return [vivos.reduce((s, u) => s + u.x, 0) / vivos.length, vivos.reduce((s, u) => s + u.y, 0) / vivos.length];
}
// ---------- desenhos da ilha ocupada ----------
function desenharCaixa(ctx, c, I) {
  const [x, y] = project(c[0], c[1]), z = c[2] * 13; ctx.save(); ctx.translate(Math.round(x), Math.round(y - z));
  polygon(ctx, [[-11, -6], [0, -12], [11, -6], [0, 0]], "#a8783e", "#2a1a0e", 2);
  polygon(ctx, [[-11, -6], [0, 0], [0, 12], [-11, 6]], "#7a5228", "#2a1a0e", 2);
  polygon(ctx, [[0, 0], [11, -6], [11, 6], [0, 12]], "#5e3c1c", "#2a1a0e", 2);
  ctx.fillStyle = "#2a1a0e"; ctx.fillRect(-7, 1, 5, 1); ctx.fillRect(3, 1, 5, 1);
  ctx.fillStyle = I.bandeiras ? "#8a1f1f" : "#c9b27a"; ctx.fillRect(-7, -1, 3, 3);        // a marca das remessas
  ctx.restore(); return null;
}
function desenharCanoa(ctx, p) {
  const [x, y] = project(p[0], p[1]); ctx.save(); ctx.translate(Math.round(x), Math.round(y));
  polygon(ctx, [[-22, -2], [-14, -7], [16, -9], [24, -5], [16, 3], [-14, 4]], "#5b3a22", "#1e120a", 2);
  polygon(ctx, [[-13, -4], [15, -6], [14, 0], [-12, 1]], "#2c1c10");
  line(ctx, [[-4, -3], [10, 6]], "#8a6238", 2);                      // um remo largado
  ctx.restore(); return null;
}
function desenharFumaca(ctx, p, time) {
  const [x, y] = project(p[0], p[1]); ctx.save();
  for (let k = 0; k < 6; k++) {
    const f = (time * .18 + k / 6) % 1, px = x + Math.sin(f * 5 + k) * 6 + f * 10, py = y - 30 - f * 70, r = 5 + f * 11;
    ctx.globalAlpha = (1 - f) * .45; ctx.fillStyle = f < .3 ? "#4a4440" : "#6e6a66";
    ctx.fillRect(Math.round(px - r), Math.round(py - r * .7), Math.round(r * 2), Math.round(r * 1.4));
  }
  ctx.restore(); return null;
}
// a ilha tem tempo próprio: as cenas do capítulo recebem o passo do mapa ativo
Ganchos.camada(Village.prototype, "update", "capitulo2:ilha", base => function (dt) {
  const r = base.call(this, dt);
  if (this.jornada?.cap2 && !this.jornada.cap2.ligado && !this.world) this.jornada.cap2.ligar();
  if (this.expeditionIsland && !this.world && typeof NavegacaoV133 !== "undefined") {
    const J = NavegacaoV133.states?.get("origem")?.world?.jornada;
    if (J?.cap2?.ilha?.w === this && !J.dialogo && this._travelState?.active !== false) J.cap2.cena?.(J, dt);
  }
  return r;
});
// marcador do objetivo também na ilha (a névoa da Jornada é só do mapa de origem)
Ganchos.camada(globalThis, "drawParticles", "capitulo2:marcador", base => function (ctx, view) {
  base(ctx, view);
  const w = view?.village; if (!w?.expeditionIsland || typeof NavegacaoV133 === "undefined") return;
  const J = NavegacaoV133.states?.get("origem")?.world?.jornada; if (!J?.alvoIlha || J.dialogo || NavegacaoV133.inTransit) return;
  const alvo = typeof J.alvo === "function" ? J.alvo() : J.alvo; if (!alvo) return;
  const [x, y] = project(alvo[0], alvo[1]), b = Math.sin(w.time * 4) * 3;
  ctx.save(); ctx.fillStyle = "#e9c44a"; ctx.strokeStyle = "#3a2a1a"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, y - 46 + b); ctx.lineTo(x - 8, y - 60 + b); ctx.lineTo(x + 8, y - 60 + b); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
});

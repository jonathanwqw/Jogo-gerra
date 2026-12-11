"use strict";
// Multiplayer — etapa 2: conexão do navegador com o servidor de salas.
// Fluxo: Criar sala / Entrar com código → os dois tocam "Pronto" → o servidor manda "comecar"
// com a semente → a página recarrega com ?semente=&sala=&chave= (mundo novo, idêntico nos dois)
// → ao carregar, pede "voltar" e recebe os turnos (o mesmo caminho serve para reconectar).
const Rede = (() => {
  const CHAVE_LOCAL = "aldeia-sala";
  function urlPadrao() {
    if (typeof location === "undefined" || !location.host) return null;
    return (location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws";
  }
  const PULSO_MS = 1_000, SEM_RESPOSTA_MS = 15_000, PRAZO_SONDAGEM_MS = 8_000, PRAZO_VOLTA_MS = 5 * 60_000;
  const PRAZO_LOTE_MS = 1_000, PRAZO_ENTRADA_MS = 15_000, MAX_PEDIDOS_LOTE = 3;
  const MAX_ORDENS_PENDENTES = 96, MAX_ENVIOS_ORDENS = 24, PRAZO_ORDEM_MS = 1_500, MAX_MENSAGEM_ORDEM = 24 * 1024;
  const idValido = id => typeof id === "string" && /^[a-f0-9]{32}$/.test(id);
  function gerarId() {
    const bytes = new Uint8Array(16);
    if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
    else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    return Array.from(bytes, n => n.toString(16).padStart(2, "0")).join("");
  }
  let urlBase = null; // http(s)://host do servidor de salas (mesmo host do WebSocket)
  const urlHttp = rota => (urlBase || "") + "/" + rota;
  const versaoLocal = () => typeof VERSAO_REDE !== "undefined" ? VERSAO_REDE : (typeof VERSAO_JOGO !== "undefined" ? VERSAO_JOGO : null);
  let perfilLocal;
  const chaveTrofeusVisitante = () => "aldeia-trofeus-visitante:" + perfilLocal;
  function lerTrofeusVisitante() {
    try { return JSON.parse(localStorage.getItem(chaveTrofeusVisitante())) || undefined; } catch { return undefined; }
  }
  function guardarTrofeusVisitante(recibo) {
    if (!perfilLocal || !Number.isSafeInteger(recibo?.trofeus) || recibo.trofeus <= (lerTrofeusVisitante()?.trofeus || 0) ||
        !/^[a-f0-9]{64}$/.test(recibo.assinatura || "")) return;
    try { localStorage.setItem(chaveTrofeusVisitante(), JSON.stringify(recibo)); } catch { /* saldo continua no servidor */ }
  }
  function perfilPresenca() {
    if (!perfilLocal) {
      try { perfilLocal = localStorage.getItem("aldeia-perfil-presenca"); } catch (e) { /* sessão sem armazenamento */ }
      if (!idValido(perfilLocal)) {
        perfilLocal = gerarId();
        try { localStorage.setItem("aldeia-perfil-presenca", perfilLocal); } catch (e) { /* apenas nesta sessão */ }
      }
    }
    let bandeira = null;
    if (typeof Bandeiras !== "undefined") {
      try { bandeira = JSON.parse(localStorage.getItem("aldeia-bandeira")); } catch (e) { /* usa padrão */ }
      bandeira = Bandeiras.normalizar(bandeira || Bandeiras.sortear(7));
    }
    const drive = typeof DriveJogador !== "undefined" && DriveJogador.ativo ? DriveJogador : null;
    const jogador = typeof DriveJogador !== "undefined" ? DriveJogador : null;
    return { perfil: perfilLocal, bandeira, backupDrive: Boolean(drive), recibo: drive?.recibo, reciboVisitante: lerTrofeusVisitante(),
      ticketRanking: jogador?.ticketRanking, reciboRanking: jogador?.reciboRanking };
  }
  function conectar(url = urlPadrao(), eventos = {}) {
    const Ws = typeof WebSocket !== "undefined" ? WebSocket : null;
    if (!Ws || !url) throw new Error("Sem WebSocket neste ambiente.");
    try { const u = new URL(url); urlBase = (u.protocol === "wss:" ? "https://" : "http://") + u.host; } catch (e) { urlBase = ""; }
    const fila = [], info = { codigo: null, voce: null, semente: null, chave: null, jogadores: [], partida: null, chat: [], casasCampeonato: 0, alinharAte: null, alinhadoEnviado: false, esperandoSeguir: false, progressoOutro: null, fluxoTurnos: null };
    let ws = null, fechadoDePropósito = false, tentativas = 0, voltarPedido = null, mundo = null, ultimoProgresso = 0;
    let resolverAbandono = null, resultado = null;
    let proximaTentativa = null, pulso = null, desconectouEm = null, ultimaResposta = 0, sondagemEm = null, entradaEm = null;
    const emitir = (nome, dado) => { try { eventos[nome] && eventos[nome](dado, info); } catch (e) { console.warn("evento", nome, e); } };
    const mandar = m => { if (info.encerrada || info.reconstruindo) return false; const t = JSON.stringify(m); if (ws?.readyState === 1 && (!voltarPedido || info.retomada)) { ws.send(t); return true; }
      if (!voltarPedido) fila.push(t);
      return false; };
    const ordensPendentes = new Map();
    let chaveFilaOrdens = null, enviosDeOrdem = [];
    function guardarOrdensPendentes() {
      if (!chaveFilaOrdens) return;
      try {
        if (!ordensPendentes.size) sessionStorage.removeItem(chaveFilaOrdens);
        else sessionStorage.setItem(chaveFilaOrdens, JSON.stringify([...ordensPendentes.values()].map(p => p.mensagem)));
      } catch (e) { /* conserva a fila em memória durante reconexões */ }
    }
    function prepararFilaOrdens(codigo, chave) {
      const novaChave = "aldeia-ordens-online:" + codigo + ":" + chave;
      if (novaChave === chaveFilaOrdens) return;
      ordensPendentes.clear();
      chaveFilaOrdens = novaChave;
      let dados;
      try { dados = JSON.parse(sessionStorage.getItem(chaveFilaOrdens)); }
      catch (e) { return; }
      if (!Array.isArray(dados)) return;
      for (const m of dados.slice(0, MAX_ORDENS_PENDENTES)) {
        if (m?.t === "ordem" && idValido(m.id) && ProtocoloRede.validar(m.ordem)) ordensPendentes.set(m.id, { mensagem: m });
      }
    }
    function enviarOrdensPendentes() {
      if (!info.retomada || info.esperandoSeguir || info.adotando || info.partida?.espera || info.partida?.falhaSimulacao || ws?.readyState !== 1) return;
      const agora = Date.now();
      enviosDeOrdem = enviosDeOrdem.filter(t => agora - t < 1000);
      for (const p of ordensPendentes.values()) {
        if (enviosDeOrdem.length >= MAX_ENVIOS_ORDENS) break;
        if (p.socket === ws && agora < p.reenviarEm) continue;
        if (!mandar(p.mensagem)) break;
        p.socket = ws;
        p.reenviarEm = agora + PRAZO_ORDEM_MS;
        enviosDeOrdem.push(agora);
      }
    }
    function enfileirarOrdem(ordem) {
      if (!voltarPedido) return mandar({ t: "ordem", ordem });
      if (info.encerrada || info.reconstruindo || ordensPendentes.size >= MAX_ORDENS_PENDENTES) return false;
      if (!ProtocoloRede.validar(ordem)) return false;
      let id;
      do { id = gerarId(); } while (ordensPendentes.has(id));
      const mensagem = { t: "ordem", id, ordem };
      const texto = JSON.stringify(mensagem);
      const bytes = typeof TextEncoder === "function" ? new TextEncoder().encode(texto).length : texto.length * 3;
      if (bytes > MAX_MENSAGEM_ORDEM) return false;
      ordensPendentes.set(id, { mensagem });
      guardarOrdensPendentes();
      enviarOrdensPendentes();
      return true;
    }
    function receberOrdemResultado(m) {
      const p = ordensPendentes.get(m.id);
      if (!p) return;
      if (m.estado === "aguarde") {
        p.reenviarEm = Date.now() + PRAZO_ORDEM_MS;
        return;
      }
      if (m.estado !== "recusada" && (m.estado !== "confirmada" || !Number.isSafeInteger(m.turno) || m.turno < 0)) return;
      ordensPendentes.delete(m.id);
      guardarOrdensPendentes();
      if (m.estado === "recusada" && typeof showToast === "function") showToast(String(m.motivo || "A ordem foi recusada."));
      enviarOrdensPendentes();
    }
    function encerrar(m) {
      info.encerrada = true; info.esperandoSeguir = true;
      info.motivoFim = m.mensagem || (m.motivo === "abandono" ? "O adversário abandonou a partida." : "Fim de partida.");
      info.partida?.interromper(); fechadoDePropósito = true; pararRecuperacao();
      if (!m.podeRetomar) {
        ordensPendentes.clear(); guardarOrdensPendentes();
        try { localStorage.removeItem("aldeia-partida-online"); } catch (e) { /* sem armazenamento */ }
      }
    }
    let falhaReportada = null, falhaReportadaEm = 0;
    function avisarFalhaSimulacao(passo, msg) {
      const agora = Date.now();
      if (falhaReportada === passo && agora - falhaReportadaEm < 5_000) return;
      if (mandar({ t: "erro-sim", passo, msg: String(msg).slice(0, 160) })) {
        falhaReportada = passo;
        falhaReportadaEm = agora;
      }
    }
    let alinhamento = null, hashAlinhamento = null, hashEnviadoEm = null, ultimoPassoAvisado = -20;
    function definirAlinhamento(id, ate) {
      if (!Number.isSafeInteger(id) || id < 1 || !Number.isSafeInteger(ate) || ate < -1) return false;
      if (alinhamento !== null && id < alinhamento) return false;
      if (id === alinhamento) return info.esperandoSeguir && info.alinharAte === ate;
      alinhamento = id;
      if (info.partida) info.partida.limiteAlinhamento = (ate + 1) * Lockstep.PASSOS_POR_TURNO;
      info.alinharAte = ate; info.esperandoSeguir = true; info.alinhadoEnviado = false;
      info.progressoOutro = null; hashAlinhamento = null; hashEnviadoEm = null; ultimoPassoAvisado = -20;
      return true;
    }
    // Confirma só o passo exato pedido. Uma confirmação perdida pode ser reenviada sem mudar a partida.
    function verificarAlinhamento() {
      const p = info.partida;
      if (info.encerrada || info.reconstruindo || info.adotando || !p || p.espera) return;
      if (p.falhaSimulacao) {
        avisarFalhaSimulacao(p.falhaSimulacao.passo, p.falhaSimulacao.msg);
        return;
      }
      if (alinhamento === null || !info.esperandoSeguir || !Number.isSafeInteger(info.alinharAte)) return;
      const passo = Lockstep.numeroPasso;
      if (passo < (info.alinharAte + 1) * Lockstep.PASSOS_POR_TURNO) {
        if (passo >= ultimoPassoAvisado + 20 && mandar({ t: "progresso-alinhamento", alinhamento, passo })) ultimoPassoAvisado = passo;
        return;
      }
      if (p.turnoRecebido < info.alinharAte || passo !== (info.alinharAte + 1) * Lockstep.PASSOS_POR_TURNO) return;
      const agora = Date.now();
      if (hashEnviadoEm !== null && agora - hashEnviadoEm < 5_000) return;
      hashAlinhamento ||= Lockstep.hashEPartes(mundo || p.mundo);
      const { h, partes } = hashAlinhamento;
      if (mandar({ t: "alinhado", alinhamento, passo, h, partes })) {
        info.alinhadoEnviado = true;
        hashEnviadoEm = agora;
      }
    }
    let ultimoTurnoServidor = -1, pedidoLote = null;
    function pedirFaltantes() {
      const p = info.partida;
      if (!p || !info.retomada || info.baseAPegar != null) return;
      if (ultimoTurnoServidor <= p.turnoRecebido) {
        pedidoLote = null; p.pedindoFalta = false;
        return;
      }
      const desde = p.turnoRecebido + 1;
      const agora = Date.now();
      if (!pedidoLote || pedidoLote.desde !== desde) {
        pedidoLote = { desde, tentativas: 0, comecouEm: agora, repetirEm: agora };
      }
      if (agora < pedidoLote.repetirEm) return;
      if (agora - pedidoLote.comecouEm >= PRAZO_VOLTA_MS) {
        const fim = { t: "fim", motivo: "conexao", podeRetomar: true, mensagem: "Os turnos pendentes demoraram. Volte ao menu para tentar retomar." };
        encerrar(fim); emitir("fim", fim); ws?.close(); return;
      }
      if (pedidoLote.tentativas >= MAX_PEDIDOS_LOTE) {
        reiniciarTransporte(ws, "turnos sem resposta");
        return;
      }
      if (mandar({ t: "turnos", desde })) {
        p.pedindoFalta = true;
        // Lotes atrasados podem chegar pelo mesmo socket. Aumenta a espera antes de trocar o transporte.
        pedidoLote.repetirEm = agora + PRAZO_LOTE_MS * 2 ** pedidoLote.tentativas;
        pedidoLote.tentativas++;
      }
    }
    function receberTurno(n, ordens) {
      const p = info.partida; if (!p) return;
      ultimoTurnoServidor = Math.max(ultimoTurnoServidor, n);
      p.receber(n, ordens);
      pedirFaltantes();
    }
    function receberHistorico(m) {
      const p = info.partida; if (!p) return;
      if (Number.isSafeInteger(m.ate)) ultimoTurnoServidor = Math.max(ultimoTurnoServidor, m.ate);
      for (const t of m.turnos) p.receber(t.n, t.ordens);
      pedirFaltantes();
    }
    function reconstruir(m) {
      if (info.reconstruindo) return;
      info.reconstruindo = true; info.esperandoSeguir = true;
      info.partida?.interromper();
      fechadoDePropósito = true; pararRecuperacao();
      const busca = new URLSearchParams(location.search);
      busca.set("semente", String(m.semente ?? info.semente));
      busca.set("eu", String(m.voce ?? info.voce));
      if ("?" + busca.toString() === location.search) location.reload();
      else location.replace("?" + busca.toString());
    }
    // V193: último recurso quando os dois não se alinham nem refazendo a partida — este aparelho
    // (jogador 1) manda uma cópia do estado; os dois recarregam e adotam a MESMA cópia.
    async function transferirFoto(url, opcoes, ler, ausenteTemporario = false) {
      for (const espera of [0, 400, 1200]) {
        if (espera) await new Promise(resolve => setTimeout(resolve, espera));
        if (fechadoDePropósito) throw new Error("partida fechada");
        const controlador = new AbortController();
        const prazo = setTimeout(() => controlador.abort(), 8000);
        try {
          const resposta = await fetch(url, { ...opcoes, signal: controlador.signal });
          if (resposta.ok) return await ler(resposta);
          const erro = new Error("HTTP " + resposta.status);
          erro.definitivo = resposta.status < 500 && resposta.status !== 429 && !(ausenteTemporario && resposta.status === 404);
          throw erro;
        } catch (erro) {
          if (erro.definitivo) throw erro;
          if (espera === 1200) {
            erro.transferenciaTemporaria = true;
            throw erro;
          }
          emitir("recuperando-foto", { espera, motivo: erro.message });
        } finally { clearTimeout(prazo); }
      }
    }
    let enviandoFoto = false;
    async function enviarFoto(m) {
      if (enviandoFoto) return;
      const p = info.partida, v = mundo || p?.mundo;
      if (!p || !v || Lockstep.numeroPasso !== m.passo) return mandar({ t: "foto-falhou", motivo: "passo" });
      enviandoFoto = true;
      try {
        let corpo = JSON.stringify(Lockstep.foto(v)), tipo = "application/json";
        if (typeof CompressionStream === "function" && typeof Response === "function") {
          corpo = await new Response(new Blob([corpo]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer(); tipo = "application/gzip";
        }
        await transferirFoto(urlHttp("foto") + "?codigo=" + encodeURIComponent(info.codigo) + "&chave=" + encodeURIComponent(info.chave) + "&passo=" + m.passo,
          { method: "POST", headers: { "content-type": tipo }, body: corpo }, () => true);
      } catch (e) { console.warn("cópia do estado não enviada", e); mandar({ t: "foto-falhou", motivo: String(e && e.message || e).slice(0, 80) }); }
      finally { enviandoFoto = false; }
    }
    // V193: a sala passou a valer a partir de uma cópia (turno base): baixa, adota e segue dali
    let baseComNovaConexao = null;
    async function adotarBase(base, naPagina = false) {
      const p = info.partida, v = mundo || p?.mundo;
      if (!p || !v || info.adotando || info.baseAdotada === base.passo) { if (p && info.baseAdotada === base.passo) p.espera = false; return; }
      info.adotando = true; p.espera = true; emitir("adotando", base);
      try {
        const f = await transferirFoto(urlHttp("foto") + "?codigo=" + encodeURIComponent(info.codigo) + "&chave=" + encodeURIComponent(info.chave),
          { cache: "no-store" }, resposta => resposta.json(), true);
        if (fechadoDePropósito) return;
        if (f.passo !== (base.turno + 1) * Lockstep.PASSOS_POR_TURNO) throw new Error("cópia de outro passo");
        if (!Lockstep.adotar(v, f)) throw new Error("cópia de outra partida");
        if (!p.base(base.turno)) throw new Error("turno " + p.turnoRecebido + " já passou da cópia " + base.turno);
        info.adotando = false; info.baseAdotada = base.passo; info.baseAPegar = null; p.espera = false;
        if (naPagina) {
          if (!v.result) resultado = null;
          if (typeof setSelection === "function") setSelection({ kind: "none" }, false);
        }
        if (!info.esperandoSeguir) info.copiando = false;
        emitir("adotou", base);
        verificarAlinhamento(); pedirFaltantes();
      } catch (e) {
        info.adotando = false;
        if (fechadoDePropósito) return;
        if (e.transferenciaTemporaria && baseComNovaConexao !== base.passo && ws?.readyState === 1) {
          baseComNovaConexao = base.passo;
          reiniciarTransporte(ws, "cópia da partida sem resposta");
          return;
        }
        if (naPagina) { reconstruir({}); return; }
        const fim = { t: "fim", motivo: "dessincronia", mensagem: "Não foi possível copiar o estado da partida (" + String(e && e.message || e).slice(0, 60) + "). Volte ao menu." };
        encerrar(fim); emitir("fim", fim);
        ws?.close();
      }
    }
    function pedirVolta(socket) {
      if (!voltarPedido || socket?.readyState !== 1) return;
      const p = info.partida;
      entradaEm = Date.now();
      socket.send(JSON.stringify({ t: "voltar", ...voltarPedido, ...perfilPresenca(), versao: versaoLocal(), copiaDireta: true, desde: p ? p.turnoRecebido + 1 : 0 }));
    }
    function pararRecuperacao() {
      clearTimeout(proximaTentativa); proximaTentativa = null;
      clearInterval(pulso); pulso = null;
      globalThis.removeEventListener?.("online", reavaliar);
      globalThis.document?.removeEventListener?.("visibilitychange", aoVoltarParaAba);
    }
    function aoVoltarParaAba() {
      if (document.visibilityState === "visible") reavaliar();
    }
    function sondar(socket) {
      const turnosAplicados = info.partida && info.retomada ? Math.floor(Lockstep.numeroPasso / Lockstep.PASSOS_POR_TURNO) : undefined;
      socket.send(JSON.stringify({ t: "ping", turnosAplicados }));
    }
    function reavaliar() {
      if (fechadoDePropósito || !voltarPedido) return;
      sondagemEm = null;
      if (!ws || ws.readyState >= 2) {
        clearTimeout(proximaTentativa); proximaTentativa = null; abrir();
      } else if (ws.readyState === 1) {
        sondar(ws);
      }
    }
    function reiniciarTransporte(socket, motivo) {
      if (!socket || socket !== ws) return;
      emitir("recuperando-conexao", { motivo });
      tratarQueda(socket);
      try { socket.close(4002); } catch { /* a conexão já fechou */ }
    }
    function tratarQueda(socket, evento) {
      if (socket !== ws) return;
      ws = null; entradaEm = null; falhaReportada = null; info.retomada = false; info.jogadores = [];
      if (pedidoLote) { pedidoLote.tentativas = 0; pedidoLote.repetirEm = Date.now(); }
      emitir("fechada");
      if (fechadoDePropósito || !voltarPedido) return;
      desconectouEm ??= Date.now();
      if (evento?.code === 4001 || Date.now() - desconectouEm >= PRAZO_VOLTA_MS) {
        const mensagem = evento?.code === 4001 ? "Esta partida foi aberta em outra aba ou aparelho." : "A sala ficou sem conexão por muito tempo. Volte ao menu para verificar a partida.";
        const fim = { t: "fim", motivo: "conexao", podeRetomar: evento?.code !== 4001, mensagem };
        encerrar(fim); emitir("fim", fim); return;
      }
      const espera = Math.min(2000, 200 * 2 ** Math.min(tentativas++, 4)) + Math.floor(Math.random() * 100);
      proximaTentativa = setTimeout(() => { proximaTentativa = null; abrir(); }, espera);
      emitir("reconectando", { espera, tentativa: tentativas });
    }
    function abrir() {
      if (fechadoDePropósito || info.encerrada || (ws && ws.readyState <= 1)) return;
      const socket = ws = new Ws(url);
      ultimaResposta = Date.now();
      sondagemEm = null;
      if (voltarPedido) info.retomada = false;
      socket.onopen = () => {
        if (socket !== ws) return;
        ultimaResposta = Date.now();
        info.jaConectou = true;
        if (voltarPedido) pedirVolta(socket);
        else while (fila.length) socket.send(fila.shift());
        emitir("aberta");
      };
      socket.onerror = () => { if (socket === ws) emitir("falha"); };
      socket.onclose = evento => tratarQueda(socket, evento);
      socket.onmessage = async ev => {
        if (socket !== ws) return;
        ultimaResposta = Date.now();
        let m; try { m = JSON.parse(typeof ev.data === "string" ? ev.data : String(ev.data)); } catch (e) { return; }
        if (info.encerrada) return;
        sondagemEm = null;
        switch (m.t) {
          case "copia-trofeus": case "trofeu":
            if (typeof DriveJogador !== "undefined") DriveJogador.guardarTrofeus(m.recibo);
            if (m.t === "trofeu") { info.ganhouTrofeu = m.quantidade === 2 ? 2 : 1; info.casasGanhas = m.premio || 0; info.kitsGanhos = m.bonus || []; }
            break;
          case "copia-trofeus-visitante": guardarTrofeusVisitante(m.recibo); break;
          case "chat-historico": info.chat = m.mensagens || []; break;
          case "chat": info.chat = [...info.chat.slice(-39), m.mensagem]; break;
          case "bau-campeonato":
            info.casasCampeonato = m.casas; info.kitsCampeonato = m.kits;
            info.catalogoCampeonato = m.catalogo; info.kitUsado = m.kitUsado; break;
          case "casa-campeonato-aviso":
            if (typeof showToast === "function") showToast(m.mensagem);
            break;
          case "copia-presenca": if (typeof DriveJogador !== "undefined") DriveJogador.receberRecibo(m.recibo); break;
          case "sala":
            Object.assign(info, { codigo: m.codigo, voce: m.voce, semente: m.semente, chave: m.chave, jogadores: m.jogadores });
            try { localStorage.setItem(CHAVE_LOCAL, JSON.stringify({ codigo: m.codigo, chave: m.chave })); } catch (e) { /* sem armazenamento */ }
            break;
          case "jogadores": case "caiu": case "voltou": info.jogadores = m.jogadores || info.jogadores;
            if (m.copiando) info.copiando = true;
            if (m.t === "caiu") { info.caiuEm = Date.now(); info.esperaMs = m.esperaMs; info.motivoDesconexao = m.motivo || null; info.versaoEsperada = m.versaoEsperada || null; }
            else if (m.t === "voltou") { info.caiuEm = null; info.motivoDesconexao = null; info.versaoEsperada = null; } break;
          case "pong":
            if (info.retomada && m.jogadores) info.jogadores = m.jogadores;
            if (m.fluxoTurnos !== undefined) info.fluxoTurnos = m.fluxoTurnos;
            if (Number.isSafeInteger(m.ate)) {
              ultimoTurnoServidor = Math.max(ultimoTurnoServidor, m.ate);
              pedirFaltantes();
            }
            break;
          case "retomar": {
            const sala = salaDaURL();
            if (sala && (sala.semente !== m.semente || sala.eu !== m.voce)) { reconstruir(m); return; }
            info.retomada = true; entradaEm = null;
            info.fluxoTurnos = m.fluxoTurnos ?? null;
            info.recuperandoSala = m.recuperando === true;
            desconectouEm = null;
            alinhamento = null;
            info.alinharAte = null; info.esperandoSeguir = Boolean(m.alinhamentoPendente); info.alinhadoEnviado = false;
            if (info.partida) info.partida.limiteAlinhamento = m.alinhamentoPendente ? Lockstep.numeroPasso : null;
            if (!m.alinhamentoPendente) { info.copiando = false; if (typeof Multijogador !== "undefined") Multijogador.dessinc = false; }
            Object.assign(info, { codigo: m.codigo, voce: m.voce, semente: m.semente, jogadores: m.jogadores });
            info.motivoDesconexao = null; info.versaoEsperada = null;
            tentativas = 0;
            if (resultado && !m.alinhamentoPendente) mandar(resultado);
            if (resolverAbandono) mandar({ t: "abandonar" });
            // V193: com cópia a adotar, nada anda (nem os turnos de antes dela) até adotar
            if (m.base && info.baseAdotada !== m.base.passo && info.partida) { info.partida.espera = true; info.baseAPegar = m.base.turno; }
            receberHistorico(m);
            if (m.base && info.baseAdotada !== m.base.passo) { info.copiando = true; adotarBase(m.base); }
            enviarOrdensPendentes();
            break;
          }
          case "ordem-resultado": receberOrdemResultado(m); break;
          case "fluxo-turnos": info.fluxoTurnos = m.estado ?? null; break;
          case "faltantes": receberHistorico(m); break;
          case "turno": receberTurno(m.n, m.ordens); break;
          case "alinhar":
            if (!definirAlinhamento(m.alinhamento, m.ate)) return;
            info.jogadores = m.jogadores || info.jogadores;
            verificarAlinhamento();
            break;
          case "seguir":
            if (m.alinhamento !== alinhamento || !info.esperandoSeguir || !Number.isSafeInteger(info.alinharAte)) return;
            if (m.conferido !== true || !info.alinhadoEnviado || m.passo !== (info.alinharAte + 1) * Lockstep.PASSOS_POR_TURNO) {
              if (voltarPedido) reiniciarTransporte(socket, "confirmação de sincronia incompleta");
              return;
            }
            if (info.partida) info.partida.limiteAlinhamento = null;
            info.jogadores = m.jogadores || info.jogadores; info.alinharAte = null; info.esperandoSeguir = false; info.progressoOutro = null; info.copiando = false; info.recuperandoSala = false;
            if (resultado) mandar(resultado);
            enviarOrdensPendentes();
            if (typeof Multijogador !== "undefined") Multijogador.dessinc = false;
            break;
          case "fim":
            if (m.motivo === "abandono") {
              if (m.perdedor === info.voce) m.mensagem = "Você abandonou a partida.";
              else if (m.trofeus === 1 || m.trofeus === 2) info.trofeusAbandono = m.trofeus;
            }
            encerrar(m);
            resolverAbandono?.(true);
            break;
          case "progresso": info.progressoOutro = m.fracao; break;
          case "adotar-copia":
            if (!m.base || info.baseAdotada === m.base.passo || !definirAlinhamento(m.alinhamento, m.base.turno)) return;
            info.copiando = true; info.baseAPegar = m.base.turno;
            adotarBase(m.base, true);
            break;
          case "refazer": reconstruir(m); break;
          case "foto": info.copiando = true; enviarFoto(m); break;
          case "erro":
            if (voltarPedido) {
              const fim = { t: "fim", motivo: "sala", mensagem: m.motivo || "O servidor não conseguiu retomar esta partida. Volte ao menu e crie outra sala." };
              encerrar(fim); emitir("fim", fim); return;
            }
            break;
          case "versao": { // atualiza uma vez; se continuar incompatível, explica em vez de prender o carregamento
            const atualizou = await atualizarVersao(m.atual);
            if (!atualizou) {
              const local = versaoLocal() || "desconhecida";
              const fim = { t: "fim", motivo: "versao", mensagem: `O jogo carregado (${local}) não corresponde à versão do servidor (${m.atual || "desconhecida"}). Atualize a página ou limpe o cache do jogo e volte ao menu.` };
              encerrar(fim); emitir("fim", fim); return;
            }
            return;
          }
        }
        emitir(m.t, m);
      };
    }
    abrir();
    return {
      info,
      ola: nome => mandar({ t: "ola", nome, ...perfilPresenca(), versao: versaoLocal() }),
      convidar: id => mandar({ t: "convidar", para: id }),
      responder: (cid, aceito) => mandar({ t: "responder", cid, aceito }),
      criar: nome => mandar({ t: "criar", nome, ...perfilPresenca() }),
      entrar: (codigo, nome) => mandar({ t: "entrar", codigo, nome, ...perfilPresenca() }),
      pronto: (sim = true) => mandar({ t: "pronto", pronto: sim }),
      voltar(codigo, chave) {
        const primeira = !voltarPedido;
        info.chave = chave; voltarPedido = { codigo, chave };
        prepararFilaOrdens(codigo, chave);
        pedirVolta(ws);
        if (!primeira) return;
        globalThis.addEventListener?.("online", reavaliar);
        globalThis.document?.addEventListener?.("visibilitychange", aoVoltarParaAba);
        pulso = setInterval(() => {
          const socket = ws;
          if (!socket || globalThis.document?.visibilityState === "hidden") return;
          const agora = Date.now();
          if (entradaEm !== null && agora - entradaEm >= PRAZO_ENTRADA_MS) {
            reiniciarTransporte(socket, "retomada sem confirmação");
            return;
          }
          pedirFaltantes();
          verificarAlinhamento();
          enviarOrdensPendentes();
          if (socket !== ws || info.encerrada) return;
          if (agora - ultimaResposta >= SEM_RESPOSTA_MS) sondagemEm ??= agora;
          // Ao voltar de uma suspensão, dê ao socket uma sondagem nova antes de trocá-lo.
          if (sondagemEm !== null && agora - sondagemEm >= PRAZO_SONDAGEM_MS) {
            reiniciarTransporte(socket, "servidor sem resposta");
          } else if (socket.readyState === 1) sondar(socket);
        }, PULSO_MS);
      },
      atividade: (tempos, solo = false, nome) => mandar({ t: "atividade", tempos, solo, nome, ...perfilPresenca() }),
      abandonar() {
        if (info.encerrada) return Promise.resolve(true);
        if (resolverAbandono) return Promise.resolve(false);
        return new Promise(resolve => {
          const timeout = setTimeout(() => resolverAbandono?.(false), 8000);
          resolverAbandono = confirmado => {
            clearTimeout(timeout); resolverAbandono = null; resolve(confirmado);
          };
          if (!mandar({ t: "abandonar" })) reavaliar();
        });
      },
      chat: texto => mandar({ t: "chat", texto }),
      kitCampeonato: tipo => mandar({ t: "kit-campeonato", tipo }),
      casaCampeonato: (x, y) => mandar({ t: "casa-campeonato", x, y }),
      ordem: enfileirarOrdem,
      hash: (passo, h) => mandar({ t: "hash", passo, h }),
      progresso: fracao => { const agora = Date.now(); if (agora - ultimoProgresso > 300) { ultimoProgresso = agora; mandar({ t: "progresso", fracao }); } },
      verificarAlinhamento,
      // liga a simulação local aos turnos da sala
      jogar(v) {
        if (typeof Multijogador !== "undefined" && Multijogador.mundo) v = Multijogador.mundo;
        mundo = v;
        Lockstep.aoPremioCasa = (id, colocada) => mandar({ t: "casa-colocada", id, colocada });
        info.partida = Lockstep.partida(v, { enviarHash: (p, h, partes) => mandar({ t: "hash", passo: p, h, partes }), aoAvancar: () => verificarAlinhamento(),
          aoResultado: (passo, vencedor) => {
            if (typeof DriveJogador === "undefined" || !DriveJogador.ticketRanking) return;
            resultado = { t: "resultado", passo, vencedor, h: Lockstep.hash(v) };
            mandar(resultado);
          } });
        info.partida.mundo = v; Lockstep.partidaAtual = info.partida;
        Lockstep.aoErro = avisarFalhaSimulacao;
        return info.partida;
      },
      fechar: () => { fechadoDePropósito = true; pararRecuperacao(); try { ws?.close(); } catch (e) { /* ok */ } },
      get aberta() { return Boolean(ws && ws.readyState === 1); }
    };
  }
  // tira a versão guardada pelo navegador e abre a nova (uma vez por versão, para não ficar em laço)
  async function atualizarVersao(atual) {
    try { const k = "aldeia-atualizou-" + atual; if (sessionStorage.getItem(k)) return false; sessionStorage.setItem(k, "1"); }
    catch (e) { return false; } // sem marcador seguro, não faz reload que possa entrar em ciclo
    // A versão anterior pode ainda controlar a navegação. Mantém seu cache até a troca.
    try {
      const registro = await navigator.serviceWorker?.getRegistration();
      if (registro) await registro.unregister();
    } catch (e) { /* recarrega mesmo sem acesso ao registro */ }
    location.reload();
    return true;
  }
  // URL para (re)carregar a página já dentro da partida
  const urlDaPartida = (semente, codigo, chave) => "?semente=" + semente + "&sala=" + encodeURIComponent(codigo) + "&chave=" + encodeURIComponent(chave);
  function salaDaURL() {
    try { const q = new URLSearchParams(location.search); return q.get("sala") && q.get("chave") ? { codigo: q.get("sala"), chave: q.get("chave"), semente: +q.get("semente"), eu: +q.get("eu") === 2 ? 2 : 1 } : null; } catch (e) { return null; }
  }
  const chaveTempo = "aldeia-tempo-de-jogo";
  let pendente = { solo: 0, online: 0 }, ultimoEnvio = -Infinity, modoAnterior = null, solo = null;
  function lerTemposGravados() {
    try {
      const t = JSON.parse(localStorage.getItem(chaveTempo)) || {};
      return { solo: Number.isFinite(t.solo) && t.solo >= 0 ? t.solo : 0,
        online: Number.isFinite(t.online) && t.online >= 0 ? t.online : 0 };
    } catch (e) { return { solo: 0, online: 0 }; }
  }
  let totais = lerTemposGravados();
  function temposDeJogo() {
    const gravado = lerTemposGravados();
    return { solo: Math.floor(Math.max(gravado.solo, totais.solo) + pendente.solo),
      online: Math.floor(Math.max(gravado.online, totais.online) + pendente.online) };
  }
  function salvarTempos() {
    const gravado = lerTemposGravados();
    for (const k of ["solo", "online"]) totais[k] = Math.max(gravado[k], totais[k]) + pendente[k];
    pendente = { solo: 0, online: 0 };
    try { localStorage.setItem(chaveTempo, JSON.stringify(totais)); } catch (e) { /* memória da sessão */ }
    return { solo: Math.floor(totais.solo), online: Math.floor(totais.online) };
  }
  function importarTempos(t) {
    for (const k of ["solo", "online"]) {
      if (Number.isFinite(t?.[k]) && t[k] >= 0) totais[k] = Math.max(totais[k], t[k]);
    }
    salvarTempos();
  }
  function perfilDoDrive(perfil) {
    if (/^[a-f0-9]{32}$/.test(perfil || "")) {
      perfilLocal = perfil;
      try { localStorage.setItem("aldeia-perfil-presenca", perfil); } catch (e) { /* apenas sessão */ }
    }
    return perfilPresenca().perfil;
  }
  function nomeSolo() {
    try {
      const nome = localStorage.getItem("aldeia-nome");
      if (nome) return nome;
      let visitante = localStorage.getItem("aldeia-nome-visitante");
      if (!visitante) {
        visitante = "Rei " + (1000 + Math.floor(sorteioDaTela() * 9000));
        localStorage.setItem("aldeia-nome-visitante", visitante);
      }
      return visitante;
    } catch (e) { return "Rei visitante"; }
  }
  function atividadeJogo(modo, dt, agora) {
    if (modo) pendente[modo] += dt;
    if (modo === modoAnterior && (!modo || agora - ultimoEnvio < 5000)) return;
    const anterior = modoAnterior;
    modoAnterior = modo; ultimoEnvio = agora;
    const tempos = salvarTempos();
    if (modo === "online" || anterior === "online") globalThis.salaAtual?.atividade(tempos);
    if (modo !== "solo") {
      if (solo?.aberta) solo.atividade(tempos, true, nomeSolo());
      solo?.fechar(); solo = null; return;
    }
    if (!solo) {
      try {
        const conexao = conectar(undefined, { fechada: () => { if (solo === conexao) solo = null; } });
        solo = conexao;
        solo.atividade(tempos, true, nomeSolo());
      } catch (e) { /* o jogo solo também funciona sem servidor */ }
    } else if (solo.aberta) solo.atividade(tempos, true, nomeSolo());
  }
  globalThis.addEventListener?.("online", () => {
    if (modoAnterior === "solo") ultimoEnvio = -Infinity;
  });
  globalThis.addEventListener?.("aldeia-ranking-vinculado", () => globalThis.salaAtual?.atividade(temposDeJogo()));
  globalThis.addEventListener?.("bandeira-atualizada", () => {
    const tempos = temposDeJogo();
    if (solo?.aberta) solo.atividade(tempos, true, nomeSolo());
    globalThis.salaAtual?.atividade(tempos);
  });
  globalThis.addEventListener?.("storage", evento => {
    if (evento.key === "aldeia-bandeira") globalThis.dispatchEvent(new Event("bandeira-atualizada"));
  });
  globalThis.addEventListener?.("pagehide", () => atividadeJogo(null, 0, 0));
  globalThis.document?.addEventListener?.("visibilitychange", () => {
    if (document.visibilityState === "hidden") atividadeJogo(null, 0, 0);
  });
  return { conectar, urlPadrao, urlDaPartida, salaDaURL, atividadeJogo, temposDeJogo, importarTempos, perfilDoDrive };
})();
// Página aberta com ?semente=&sala=&chave=: entra direto na partida (começo ou reconexão).
if (typeof document !== "undefined" && typeof innerWidth === "number" && typeof location !== "undefined") {
  const sala = Rede.salaDaURL();
  if (sala) {
    const ligar = () => {
      if (typeof village === "undefined") return;
      const r = Rede.conectar(undefined, {
        dessincronia: m => { console.error("Dessincronia no passo", m.passo, m.hashes); if (typeof Multijogador !== "undefined") Multijogador.dessinc = true; },
        fim: m => { if (!m.podeRetomar) try { localStorage.removeItem("aldeia-partida-online"); } catch (e) { /* ok */ } if (!m.trofeus && typeof showToast === "function") showToast(m.mensagem || (m.motivo === "abandono" ? "O adversário abandonou a partida." : "Fim de partida.")); },
        erro: m => typeof showToast === "function" && showToast(m.motivo)
      });
      try { localStorage.setItem("aldeia-partida-online", JSON.stringify({ busca: location.search, codigo: sala.codigo, chave: sala.chave, eu: sala.eu, quando: Date.now() })); } catch (e) { /* sem armazenamento */ } // V185: para voltar pelo link
      if (typeof Multijogador !== "undefined") Multijogador.preparar(village, sala.eu); // PvP: o jogador 2 assume a vila de lá
      r.jogar(village); r.voltar(sala.codigo, sala.chave); globalThis.salaAtual = r;
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ligar); else setTimeout(ligar, 0);
  }
}

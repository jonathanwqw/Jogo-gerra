"use strict";
// Aldeia CC — servidor de salas (multiplayer, etapa 2).
// Um único serviço no Render: entrega os arquivos do jogo (HTTP) e cuida das salas (WebSocket em /ws).
// O servidor NÃO roda o jogo. Ele é o relógio da partida: a cada TURNO_MS fecha um turno com as
// ordens que chegaram e manda para os dois jogadores. Cada navegador roda o mesmo mundo (Lockstep)
// e aplica as mesmas ordens no mesmo passo. Os jogadores mandam um resumo (hash) do estado de
// tempos em tempos; se os resumos não batem, o servidor avisa a dessincronia.
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto"), zlib = require("zlib");
const { WebSocketServer } = require("ws");
const { criarPresenca } = require("./presenca.cjs");
const { criarRanking, verificarContaGoogle } = require("./ranking.cjs");
const { nomeCampeonato, kits, agendaCampeonato } = require("./campeonato.cjs");
const { armazenamentoDeSalas } = require("./salas-armazenadas.cjs");
const ProtocoloRede = require("../protocolo-rede.js");

const RAIZ = path.resolve(process.env.RAIZ_JOGO || path.join(__dirname, ".."));
const TURNO_MS = 100, MAX_JOGADORES = 2, ESPERA_VOLTA_MS = 5 * 60_000, SALA_VAZIA_MS = 10 * 60_000;
const LIMITE_GRAVACAO_MS = 2_000, LIMITE_SEM_TURNOS_MS = 5_000;
const MAX_TURNOS_ADIANTADOS = 30;
const MAX_ORDENS_POR_SEGUNDO = 30, MAX_ORDENS_PENDENTES = 96, MAX_MENSAGEM = 4096, MAX_MENSAGEM_ORDEM = 24 * 1024;
const idDeOrdem = id => typeof id === "string" && /^[a-f0-9]{32}$/.test(id);
const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sem O/0, I/1

const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json",
  ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".ogg": "audio/ogg", ".mp3": "audio/mpeg", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".txt": "text/plain; charset=utf-8", ".gitignore": "text/plain; charset=utf-8", ".cjs": "text/javascript; charset=utf-8" };
const PROIBIDO = /^(servidor|testes|entregas|node_modules)(\/|$)|(^|\/)\.(?!gitignore$)/; // .gitignore está no manifesto do service worker

// V183: versão do jogo que este servidor entrega (lida do salvar.js). Quem chega com outra versão é mandado atualizar.
function versaoDoJogo() { try { return (fs.readFileSync(path.join(RAIZ, "salvar.js"), "utf8").match(/VERSAO_REDE\s*=\s*"([^"]+)"/) || [])[1] || null; } catch (e) { return null; } }
const SONDA_ALINHAMENTO_MS = 15_000, REFAZER_SEM_AVANCO_MS = 90_000, LIMITE_ALINHAMENTO_MS = 5 * 60_000;
const MAX_REFAZER = 2, PING_MS = 5_000, LIMITE_SEM_PONG_MS = 15_000, LOTE_TURNOS = 250;
// V193: cópia do estado (último recurso antes de encerrar por dessincronia)
const MAX_FOTO = 24 * 1024 * 1024, PRAZO_FOTO_MS = 60_000, DIARIO = 80;
const partesValidas = x => x && typeof x === "object" && !Array.isArray(x) && Object.keys(x).length <= 24 && Object.entries(x).every(([k, v]) => k.length <= 24 && typeof v === "string" && v.length <= 16);
const partesDiferentes = (a, b) => partesValidas(a) && partesValidas(b) ? [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => a[k] !== b[k]) : null;
const tipoDe = arquivo => TIPOS[path.extname(arquivo)] || TIPOS[path.basename(arquivo)];

function criarServidor({ porta = Number(process.env.PORT) || 8080, registrar = console.log, versao = versaoDoJogo(), arquivoPresenca = null,
  arquivoRanking = null, diretorioSalas = null, segredoRanking = process.env.RANKING_SECRET || "",
  clienteGoogle = process.env.GOOGLE_OAUTH_CLIENT_ID || "", verificarConta = verificarContaGoogle, dataCampeonato = process.env.CAMPEONATO_DATA || "2026-12-10", agoraCampeonato = Date.now } = {}) {
  const presenca = criarPresenca(arquivoPresenca, registrar, Date.now, process.env.PRESENCA_BACKUP_SECRET || "");
  const ranking = criarRanking(arquivoRanking, segredoRanking, registrar);
  const salas = new Map();
  const pastaSalas = diretorioSalas ? path.resolve(diretorioSalas) : null;
  const armazenamento = armazenamentoDeSalas(pastaSalas, versao, registrar);
  for (const registro of armazenamento.carregar(Date.now())) {
    const { codigo, jogadores, criada, semente, resultadoConfirmado, historico, inicio, base, premios } = registro;
    const agora = Date.now(), turno = historico.length;
    const sala = { codigo, criada, semente, resultadoConfirmado, historico, base, turno, pendentes: [],
      estado: "jogando", vaziaDesde: agora, recuperacaoAte: agora + SALA_VAZIA_MS,
      hashes: new Map(), alinhamento: novaConferencia(turno - 1, 1, null),
      inicioConfirmado: turno > 0, rodadaCampeonato: inicio?.rodada, valeTrofeu: !resultadoConfirmado && Boolean(inicio?.valeTrofeu),
      jogadores: jogadores.map(j => ({ ...j, contaRanking: inicio?.contas?.[j.numero - 1] ?? j.contaRanking,
        ws: null, naPartida: false, alinhado: false, ordens: [], saiuEm: null })),
      casasCampeonato: new Map() };
    for (const entrada of historico) registrarRecibosDasOrdens(sala, entrada);
    for (const entrada of historico) for (const ordem of entrada.ordens) {
      if (ordem.t !== "casaCampeonato" && ordem.t !== "kitCampeonato") continue;
      const jogador = sala.jogadores.find(j => j.numero === ordem.j);
      const pago = premios.get(ordem.id);
      // As ordens publicadas já foram descontadas. Repetir o histórico não pode cobrar ou estornar de novo.
      const tipo = ordem.t === "casaCampeonato" ? "casa" : ordem.tipo;
      if (tipo !== "casa" && !pago?.estorno) jogador.kitResgatado = true;
      sala.casasCampeonato.set(ordem.id, { jogador, tipo, respostas: new Map([[1, true], [2, true]]) });
    }
    salas.set(codigo, sala);
    anotar(sala, "sala recuperada do armazenamento, turno", turno);
    sala.relogio = setInterval(() => fecharTurno(sala), TURNO_MS);
  }
  const catalogoCampeonato = Object.fromEntries(Object.entries(kits).map(([id, { nome, texto }]) => [id, { nome, texto }]));
  const rodadaAtual = () => {
    const agora = agoraCampeonato();
    return agendaCampeonato(dataCampeonato, agora).rodadas.find(r => agora >= r.inicio && agora < r.fim)?.id;
  };

  // ------------------------------------------------------------------ HTTP: arquivos do jogo
  const servidorHttp = http.createServer(async (req, res) => {
    let caminho;
    try { caminho = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\/+/, ""); } catch (e) { res.writeHead(400); return res.end(); }
    if (caminho === "google-config") {
      const clientId = clienteGoogle;
      res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      return res.end(JSON.stringify({ clientId }));
    }
    if (caminho === "campeonato" && req.method === "GET") {
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
      const agora = agoraCampeonato();
      return res.end(JSON.stringify({ nome: nomeCampeonato, kits: catalogoCampeonato, ...agendaCampeonato(dataCampeonato, agora), agora }));
    }
    if (caminho === "ranking-sessao" && req.method === "POST") {
      const responder = (codigo, dados) => {
        res.writeHead(codigo, { "content-type": "application/json", "cache-control": "no-store" });
        res.end(JSON.stringify(dados));
      };
      if (!clienteGoogle || !ranking.ativo) return responder(503, {});
      const token = /^Bearer ([A-Za-z0-9_~.+/-]{1,2048})$/.exec(req.headers.authorization || "")?.[1];
      if (!token) return responder(401, {});
      try {
        const sessao = ranking.sessao(await verificarConta(token, clienteGoogle));
        return sessao ? responder(200, sessao) : responder(401, {});
      } catch { return responder(502, {}); }
    }
    if (caminho === "sala-ativa") { // V185: o jogo pergunta se a partida guardada no celular ainda está valendo
      const q = new URL(req.url, "http://x").searchParams, sala = salas.get(String(q.get("codigo") || "").toUpperCase());
      const ativa = Boolean(sala && sala.estado === "jogando" && sala.jogadores.some(j => j.chave === q.get("chave")));
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" }); return res.end(JSON.stringify({ ativa }));
    }
    if (caminho === "foto") return rotaFoto(req, res);
    if (caminho === "diagnostico") { // V193: o que aconteceu na sala (sem chaves), para achar a causa de uma trava
      const sala = salas.get(String(new URL(req.url, "http://x").searchParams.get("codigo") || "").toUpperCase());
      res.writeHead(sala ? 200 : 404, { "content-type": "application/json", "cache-control": "no-store" });
      return res.end(JSON.stringify(sala ? { codigo: sala.codigo, estado: sala.estado, turno: sala.turno, versao, ultimoConferido: sala.ultimoConferido || 0, refeitos: sala.refeitos || 0, fluxoTurnos: { estado: falhaNoFluxo(sala), ultimoTurnoEm: sala.ultimoTurnoEm ?? null, gravacaoDesde: sala.gravacaoDesde ?? null }, base: sala.base ? { turno: sala.base.turno, bytes: sala.base.dados.length } : null, jogadores: resumoSala(sala), diario: sala.diario } : { erro: "sala não encontrada" }));
    }
    if (caminho === "saude" || caminho === "prontidao") {
      const fluxoTurnos = saudeDosTurnos();
      // A sonda do Render mede o processo. Uma sala parada não deve reiniciar as outras.
      const ok = caminho === "saude" || fluxoTurnos.degradado === 0;
      res.writeHead(ok ? 200 : 503, { "content-type": "application/json", "cache-control": "no-store" });
      return res.end(JSON.stringify({ ok, salas: salas.size, registroSalas: Boolean(pastaSalas), fluxoTurnos }));
    }
    if (caminho === "") caminho = "index.html";
    const arquivo = path.resolve(RAIZ, caminho);
    if (!arquivo.startsWith(RAIZ + path.sep) || (pastaSalas && (arquivo === pastaSalas || arquivo.startsWith(pastaSalas + path.sep))) || PROIBIDO.test(caminho) || !tipoDe(arquivo)) { res.writeHead(404); return res.end("não encontrado"); }
    fs.stat(arquivo, (erro, info) => {
      if (erro || !info.isFile()) { res.writeHead(404); return res.end("não encontrado"); }
      res.writeHead(200, { "content-type": tipoDe(arquivo), "content-length": info.size, "cache-control": /\.(html|js|css|json|webmanifest)$/.test(caminho) ? "no-cache" : "public, max-age=3600" });
      fs.createReadStream(arquivo).pipe(res);
    });
  });

  // ------------------------------------------------------------------ salas
  function novoCodigo() {
    for (;;) { let c = ""; for (let i = 0; i < 4; i++) c += LETRAS[crypto.randomInt(LETRAS.length)]; if (!salas.has(c)) return c; }
  }
  function anotar(sala, ...coisas) { // diário curto por sala (o servidor não guarda chaves nele)
    (sala.diario || (sala.diario = [])).push(new Date().toISOString().slice(11, 19) + " " + coisas.map(c => typeof c === "string" ? c : JSON.stringify(c)).join(" "));
    if (sala.diario.length > DIARIO) sala.diario.splice(0, sala.diario.length - DIARIO);
  }
  function enviar(ws, msg) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); }
  function paraTodos(sala, msg) { for (const j of sala.jogadores) enviar(j.ws, msg); }
  const aberto = ws => ws?.readyState === 1;
  const naPartida = j => aberto(j.ws) && j.naPartida;
  function resumoSala(sala) {
    return sala.jogadores.map(j => ({
      numero: j.numero, nome: j.nome, pronto: j.pronto,
      conectado: aberto(j.ws), naPartida: Boolean(naPartida(j)),
      alinhado: Boolean(j.alinhado), versaoIncompativel: Boolean(j.versaoIncompativel)
    }));
  }

  function criarSala(ws, nome, dados) {
    const sala = { codigo: novoCodigo(), semente: crypto.randomInt(1, 2 ** 31), jogadores: [], estado: "esperando", turno: 0, pendentes: [], historico: [],
      hashes: new Map(), relogio: null, criada: Date.now(), vaziaDesde: null };
    salas.set(sala.codigo, sala);
    registrar("sala criada", sala.codigo);
    return entrarNaSala(ws, sala, nome, dados);
  }

  function entrarNaSala(ws, sala, nome, dados) {
    if (sala.jogadores.length >= MAX_JOGADORES) return enviar(ws, { t: "erro", motivo: "Sala cheia." });
    if (sala.estado !== "esperando") return enviar(ws, { t: "erro", motivo: "A partida já começou." });
    const usados = new Set(sala.jogadores.map(j => j.numero));
    nome = String(nome || "Jogador").slice(0, 20);
    if (dados?.perfil || dados?.ticketRanking) registrarPerfil(ws, dados, nome, ws.tempos);
    const jogador = { numero: [1, 2].find(n => !usados.has(n)), nome, contaRanking: ws.contaRanking, contaVisitante: ws.contaVisitante, idVisivel: ws.idSaguao || crypto.randomBytes(8).toString("hex"), tempos: ws.tempos, bandeira: ws.bandeira, ws, pronto: false, chave: crypto.randomBytes(12).toString("hex"), saiuEm: null, ordens: [], versao: ws.versao || null, versaoIncompativel: false };
    sala.jogadores.push(jogador); sala.vaziaDesde = null;
    ws.sala = sala; ws.jogador = jogador;
    enviar(ws, { t: "sala", codigo: sala.codigo, semente: sala.semente, voce: jogador.numero, chave: jogador.chave, jogadores: resumoSala(sala), turnoMs: TURNO_MS });
    paraTodos(sala, { t: "jogadores", jogadores: resumoSala(sala) });
    return sala;
  }

  function comecar(sala) {
    sala.estado = "jogando"; sala.turno = 0; for (const j of sala.jogadores) { j.naPartida = false; j.alinhado = false; }
    if (!armazenamento.salvar(sala, null, true)) {
      sala.estado = "esperando";
      for (const j of sala.jogadores) j.pronto = false;
      paraTodos(sala, { t: "jogadores", jogadores: resumoSala(sala) });
      return paraTodos(sala, { t: "erro", motivo: "Não foi possível gravar a sala. Tentem ficar prontos novamente." });
    }
    paraTodos(sala, { t: "comecar", semente: sala.semente, turnoMs: TURNO_MS, jogadores: resumoSala(sala) });
    registrar("partida começou", sala.codigo); anotar(sala, "começou", "semente", sala.semente);
    avisarSaguao();
    sala.relogio = setInterval(() => fecharTurno(sala), TURNO_MS);
  }

  function podeProduzirTurnos(sala) {
    return sala.estado === "jogando" && !sala.alinhamento && sala.jogadores.every(j => naPartida(j) && j.alinhado);
  }
  function ritmoLimitado(sala) {
    return sala.jogadores.some(j => j.turnosAplicados != null && sala.turno - j.turnosAplicados >= MAX_TURNOS_ADIANTADOS);
  }
  function falhaNoFluxo(sala, agora = Date.now()) {
    if (!podeProduzirTurnos(sala) || sala.fluxoDesde == null) return null;
    const ultimoAvanco = Math.max(sala.fluxoDesde, sala.ultimoTurnoEm ?? 0);
    if (sala.gravacaoDesde != null) {
      return agora - Math.max(sala.gravacaoDesde, sala.fluxoDesde) >= LIMITE_GRAVACAO_MS ? "gravacao" : null;
    }
    if (ritmoLimitado(sala)) return "ritmo";
    if (sala.alertaFluxo === "ritmo") return null;
    return agora - ultimoAvanco >= LIMITE_SEM_TURNOS_MS ? "sem-turnos" : null;
  }
  function saudeDosTurnos() {
    const agora = Date.now();
    const fluxo = { degradado: 0, gravacao: 0, semTurnos: 0 };
    for (const sala of salas.values()) {
      const falha = falhaNoFluxo(sala, agora);
      if (!falha || falha === "ritmo") continue;
      fluxo.degradado++;
      if (falha === "gravacao") fluxo.gravacao++;
      else fluxo.semTurnos++;
    }
    return fluxo;
  }
  function avisarFluxo(sala, estado) {
    if ((sala.alertaFluxo ?? null) === estado) return;
    sala.alertaFluxo = estado;
    if (estado && estado !== "ritmo") {
      anotar(sala, "fluxo de turnos interrompido", estado, "próximo turno", sala.turno);
      registrar("fluxo de turnos interrompido", sala.codigo, estado, sala.turno);
    }
    paraTodos(sala, { t: "fluxo-turnos", estado });
  }
  function vigiarFluxo(sala, agora) {
    const estado = falhaNoFluxo(sala, agora);
    avisarFluxo(sala, estado);
    if (estado === "sem-turnos" && !sala.rearmouFluxo) {
      sala.rearmouFluxo = true;
      anotar(sala, "relógio da sala rearmado");
      clearInterval(sala.relogio);
      sala.relogio = setInterval(() => fecharTurno(sala), TURNO_MS);
    }
  }
  function fecharTurno(sala) {
    if (!podeProduzirTurnos(sala)) return;
    const agora = Date.now();
    sala.fluxoDesde ??= agora;
    if (ritmoLimitado(sala)) { avisarFluxo(sala, "ritmo"); return; }
    if (sala.alertaFluxo === "ritmo") sala.fluxoDesde = agora;
    if (agora < (sala.tentarGravarEm ?? 0)) return;
    let inicio;
    if (sala.turno === 0) {
      const contas = [1, 2].map(n => sala.jogadores.find(j => j.numero === n)?.contaRanking);
      inicio = sala.inicioPendente ??= { rodada: rodadaAtual(), valeTrofeu: Boolean(contas.every(Boolean) && new Set(contas).size === 2), contas };
    }
    const turno = { n: sala.turno, ordens: sala.pendentes };
    anexarRecibosDasOrdens(sala, turno);
    if (!armazenamento.anexar(sala.codigo, { turno, inicio })) {
      sala.gravacaoDesde ??= agora;
      sala.falhasGravacao = (sala.falhasGravacao ?? 0) + 1;
      sala.tentarGravarEm = agora + 250 * 2 ** Math.min(sala.falhasGravacao - 1, 3);
      avisarFluxo(sala, falhaNoFluxo(sala));
      return;
    }
    if (inicio) {
      sala.rodadaCampeonato = inicio.rodada;
      sala.valeTrofeu = inicio.valeTrofeu;
      sala.inicioPendente = null;
    }
    if (sala.gravacaoDesde != null || (sala.alertaFluxo && sala.alertaFluxo !== "ritmo")) anotar(sala, "fluxo de turnos restabelecido", turno.n);
    sala.ultimoTurnoEm = Date.now(); sala.gravacaoDesde = null; sala.tentarGravarEm = null;
    sala.falhasGravacao = 0; sala.rearmouFluxo = false;
    sala.turno++;
    sala.pendentes = [];
    sala.historico.push(turno);
    paraTodos(sala, { t: "turno", n: turno.n, ordens: turno.ordens });
    confirmarOrdens(sala, turno);
    for (const j of sala.jogadores) j.totalOrdensPendentes = 0;
    avisarFluxo(sala, null);
  }

  function receberHash(sala, jogador, passo, h, partes) {
    if (sala.estado !== "jogando" || sala.alinhamento || !naPartida(jogador) || !Number.isSafeInteger(passo) || passo <= (sala.ultimoConferido || 0) || passo > sala.turno * 2 || passo % 40 !== 0 || typeof h !== "string" || !h.length || h.length > 128) return;
    let porPasso = sala.hashes.get(passo);
    if (!porPasso) { porPasso = new Map(); sala.hashes.set(passo, porPasso); }
    porPasso.set(jogador.numero, h);
    if (partesValidas(partes)) (sala.partesPorPasso || (sala.partesPorPasso = new Map())).set(passo + ":" + jogador.numero, partes);
    if (porPasso.size === sala.jogadores.length) {
      const valores = new Set(porPasso.values());
      if (valores.size > 1) {
        const qual = partesDiferentes(sala.partesPorPasso?.get(passo + ":1"), sala.partesPorPasso?.get(passo + ":2"));
        paraTodos(sala, { t: "dessincronia", passo, hashes: Object.fromEntries(porPasso), partes: qual });
        registrar("DESSINCRONIA", sala.codigo, passo, qual ? "partes: " + qual.join(",") : ""); anotar(sala, "dessincronia no passo", passo, "partes", qual);
        pedirAlinhamento(sala);
      }
      else { sala.ultimoConferido = passo; paraTodos(sala, { t: "conferido", passo }); }
      sala.hashes.delete(passo);
      for (const p of sala.hashes.keys()) if (p < passo - 2000) sala.hashes.delete(p);
      if (sala.partesPorPasso) for (const k of sala.partesPorPasso.keys()) if (+k.split(":")[0] <= passo) sala.partesPorPasso.delete(k);
    }
  }

  function confirmarVitoria(sala, jogador, m) {
    if (!sala.valeTrofeu || sala.estado !== "jogando" || sala.alinhamento || !jogador.alinhado ||
        jogador.ws.contaRanking !== jogador.contaRanking || ![1, 2].includes(m.vencedor) ||
        !Number.isSafeInteger(m.passo) || m.passo < 1 || m.passo > sala.turno * 2 ||
        typeof m.h !== "string" || !/^ls2:[a-f0-9]+$/.test(m.h) || m.h.length > 40) return;
    (sala.resultados ||= new Map()).set(jogador.numero, { vencedor: m.vencedor, passo: m.passo, h: m.h });
    const outro = sala.resultados.get(jogador.numero === 1 ? 2 : 1);
    if (!outro || outro.vencedor !== m.vencedor || outro.passo !== m.passo || outro.h !== m.h) return;
    const rei = sala.jogadores.find(j => j.numero === m.vencedor);
    gravarResultado(sala, rei, sala.rodadaCampeonato);
    anotar(sala, "vitória confirmada", "jogador", rei.numero, "passo", m.passo);
    avisarSaguao();
  }

  function gravarResultado(sala, rei, rodada) {
    if (!rei || !sala.valeTrofeu || sala.resultadoConfirmado) {
      armazenamento.salvar(sala);
      return null;
    }
    sala.valeTrofeu = false;
    sala.resultadoConfirmado = true;
    const antes = ranking.casas(rei.contaRanking), kitsAntes = ranking.kits(rei.contaRanking);
    const recibo = ranking.vitoria(rei.contaRanking, rei.nome, rodada);
    armazenamento.salvar(sala);
    const premio = ranking.casas(rei.contaRanking) - antes;
    const bonus = Object.entries(ranking.kits(rei.contaRanking)).filter(([id, n]) => n > (kitsAntes[id] || 0))
      .map(([id]) => kits[id].texto);
    if (recibo && rei.ws?.contaRanking === rei.contaRanking) enviar(rei.ws, { t: "trofeu", recibo, premio, bonus });
    return recibo;
  }

  function enviarSaldo(ws) {
    const reciboVisitante = ranking.recibo(ws?.contaVisitante);
    if (reciboVisitante) enviar(ws, { t: "copia-trofeus-visitante", recibo: reciboVisitante });
    const conta = ws?.contaRanking;
    if (!conta) return;
    const recibo = ranking.recibo(conta);
    if (recibo) enviar(ws, { t: "copia-trofeus", recibo });
    enviar(ws, { t: "bau-campeonato", kitUsado: Boolean(ws.jogador?.kitResgatado), casas: ranking.casas(conta), kits: ranking.kits(conta), catalogo: catalogoCampeonato });
  }

  function enviarChat(sala, jogador, texto) {
    if (sala.estado !== "jogando" || !naPartida(jogador) || typeof texto !== "string") return;
    texto = texto.slice(0, 240).replace(/[\p{Cc}\p{Cf}]/gu, " ").trim();
    const agora = Date.now();
    if (!texto || agora - (jogador.chatEm || 0) < 800) return;
    jogador.chatEm = agora;
    const mensagens = sala.chat ||= [];
    const mensagem = { numero: jogador.numero, nome: jogador.nome, texto, id: (sala.chatSeq ||= 0) + 1 };
    sala.chatSeq = mensagem.id;
    mensagens.push(mensagem);
    if (mensagens.length > 40) mensagens.shift();
    for (const j of sala.jogadores) if (naPartida(j)) enviar(j.ws, { t: "chat", mensagem });
  }

  function pedirPremio(sala, jogador, m, tipo) {
    const conta = jogador.contaRanking;
    const podeResgatar = sala.estado === "jogando" && sala.turno > 0 && sala.turno <= 1200 && !sala.resultadoConfirmado && !sala.alinhamento &&
      sala.jogadores.every(j => naPartida(j) && j.alinhado) && conta && jogador.ws.contaRanking === conta;
    const valido = tipo === "casa"
      ? [m.x, m.y].every(n => Number.isSafeInteger(n) && n >= 0 && n < 512)
      : typeof tipo === "string" && Object.hasOwn(kits, tipo) && !jogador.kitResgatado;
    const pedidos = sala.casasCampeonato ||= new Map();
    if (!podeResgatar || !valido || [...pedidos.values()].some(p => p.jogador === jogador && p.respostas.size < 2) ||
        !(tipo === "casa" ? ranking.gastarCasa(conta) : ranking.gastarKit(conta, tipo))) {
      return enviar(jogador.ws, { t: "casa-campeonato-aviso",
        mensagem: tipo === "casa" ? "Casa indisponível. Confira seu saldo e tente no início da partida." :
          "Kit indisponível. Você pode resgatar um kit nos primeiros dois minutos." });
    }
    const id = pedidos.size + 1;
    pedidos.set(id, { jogador, tipo, respostas: new Map() });
    if (tipo === "casa") sala.pendentes.push({ t: "casaCampeonato", id, j: jogador.numero, x: m.x, y: m.y });
    else {
      jogador.kitResgatado = true;
      const { tropa, recursos } = kits[tipo];
      sala.pendentes.push({ t: "kitCampeonato", id, j: jogador.numero, tipo, tropa, recursos });
    }
    enviarSaldo(jogador.ws);
  }

  function conferirCasa(sala, jogador, m) {
    const pedido = sala.casasCampeonato?.get(m.id);
    if (!pedido || pedido.respostas.has(jogador.numero) || typeof m.colocada !== "boolean") return;
    pedido.respostas.set(jogador.numero, m.colocada);
    if (pedido.respostas.size === 2 && [...pedido.respostas.values()].every(ok => !ok)) {
      if (!armazenamento.anexar(sala.codigo, { premio: { id: m.id, estorno: true } })) {
        pedido.respostas.delete(jogador.numero);
        return;
      }
      const casa = pedido.tipo === "casa";
      if (casa) ranking.estornarCasa(pedido.jogador.contaRanking);
      else {
        ranking.devolverKit(pedido.jogador.contaRanking, pedido.tipo);
        pedido.jogador.kitResgatado = false;
      }
      enviarSaldo(pedido.jogador.ws);
      enviar(pedido.jogador.ws, { t: "casa-campeonato-aviso", mensagem: casa
        ? "Local ocupado ou longe do seu Centro. A casa voltou ao baú."
        : "Sem capacidade ou espaço perto do Centro. O kit voltou ao baú." });
    }
  }

  function anexarRecibosDasOrdens(sala, turno) {
    const recibos = sala.jogadores.flatMap(j => [...(j.ordensPendentes || [])].map(id => [j.numero, id]));
    if (recibos.length) turno.recibos = recibos;
  }
  function registrarRecibosDasOrdens(sala, turno, notificar = false) {
    if (!Array.isArray(turno.recibos)) return;
    for (const recibo of turno.recibos) {
      if (!Array.isArray(recibo) || !idDeOrdem(recibo[1])) continue;
      const [numero, id] = recibo;
      const j = sala.jogadores.find(jogador => jogador.numero === numero);
      if (!j) continue;
      (j.ordensConfirmadas ||= new Map()).set(id, turno.n);
      j.ordensPendentes?.delete(id);
      if (notificar) enviar(j.ws, { t: "ordem-resultado", id, estado: "confirmada", turno: turno.n });
    }
  }
  function confirmarOrdens(sala, turno) { registrarRecibosDasOrdens(sala, turno, true); }
  function receberOrdem(sala, jogador, ordem, id) {
    if (sala.estado !== "jogando" || jogador.ws?.sala !== sala) return;
    const rastreavel = idDeOrdem(id);
    if (id !== undefined && !rastreavel) return;
    const turno = jogador.ordensConfirmadas?.get(id);
    if (turno !== undefined) return enviar(jogador.ws, { t: "ordem-resultado", id, estado: "confirmada", turno });
    if (jogador.ordensPendentes?.has(id)) return;
    // Comandos antigos e argumentos internos ficam desativados somente na rede.
    if (!ProtocoloRede.validar(ordem)) {
      const motivo = "Ordem inválida: nenhuma ação foi executada.";
      return enviar(jogador.ws, rastreavel ? { t: "ordem-resultado", id, estado: "recusada", motivo } : { t: "aviso", motivo });
    }
    const agora = Date.now();
    jogador.ordens = jogador.ordens.filter(t => agora - t < 1000);
    if (jogador.ordens.length >= MAX_ORDENS_POR_SEGUNDO || (jogador.totalOrdensPendentes || 0) >= MAX_ORDENS_PENDENTES) {
      return enviar(jogador.ws, rastreavel ? { t: "ordem-resultado", id, estado: "aguarde" } : { t: "aviso", motivo: "Ordens demais por segundo." });
    }
    jogador.ordens.push(agora);
    jogador.totalOrdensPendentes = (jogador.totalOrdensPendentes || 0) + 1;
    if (rastreavel) (jogador.ordensPendentes ||= new Set()).add(id);
    sala.pendentes.push({ t: "chamar", m: ordem.m, a: ordem.a, j: jogador.numero }); // o servidor carimba quem mandou: ninguém manda pelo outro
  }

  function marcarDesconectado(sala, jogador) {
    jogador.ws = null;
    jogador.naPartida = false;
    if (jogador.saiuEm != null) return;
    jogador.saiuEm = Date.now();
    jogador.ordemSaida = sala.ordemSaida = (sala.ordemSaida || 0) + 1;
  }

  function saiu(ws, motivo) {
    const sala = ws.sala, jogador = ws.jogador;
    if (!sala || !jogador || jogador.ws !== ws) return;
    const estavaNaPartida = jogador.naPartida;
    sala.fluxoDesde = null; sala.rearmouFluxo = false;
    marcarDesconectado(sala, jogador);
    if (estavaNaPartida) {
      anotar(sala, "conexão perdida", "jogador", jogador.numero, "motivo", motivo);
      const recentes = (jogador.quedasRecentes || []).filter(instante => jogador.saiuEm - instante < 60_000);
      recentes.push(jogador.saiuEm);
      jogador.quedasRecentes = recentes;
      if (recentes.length === 3) registrar("conexão instável", sala.codigo, "jogador", jogador.numero, "3 quedas em 1 minuto", motivo);
    }
    if (sala.estado === "esperando") sala.jogadores = sala.jogadores.filter(j => j !== jogador);
    paraTodos(sala, { t: sala.estado === "jogando" ? "caiu" : "jogadores", numero: jogador.numero, jogadores: resumoSala(sala), esperaMs: ESPERA_VOLTA_MS });
    if (!sala.jogadores.some(j => j.ws)) sala.vaziaDesde = Date.now();
  }

  function novaConferencia(ate, id, inicio = Date.now()) {
    return { ate, id, inicio, faseDesde: Date.now(), hashes: new Map(), progresso: new Map() };
  }
  function enviarAlinhamento(sala, jogador) {
    const A = sala.alinhamento;
    enviar(jogador.ws, { t: "alinhar", ate: A.ate, alinhamento: A.id, jogadores: resumoSala(sala) });
  }
  function iniciarConferencia(sala, ate) {
    sala.fluxoDesde = null; sala.rearmouFluxo = false;
    const anterior = sala.alinhamento;
    const id = (anterior?.id ?? sala.ultimaConferencia?.alinhamento ?? 0) + 1;
    sala.alinhamento = novaConferencia(ate, id, anterior?.inicio);
    for (const j of sala.jogadores) j.alinhado = false;
  }
  // O arranque e uma divergência confirmada pedem hashes. Reconexões normais recebem o histórico.
  function pedirAlinhamento(sala) {
    if (sala.estado !== "jogando") return;
    sala.hashes.clear();
    sala.resultados?.clear();
    iniciarConferencia(sala, sala.turno - 1);
    for (const j of sala.jogadores) enviarAlinhamento(sala, j);
  }
  function progressoDeAlinhamento(sala, jogador, m) {
    const A = sala.alinhamento;
    if (!A || m.alinhamento !== A.id || jogador.alinhado || !naPartida(jogador) ||
        !Number.isSafeInteger(m.passo) || m.passo < 0 || m.passo > (A.ate + 1) * 2) return;
    const anterior = A.progresso.get(jogador.numero);
    if (!anterior || m.passo > anterior.passo) A.progresso.set(jogador.numero, { passo: m.passo, desde: Date.now() });
  }
  function vigiarAlinhamento(sala, agora) {
    const A = sala.alinhamento;
    if (sala.estado !== "jogando" || !A || sala.esperandoFoto) return;
    if (A.inicio !== null && (sala.jogadores.every(naPartida) || sala.reconstruindo?.size) && agora - A.inicio >= LIMITE_ALINHAMENTO_MS) {
      desistir(sala, "Os aparelhos não completaram a conferência da partida a tempo.");
      return;
    }
    if (!sala.jogadores.every(naPartida)) return;
    A.inicio ??= agora;
    const retomar = [];
    for (const j of sala.jogadores) {
      if (j.alinhado || sala.reconstruindo?.has(j.numero) || sala.falhasSimulacao?.has(j.numero)) continue;
      const P = A.progresso.get(j.numero);
      const semAvanco = agora - (P?.desde ?? A.faseDesde);
      if (semAvanco >= REFAZER_SEM_AVANCO_MS && !j.refezSemAvanco) retomar.push(j);
      else if (semAvanco >= SONDA_ALINHAMENTO_MS) enviarAlinhamento(sala, j);
    }
    if (!retomar.length) return;
    sala.reconstruindo ||= new Set();
    for (const j of retomar) {
      j.refezSemAvanco = true;
      sala.reconstruindo.add(j.numero);
      anotar(sala, "alinhamento sem avanço", "jogador", j.numero, "refazendo histórico");
      enviar(j.ws, { t: "refazer", semente: sala.semente, voce: j.numero });
    }
  }
  function limparPedidoDeFoto(sala) {
    clearTimeout(sala.prazoFoto);
    sala.esperandoFoto = null;
  }
  function pedirFoto(sala, jogador, passo, copiaDireta, porErro = false) {
    const A = sala.alinhamento;
    sala.fotoTentada = true;
    sala.esperandoFoto = { passo, numero: jogador.numero, ate: A.ate, copiaDireta, porErro };
    for (const j of sala.jogadores) j.alinhado = false;
    A.hashes.clear();
    anotar(sala, "pedindo cópia do estado ao jogador", jogador.numero, "no passo", passo);
    enviar(jogador.ws, { t: "foto", passo });
    paraTodos(sala, { t: "jogadores", jogadores: resumoSala(sala), copiando: true });
    sala.prazoFoto = setTimeout(() => falhaDaCopia(sala, "A cópia do estado não chegou a tempo."), copiaDireta ? ESPERA_VOLTA_MS : PRAZO_FOTO_MS);
  }
  function reconstruirAposFalha(sala, motivo) {
    limparPedidoDeFoto(sala);
    if (sala.refezAposFalha) return desistir(sala, "A simulação falhou de novo após reconstruir o histórico.");
    sala.refezAposFalha = true;
    sala.falhasSimulacao.clear();
    pedirAlinhamento(sala);
    sala.reconstruindo = new Set(sala.jogadores.map(j => j.numero));
    anotar(sala, "falha de simulação; refazendo histórico", motivo);
    for (const j of sala.jogadores) enviar(j.ws, { t: "refazer", semente: sala.semente, voce: j.numero });
  }
  function receberFalhaSimulacao(sala, jogador, m) {
    if (sala.estado !== "jogando" || !naPartida(jogador) || sala.reconstruindo?.has(jogador.numero) ||
        !Number.isSafeInteger(m.passo) || m.passo < 0 || m.passo >= sala.turno * 2 ||
        (sala.base && m.passo < sala.base.passo) || typeof m.msg !== "string") return;
    sala.falhasSimulacao ||= new Set();
    if (sala.falhasSimulacao.has(jogador.numero)) return;
    sala.falhasSimulacao.add(jogador.numero);
    anotar(sala, "erro na simulação", "jogador", jogador.numero, "passo", m.passo, m.msg.slice(0, 160));
    const anterior = jogador.falhaRecente;
    const total = anterior && m.passo - anterior.passo < 40 ? anterior.total + 1 : 1;
    jogador.falhaRecente = { passo: m.passo, total };
    if (total > 2) return desistir(sala, "A mesma falha da simulação voltou após a recuperação.");
    if (sala.falhasSimulacao.size === sala.jogadores.length) return reconstruirAposFalha(sala, "os dois aparelhos falharam");
    limparPedidoDeFoto(sala);
    pedirAlinhamento(sala);
  }
  function receberAlinhado(sala, jogador, passo, h, partes, alinhamento) {
    if (sala.estado !== "jogando" || !naPartida(jogador)) return;
    const A = sala.alinhamento;
    if (!A) {
      const anterior = sala.ultimaConferencia;
      if (anterior && alinhamento === anterior.alinhamento && passo === anterior.passo) {
        enviar(jogador.ws, { ...anterior, jogadores: resumoSala(sala) });
      }
      return;
    }
    if (alinhamento !== A.id || sala.reconstruindo?.has(jogador.numero) || sala.falhasSimulacao?.has(jogador.numero) || sala.esperandoFoto ||
        passo !== (A.ate + 1) * 2 || typeof h !== "string" || !h.length || h.length > 128) return;
    A.hashes.set(jogador.numero, h); jogador.alinhado = true; if (partesValidas(partes)) (A.partes || (A.partes = new Map())).set(jogador.numero, partes);
    paraTodos(sala, { t: "jogadores", jogadores: resumoSala(sala) });
    if (sala.falhasSimulacao?.size) {
      pedirFoto(sala, jogador, passo, true, true);
      return;
    }
    if (!sala.jogadores.every(j => naPartida(j) && j.alinhado && A.hashes.has(j.numero))) return;
    const iguais = new Set(A.hashes.values()).size === 1;
    if (!iguais) { const qual = partesDiferentes(A.partes?.get(1), A.partes?.get(2)); anotar(sala, "alinhamento diferente", "tentativa", (sala.refeitos || 0) + 1, "partes", qual); if (qual) registrar("alinhamento diferente", sala.codigo, qual.join(",")); }
    const copiaDireta = sala.inicioConfirmado && sala.jogadores.every(j => j.copiaDireta);
    if (!iguais && (!copiaDireta || sala.fotoTentada) && (sala.refeitos || 0) < MAX_REFAZER) {
      sala.refeitos = (sala.refeitos || 0) + 1;
      // Se refazer apenas o jogador 2 falha, o estado divergente pode ser o do jogador 1.
      const refazem = sala.jogadores.filter(j => sala.refeitos === MAX_REFAZER || j.numero === 2);
      sala.reconstruindo = new Set(refazem.map(j => j.numero));
      registrar("reconstrução do alinhamento", sala.codigo, sala.refeitos, [...sala.reconstruindo]);
      for (const j of refazem) {
        j.alinhado = false;
        A.hashes.delete(j.numero);
        A.progresso.set(j.numero, { passo: -1, desde: Date.now() });
        enviar(j.ws, { t: "refazer", semente: sala.semente, voce: j.numero });
      }
      return;
    }
    if (!iguais && !sala.fotoTentada) {
      // O jogador 1 envia o estado no ponto congelado. Os hashes são conferidos após a adoção.
      const um = sala.jogadores.find(j => j.numero === 1);
      if (um && naPartida(um)) return pedirFoto(sala, um, passo, copiaDireta);
    }
    if (!iguais) return desistir(sala, "Os estados divergiram mesmo após a recuperação.");
    sala.inicioConfirmado = true;
    sala.recuperacaoAte = null;
    sala.ultimoConferido = passo;
    sala.alinhamento = null; sala.fluxoDesde = Date.now(); sala.reconstruindo = null; sala.refeitos = 0; sala.fotoTentada = false; anotar(sala, "alinhados no passo", passo);
    for (const j of sala.jogadores) j.refezSemAvanco = false;
    sala.refezAposFalha = false;
    sala.ultimaConferencia = { t: "seguir", alinhamento: A.id, passo, conferido: true };
    paraTodos(sala, { ...sala.ultimaConferencia, jogadores: resumoSala(sala) });
  }
  function falhaDaCopia(sala, motivo) {
    if (sala.estado !== "jogando" || !sala.esperandoFoto) return;
    if (sala.esperandoFoto.porErro) return reconstruirAposFalha(sala, motivo);
    if (!sala.esperandoFoto.copiaDireta) return desistir(sala, motivo);
    clearTimeout(sala.prazoFoto);
    sala.esperandoFoto = null;
    sala.refeitos = MAX_REFAZER;
    sala.reconstruindo = new Set(sala.jogadores.map(j => j.numero));
    anotar(sala, "cópia indisponível; refazendo pelos turnos", motivo);
    for (const j of sala.jogadores) enviar(j.ws, { t: "refazer", semente: sala.semente, voce: j.numero });
  }
  function desistir(sala, motivo) {
    if (sala.estado !== "jogando") return;
    const desconectado = primeiroDesconectado(sala);
    if (desconectado) return abandonar(sala, desconectado, "conexão perdida durante a recuperação");
    clearTimeout(sala.prazoFoto); sala.esperandoFoto = null;
    sala.estado = "fim"; sala.alinhamento = null; clearInterval(sala.relogio); armazenamento.salvar(sala); anotar(sala, "fim:", motivo);
    avisarSaguao();
    paraTodos(sala, { t: "fim", motivo: "dessincronia", mensagem: "Não foi possível sincronizar as partidas. " + motivo + " A partida foi interrompida para evitar resultados diferentes." });
  }
  // POST /foto: o jogador pedido manda a cópia; GET /foto: os jogadores da sala baixam (gzip).
  function rotaFoto(req, res) {
    const q = new URL(req.url, "http://x").searchParams, sala = salas.get(String(q.get("codigo") || "").toUpperCase());
    const jogador = sala && sala.jogadores.find(j => j.chave === q.get("chave"));
    const responder = (cod, obj) => { res.writeHead(cod, { "content-type": "application/json", "cache-control": "no-store" }); res.end(JSON.stringify(obj)); };
    if (!jogador) return responder(403, { erro: "sem acesso" });
    if (req.method === "GET") {
      if (!sala.base) return responder(404, { erro: "sem cópia" });
      res.writeHead(200, { "content-type": "application/json", "content-encoding": "gzip", "content-length": sala.base.dados.length, "cache-control": "no-store" });
      return res.end(sala.base.dados);
    }
    if (req.method !== "POST") return responder(405, { erro: "método" });
    const E = sala.esperandoFoto;
    if (!E && sala.base?.numero === jogador.numero && sala.base.passo === Number(q.get("passo"))) {
      req.resume();
      return responder(200, { ok: true });
    }
    if (!E || E.numero !== jogador.numero || Number(q.get("passo")) !== E.passo) { req.resume(); return responder(409, { erro: "cópia não pedida" }); }
    const partes = []; let total = 0, cortado = false;
    req.on("data", c => { total += c.length; if (total > MAX_FOTO) { cortado = true; req.destroy(); } else partes.push(c); });
    req.on("end", () => {
      if (cortado) return;
      if (sala.esperandoFoto !== E) return sala.base?.passo === E.passo && sala.base?.numero === jogador.numero
        ? responder(200, { ok: true }) : responder(409, { erro: "cópia não pedida" });
      let dados = Buffer.concat(partes);
      try {
        const gz = /gzip/.test(req.headers["content-type"] || "");
        const texto = (gz ? zlib.gunzipSync(dados, { maxOutputLength: 96 * 1024 * 1024 }) : dados).toString("utf8");
        const f = JSON.parse(texto);
        if (f.passo !== E.passo || !Array.isArray(f.nos)) throw new Error("cópia de outro passo");
        if (!gz) dados = zlib.gzipSync(dados);
      } catch (e) { responder(400, { erro: "cópia inválida" }); return falhaDaCopia(sala, "A cópia do estado veio com defeito."); }
      const base = { turno: E.ate, passo: E.passo, numero: jogador.numero, dados };
      if (!armazenamento.salvar(sala, base)) return responder(503, { erro: "não foi possível guardar a cópia agora" });
      clearTimeout(sala.prazoFoto); sala.esperandoFoto = null;
      sala.base = base;
      sala.falhasSimulacao?.clear();
      anotar(sala, "cópia recebida", dados.length, E.copiaDireta ? "bytes; adoção na mesma página" : "bytes; os dois recarregam e adotam");
      registrar("cópia do estado", sala.codigo, dados.length);
      responder(200, { ok: true });
      iniciarConferencia(sala, E.ate);
      if (E.copiaDireta) {
        paraTodos(sala, { t: "adotar-copia", alinhamento: sala.alinhamento.id, base: { turno: base.turno, passo: base.passo } });
      } else {
        sala.reconstruindo = new Set(sala.jogadores.map(j => j.numero));
        for (const j of sala.jogadores) { j.alinhado = false; enviar(j.ws, { t: "refazer", semente: sala.semente, voce: j.numero, copia: true }); }
      }
    });
    req.on("error", () => {});
  }
  function loteDeTurnos(sala, desde) {
    return sala.historico.slice(desde, desde + LOTE_TURNOS).map(({ n, ordens }) => ({ n, ordens }));
  }
  function voltar(ws, codigo, chave, desde = 0, versaoCliente = null, dados = {}) {
    const sala = salas.get(String(codigo || "").toUpperCase());
    const jogador = sala && sala.jogadores.find(j => j.chave === chave);
    if (!jogador) return enviar(ws, { t: "erro", motivo: "Não foi possível voltar para essa partida." });
    if (sala.estado === "fim") {
      if (sala.fimAbandono) {
        registrarPerfil(ws, dados, jogador.nome, jogador.tempos);
        enviarSaldo(ws);
        return avisarFimAbandono(sala, jogador, ws);
      }
      return enviar(ws, { t: "fim", motivo: "encerrada", mensagem: "Esta partida foi encerrada. Volte ao menu para iniciar outra." });
    }
    if (versao && versaoCliente && versaoCliente !== versao) {
      if (naPartida(jogador)) return enviar(ws, { t: "versao", atual: versao });
      jogador.versaoIncompativel = true;
      if (sala.estado === "jogando") {
        const anterior = jogador.ws;
        marcarDesconectado(sala, jogador);
        if (anterior && anterior !== ws) { try { anterior.close(); } catch (e) { /* socket antigo */ } }
        enviar(ws, { t: "versao", atual: versao });
        paraTodos(sala, { t: "caiu", numero: jogador.numero, motivo: "versao", versaoEsperada: versao, jogadores: resumoSala(sala), esperaMs: ESPERA_VOLTA_MS });
        if (!sala.jogadores.some(j => j.ws)) sala.vaziaDesde = Date.now();
        return;
      }
      return enviar(ws, { t: "versao", atual: versao });
    }
    const anterior = jogador.ws, saiuEm = jogador.saiuEm;
    registrarPerfil(ws, dados, jogador.nome, jogador.tempos);
    vincularJogador(sala, jogador, ws);
    jogador.bandeira = ws.bandeira || jogador.bandeira;
    avisarSaguao();
    jogador.ws = ws;
    jogador.turnosAplicados = undefined;
    jogador.copiaDireta = dados.copiaDireta === true;
    jogador.naPartida = false;
    if (anterior && anterior !== ws) { try { anterior.close(4001); } catch (e) { /* socket substituído */ } } jogador.saiuEm = null; jogador.versao = versaoCliente || jogador.versao; jogador.versaoIncompativel = false; ws.sala = sala; ws.jogador = jogador; sala.vaziaDesde = null;
    // quem volta recebe os turnos que não tem (a partida inteira, se recarregou) e refaz até o turno atual
    // Só uma volta do início libera um cliente convocado para reconstrução.
    if (sala.recuperacaoAte && Number.isInteger(desde) && desde > sala.turno) {
      sala.reconstruindo ||= new Set();
      sala.reconstruindo.add(jogador.numero);
    }
    if (desde === 0) sala.reconstruindo?.delete(jogador.numero);
    else if (sala.reconstruindo?.has(jogador.numero)) {
      enviar(ws, { t: "refazer", semente: sala.semente, voce: jogador.numero });
      return;
    }
    jogador.naPartida = sala.estado === "jogando";
    jogador.alinhado = Boolean(jogador.naPartida && !sala.alinhamento && sala.inicioConfirmado);
    if (podeProduzirTurnos(sala)) sala.fluxoDesde ??= Date.now();
    let d = Number.isInteger(desde) && desde > 0 ? Math.min(desde, sala.historico.length) : 0;
    // V193: depois de uma cópia do estado, a partida vale a partir dela: quem vem de antes adota a cópia
    const base = sala.base && d <= sala.base.turno + 1 ? { turno: sala.base.turno, passo: sala.base.passo } : null; // (o cliente sabe se já adotou esta cópia)
    if (base) d = base.turno + 1;
    enviar(ws, { t: "retomar", codigo: sala.codigo, semente: sala.semente, voce: jogador.numero, turnoMs: TURNO_MS, desde: d, ate: sala.turno - 1, turnos: loteDeTurnos(sala, d), alinhamentoPendente: Boolean(sala.alinhamento), fluxoTurnos: falhaNoFluxo(sala), recuperando: Boolean(sala.recuperacaoAte), base, jogadores: resumoSala(sala) });
    if (sala.inicioConfirmado && anterior !== ws) anotar(sala, "conexão retomada", "jogador", jogador.numero,
      "foraMs", saiuEm === null ? null : Date.now() - saiuEm, "turnosReenviados", sala.turno - d);
    if (jogador.naPartida) enviar(ws, { t: "chat-historico", mensagens: sala.chat || [] });
    enviarSaldo(ws);
    paraTodos(sala, { t: "voltou", numero: jogador.numero, jogadores: resumoSala(sala) });
    if (sala.alinhamento) {
      if (sala.jogadores.every(naPartida)) sala.alinhamento.inicio ??= Date.now();
      sala.alinhamento.hashes.delete(jogador.numero);
      sala.alinhamento.progresso.set(jogador.numero, { passo: -1, desde: Date.now() });
      enviarAlinhamento(sala, jogador);
      if (sala.esperandoFoto?.numero === jogador.numero) enviar(ws, { t: "foto", passo: sala.esperandoFoto.passo });
    } else if (sala.estado === "jogando" && sala.turno === 0 && sala.jogadores.every(naPartida) && !sala.jogadores.every(j => j.alinhado)) pedirAlinhamento(sala);
  }

  // ------------------------------------------------------------------ saguão: quem está online e convites
  const saguao = new Map(); // id -> ws (jogadores no menu, sem partida)
  const solos = new Set(); // sockets que anunciam uma partida solo em primeiro plano
  const convites = new Map(); // cid -> { de, para, criado }
  const livre = ws => aberto(ws) && saguao.has(ws.idSaguao) && !ws.sala;
  function listaJogadores() {
    const lista = new Map(presenca.lista().map(({ id, ...p }) => [id, p]));
    function ativo(ws, id, nome, estado) {
      const perfil = ws.idPresenca || id;
      const salvo = lista.get(perfil);
      lista.set(perfil, { ...salvo, id, nome, tempos: salvo?.tempos ?? ws.tempos, bandeira: ws.bandeira ?? salvo?.bandeira,
        online: true, convidavel: false, ...estado });
    }
    for (const w of saguao.values()) if (livre(w)) ativo(w, w.idSaguao, w.nome, { convidavel: true });
    for (const w of solos) if (aberto(w)) ativo(w, w.idSolo, w.nomeSolo, { solo: true });
    for (const sala of salas.values()) {
      if (sala.estado !== "jogando") continue;
      for (const j of sala.jogadores) if (aberto(j.ws)) ativo(j.ws, j.idVisivel, j.nome, { jogando: true, solo: false });
    }
    return [...lista].sort(([, a], [, b]) => Number(b.online) - Number(a.online) ||
      (a.online ? a.nome.localeCompare(b.nome, "pt-BR") : (b.ultimoOnline || 0) - (a.ultimoOnline || 0)));
  }
  let avisoAgendado = null;
  function avisarSaguao() { // junta várias mudanças num aviso só
    if (avisoAgendado) return;
    avisoAgendado = setTimeout(() => {
      avisoAgendado = null;
      const lista = listaJogadores();
      let tabela;
      for (const w of saguao.values()) if (livre(w)) {
        const revisaoRanking = ranking.revisao + ":" + (w.contaRanking || "");
        if (w.revisaoRanking !== revisaoRanking) {
          w.revisaoRanking = revisaoRanking;
          tabela ||= ranking.tabela();
          const posicao = w.contaRanking ? tabela.findIndex(([id]) => id === w.contaRanking) : -1;
          enviar(w, { t: "ranking", entrada: posicao < 0 ? null : { posicao: posicao + 1, trofeus: tabela[posicao][1].trofeus },
            habilitado: Boolean(ranking.ativo && clienteGoogle), vinculado: Boolean(w.contaRanking), jogadores: tabela.slice(0, 30).map(([, { nome, trofeus }]) => ({ nome, trofeus })) });
        }
        enviar(w, { t: "online", jogadores: lista.filter(([perfil]) => perfil !== (w.idPresenca || w.idSaguao)).map(([, j]) => j) });
      }
    }, 150);
  }
  function entregarCopiaPresenca(ws) {
    if (!ws.backupDrive || !aberto(ws)) return;
    const recibo = presenca.copia(ws);
    if (recibo) enviar(ws, { t: "copia-presenca", recibo });
  }
  function registrarPerfil(ws, dados, nome, tempos) {
    let novaConta = false;
    if (!ws.contaVisitante) {
      ws.contaVisitante = ranking.visitante(dados.perfil);
      if (ws.contaVisitante) {
        ranking.recuperar(ws.contaVisitante, dados.reciboVisitante, nome);
        novaConta = true;
      }
    }
    if (typeof dados.ticketRanking === "string" && dados.ticketRanking !== ws.ticketRanking) {
      const conta = ranking.autenticar(dados.ticketRanking);
      if (conta && (!ws.contaRanking || ws.contaRanking === conta)) {
        ws.ticketRanking = dados.ticketRanking;
        ws.contaRanking = conta;
        ranking.recuperar(conta, dados.reciboRanking, nome);
        novaConta = true;
      }
    }
    const receita = dados.bandeira;
    const chave = v => typeof v === "string" && /^[a-zA-Z]{1,24}$/.test(v) && !Object.hasOwn(Object.prototype, v) ? v : undefined;
    const numero = v => Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : undefined;
    if (receita && typeof receita === "object") {
      ws.bandeira = { recorte: chave(receita.recorte), padrao: chave(receita.padrao), simbolo: chave(receita.simbolo),
        paleta: Number.isSafeInteger(receita.paleta) ? receita.paleta : 0, x: numero(receita.x), y: numero(receita.y),
        escala: numero(receita.escala), espelhar: receita.espelhar === true,
        pequenos: Array.isArray(receita.pequenos) ? receita.pequenos.slice(0, 2).filter(s => chave(s?.tipo))
          .map(s => ({ tipo: chave(s.tipo), x: numero(s.x) ?? .5, y: numero(s.y) ?? .5, escala: numero(s.escala) ?? .16 })) : [] };
    }
    presenca.registrarAcesso(ws, dados.perfil, nome, ws.bandeira, tempos);
    if (novaConta) enviarSaldo(ws);
    if (dados.backupDrive === true && !ws.backupDrive) {
      presenca.recuperar(ws, dados.recibo);
      ws.backupDrive = true;
      entregarCopiaPresenca(ws);
    }
  }
  function vincularJogador(sala, jogador, ws) {
    const contaRanking = jogador.contaRanking || ws.contaRanking;
    const contaVisitante = jogador.contaVisitante || ws.contaVisitante;
    if (contaRanking === jogador.contaRanking && contaVisitante === jogador.contaVisitante) return;
    jogador.contaRanking = contaRanking;
    jogador.contaVisitante = contaVisitante;
    if (sala.estado === "jogando") armazenamento.salvar(sala);
  }
  function registrarAtividade(ws, jogador, m) {
    const ler = n => Number.isSafeInteger(n) && n >= 0 ? n : 0;
    ws.tempos = { solo: ler(m.tempos?.solo), online: ler(m.tempos?.online) };
    if (jogador) {
      registrarPerfil(ws, m, jogador.nome, ws.tempos);
      vincularJogador(ws.sala, jogador, ws);
      jogador.tempos = ws.tempos;
      jogador.bandeira = ws.bandeira || jogador.bandeira;
    }
    else if (m.solo === true && !ws.idSaguao) {
      ws.idSolo ||= crypto.randomBytes(8).toString("hex");
      ws.nomeSolo = String(m.nome || "Rei").trim().slice(0, 18) || "Rei";
      solos.add(ws);
      registrarPerfil(ws, m, ws.nomeSolo, ws.tempos);
    } else if (livre(ws)) registrarPerfil(ws, m, ws.nome, ws.tempos);
    avisarSaguao();
  }
  function primeiroDesconectado(sala) {
    return sala.jogadores.filter(j => !j.ws && j.saiuEm != null)
      .sort((a, b) => a.ordemSaida - b.ordemSaida)[0];
  }

  function creditarAbandono(sala, vencedor, perdedor) {
    if (!vencedor || sala.resultadoConfirmado) return 0;
    const contaRanking = vencedor.contaRanking === perdedor.contaRanking ? null : vencedor.contaRanking;
    const conta = contaRanking || vencedor.contaVisitante;
    if (!conta) return 0;
    const quantidade = sala.turno >= 1200 && sala.valeTrofeu && contaRanking ? 2 : 1;
    const recibo = ranking.vitoria(conta, vencedor.nome, undefined, quantidade);
    if (!recibo) return 0;
    sala.resultadoConfirmado = true;
    if (vencedor.ws?.contaRanking === conta) enviar(vencedor.ws, { t: "trofeu", recibo, quantidade });
    else if (vencedor.ws?.contaVisitante === conta) enviar(vencedor.ws, { t: "copia-trofeus-visitante", recibo });
    return quantidade;
  }

  function avisarFimAbandono(sala, jogador, ws = jogador.ws) {
    const { perdedor, vencedor, trofeus } = sala.fimAbandono;
    const quantidade = jogador.numero === vencedor ? trofeus : 0;
    const mensagem = quantidade ? `Você ganhou ${quantidade} ${quantidade === 1 ? "troféu" : "troféus"}.`
      : jogador.numero === perdedor ? "Você abandonou a partida." : "O adversário abandonou a batalha.";
    enviar(ws, { t: "fim", motivo: "abandono", perdedor, vencedor, trofeus: quantidade || undefined, mensagem });
  }

  function abandonar(sala, jogador, causa = "saída voluntária") {
    if (sala.estado !== "jogando") return;
    const perdedor = primeiroDesconectado(sala) || jogador;
    const vencedor = sala.jogadores.find(j => j !== perdedor);
    sala.estado = "fim";
    clearInterval(sala.relogio);
    clearTimeout(sala.prazoFoto);
    sala.esperandoFoto = null;
    sala.alinhamento = null;
    sala.base = null;
    const trofeus = creditarAbandono(sala, vencedor, perdedor);
    sala.fimAbandono = { perdedor: perdedor.numero, vencedor: vencedor?.numero, trofeus };
    sala.valeTrofeu = false;
    armazenamento.salvar(sala);
    anotar(sala, "abandono de batalha", "jogador", perdedor.numero, causa);
    avisarSaguao();
    for (const participante of sala.jogadores) avisarFimAbandono(sala, participante);
  }
  function entrarNoSaguao(ws, nome, dados) {
    if (!ws.idSaguao) { let id; do { id = crypto.randomBytes(4).toString("hex"); } while (saguao.has(id)); ws.idSaguao = id; }
    ws.nome = String(nome || "Rei").replace(/[<>]/g, "").trim().slice(0, 18) || "Rei";
    saguao.set(ws.idSaguao, ws);
    registrarPerfil(ws, dados, ws.nome);
    enviar(ws, { t: "bem-vindo", id: ws.idSaguao, nome: ws.nome });
    avisarSaguao();
  }
  function sairDoSaguao(ws) {
    if (!ws.idSaguao || !saguao.has(ws.idSaguao)) return;
    saguao.delete(ws.idSaguao);
    for (const [cid, c] of convites) if (c.de === ws || c.para === ws) { convites.delete(cid); enviar(c.de === ws ? c.para : c.de, { t: "convite-cancelado", cid }); }
    avisarSaguao();
  }
  function convidar(ws, para) {
    const alvo = saguao.get(para);
    if (!livre(ws)) return enviar(ws, { t: "erro", motivo: "Entre no saguão primeiro." });
    if (!alvo || !livre(alvo) || alvo === ws) return enviar(ws, { t: "erro", motivo: "Esse jogador não está mais disponível." });
    for (const c of convites.values()) if (c.de === ws && c.para === alvo) return;
    const cid = crypto.randomBytes(6).toString("hex");
    convites.set(cid, { de: ws, para: alvo, criado: Date.now() });
    enviar(alvo, { t: "convite", cid, de: { id: ws.idSaguao, nome: ws.nome } });
    enviar(ws, { t: "convite-enviado", cid, para: { id: alvo.idSaguao, nome: alvo.nome } });
  }
  function responder(ws, cid, aceito) {
    const c = convites.get(cid);
    if (!c || c.para !== ws) return enviar(ws, { t: "erro", motivo: "Esse convite já não vale." });
    convites.delete(cid);
    if (!aceito) return enviar(c.de, { t: "recusado", cid, por: ws.nome });
    if (!livre(c.de)) return enviar(ws, { t: "erro", motivo: "Quem convidou já saiu." });
    // quem convidou é o jogador 1 (vila de cá), quem aceitou é o 2 (vila de lá); começa direto
    for (const [outro, o] of convites) if (o.de === c.de || o.para === c.de || o.de === ws || o.para === ws) { convites.delete(outro); enviar(o.de === c.de || o.de === ws ? o.para : o.de, { t: "convite-cancelado", cid: outro }); }
    const sala = criarSala(c.de, c.de.nome);
    entrarNaSala(ws, sala, ws.nome);
    for (const j of sala.jogadores) j.pronto = true;
    avisarSaguao();
    comecar(sala);
  }

  // ------------------------------------------------------------------ WebSocket
  const wss = new WebSocketServer({ server: servidorHttp, path: "/ws", maxPayload: MAX_MENSAGEM_ORDEM });
  wss.on("connection", ws => {
    ws.ultimaAtividade = Date.now(); ws.on("pong", () => { ws.ultimaAtividade = Date.now(); ws.sondagemEm = null; presenca.pulso(ws); });
    ws.on("message", dados => {
      let m; try { m = JSON.parse(dados); } catch (e) { return enviar(ws, { t: "aviso", motivo: "Mensagem inválida." }); }
      if (dados.length > MAX_MENSAGEM && m?.t !== "ordem") return enviar(ws, { t: "aviso", motivo: "Mensagem acima do limite." });
      ws.ultimaAtividade = Date.now(); ws.sondagemEm = null; presenca.pulso(ws);
      const sala = ws.sala, jogador = ws.jogador;
      if (jogador && jogador.ws !== ws) return; // conexão substituída não pode mais emitir ordens
      switch (m && m.t) {
        case "ola": if (!sala) { if (versao && m.versao && m.versao !== versao) { enviar(ws, { t: "versao", atual: versao }); break; } ws.versao = m.versao || null; entrarNoSaguao(ws, m.nome, m); } break;
        case "convidar": convidar(ws, String(m.para || "")); break;
        case "responder": responder(ws, String(m.cid || ""), m.aceito === true); break;
        case "criar": if (!sala) { criarSala(ws, m.nome, m); avisarSaguao(); } break;
        case "entrar": {
          if (sala) break;
          const alvo = salas.get(String(m.codigo || "").toUpperCase().trim());
          if (!alvo) enviar(ws, { t: "erro", motivo: "Sala não encontrada. Confira o código." }); else { entrarNaSala(ws, alvo, m.nome, m); avisarSaguao(); }
          break;
        }
        case "voltar": if (!sala) voltar(ws, m.codigo, m.chave, m.desde, m.versao, m); break;
        case "alinhado": if (sala) receberAlinhado(sala, jogador, m.passo, m.h, m.partes, m.alinhamento); break;
        case "progresso-alinhamento": if (sala) progressoDeAlinhamento(sala, jogador, m); break;
        case "erro-sim": if (sala) receberFalhaSimulacao(sala, jogador, m); break;
        case "foto-falhou": if (sala && sala.esperandoFoto && sala.esperandoFoto.numero === jogador.numero) falhaDaCopia(sala, "O jogador 1 não conseguiu enviar a cópia do estado."); break;
        case "progresso": if (sala && Number.isFinite(m.fracao)) for (const j of sala.jogadores) if (j !== jogador) enviar(j.ws, { t: "progresso", numero: jogador.numero, fracao: Math.max(0, Math.min(1, m.fracao)) }); break;
        // turnos de antes de uma cópia do estado nunca são mandados (estão dentro dela)
        case "turnos": if (sala) { const d = Math.max(0, sala.base ? sala.base.turno + 1 : 0, Math.min(Number(m.desde) || 0, sala.historico.length)); enviar(ws, { t: "faltantes", ate: sala.turno - 1, turnos: loteDeTurnos(sala, d) }); } break;
        case "versao-ok": break;
        case "pronto":
          if (!sala || sala.estado !== "esperando") break;
          jogador.pronto = m.pronto !== false;
          paraTodos(sala, { t: "jogadores", jogadores: resumoSala(sala) });
          if (sala.jogadores.length === MAX_JOGADORES && sala.jogadores.every(j => j.pronto)) comecar(sala);
          break;
        case "ordem": if (sala) receberOrdem(sala, jogador, m.ordem, m.id); break;
        case "chat": if (sala) enviarChat(sala, jogador, m.texto); break;
        case "casa-campeonato": if (sala) pedirPremio(sala, jogador, m, "casa"); break;
        case "kit-campeonato": if (sala) pedirPremio(sala, jogador, m, m.tipo === "casa" ? null : m.tipo); break;
        case "casa-colocada": if (sala && naPartida(jogador)) conferirCasa(sala, jogador, m); break;
        case "resultado": if (sala) confirmarVitoria(sala, jogador, m); break;
        case "hash": if (sala) receberHash(sala, jogador, m.passo, m.h, m.partes); break;
        case "atividade": registrarAtividade(ws, jogador, m); break;
        case "abandonar": if (sala) abandonar(sala, jogador); break;
        case "sair": if (sala) abandonar(sala, jogador); ws.close(); break;
        case "ping":
          if (sala && naPartida(jogador) && Number.isSafeInteger(m.turnosAplicados) &&
              m.turnosAplicados >= (jogador.turnosAplicados ?? 0) && m.turnosAplicados <= sala.turno) {
            jogador.turnosAplicados = m.turnosAplicados;
          }
          enviar(ws, { t: "pong", hora: m.hora, ate: sala ? sala.turno - 1 : undefined, fluxoTurnos: sala ? falhaNoFluxo(sala) : undefined, jogadores: sala ? resumoSala(sala) : undefined }); break;
        default: enviar(ws, { t: "erro", motivo: "Pedido desconhecido." });
      }
    });
    ws.on("error", () => { saiu(ws, "erro de transporte"); ws.terminate(); });
    ws.on("close", codigo => { if (ws.idPresenca) { presenca.fecharAcesso(ws); avisarSaguao(); } if (solos.delete(ws)) avisarSaguao(); sairDoSaguao(ws); saiu(ws, "WebSocket " + codigo); });
  });

  // Heartbeat de transporte funciona também com o navegador em segundo plano.
  const pulsos = setInterval(() => {
    const agora = Date.now();
    for (const sala of salas.values()) vigiarFluxo(sala, agora);
    for (const ws of wss.clients) {
      if (!aberto(ws)) continue;
      if (agora - ws.ultimaAtividade >= LIMITE_SEM_PONG_MS) {
        if (ws.sondagemEm != null && ws.sondagemEm >= ws.ultimaAtividade) { saiu(ws, "sem resposta à sondagem"); ws.terminate(); continue; }
        ws.sondagemEm = agora;
      }
      ws.ping();
    }
  }, PING_MS);

  // salas abandonadas
  const faxina = setInterval(() => {
    const agora = Date.now();
    presenca.salvar();
    for (const ws of wss.clients) {
      if (ws.backupDrive && agora - (ws.ultimaCopiaPresenca || 0) >= 60_000) {
        ws.ultimaCopiaPresenca = agora;
        entregarCopiaPresenca(ws);
      }
    }
    for (const [cid, c] of convites) if (agora - c.criado > 60_000) { convites.delete(cid); enviar(c.de, { t: "convite-cancelado", cid }); enviar(c.para, { t: "convite-cancelado", cid }); }
    for (const [codigo, sala] of salas) {
      vigiarAlinhamento(sala, agora);
      const desconectado = sala.estado === "jogando" ? primeiroDesconectado(sala) : null;
      if (!sala.recuperacaoAte && desconectado && agora - desconectado.saiuEm >= ESPERA_VOLTA_MS) {
        abandonar(sala, desconectado, "conexão não restabelecida");
      }
      const expirouRecuperacao = sala.recuperacaoAte && agora >= sala.recuperacaoAte;
      if (expirouRecuperacao || (sala.vaziaDesde && agora - sala.vaziaDesde > SALA_VAZIA_MS) || agora - sala.criada > 6 * 3600_000) {
        if (expirouRecuperacao && sala.estado === "jogando") {
          const presentes = sala.jogadores.filter(naPartida);
          if (sala.turno > 0 && (desconectado || presentes.length === 1)) {
            abandonar(sala, desconectado || sala.jogadores.find(j => j !== presentes[0]), "retomada expirada");
          } else paraTodos(sala, { t: "fim", motivo: "conexao", mensagem: "A retomada expirou antes de os dois jogadores retornarem." });
        }
        clearInterval(sala.relogio); clearTimeout(sala.prazoFoto);
        armazenamento.remover(codigo); salas.delete(codigo); avisarSaguao(); registrar("sala removida", codigo);
      }
    }
  }, 15_000);

  return {
    ouvir: () => new Promise(ok => servidorHttp.listen(porta, () => ok(servidorHttp.address().port))),
    fechar: () => new Promise(ok => { presenca.salvar(); clearInterval(faxina); clearInterval(pulsos); for (const s of salas.values()) { clearInterval(s.relogio); clearTimeout(s.prazoFoto); } for (const ws of wss.clients) ws.terminate(); wss.close(); servidorHttp.close(() => ok()); }),
    salas, saguao, versao
  };
}

if (require.main === module) {
  const s = criarServidor({ arquivoPresenca: process.env.ARQUIVO_PRESENCA || path.join(RAIZ, ".historico-presenca.json"),
    arquivoRanking: process.env.ARQUIVO_RANKING || path.join(RAIZ, ".ranking-trofeus.json"),
    diretorioSalas: process.env.DIRETORIO_SALAS || path.join(RAIZ, ".salas-mp") });
  s.ouvir().then(p => console.log("Aldeia CC — servidor de salas na porta " + p + " (jogo em " + RAIZ + ")"));
}
module.exports = { criarServidor, TURNO_MS };
